// Los valores son nombres persistidos en Redis: cambiarlos deja trabajos huérfanos.
export const COLA_ANAC = 'actividad-queue';
export const TRABAJO_ANAC = {
  importar: 'anac-importar',
  mensual: 'anac-mensual',
} as const;
export const PROGRAMADOR_ANAC = 'ANAC';
