import type {
  FilaOperacion,
  LoteOperaciones,
} from '../../../ingesta/aplicacion/adaptador-operaciones.js';
import {
  FalloOag,
  type CheckpointOag,
  type CursorOag,
  type OperacionOag,
  type ProgresoOag,
  type VueloResuelto,
} from './alcance-oag.js';
import type { RepositorioCargaOag } from './repositorio-carga-oag.js';
import { combinarRevision } from './combinar-revision-oag.js';

const MAX_FILAS = 10_000;
const MAX_PAGINAS = 1000;

/**
 * Consumidor de los lotes de un tramo: cuenta filas y descartes, resuelve cada aerolínea
 * una sola vez y se queda con la mejor revisión de cada operación. Guarda el checkpoint
 * al terminar cada página para poder reanudar.
 */
export class AcumuladorTramoOag {
  readonly cursores: string[];
  readonly candidatos: Map<string, VueloResuelto>;
  private total: number;
  private descartadas: number;
  private readonly aerolineas = new Map<string, Promise<string | null>>();

  constructor(
    private readonly repositorio: RepositorioCargaOag,
    private readonly progreso: ProgresoOag,
    private readonly checkpoint: CheckpointOag | undefined,
    private readonly continuar: (checkpoint: CheckpointOag) => Promise<void>,
  ) {
    this.cursores = [...(checkpoint?.cursores ?? [])];
    this.total = checkpoint?.total ?? 0;
    this.descartadas = checkpoint?.descartadas ?? 0;
    this.candidatos = new Map(checkpoint?.candidatos);
    progreso.total += this.total;
    progreso.descartadas += this.descartadas;
    progreso.paginas += this.cursores.length;
  }

  iniciarLote({ filas }: LoteOperaciones<OperacionOag, CursorOag>) {
    this.progreso.paginas++;
    this.total += filas.length;
    this.progreso.total += filas.length;
    if (this.progreso.total > MAX_FILAS || this.progreso.paginas > MAX_PAGINAS)
      throw new FalloOag('OAG excedió el límite de esta corrida', {
        causa: 'CUOTA',
      });
  }

  async procesarFila(fila: FilaOperacion<OperacionOag>) {
    if (fila.tipo === 'fuera-de-poblacion') return;
    if (fila.tipo === 'descarte') return this.descartar();
    const { carrier, ...vuelo } = fila.operacion;
    const aerolineaId = await this.resolverAerolinea(carrier);
    if (!aerolineaId) {
      const codigo = [carrier.iata, carrier.icao].filter(Boolean).join('/');
      const sinReconocer = (this.progreso.sinReconocer ??= {});
      sinReconocer[codigo] = (sinReconocer[codigo] ?? 0) + 1;
      return this.descartar();
    }
    const clave = JSON.stringify([aerolineaId, fila.operacion.id]);
    this.candidatos.set(
      clave,
      combinarRevision({ ...vuelo, aerolineaId }, this.candidatos.get(clave)),
    );
  }

  async terminarLote({ cursor }: LoteOperaciones<OperacionOag, CursorOag>) {
    if (!cursor) return;
    this.cursores.push(cursor.valor);
    await this.continuar({
      cursores: this.cursores,
      totalEsperado: cursor.totalEsperado,
      paginasEsperadas: cursor.paginasEsperadas,
      limitePagina: cursor.limitePagina,
      total: this.total,
      descartadas: this.descartadas,
      candidatos: [...this.candidatos],
    });
  }

  private descartar() {
    this.descartadas++;
    this.progreso.descartadas++;
  }

  private resolverAerolinea(carrier: OperacionOag['carrier']) {
    const codigo = JSON.stringify([carrier.iata, carrier.icao]);
    let resolucion = this.aerolineas.get(codigo);
    if (!resolucion) {
      resolucion = this.repositorio.resolverAerolinea(carrier);
      this.aerolineas.set(codigo, resolucion);
    }
    return resolucion;
  }
}
