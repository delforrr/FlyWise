import { NOMBRES_COLAS } from '../../infraestructura/colas/nombres-colas.js';

// Los valores son nombres persistidos en Redis: cambiarlos deja trabajos huérfanos.
export const COLA_EUROCONTROL = NOMBRES_COLAS.eurocontrol;
export const TRABAJO_EUROCONTROL = {
  importar: 'import-eurocontrol',
  programado: 'scheduled-eurocontrol',
} as const;
export const programadorEurocontrol = (producto: string) =>
  `eurocontrol-${producto}`;
