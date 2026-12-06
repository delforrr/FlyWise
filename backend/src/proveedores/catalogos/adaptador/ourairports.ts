import {
  IATA_AEROPUERTO,
  ICAO_AEROPUERTO,
} from '../../../catalogo/dominio/codigos.js';
import { catalogValue, FilaInvalida, type CatalogRecord } from './catalogo.js';
import type { CatalogDataset } from '../../../catalogo/dominio/dataset.js';

const TIPOS_OPERATIVOS = ['small_airport', 'medium_airport', 'large_airport'];

export function readOurAirportsRow(
  dataset: CatalogDataset,
  row: Record<string, string>,
): CatalogRecord {
  if (dataset === 'paises') return leerPais(row);
  if (dataset !== 'aeropuertos')
    throw new Error('OurAirports sólo admite países y aeropuertos');
  return leerAeropuerto(row);
}

function leerPais(row: Record<string, string>): CatalogRecord {
  if (!/^[A-Z]{2}$/.test(row.code ?? '') || !row.name?.trim())
    throw new FilaInvalida('pais: código o nombre inválido');
  return { codigoIso: row.code, nombre: row.name.trim() };
}

/** Coordenadas presentes y dentro del rango geográfico; null si no lo están. */
function leerCoordenadas(row: Record<string, string>) {
  if (!row.latitude_deg?.trim() || !row.longitude_deg?.trim()) return null;
  const latitud = Number(row.latitude_deg);
  const longitud = Number(row.longitude_deg);
  const validas =
    Number.isFinite(latitud) &&
    Number.isFinite(longitud) &&
    Math.abs(latitud) <= 90 &&
    Math.abs(longitud) <= 180;
  return validas ? { latitud, longitud } : null;
}

function tieneIdentidad(row: Record<string, string>) {
  return Boolean(
    row.id && row.name?.trim() && /^[A-Z]{2}$/.test(row.iso_country ?? ''),
  );
}

function leerAeropuerto(row: Record<string, string>): CatalogRecord {
  if (!TIPOS_OPERATIVOS.includes(row.type))
    throw new FilaInvalida('tipo: instalación sin aeropuerto operativo');
  const coordenadas = leerCoordenadas(row);
  if (!tieneIdentidad(row) || !coordenadas)
    throw new FilaInvalida(
      'aeropuerto: identidad, país o coordenadas inválidas',
    );
  return {
    identificador: row.id,
    nombre: row.name.trim(),
    ciudad: catalogValue(row.municipality),
    codigoIso: row.iso_country,
    ...coordenadas,
    iata: IATA_AEROPUERTO.test(row.iata_code ?? '') ? row.iata_code : null,
    icao: ICAO_AEROPUERTO.test(row.icao_code ?? '') ? row.icao_code : null,
  };
}
