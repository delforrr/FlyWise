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
import {
  cargaIncompleta,
  progresoTramosOag,
  type ProgresoTramosOag,
} from '../aplicacion/progreso-tramos-oag.js';

const fuente = 'OAG';
export const CAMPO_AEROLINEA = 'aerolinea';
const LOTE = 1000;

/** Otra carga con OAG publicó el tramo después de iniciarse la interrumpida. */
export async function hayPublicacionPosterior(
  tx: Transaction,
  alcance: TramoOag,
  { ejecucionId, desde }: { ejecucionId: string; desde: string },
) {
  await bloquear(tx, 'metricas');
  const publicaciones = await leerPublicacionesDelTramo(tx, alcance);
  return publicaciones.some(
    (actual) =>
      actual.incluyeOag &&
      actual.ejecucionId !== ejecucionId &&
      actual.actualizadoEn !== null &&
      actual.actualizadoEn > desde,
  );
}

function codigosAerolineaValidos(iata?: string, icao?: string) {
  if (!iata && !icao) return false;
  return (
    (!iata || /^[A-Z0-9]{2}$/.test(iata)) &&
    (!icao || /^[A-Z0-9]{3}$/.test(icao))
  );
}

/** Una muestra por código de aerolínea que el catálogo no reconoció. */
async function guardarSinReconocer(
  tx: Transaction,
  { id, intento }: { id: string; intento: number },
  progreso: ProgresoOag,
) {
  const sinReconocer = Object.entries(progreso.sinReconocer ?? {}).slice(
    0,
    MAX_MUESTRAS_DESCARTADAS,
  );
  if (!sinReconocer.length) return;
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
}

/** Resumen de la lectura: páginas y filas, y cuántos tramos quedaron cortados por la cuota. */
function mensajeLectura({ tramos, paginas, filas }: ProgresoTramosOag) {
  const contar = (estado: string) =>
    tramos.filter((tramo) => tramo.estado === estado).length;
  const base = `${paginas} páginas, ${filas} filas recibidas`;
  if (contar('completo') + contar('sin-datos') === tramos.length)
    return `OAG completó la paginación: ${base}`;
  return `OAG dejó tramos sin completar: ${base}; ${contar('completo')} completos, ${contar('parcial')} parciales, ${contar('sin-cuota')} sin cuota, ${contar('sin-datos')} sin datos y ${contar('interrumpido')} interrumpidos por fallos`;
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
      await guardarSinReconocer(tx, { id, intento }, progreso);
      const informe = progresoTramosOag(
        preparados.map(({ alcance }) => alcance),
        preparados,
        progreso,
      );
      await tx.orm.public.Ejecucion.where({ id, intento }).update({
        estado: 'ready',
        filasTotales: progreso.total,
        filasProcesadas: procesadas,
        filasDescartadas: progreso.descartadas,
        filasInsertadas: insertadas,
        // Cobertura por tramo: la lee la publicación para marcar los tramos parciales.
        resultado: informe,
      });
      await tx.orm.public.EventoEjecucion.create({
        ejecucionId: id,
        intento,
        nivel: cargaIncompleta(preparados) ? 'warn' : 'info',
        mensaje: mensajeLectura(informe),
      });
    });
  }

  /**
   * La aerolínea que identifican los códigos, o null si faltan, son inválidos o no
   * señalan a una sola. Con ambos deben coincidir en la misma: así un IATA compartido
   * (la de pasajeros y su filial de carga) no descarta los vuelos.
   */
  async resolverAerolinea({ iata, icao }: Codigos): Promise<string | null> {
    if (!codigosAerolineaValidos(iata, icao)) return null;
    const encontradas = await this.prisma.models.Aerolinea.where({
      ...(iata && { iata }),
      ...(icao && { icao }),
      archivadoEn: null,
    })
      .limit(2)
      .all();
    return encontradas.length === 1 ? encontradas[0].id : null;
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
