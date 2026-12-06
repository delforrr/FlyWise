import { NOMBRES_COLAS } from '../../infraestructura/colas/nombres-colas.js';

// Los valores son nombres persistidos en Redis: cambiarlos deja trabajos huérfanos.
export const COLA_OTP = NOMBRES_COLAS.otp;
export const TRABAJO_OTP = { recalcular: 'recalcular' } as const;
export const PROGRAMADOR_RECALCULO = 'recalcular-pendientes';
