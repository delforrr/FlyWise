import type { BadgeProps } from '@nuxt/ui';
import type { PipelineStatus, ProcesoEtl } from '../types/etl';

/** Estado que muestra un badge: el del servicio o, con una carga abierta, en qué paso está. */
export type EstadoVisible = PipelineStatus | 'pending' | 'publicando';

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
  publicando: { color: 'info', punto: 'bg-sky-500', halo: 'bg-sky-400 opacity-75', borde: 'border-sky-500/30 dark:border-sky-500/40', late: true },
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
  publicando: 'Publicando',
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

/** Lo que muestra el badge de un servicio: una carga ya leída que falta publicar se distingue de la que lee. */
export function estadoVisible({ estado, estadoEjecucion }: Pick<ProcesoEtl, 'estado' | 'estadoEjecucion'>): EstadoVisible {
  return estado === 'running' && estadoEjecucion === 'ready' ? 'publicando' : estado;
}

/** Avance de una carga abierta: al publicar ya se leyó todo, así que no falta conocer el total. */
export function textoAvance(proceso: Pick<ProcesoEtl, 'estado' | 'estadoEjecucion' | 'progressPercent'>): string {
  if (estadoVisible(proceso) === 'publicando') return 'Datos leídos';
  return proceso.progressPercent === null ? 'Total pendiente' : `${proceso.progressPercent}%`;
}
