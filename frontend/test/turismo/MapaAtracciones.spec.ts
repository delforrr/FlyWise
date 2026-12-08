import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";

const fuentes = new Set<string>();
const manejadores = new Map<string, () => void>();
const addSource = vi.fn((id: string) => {
  if (fuentes.has(id)) throw new Error(`Source "${id}" already exists.`);
  fuentes.add(id);
});
vi.mock("maplibre-gl", () => ({
  setWorkerUrl: vi.fn(),
  Popup: vi.fn(),
  LngLatBounds: class { extend() {} },
  Map: class {
    on(evento: string, capaOManejador: unknown, manejador?: () => void) {
      if (typeof capaOManejador === "function") manejadores.set(evento, capaOManejador as () => void);
      else if (manejador) manejadores.set(`${evento}:${String(capaOManejador)}`, manejador);
    }
    addSource = addSource;
    addLayer = vi.fn();
    getSource = (id: string) => (fuentes.has(id) ? { setData: vi.fn() } : undefined);
    fitBounds = vi.fn();
    remove = vi.fn();
    getCanvas = () => ({ style: {} });
  },
}));
vi.mock("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url", () => ({ default: "" }));

describe("MapaAtracciones", () => {
  it("agrega la capa una sola vez aunque «style.load» llegue antes que «load»", async () => {
    const { default: MapaAtracciones } = await import("../../app/features/turismo/components/MapaAtracciones.client.vue");
    mount(MapaAtracciones, { props: { puntos: [{ nombre: "Prado", seccion: "Ver", lat: 40.41, lon: -3.69 }], centro: { lat: 40.4, lon: -3.7 }, aeropuertos: [] } });
    manejadores.get("style.load")?.();
    expect(() => manejadores.get("load")?.()).not.toThrow();
    expect(addSource).toHaveBeenCalledTimes(1);
  });
});
