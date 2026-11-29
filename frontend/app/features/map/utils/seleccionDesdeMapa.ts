import type { Aeropuerto } from '~/shared/types/airport';
import type { ObjetoMapa } from '~/features/map/types/map';
import type { FlightRoute } from '~/shared/types/route';

/** Deck.gl entrega el objeto de la capa sin tipo: las rutas se reconocen por su `origen`. */
export function objetoDelMapa(objeto: unknown): ObjetoMapa | null {
  if (!objeto || typeof objeto !== 'object') return null;
  if ('origen' in objeto) return { tipo: 'route', data: objeto as FlightRoute };
  return { tipo: 'airport', data: objeto as Aeropuerto };
}

export type CambioSeleccion =
  | { accion: 'ruta'; origenId: string; destinoId: string }
  | { accion: 'origen'; id?: string }
  | { accion: 'destino'; id: string };

/**
 * Clic sobre el mapa: una ruta la elige completa; un aeropuerto se vuelve origen, destino o,
 * si ya era el origen, lo quita. Con origen y destino elegidos, un clic reinicia desde el origen.
 */
export function cambioPorClic(objeto: ObjetoMapa, origen?: string | null, destino?: string | null): CambioSeleccion | null {
  if (objeto.tipo === 'route') return { accion: 'ruta', origenId: objeto.data.origen.id, destinoId: objeto.data.destino.id };
  if (!('iata' in objeto.data)) return null;
  const id = objeto.data.id;
  if (!origen) return { accion: 'origen', id };
  if (origen === id) return { accion: 'origen' };
  if (!destino) return { accion: 'destino', id };
  return { accion: 'origen', id };
}
