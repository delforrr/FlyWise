import { mensajeBackend } from '../services/http';

/** Error de $fetch (ofetch): su `message` trae método, URL y código, que no se muestran. */
const esErrorDeFetch = (causa: Error) => causa.name === 'FetchError' || 'statusCode' in causa || 'data' in causa || 'response' in causa;

/**
 * Mensaje visible de un error: el que envía el backend, el de un error propio de la app (por
 * ejemplo `ErrorSolicitud`) o `alternativo`. Nunca el texto crudo de $fetch, que incluye la URL.
 */
export function mensajeError(causa: unknown, alternativo: string): string {
  const delBackend = mensajeBackend(causa);
  if (delBackend) return delBackend;
  if (causa instanceof Error && causa.message && !esErrorDeFetch(causa)) return causa.message;
  return alternativo;
}
