import type { PedirJson } from './wikivoyage.js';

const TIEMPO_LIMITE_MS = 8000;
// Wikimedia pide identificar al cliente; sin datos personales.
const AGENTE = 'FlyWise/1.0 (proyecto academico; guia de destinos)';

/** GET a una fuente pública fija; un estado no exitoso es un error. */
export const pedirJson: PedirJson = async (url) => {
  const respuesta = await fetch(url, {
    headers: { 'User-Agent': AGENTE, Accept: 'application/json' },
    redirect: 'follow',
    signal: AbortSignal.timeout(TIEMPO_LIMITE_MS),
  });
  if (!respuesta.ok)
    throw new Error(`HTTP ${respuesta.status} en ${new URL(url).hostname}`);
  return respuesta.json();
};
