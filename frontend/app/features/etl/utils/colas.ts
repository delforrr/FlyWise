const NOMBRES: Record<string, string> = {
  'etl-queue': 'Catálogos y servicios',
  'metrics-queue': 'Puntualidad',
  'bts-queue': 'BTS',
  'oag-queue': 'OAG',
  'anac-brasil-queue': 'ANAC Brasil',
  'actividad-queue': 'ANAC (actividad)',
  'eurocontrol-queue': 'EUROCONTROL',
};

/** Nombre legible de una cola de BullMQ; las desconocidas se muestran tal cual. */
export const nombreCola = (nombre: string) => NOMBRES[nombre] ?? nombre;
