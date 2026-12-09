import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { geometriaSparkline } from "../../app/shared/utils/sparkline";
import SparklineOtp from "../../app/shared/components/data/SparklineOtp.vue";
import type { PuntoTendencia } from "../../app/features/map/types/map";

describe("geometriaSparkline", () => {
  it("escala 0–100 % al alto del lienzo y une meses consecutivos", () => {
    const g = geometriaSparkline([100, 50, 0], 100, 20);
    expect(g.trazos).toEqual(["M0 0 L50 10 L100 20"]);
    expect(g.ultimo).toEqual({ x: 100, y: 20, valor: 0 });
  });

  it("corta la línea en los meses sin dato y marca los aislados como punto", () => {
    const g = geometriaSparkline([80, 90, null, 70, null, 60], 50, 10);
    expect(g.trazos).toEqual(["M0 2 L10 1"]);
    expect(g.puntosSueltos).toEqual([{ x: 30, y: 3 }]);
    expect(g.ultimo?.valor).toBe(60);
  });

  it("no duplica el último mes cuando quedó aislado: lo dibuja solo el marcador final", () => {
    const g = geometriaSparkline([80, 90, null, 70], 30, 10);
    expect(g.puntosSueltos).toEqual([]);
    expect(g.ultimo).toEqual({ x: 30, y: 3, valor: 70 });
    const wrapper = mount(SparklineOtp, {
      props: { puntos: [punto("2026-01", 80), punto("2026-02", 90), punto("2026-03", null), punto("2026-04", 70)] },
    });
    expect(wrapper.findAll("circle")).toHaveLength(1);
  });

  it("ubica los umbrales de la leyenda en 85 % y 60 %", () => {
    expect(geometriaSparkline([50], 10, 100).umbrales).toEqual({ alto: 15, medio: 40 });
  });

  it("sin datos no dibuja nada", () => {
    const g = geometriaSparkline([null, null], 10, 10);
    expect(g).toMatchObject({ trazos: [], puntosSueltos: [], ultimo: null });
  });
});

const punto = (periodo: string, otp15: number | null): PuntoTendencia => ({
  periodo, otp15, vuelos: otp15 === null ? 0 : 100, tasaCancelacion: null, demoraPromedioMin: null,
});

describe("SparklineOtp", () => {
  it("resume la serie en texto accesible", () => {
    const wrapper = mount(SparklineOtp, {
      props: { puntos: [punto("2026-01", 70), punto("2026-02", null), punto("2026-03", 88.25)] },
    });
    const svg = wrapper.get("svg");
    expect(svg.attributes("role")).toBe("img");
    expect(svg.attributes("aria-label")).toBe("Puntualidad en 2 de 3 meses: 70,0\u00a0% en enero de 2026, 88,3\u00a0% en marzo de 2026");
  });

  it("avisa cuando no hay meses publicados", () => {
    const wrapper = mount(SparklineOtp, { props: { puntos: [punto("2026-01", null)] } });
    expect(wrapper.get("svg").attributes("aria-label")).toContain("Puntualidad: sin datos");
  });
});

describe("SparklineOtp con un solo dato", () => {
  it("no dibuja una tendencia", () => {
    const wrapper = mount(SparklineOtp, { props: { puntos: [{ periodo: "2026-11", otp15: 65 }] } });
    expect(wrapper.find("svg").exists()).toBe(false);
  });
});

describe("SparklineOtp con meses vacíos alrededor", () => {
  it("usa todo el ancho para lo publicado", () => {
    const puntos = [null, null, 70, 65].map((otp15, i) => ({ periodo: `2026-0${i + 1}`, otp15 }));
    const wrapper = mount(SparklineOtp, { props: { puntos, ancho: 100 } });
    expect(wrapper.get("path").attributes("d")).toMatch(/^M0 .* L100 /);
  });
});
