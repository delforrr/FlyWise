import { clasificarOtp, porcentajeOtp, type NivelOtp } from './otp.js';

/** Contadores OTP publicados de un tramo directo (todas sus aerolíneas). */
export interface TramoMedido {
  puntuales: number;
  elegibles: number;
  vuelos: number;
}

/** Candidata A→X→B tal como sale de la base. */
export interface CandidataEscala {
  escala: {
    id: string;
    iata: string | null;
    nombre: string;
    ciudad: string | null;
    pais: string;
  };
  distanciaPrimerTramoKm: number;
  distanciaSegundoTramoKm: number;
  primerTramo: TramoMedido | null;
  segundoTramo: TramoMedido | null;
}

export interface ResultadoTramo {
  otp15: number | null;
  nivel: NivelOtp;
}

export interface ConexionEscala {
  escala: CandidataEscala['escala'];
  distanciaKm: number;
  tramos: [ResultadoTramo, ResultadoTramo];
  /**
   * Aproximación: producto de los OTP-15 de cada tramo, como si fueran independientes.
   * No contempla la conexión (tiempo mínimo, misma reserva); null si falta algún tramo.
   */
  otp15Combinado: number | null;
}

function resultado(tramo: TramoMedido | null): ResultadoTramo {
  if (!tramo) return { otp15: null, nivel: 'SIN_DATOS' };
  const otp15 = porcentajeOtp(tramo.puntuales, tramo.elegibles);
  return { otp15, nivel: clasificarOtp(otp15, tramo.vuelos) };
}

/**
 * Ordena las conexiones: primero las que tienen OTP combinado (de mayor a menor), luego
 * las que no; a igualdad, la de menor distancia total.
 */
export function rankearEscalas(
  candidatas: CandidataEscala[],
  limite: number,
): ConexionEscala[] {
  return candidatas
    .map((c): ConexionEscala => {
      const tramos: [ResultadoTramo, ResultadoTramo] = [
        resultado(c.primerTramo),
        resultado(c.segundoTramo),
      ];
      const [a, b] = tramos;
      return {
        escala: c.escala,
        distanciaKm: c.distanciaPrimerTramoKm + c.distanciaSegundoTramoKm,
        tramos,
        otp15Combinado:
          a.otp15 === null || b.otp15 === null
            ? null
            : (a.otp15 * b.otp15) / 100,
      };
    })
    .sort(
      (x, y) =>
        (y.otp15Combinado ?? -1) - (x.otp15Combinado ?? -1) ||
        x.distanciaKm - y.distanciaKm,
    )
    .slice(0, limite);
}
