import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';

const EJECUCIONES_RECIENTES = 20;
const LIMITE_LECTURAS = 100;
const LIMITE_ACTIVAS = 50;

/** Lecturas del historial de ejecuciones: eventos y vista con proveedor. */
@Injectable()
export class HistorialEjecucionesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Últimas ejecuciones (sin disparos omitidos), con el proveedor de su servicio. Sin servicio,
   * suma la última de cada uno: una fuente muy activa (OAG, BTS) no debe esconder la carga de las
   * demás del listado de fuentes.
   */
  async recientesConProveedor(servicioId?: string) {
    if (servicioId) return await this.conProveedor({ servicioId });
    const [recientes, ultimas] = await Promise.all([
      this.conProveedor(),
      this.ultimaDeCadaServicio(),
    ]);
    const faltantes = ultimas.filter(
      (id) => !recientes.some((job) => job.id === id),
    );
    if (!faltantes.length) return recientes;
    const extra = await this.conProveedor({ ids: faltantes });
    // `TimestampString` es `YYYY-MM-DD HH:MM:SS.mmm`: el orden de texto es el cronológico.
    return [...recientes, ...extra].sort((a, b) =>
      b.creadoEn.localeCompare(a.creadoEn),
    );
  }

  private async conProveedor(
    filtro: { servicioId?: string; ids?: string[] } = {},
  ) {
    let modelo = this.prisma.models.Ejecucion.where((job) =>
      job.estado.neq('omitted'),
    );
    if (filtro.servicioId)
      modelo = modelo.where({ servicioId: filtro.servicioId });
    const ids = filtro.ids;
    if (ids) modelo = modelo.where((job) => job.id.in(ids));
    return await modelo
      .include('servicio', (servicio) => servicio.select('proveedor'))
      .orderBy((job) => job.creadoEn.desc())
      .limit(ids ? ids.length : EJECUCIONES_RECIENTES)
      .all();
  }

  /** Id de la ejecución más reciente (no omitida) de cada servicio. */
  private async ultimaDeCadaServicio() {
    const { db } = this.prisma;
    const filas = await db.query(
      db.raw.sql`
        SELECT DISTINCT ON (servicio_id) id FROM ejecuciones
        WHERE estado <> 'omitted'
        ORDER BY servicio_id, creado_en DESC
      `
        .returnsRow({ id: 'pg/text@1' })
        .build(),
    );
    return filas.map((fila) => fila.id);
  }

  /** Ejecuciones en curso (pendientes o corriendo), con el nombre y proveedor de su servicio. */
  async activasConServicio() {
    return await this.prisma.models.Ejecucion.where((job) =>
      job.estado.in(['pending', 'running']),
    )
      .include('servicio', (servicio) => servicio.select('proveedor', 'nombre'))
      .orderBy((job) => job.creadoEn.desc())
      .limit(LIMITE_ACTIVAS)
      .all();
  }

  async eventos(ejecucionId: string) {
    return await this.prisma.models.EventoEjecucion.where({ ejecucionId })
      .orderBy((e) => e.creadoEn.desc())
      .limit(LIMITE_LECTURAS)
      .all();
  }
}
