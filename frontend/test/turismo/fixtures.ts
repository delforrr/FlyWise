import type { CiudadIndice, ClimaDestino, FichaDestino, ItinerarioDestino, LlegadaDestino, ListadoTuristico, ParadaItinerario, PreciosDestino } from '../../app/features/turismo/types/turismo';

export const listado = (nombre: string, extra: Partial<ListadoTuristico> = {}): ListadoTuristico => ({
  nombre, descripcion: null, url: null, lat: null, lon: null, ...extra,
});

export const llegada = (origenIata: string, extra: Partial<LlegadaDestino> = {}): LlegadaDestino => ({
  origenId: origenIata.toLowerCase(), origenIata, origenNombre: `Aeropuerto ${origenIata}`, origenCiudad: null,
  origenPais: 'País', destinoId: 'eze', destinoIata: 'EZE', aerolineas: 2, otp15: null, nivel: 'SIN_DATOS',
  destacada: false, ...extra,
});

export const ciudadIndice = (iata: string, ciudad: string, extra: Partial<CiudadIndice> = {}): CiudadIndice => ({
  iata, ciudad, nombreEs: null, foto: null, pais: 'Argentina', codigoIsoPais: 'AR',
  aeropuertos: [{ iata, nombre: `Aeropuerto ${iata}` }], cantidadRutas: 40, ...extra,
});

export function fichaFixture(extra: Partial<FichaDestino> = {}): FichaDestino {
  return {
    ciudad: {
      iata: 'EZE', nombre: 'Buenos Aires', pais: 'Argentina', codigoIsoPais: 'AR', centro: { lat: -34.6, lon: -58.38 },
      aeropuertos: [
        { id: 'eze', iata: 'EZE', nombre: 'Ezeiza', latitud: -34.8, longitud: -58.5 },
        { id: 'aep', iata: 'AEP', nombre: 'Aeroparque', latitud: -34.56, longitud: -58.41 },
      ],
    },
    portada: {
      url: 'https://upload.wikimedia.org/x.jpg', ancho: 1600, alto: 229, pagina: 'https://commons.wikimedia.org/wiki/File:X.jpg',
      autor: 'Pablo Dodda', licencia: 'CC BY 2.0', licenciaUrl: 'https://creativecommons.org/licenses/by/2.0',
    },
    galeria: [],
    guia: {
      fuente: 'Wikivoyage', licencia: 'CC BY-SA 4.0', idioma: 'es', titulo: 'Buenos Aires',
      url: 'https://es.wikivoyage.org/wiki/Buenos_Aires', introduccion: 'Capital de la Argentina.',
      secciones: [
        { clave: 'ver', listados: [listado('Cabildo', { lat: -34.6, lon: -58.37 }), listado('Teatro Colón')], parrafos: [] },
        { clave: 'seguridad', listados: [], parrafos: ['Cuidá tus pertenencias en el transporte público.'] },
      ],
    },
    datosPracticos: {
      monedas: [{ nombre: 'peso argentino', codigo: 'ARS' }], idiomas: ['español'], husos: ['UTC−3'], enchufes: [],
      prefijo: '+54', fuente: 'Wikidata', licencia: 'CC0 1.0', url: 'https://www.wikidata.org/wiki/Q1486',
    },
    eventos: { fuente: 'GDACS', url: 'https://www.gdacs.org/', eventos: [] },
    clima: climaFixture(),
    llegadas: { periodo: '2026-10', origen: null, llegadas: [llegada('MIA', { otp15: 82, nivel: 'MEDIA' })] },
    errores: [],
    ...extra,
  };
}

export function climaFixture(extra: Partial<ClimaDestino> = {}): ClimaDestino {
  const mes = (n: number, maxima: number, lluvia: number) => ({ mes: n, maxima, minima: maxima - 9, lluvia });
  return {
    zonaHoraria: 'America/Argentina/Buenos_Aires',
    actual: { hora: '2026-12-09T15:00', temperatura: 27.4, sensacion: 29.1, codigo: 2, esDeDia: true },
    dias: ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((fecha, i) => ({
      fecha, codigo: i === 2 ? 63 : 1, maxima: 28 + i, minima: 19 + i, probabilidadLluvia: i === 2 ? 80 : 5,
    })),
    mensual: [30, 29, 26, 23, 19, 16, 15, 17, 19, 22, 25, 28].map((maxima, i) => mes(i + 1, maxima, 80 + i)),
    mejorEpoca: { meses: [3, 4, 10, 11], criterio: 'rango' },
    fuente: 'Open-Meteo',
    licencia: 'CC BY 4.0',
    url: 'https://open-meteo.com/',
    ...extra,
  };
}

export const parada = (nombre: string, extra: Partial<ParadaItinerario> = {}): ParadaItinerario => ({
  nombre, descripcion: null, url: null, lat: -34.6, lon: -58.38, clave: 'ver', popularidad: 0,
  kmDesdeAnterior: null, wikidataUrl: null, imagen: null, ...extra,
});

export function itinerarioFixture(extra: Partial<ItinerarioDestino> = {}): ItinerarioDestino {
  return {
    ciudad: 'Buenos Aires',
    dias: 2,
    guia: { titulo: 'Buenos Aires', url: 'https://en.wikivoyage.org/wiki/Buenos_Aires', idioma: 'en', licencia: 'CC BY-SA 4.0' },
    itinerario: [
      { dia: 1, km: 1.4, paradas: [parada('Cabildo', { popularidad: 40 }), parada('Casa Rosada', { kmDesdeAnterior: 1.4 })] },
      { dia: 2, km: 0, paradas: [parada('Caminito', { popularidad: 25 })] },
    ],
    ...extra,
  };
}

export function preciosFixture(extra: Partial<PreciosDestino> = {}): PreciosDestino {
  return {
    origen: 'EZE',
    origenAeropuerto: { id: 'id-EZE', iata: 'EZE', nombre: 'Ministro Pistarini', ciudad: 'Buenos Aires' },
    destino: 'MAD',
    moneda: 'USD',
    fuente: 'Aviasales (Travelpayouts)',
    url: 'https://www.aviasales.com/',
    configurado: true,
    precios: [
      { mes: '2027-04', precio: 830, aerolinea: 'AV', nombreAerolinea: 'Avianca', numeroVuelo: '86', escalas: 1, salida: '2027-04-10T09:00:00-03:00', regreso: '2027-04-24T12:00:00+02:00' },
      { mes: '2026-12', precio: 1017, aerolinea: 'KL', nombreAerolinea: null, numeroVuelo: '702', escalas: 0, salida: '2026-12-23T17:00:00-03:00', regreso: null },
    ],
    ...extra,
  };
}
