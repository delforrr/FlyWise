import { periodosHaciaAtras } from '../../operaciones/dominio/periodos.js';
import { urlBts } from './periodo-bts.js';

/** Cuántos meses hacia atrás se busca: BTS publica con unos dos o tres meses de demora. */
export const MESES_SONDEO_BTS = 6;
const TIEMPO_LIMITE_SONDEO_MS = 15_000;

/** Si TranStats ya ofrece el archivo: true (200), false (404); cualquier otra respuesta es un error. */
export type ConsultaPublicacionBts = (url: string) => Promise<boolean>;

export const consultarTranstats: ConsultaPublicacionBts = async (url) => {
  const respuesta = await fetch(url, {
    method: 'HEAD',
    redirect: 'manual',
    signal: AbortSignal.timeout(TIEMPO_LIMITE_SONDEO_MS),
  });
  if (respuesta.status === 200) return true;
  if (respuesta.status === 404) return false;
  throw new Error(`TranStats respondió HTTP ${respuesta.status}`);
};

/**
 * Último mes que BTS ya publicó, buscando desde `desde` (incluido) hacia atrás;
 * null si ninguno de los meses sondeados está publicado.
 */
export async function ultimoPeriodoPublicadoBts(
  desde: string,
  publicado: ConsultaPublicacionBts = consultarTranstats,
  meses = MESES_SONDEO_BTS,
) {
  for (const periodo of periodosHaciaAtras(desde, meses))
    if (await publicado(urlBts(periodo))) return periodo;
  return null;
}
