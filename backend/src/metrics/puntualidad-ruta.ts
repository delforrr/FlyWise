import { clasificarOtp, type NivelOtp } from './domain/otp.js';

export interface AerolineaFiltrada {
  id: string;
  nombre: string;
}

/** Puntualidad publicada de una ruta dirigida: período, aerolínea filtrada y resultado. */
export interface PuntualidadRuta {
  periodo: string | null;
  aerolinea: AerolineaFiltrada | null;
  resultado: { otp15: number | null; nivel: NivelOtp };
}

/** Resultado OTP-15 de una aerolínea en una ruta y mes; sin métrica, nivel SIN_DATOS. */
export interface PuntualidadAerolinea {
  otp15: number | null;
  nivel: NivelOtp;
}

export const SIN_PUNTUALIDAD_AEROLINEA: PuntualidadAerolinea = {
  otp15: null,
  nivel: 'SIN_DATOS',
};

export interface MetricaPublicada {
  vuelosTotales: number;
  otp15: number | null;
}

export function puntualidadRuta(
  periodo: string | null,
  aerolinea: AerolineaFiltrada | null,
  metrica?: MetricaPublicada,
): PuntualidadRuta {
  const observados = metrica?.vuelosTotales ?? 0;
  const otp15 = metrica?.otp15 ?? null;
  return {
    periodo,
    aerolinea,
    resultado: { otp15, nivel: clasificarOtp(otp15, observados) },
  };
}

export const clavePar = ({
  origenId,
  destinoId,
}: {
  origenId: string;
  destinoId: string;
}) => `${origenId}/${destinoId}`;
