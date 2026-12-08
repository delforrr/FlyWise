import { Injectable } from '@nestjs/common';
import { coberturasDe } from '../../../operaciones/dominio/cobertura.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { ServiciosOagRepository } from './servicios-oag.repository.js';

/** Lo que las ejecuciones OAG ya cubrieron. */
@Injectable()
export class CampaniaOagRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly servicios: ServiciosOagRepository,
  ) {}

  /** Rutas fijas y pausa del servicio de sistema. */
  servicioSistema() {
    return this.servicios.servicioSistema();
  }

  async servicioActivo(id: string) {
    const servicio = await this.servicios.buscarServicio(id);
    return servicio && !servicio.pausado
      ? { id: servicio.id, actualizadoEn: servicio.actualizadoEn }
      : null;
  }

  /** Coberturas por tramo de las cargas publicadas de esos meses. */
  async coberturas(periodos: string[]) {
    const oag = await this.servicios.idsServicios();
    const filas = await this.prisma.models.Ejecucion.where({
      estado: 'completed',
    })
      .where((e) => e.servicioId.in(oag))
      .where((e) => e.periodo.in(periodos))
      .select('resultado')
      .all();
    return filas.flatMap(({ resultado }) => coberturasDe(resultado));
  }

  async ultimaEjecucion() {
    const oag = await this.servicios.idsServicios();
    return this.prisma.models.Ejecucion.where((e) => e.servicioId.in(oag))
      .orderBy([(e) => e.creadoEn.desc(), (e) => e.id.desc()])
      .first();
  }
}
