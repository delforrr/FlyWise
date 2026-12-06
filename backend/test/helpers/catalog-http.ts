import { jest } from '@jest/globals';
import { OPENFLIGHTS_COLUMNS } from '../../src/proveedores/catalogos/adaptador/catalogo.js';
import type { OpenFlightsDataset } from '../../src/catalogo/dominio/dataset.js';
import { catalogFile } from './catalog-file.js';
import type { PipelineConfiguration } from '../../src/ingesta/aplicacion/configuracion-proceso.js';

export function catalogSnapshot(
  dataset: OpenFlightsDataset,
): PipelineConfiguration {
  return {
    conexion: {
      tipoFuente: 'http_stream',
      urlEndpoint: 'https://raw.githubusercontent.com/flywise-test/catalog.csv',
      metodoHttp: 'GET',
      formatoDatos: 'csv',
      csvConCabecera: false,
    },
    mapeoEsquema: OPENFLIGHTS_COLUMNS[dataset].flatMap((campoDestino, index) =>
      campoDestino.startsWith('_')
        ? []
        : [{ campoDestino, columnaOrigen: String(index) }],
    ),
    configuracionProgramacion: {
      expresionCron: '',
      tamanoLote: 2000,
      tiempoLimiteSegundos: 300,
      maximoReintentos: 2,
    },
  };
}

export async function mockCatalogHttp(path: string) {
  const source =
    await import('../../src/proveedores/comun/adaptador/fuente-http.js');
  const openCsvSource = jest.fn(() => Promise.resolve(catalogFile(path)));
  jest.unstable_mockModule(
    '../../src/proveedores/comun/adaptador/fuente-http.js',
    () => ({
      ...source,
      openCsvSource,
    }),
  );
  return openCsvSource;
}
