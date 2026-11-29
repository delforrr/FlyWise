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

/** Tamaño de página de los listados administrativos; el backend acepta hasta 100. */
export const LIMITE_PAGINA = 20;

type ValorConsulta = string | number | boolean | null | undefined;

/** Valores de un selector de filtro que significan "sin filtrar". */
const SIN_FILTRO = new Set<unknown>(['', 'todos', 'todas', 'all', null]);

/**
 * Query string de un listado: los filtros vacíos o "todos"/"todas"/"all" pasan a `undefined`
 * para que $fetch los omita. Solo para filtros donde esos valores no son un valor del contrato.
 */
export function consulta(filtros: Record<string, ValorConsulta>): Record<string, string | number | boolean | undefined> {
  return Object.fromEntries(Object.entries(filtros).map(([clave, valor]) =>
    [clave, SIN_FILTRO.has(valor) ? undefined : valor ?? undefined]));
}

/** Alta (POST a `path`) o actualización (PATCH a `path/id`) según venga `id`. */
export function guardar<T>(request: BackendRequest, path: string, id: string | undefined, body: object) {
  return request<T>(id ? `${path}/${id}` : path, { method: id ? 'PATCH' : 'POST', body });
}
