import { setTimeout as esperar } from 'node:timers/promises';
import { FalloOag } from '../aplicacion/alcance-oag.js';
import { CredencialOagRechazada, FalloTransitorioOag } from './errores-oag.js';

// Un 429 breve es el ritmo normal de la suscripción: se repite la misma página.
const MAX_REPETICIONES_429 = 3;
const MAX_ESPERA_429_MS = 120_000;
const ESPERA_429_SIN_CABECERA_MS = 2000;
const TIEMPO_LIMITE_PAGINA_MS = 30_000;

export type CuotaOag = {
  reservar(): Promise<void>;
  pausar(hasta: number): Promise<void>;
};

async function aplicarCuota(
  operar: () => Promise<void> | undefined,
  reintentarDesde?: number,
) {
  try {
    await operar();
  } catch (error) {
    throw new FalloTransitorioOag(
      'No fue posible coordinar la cuota de OAG',
      reintentarDesde,
      error,
    );
  }
}

async function pedirPagina(url: URL, clave: string, cuota?: CuotaOag) {
  await aplicarCuota(() => cuota?.reservar());
  try {
    return await fetch(url.toString(), {
      headers: { 'Subscription-Key': clave },
      redirect: 'manual',
      signal: AbortSignal.timeout(TIEMPO_LIMITE_PAGINA_MS),
    });
  } catch (error) {
    throw new FalloTransitorioOag(
      'No fue posible obtener la página de OAG',
      undefined,
      error,
    );
  }
}

/** Instante en que OAG pide reintentar (segundos o fecha HTTP), nunca anterior a ahora. */
function reintentarDesdeCabecera(cabecera: string | undefined, ahora: number) {
  if (!cabecera) return undefined;
  const fecha = /^\d+$/.test(cabecera)
    ? ahora + Number(cabecera) * 1000
    : Date.parse(cabecera);
  return Number.isFinite(fecha) ? Math.max(ahora, fecha) : undefined;
}

/** Pausa la cuota y, si la espera es breve y quedan repeticiones, aguarda para repetir la página. */
async function esperarSiEsBreve(
  cuota: CuotaOag | undefined,
  reintentarDesde: number | undefined,
  repeticiones: number,
  ahora: number,
) {
  const hasta = reintentarDesde ?? ahora + ESPERA_429_SIN_CABECERA_MS;
  await aplicarCuota(() => cuota?.pausar(hasta), reintentarDesde);
  if (repeticiones >= MAX_REPETICIONES_429 || hasta - ahora > MAX_ESPERA_429_MS)
    return false;
  await esperar(Math.max(0, hasta - Date.now()));
  return true;
}

/** Credencial rechazada o error del cliente: no tiene sentido reintentar. */
function exigirFalloReintentable(status: number) {
  if (status === 401 || status === 403)
    throw new CredencialOagRechazada(`OAG respondió HTTP ${status}`);
  if (status !== 429 && status < 500)
    throw new FalloOag(`OAG respondió HTTP ${status}`, {
      causa: 'FUENTE_NO_DISPONIBLE',
    });
}

export async function descargarPagina(
  url: URL,
  clave: string,
  cuota?: CuotaOag,
  repeticiones = 0,
): Promise<Response> {
  const respuesta = await pedirPagina(url, clave, cuota);
  if (respuesta.ok) return respuesta;

  const { status } = respuesta;
  const cabecera = respuesta.headers.get('Retry-After')?.trim();
  await respuesta.body?.cancel().catch(() => undefined);
  exigirFalloReintentable(status);
  const ahora = Date.now();
  const reintentarDesde = reintentarDesdeCabecera(cabecera, ahora);
  if (
    status === 429 &&
    (await esperarSiEsBreve(cuota, reintentarDesde, repeticiones, ahora))
  )
    return descargarPagina(url, clave, cuota, repeticiones + 1);
  throw new FalloTransitorioOag(
    status === 429 ? 'Cuota de OAG agotada' : `OAG respondió HTTP ${status}`,
    reintentarDesde,
    undefined,
    status === 429 ? 'CUOTA' : 'FUENTE_NO_DISPONIBLE',
  );
}
