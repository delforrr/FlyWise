import { formatearCantidad, formatearFechaHora } from '~/shared/utils/formato';
import type { EjecucionHistorial, ProcesoEtl } from '../types/etl';

type Tono = 'success' | 'warning' | 'error' | 'neutral';

export interface DatoResumen {
  titulo: string;
  valor: string;
  detalle?: string;
  tono: Tono;
  icono: string;
}

export const enCurso = (trabajo: EjecucionHistorial) => trabajo.estado === 'pending' || trabajo.estado === 'running';

/** Filas con errores de una ejecución: las excluidas a propósito no cuentan. */
export const filasConErrores = (trabajo: EjecucionHistorial) => Math.max(0, trabajo.filasDescartadas - (trabajo.filasExcluidas ?? 0));

function ultimaCarga(ultima: EjecucionHistorial | undefined): DatoResumen {
  const titulo = 'Última carga';
  if (!ultima) return { titulo, valor: 'Nunca se cargó', tono: 'neutral', icono: 'i-lucide-circle-dashed' };
  const detalle = formatearFechaHora(ultima.finalizadoEn ?? ultima.iniciadoEn);
  if (ultima.estado === 'failed') return { titulo, valor: 'Falló', detalle, tono: 'error', icono: 'i-lucide-circle-x' };
  if (ultima.conAdvertencias) return { titulo, valor: 'Con muchos errores', detalle, tono: 'warning', icono: 'i-lucide-triangle-alert' };
  return { titulo, valor: 'Salió bien', detalle, tono: 'success', icono: 'i-lucide-circle-check' };
}

function proximaCarga(proceso: ProcesoEtl): DatoResumen {
  const titulo = 'Próxima carga';
  if (proceso.pausado) return { titulo, valor: 'Pausada', detalle: 'No se carga sola hasta que la reanudes', tono: 'warning', icono: 'i-lucide-pause' };
  if (!proceso.proximaEjecucion) return { titulo, valor: proceso.scheduleDescription, tono: 'neutral', icono: 'i-lucide-calendar' };
  return { titulo, valor: formatearFechaHora(proceso.proximaEjecucion), detalle: proceso.scheduleDescription, tono: 'neutral', icono: 'i-lucide-calendar-clock' };
}

function errores(ultima: EjecucionHistorial | undefined): DatoResumen {
  const titulo = 'Errores';
  if (!ultima) return { titulo, valor: '—', tono: 'neutral', icono: 'i-lucide-file-warning' };
  if (ultima.estado === 'failed') return { titulo, valor: 'La carga no terminó', detalle: ultima.mensajeError ?? undefined, tono: 'error', icono: 'i-lucide-file-warning' };
  const cantidad = filasConErrores(ultima);
  if (!cantidad) return { titulo, valor: 'Sin errores', detalle: `${formatearCantidad(ultima.filasProcesadas)} filas cargadas`, tono: 'success', icono: 'i-lucide-file-check' };
  return {
    titulo,
    valor: `${formatearCantidad(cantidad)} ${cantidad === 1 ? 'fila' : 'filas'} con errores`,
    detalle: `de ${formatearCantidad(ultima.filasProcesadas + cantidad)} leídas`,
    tono: 'warning',
    icono: 'i-lucide-file-warning',
  };
}

/**
 * Lo que hay que saber de un vistazo: si la última carga terminada salió bien, cuándo es la próxima
 * y cuántos errores tuvo. El historial llega del más reciente al más antiguo.
 */
export function resumenFuente(proceso: ProcesoEtl, historial: readonly EjecucionHistorial[]): DatoResumen[] {
  const ultima = historial.find((trabajo) => !enCurso(trabajo));
  return [ultimaCarga(ultima), proximaCarga(proceso), errores(ultima)];
}
