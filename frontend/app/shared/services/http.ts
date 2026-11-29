/**
 * Contrato de la capa HTTP. Los services reciben un `BackendRequest` por parámetro, así
 * no dependen de Vue ni de Nuxt y las pruebas pueden reemplazarlo por un stub.
 */
export type MetodoHttp = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface OpcionesSolicitud {
  method?: MetodoHttp;
  body?: object | BodyInit | null;
  signal?: AbortSignal;
  query?: Record<string, string | number | boolean | null | undefined>;
}

/** Ejecuta una petición contra `/api` con la sesión vigente. */
export type BackendRequest = <T>(path: string, options?: OpcionesSolicitud) => Promise<T>;

/** Sobre de los listados paginados del backend. */
export interface Pagina<T> {
  datos: T[];
  total: number;
  pagina?: number;
  limite?: number;
}

/** Cuerpo de error de $fetch (`FetchError.data`); `undefined` si la causa no lo trae. */
export function datosError(causa: unknown): Record<string, unknown> | undefined {
  const data = (causa as { data?: unknown } | null)?.data;
  return data && typeof data === 'object' ? (data as Record<string, unknown>) : undefined;
}

/** Código HTTP de un error de $fetch. */
export function estadoHttp(causa: unknown): number | undefined {
  const estado = (causa as { statusCode?: unknown } | null)?.statusCode;
  return typeof estado === 'number' ? estado : undefined;
}

/**
 * Mensaje que el backend envía en `data.message`. Los errores de validación llegan como
 * lista y se unen en una sola frase. Nunca devuelve la URL ni el texto crudo de $fetch.
 */
export function mensajeBackend(causa: unknown): string | undefined {
  const mensaje = datosError(causa)?.message;
  if (Array.isArray(mensaje)) return mensaje.filter(parte => typeof parte === 'string').join(' ') || undefined;
  return typeof mensaje === 'string' && mensaje ? mensaje : undefined;
}
