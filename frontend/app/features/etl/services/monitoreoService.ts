import type { BackendRequest } from '~/shared/services/http';
import type { EstadisticasSistema, InstantaneaMonitoreo } from '../types/monitoreo';
import { crearParserSse } from '../utils/sse';

/** Estadísticas del sistema (`/administracion/estadisticas`). */
export function createMonitoreoService(request: BackendRequest) {
  return {
    estadisticas: () => request<EstadisticasSistema>('/administracion/estadisticas'),
  };
}

/** El stream respondió con un estado HTTP de error; `statusCode` permite renovar la sesión en un 401. */
export class ErrorFlujo extends Error {
  constructor(readonly statusCode: number) {
    super(`El stream de monitoreo respondió ${statusCode}`);
  }
}

export interface OpcionesFlujo {
  token: string | null;
  signal: AbortSignal;
  alRecibir: (instantanea: InstantaneaMonitoreo) => void;
  /** Evento `error` del servidor: no pudo leer las colas (el stream sigue abierto). */
  alFallar?: (mensaje: string) => void;
  fetcher?: typeof fetch;
}

const RUTA_FLUJO = '/api/etl/monitoreo/stream';

/**
 * Consume el SSE con `fetch` y `ReadableStream` para enviar `Authorization` (EventSource no puede)
 * y así no poner el JWT en la URL. Resuelve cuando el servidor cierra el stream y rechaza ante un
 * error de red o HTTP; abortar la señal lo termina con un AbortError.
 */
export async function conectarFlujoMonitoreo({ token, signal, alRecibir, alFallar, fetcher = (...args) => fetch(...args) }: OpcionesFlujo) {
  const respuesta = await fetcher(RUTA_FLUJO, {
    signal,
    headers: { Accept: 'text/event-stream', ...(token && { Authorization: `Bearer ${token}` }) },
  });
  if (!respuesta.ok || !respuesta.body) throw new ErrorFlujo(respuesta.status);
  const parser = crearParserSse(({ evento, datos }) => {
    const contenido: unknown = JSON.parse(datos);
    if (evento === 'instantanea') alRecibir(contenido as InstantaneaMonitoreo);
    else if (evento === 'error') alFallar?.((contenido as { mensaje: string }).mensaje);
  });
  const lector = respuesta.body.pipeThrough(new TextDecoderStream()).getReader();
  for (let lectura = await lector.read(); !lectura.done; lectura = await lector.read()) parser.alimentar(lectura.value);
}
