import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import SourceIdentities from "../../app/features/catalog/components/SourceIdentities.vue";

const request = vi.hoisted(() => vi.fn());
vi.mock("../../app/shared/composables/useBackendRequest", () => ({
  useBackendRequest: () => request,
}));

const pendiente = {
  proveedor: "OurAirports",
  identificador: "123",
  observacion: { nombre: "Aeropuerto de prueba", iata: "PRU" },
  rechazadoEn: null,
};

function mockBackend(pendientes: typeof pendiente[] = [pendiente], rechazadas: typeof pendiente[] = []) {
  request.mockImplementation((path: string, options?: { method?: string; body?: unknown; query?: Record<string, unknown> }) => {
    if (path.endsWith("/identidades"))
    {
      const datos = options?.query?.rechazadas ? rechazadas : pendientes;
      return Promise.resolve({ datos, total: datos.length, pagina: 1, limite: 20 });
    }
    if (path.endsWith("/rechazar-todo"))
      return Promise.resolve({ rechazadas: 4 });
    if (options?.method === "PATCH") return Promise.resolve({ resuelto: true });
    return Promise.resolve([]);
  });
}

async function render() {
  return mount(SourceIdentities, {
    global: {
      stubs: {
        UCard: { template: "<div><slot name='header'/><slot /></div>" },
        UButton: { props: ["disabled"], template: '<button :disabled="disabled"><slot /></button>' },
        UAlert: { props: ["description"], template: '<div role="alert">{{ description }}</div>' },
        UEmpty: { props: ["title"], template: "<p>{{ title }}</p>" },
        UFormField: { template: "<div><slot /></div>" },
        UPagination: true,
        UModal: {
          props: ["open", "title"],
          template: '<div v-if="open" role="dialog" :aria-label="title">{{ title }}<slot name="body" /><slot name="footer" /></div>',
        },
        SelectorAeropuerto: {
          props: ["modelValue"],
          emits: ["update:modelValue"],
          template: `<button type="button"  data-recurso="aeropuertos" @click="$emit('update:modelValue', 'aeropuerto-id')">Elegir</button>`,
        },
      },
    },
  });
}

type Wrapper = Awaited<ReturnType<typeof render>>;
function boton(wrapper: Wrapper, texto: string) {
  const encontrado = wrapper.findAll("button").find((b) => b.text() === texto);
  if (!encontrado) throw new Error(`No se encontró el botón «${texto}»`);
  return encontrado;
}

describe("Correspondencias pendientes", () => {
  it("no ofrece descartar todo si no hay nada pendiente", async () => {
    mockBackend([]);
    const wrapper = await render();
    await flushPromises();
    expect(wrapper.text()).not.toContain("Descartar todo");
    wrapper.unmount();
  });

  it("vincula una identidad con el aeropuerto elegido", async () => {
    mockBackend();
    const wrapper = await render();
    await flushPromises();
    expect(wrapper.text()).toContain("OurAirports · PRU");
    await boton(wrapper, "Vincular").trigger("click");
    const dialogo = wrapper.get('[role="dialog"]');
    expect(dialogo.get("[data-recurso]").attributes("data-recurso")).toBe("aeropuertos");
    await dialogo.get("[data-recurso]").trigger("click");
    await dialogo.get("form").trigger("submit");
    await flushPromises();
    expect(request).toHaveBeenCalledWith("/administracion/fuentes/identidades/OurAirports/123", {
      method: "PATCH",
      body: { aeropuertoId: "aeropuerto-id" },
    });
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(wrapper.text()).toContain("Vínculo guardado.");
    wrapper.unmount();
  });

  it("muestra el error de un rechazo sin perder la lista", async () => {
    mockBackend();
    const wrapper = await render();
    await flushPromises();
    const exito = request.getMockImplementation()!;
    request.mockImplementation((path: string, options?: { method?: string }) =>
      path.endsWith("/rechazo") ? Promise.reject(Object.assign(new Error("[PATCH] /api/…: 500"), { statusCode: 500 })) : exito(path, options));
    await boton(wrapper, "Descartar").trigger("click");
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe("No se pudo descartar.");
    expect(wrapper.text()).toContain("Aeropuerto de prueba");
    wrapper.unmount();
  });

  it("permite rechazar una correspondencia", async () => {
    mockBackend();
    const wrapper = await render();
    await flushPromises();
    await wrapper.findAll("button").find((button) => button.text() === "Descartar")!.trigger("click");
    await flushPromises();
    expect(request).toHaveBeenCalledWith(
      "/administracion/fuentes/identidades/OurAirports/123/rechazo",
      expect.objectContaining({ method: "PATCH", body: { rechazado: true } }),
    );
    expect(wrapper.text()).toContain("Aeropuerto descartado");
    wrapper.unmount();
  });

  it("permite consultar y restaurar las rechazadas", async () => {
    mockBackend([], [{ ...pendiente, rechazadoEn: "2026-11-20 12:00:00" }]);
    const wrapper = await render();
    await flushPromises();
    await wrapper.findAll("button").find((button) => button.text() === "Ver descartados")!.trigger("click");
    await flushPromises();
    expect(request).toHaveBeenCalledWith(
      "/administracion/fuentes/identidades",
      expect.objectContaining({ query: expect.objectContaining({ rechazadas: true }) }),
    );
    await wrapper.findAll("button").find((button) => button.text() === "Restaurar")!.trigger("click");
    await flushPromises();
    expect(request).toHaveBeenCalledWith(
      "/administracion/fuentes/identidades/OurAirports/123/rechazo",
      expect.objectContaining({ method: "PATCH", body: { rechazado: false } }),
    );
    wrapper.unmount();
  });

  it("pide confirmación antes de rechazar todo y permite cancelar", async () => {
    mockBackend();
    const wrapper = await render();
    await flushPromises();
    await boton(wrapper, "Descartar todo").trigger("click");
    expect(wrapper.text()).toContain("¿Descartar todos los aeropuertos sin vincular?");
    expect(wrapper.text()).toContain("no solo los de esta página");
    expect(request).not.toHaveBeenCalledWith(
      "/administracion/fuentes/identidades/rechazar-todo",
      expect.anything(),
    );
    await boton(wrapper, "Cancelar").trigger("click");
    expect(wrapper.text()).not.toContain("¿Descartar todos los aeropuertos sin vincular?");
    expect(request).not.toHaveBeenCalledWith(
      "/administracion/fuentes/identidades/rechazar-todo",
      expect.anything(),
    );
    wrapper.unmount();
  });

  it("rechaza todas las pendientes tras confirmar", async () => {
    mockBackend();
    const wrapper = await render();
    await flushPromises();
    await boton(wrapper, "Descartar todo").trigger("click");
    await wrapper.get('[role="dialog"]').findAll("button").find((b) => b.text() === "Descartar todo")!.trigger("click");
    await flushPromises();
    expect(request).toHaveBeenCalledWith("/administracion/fuentes/identidades/rechazar-todo", {
      method: "PATCH",
    });
    expect(wrapper.text()).toContain("Se descartaron 4");
    expect(wrapper.text()).not.toContain("¿Descartar todos los aeropuertos sin vincular?");
    wrapper.unmount();
  });
});
