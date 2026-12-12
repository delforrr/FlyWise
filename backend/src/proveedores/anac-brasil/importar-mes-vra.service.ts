import { Inject, Injectable } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import type { Readable } from 'node:stream';
import type { AdaptadorOperaciones } from '../../ingesta/aplicacion/adaptador-operaciones.js';
import {
  mensajeDeError,
  type Desenlace,
} from '../../ingesta/aplicacion/ciclo-ejecucion.js';
import { MAX_MUESTRAS_DESCARTADAS } from '../../ingesta/aplicacion/descartes.js';
import { ingerirOperaciones } from '../../ingesta/aplicacion/ingesta-operaciones.js';
import { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import type { Transaction } from '../../infraestructura/postgres/db.js';
import { diasDelMes } from '../../operaciones/dominio/periodos.js';
import { ADAPTADOR_VRA, type LecturaVra } from './adaptador/adaptador-vra.js';
import type {
  CausaDescarteVra,
  OperacionVra,
} from './adaptador/operacion-vra.js';
import { INTENTOS_ANAC_BRASIL } from './anac-brasil.constants.js';
import { IdentidadesIcaoRepository } from './infraestructura/identidades-icao.repository.js';
import {
  PreparacionVraRepository,
  type OperacionVraAceptada,
} from './infraestructura/preparacion-vra.repository.js';
import type { ContextoVra } from './progreso-vra.js';

interface FilaDescartadaVra {
  numeroFila: number;
  causa: CausaDescarteVra;
  motivo: string;
  original: unknown;
}

export type FuenteMesVra = Readable | (() => Promise<Readable>);

/** Lee un mes del VRA, lo prepara por lotes y lo pasa a vuelos. */
@Injectable()
export class ImportarMesVra {
  constructor(
    @Inject(ADAPTADOR_VRA)
    private readonly adaptador: AdaptadorOperaciones<LecturaVra, OperacionVra>,
    private readonly registro: EjecucionesRepository,
    private readonly identidades: IdentidadesIcaoRepository,
    private readonly preparacion: PreparacionVraRepository,
  ) {}

  /** Lee el CSV del mes, deja las operaciones preparadas y devuelve el checksum de la fuente. */
  async leer(contexto: ContextoVra, source: FuenteMesVra) {
    const { periodo, progreso } = contexto;
    let lote: OperacionVra[] = [];
    await ingerirOperaciones(
      this.adaptador,
      {
        periodo,
        source,
        registrarBytes: (chunk: Buffer | string) => {
          progreso.hash.update(chunk);
          progreso.bytesLeidos += Buffer.byteLength(chunk);
        },
      },
      {
        procesarFila: async (fila) => {
          progreso.total++;
          if (fila.tipo === 'descarte')
            await this.descartar(contexto, {
              ...fila,
              numeroFila: progreso.total,
            });
          else if (fila.tipo === 'operacion') lote.push(fila.operacion);
        },
        terminarLote: async () => {
          await this.prepararLote(contexto, lote);
          lote = [];
        },
      },
    );
    exigirMesCompleto(contexto);
    return progreso.hash.copy().digest('hex');
  }

  async guardar(contexto: ContextoVra, checksumFuente: string) {
    await this.preparacion.actualizarProgreso(
      contexto,
      contexto.progreso.total,
    );
    return this.preparacion.pasarAVuelos(contexto, checksumFuente);
  }

  desenlace(
    { ejecucionId, intento, progreso }: ContextoVra,
    quedanIntentos: boolean,
    error: unknown,
  ): Desenlace<Transaction> {
    const mensaje = mensajeDeError(error, 'Falló ANAC Brasil');
    return {
      fallo: {
        ejecucionId,
        intento,
        desde: ['running'],
        reintenta:
          intento < INTENTOS_ANAC_BRASIL &&
          quedanIntentos &&
          !(error instanceof UnrecoverableError),
        mensaje,
        evento: `${mensaje}. ${progreso.resumenDescartes()}`,
        cambios: {
          filasTotales: progreso.total,
          filasProcesadas: progreso.procesadas,
          filasDescartadas: progreso.descartadas,
          checksumFuente: progreso.hash.digest('hex'),
        },
        despues: (tx) => this.preparacion.descartar(tx, ejecucionId),
      },
      lanzar: error,
    };
  }

  private async descartar(
    { ejecucionId, intento, progreso }: ContextoVra,
    { numeroFila, causa, motivo, original }: FilaDescartadaVra,
  ) {
    progreso.descartadas++;
    progreso.porCausa[causa]++;
    if (progreso.muestras++ < MAX_MUESTRAS_DESCARTADAS)
      await this.registro.registrarMuestra({
        ejecucionId,
        intento,
        numeroFila,
        motivo,
        muestraOriginal: JSON.stringify(original),
      });
  }

  /** Resuelve los ICAO del lote contra el catálogo y prepara las operaciones resueltas. */
  private async prepararLote(contexto: ContextoVra, lote: OperacionVra[]) {
    if (!lote.length) return;
    const { aeropuertos, aerolineas } =
      await this.identidades.correspondencias(lote);
    const aceptadas: OperacionVraAceptada[] = [];
    for (const fila of lote) {
      const origenId = aeropuertos.get(fila.origenIcao);
      const destinoId = aeropuertos.get(fila.destinoIcao);
      const aerolineaId = aerolineas.get(fila.empresaIcao);
      if (origenId && destinoId && aerolineaId) {
        aceptadas.push({ ...fila, origenId, destinoId, aerolineaId });
        continue;
      }
      await this.descartar(contexto, {
        numeroFila: fila.numeroFila,
        causa: 'identidad',
        motivo: `Sin entidad en el catálogo para ${faltante(fila, origenId, aerolineaId)}`,
        original: fila,
      });
    }
    if (aceptadas.length) await this.guardarPreparadas(contexto, aceptadas);
    await this.preparacion.actualizarProgreso(contexto);
  }

  private async guardarPreparadas(
    contexto: ContextoVra,
    aceptadas: OperacionVraAceptada[],
  ) {
    const guardadas = await this.preparacion.guardar(contexto, aceptadas);
    for (const fila of aceptadas) {
      if (guardadas.has(fila.numeroFila)) {
        contexto.progreso.dias.add(fila.fechaVuelo);
        continue;
      }
      await this.descartar(contexto, {
        numeroFila: fila.numeroFila,
        causa: 'identidad',
        motivo: 'Vuelo del VRA repetido',
        original: fila,
      });
    }
    contexto.progreso.procesadas += guardadas.size;
  }
}

/** Qué código no se resolvió, para que el descarte diga qué falta cargar en el catálogo. */
function faltante(fila: OperacionVra, origenId?: string, aerolineaId?: string) {
  if (!aerolineaId) return `la empresa ${fila.empresaIcao}`;
  return `el aeródromo ${origenId ? fila.destinoIcao : fila.origenIcao}`;
}

/** Un archivo truncado se nota en los días: el mes debe tener vuelos aceptados en todos. */
function exigirMesCompleto({ periodo, progreso }: ContextoVra) {
  if (progreso.dias.size !== diasDelMes(periodo))
    throw new UnrecoverableError(
      `Mes incompleto: hay vuelos en ${progreso.dias.size} de ${diasDelMes(periodo)} días`,
    );
}
