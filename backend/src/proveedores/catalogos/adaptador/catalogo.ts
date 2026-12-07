import {
  IATA_AEROLINEA,
  ICAO_AEROLINEA,
} from '../../../catalogo/dominio/codigos.js';
import {
  CODIGO_OPERADORA_RUTA,
  MAX_ESCALAS,
  MIN_ESCALAS,
} from '../../../catalogo/dominio/ruta.js';
import { createHash } from 'node:crypto';
import type { OpenFlightsDataset } from '../../../catalogo/dominio/dataset.js';
export type CatalogRecord = Record<string, string | number | boolean | null>;

/** La fila no cumple el contrato de la fuente: se descarta y la carga sigue. */
export class FilaInvalida extends Error {}

/** Fila que se deja afuera a propósito: cuenta como descartada, pero no es un error. */
export class FilaExcluida extends FilaInvalida {}

export const OPENFLIGHTS_COLUMNS: Record<OpenFlightsDataset, string[]> = {
  aerolineas: [
    'idOpenflights',
    'nombre',
    '_alias',
    'iata',
    'icao',
    '_callsign',
    'pais',
    'activa',
  ],
  rutas: [
    'codigoAerolinea',
    'idOpenflightsAerolinea',
    'codigoOrigen',
    'idOpenflightsOrigen',
    'codigoDestino',
    'idOpenflightsDestino',
    'codigoCompartido',
    'escalas',
    '_equipment',
  ],
};

export function catalogValue(value: unknown): string | null {
  if (
    typeof value !== 'string' &&
    typeof value !== 'number' &&
    typeof value !== 'boolean'
  )
    return null;
  const text = typeof value === 'string' ? value.trim() : String(value);
  return text === '' || text === String.raw`\N` ? null : text;
}

function code(value: unknown, pattern: RegExp) {
  const text = catalogValue(value)?.toUpperCase();
  return text && pattern.test(text) ? text : null;
}

function identifier(value: unknown, required = false) {
  const text = catalogValue(value);
  const id = text && /^\d+$/.test(text) ? Number(text) : Number.NaN;
  if (Number.isSafeInteger(id) && id > 0 && id <= 2147483647) return id;
  if (required)
    throw new FilaInvalida(
      'idOpenflights: identidad invalida o marcador Unknown',
    );
  return null;
}

function requiredText(value: unknown, campo: string) {
  const text = catalogValue(value);
  if (!text) throw new FilaInvalida(`${campo}: obligatorio`);
  return text;
}

function normalizeRouteRow(row: Record<string, unknown>): CatalogRecord {
  const text = catalogValue(row.escalas);
  const escalas =
    text !== null && /^\d+$/.test(text) ? Number(text) : Number.NaN;
  if (
    !Number.isSafeInteger(escalas) ||
    escalas < MIN_ESCALAS ||
    escalas > MAX_ESCALAS
  )
    throw new FilaInvalida('escalas: entero no negativo obligatorio');
  const codigoCompartido = catalogValue(row.codigoCompartido)?.toUpperCase();
  if (
    codigoCompartido &&
    !['Y', 'N', 'TRUE', 'FALSE'].includes(codigoCompartido)
  )
    throw new FilaInvalida('codigoCompartido: indicador invalido');
  return {
    codigoAerolinea: code(row.codigoAerolinea, CODIGO_OPERADORA_RUTA),
    idOpenflightsAerolinea: identifier(row.idOpenflightsAerolinea),
    codigoOrigen: code(row.codigoOrigen, /^[A-Z0-9]{3,4}$/),
    idOpenflightsOrigen: identifier(row.idOpenflightsOrigen),
    codigoDestino: code(row.codigoDestino, /^[A-Z0-9]{3,4}$/),
    idOpenflightsDestino: identifier(row.idOpenflightsDestino),
    codigoCompartido: codigoCompartido === 'Y' || codigoCompartido === 'TRUE',
    escalas,
  };
}

export function normalizeCatalogRow(
  dataset: OpenFlightsDataset,
  row: Record<string, unknown>,
): CatalogRecord {
  if (dataset === 'rutas') return normalizeRouteRow(row);
  const indicador = catalogValue(row.activa)?.toUpperCase() ?? '';
  const activa = ['N', 'FALSE'].includes(indicador) ? false : null;
  return {
    idOpenflights: identifier(row.idOpenflights, true),
    nombre: requiredText(row.nombre, 'nombre'),
    iata: code(row.iata, IATA_AEROLINEA),
    icao: code(row.icao, ICAO_AEROLINEA),
    pais: catalogValue(row.pais),
    activa: ['Y', 'TRUE'].includes(indicador) ? true : activa,
  };
}

export const OPENFLIGHTS_FILES: Record<OpenFlightsDataset, string> = {
  aerolineas: 'airlines.dat',
  rutas: 'routes.dat',
};

// Fingerprint only source identities, before resolving mutable catalog relations.
export function claveRutaFuente(row: CatalogRecord) {
  return createHash('sha256')
    .update(
      JSON.stringify([
        row.idOpenflightsOrigen ?? row.codigoOrigen,
        row.idOpenflightsDestino ?? row.codigoDestino,
        row.idOpenflightsAerolinea ?? row.codigoAerolinea,
        row.codigoCompartido,
        row.escalas,
      ]),
    )
    .digest('hex');
}
