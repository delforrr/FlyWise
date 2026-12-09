import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";

const fuentes = new Set<string>();
const manejadores = new Map<string, () => void>();
const opcionesMapa: Record<string, unknown>[] = [];
const popups: { opciones: Record<string, unknown>; contenido: HTMLElement | null }[] = [];
const addSource = vi.fn((id: string) => {
  if (fuentes.has(id)) throw new Error(`Source "${id}" already exists.`);
  fuentes.add(id);
});
vi.mock("maplibre-gl", () => ({
  setWorkerUrl: vi.fn(),
  Popup: class {
    registro: { opciones: Record<string, unknown>; contenido: HTMLElement | null };
    constructor(opciones: Record<string, unknown>) {
      this.registro = { opciones, contenido: null };
      popups.push(this.registro);
    }
    setLngLat() { return this; }
    setDOMContent(contenido: HTMLElement) { this.registro.contenido = contenido; return this; }
    addTo() { return this; }
  },
  LngLatBounds: class { extend() {} },
  Map: class {
    constructor(opciones: Record<string, unknown>) { opcionesMapa.push(opciones); }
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

  it("limita el zoom y el recorrido para no perder de vista la ciudad", async () => {
    const { default: MapaAtracciones } = await import("../../app/features/turismo/components/MapaAtracciones.client.vue");
    mount(MapaAtracciones, {
      props: {
        puntos: [{ nombre: "Prado", descripcion: null, seccion: "Ver", lat: 40.41, lon: -3.69 }],
        centro: { lat: 40.4, lon: -3.7 },
        aeropuertos: [{ id: "1", iata: "MAD", nombre: "Barajas", latitud: 40.47, longitud: -3.56 }],
      },
    });
    const opciones = opcionesMapa.at(-1)!;
    expect(opciones).toMatchObject({ minZoom: 9, maxZoom: 16 });
    const [[oeste, sur], [este, norte]] = opciones.maxBounds as [[number, number], [number, number]];
    // El aeropuerto queda dentro de lo recorrible.
    expect(oeste < -3.56 && este > -3.56 && sur < 40.47 && norte > 40.47).toBe(true);
  });

  it("el popup de un punto muestra sección, nombre y descripción como texto", async () => {
    const { default: MapaAtracciones } = await import("../../app/features/turismo/components/MapaAtracciones.client.vue");
    mount(MapaAtracciones, { props: { puntos: [], centro: { lat: 40.4, lon: -3.7 }, aeropuertos: [] } });
    const alTocar = manejadores.get("click:atracciones") as unknown as (evento: unknown) => void;
    alTocar({
      features: [{
        geometry: { type: "Point", coordinates: [-3.69, 40.41] },
        properties: { nombre: "Museo <b>del Prado</b>", seccion: "Ver", descripcion: "Pintura europea" },
      }],
    });
    const popup = popups.at(-1)!;
    expect(popup.opciones.className).toBe("popup-atraccion");
    expect(popup.contenido?.textContent).toBe("VerMuseo <b>del Prado</b>Pintura europea");
    expect(popup.contenido?.querySelector("b")).toBeNull();
  });
});
