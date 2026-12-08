import type { Operacion } from '../../dominio/operacion.js';

const UMBRAL_OTP_MINUTOS = 15;
type EvidenciaOtp = Pick<Operacion, 'estado' | 'demoraLlegadaMinutos'>;

export function resumirPuntualidad(operaciones: Iterable<EvidenciaOtp>) {
  const resumen = {
    total: 0,
    elegibles: 0,
    puntuales: 0,
    cancelados: 0,
    desviados: 0,
    sinEvidencia: 0,
    sinEstado: 0,
    demoraTotal: 0n,
  };
  for (const operacion of operaciones) acumularPuntualidad(resumen, operacion);
  return resumen;
}

export function acumularPuntualidad(
  resumen: ReturnType<typeof resumirPuntualidad>,
  { estado, demoraLlegadaMinutos }: EvidenciaOtp,
) {
  resumen.total++;
  if (estado === 'CANCELLED') {
    resumen.cancelados++;
  } else if (estado === 'DIVERTED') {
    resumen.desviados++;
    resumen.elegibles++;
  } else if (estado === 'UNKNOWN') {
    resumen.sinEstado++;
    resumen.sinEvidencia++;
  } else if (demoraLlegadaMinutos === null) {
    resumen.sinEvidencia++;
  } else {
    resumen.elegibles++;
    // El contador de demora de la API conserva minutos enteros.
    resumen.demoraTotal += BigInt(Math.ceil(demoraLlegadaMinutos));
    if (demoraLlegadaMinutos <= UMBRAL_OTP_MINUTOS) resumen.puntuales++;
  }
}

export function porcentajeOtp(puntuales: number, elegibles: number) {
  return elegibles === 0 ? null : (100 * puntuales) / elegibles;
}

/** Con menos vuelos medibles, el porcentaje de una muestra engaña más de lo que informa. */
const MINIMO_MEDIBLES_MUESTRA = 5;

/**
 * OTP-15 que se publica de una aerolínea. Lo que solo aporta OAG es una muestra: con
 * muy pocos vuelos medibles se lista sin porcentaje.
 */
export function otpDeAerolinea(
  puntuales: number,
  elegibles: number,
  fuentes: unknown,
) {
  const soloMuestra =
    Array.isArray(fuentes) && fuentes.length === 1 && fuentes[0] === 'OAG';
  return soloMuestra && elegibles < MINIMO_MEDIBLES_MUESTRA
    ? null
    : porcentajeOtp(puntuales, elegibles);
}

/** Base del OTP-15: operaciones con evidencia de arribo. */
export function elegiblesOtp(
  vuelosTotales: number,
  vuelosCancelados: number,
  vuelosSinEvidencia: number,
) {
  return vuelosTotales - vuelosCancelados - vuelosSinEvidencia;
}

/**
 * Tasa de cancelación (%): cancelados sobre los vuelos con estado conocido
 * (operados + cancelados). Los vuelos sin estado no entran: no se sabe si
 * volaron, y contarlos como operados diluiría la tasa. Sin base, null.
 */
export function tasaCancelacion(
  vuelosTotales: number,
  vuelosCancelados: number,
  vuelosSinEstado: number,
) {
  const conEstado = vuelosTotales - vuelosSinEstado;
  return conEstado <= 0 ? null : (100 * vuelosCancelados) / conEstado;
}

/**
 * Demora promedio de llegada (minutos) sobre los vuelos que aportaron demora:
 * los elegibles de OTP-15 menos los desviados, que no registran demora de
 * llegada. Un valor negativo es adelanto. Sin base, null.
 */
export function demoraPromedioMin(
  demoraTotalMinutos: number,
  elegibles: number,
  vuelosDesviados: number,
) {
  const conDemora = elegibles - vuelosDesviados;
  return conDemora <= 0 ? null : demoraTotalMinutos / conDemora;
}

const UMBRAL_OTP_ALTO = 85;
const UMBRAL_OTP_MEDIO = 60;

/** Nivel publicado de una ruta; SIN_OTP tiene operaciones observadas pero ninguna elegible. */
export type NivelOtp = 'ALTA' | 'MEDIA' | 'BAJA' | 'SIN_OTP' | 'SIN_DATOS';

export function clasificarOtp(
  otp15: number | null,
  observados: number,
): NivelOtp {
  if (otp15 === null) return observados > 0 ? 'SIN_OTP' : 'SIN_DATOS';
  if (otp15 > UMBRAL_OTP_ALTO) return 'ALTA';
  if (otp15 >= UMBRAL_OTP_MEDIO) return 'MEDIA';
  return 'BAJA';
}
