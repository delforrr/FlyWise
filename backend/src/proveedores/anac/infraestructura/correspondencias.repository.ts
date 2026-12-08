import { desplazamiento } from '../../../common/utilidades/paginacion.js';
import type { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { SERVICIO_ANAC_ID } from '../../../ingesta/servicios/servicios.constants.js';

export interface FiltroCorrespondencias {
  periodo: string;
  pagina: number;
  limite: number;
  estado?: 'pendiente' | 'vinculada';
}

/**
 * Movimientos por código (como origen o destino) del mes publicado. Son unos
 * cientos de códigos: se agregan en la base y se combinan en memoria.
 */
export async function traficoPorCodigo(prisma: PrismaService, periodo: string) {
  const publicacion = await prisma.models.Publicacion.select(
    'ejecucionId',
  ).first({ servicioId: SERVICIO_ANAC_ID, periodo });
  const trafico = new Map<string, number>();
  if (!publicacion) return trafico;
  const { db } = prisma;
  const delMes = db.sql.public.movimientos_aeropuerto
    .select()
    .where((m, sql) => sql.eq(m.ejecucion_id, publicacion.ejecucionId));
  const grupos = await Promise.all(
    (['origen', 'destino'] as const).map((extremo) =>
      db.query(
        delMes
          .select((m) => ({ codigo: m[extremo] }))
          .select('movimientos', (_m, sql) => sql.count())
          .groupBy('codigo')
          .build(),
      ),
    ),
  );
  for (const { codigo, movimientos } of grupos.flat())
    trafico.set(codigo, (trafico.get(codigo) ?? 0) + Number(movimientos));
  return trafico;
}

/** Identidades ANAC de esos códigos. */
export function identidadesAnac(prisma: PrismaService, codigos: string[]) {
  return prisma.models.IdentidadAeropuerto.where({ proveedor: 'ANAC' })
    .where((i) => i.identificador.in(codigos))
    .include('aeropuerto', (a) => a.select('nombre'))
    .all();
}

/** Códigos del mes con su vínculo, de mayor a menor tráfico. */
export async function correspondenciasAnac(
  prisma: PrismaService,
  filtro: FiltroCorrespondencias,
) {
  const trafico = await traficoPorCodigo(prisma, filtro.periodo);
  const identidades = trafico.size
    ? await identidadesAnac(prisma, [...trafico.keys()])
    : [];
  const porCodigo = new Map(identidades.map((i) => [i.identificador, i]));
  const filas = [...trafico]
    .map(([codigo, movimientos]) => {
      const identidad = porCodigo.get(codigo);
      return {
        codigo,
        movimientos,
        aeropuertoId: identidad?.aeropuertoId ?? null,
        nombre: identidad?.aeropuerto?.nombre ?? null,
      };
    })
    .filter(
      (fila) =>
        !filtro.estado ||
        (filtro.estado === 'vinculada') === (fila.aeropuertoId !== null),
    )
    .sort(
      (a, b) =>
        b.movimientos - a.movimientos || a.codigo.localeCompare(b.codigo),
    );
  const desde = desplazamiento(filtro);
  return {
    datos: filas.slice(desde, desde + filtro.limite),
    total: filas.length,
  };
}
