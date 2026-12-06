const NOMBRES: Record<string, string> = {
  'etl-queue': 'Catálogos y servicios',
  'metrics-queue': 'Métricas OTP',
  'bts-queue': 'BTS',
  'oag-queue': 'OAG',
  'actividad-queue': 'ANAC (actividad)',
  'eurocontrol-queue': 'EUROCONTROL',
};

/** Nombre legible de una cola de BullMQ; las desconocidas se muestran tal cual. */
export const nombreCola = (nombre: string) => NOMBRES[nombre] ?? nombre;
