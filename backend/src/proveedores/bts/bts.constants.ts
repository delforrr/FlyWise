import { NOMBRES_COLAS } from '../../infraestructura/colas/nombres-colas.js';

// Los valores son nombres persistidos en Redis: cambiarlos deja trabajos huérfanos.
export const COLA_BTS = NOMBRES_COLAS.bts;
export const TRABAJO_BTS = { mes: 'mes', recuperar: 'recuperar' } as const;
export const PROGRAMADOR_RECUPERACION_BTS = 'recuperar-bts';
/** Scheduler mensual de versiones anteriores; se elimina al iniciar por si sigue en Redis. */
export const PROGRAMADOR_LEGADO_BTS = 'bts-mensual';
/** Intentos que BullMQ y la recuperación conceden a una ejecución BTS. */
export const INTENTOS_BTS = 3;
