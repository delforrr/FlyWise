// Los valores son nombres persistidos en Redis (colas, trabajos y schedulers): cambiarlos
// deja trabajos huérfanos.
import { NOMBRES_COLAS } from '../../infraestructura/colas/nombres-colas.js';

export const COLA_PROCESOS = NOMBRES_COLAS.procesos;
export const TRABAJO_PROCESO = {
  importarCatalogo: 'process-dataset',
  disparoProgramado: 'scheduled-pipeline',
  recuperar: 'recuperar-catalogos',
} as const;
export const PROGRAMADOR_RECUPERACION_CATALOGOS = 'recuperar-catalogos';
