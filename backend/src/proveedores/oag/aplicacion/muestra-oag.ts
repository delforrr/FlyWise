/**
 * Muestra de un tramo: una página de OAG por cada fecha, en lugar de todo el mes. Así
 * el plan gratuito alcanza para cientos de rutas (docs/decisiones/0003-muestreo-oag.md).
 */
export const PAGINAS_MUESTRA_OAG = 3;

const SEPARACION_DIAS = 10;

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
