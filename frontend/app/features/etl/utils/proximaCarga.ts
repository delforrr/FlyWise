import { formatearFechaHora } from '~/shared/utils/formato';
import type { ProcesoEtl } from '../types/etl';

/** La fuente activa que se carga antes, ya redactada. */
export function proximaCarga(procesos: ProcesoEtl[]) {
  const [primera] = procesos
    .filter((p) => !p.pausado && p.proximaEjecucion)
    .sort((a, b) => a.proximaEjecucion!.localeCompare(b.proximaEjecucion!));
  return primera && `${primera.nombre}, ${formatearFechaHora(primera.proximaEjecucion!)}`;
}
