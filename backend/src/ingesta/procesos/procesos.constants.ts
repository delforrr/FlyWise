// Los valores son nombres persistidos en Redis (colas, trabajos y schedulers): cambiarlos
// deja trabajos huérfanos.
export const COLA_PROCESOS = 'etl-queue';
export const TRABAJO_PROCESO = {
  importarCatalogo: 'process-dataset',
  disparoProgramado: 'scheduled-pipeline',
  recuperar: 'recuperar-catalogos',
} as const;
export const PROGRAMADOR_RECUPERACION_CATALOGOS = 'recuperar-catalogos';
