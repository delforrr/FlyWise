import { describe, it, expect } from "vitest";
import { getOtpColor } from "../../app/features/map/utils/mapUtils";
import { MAP_STYLES } from "../../app/shared/utils/estiloMapa";

describe("mapUtils — Utilidades de Mapa y Métrica OTP-15", () => {
  describe("getOtpColor() — color del nivel que clasificó el backend (RNF-02)", () => {
    it.each([
      ["ALTA", [16, 185, 129]],
      ["MEDIA", [245, 158, 11]],
      ["BAJA", [239, 68, 68]],
      ["SIN_OTP", [148, 163, 184]],
      ["SIN_DATOS", [148, 163, 184]],
    ] as const)("pinta %s con su color semántico", (nivel, rgb) => {
      expect(getOtpColor(nivel)).toEqual([...rgb, 210]);
    });

    it("respeta valores de opacidad alfa personalizados", () => {
      expect(getOtpColor("ALTA", 255)[3]).toBe(255);
      expect(getOtpColor("BAJA", 0)[3]).toBe(0);
    });
  });

  describe("MAP_STYLES — Fuentes y Capas Vectoriales de Mapa Base", () => {
    it("define estilos válidos para modo oscuro y claro", () => {
      expect(MAP_STYLES.dark).toContain("cartocdn.com");
      expect(MAP_STYLES.dark).toContain("dark-matter-gl-style");
      expect(MAP_STYLES.light).toBe("/map-styles/aero-daylight.json");
    });
  });
});
