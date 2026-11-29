import { beforeEach, describe, expect, it, vi } from "vitest";
import { shallowMount, flushPromises } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import AdministracionCatalogo from "../../app/features/catalog/components/AdministracionCatalogo.vue";
import EditorCatalogo from "../../app/features/catalog/components/EditorCatalogo.vue";
import type { RegistroCatalogo } from "../../app/features/catalog/types/catalogo";

const request = vi.hoisted(() => vi.fn());
vi.mock("~/shared/composables/useBackendRequest", () => ({
  useBackendRequest: () => request,
}));
const registros: RegistroCatalogo[] = [
  { id: "a", nombre: "A", archivadoEn: null, protegidoManualmente: false },
  { id: "b", nombre: "B", archivadoEn: null, protegidoManualmente: false },
];

function montar(recurso: "aeropuertos" | "rutas" = "aeropuertos") {
  return shallowMount(AdministracionCatalogo, {
    props: { recurso, titulo: "Catálogo" },
    global: {
      stubs: {
        // Las acciones de cada fila son parte del contrato que se prueba: se renderizan de verdad.
        CatalogoAcciones: false,
        TablaPaginada: false,
        UCard: { template: "<div><slot /></div>" },
        UButton: { props: ["disabled"], template: '<button :disabled="disabled"><slot /></button>' },
        UTooltip: { props: ["text"], template: '<span :data-tooltip="text"><slot /></span>' },
        UTable: defineComponent({
          setup(_, { slots }) {
            return () =>
              h(
                "div",
                registros.map((original) =>
                  slots["acciones-cell"]?.({ row: { original } }),
                ),
              );
          },
        }),
      },
    },
  });
}
function pendiente() {
  let resolver!: (r: RegistroCatalogo) => void;
  const promesa = new Promise<RegistroCatalogo>((resolve) => {
    resolver = resolve;
  });
  return { promesa, resolver };
}
beforeEach(() =>
  request.mockReset().mockResolvedValue({ datos: registros, total: 2 }),
);

describe("Selección del editor de catálogos", () => {
  it("conserva la última selección aunque la respuesta anterior llegue después", async () => {
    const wrapper = montar();
    await flushPromises();
    const a = pendiente();
    const b = pendiente();
    request.mockReturnValueOnce(a.promesa).mockReturnValueOnce(b.promesa);
    await wrapper.get('[aria-label="Editar A"]').trigger("click");
    const signal = request.mock.lastCall?.[1]?.signal as
      AbortSignal | undefined;
    await wrapper.get('[aria-label="Editar B"]').trigger("click");
    b.resolver(registros[1]!);
    await flushPromises();
    a.resolver(registros[0]!);
    await flushPromises();
    expect(signal?.aborted).toBe(true);
    expect(
      wrapper.getComponent(EditorCatalogo).props("registro"),
    ).toMatchObject({ id: "b" });
    wrapper
      .getComponent(EditorCatalogo)
      .vm.$emit("guardar", { nombre: "B editado" });
    await flushPromises();
    expect(request).toHaveBeenCalledWith(
      "/administracion/aeropuertos/b",
      expect.objectContaining({ method: "PATCH" }),
    );
    wrapper.unmount();
  });

  it("cancela una edición pendiente al crear y al desmontar", async () => {
    const wrapper = montar();
    await flushPromises();
    const a = pendiente();
    request.mockReturnValueOnce(a.promesa);
    await wrapper.get('[aria-label="Editar A"]').trigger("click");
    const signal = request.mock.lastCall?.[1]?.signal as
      AbortSignal | undefined;
    await wrapper
      .findAll("button")
      .find((b) => b.text() === "Crear registro")!
      .trigger("click");
    a.resolver(registros[0]!);
    await flushPromises();
    expect(signal?.aborted).toBe(true);
    expect(wrapper.getComponent(EditorCatalogo).props("registro")).toBeNull();
    expect(wrapper.getComponent(EditorCatalogo).props("open")).toBe(true);
    request.mockReturnValueOnce(pendiente().promesa);
    await wrapper.get('[aria-label="Editar B"]').trigger("click");
    const ultima = request.mock.lastCall?.[1]?.signal as
      AbortSignal | undefined;
    wrapper.unmount();
    expect(ultima?.aborted).toBe(true);
  });

  it("explica por qué no se edita una ruta con ofertas o un registro archivado", async () => {
    const extremo = (id: string) => ({ id, nombre: id, iata: id });
    const conOfertas = {
      id: "a", fuente: null, archivadoEn: null, protegidoManualmente: false,
      origenId: "EZE", destinoId: "COR", origen: extremo("EZE"), destino: extremo("COR"), ofertas: [{ id: "o" }],
    };
    const archivada = { id: "b", nombre: "B", archivadoEn: "2026-11-01", protegidoManualmente: false };
    registros.splice(0, 2, conOfertas as RegistroCatalogo, archivada as RegistroCatalogo);
    try {
      const wrapper = montar("rutas");
      await flushPromises();
      const botones = wrapper.findAll('button[aria-label^="Editar"]');
      expect(botones.map((b) => b.attributes("disabled"))).toEqual(["", ""]);
      expect(wrapper.findAll("[data-tooltip]").map((t) => t.attributes("data-tooltip"))).toEqual([
        "Tiene ofertas, así que sus aeropuertos no se pueden cambiar. Editá sus ofertas.",
        "Está archivado.",
      ]);
    } finally {
      registros.splice(0, 2,
        { id: "a", nombre: "A", archivadoEn: null, protegidoManualmente: false },
        { id: "b", nombre: "B", archivadoEn: null, protegidoManualmente: false });
    }
  });
});
