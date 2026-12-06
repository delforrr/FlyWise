// Los valores son nombres persistidos en Redis: cambiarlos deja trabajos huérfanos.
export const COLA_EUROCONTROL = 'eurocontrol-queue';
export const TRABAJO_EUROCONTROL = {
  importar: 'import-eurocontrol',
  programado: 'scheduled-eurocontrol',
} as const;
export const programadorEurocontrol = (producto: string) =>
  `eurocontrol-${producto}`;
