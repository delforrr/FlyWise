import { usePreferredReducedMotion } from '@vueuse/core';
import type { ListadoTuristico } from '../types/turismo';

/** Atracción a mostrar en el mapa; `vez` cambia en cada pedido para repetir el mismo punto. */
export interface AtraccionElegida {
  nombre: string;
  lat: number;
  lon: number;
  vez: number;
}

/**
 * «Ver en el mapa» desde un listado: la sección lo pide, la página baja hasta el mapa y el
 * mapa vuela al punto y abre su ficha.
 */
export function useAtraccionElegida() {
  const elegida = useState<AtraccionElegida | null>('turismo-atraccion-elegida', () => null);
  const movimientoReducido = usePreferredReducedMotion();

  function elegir({ nombre, lat, lon }: Pick<ListadoTuristico, 'nombre' | 'lat' | 'lon'>) {
    if (lat === null || lon === null) return;
    elegida.value = { nombre, lat, lon, vez: (elegida.value?.vez ?? 0) + 1 };
    document.getElementById('mapa')?.scrollIntoView({
      behavior: movimientoReducido.value === 'reduce' ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  return { elegida, elegir };
}
