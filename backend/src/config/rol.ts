/**
 * Rol del proceso: qué parte del backend ejecuta.
 *  - `api`: HTTP y encolado; no registra procesadores de BullMQ ni tareas de fondo.
 *  - `worker`: procesadores, programadores (crons), siembra y recuperación; sin HTTP.
 *  - `todo` (por defecto): ambos en un solo proceso; es el modo de desarrollo, e2e y
 *    producción (docs/decisiones/0001-proceso-unico.md).
 *
 * Los decoradores de Nest se evalúan al importar los módulos, antes de que
 * `ConfigModule` cargue `.env`, así que el rol se lee de `process.env` (y, si no
 * está definido, del `.env` del directorio actual sin pisar lo ya exportado).
 */
export type RolProceso = 'api' | 'worker' | 'todo';

const ROLES: readonly string[] = ['api', 'worker', 'todo'];

export function rolProceso(): RolProceso {
  if (process.env.FLYWISE_ROL === undefined) cargarRolDeEnv();
  const rol = process.env.FLYWISE_ROL ?? 'todo';
  if (!ROLES.includes(rol))
    throw new Error(`FLYWISE_ROL inválido: "${rol}" (api, worker o todo)`);
  return rol as RolProceso;
}

function cargarRolDeEnv() {
  try {
    process.loadEnvFile();
  } catch {
    // Sin .env se asume el valor por defecto; ConfigModule validará el resto.
  }
}

export const ejecutaApi = () => rolProceso() !== 'worker';
export const ejecutaWorker = () => rolProceso() !== 'api';

/** Proveedores que solo viven donde corre el worker (procesadores de colas). */
export function soloWorker<T>(...proveedores: T[]): T[] {
  return ejecutaWorker() ? proveedores : [];
}
