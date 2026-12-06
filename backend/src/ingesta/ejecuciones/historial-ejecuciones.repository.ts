import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';

const EJECUCIONES_RECIENTES = 20;
const LIMITE_LECTURAS = 100;
const LIMITE_ACTIVAS = 50;

/** Lecturas del historial de ejecuciones: eventos y vista con proveedor. */
@Injectable()
export class HistorialEjecucionesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Últimas ejecuciones (sin disparos omitidos), con el proveedor de su servicio. */
  async recientesConProveedor(servicioId?: string) {
    const modelo = this.prisma.models.Ejecucion.where((job) =>
      job.estado.neq('omitted'),
    );
    return await (servicioId ? modelo.where({ servicioId }) : modelo)
      .include('servicio', (servicio) => servicio.select('proveedor'))
      .orderBy((job) => job.creadoEn.desc())
      .limit(EJECUCIONES_RECIENTES)
      .all();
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
