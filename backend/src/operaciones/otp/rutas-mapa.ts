import type {
  PuntualidadAerolinea,
  PuntualidadRuta,
} from './dominio/puntualidad-ruta.js';
import type { DeckGlArcRoute } from '../../catalogo/rutas/rutas.service.js';

/** Ruta dirigida del mapa: sus ofertas agrupadas y la puntualidad publicada. */
interface RutaMapa {
  id: string;
  origen: DeckGlArcRoute['origen'];
  destino: DeckGlArcRoute['destino'];
  distanciaKm: number | null;
  distanciaNm: number | null;
  escalas: number;
  aerolineas: AerolineaDeRuta[];
  puntualidad: PuntualidadRuta;
}

export interface LecturaMapa {
  periodo: string | null;
  aerolinea: PuntualidadRuta['aerolinea'];
  rutas: RutaMapa[];
}

/** Aerolínea que opera la ruta, con su OTP-15 individual cuando hay métrica publicada. */
export type AerolineaDeRuta = DeckGlArcRoute['aerolinea'] & {
  puntualidad: PuntualidadAerolinea;
};

export type RutaAgrupada = Omit<RutaMapa, 'puntualidad' | 'aerolineas'> & {
  aerolineas: DeckGlArcRoute['aerolinea'][];
};

/** Agrupa las ofertas por par dirigido y escalas, conservando el orden recibido. */
export function agruparOfertas(ofertas: DeckGlArcRoute[]): RutaAgrupada[] {
  const rutas = new Map<string, RutaAgrupada>();
  for (const oferta of ofertas) {
    const id = `${oferta.origen.id}/${oferta.destino.id}/${oferta.escalas}`;
    const ruta = rutas.get(id);
    if (!ruta) {
      rutas.set(id, {
        id,
        origen: oferta.origen,
        destino: oferta.destino,
        distanciaKm: oferta.distanciaKm,
        distanciaNm: oferta.distanciaNm,
        escalas: oferta.escalas,
        aerolineas: [oferta.aerolinea],
      });
    } else if (
      !ruta.aerolineas.some(
        (a) =>
          a.iata === oferta.aerolinea.iata &&
          a.nombre === oferta.aerolinea.nombre,
      )
    ) {
      ruta.aerolineas.push(oferta.aerolinea);
    }
  }
  return [...rutas.values()];
}
