/** Reglas puras del destino: qué ciudad es, dónde está y cómo se ordenan sus llegadas. */
import type { NivelOtp } from '../../operaciones/otp/dominio/otp.js';

/** Ciudad del índice de destinos. */
export interface CiudadDestino {
  /** IATA del aeropuerto más conectado: es la URL de la ciudad. */
  iata: string;
  ciudad: string;
  pais: string;
  codigoIsoPais: string | null;
  aeropuertos: { iata: string; nombre: string }[];
  cantidadRutas: number;
}

/** Aeropuerto de la ciudad de un IATA, tal como lo lee el repositorio. */
export interface AeropuertoCiudad {
  /** Aeropuertos vigentes con el IATA pedido (más de uno: código ambiguo). */
  coincidencias: number;
  id: string;
  iata: string;
  nombre: string;
  ciudad: string;
  latitud: number;
  longitud: number;
  pais: string;
  codigoIsoPais: string | null;
  /** Es el aeropuerto del IATA pedido. */
  pedido: boolean;
}

export interface LlegadaDirecta {
  origenId: string;
  origenIata: string | null;
  origenNombre: string;
  origenCiudad: string | null;
  origenPais: string;
  destinoId: string;
  destinoIata: string;
  aerolineas: number;
}

export interface LlegadaConPuntualidad extends LlegadaDirecta {
  otp15: number | null;
  nivel: NivelOtp;
  /** Es el par buscado en el mapa (origen pedido → esta ciudad). */
  destacada: boolean;
}

export type CiudadResuelta =
  | { tipo: 'encontrada'; aeropuertos: AeropuertoCiudad[] }
  | { tipo: 'inexistente' }
  | { tipo: 'ambigua' };

export function resolverCiudad(filas: AeropuertoCiudad[]): CiudadResuelta {
  if (!filas.length) return { tipo: 'inexistente' };
  if (filas[0].coincidencias > 1) return { tipo: 'ambigua' };
  return { tipo: 'encontrada', aeropuertos: filas };
}

/**
 * Centro de la ciudad: el de Wikidata si lo hay; si no, el promedio de sus aeropuertos
 * (aproximación suficiente para elegir eventos en cientos de km y centrar el mapa).
 */
export function centroCiudad(
  aeropuertos: Pick<AeropuertoCiudad, 'latitud' | 'longitud'>[],
  deWikidata: { lat: number; lon: number } | null,
) {
  if (deWikidata) return deWikidata;
  const suma = aeropuertos.reduce(
    (total, a) => ({ lat: total.lat + a.latitud, lon: total.lon + a.longitud }),
    { lat: 0, lon: 0 },
  );
  return {
    lat: suma.lat / aeropuertos.length,
    lon: suma.lon / aeropuertos.length,
  };
}

const ORDEN_NIVEL: Record<NivelOtp, number> = {
  ALTA: 0,
  MEDIA: 1,
  BAJA: 2,
  SIN_OTP: 3,
  SIN_DATOS: 4,
};

/** Primero el par buscado; luego las medidas, de mayor a menor OTP-15; al final, por IATA. */
export function ordenarLlegadas(
  llegadas: LlegadaConPuntualidad[],
): LlegadaConPuntualidad[] {
  return [...llegadas].sort(
    (a, b) =>
      Number(b.destacada) - Number(a.destacada) ||
      Number(b.otp15 !== null) - Number(a.otp15 !== null) ||
      (b.otp15 ?? 0) - (a.otp15 ?? 0) ||
      ORDEN_NIVEL[a.nivel] - ORDEN_NIVEL[b.nivel] ||
      (a.origenIata ?? '~').localeCompare(b.origenIata ?? '~'),
  );
}
