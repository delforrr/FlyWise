import { Injectable } from '@nestjs/common';
import { EjecucionesRepository } from '../ejecuciones/ejecuciones.repository.js';
import { HistorialEjecucionesRepository } from '../ejecuciones/historial-ejecuciones.repository.js';
import { descarteExcesivo, tasaExito } from '../aplicacion/descartes.js';
import { progresoEjecucion } from '../aplicacion/progreso-ejecucion.js';
import { timestampToDate } from '../../infraestructura/postgres/timestamp.js';
import { exigirEjecucion } from './existencia.js';
import { ServiciosRepository } from './servicios.repository.js';

/** Historial de ejecuciones, con sus eventos y las filas descartadas. */
@Injectable()
export class HistorialProcesos {
  constructor(
    private readonly ejecuciones: EjecucionesRepository,
    private readonly historiales: HistorialEjecucionesRepository,
    private readonly servicios: ServiciosRepository,
  ) {}

  async historial(servicioId?: string) {
    const ejecuciones =
      await this.historiales.recientesConProveedor(servicioId);
    // La fuente de una ejecución es el proveedor de su servicio.
    return ejecuciones.map(({ servicio, ...job }) => {
      const iniciadoEn = job.iniciadoEn
        ? timestampToDate(job.iniciadoEn)
        : null;
      const finalizadoEn = job.finalizadoEn
        ? timestampToDate(job.finalizadoEn)
        : null;
      return {
        ...job,
        proveedor: servicio?.proveedor ?? null,
        progresoPercent: progresoEjecucion(job),
        conAdvertencias:
          job.estado === 'completed' &&
          descarteExcesivo(
            job.filasProcesadas,
            job.filasDescartadas - job.filasExcluidas,
          ),
        tasaExitoPercent: tasaExito(
          job.filasProcesadas,
          job.filasDescartadas - job.filasExcluidas,
        ),
        iniciadoEn,
        finalizadoEn,
        durationMs:
          iniciadoEn && finalizadoEn
            ? finalizadoEn.getTime() - iniciadoEn.getTime()
            : null,
      };
    });
  }

  async ejecucion(id: string) {
    return exigirEjecucion(await this.ejecuciones.buscar(id));
  }

  async eventos(id: string) {
    await this.ejecucion(id);
    const rows = await this.historiales.eventos(id);
    return rows.map((row) => ({
      ...row,
      creadoEn: timestampToDate(row.creadoEn).toISOString(),
    }));
  }

  async muestras(id: string, intento?: number) {
    const job = await this.ejecucion(id);
    const servicio = await this.servicios.buscar(job.servicioId);
    const rows = await this.ejecuciones.muestras(id, intento ?? job.intento);
    return rows.map((row) => ({
      ...row,
      muestraOriginal:
        servicio?.proveedor === 'ANAC' ? '' : row.muestraOriginal,
      creadoEn: timestampToDate(row.creadoEn).toISOString(),
    }));
  }
}
