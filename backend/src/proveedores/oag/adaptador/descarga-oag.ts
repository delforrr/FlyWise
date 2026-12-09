import { setTimeout as esperar } from 'node:timers/promises';
import { FalloOag } from '../aplicacion/alcance-oag.js';
import {
  PresupuestoOagAgotado,
  type PresupuestoOag,
} from '../aplicacion/presupuesto-oag.js';
import { CredencialOagRechazada, FalloTransitorioOag } from './errores-oag.js';

// Un 429 breve es el ritmo normal de la suscripción: se repite la misma página.
const MAX_REPETICIONES_429 = 3;
const MAX_ESPERA_429_MS = 120_000;
const ESPERA_429_SIN_CABECERA_MS = 2000;
const TIEMPO_LIMITE_PAGINA_MS = 30_000;
// Lo que se lee de una respuesta de error para reconocer la cuota agotada.
const MAX_CUERPO_ERROR = 2048;

export type CuotaOag = {
  reservar(): Promise<void>;
  pausar(hasta: number): Promise<void>;
};

/** Ritmo, presupuesto y aviso de repetición que acompañan a cada descarga. */
export interface ControlesDescargaOag {
  cuota?: CuotaOag;
  presupuesto?: PresupuestoOag;
  /** Se repitió una página porque OAG pidió esperar (HTTP 429). */
  alRepetir?: () => void;
}

async function aplicarCuota(
  operar: () => Promise<void> | undefined,
  reintentarDesde?: number,
) {
  try {
    await operar();
  } catch (error) {
    // La cuota ya explica su espera: no se la reemplaza por un mensaje genérico.
    if (error instanceof FalloTransitorioOag) throw error;
    throw new FalloTransitorioOag(
      'No fue posible coordinar la cuota de OAG',
      reintentarDesde,
      error,
    );
  }
}

/** Reserva una llamada del presupuesto; un fallo de coordinación es transitorio. */
async function reservarPresupuesto(presupuesto?: PresupuestoOag) {
  try {
    await presupuesto?.reservar();
  } catch (error) {
    if (error instanceof PresupuestoOagAgotado) throw error;
    throw new FalloTransitorioOag(
      'No fue posible coordinar el presupuesto de OAG',
      undefined,
      error,
    );
  }
}

async function pedirPagina(
  url: URL,
  clave: string,
  { cuota, presupuesto }: ControlesDescargaOag,
) {
  await reservarPresupuesto(presupuesto);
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

const rechazaAcceso = (status: number) => status === 401 || status === 403;

/** Solo el rechazo de acceso explica su motivo en el cuerpo; el resto se descarta sin leerlo. */
async function leerCuerpoError(respuesta: Response) {
  if (!rechazaAcceso(respuesta.status)) {
    await respuesta.body?.cancel().catch(() => undefined);
    return '';
  }
  const cuerpo = await respuesta.text().catch(() => '');
  return cuerpo.slice(0, MAX_CUERPO_ERROR);
}

/**
 * La cuota mensual agotada llega como 403 ("Out of call volume quota"): se marca el
 * presupuesto como agotado en lugar de tratarla como credencial rechazada.
 */
async function exigirCredencialVigente(
  status: number,
  cuerpo: string,
  presupuesto?: PresupuestoOag,
) {
  if (!rechazaAcceso(status)) return;
  if (status === 403 && /quota/i.test(cuerpo)) {
    await presupuesto?.agotar().catch(() => undefined);
    throw new PresupuestoOagAgotado();
  }
  throw new CredencialOagRechazada(`OAG respondió HTTP ${status}`);
}

/** Error del cliente: no tiene sentido reintentar. */
function exigirFalloReintentable(status: number) {
  if (status !== 429 && status < 500)
    throw new FalloOag(`OAG respondió HTTP ${status}`, {
      causa: 'FUENTE_NO_DISPONIBLE',
    });
}

export async function descargarPagina(
  url: URL,
  clave: string,
  controles: ControlesDescargaOag = {},
  repeticiones = 0,
): Promise<Response> {
  const respuesta = await pedirPagina(url, clave, controles);
  if (respuesta.ok) return respuesta;

  const { status } = respuesta;
  const cabecera = respuesta.headers.get('Retry-After')?.trim();
  const cuerpo = await leerCuerpoError(respuesta);
  await exigirCredencialVigente(status, cuerpo, controles.presupuesto);
  exigirFalloReintentable(status);
  const ahora = Date.now();
  const reintentarDesde = reintentarDesdeCabecera(cabecera, ahora);
  const { cuota } = controles;
  if (
    status === 429 &&
    (await esperarSiEsBreve(cuota, reintentarDesde, repeticiones, ahora))
  ) {
    controles.alRepetir?.();
    return descargarPagina(url, clave, controles, repeticiones + 1);
  }
  throw new FalloTransitorioOag(
    status === 429 ? 'Cuota de OAG agotada' : `OAG respondió HTTP ${status}`,
    reintentarDesde,
    undefined,
    status === 429 ? 'CUOTA' : 'FUENTE_NO_DISPONIBLE',
  );
}
