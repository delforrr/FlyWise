import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, ref, type Component } from "vue";

const fuentes = new Set<string>();
const manejadores = new Map<string, () => void>();
const opcionesMapa: Record<string, unknown>[] = [];
const flyTo = vi.fn();
const marcadoresAbiertos: boolean[] = [];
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
  Marker: class {
    abierto = false;
    setLngLat() { return this; }
    setPopup() { return this; }
    addTo() { return this; }
    remove() {}
    getPopup() { return { isOpen: () => this.abierto }; }
    togglePopup() { this.abierto = !this.abierto; marcadoresAbiertos.push(this.abierto); return this; }
  },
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
    flyTo = flyTo;
    once(evento: string, manejador: () => void) { manejadores.set(evento, manejador); }
    getZoom = () => 10;
    remove = vi.fn();
    getCanvas = () => ({ style: {} });
  },
}));
vi.mock("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url", () => ({ default: "" }));

describe("MapaAtracciones", () => {
  it("agrega la capa una sola vez aunque «style.load» llegue antes que «load»", async () => {
    const { default: MapaAtracciones } = await import("../../app/features/turismo/components/MapaAtracciones.client.vue");
    mount(MapaAtracciones, { props: { puntos: [{ nombre: "Prado", seccion: "Ver", lat: 40.41, lon: -3.69 }], centro: { lat: 40.4, lon: -3.7 }, aeropuertos: [] } });
    await nextTick();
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
    await nextTick();
    const opciones = opcionesMapa.at(-1)!;
    expect(opciones).toMatchObject({ minZoom: 9, maxZoom: 16 });
    const [[oeste, sur], [este, norte]] = opciones.maxBounds as [[number, number], [number, number]];
    // El aeropuerto queda dentro de lo recorrible.
    expect(oeste < -3.56 && este > -3.56 && sur < 40.47 && norte > 40.47).toBe(true);
  });

  it("el popup de un punto muestra sección, nombre y descripción como texto", async () => {
    const { default: MapaAtracciones } = await import("../../app/features/turismo/components/MapaAtracciones.client.vue");
    mount(MapaAtracciones, { props: { puntos: [], centro: { lat: 40.4, lon: -3.7 }, aeropuertos: [] } });
    await nextTick();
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

  it("crea el mapa cuando aparece el contenedor, aunque sea después de montarse", async () => {
    const { default: MapaAtracciones } = await import("../../app/features/turismo/components/MapaAtracciones.client.vue");
    // Como al hidratar un componente `.client`: Nuxt lo monta con un marcador y pinta su
    // plantilla en un render posterior.
    const listo = ref(false);
    const original = MapaAtracciones as Component & { render: (...args: unknown[]) => unknown };
    const ComoCliente = defineComponent({
      ...original,
      render: (...args: unknown[]) => (listo.value ? original.render(...args) : h("div")),
    });
    const antes = opcionesMapa.length;
    mount(ComoCliente, { props: { puntos: [], centro: { lat: 40.4, lon: -3.7 }, aeropuertos: [] } });
    await nextTick();
    expect(opcionesMapa.length).toBe(antes);
    listo.value = true;
    await nextTick();
    await nextTick();
    expect(opcionesMapa.length).toBe(antes + 1);
    expect(opcionesMapa.at(-1)!.container).toBeInstanceOf(HTMLDivElement);
  });

  it("un aeropuerto de la leyenda lleva el mapa hasta él y abre su ficha", async () => {
    const { default: MapaAtracciones } = await import("../../app/features/turismo/components/MapaAtracciones.client.vue");
    const wrapper = mount(MapaAtracciones, {
      props: {
        puntos: [{ nombre: "Prado", seccion: "Ver", lat: 40.41, lon: -3.69 }],
        centro: { lat: 40.4, lon: -3.7 },
        aeropuertos: [{ id: "1", iata: "MAD", nombre: "Barajas", latitud: 40.47, longitud: -3.56 }],
      },
    });
    await nextTick();
    manejadores.get("load")?.();
    wrapper.findComponent({ name: "LeyendaMapa" }).vm.$emit("verAeropuerto", "MAD");
    expect(flyTo).toHaveBeenLastCalledWith(expect.objectContaining({ center: [-3.56, 40.47], zoom: 12 }));
    // La ficha se abre cuando el mapa termina de moverse.
    expect(marcadoresAbiertos).toEqual([]);
    manejadores.get("moveend")?.();
    expect(marcadoresAbiertos).toEqual([true]);
  });
});
