import {
  ultimoDiaDelMes,
  ahoraUtc,
} from '../../infrastructure/postgres/timestamp.js';
import type {
  Database,
  Transaction,
} from '../../infrastructure/postgres/db.js';
import { publicarOtp } from '../application/publicar-otp.js';

import type { Poblacion } from '../application/recalcular-pendientes.js';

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
      async *leer() {
        // La publicación administrativa no tiene ejecución: recalcula sin operaciones.
        const ejecucionId = autoridad.ejecucionId;
        if (!ejecucionId) return;
        let ultimoId = '';
        for (;;) {
          const lote = await tx.orm.public.Vuelo.where({
            origenId,
            destinoId,
            aerolineaId,
            ejecucionId,
          })
            .where((v) => v.fechaVuelo.gte(desde))
            .where((v) => v.fechaVuelo.lte(hasta))
            .where((v) => v.id.gt(ultimoId))
            .select('id', 'estado', 'demoraLlegadaMinutos')
            .orderBy((v) => v.id.asc())
            .limit(1000)
            .all();
          yield lote.map((vuelo) => {
            if (
              vuelo.estado !== 'ARRIVED' &&
              vuelo.estado !== 'CANCELLED' &&
              vuelo.estado !== 'DIVERTED' &&
              vuelo.estado !== 'UNKNOWN'
            ) {
              throw new Error('Estado de operación inválido para calcular OTP');
            }
            return { ...vuelo, estado: vuelo.estado, fuente: autoridad.fuente };
          });
          if (lote.length < 1000) break;
          ultimoId = lote[lote.length - 1].id;
        }
      },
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
