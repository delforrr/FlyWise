/**
 * Muestra de un tramo: una página de OAG por cada fecha, en lugar de todo el mes. Así
 * el plan gratuito alcanza para cientos de rutas (docs/decisiones/0003-muestreo-oag.md).
 */
export const PAGINAS_MUESTRA_OAG = 3;

const SEPARACION_DIAS = 10;

/**
 * Desde qué hora local se lee cada fecha cuando el día no entra en una página. OAG
 * ordena por hora de salida: empezar siempre a las 00:00 dejaba afuera la tarde y la
 * noche, donde se acumulan las demoras, e inflaba la puntualidad.
 */
const INICIOS_FRANJA = ['00:00', '12:00', '17:00'] as const;

/**
 * Fechas (`AAAA-MM-DD`) que muestrea la ruta `indice` del plan. Separadas diez días
 * caen en tres días de la semana distintos, y al correr el primero con el índice las
 * rutas cubren entre todas los siete.
 */
export function fechasDeMuestra(periodo: string, indice: number) {
  const primero = 1 + (indice % 7);
  return Array.from(
    { length: PAGINAS_MUESTRA_OAG },
    (_, n) =>
      `${periodo}-${String(primero + n * SEPARACION_DIAS).padStart(2, '0')}`,
  );
}

/**
 * Salidas a pedir en la fecha `indice` de la muestra, en el formato `DepartureDateTime`
 * de OAG (hora local del origen). Si el día entra en una página se pide entero: partirlo
 * por franjas solo traería menos vuelos.
 */
export function salidasDeMuestra(
  fecha: string,
  indice: number,
  diaEnUnaPagina: boolean,
) {
  if (diaEnUnaPagina || indice === 0) return fecha;
  const inicio = INICIOS_FRANJA[indice % INICIOS_FRANJA.length];
  return `${fecha}T${inicio}/${fecha}T23:59`;
}

/** Si una consulta de `salidasDeMuestra` pidió solo una franja del día. */
export const esFranja = (salidas: string) => salidas.includes('/');
