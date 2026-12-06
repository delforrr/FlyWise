import { NOMBRES_COLAS } from '../../infraestructura/colas/nombres-colas.js';

// Los valores son nombres persistidos en Redis: cambiarlos deja trabajos huérfanos.
export const COLA_ANAC = NOMBRES_COLAS.anac;
export const TRABAJO_ANAC = {
  importar: 'anac-importar',
  mensual: 'anac-mensual',
} as const;
export const PROGRAMADOR_ANAC = 'ANAC';
