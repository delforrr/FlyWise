import type { Aeropuerto, AeropuertoApi } from '~/shared/types/airport';

/** Etiqueta visible de un aeropuerto: IATA, o ICAO, o su nombre cuando no tiene códigos. */
export const etiquetaAeropuerto = (a: Pick<AeropuertoApi, 'iata' | 'icao' | 'nombre'>) => a.iata ?? a.icao ?? a.nombre;

/** Adapta cualquier forma de aeropuerto de la API al modelo de vista. */
export function mapAeropuerto(a: AeropuertoApi): Aeropuerto {
  const base = {
    id: a.id,
    codigoIata: a.iata,
    iata: etiquetaAeropuerto(a),
    icao: a.icao ?? undefined,
    nombre: a.nombre,
    ciudad: a.ciudad ?? a.nombre,
    codigoIsoPais: a.codigoIsoPais ?? null,
  };
  if ('coordenadas' in a) return { ...base, pais: a.pais, coordenadas: a.coordenadas };
  return { ...base, pais: a.nombrePais, coordenadas: [a.longitud, a.latitud], cantidadConexiones: a.cantidadRutas };
}
