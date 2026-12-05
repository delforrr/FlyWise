import type { NivelOtp } from "~/shared/types/route";
import { PRESENTACION_NIVEL } from "~/shared/utils/nivelOtp";

export type RGBAColor = [number, number, number, number];

export const MAP_STYLES = {
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  light: "/map-styles/aero-daylight.json",
} as const;

export function getBaseMapStyle(colorMode: string): string {
  return colorMode === "light" ? MAP_STYLES.light : MAP_STYLES.dark;
}

export function getOtpColor(nivel: NivelOtp, alpha = 210): RGBAColor {
  return [...PRESENTACION_NIVEL[nivel].rgb, alpha];
}
