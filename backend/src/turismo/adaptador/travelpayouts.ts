/**
 * Travelpayouts (Aviasales Data API): el precio más bajo de ida y vuelta por mes que vieron
 * los usuarios de Aviasales en los últimos días. Es orientativo: se cachea en su origen y
 * puede no estar disponible al buscarlo. Acepta códigos IATA de aeropuerto y los lleva a
 * su ciudad (EZE → BUE).
 */

export interface PrecioMes {
  /** `AAAA-MM` del vuelo de ida. */
  mes: string;
  /** Ida y vuelta, en la moneda pedida (USD). */
  precio: number;
  /** IATA de la aerolínea que vende el vuelo. */
  aerolinea: string | null;
  numeroVuelo: string | null;
  escalas: number;
  salida: string | null;
  regreso: string | null;
}

const IATA = /^[A-Z0-9]{3}$/;
export const MONEDA = 'USD';

/** Solo se interpolan códigos IATA validados. */
export function urlPreciosMensuales(origen: string, destino: string) {
  if (!IATA.test(origen) || !IATA.test(destino))
    throw new Error('Códigos IATA inválidos');
  const url = new URL('https://api.travelpayouts.com/v1/prices/monthly');
  url.search = new URLSearchParams({
    origin: origen,
    destination: destino,
    currency: MONEDA,
  }).toString();
  return url.toString();
}

export const encabezadosTravelpayouts = (token: string) => ({
  'x-access-token': token,
});

type Crudo = Record<string, unknown>;

const texto = (valor: unknown) =>
  typeof valor === 'string' && valor.trim() ? valor.trim() : null;

function precioDe(mes: string, crudo: Crudo): PrecioMes | null {
  const precio = crudo.price;
  if (!/^\d{4}-\d{2}$/.test(mes) || typeof precio !== 'number' || precio <= 0)
    return null;
  const vuelo = crudo.flight_number;
  return {
    mes,
    precio,
    aerolinea: texto(crudo.airline),
    numeroVuelo:
      typeof vuelo === 'number' || typeof vuelo === 'string'
        ? String(vuelo)
        : null,
    escalas: typeof crudo.transfers === 'number' ? crudo.transfers : 0,
    salida: texto(crudo.departure_at),
    regreso: texto(crudo.return_at),
  };
}

/**
 * Precios por mes, del más barato al más caro. Una respuesta sin `success` es una falla;
 * sin meses, «no hay precios» para ese tramo.
 */
export function interpretarPreciosMensuales(respuesta: unknown): PrecioMes[] {
  const cuerpo = respuesta as { success?: unknown; data?: unknown } | null;
  if (cuerpo?.success !== true)
    throw new Error('Respuesta inesperada de Travelpayouts');
  const datos =
    cuerpo.data && typeof cuerpo.data === 'object'
      ? (cuerpo.data as Record<string, Crudo>)
      : {};
  return Object.entries(datos)
    .map(([mes, crudo]) => precioDe(mes, crudo))
    .filter((p): p is PrecioMes => p !== null)
    .sort((a, b) => a.precio - b.precio || a.mes.localeCompare(b.mes));
}
