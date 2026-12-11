import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, ref, type Component } from "vue";

const contenedores: unknown[] = [];
vi.mock("maplibre-gl", () => ({
  setWorkerUrl: vi.fn(),
  Marker: class {
    setLngLat() { return this; }
    addTo() { return this; }
  },
  Map: class {
    constructor(opciones: { container: unknown }) { contenedores.push(opciones.container); }
    once() {}
    remove() {}
  },
}));
vi.mock("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url", () => ({ default: "" }));

describe("MiniMapaUbicacion", () => {
  it("crea el mapa cuando aparece el contenedor, aunque sea después de montarse", async () => {
    const { default: MiniMapa } = await import("../../app/features/turismo/components/MiniMapaUbicacion.client.vue");
    // Como al hidratar un componente `.client`: primero un marcador, después la plantilla.
    const listo = ref(false);
    const original = MiniMapa as Component & { render: (...args: unknown[]) => unknown };
    const ComoCliente = defineComponent({
      ...original,
      render: (...args: unknown[]) => (listo.value ? original.render(...args) : h("div")),
    });
    mount(ComoCliente, { props: { centro: { lat: -31.4, lon: -64.2 } } });
    await nextTick();
    expect(contenedores).toHaveLength(0);
    listo.value = true;
    await nextTick();
    await nextTick();
    expect(contenedores).toHaveLength(1);
    expect(contenedores[0]).toBeInstanceOf(HTMLDivElement);
  });
});
