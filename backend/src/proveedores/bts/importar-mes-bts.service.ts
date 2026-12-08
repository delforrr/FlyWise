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
import { ADAPTADOR_BTS, type LecturaBts } from './adaptador/adaptador-bts.js';
import type {
  CausaDescarteBts,
  OperacionBts,
} from './adaptador/operacion-bts.js';
import { INTENTOS_BTS } from './bts.constants.js';
import { IdentidadesBtsRepository } from './infraestructura/identidades-bts.repository.js';
import {
  PreparacionBtsRepository,
  type OperacionBtsAceptada,
} from './infraestructura/preparacion-bts.repository.js';
import type { ContextoBts } from './progreso-bts.js';

interface FilaDescartadaBts {
  numeroFila: number;
  causa: CausaDescarteBts;
  motivo: string;
  original: unknown;
}

export type FuenteMesBts = Readable | (() => Promise<Readable>);

/** Lee un mes de BTS, lo prepara por lotes y lo pasa a vuelos. */
@Injectable()
export class ImportarMesBts {
  constructor(
    @Inject(ADAPTADOR_BTS)
    private readonly adaptador: AdaptadorOperaciones<LecturaBts, OperacionBts>,
    private readonly registro: EjecucionesRepository,
    private readonly identidades: IdentidadesBtsRepository,
    private readonly preparacion: PreparacionBtsRepository,
  ) {}

  /** Lee el CSV del mes, deja las operaciones preparadas y devuelve el checksum de la fuente. */
  async leer(contexto: ContextoBts, source: FuenteMesBts) {
    const { periodo, progreso } = contexto;
    let lote: OperacionBts[] = [];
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
              numeroFila: progreso.total,
              causa: fila.causa,
              motivo: fila.motivo,
              original: fila.original,
            });
          else if (fila.tipo === 'operacion') {
            progreso.dias.add(fila.operacion.fechaVuelo);
            lote.push(fila.operacion);
          }
        },
        terminarLote: async () => {
          await this.prepararLote(contexto, lote);
          lote = [];
        },
      },
    );
    if (!mesCompleto(contexto))
      throw new UnrecoverableError(
        'Mes incompleto: revisar descartes y correspondencias BTS',
      );
    return progreso.hash.copy().digest('hex');
  }

  async guardar(contexto: ContextoBts, checksumFuente: string) {
    // Pasar a vuelos es una sola transacción, sin avance observable.
    await this.preparacion.actualizarProgreso(
      contexto,
      contexto.progreso.total,
    );
    return this.preparacion.pasarAVuelos(contexto, checksumFuente);
  }

  desenlace(
    { ejecucionId, intento, progreso }: ContextoBts,
    quedanIntentos: boolean,
    error: unknown,
  ): Desenlace<Transaction> {
    const mensaje = mensajeDeError(error, 'Falló BTS');
    return {
      fallo: {
        ejecucionId,
        intento,
        desde: ['running'],
        reintenta:
          intento < INTENTOS_BTS &&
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
    { ejecucionId, intento, progreso }: ContextoBts,
    { numeroFila, causa, motivo, original }: FilaDescartadaBts,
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

  /** Resuelve las identidades del lote y deja preparadas las operaciones aceptadas. */
  private async prepararLote(contexto: ContextoBts, lote: OperacionBts[]) {
    if (!lote.length) return;
    await this.identidades.registrar(contexto, lote);
    const { aeropuertos, operadores } =
      await this.identidades.correspondencias(lote);
    const aceptadas: OperacionBtsAceptada[] = [];
    for (const fila of lote) {
      const origenId = aeropuertos.get(fila.origenBts);
      const destinoId = aeropuertos.get(fila.destinoBts);
      const aerolineaId = operadores.get(fila.operadorBts);
      if (origenId && destinoId && aerolineaId)
        aceptadas.push({ ...fila, origenId, destinoId, aerolineaId });
      else {
        contexto.progreso.sinCorrespondencia++;
        await this.descartar(contexto, {
          numeroFila: fila.numeroFila,
          causa: 'identidad',
          motivo: 'Faltan correspondencias BTS explícitas',
          original: fila,
        });
      }
    }
    if (aceptadas.length) await this.guardarPreparadas(contexto, aceptadas);
    await this.preparacion.actualizarProgreso(contexto);
  }

  private async guardarPreparadas(
    contexto: ContextoBts,
    aceptadas: OperacionBtsAceptada[],
  ) {
    const guardadas = await this.preparacion.guardar(contexto, aceptadas);
    for (const fila of aceptadas)
      if (!guardadas.has(fila.numeroFila))
        await this.descartar(contexto, {
          numeroFila: fila.numeroFila,
          causa: 'identidad',
          motivo: 'Identidad de vuelo BTS repetida',
          original: fila,
        });
    contexto.progreso.procesadas += guardadas.size;
  }
}

function mesCompleto({ periodo, progreso }: ContextoBts) {
  return (
    progreso.dias.size === diasDelMes(periodo) &&
    progreso.descartadas === progreso.sinCorrespondencia &&
    progreso.procesadas > progreso.descartadas
  );
}
