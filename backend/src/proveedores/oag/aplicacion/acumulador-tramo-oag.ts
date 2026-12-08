import type {
  FilaOperacion,
  LoteOperaciones,
} from '../../../ingesta/aplicacion/adaptador-operaciones.js';
import {
  FalloOag,
  type AerolineasTramoOag,
  type CheckpointOag,
  type CursorOag,
  type EstadoTramoOag,
  type InformeTramoOag,
  type OperacionOag,
  type ProgresoOag,
  type TramoOag,
  type VueloResuelto,
} from './alcance-oag.js';
import type { RepositorioCargaOag } from './repositorio-carga-oag.js';
import { combinarRevision } from './combinar-revision-oag.js';

const MAX_FILAS = 10_000;
const MAX_PAGINAS = 1000;

const SIN_CHECKPOINT: CheckpointOag = {
  cursores: [],
  total: 0,
  descartadas: 0,
  candidatos: [],
};

const codigoDe = ({ iata, icao }: OperacionOag['carrier']) =>
  [iata, icao].filter(Boolean).join('/');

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
  private paginas: number;
  private totalEsperado?: number;
  private paginasEsperadas?: number;
  private readonly porAerolinea: AerolineasTramoOag;
  private readonly aerolineas = new Map<string, Promise<string | null>>();

  constructor(
    private readonly repositorio: RepositorioCargaOag,
    private readonly progreso: ProgresoOag,
    private readonly checkpoint: CheckpointOag | undefined,
    private readonly continuar: (checkpoint: CheckpointOag) => Promise<void>,
  ) {
    const previo = checkpoint ?? SIN_CHECKPOINT;
    this.cursores = [...previo.cursores];
    this.total = previo.total;
    this.descartadas = previo.descartadas;
    this.paginas = this.cursores.length;
    this.totalEsperado = previo.totalEsperado;
    this.paginasEsperadas = previo.paginasEsperadas;
    this.candidatos = new Map(previo.candidatos);
    this.porAerolinea = structuredClone(previo.aerolineas ?? {});
    progreso.total += this.total;
    progreso.descartadas += this.descartadas;
    progreso.paginas += this.cursores.length;
  }

  /** Si se leyó alguna página del tramo (también en un intento anterior). */
  get leyoAlgo() {
    return this.paginas > 0;
  }

  /** Llegaron vuelos y ninguno informa qué pasó: no se puede medir la puntualidad. */
  get sinEvidencia() {
    return (
      this.total > 0 &&
      ![...this.candidatos.values()].some(
        ({ estado }) => estado && estado !== 'UNKNOWN',
      )
    );
  }

  iniciarLote({ filas }: LoteOperaciones<OperacionOag, CursorOag>) {
    this.paginas++;
    this.progreso.paginas++;
    this.total += filas.length;
    this.progreso.total += filas.length;
    const { heredado = { filas: 0, paginas: 0 } } = this.progreso;
    if (
      this.progreso.total - heredado.filas > MAX_FILAS ||
      this.progreso.paginas - heredado.paginas > MAX_PAGINAS
    )
      throw new FalloOag('OAG excedió el límite de esta corrida', {
        causa: 'CUOTA',
      });
  }

  async procesarFila(fila: FilaOperacion<OperacionOag>) {
    if (fila.tipo === 'fuera-de-poblacion') return;
    if (fila.tipo === 'descarte') return this.descartar();
    const { carrier, ...vuelo } = fila.operacion;
    const aerolineaId = await this.resolverAerolinea(carrier);
    const codigo = codigoDe(carrier);
    if (!aerolineaId) {
      const sinReconocer = (this.progreso.sinReconocer ??= {});
      sinReconocer[codigo] = (sinReconocer[codigo] ?? 0) + 1;
      this.contar(codigo, 'descartadas');
      return this.descartar();
    }
    this.contar(codigo, 'filas');
    const clave = JSON.stringify([aerolineaId, fila.operacion.id]);
    this.candidatos.set(
      clave,
      combinarRevision({ ...vuelo, aerolineaId }, this.candidatos.get(clave)),
    );
  }

  async terminarLote({ cursor }: LoteOperaciones<OperacionOag, CursorOag>) {
    if (!cursor) return;
    this.cursores.push(cursor.valor);
    this.totalEsperado = cursor.totalEsperado ?? this.totalEsperado;
    this.paginasEsperadas = cursor.paginasEsperadas ?? this.paginasEsperadas;
    await this.continuar({
      cursores: this.cursores,
      totalEsperado: cursor.totalEsperado,
      paginasEsperadas: cursor.paginasEsperadas,
      limitePagina: cursor.limitePagina,
      total: this.total,
      descartadas: this.descartadas,
      candidatos: [...this.candidatos],
      aerolineas: this.porAerolinea,
    });
  }

  /** Estado de la lectura del tramo; completo, el total leído es el esperado. */
  informe(alcance: TramoOag, estado: EstadoTramoOag): InformeTramoOag {
    const completo = estado === 'completo';
    return {
      origenId: alcance.origenId,
      destinoId: alcance.destinoId,
      origenCodigo: alcance.origenCodigo,
      destinoCodigo: alcance.destinoCodigo,
      estado,
      paginas: this.paginas,
      paginasEsperadas: completo
        ? this.paginas
        : (this.paginasEsperadas ?? null),
      filas: this.total,
      filasEsperadas: completo ? this.total : (this.totalEsperado ?? null),
      descartadas: this.descartadas,
      hasta: this.ultimaFecha(),
      aerolineas: structuredClone(this.porAerolinea),
    };
  }

  private ultimaFecha() {
    let hasta: string | null = null;
    for (const { fechaVuelo } of this.candidatos.values())
      if (!hasta || fechaVuelo > hasta) hasta = fechaVuelo;
    return hasta;
  }

  private contar(codigo: string, campo: 'filas' | 'descartadas') {
    const fila = (this.porAerolinea[codigo] ??= { filas: 0, descartadas: 0 });
    fila[campo]++;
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
