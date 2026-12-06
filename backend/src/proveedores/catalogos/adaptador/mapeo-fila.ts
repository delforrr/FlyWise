import type { CatalogDataset } from '../../../catalogo/dominio/dataset.js';
import { esDatasetOpenFlights } from '../../../catalogo/dominio/dataset.js';
import type { PipelineConfiguration } from '../../../ingesta/aplicacion/configuracion-proceso.js';
import {
  catalogValue,
  claveRutaFuente,
  FilaInvalida,
  normalizeCatalogRow,
  type CatalogRecord,
} from './catalogo.js';
import { readOpenFlightsRow } from './openflights.js';
import { readOurAirportsRow } from './ourairports.js';

type ReglaMapeo = PipelineConfiguration['mapeoEsquema'][number];
type Valor = string | number | boolean | null | undefined;

/** Cómo se lee una fila de la fuente: contrato fijo de OurAirports u OpenFlights, o el mapeo del servicio. */
export interface LecturaCatalogo {
  dataset: CatalogDataset;
  esOurAirports: boolean;
  configuracion?: PipelineConfiguration;
}

const VACIO_CSV = String.raw`\N`;
const BOOLEANOS = ['Y', 'N', 'TRUE', 'FALSE', '1', '0'];
const CODIGOS_OPCIONALES = [
  'iata',
  'icao',
  'codigoIso',
  'codigoOrigen',
  'codigoDestino',
  'codigoAerolinea',
];

/** Convierte una fila cruda del CSV en un registro de catálogo normalizado. */
export function leerFilaCatalogo(
  lectura: LecturaCatalogo,
  raw: Record<string, string>,
) {
  const { dataset, esOurAirports, configuracion } = lectura;
  const mapeada = mapear(lectura, raw);
  const fila =
    esOurAirports || !esDatasetOpenFlights(dataset)
      ? (mapeada as CatalogRecord)
      : normalizeCatalogRow(dataset, mapeada);
  if (dataset === 'rutas') fila.claveImportacion = claveRutaFuente(fila);
  for (const regla of configuracion?.mapeoEsquema ?? [])
    if (regla.required && fila[regla.campoDestino] === null)
      throw new FilaInvalida(`${regla.campoDestino}: obligatorio o inválido`);
  return { fila, codigosNormalizados: marcarCodigosInvalidos(mapeada, fila) };
}

function mapear(
  { dataset, esOurAirports, configuracion }: LecturaCatalogo,
  raw: Record<string, string>,
): Record<string, unknown> {
  if (esOurAirports) return readOurAirportsRow(dataset, raw);
  if (configuracion) return aplicarMapeo(configuracion.mapeoEsquema, raw);
  return esDatasetOpenFlights(dataset) ? readOpenFlightsRow(dataset, raw) : {};
}

function aplicarMapeo(reglas: ReglaMapeo[], raw: Record<string, string>) {
  const mapeada: Record<string, unknown> = {};
  for (const regla of reglas) {
    const valor = transformar(regla, raw[regla.columnaOrigen]);
    if (typeof valor === 'number' && !Number.isFinite(valor))
      throw new FilaInvalida(`${regla.campoDestino}: número no finito`);
    if (regla.required && catalogValue(valor) === null)
      throw new FilaInvalida(`${regla.campoDestino}: obligatorio`);
    mapeada[regla.campoDestino] = valor;
  }
  return mapeada;
}

function transformar(regla: ReglaMapeo, valor: Valor): Valor {
  switch (regla.transform) {
    case 'uppercase':
      return String(valor ?? '').toUpperCase();
    case 'trim':
      return String(valor ?? '').trim();
    case 'to_number':
      return aNumero(valor);
    case 'to_boolean':
      return aBooleano(valor, regla.campoDestino);
    default:
      return valor;
  }
}

function aNumero(valor: Valor) {
  return valor == null || String(valor).trim() === '' || valor === VACIO_CSV
    ? null
    : Number(valor);
}

function aBooleano(valor: Valor, campo: string) {
  const texto = String(valor ?? '')
    .trim()
    .toUpperCase();
  if (!texto || texto === VACIO_CSV) return null;
  if (!BOOLEANOS.includes(texto))
    throw new FilaInvalida(`${campo}: booleano invalido`);
  return ['Y', 'TRUE', '1'].includes(texto);
}

/** Un código opcional informado pero inválido queda en NULL y se marca; devuelve cuántos se normalizaron. */
function marcarCodigosInvalidos(
  mapeada: Record<string, unknown>,
  fila: CatalogRecord,
) {
  let normalizados = 0;
  for (const campo of CODIGOS_OPCIONALES) {
    const original = catalogValue(mapeada[campo]);
    if (
      original &&
      !['-', 'N/A'].includes(original.toUpperCase()) &&
      fila[campo] === null
    ) {
      normalizados++;
      fila[`${campo}Invalid`] = true;
    }
  }
  return normalizados;
}
