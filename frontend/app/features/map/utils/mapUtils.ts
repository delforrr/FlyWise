import type { NivelOtp } from "~/shared/types/route";
import { PRESENTACION_NIVEL } from "~/shared/utils/nivelOtp";

export type RGBAColor = [number, number, number, number];

export function getOtpColor(nivel: NivelOtp, alpha = 210): RGBAColor {
  return [...PRESENTACION_NIVEL[nivel].rgb, alpha];
}
