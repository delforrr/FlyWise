import type { Periodo } from '~/shared/types/periodo';

const mes = (anio: number, indice: number) => new Date(Date.UTC(anio, indice, 1)).toISOString().slice(0, 7);

/** El siguiente al último publicado; sin publicaciones, el mes anterior (UTC). */
export function mesAImportar(ultimo: Periodo | null, hoy = new Date()): Periodo {
  if (!ultimo) return mes(hoy.getUTCFullYear(), hoy.getUTCMonth() - 1);
  const [anio, numero] = ultimo.split('-').map(Number);
  return mes(anio!, numero!);
}
