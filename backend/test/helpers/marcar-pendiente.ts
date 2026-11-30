import type { Transaction } from '../../src/infrastructure/postgres/db.js';
import type { Operacion } from '../../src/entities/vuelos/domain/operacion.js';

/** Marca pendiente una métrica mensual sin pasar por publicación (fixture de pruebas). */
export async function marcarPendiente(
  tx: Transaction,
  operacion: Pick<
    Operacion,
    'origenId' | 'destinoId' | 'aerolineaId' | 'fechaVuelo'
  >,
) {
  const { origenId, destinoId, aerolineaId, fechaVuelo } = operacion;
  await tx.orm.public.MetricaRuta.select('periodo').upsert({
    create: {
      origenId,
      destinoId,
      aerolineaId,
      periodo: fechaVuelo.slice(0, 7) + '-01',
      vuelosTotales: 0,
      pendiente: true,
    },
    update: { pendiente: true, errorActualizacion: null },
  });
}
