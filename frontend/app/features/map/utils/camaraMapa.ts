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
