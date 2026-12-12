import type { NivelOtp, ResultadoOtp } from '~/shared/types/route';
import { formatearPorcentaje } from './formato';

type ColorSemantico = 'success' | 'warning' | 'error' | 'neutral';

/** Cómo se ve cada nivel que clasifica el backend; el cliente no evalúa umbrales. */
export interface PresentacionNivel {
  etiqueta: string;
  /** Texto de la leyenda para los niveles con resultado. */
  rango: string | null;
  color: ColorSemantico;
  icono: string;
  punto: string;
  texto: string;
  borde: string;
  rgb: [number, number, number];
}

const SIN_RESULTADO: Omit<PresentacionNivel, 'etiqueta'> = {
  rango: null,
  color: 'neutral',
  icono: 'i-lucide-circle-help',
  punto: 'bg-neutral-400',
  texto: 'text-text-muted',
  borde: 'border-l-neutral-400',
  rgb: [148, 163, 184],
};

export const PRESENTACION_NIVEL: Record<NivelOtp, PresentacionNivel> = {
  ALTA: {
    etiqueta: 'Alta', rango: '> 85 %', color: 'success', icono: 'i-lucide-shield-check', punto: 'bg-success',
    texto: 'text-emerald-500 dark:text-emerald-400', borde: 'border-l-emerald-500', rgb: [16, 185, 129],
  },
  MEDIA: {
    etiqueta: 'Media', rango: '60 – 85 %', color: 'warning', icono: 'i-lucide-alert-triangle', punto: 'bg-warning',
    texto: 'text-amber-500 dark:text-amber-400', borde: 'border-l-amber-500', rgb: [245, 158, 11],
  },
  BAJA: {
    etiqueta: 'Baja', rango: '< 60 %', color: 'error', icono: 'i-lucide-clock-alert', punto: 'bg-error',
    texto: 'text-rose-500 dark:text-rose-400', borde: 'border-l-rose-500', rgb: [239, 68, 68],
  },
  SIN_OTP: { ...SIN_RESULTADO, etiqueta: 'Sin datos' },
  SIN_DATOS: { ...SIN_RESULTADO, etiqueta: 'Sin datos' },
};

/** Niveles con OTP-15 publicado; el resto es ausencia de métrica. */
export type NivelConResultado = Extract<NivelOtp, 'ALTA' | 'MEDIA' | 'BAJA'>;

export const tieneResultado = (nivel: NivelOtp): nivel is NivelConResultado =>
  nivel === 'ALTA' || nivel === 'MEDIA' || nivel === 'BAJA';

/** Texto accesible del resultado publicado, sin recalcularlo. */
export function textoOtp({ otp15, nivel }: ResultadoOtp) {
  return otp15 === null ? PRESENTACION_NIVEL[nivel].etiqueta.toLowerCase() : `puntualidad ${formatearPorcentaje(otp15)}`;
}

/** Grupos visibles: sin OTP y sin datos comparten el gris de ausencia. */
export type GrupoNivel = Exclude<NivelOtp, 'SIN_OTP'>;
export const GRUPOS_NIVEL: readonly GrupoNivel[] = ['ALTA', 'MEDIA', 'BAJA', 'SIN_DATOS'];

/** Cuenta los niveles que ya clasificó el backend; no evalúa umbrales. */
export function resumirNiveles(niveles: Iterable<NivelOtp>): Record<GrupoNivel, number> {
  const resumen: Record<GrupoNivel, number> = { ALTA: 0, MEDIA: 0, BAJA: 0, SIN_DATOS: 0 };
  for (const nivel of niveles) resumen[tieneResultado(nivel) ? nivel : 'SIN_DATOS']++;
  return resumen;
}
