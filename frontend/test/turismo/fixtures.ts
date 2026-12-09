import type { CiudadIndice, FichaDestino, LlegadaDestino, ListadoTuristico } from '../../app/features/turismo/types/turismo';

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
        { iata: 'EZE', nombre: 'Ezeiza', latitud: -34.8, longitud: -58.5 },
        { iata: 'AEP', nombre: 'Aeroparque', latitud: -34.56, longitud: -58.41 },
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
    llegadas: { periodo: '2026-10', origen: null, llegadas: [llegada('MIA', { otp15: 82, nivel: 'MEDIA' })] },
    errores: [],
    ...extra,
  };
}
