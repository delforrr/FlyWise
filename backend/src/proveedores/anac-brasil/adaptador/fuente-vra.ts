import { periodosHaciaAtras } from '../../../operaciones/dominio/periodos.js';
import { openCsvSource } from '../../comun/adaptador/fuente-http.js';
import { soloHosts } from '../../comun/adaptador/politica-fuentes.js';

export const HOST_VRA = 'sistemas.anac.gov.br';
const BASE_VRA = `https://${HOST_VRA}/dadosabertos/Voos%20e%20opera%C3%A7%C3%B5es%20a%C3%A9reas/Voo%20Regular%20Ativo%20%28VRA%29/`;
const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
/** ANAC publica cada mes hacia fines del siguiente: se buscan los últimos meses. */
export const MESES_SONDEO_VRA = 6;
const TIEMPO_LIMITE_LISTADO_MS = 15_000;
const TIEMPO_LIMITE_DESCARGA_S = 600;

/** Carpeta del mes en el portal de datos abiertos, p. ej. `…/2026/10%20-%20Outubro/`. */
export function urlCarpetaVra(periodo: string) {
  const [anio, mes] = periodo.split('-');
  const carpeta = `${mes} - ${MESES[Number(mes) - 1]}`;
  return `${BASE_VRA}${anio}/${encodeURIComponent(carpeta)}/`;
}

/**
 * Nombre del CSV del mes en el listado de la carpeta. El nombre no sigue un patrón fijo
 * (`VRA_20264.csv`, `VRA_202512.csv`), por eso se lee del listado; null si no está.
 */
export function archivoCsvVra(listado: string) {
  const nombres = [...listado.matchAll(/href="(VRA_\d{5,6}\.csv)"/gi)].map(
    (m) => m[1],
  );
  return nombres.length === 1 ? nombres[0] : null;
}

/** HTML del listado de una carpeta; null si no existe (404). Otro estado es un error. */
export type ListarCarpetaVra = (url: string) => Promise<string | null>;

export const listarCarpetaVra: ListarCarpetaVra = async (url) => {
  const respuesta = await fetch(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(TIEMPO_LIMITE_LISTADO_MS),
  });
  if (respuesta.status === 404) return null;
  if (respuesta.status !== 200)
    throw new Error(`ANAC respondió HTTP ${respuesta.status}`);
  return respuesta.text();
};

/** URL del CSV del mes; null si ANAC todavía no lo publicó. */
export async function urlCsvVra(periodo: string, listar = listarCarpetaVra) {
  const carpeta = urlCarpetaVra(periodo);
  const listado = await listar(carpeta);
  const archivo = listado && archivoCsvVra(listado);
  return archivo ? `${carpeta}${archivo}` : null;
}

/** Último mes publicado desde `desde` (incluido) hacia atrás; null si ninguno. */
export async function ultimoPeriodoPublicadoVra(
  desde: string,
  listar = listarCarpetaVra,
  meses = MESES_SONDEO_VRA,
) {
  for (const periodo of periodosHaciaAtras(desde, meses))
    if (await urlCsvVra(periodo, listar)) return periodo;
  return null;
}

/** Abre el CSV por stream, sin bajarlo a disco: un mes pesa unos 12 MB. */
export async function abrirCsvVra(url: string) {
  const respuesta = await openCsvSource(
    {
      tipoFuente: 'http_stream',
      metodoHttp: 'GET',
      formatoDatos: 'csv',
      urlEndpoint: url,
    },
    soloHosts(HOST_VRA),
    TIEMPO_LIMITE_DESCARGA_S,
  );
  const largo = Number(respuesta.headers['content-length']);
  return { stream: respuesta, bytes: Number.isFinite(largo) ? largo : 0 };
}
