import { NOMBRES_COLAS } from '../../infraestructura/colas/nombres-colas.js';

// Los valores son nombres persistidos en Redis: cambiarlos deja trabajos huérfanos.
export const COLA_ANAC_BRASIL = NOMBRES_COLAS.anacBrasil;
export const TRABAJO_ANAC_BRASIL = {
  mes: 'mes',
  recuperar: 'recuperar',
} as const;
export const PROGRAMADOR_RECUPERACION_ANAC_BRASIL = 'recuperar-anac-brasil';
/** Intentos que BullMQ y la recuperación conceden a una ejecución. */
export const INTENTOS_ANAC_BRASIL = 3;
/** Valor del enum `Proveedor`: también es la fuente con la que se publican las métricas. */
export const PROVEEDOR_ANAC_BRASIL = 'ANAC_BRASIL' as const;
