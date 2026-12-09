import {
  OPENFLIGHTS_COLUMNS,
  OPENFLIGHTS_FILES,
} from './adaptador/catalogo.js';

/**
 * Definición estática de los servicios que el sistema siembra al arrancar.
 * OurAirports aporta países y aeropuertos; OpenFlights (desactualizado) solo
 * aerolíneas y rutas. Lo que el administrador cambia después
 * (pausa, cron, zona) vive en la base y la siembra no lo pisa.
 */
const limites = {
  tamanoLote: 2000,
  tiempoLimiteSegundos: 300,
  maximoReintentos: 2,
};

const ourAirports = (
  id: string,
  dataset: 'paises' | 'aeropuertos',
  archivo: string,
  expresionCron: string,
) => ({
  id,
  nombre: `OurAirports: ${dataset}`,
  slug: `ourairports-${dataset}`,
  proveedor: 'OurAirports' as const,
  entidadDestino: dataset,
  descripcion: 'Catálogo geográfico OurAirports; importar países primero.',
  esSistema: true,
  pausado: true,
  expresionCron,
  configuracion: {
    conexion: {
      tipoFuente: 'http_stream',
      metodoHttp: 'GET',
      formatoDatos: 'csv',
      csvConCabecera: true,
      urlEndpoint: `https://davidmegginson.github.io/ourairports-data/${archivo}`,
    },
    mapeoEsquema: [],
    ...limites,
  },
});

const openFlights = (id: string, dataset: 'aerolineas' | 'rutas') => ({
  id,
  nombre: `OpenFlights: ${dataset}`,
  slug: `openflights-${dataset}`,
  proveedor: 'OpenFlights' as const,
  entidadDestino: dataset,
  descripcion: 'Catálogo OpenFlights; rutas históricas, sin información OTP.',
  esSistema: true,
  pausado: false,
  configuracion: {
    conexion: {
      tipoFuente: 'http_stream',
      metodoHttp: 'GET',
      formatoDatos: 'csv',
      csvConCabecera: false,
      separadorCsv: ',',
      urlEndpoint: `https://raw.githubusercontent.com/jpatokal/openflights/master/data/${OPENFLIGHTS_FILES[dataset]}`,
    },
    mapeoEsquema: OPENFLIGHTS_COLUMNS[dataset].flatMap(
      (campoDestino, posicion) =>
        campoDestino.startsWith('_')
          ? []
          : [{ columnaOrigen: String(posicion), campoDestino }],
    ),
    ...limites,
  },
});

export const SERVICIOS_CATALOGO = [
  ourAirports(
    '00000000-0000-4000-8000-000000000010',
    'paises',
    'countries.csv',
    '0 3 * * *',
  ),
  ourAirports(
    '00000000-0000-4000-8000-000000000011',
    'aeropuertos',
    'airports.csv',
    '30 3 * * *',
  ),
  openFlights('00000000-0000-4000-8000-000000000003', 'aerolineas'),
  openFlights('00000000-0000-4000-8000-000000000004', 'rutas'),
];
