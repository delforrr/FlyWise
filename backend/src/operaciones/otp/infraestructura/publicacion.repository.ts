import {
  ultimoDiaDelMes,
  ahoraUtc,
} from '../../../infraestructura/postgres/timestamp.js';
import type {
  Database,
  Transaction,
} from '../../../infraestructura/postgres/db.js';
import { publicarOtp } from '../aplicacion/publicar-otp.js';

import type { Poblacion } from '../aplicacion/recalcular-pendientes.js';

export async function leerPublicacionesDelTramo(
  tx: Database | Transaction,
  { origenId, destinoId, periodo }: Omit<Poblacion, 'aerolineaId'>,
) {
  const filas = await tx.orm.public.MetricaRuta.where({
    origenId,
    destinoId,
    periodo: periodo + '-01',
  })
    .select(
      'aerolineaId',
      'ejecucionId',
      'actualizadoEn',
      'vuelosTotales',
      'fuentes',
    )
    .include('ejecucion', (ejecucion) =>
      ejecucion.select('id').include('servicio', (s) => s.select('proveedor')),
    )
    .all();
  return filas.map(({ ejecucion, ejecucionId, actualizadoEn, ...fila }) => ({
    ...fila,
    fuente: ejecucion?.servicio?.proveedor ?? null,
    ejecucionId: ejecucionId,
    actualizadoEn,
    actualizada: actualizadoEn !== null,
    incluyeOag: Array.isArray(fila.fuentes)
      ? fila.fuentes.includes('OAG')
      : fila.fuentes === 'OAG' ||
        (fila.fuentes !== null &&
          typeof fila.fuentes === 'object' &&
          Object.hasOwn(fila.fuentes, 'OAG')),
  }));
}

const LOTE_VUELOS = 1000;

const ESTADOS_OPERACION = [
  'ARRIVED',
  'CANCELLED',
  'DIVERTED',
  'UNKNOWN',
] as const;

function estadoValido(estado: string) {
  return (ESTADOS_OPERACION as readonly string[]).includes(estado);
}

/** Vuelos de la ejecución que publica la métrica, en lotes por id para no cargarlos todos. */
async function* leerVuelosDelTramo(
  tx: Transaction,
  clave: Pick<Poblacion, 'origenId' | 'destinoId' | 'aerolineaId'>,
  autoridad: { fuente: string; ejecucionId: string | null },
  { desde, hasta }: { desde: string; hasta: string },
) {
  // La publicación administrativa no tiene ejecución: recalcula sin operaciones.
  const { ejecucionId } = autoridad;
  if (!ejecucionId) return;
  let ultimoId = '';
  for (;;) {
    const lote = await tx.orm.public.Vuelo.where({ ...clave, ejecucionId })
      .where((v) => v.fechaVuelo.gte(desde))
      .where((v) => v.fechaVuelo.lte(hasta))
      .where((v) => v.id.gt(ultimoId))
      .select('id', 'estado', 'demoraLlegadaMinutos')
      .orderBy((v) => v.id.asc())
      .limit(LOTE_VUELOS)
      .all();
    yield lote.map((vuelo) => {
      if (!estadoValido(vuelo.estado))
        throw new Error('Estado de operación inválido para calcular OTP');
      return {
        ...vuelo,
        estado: vuelo.estado,
        fuente: autoridad.fuente,
      };
    });
    if (lote.length < LOTE_VUELOS) break;
    ultimoId = lote[lote.length - 1].id;
  }
}

export async function escribirPublicacion(
  tx: Transaction,
  { periodo, origenId, destinoId, aerolineaId }: Poblacion,
  autoridad: { fuente: string; ejecucionId: string | null },
) {
  const desde = periodo + '-01';
  const hasta = ultimoDiaDelMes(desde);
  const clave = { origenId, destinoId, aerolineaId, periodo: desde };
  return publicarOtp(
    {
      leer: () =>
        leerVuelosDelTramo(
          tx,
          { origenId, destinoId, aerolineaId },
          autoridad,
          { desde, hasta },
        ),
      async publicar(resumen, fuentes) {
        const valores = {
          vuelosTotales: resumen.total,
          vuelosCancelados: resumen.cancelados,
          vuelosDesviados: resumen.desviados,
          vuelosPuntuales: resumen.puntuales,
          vuelosSinEvidencia: resumen.sinEvidencia,
          vuelosSinEstado: resumen.sinEstado,
          demoraLlegadaTotalMinutos: resumen.demoraTotal,
          fuentes,
          ejecucionId: autoridad.ejecucionId || null,
          actualizadoEn: ahoraUtc(),
          pendiente: false,
          errorActualizacion: null,
        };
        await tx.orm.public.MetricaRuta.select('periodo').upsert({
          create: { ...clave, ...valores },
          update: valores,
        });
      },
    },
    autoridad.fuente,
  );
}
