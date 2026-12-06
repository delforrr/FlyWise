/** Estilos del mapa base, compartidos por el explorador y el mapa de atracciones. */
export const MAP_STYLES = {
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  light: "/map-styles/aero-daylight.json",
} as const;

export function getBaseMapStyle(colorMode: string): string {
  return colorMode === "light" ? MAP_STYLES.light : MAP_STYLES.dark;
}
