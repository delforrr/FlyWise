import type { FlightRoute } from '~/shared/types/route';

export function findRouteBetween(rutas: FlightRoute[], origenId?: string, destinoId?: string): FlightRoute | null {
  if (!origenId || !destinoId) return null;
  return rutas.find(r => r.origen.id === origenId && r.destino.id === destinoId && r.flightType !== 'connecting') ?? null;
}
export function queryMatchingRoutes(rutas: FlightRoute[], origenId?: string, destinoId?: string): FlightRoute[] {
  return rutas.filter(r =>
    (!origenId || r.origen.id === origenId) && (!destinoId || r.destino.id === destinoId)
  );
}
