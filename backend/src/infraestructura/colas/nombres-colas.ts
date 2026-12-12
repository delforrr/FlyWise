// Nombres persistidos en Redis: cambiarlos deja trabajos huérfanos. Los módulos dueños
// los reexportan como `COLA_*`; el monitoreo los recorre todos sin depender de ellos.
export const NOMBRES_COLAS = {
  procesos: 'etl-queue',
  otp: 'metrics-queue',
  anac: 'actividad-queue',
  eurocontrol: 'eurocontrol-queue',
  bts: 'bts-queue',
  oag: 'oag-queue',
  anacBrasil: 'anac-brasil-queue',
} as const;

export type NombreCola = (typeof NOMBRES_COLAS)[keyof typeof NOMBRES_COLAS];
