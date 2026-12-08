import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import {
  SERVICIO_ANAC_ID,
  SERVICIOS_EUROCONTROL,
} from '../../../ingesta/servicios/servicios.constants.js';
import {
  LecturaIndicadoresAeropuerto,
  type ActividadAeropuerto,
  type MedicionPuntualidad,
} from '../aplicacion/indicadores-aeropuerto.js';

const MAX_DESTINOS = 5;

@Injectable()
export class IndicadoresAeropuertoRepository extends LecturaIndicadoresAeropuerto {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async existe(id: string) {
    const fila = await this.prisma.models.Aeropuerto.select('id').first({
      id,
      archivadoEn: null,
    });
    return fila !== null;
  }

  async puntualidad(id: string): Promise<MedicionPuntualidad[]> {
    const aeropuerto = await this.prisma.models.Aeropuerto.select('icao').first(
      { id },
    );
    if (!aeropuerto?.icao) return [];
    const servicioId = SERVICIOS_EUROCONTROL.stakeholder;
    const [instantaneas, publicada] = await Promise.all([
      this.prisma.models.Ejecucion.where({ servicioId, estado: 'completed' })
        .select('id')
        .all(),
      this.prisma.models.Publicacion.select('ejecucionId').first({
        servicioId,
      }),
    ]);
    if (!instantaneas.length) return [];
    const filas = await this.prisma.models.IndicadorExterno.where({
      ambito: 'AIRPORT',
      entidad: aeropuerto.icao,
    })
      .where((i) => i.ejecucionId.in(instantaneas.map((e) => e.id)))
      .where((i) => i.granularidad.in(['WK', 'Y2D']))
      .all();
    return filas.flatMap((fila) => {
      const valor = (fila.valores as Record<string, unknown> | null)?.ARR_PUN;
      const llegada = Number(valor ?? NaN);
      if (!Number.isFinite(llegada)) return [];
      const { granularidad, desde, hasta, ejecucionId } = fila;
      const vigente = ejecucionId === publicada?.ejecucionId;
      return [{ granularidad, desde, hasta, llegada, vigente }];
    });
  }

  async actividad(id: string): Promise<ActividadAeropuerto | null> {
    const [identidades, publicaciones] = await Promise.all([
      this.prisma.models.IdentidadAeropuerto.where({
        proveedor: 'ANAC',
        aeropuertoId: id,
      }).all(),
      this.prisma.models.Publicacion.where({ servicioId: SERVICIO_ANAC_ID })
        .select('ejecucionId', 'periodo')
        .all(),
    ]);
    const ultima = publicaciones
      .flatMap(({ ejecucionId, periodo }) =>
        periodo ? [{ ejecucionId, periodo }] : [],
      )
      .sort((a, b) => b.periodo.localeCompare(a.periodo))[0];
    if (!ultima || !identidades.length) return null;
    const grupos = await this.movimientosPorDestino(
      ultima.ejecucionId,
      identidades.map((i) => i.identificador),
    );
    if (!grupos.length) return null;
    const total = (movimiento: string) =>
      grupos
        .filter((g) => g.movimiento === movimiento)
        .reduce((suma, g) => suma + Number(g.cantidad), 0);
    const principales = grupos
      .filter((g) => g.movimiento === 'DESPEGUE')
      .sort(
        (a, b) =>
          Number(b.cantidad) - Number(a.cantidad) ||
          a.destino.localeCompare(b.destino),
      )
      .slice(0, MAX_DESTINOS);
    const nombres = await this.nombresDe(principales.map((g) => g.destino));
    return {
      periodo: ultima.periodo,
      despegues: total('DESPEGUE'),
      aterrizajes: total('ATERRIZAJE'),
      destinos: principales.map((g) => ({
        codigo: g.destino,
        nombre: nombres.get(g.destino) ?? null,
        despegues: Number(g.cantidad),
      })),
    };
  }

  /** Movimientos que registró el propio aeropuerto, por tipo y destino. */
  private movimientosPorDestino(ejecucionId: string, codigos: string[]) {
    const { db } = this.prisma;
    return db.query(
      db.sql.public.movimientos_aeropuerto
        .select('movimiento', 'destino')
        .select('cantidad', (_m, sql) => sql.count())
        .where((m, sql) =>
          sql.and(
            sql.eq(m.ejecucion_id, ejecucionId),
            sql.in(m.aeropuerto, codigos),
          ),
        )
        .groupBy('movimiento', 'destino')
        .build(),
    );
  }

  private async nombresDe(codigos: string[]) {
    if (!codigos.length) return new Map<string, string>();
    const identidades = await this.prisma.models.IdentidadAeropuerto.where({
      proveedor: 'ANAC',
    })
      .where((i) => i.identificador.in(codigos))
      .include('aeropuerto', (a) => a.select('nombre'))
      .all();
    return new Map(
      identidades.flatMap((i) =>
        i.aeropuerto ? [[i.identificador, i.aeropuerto.nombre] as const] : [],
      ),
    );
  }
}
