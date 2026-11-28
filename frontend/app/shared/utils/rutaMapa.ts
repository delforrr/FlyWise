import type { Aeropuerto } from '~/types/airport';
import type { ExtremoRutaApi, FlightRoute, RutaMapaApi } from '~/types/route';

const etiqueta = (extremo: ExtremoRutaApi) => extremo.iata ?? extremo.icao ?? extremo.nombre;

/** Adapta una ruta de la API al modelo de vista del mapa y del panel, sin recalcular su puntualidad. */
export function mapRutaMapa(ruta: RutaMapaApi): FlightRoute {
  const aerolineas = ruta.aerolineas.map((a) => ({ codigoAerolinea: a.iata ?? '—', nombreAerolinea: a.nombre, puntualidad: a.puntualidad }));
  return {
    id: ruta.id,
    origenId: ruta.origen.id,
    originIata: etiqueta(ruta.origen),
    originName: ruta.origen.nombre,
    originCity: ruta.origen.ciudad ?? ruta.origen.nombre,
    originCoordinates: ruta.origen.coordenadas,
    destinoId: ruta.destino.id,
    destinationIata: etiqueta(ruta.destino),
    destinationName: ruta.destino.nombre,
    destinationCity: ruta.destino.ciudad ?? ruta.destino.nombre,
    destinationCoordinates: ruta.destino.coordenadas,
    distanciaKm: ruta.distanciaKm ?? 0,
    aerolineas,
    primaryAirline: aerolineas.length > 1 ? `${aerolineas.length} aerolíneas` : aerolineas[0]?.nombreAerolinea ?? 'Desconocida',
    flightType: ruta.escalas === 0 ? 'direct' : 'connecting',
    puntualidad: ruta.puntualidad,
  };
}

function aeropuertoDe(extremo: ExtremoRutaApi): Aeropuerto {
  return {
    id: extremo.id,
    codigoIata: extremo.iata,
    iata: etiqueta(extremo),
    icao: extremo.icao ?? undefined,
    nombre: extremo.nombre,
    ciudad: extremo.ciudad ?? extremo.nombre,
    pais: extremo.pais,
    codigoIsoPais: extremo.codigoIsoPais ?? null,
    coordenadas: extremo.coordenadas,
  };
}

/** Aeropuertos únicos que aparecen como extremos de las rutas recibidas. */
export function aeropuertosDeRutas(rutas: RutaMapaApi[]): Aeropuerto[] {
  const porId = new Map<string, Aeropuerto>();
  for (const { origen, destino } of rutas) {
    for (const extremo of [origen, destino]) {
      if (!porId.has(extremo.id)) porId.set(extremo.id, aeropuertoDe(extremo));
    }
  }
  return [...porId.values()];
}
