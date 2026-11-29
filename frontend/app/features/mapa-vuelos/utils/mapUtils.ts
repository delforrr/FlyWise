import type { NivelOtp } from "~/types/route";
import type { Coordenadas } from "~/types/geo";
import { PRESENTACION_NIVEL } from "~/shared/utils/nivelOtp";

export type RGBAColor = [number, number, number, number];

export const MAP_STYLES = {
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  light: "/map-styles/aero-daylight.json",
} as const;

export const DEFAULT_MAP_CAMERA = {
  center: [-30, 20] as Coordenadas,
  zoom: 2.5,
  minZoom: 1.5,
  maxZoom: 7.5,
  pitch: 30,
  bearing: 0,
} as const;

export function getOtpColor(nivel: NivelOtp, alpha = 210): RGBAColor {
  return [...PRESENTACION_NIVEL[nivel].rgb, alpha];
}
