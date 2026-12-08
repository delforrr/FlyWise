import { clasificarOtp, type NivelOtp } from './otp.js';

interface AerolineaFiltrada {
  id: string;
  nombre: string;
}

/** Resultado de una ruta y mes: OTP-15 con su nivel, cancelación (%) y demora media (min). */
export interface ResultadoPuntualidad {
  otp15: number | null;
  nivel: NivelOtp;
  tasaCancelacion: number | null;
  demoraPromedioMin: number | null;
}

/** Puntualidad publicada de una ruta dirigida: período, aerolínea filtrada y resultado. */
export interface PuntualidadRuta {
  periodo: string | null;
  aerolinea: AerolineaFiltrada | null;
  resultado: ResultadoPuntualidad;
  /** Mes anterior del que salen los datos, si el pedido no tiene. */
  datosDe?: string;
}

/** Resultado de una aerolínea en una ruta y mes; sin métrica, nivel SIN_DATOS. */
export type PuntualidadAerolinea = ResultadoPuntualidad;

export const SIN_PUNTUALIDAD_AEROLINEA: PuntualidadAerolinea = {
  otp15: null,
  nivel: 'SIN_DATOS',
  tasaCancelacion: null,
  demoraPromedioMin: null,
};

export interface MetricaPublicada {
  vuelosTotales: number;
  otp15: number | null;
  tasaCancelacion: number | null;
  demoraPromedioMin: number | null;
}

export function puntualidadRuta(
  periodo: string | null,
  aerolinea: AerolineaFiltrada | null,
  metrica?: MetricaPublicada,
  datosDe?: string,
): PuntualidadRuta {
  const observados = metrica?.vuelosTotales ?? 0;
  const otp15 = metrica?.otp15 ?? null;
  return {
    periodo,
    aerolinea,
    ...(datosDe && { datosDe }),
    resultado: {
      otp15,
      nivel: clasificarOtp(otp15, observados),
      tasaCancelacion: metrica?.tasaCancelacion ?? null,
      demoraPromedioMin: metrica?.demoraPromedioMin ?? null,
    },
  };
}

export const clavePar = ({
  origenId,
  destinoId,
}: {
  origenId: string;
  destinoId: string;
}) => `${origenId}/${destinoId}`;
