import { MAX_MUESTRAS_DESCARTADAS } from '../../../ingesta/aplicacion/descartes.js';
import { enLotes } from '../../../common/utilidades/lotes.js';
import { bloquear } from '../../../infraestructura/postgres/bloqueo-transaccional.js';
import { EjecucionesRepository } from '../../../ingesta/ejecuciones/ejecuciones.repository.js';
import { leerPublicacionesDelTramo } from '../../../operaciones/otp/infraestructura/publicacion.repository.js';
import { publicarPoblacionesCandidatas } from '../../../operaciones/otp/infraestructura/poblaciones-candidatas.repository.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { guardarObservaciones } from '../../../operaciones/vuelos/infraestructura/observaciones.repository.js';
import {
  alcanceDe,
  type Codigos,
  type ProgresoOag,
  type TramoLeido,
  type TramoOag,
} from '../aplicacion/alcance-oag.js';
import type { RepositorioCargaOag } from '../aplicacion/repositorio-carga-oag.js';

const fuente = 'OAG';
export const CAMPO_AEROLINEA = 'aerolinea';
const LOTE = 1000;

/** Otra carga con OAG publicó el tramo después de iniciarse la interrumpida. */
export async function hayPublicacionPosterior(
  tx: Transaction,
  alcance: TramoOag,
  iniciadoEn: string,
) {
  await bloquear(tx, 'metricas');
  const publicaciones = await leerPublicacionesDelTramo(tx, alcance);
  return publicaciones.some(
    (actual) =>
      actual.incluyeOag &&
      actual.actualizadoEn !== null &&
      actual.actualizadoEn > iniciadoEn,
  );
}

function codigosAerolineaValidos(iata?: string, icao?: string) {
  if (!iata && !icao) return false;
  return (
    (!iata || /^[A-Z0-9]{2}$/.test(iata)) &&
    (!icao || /^[A-Z0-9]{3}$/.test(icao))
  );
}

@Injectable()
export class PublicacionOagRepository implements RepositorioCargaOag {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ejecuciones: EjecucionesRepository,
  ) {}

  guardar(
    id: string,
    intento: number,
    preparados: TramoLeido[],
    progreso: ProgresoOag,
  ) {
    return this.prisma.db.transaction(async (tx) => {
      await bloquear(tx, 'metricas');
      const activa = await tx.orm.public.Ejecucion.where({
        id,
        intento,
        estado: 'running',
      })
        .select('id')
        .forUpdate()
        .first();
      if (!activa) return;
      let insertadas = 0;
      let procesadas = 0;
      for (const preparada of preparados) {
        procesadas += preparada.observaciones.length;
        for (const observaciones of enLotes(preparada.observaciones, LOTE)) {
          const lote = await guardarObservaciones(tx, observaciones, id);
          insertadas += lote.insertadas;
        }
      }
      progreso.descartadas = progreso.total - procesadas;
      const sinReconocer = Object.entries(progreso.sinReconocer ?? {}).slice(
        0,
        MAX_MUESTRAS_DESCARTADAS,
      );
      if (sinReconocer.length)
        await tx.orm.public.MuestraDescartada.createAndCount(
          sinReconocer.map(([codigo, filas], indice) => ({
            ejecucionId: id,
            intento,
            numeroFila: indice + 1,
            campo: CAMPO_AEROLINEA,
            motivo: 'Aerolínea sin reconocer',
            muestraOriginal: JSON.stringify({ codigo, filas }),
          })),
        );
      await tx.orm.public.Ejecucion.where({ id, intento }).update({
        estado: 'ready',
        filasTotales: progreso.total,
        filasProcesadas: procesadas,
        filasDescartadas: progreso.descartadas,
        filasInsertadas: insertadas,
      });
      await tx.orm.public.EventoEjecucion.create({
        ejecucionId: id,
        intento,
        nivel: 'info',
        mensaje: `OAG completó la paginación: ${progreso.paginas} páginas, ${progreso.total} filas recibidas`,
      });
    });
  }

  /** La aerolínea que identifican los códigos, o null si faltan, son inválidos o son ambiguos. */
  async resolverAerolinea({ iata, icao }: Codigos): Promise<string | null> {
    if (!codigosAerolineaValidos(iata, icao)) return null;
    const ambos = Boolean(iata && icao);
    const ids: string[] = [];
    for (const [campo, codigo] of [
      ['iata', iata],
      ['icao', icao],
    ] as const) {
      if (!codigo) continue;
      const encontradas = await this.prisma.models.Aerolinea.where({
        [campo]: codigo,
        archivadoEn: null,
      })
        .limit(2)
        .all();
      if (encontradas.length > 1 || (ambos && !encontradas.length)) return null;
      ids.push(...encontradas.map(({ id }) => id));
    }
    return ids.length && ids.every((id) => id === ids[0]) ? ids[0] : null;
  }

  publicar(id: string, intento: number) {
    return this.ejecuciones.publicarLista(id, intento, async (tx, registro) => {
      const alcance = alcanceDe(registro.instantaneaConfiguracion);
      if (!alcance?.periodo)
        throw new Error('Falta el alcance de publicación OAG');
      let poblacionesPublicadas = 0;
      for (const tramo of [alcance, ...(alcance.otrosTramos ?? [])]) {
        const autorizadas = new Set(tramo.autorizarCambioFuente);
        poblacionesPublicadas += await publicarPoblacionesCandidatas(
          tx,
          { periodo: tramo.periodo, ejecucionId: id, fuente },
          ({ aerolineaId }) => autorizadas.has(aerolineaId),
          { tramo, conservarAusentes: true },
        );
      }
      return registro.filasProcesadas === 0
        ? `OAG sin datos: ${registro.filasDescartadas} descartes`
        : `OAG guardó ${registro.filasProcesadas} operaciones, con ${registro.filasDescartadas} descartes y ${poblacionesPublicadas} poblaciones publicadas`;
    });
  }
}
