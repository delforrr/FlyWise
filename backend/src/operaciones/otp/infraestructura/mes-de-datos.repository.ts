import { and } from '@prisma/orm-postgres/orm-client';
import type { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { periodosHaciaAtras } from '../../dominio/periodos.js';
import { clavePar } from '../dominio/puntualidad-ruta.js';

/** Cuántos meses atrás se busca cuando el mes pedido no tiene datos de una ruta. */
const MESES_DE_RESPALDO = 3;

type Par = { origenId: string; destinoId: string };

/**
 * De qué mes salen los datos de cada par: el pedido o, si no tiene, el anterior más
 * reciente dentro del respaldo. Es la única regla, para que el color, el detalle y el
 * filtro de riesgo no se contradigan. Los pares sin datos quedan con el mes pedido.
 * Devuelve los pares agrupados por mes (`AAAA-MM`).
 */
export async function paresPorMesDeDatos<T extends Par>(
  prisma: PrismaService,
  periodo: string,
  pares: T[],
  aerolineaId?: string,
) {
  const meses = pares.length
    ? await mesMasReciente(prisma, periodo, pares, aerolineaId)
    : new Map<string, string>();
  const porMes = new Map<string, T[]>();
  for (const par of pares) {
    const mes = meses.get(clavePar(par)) ?? periodo;
    const grupo = porMes.get(mes);
    if (grupo) grupo.push(par);
    else porMes.set(mes, [par]);
  }
  return porMes;
}

async function mesMasReciente(
  prisma: PrismaService,
  periodo: string,
  pares: Par[],
  aerolineaId?: string,
) {
  const ventana = periodosHaciaAtras(periodo, MESES_DE_RESPALDO + 1);
  const filas = await prisma.models.MetricaRuta.where((m) =>
    and(
      m.periodo.gte(`${ventana.at(-1)}-01`),
      m.periodo.lte(`${periodo}-01`),
      m.actualizadoEn.isNotNull(),
      m.vuelosTotales.gt(0),
      m.origenId.in([...new Set(pares.map((p) => p.origenId))]),
      m.destinoId.in([...new Set(pares.map((p) => p.destinoId))]),
      ...(aerolineaId ? [m.aerolineaId.eq(aerolineaId)] : []),
    ),
  )
    .select('origenId', 'destinoId', 'periodo')
    .all();
  const meses = new Map<string, string>();
  for (const fila of filas) {
    const clave = clavePar(fila);
    const mes = fila.periodo.slice(0, 7);
    if (mes > (meses.get(clave) ?? '')) meses.set(clave, mes);
  }
  return meses;
}
