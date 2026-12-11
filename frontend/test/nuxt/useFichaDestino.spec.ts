import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { defineComponent, h, type PropType } from "vue";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createError, getQuery } from "h3";
import { useFichaDestino } from "~/features/turismo/composables/useFichaDestino";
import { fichaFixture } from "../turismo/fixtures";

let api: ReturnType<typeof useFichaDestino>;
let origenPedido: unknown;
let falla = true;

const Prueba = defineComponent({
  props: {
    iata: { type: String, required: true },
    origen: { type: String as PropType<string | null>, default: null },
  },
  setup(props) {
    api = useFichaDestino(() => props.iata, () => props.origen);
    return () => h("div");
  },
});

const limpiezas = [
  registerEndpoint("/api/destinos/EZE", (evento) => {
    origenPedido = getQuery(evento as Parameters<typeof getQuery>[0]).origen;
    return fichaFixture();
  }),
  registerEndpoint("/api/destinos/MAD", () => fichaFixture({ ciudad: { ...fichaFixture().ciudad, nombre: "Madrid" } })),
  registerEndpoint("/api/destinos/QQQ", () => {
    throw createError({ statusCode: 404, message: "sin aeropuerto" });
  }),
  registerEndpoint("/api/destinos/EEE", () => {
    if (falla) throw createError({ statusCode: 502, message: "caído" });
    return fichaFixture();
  }),
];
afterAll(() => limpiezas.forEach((limpiar) => limpiar()));

describe("useFichaDestino con useAsyncData", () => {
  beforeEach(() => {
    origenPedido = undefined;
    falla = true;
  });

  it("carga la ficha y envía el origen de la URL", async () => {
    await mountSuspended(Prueba, { props: { iata: "EZE", origen: "MIA" } });
    await flushPromises();
    expect(api.estado.value).toBe("success");
    expect(api.ficha.value?.ciudad.nombre).toBe("Buenos Aires");
    expect(origenPedido).toBe("MIA");
  });

  it("cambiar la clave (otra ciudad) reemplaza la ficha anterior", async () => {
    const wrapper = await mountSuspended(Prueba, { props: { iata: "EZE", origen: null } });
    await flushPromises();
    expect(api.ficha.value?.ciudad.nombre).toBe("Buenos Aires");
    await wrapper.setProps({ iata: "MAD" });
    expect(api.ficha.value).toBeNull();
    await vi.waitFor(() => expect(api.ficha.value?.ciudad.nombre).toBe("Madrid"));
    expect(api.estado.value).toBe("success");
  });

  it("un 404 no se reintenta y una caída sí", async () => {
    await mountSuspended(Prueba, { props: { iata: "QQQ" } });
    await flushPromises();
    expect(api.estado.value).toBe("error");
    expect(api.mensajeError.value).toMatch(/No encontramos/);
    expect(api.puedeReintentar.value).toBe(false);

    await mountSuspended(Prueba, { props: { iata: "EEE" } });
    await vi.waitFor(() => expect(api.estado.value).toBe("error"));
    expect(api.puedeReintentar.value).toBe(true);
    falla = false;
    await api.cargar();
    await vi.waitFor(() => expect(api.estado.value).toBe("success"));
    expect(api.ficha.value?.ciudad.nombre).toBe("Buenos Aires");
  });
});
