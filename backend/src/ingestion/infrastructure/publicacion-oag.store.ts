import { ahoraUtc } from '../../infrastructure/postgres/timestamp.js';
import {
  bloquearCambiosMetricas,
  leerPublicacionesDelTramo,
} from '../../metrics/infrastructure/publicacion.store.js';
import { publicarPoblacionesCandidatas } from '../../metrics/infrastructure/poblaciones-candidatas.store.js';
import { Injectable } from '@nestjs/common';
import { avisarCambio } from '../../infrastructure/cache/cambios-publicados.js';
import { PrismaService } from '../../infrastructure/postgres/prisma.service.js';
import type { Transaction } from '../../infrastructure/postgres/db.js';
import { guardarObservaciones } from '../../vuelos/observaciones.store.js';
import {
  alcanceDe,
  type Codigos,
  type ProgresoOag,
  type TramoLeido,
  type TramoOag,
} from '../application/oag/alcance-oag.js';
import type { RepositorioCargaOag } from '../application/oag/cargar-oag.js';

const fuente = 'OAG';
const LOTE = 1000;

@Injectable()
export class PublicacionOagStore implements RepositorioCargaOag {
  constructor(private readonly prisma: PrismaService) {}

  guardar(
    id: string,
    intento: number,
    preparados: TramoLeido[],
    progreso: ProgresoOag,
  ) {
    return this.prisma.db.transaction(async (tx) => {
      await bloquearCambiosMetricas(tx);
      const activa = await tx.orm.public.EjecucionEtl.where({
        id,
        intento,
        estado: 'running',
        listaParaPublicar: false,
      })
        .select('id')
        .forUpdate()
        .first();
      if (!activa) return;
      let insertadas = 0;
      let procesadas = 0;
      for (const preparada of preparados) {
        procesadas += preparada.observaciones.length;
        for (
          let inicio = 0;
          inicio < preparada.observaciones.length;
          inicio += LOTE
        ) {
          const lote = await guardarObservaciones(
            tx,
            preparada.observaciones.slice(inicio, inicio + LOTE),
            id,
          );
          insertadas += lote.insertadas;
        }
      }
      progreso.descartadas = progreso.total - procesadas;
      await tx.orm.public.EjecucionEtl.where({ id, intento }).update({
        listaParaPublicar: true,
        filasTotales: progreso.total,
        filasProcesadas: procesadas,
        filasDescartadas: progreso.descartadas,
        filasInsertadas: insertadas,
      });
      await tx.orm.public.EventoEjecucionEtl.create({
        ejecucionId: id,
        intento,
        nivel: 'info',
        mensaje: `OAG completó la paginación: ${progreso.paginas} páginas, ${progreso.total} filas recibidas`,
      });
    });
  }

  async hayPublicacionPosterior(
    tx: Transaction,
    alcance: TramoOag,
    iniciadoEn: string,
  ) {
    await bloquearCambiosMetricas(tx);
    const publicaciones = await leerPublicacionesDelTramo(tx, alcance);
    return publicaciones.some(
      (actual) =>
        actual.incluyeOag &&
        actual.actualizadoEn !== null &&
        actual.actualizadoEn > iniciadoEn,
    );
  }

  async resolverAerolinea({ iata, icao }: Codigos): Promise<string | null> {
    if (iata && !/^[A-Z0-9]{2}$/.test(iata)) return null;
    if (icao && !/^[A-Z0-9]{3}$/.test(icao)) return null;
    if (!iata && !icao) return null;
    const aerolineas = this.prisma.models.Aerolinea;
    const ids: string[] = [];
    for (const [campo, codigo] of [
      ['iata', iata],
      ['icao', icao],
    ] as const) {
      if (!codigo) continue;
      const rows = await aerolineas
        .where({ [campo]: codigo, archivadoEn: null })
        .limit(2)
        .all();
      if (rows.length > 1) return null;
      if (rows[0]) ids.push(rows[0].id);
      else if (iata && icao) return null;
    }
    return ids.length && ids.every((id) => id === ids[0]) ? ids[0] : null;
  }

  async publicar(id: string, intento: number) {
    await this.publicarEnTransaccion(id, intento);
    await avisarCambio('metricas');
  }

  private publicarEnTransaccion(id: string, intento: number) {
    return this.prisma.db.transaction(async (tx) => {
      await bloquearCambiosMetricas(tx);
      const registro = await tx.orm.public.EjecucionEtl.where({
        id,
        intento,
        estado: 'running',
        listaParaPublicar: true,
      })
        .forUpdate()
        .first();
      if (!registro) return;
      const alcance = alcanceDe(registro.instantaneaConfiguracion);
      if (!alcance?.periodo)
        throw new Error('Falta el alcance de publicación OAG');
      let poblacionesPublicadas = 0;
      for (const tramo of [alcance, ...(alcance.otrosTramos ?? [])]) {
        const autorizadas = new Set(tramo.autorizarCambioFuente);
        poblacionesPublicadas += await publicarPoblacionesCandidatas(
          tx,
          tramo.periodo,
          id,
          fuente,
          ({ aerolineaId }) => autorizadas.has(aerolineaId),
          tramo,
          { conservarAusentes: true },
        );
      }
      await tx.orm.public.EjecucionEtl.where({ id }).update({
        estado: 'completed',
        mensajeError: null,
        listaParaPublicar: false,
        finalizadoEn: ahoraUtc(),
      });
      await tx.orm.public.EventoEjecucionEtl.create({
        ejecucionId: id,
        intento,
        nivel: 'success',
        mensaje:
          registro.filasProcesadas === 0
            ? `OAG sin datos: ${registro.filasDescartadas} descartes`
            : `OAG guardó ${registro.filasProcesadas} operaciones, con ${registro.filasDescartadas} descartes y ${poblacionesPublicadas} poblaciones publicadas`,
      });
    });
  }
}
