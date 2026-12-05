import { fileURLToPath } from 'node:url';
import { catalogFile } from './catalog-file.js';
import type { CatalogImportService } from '../../src/etl/catalog-import.service.js';
import type { PipelineConfiguration } from '../../src/adapters/pipeline-configuration.js';

/**
 * Catálogo sintético versionado (test/fixtures/catalogo): OurAirports para
 * países y aeropuertos, formato OpenFlights para aerolíneas y rutas.
 * Resultados esperados por dataset:
 * - países: 3 leídos, 3 procesados.
 * - aeropuertos: 7 leídos, 5 procesados (un helipuerto y una coordenada inválida).
 * - aerolíneas: 4 leídas, 3 procesadas (identidad centinela -1).
 * - rutas: 7 leídas, 4 procesadas (destino desconocido, extremos iguales, escalas inválidas).
 */
export const archivoCatalogo = (nombre: string) =>
  fileURLToPath(new URL(`../fixtures/catalogo/${nombre}`, import.meta.url));

export const configuracionOurAirports = (
  archivo: string,
): PipelineConfiguration => ({
  conexion: {
    tipoFuente: 'http_stream',
    urlEndpoint: `https://davidmegginson.github.io/ourairports-data/${archivo}`,
    metodoHttp: 'GET',
    formatoDatos: 'csv',
    csvConCabecera: true,
    proveedor: 'ourairports',
  },
  mapeoEsquema: [],
  configuracionProgramacion: {
    expresionCron: '',
    tamanoLote: 1000,
    tiempoLimiteSegundos: 60,
    maximoReintentos: 2,
  },
});

/** Importa los cuatro datasets en orden y devuelve el resultado de cada uno. */
export async function importarCatalogoSintetico(
  service: CatalogImportService,
  ejecucionId?: string,
) {
  return {
    paises: await service.importCatalog(
      'paises',
      catalogFile(archivoCatalogo('countries.csv')),
      ejecucionId,
      configuracionOurAirports('countries.csv'),
    ),
    aeropuertos: await service.importCatalog(
      'aeropuertos',
      catalogFile(archivoCatalogo('airports.csv')),
      ejecucionId,
      configuracionOurAirports('airports.csv'),
    ),
    aerolineas: await service.importCatalog(
      'aerolineas',
      catalogFile(archivoCatalogo('airlines.dat')),
      ejecucionId,
    ),
    rutas: await service.importCatalog(
      'rutas',
      catalogFile(archivoCatalogo('routes.dat')),
      ejecucionId,
    ),
  };
}
