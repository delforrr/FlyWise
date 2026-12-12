import { Injectable } from '@nestjs/common';
import type { ObservacionVuelo } from '../../../operaciones/dominio/operacion.js';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { bloquear } from '../../../infraestructura/postgres/bloqueo-transaccional.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { VuelosService } from '../../../operaciones/vuelos/vuelos.service.js';
import type { OperacionVra } from '../adaptador/operacion-vra.js';
import type { ContextoVra } from '../progreso-vra.js';
import { verificarIntentoVra } from './verificar-intento.js';

const LOTE_PREPARADAS = 1000;

export type OperacionVraAceptada = OperacionVra & {
  origenId: string;
  destinoId: string;
  aerolineaId: string;
};

/** Operación preparada → observación de vuelo; la escribió este mismo módulo. */
function observacionDe(
  identidad: string,
  observacion: unknown,
): ObservacionVuelo {
  const fila = observacion as OperacionVraAceptada;
  return {
    fechaVuelo: fila.fechaVuelo,
    numeroVuelo: fila.numeroVuelo,
    origenId: fila.origenId,
    destinoId: fila.destinoId,
    aerolineaId: fila.aerolineaId,
    estado: fila.estado,
    demoraLlegadaMinutos: fila.demoraLlegadaMinutos,
    horarios: fila.horarios,
    idRegistroFuente: identidad,
  };
}

/** Operaciones del mes ya resueltas, a la espera de pasar a vuelos en una sola transacción. */
@Injectable()
export class PreparacionVraRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vuelos: VuelosService,
  ) {}

  descartar(tx: Transaction, ejecucionId: string) {
    return tx.orm.public.PreparacionAnacBrasil.where({
      ejecucionId,
    }).deleteAndCount();
  }

  /** Guarda las aceptadas; devuelve los números de fila que no repetían una identidad. */
  async guardar(
    { ejecucionId, intento }: ContextoVra,
    aceptadas: OperacionVraAceptada[],
  ) {
    const preparadas = await this.prisma.db.transaction(async (tx) => {
      await verificarIntentoVra(tx, ejecucionId, intento);
      return tx.orm.public.PreparacionAnacBrasil.select('numeroFila').createAll(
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
    { ejecucionId, intento, progreso }: ContextoVra,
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

  /**
   * Pasa el mes a vuelos y deja la ejecución `ready`: la recuperación la publica. A diferencia
   * de BTS, los descartes no frenan la publicación: el VRA incluye aeródromos y empresas que
   * el catálogo no tiene, y la puntualidad de lo resuelto sigue siendo válida.
   */
  pasarAVuelos(contexto: ContextoVra, checksumFuente: string) {
    const { ejecucionId, intento, periodo, progreso } = contexto;
    const { total, procesadas, descartadas } = progreso;
    return this.prisma.db.transaction(async (tx) => {
      await bloquear(tx, 'anac-brasil');
      await verificarIntentoVra(tx, ejecucionId, intento);
      const insertadas = await this.importar(tx, ejecucionId);
      await tx.orm.public.Ejecucion.where({ id: ejecucionId, intento }).update({
        estado: 'ready',
        filasTotales: total,
        filasProcesadas: procesadas,
        filasInsertadas: insertadas,
        filasDescartadas: descartadas,
        checksumFuente,
      });
      await tx.orm.public.EventoEjecucion.create({
        ejecucionId,
        intento,
        nivel: 'info',
        mensaje: `VRA ${periodo}: ${procesadas} operaciones aceptadas. ${progreso.resumenDescartes()}`,
      });
      await this.descartar(tx, ejecucionId);
      return { procesadas, insertadas, descartadas };
    });
  }

  private async importar(tx: Transaction, ejecucionId: string) {
    let cursor = '';
    let insertadas = 0;
    for (;;) {
      const filas = await tx.orm.public.PreparacionAnacBrasil.where({
        ejecucionId,
      })
        .where((fila) => fila.identidad.gt(cursor))
        .select('identidad', 'observacion')
        .orderBy((fila) => fila.identidad.asc())
        .limit(LOTE_PREPARADAS)
        .all();
      if (!filas.length) break;
      const observaciones = filas.map(({ identidad, observacion }) =>
        observacionDe(identidad, observacion),
      );
      insertadas += (
        await this.vuelos.importarLote(observaciones, ejecucionId, tx)
      ).insertadas;
      cursor = filas[filas.length - 1].identidad;
    }
    return insertadas;
  }
}
