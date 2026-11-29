import type { EstadoEjecucion } from '~/shared/types/ejecucion';
import type { EventoEjecucion } from '../services/etlService';
import type { EjecucionHistorial, EtlLogEntry, ProcesoEtl, StoredPipeline } from '../types/etl';
import { describirProgramacion } from './programacion';

const MENSAJE_PASO: Partial<Record<EstadoEjecucion, string>> = {
  running: 'Procesando; total definitivo al finalizar.',
  pending: 'Esperando al worker.',
};

/** Estado visible de un servicio: una ejecución activa manda sobre la pausa; la pausa, sobre el último resultado. */
function estadoProceso(pausado: boolean, ejecucion: EjecucionHistorial | undefined): ProcesoEtl['estado'] {
  if (ejecucion?.estado === 'running' || ejecucion?.estado === 'pending') return 'running';
  if (pausado) return 'pausado';
  if (ejecucion?.estado === 'failed') return 'error';
  if (ejecucion?.estado === 'completed') return 'success';
  return 'idle';
}

/** Combina la configuración de un servicio con su última ejecución (el historial llega del más reciente al más antiguo). */
export function procesoDesdeApi(guardado: StoredPipeline, historial: EjecucionHistorial[]): ProcesoEtl {
  const ejecucion = historial.find(j => j.procesoId === guardado.id);
  const plan = guardado.configuracionProgramacion;
  const programacion = describirProgramacion(plan?.expresionCron, plan?.zonaHoraria);
  return {
    ...guardado,
    icon: 'i-lucide-database',
    latestJobId: ejecucion?.id,
    intento: ejecucion?.intento ?? 0,
    estado: estadoProceso(guardado.pausado, ejecucion),
    estadoEjecucion: ejecucion?.estado,
    filasProcesadas: ejecucion?.filasProcesadas ?? 0,
    filasDescartadas: ejecucion?.filasDescartadas ?? 0,
    totalEstimatedRows: ejecucion?.filasTotales ?? 0,
    progressPercent: ejecucion?.estado === 'completed' ? 100 : 0,
    lastSyncAt: ejecucion?.finalizadoEn ?? null,
    nextScheduledSync: programacion,
    scheduleDescription: programacion,
    averageSpeedRowsPerSec: ejecucion?.durationMs ? Math.round(ejecucion.filasProcesadas * 1000 / ejecucion.durationMs) : 0,
    currentStepMessage: ejecucion?.mensajeError ?? (ejecucion && MENSAJE_PASO[ejecucion.estado]) ?? 'Listo para ejecutar.',
  };
}

/** Eventos de una ejecución como entradas del registro en vivo. */
export function registrosDeEjecucion(ejecucion: EjecucionHistorial, eventos: EventoEjecucion[], guardados: StoredPipeline[]): EtlLogEntry[] {
  const pipelineName = guardados.find(p => p.id === ejecucion.procesoId)?.nombre ?? ejecucion.fuente;
  return eventos.map(e => ({
    ...e,
    timestamp: e.creadoEn,
    procesoId: ejecucion.procesoId ?? ejecucion.fuente,
    fuente: ejecucion.fuente,
    pipelineName,
  }));
}
