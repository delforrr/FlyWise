import { mapAeropuerto } from '~/shared/utils/aeropuerto';
import type { Aeropuerto } from '~/shared/types/airport';
import type { FlightRoute, RutaMapaApi } from '~/shared/types/route';

/** Adapta una ruta de la API al modelo de vista del mapa y del panel, sin recalcular su puntualidad. */
export function mapRutaMapa(ruta: RutaMapaApi): FlightRoute {
  const aerolineas = ruta.aerolineas.map((a) => ({ codigoAerolinea: a.iata ?? '—', nombreAerolinea: a.nombre, puntualidad: a.puntualidad }));
  return {
    id: ruta.id,
    origen: mapAeropuerto(ruta.origen),
    destino: mapAeropuerto(ruta.destino),
    distanciaKm: ruta.distanciaKm ?? 0,
    distanciaNm: ruta.distanciaNm ?? 0,
    aerolineas,
    primaryAirline: aerolineas.length > 1 ? `${aerolineas.length} aerolíneas` : aerolineas[0]?.nombreAerolinea ?? 'Desconocida',
    flightType: ruta.escalas === 0 ? 'direct' : 'connecting',
    puntualidad: ruta.puntualidad,
  };
}

/** Aeropuertos únicos que aparecen como extremos de las rutas recibidas. */
export function aeropuertosDeRutas(rutas: RutaMapaApi[]): Aeropuerto[] {
  const porId = new Map<string, Aeropuerto>();
  for (const { origen, destino } of rutas) {
    for (const extremo of [origen, destino]) {
      if (!porId.has(extremo.id)) porId.set(extremo.id, mapAeropuerto(extremo));
    }
  }
  return [...porId.values()];
}
