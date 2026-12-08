import type { EstadoEjecucion } from '~/shared/types/ejecucion';
import type { EventoEjecucion } from '../services/etlService';
import type { EjecucionHistorial, EtlLogEntry, ProcesoEtl, StoredPipeline } from '../types/etl';
import type { EjecucionActiva } from '../types/monitoreo';
import { describirProgramacion } from '~/shared/utils/programacion';

const MENSAJE_PASO: Partial<Record<EstadoEjecucion, string>> = {
  running: 'Cargando datos…',
  pending: 'En espera de turno.',
};

/** Estado visible de un servicio: una ejecución activa manda; después, un resultado con problemas; después, la pausa. */
function estadoProceso(pausado: boolean, ejecucion: EjecucionHistorial | undefined): ProcesoEtl['estado'] {
  if (ejecucion?.estado === 'running' || ejecucion?.estado === 'pending') return 'running';
  // Un problema sigue a la vista aunque el servicio esté pausado.
  if (ejecucion?.estado === 'failed') return 'error';
  if (ejecucion?.conAdvertencias) return 'advertencia';
  if (pausado) return 'pausado';
  if (ejecucion?.estado === 'completed') return 'success';
  return 'idle';
}

/** Avance en porcentaje de una ejecución; null mientras el total de filas se desconoce. */
export function progresoDe(ejecucion: EjecucionHistorial | undefined): number | null {
  if (!ejecucion) return 0;
  if (ejecucion.estado === 'completed') return 100;
  if (ejecucion.progresoPercent !== undefined) return ejecucion.progresoPercent;
  const { filasProcesadas, filasDescartadas, filasTotales } = ejecucion;
  const hechas = filasProcesadas + filasDescartadas;
  // Sin total conocido, el backend guarda como total las filas leídas: eso no es 100 %.
  return hechas < filasTotales ? Math.round(1000 * hechas / filasTotales) / 10 : null;
}

/** Próxima ejecución real del cron en la zona del navegador; sin cron, la descripción de la programación. */
export function describirProximaEjecucion(proxima: string | null | undefined, programacion: string) {
  if (!proxima) return programacion;
  const fecha = new Date(proxima);
  return Number.isNaN(fecha.getTime()) ? programacion : fecha.toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Sobrescribe el avance de un servicio con el de su ejecución activa que llega por el stream. */
export function aplicarAvanceVivo(proceso: ProcesoEtl, activas: readonly EjecucionActiva[]): ProcesoEtl {
  const viva = activas.find(e => e.servicioId === proceso.id && e.id === proceso.latestJobId);
  if (!viva) return proceso;
  return {
    ...proceso,
    estado: 'running',
    filasProcesadas: viva.filasProcesadas,
    totalEstimatedRows: viva.filasTotales,
    progressPercent: viva.progresoPercent,
  };
}

/** Combina la configuración de un servicio con su última ejecución (el historial llega del más reciente al más antiguo). */
export function procesoDesdeApi(guardado: StoredPipeline, historial: EjecucionHistorial[]): ProcesoEtl {
  const ejecucion = historial.find(j => j.servicioId === guardado.id);
  const plan = guardado.configuracionProgramacion;
  const programacion = describirProgramacion(plan?.expresionCron, plan?.zonaHoraria);
  return {
    ...guardado,
    icon: 'i-lucide-database',
    latestJobId: ejecucion?.id,
    lastRunAt: ejecucion?.finalizadoEn ?? ejecucion?.iniciadoEn ?? null,
    filasCargadas: ejecucion?.filasProcesadas ?? 0,
    intento: ejecucion?.intento ?? 0,
    estado: estadoProceso(guardado.pausado, ejecucion),
    estadoEjecucion: ejecucion?.estado,
    filasProcesadas: ejecucion?.filasProcesadas ?? 0,
    filasDescartadas: ejecucion?.filasDescartadas ?? 0,
    filasExcluidas: ejecucion?.filasExcluidas ?? 0,
    totalEstimatedRows: ejecucion?.filasTotales ?? 0,
    progressPercent: progresoDe(ejecucion),
    lastSyncAt: ejecucion?.finalizadoEn ?? null,
    nextScheduledSync: describirProximaEjecucion(guardado.proximaEjecucion, programacion),
    scheduleDescription: programacion,
    averageSpeedRowsPerSec: ejecucion?.durationMs ? Math.round(ejecucion.filasProcesadas * 1000 / ejecucion.durationMs) : 0,
    currentStepMessage: ejecucion?.mensajeError ?? (ejecucion && MENSAJE_PASO[ejecucion.estado]) ?? 'Listo para ejecutar.',
  };
}

/** Eventos de una ejecución como entradas del registro en vivo. */
export function registrosDeEjecucion(ejecucion: EjecucionHistorial, eventos: EventoEjecucion[], guardados: StoredPipeline[]): EtlLogEntry[] {
  const pipelineName = guardados.find(p => p.id === ejecucion.servicioId)?.nombre ?? ejecucion.proveedor;
  return eventos.map(e => ({
    ...e,
    timestamp: e.creadoEn,
    procesoId: ejecucion.servicioId,
    fuente: ejecucion.proveedor,
    pipelineName,
  }));
}
