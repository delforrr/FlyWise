import { Injectable } from '@nestjs/common';
import { desplazamiento } from '../../../common/utilidades/paginacion.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { SERVICIO_ANAC_ID } from '../../../ingesta/servicios/servicios.constants.js';
import { ahoraUtc } from '../../../infraestructura/postgres/timestamp.js';

export type EstadoCorrespondencia = 'pendiente' | 'vinculada' | 'rechazada';

export interface FiltroCorrespondencias {
  periodo: string;
  pagina: number;
  limite: number;
  estado?: EstadoCorrespondencia;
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
        rechazado: !identidad?.aeropuertoId && Boolean(identidad?.rechazadoEn),
      };
    })
    .filter((fila) => !filtro.estado || estadoDe(fila) === filtro.estado)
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

function estadoDe(fila: {
  aeropuertoId: string | null;
  rechazado: boolean;
}): EstadoCorrespondencia {
  if (fila.aeropuertoId) return 'vinculada';
  return fila.rechazado ? 'rechazada' : 'pendiente';
}

/** Rechazos de códigos ANAC: un código rechazado deja de pedirse y no se vincula solo. */
@Injectable()
export class RechazosAnacRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Rechaza los códigos pendientes del mes; devuelve cuántos rechazó. */
  async rechazarPendientes(periodo: string) {
    const { datos } = await correspondenciasAnac(this.prisma, {
      periodo,
      estado: 'pendiente',
      pagina: 1,
      limite: Number.MAX_SAFE_INTEGER,
    });
    const codigos = datos.map((fila) => fila.codigo);
    if (!codigos.length) return 0;
    const rechazadoEn = ahoraUtc();
    return this.prisma.db.transaction(async (tx) => {
      const modelo = tx.orm.public.IdentidadAeropuerto;
      await modelo.createAndCount(
        codigos.map((identificador) => ({
          proveedor: 'ANAC' as const,
          identificador,
          observacion: {},
          rechazadoEn,
        })),
        { onConflict: 'skip' },
      );
      await modelo
        .where({ proveedor: 'ANAC', aeropuertoId: null, rechazadoEn: null })
        .where((i) => i.identificador.in(codigos))
        .updateAndCount({ rechazadoEn });
      return codigos.length;
    });
  }

  /** Rechaza o restaura un código sin vincular; `false` si ya está vinculado o no existe. */
  async cambiarRechazo(codigo: string, rechazado: boolean) {
    const modelo = this.prisma.models.IdentidadAeropuerto;
    const rechazadoEn = rechazado ? ahoraUtc() : null;
    if (rechazado)
      await modelo.createAndCount(
        [
          {
            proveedor: 'ANAC',
            identificador: codigo,
            observacion: {},
            rechazadoEn,
          },
        ],
        { onConflict: 'skip' },
      );
    const cambios = await modelo
      .where({ proveedor: 'ANAC', identificador: codigo, aeropuertoId: null })
      .updateAndCount({ rechazadoEn });
    return cambios > 0;
  }
}
