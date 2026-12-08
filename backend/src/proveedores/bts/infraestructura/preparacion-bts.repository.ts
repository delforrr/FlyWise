import { Injectable } from '@nestjs/common';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { bloquear } from '../../../infraestructura/postgres/bloqueo-transaccional.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { ahoraUtc } from '../../../infraestructura/postgres/timestamp.js';
import { VuelosService } from '../../../operaciones/vuelos/vuelos.service.js';
import type { OperacionBts } from '../adaptador/operacion-bts.js';
import type { ContextoBts } from '../progreso-bts.js';
import { operacionPreparada } from './operacion-preparada.js';
import { verificarIntentoBts } from './verificar-intento.js';

const LOTE_PREPARADAS = 1000;

export type OperacionBtsAceptada = OperacionBts & {
  origenId: string;
  destinoId: string;
  aerolineaId: string;
};

/** Operaciones del mes ya validadas, a la espera de pasar a vuelos en una sola transacción. */
@Injectable()
export class PreparacionBtsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vuelos: VuelosService,
  ) {}

  descartar(tx: Transaction, ejecucionId: string) {
    return tx.orm.public.PreparacionBts.where({ ejecucionId }).deleteAndCount();
  }

  /** Guarda las operaciones aceptadas; devuelve los números de fila que no estaban repetidos. */
  async guardar(
    { ejecucionId, intento }: ContextoBts,
    aceptadas: OperacionBtsAceptada[],
  ) {
    const preparadas = await this.prisma.db.transaction(async (tx) => {
      await verificarIntentoBts(tx, ejecucionId, intento);
      return tx.orm.public.PreparacionBts.select('numeroFila').createAll(
        aceptadas.map((fila) => ({
          ejecucionId,
          identidad: fila.identidad,
          numeroFila: fila.numeroFila,
          observacion: fila,
        })),
        { onConflict: 'skip' },
      );
    });
    return new Set(preparadas.map(({ numeroFila }) => numeroFila));
  }

  actualizarProgreso(
    { ejecucionId, intento, progreso }: ContextoBts,
    filasTotales = progreso.totalEstimado(),
  ) {
    return this.prisma.models.Ejecucion.where({
      id: ejecucionId,
      intento,
      estado: 'running',
    }).update({
      filasTotales,
      filasProcesadas: progreso.procesadas,
      filasDescartadas: progreso.descartadas,
    });
  }

  /** Pasa las operaciones preparadas a vuelos y deja la ejecución lista para publicar. */
  pasarAVuelos(contexto: ContextoBts, checksumFuente: string) {
    const { ejecucionId, intento, periodo, progreso } = contexto;
    const { total, procesadas, descartadas } = progreso;
    return this.prisma.db.transaction(async (tx) => {
      await bloquear(tx, 'bts');
      await verificarIntentoBts(tx, ejecucionId, intento);
      const insertadas = await this.importar(tx, ejecucionId);
      const listaParaPublicar = descartadas === 0;
      await tx.orm.public.Ejecucion.where({ id: ejecucionId, intento }).update({
        estado: listaParaPublicar ? 'ready' : 'completed',
        finalizadoEn: listaParaPublicar ? null : ahoraUtc(),
        filasTotales: total,
        filasProcesadas: procesadas,
        filasInsertadas: insertadas,
        filasDescartadas: descartadas,
        checksumFuente,
      });
      await tx.orm.public.EventoEjecucion.create({
        ejecucionId,
        intento,
        nivel: listaParaPublicar ? 'info' : 'warn',
        mensaje: `Mes BTS ${periodo}: ${procesadas} operaciones aceptadas. ${progreso.resumenDescartes()}`,
      });
      await this.descartar(tx, ejecucionId);
      return { procesadas, insertadas, descartadas };
    });
  }

  private async importar(tx: Transaction, ejecucionId: string) {
    let cursor = '',
      insertadas = 0;
    for (;;) {
      const filas = await tx.orm.public.PreparacionBts.where({ ejecucionId })
        .where((fila) => fila.identidad.gt(cursor))
        .select('identidad', 'observacion')
        .orderBy((fila) => fila.identidad.asc())
        .limit(LOTE_PREPARADAS)
        .all();
      if (!filas.length) break;
      const observaciones = filas.map(({ identidad, observacion }) =>
        operacionPreparada(identidad, observacion),
      );
      insertadas += (
        await this.vuelos.importarLote(observaciones, ejecucionId, tx)
      ).insertadas;
      cursor = filas[filas.length - 1].identidad;
    }
    return insertadas;
  }
}
