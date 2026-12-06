// Los valores son nombres persistidos en Redis: cambiarlos deja trabajos huérfanos.
export const COLA_OTP = 'metrics-queue';
export const TRABAJO_OTP = { recalcular: 'recalcular' } as const;
export const PROGRAMADOR_RECALCULO = 'recalcular-pendientes';
