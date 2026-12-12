import type { EstadoEjecucion } from '~/shared/types/ejecucion';
import type { BadgeProps } from '@nuxt/ui';
import type { PipelineStatus } from '../types/etl';

/** Estado que muestra un badge: el del servicio o, en el detalle, "en cola" de la ejecución. */
export type EstadoVisible = PipelineStatus | 'pending';

interface TonoEstado {
  color: BadgeProps['color'];
  /** Punto indicador y su halo animado (solo en la tarjeta). */
  punto: string;
  halo?: string;
  borde: string;
  /** El punto late en las presentaciones compactas mientras hay actividad. */
  late?: boolean;
}

export const TONO_ESTADO: Record<EstadoVisible, TonoEstado> = {
  success: { color: 'success', punto: 'bg-emerald-500', halo: 'bg-emerald-400 opacity-25', borde: 'border-emerald-500/30 dark:border-emerald-500/40' },
  advertencia: { color: 'warning', punto: 'bg-amber-500', borde: 'border-amber-500/30 dark:border-amber-500/40' },
  espera: { color: 'warning', punto: 'bg-amber-500', borde: 'border-amber-500/30 dark:border-amber-500/40' },
  running: { color: 'info', punto: 'bg-sky-500', halo: 'bg-sky-400 opacity-75', borde: 'border-sky-500/30 dark:border-sky-500/40', late: true },
  pending: { color: 'info', punto: 'bg-sky-500', halo: 'bg-sky-400 opacity-75', borde: 'border-sky-500/30 dark:border-sky-500/40', late: true },
  pausado: { color: 'warning', punto: 'bg-amber-500', borde: 'border-amber-500/30 dark:border-amber-500/40' },
  error: { color: 'error', punto: 'bg-rose-500', halo: 'bg-rose-400 opacity-50', borde: 'border-rose-500/30 dark:border-rose-500/40' },
  idle: { color: 'neutral', punto: 'bg-neutral-400', borde: 'border-border-subtle/80' },
};

export const ETIQUETA_ESTADO: Record<EstadoVisible, string> = {
  success: 'Al día',
  advertencia: 'Con advertencias',
  running: 'Sincronizando',
  espera: 'Esperando cuota',
  pending: 'En cola',
  pausado: 'Pausado',
  error: 'Error',
  idle: 'En espera',
};

/**
 * Única definición de «fuente con problemas» para el KPI, la pestaña y los contadores de Fuentes de datos.
 * Las filas descartadas de una carga que terminó bien no cuentan: la carga decidió publicarse.
 */
export function tieneProblema(proceso: { estado: PipelineStatus }): boolean {
  return proceso.estado === 'error' || proceso.estado === 'advertencia';
}

/** El detalle muestra la última ejecución si la hay; si no, el estado del servicio. */
export function estadoDeEjecucion(estado: EstadoEjecucion | PipelineStatus): EstadoVisible {
  if (estado === 'completed') return 'success';
  if (estado === 'failed') return 'error';
  // Lista para publicar: sigue en curso hasta que la publicación termine.
  if (estado === 'ready') return 'running';
  return estado;
}
