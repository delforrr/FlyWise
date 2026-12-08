import { enLotes } from '../../../common/utilidades/lotes.js';
import type { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { MAX_PARES_MAPA, type ParRutaDto } from '../dto/consulta-mapa.dto.js';
import {
  clasificarOtp,
  demoraPromedioMin,
  elegiblesOtp,
  otpDeAerolinea,
  tasaCancelacion,
} from '../dominio/otp.js';
import {
  clavePar,
  type PuntualidadAerolinea,
} from '../dominio/puntualidad-ruta.js';

/** Métricas publicadas del mes para un lote de pares dirigidos. */
function filasDelLote(
  db: PrismaService['db'],
  fecha: string,
  lote: ParRutaDto[],
) {
  return db.query(
    db.sql.public.metricas_ruta
      .select()
      .where((m, sql) =>
        sql.and(
          sql.eq(m.periodo, fecha),
          sql.ne(m.actualizado_en, null),
          sql.gt(m.vuelos_totales, 0),
          sql.or(
            ...lote.map((par) =>
              sql.and(
                sql.eq(m.origen_id, par.origenId),
                sql.eq(m.destino_id, par.destinoId),
              ),
            ),
          ),
        ),
      )
      .select((m) => ({
        origenId: m.origen_id,
        destinoId: m.destino_id,
        aerolineaId: m.aerolinea_id,
        fuentes: m.fuentes,
        vuelosTotales: m.vuelos_totales,
        vuelosCancelados: m.vuelos_cancelados,
        vuelosPuntuales: m.vuelos_puntuales,
        vuelosSinEvidencia: m.vuelos_sin_evidencia,
        vuelosSinEstado: m.vuelos_sin_estado,
        vuelosDesviados: m.vuelos_desviados,
        demoraLlegadaTotalMinutos: m.demora_llegada_total_minutos,
      }))
      .build(),
  );
}

/** Resultado publicado por aerolínea de cada par: clave del par → IATA → resultado. */
export async function leerPuntualidadPorAerolinea(
  prisma: PrismaService,
  periodo: string,
  pares: ParRutaDto[],
) {
  const resultado = new Map<string, Map<string, PuntualidadAerolinea>>();
  if (!pares.length) return resultado;
  const fecha = periodo + '-01';
  const filas = (
    await Promise.all(
      enLotes(pares, MAX_PARES_MAPA).map((lote) =>
        filasDelLote(prisma.db, fecha, lote),
      ),
    )
  ).flat();
  if (!filas.length) return resultado;
  const aerolineas = await prisma.models.Aerolinea.where((a) =>
    a.id.in([...new Set(filas.map((fila) => fila.aerolineaId))]),
  )
    .select('id', 'iata')
    .all();
  const iataPorId = new Map(aerolineas.map(({ id, iata }) => [id, iata]));
  for (const fila of filas) {
    const iata = iataPorId.get(fila.aerolineaId);
    if (!iata) continue;
    const elegibles = elegiblesOtp(
      fila.vuelosTotales,
      fila.vuelosCancelados,
      fila.vuelosSinEvidencia,
    );
    const otp15 = otpDeAerolinea(fila.vuelosPuntuales, elegibles, fila.fuentes);
    const clave = clavePar(fila);
    const mapa =
      resultado.get(clave) ?? new Map<string, PuntualidadAerolinea>();
    mapa.set(iata, {
      otp15,
      nivel: clasificarOtp(otp15, fila.vuelosTotales),
      tasaCancelacion: tasaCancelacion(
        fila.vuelosTotales,
        fila.vuelosCancelados,
        fila.vuelosSinEstado,
      ),
      demoraPromedioMin: demoraPromedioMin(
        Number(fila.demoraLlegadaTotalMinutos),
        elegibles,
        fila.vuelosDesviados,
      ),
    });
    resultado.set(clave, mapa);
  }
  return resultado;
}
