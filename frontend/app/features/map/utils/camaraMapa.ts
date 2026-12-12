import type { Coordenadas } from '~/shared/types/geo';

/** Márgenes de la cámara para que los paneles de la interfaz no tapen arcos ni hubs. */
export interface MargenCamara { top: number; bottom: number; left: number; right: number }

/** Desde este ancho el panel de búsqueda es lateral (~424 px); por debajo, un cajón inferior. */
export const ANCHO_ESCRITORIO = 768;

/** Cámara inicial y de "volver a casa": vista atlántica inclinada. */
export const CAMARA_INICIAL = { center: [-30, 20] as Coordenadas, zoom: 2.5, pitch: 30, bearing: 0 };

/** Margen al encuadrar un hub o una ruta según el ancho de la ventana (sin ventana, en SSR, uno parejo). */
export function margenAdaptativo(ancho = typeof window === 'undefined' ? undefined : window.innerWidth): MargenCamara {
  if (ancho === undefined) return { top: 100, bottom: 100, left: 100, right: 100 };
  if (ancho >= ANCHO_ESCRITORIO) return { top: 120, bottom: 90, left: 450, right: 70 };
  return { top: 90, bottom: 330, left: 24, right: 24 };
}

/** Margen de la vista global: el filtro flotante ocupa la parte inferior en móviles. */
export function margenGlobal(ancho = typeof window === 'undefined' ? undefined : window.innerWidth): MargenCamara {
  const movil = ancho !== undefined && ancho < ANCHO_ESCRITORIO;
  return { top: movil ? 110 : 120, bottom: movil ? 170 : 130, left: 48, right: 60 };
}

/**
 * Caja [suroeste, noreste] que contiene todos los puntos, en el formato de límites que acepta
 * `fitBounds` de MapLibre. Equivale a extender un `LngLatBounds`, sin importar MapLibre en
 * tiempo de ejecución (la cámara también la usan consumidores que se renderizan en el servidor).
 */
export function limitesDe(puntos: readonly Coordenadas[]): [Coordenadas, Coordenadas] {
  const [primero, ...resto] = puntos;
  if (!primero) throw new RangeError('limitesDe necesita al menos un punto');
  let [oeste, sur] = primero;
  let [este, norte] = primero;
  for (const [lon, lat] of resto) {
    oeste = Math.min(oeste, lon);
    este = Math.max(este, lon);
    sur = Math.min(sur, lat);
    norte = Math.max(norte, lat);
  }
  return [[oeste, sur], [este, norte]];
}
