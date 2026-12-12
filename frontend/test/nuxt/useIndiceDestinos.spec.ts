import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { defineComponent, h, ref } from "vue";
import { afterAll, describe, expect, it, vi } from "vitest";
import { getQuery } from "h3";
import { useIndiceDestinos } from "~/features/turismo/composables/useIndiceDestinos";
import { ciudadIndice } from "../turismo/fixtures";

const termino = ref("");
let api: ReturnType<typeof useIndiceDestinos>;
const pedidos: unknown[] = [];

const Prueba = defineComponent({
  setup() {
    api = useIndiceDestinos(termino);
    return () => h("div");
  },
});

const limpiezas = [
  registerEndpoint("/api/destinos/destacados", () => [ciudadIndice("EZE", "Buenos Aires")]),
  registerEndpoint("/api/destinos", (evento) => {
    const q = getQuery(evento as Parameters<typeof getQuery>[0]).q;
    pedidos.push(q);
    return q === "mad" ? [ciudadIndice("MAD", "Madrid")] : [];
  }),
];
afterAll(() => limpiezas.forEach((limpiar) => limpiar()));

describe("useIndiceDestinos con useAsyncData", () => {
  it("trae los destacados y busca con el término como clave", async () => {
    await mountSuspended(Prueba);
    await flushPromises();
    await vi.waitFor(() => expect(api.estadoDestacados.value).toBe("success"));
    expect(api.destacados.value.map((c) => c.iata)).toEqual(["EZE"]);
    expect(api.estadoBusqueda.value).toBe("idle");
    expect(pedidos).toEqual([]);

    termino.value = "mad";
    await vi.waitFor(() => expect(api.estadoBusqueda.value).toBe("success"));
    expect(api.resultados.value.map((c) => c.iata)).toEqual(["MAD"]);

    termino.value = "m";
    await flushPromises();
    expect(api.estadoBusqueda.value).toBe("idle");
    expect(api.resultados.value).toEqual([]);
    expect(pedidos).toEqual(["mad"]);
  });
});
