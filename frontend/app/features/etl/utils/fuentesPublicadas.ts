/** Fuentes de indicadores de vuelos; cada una abre sus datos publicados, historial y pendientes. */
export const PUBLICADAS = [
  { id: 'anac', nombre: 'ANAC', descripcion: 'Movimientos mensuales por aeropuerto, operador y clasificación.' },
  { id: 'eurocontrol', nombre: 'EUROCONTROL', descripcion: 'Puntualidad publicada por red, país y aeropuerto.' },
  { id: 'bts', nombre: 'BTS', descripcion: 'Operaciones de EE. UU. y su puntualidad, un mes completo por carga.' },
  { id: 'anac-brasil', nombre: 'ANAC Brasil', descripcion: 'Vuelos regulares de Brasil (VRA) y su puntualidad, un mes completo por carga.' },
  { id: 'oag', nombre: 'OAG', descripcion: 'Puntualidad por tramo: origen, destino y mes.' },
] as const;
