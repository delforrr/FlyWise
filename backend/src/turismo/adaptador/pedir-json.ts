/**
 * Cliente HTTP fino para las fuentes del módulo turístico (Wikimedia, GDACS, Open-Meteo y
 * Travelpayouts, que pide su token en un encabezado).
 * Nunca reintenta: un 429 pausa ese host el tiempo que pida (Retry-After) y las
 * consultas siguientes fallan sin salir a la red hasta que la pausa vence.
 */
export type PedirJson = (
  url: string,
  /** Encabezados propios de la fuente (p. ej. un token); nunca se registran. */
  encabezados?: Record<string, string>,
) => Promise<unknown>;

/** Falla de una fuente externa. Transitoria: conviene volver a intentar más tarde. */
export class ErrorFuente extends Error {
  constructor(
    mensaje: string,
    readonly transitorio: boolean,
    /** Segundos sugeridos antes de volver a consultar (Retry-After o pausa por defecto). */
    readonly reintentarEnSegundos: number,
  ) {
    super(mensaje);
    this.name = 'ErrorFuente';
  }
}

interface OpcionesCliente {
  fetch?: typeof fetch;
  ahora?: () => number;
  tiempoLimiteMs?: number;
}

const TIEMPO_LIMITE_MS = 10_000;
// Wikimedia pide identificar al cliente; sin datos personales.
const AGENTE = 'FlyWise/1.0 (proyecto academico; modulo turistico)';
const PAUSA_429_S = 60;
const PAUSA_MAXIMA_S = 15 * 60;
const PAUSA_TRANSITORIA_S = 120;

/** Retry-After en segundos o como fecha HTTP; acotado para no bloquear una fuente por horas. */
export function segundosDeEspera(valor: string | null, ahora: number): number {
  if (!valor) return PAUSA_429_S;
  const segundos = /^\d+$/.test(valor.trim())
    ? Number(valor)
    : (Date.parse(valor) - ahora) / 1000;
  if (!Number.isFinite(segundos) || segundos <= 0) return PAUSA_429_S;
  return Math.min(Math.ceil(segundos), PAUSA_MAXIMA_S);
}

function errorDeEstado(respuesta: Response, host: string, ahora: number) {
  const mensaje = `HTTP ${respuesta.status} en ${host}`;
  if (respuesta.status === 429)
    return new ErrorFuente(
      mensaje,
      true,
      segundosDeEspera(respuesta.headers.get('retry-after'), ahora),
    );
  return new ErrorFuente(
    mensaje,
    respuesta.status >= 500 || respuesta.status === 408,
    PAUSA_TRANSITORIA_S,
  );
}

/** Nombre y causa de una falla de red (fetch envuelve la causa real en `cause`). */
function describir(error: unknown) {
  if (!(error instanceof Error)) return 'error';
  const causa = error.cause as
    { code?: unknown; message?: unknown } | undefined;
  const detalle = causa?.code ?? causa?.message;
  return typeof detalle === 'string' && detalle
    ? `${error.name} (${detalle})`
    : error.name;
}

async function leerCuerpo(respuesta: Response): Promise<unknown> {
  const texto = await respuesta.text();
  // GDACS responde 200 sin cuerpo cuando no hay eventos.
  return texto.trim() ? (JSON.parse(texto) as unknown) : null;
}

export function crearPedirJson({
  fetch: pedir = fetch,
  ahora = Date.now,
  tiempoLimiteMs = TIEMPO_LIMITE_MS,
}: OpcionesCliente = {}): PedirJson {
  const pausas = new Map<string, number>();
  return async (url, encabezados = {}) => {
    const host = new URL(url).hostname;
    const pausa = pausas.get(host) ?? 0;
    if (ahora() < pausa)
      throw new ErrorFuente(
        `${host} pidió esperar`,
        true,
        Math.ceil((pausa - ahora()) / 1000),
      );
    let respuesta: Response;
    try {
      respuesta = await pedir(url, {
        headers: {
          ...encabezados,
          'User-Agent': AGENTE,
          Accept: 'application/json',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(tiempoLimiteMs),
      });
    } catch (error) {
      throw new ErrorFuente(
        `Sin respuesta de ${host}: ${describir(error)}`,
        true,
        PAUSA_TRANSITORIA_S,
      );
    }
    if (respuesta.ok) return leerCuerpo(respuesta);
    const error = errorDeEstado(respuesta, host, ahora());
    if (respuesta.status === 429)
      pausas.set(host, ahora() + error.reintentarEnSegundos * 1000);
    throw error;
  };
}
