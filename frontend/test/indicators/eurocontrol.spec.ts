import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi } from "vitest";
import EurocontrolPanel from "../../app/features/indicators/components/EurocontrolPanel.vue";
import { carga, estadoFuente, stubsPanel } from "../fixtures/fuente";
const fetcher = vi.hoisted(() => vi.fn());
vi.mock("../../app/shared/composables/useBackendRequest", () => ({
  useBackendRequest: () => fetcher,
}));
function mountPanel() {
  return mount(EurocontrolPanel, {
    global: {
      stubs: {
        ...stubsPanel,
        UFormField: { template: "<div><slot /></div>" },
        UButton: { template: "<button><slot /></button>" },
        UInput: true,
        UPagination: true,
        UCollapsible: { template: '<div><slot /><slot name="content" /></div>' },
        // UTable reducido a celdas: valor del accessor o slot de la columna.
        UTable: {
          props: ["data", "columns", "caption"],
          template: '<table><caption>{{ caption }}</caption><tr v-for="fila in data"><td v-for="columna in columns"><slot :name="`${columna.id}-cell`" :row="{ original: fila }">{{ columna.cell?.({ row: { original: fila } }) }}</slot></td></tr></table>',
        },
        USelect: {
          props: ["modelValue", "items"],
          emits: ["update:modelValue"],
          template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option v-for="item in items" :value="item.value">{{ item.label }}</option></select>',
        },
      },
    },
  });
}
describe("Indicadores EUROCONTROL en Admin", () => {
  it("conserva los indicadores y las instantáneas del producto seleccionado ante respuestas tardías", async () => {
    const fila = {
      nombre: "Aeropuerto seleccionado",
      desde: "2026-08-31",
      hasta: "2026-08-31",
      valores: {},
    };
    let devolverRed!: (result: { total: number; datos: (typeof fila)[] }) => void;
    let devolverInstantaneas!: (result: { total: number; datos: { id: string }[] }) => void;
    const red = new Promise((resolve) => { devolverRed = resolve; });
    const instantaneasRed = new Promise((resolve) => { devolverInstantaneas = resolve; });
    fetcher.mockImplementation((path: string, options: { query: { producto: string } }) => {
      if (path.endsWith("/fuentes") || path.endsWith("/sin-correspondencia") || path.endsWith("/ejecuciones")) return Promise.resolve([]);
      if (path.endsWith("/estado")) return Promise.resolve(estadoFuente());
      const esInstantanea = path.endsWith("/instantaneas");
      if (options.query.producto === "network") return esInstantanea ? instantaneasRed : red;
      return Promise.resolve({
        total: 1,
        datos: esInstantanea ? [{ id: "instantanea-aeropuerto", actualizadoEn: "2026-08-31" }] : [fila],
      });
    });
    const wrapper = mountPanel();
    try {
      await wrapper.get("form").trigger("submit");
      await wrapper.get('select[aria-label="Producto"]').setValue("stakeholder");
      await flushPromises();
      devolverRed({ total: 1, datos: [{ ...fila, nombre: "Red anterior" }] });
      devolverInstantaneas({ total: 1, datos: [{ id: "instantanea-red" }] });
      await flushPromises();
      expect(wrapper.text()).toContain("Aeropuerto seleccionado");
      expect(wrapper.text()).not.toContain("Red anterior");
      const selector = wrapper.get('select[aria-label="Instantánea"]');
      expect(selector.find('option[value="instantanea-aeropuerto"]').exists()).toBe(true);
      expect(selector.find('option[value="instantanea-red"]').exists()).toBe(false);
    } finally {
      wrapper.unmount();
    }
  });

  it("muestra cero, fuente y contadores sin confundir indicadores con OTP de rutas", async () => {
    fetcher.mockImplementation(async (path: string) =>
      /\/(fuentes|sin-correspondencia|ejecuciones|estado)$/.test(path)
        ? path.endsWith("/estado") ? estadoFuente() : []
        : path.endsWith("/instantaneas")
          ? { total: 0, datos: [] }
          : {
              total: 1,
              datos: [
                {
                  instantaneaId: "s1",
                  producto: "network",
                  atribucion: "EUROCONTROL",
                  aviso: "© EUROCONTROL. No warranties.",
                  metodologia: [
                    ["ARR_PUN_DY", "Puntualidad nativa hasta 15:59"],
                  ],
                  ambito: "NETWORK",
                  entidad: "NM Area",
                  nombre: "NM Area",
                  granularidad: "DY",
                  desde: "2026-08-31",
                  hasta: "2026-08-31",
                  valores: {
                    ARR_PUN: 0,
                    ARR_SCHED_FLIGHTS: 10,
                    ARR_PUNCTUAL_FLIGHTS: 0,
                    MISSING_SCHED_FLIGHTS: 1,
                  },
                },
              ],
            },
    );
    const wrapper = mountPanel();
    await flushPromises();
    expect(wrapper.text()).toContain("0,0 %");
    expect(wrapper.text()).toContain("EUROCONTROL");
    expect(wrapper.text()).toContain("15:59");
    expect(wrapper.text()).toContain("No son cancelaciones");
    await wrapper.get('select[aria-label="Granularidad"]').setValue("WK");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(fetcher).toHaveBeenLastCalledWith(
      "/administracion/indicadores/eurocontrol",
      expect.objectContaining({
        query: expect.objectContaining({ granularidad: "WK" }),
      }),
    );
  });
  it("restablece la granularidad de red y permite consultar revisiones anteriores a las primeras veinte", async () => {
    fetcher.mockImplementation(
      async (path: string, options?: { query?: { pagina?: number } }) => {
        if (path.endsWith("/estado")) return estadoFuente();
        if (/\/(fuentes|sin-correspondencia|ejecuciones)$/.test(path)) return [];
        if (path.endsWith("/instantaneas"))
          return {
            total: 21,
            datos:
              options?.query?.pagina === 2
                ? [{ id: "older", actualizadoEn: "2024-04-01" }]
                : [],
          };
        return { total: 0, datos: [] };
      },
    );
    const wrapper = mountPanel();
    await flushPromises();
    await wrapper.get('select[aria-label="Producto"]').setValue("stakeholder");
    await flushPromises();
    await wrapper.get('select[aria-label="Granularidad"]').setValue("Y2D");
    await wrapper.get('select[aria-label="Producto"]').setValue("network");
    await flushPromises();
    expect(fetcher).toHaveBeenLastCalledWith(
      "/administracion/indicadores/eurocontrol",
      expect.objectContaining({
        query: expect.objectContaining({ granularidad: "DY" }),
      }),
    );
    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Más antiguas")!
      .trigger("click");
    await flushPromises();
    await wrapper.get('select[aria-label="Instantánea"]').setValue("older");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(fetcher).toHaveBeenLastCalledWith(
      "/administracion/indicadores/eurocontrol",
      expect.objectContaining({
        query: expect.objectContaining({ instantaneaId: "older" }),
      }),
    );
  });

  it("configura una fuente: abre el asistente con sus valores y guarda nombre, cron, zona y pausa", async () => {
    const fuente = {
      producto: "stakeholder", nombre: "EUROCONTROL: aeropuertos", pausado: true,
      expresionCron: "0 4 1 * *", zonaHoraria: "UTC",
    };
    fetcher.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path.endsWith("/fuentes/stakeholder") && options?.method === "PATCH") return fuente;
      if (path.endsWith("/fuentes")) return [fuente];
      if (path.endsWith("/estado")) return estadoFuente();
      if (/\/(sin-correspondencia|ejecuciones)$/.test(path)) return [];
      return path.endsWith("/instantaneas") ? { total: 0, datos: [] } : { total: 0, datos: [] };
    });
    let guardar!: (valor: unknown) => Promise<void>;
    const wrapper = mount(EurocontrolPanel, {
      global: {
        stubs: {
          ...stubsPanel,
          UFormField: { template: "<div><slot /></div>" },
          UButton: { template: "<button><slot /></button>" },
          UInput: true, UPagination: true, USelect: true,
          UTable: {
            props: ["data", "columns"],
            template: '<table><tr v-for="fila in data"><td v-for="columna in columns"><slot :name="`${columna.id}-cell`" :row="{ original: fila }" /></td></tr></table>',
          },
          ConfiguracionServicioModal: {
            props: ["proveedores", "servicio", "guardar"],
            setup: (props: { guardar: typeof guardar }) => { guardar = props.guardar; },
            template: "<aside>{{ proveedores[0].id }}|{{ servicio.nombre }}|{{ servicio.expresionCron }}</aside>",
          },
        },
      },
    });
    await flushPromises();
    expect(wrapper.find("aside").exists()).toBe(false);
    await wrapper.findAll("button").find((b) => b.text() === "Puntualidad por país y aeropuerto")!.trigger("click");
    expect(wrapper.get("aside").text()).toBe("EUROCONTROL|EUROCONTROL: aeropuertos|0 4 1 * *");
    await guardar({
      proveedor: "EUROCONTROL", nombre: "Aeropuertos", parametros: {},
      expresionCron: "30 6 2 * *", zonaHoraria: "Europe/Brussels", pausado: false,
    });
    expect(fetcher).toHaveBeenCalledWith("/administracion/indicadores/eurocontrol/fuentes/stakeholder", {
      method: "PATCH",
      body: { nombre: "Aeropuertos", expresionCron: "30 6 2 * *", zonaHoraria: "Europe/Brussels", pausado: false },
    });
    wrapper.unmount();
  });
});

describe("Importación EUROCONTROL", () => {
  it("avisa con acceso a Monitoreo y se actualiza sola hasta que la carga termina", async () => {
    vi.useFakeTimers();
    const add = vi.fn();
    vi.stubGlobal("useToast", () => ({ add }));
    let estado: "running" | "completed" | null = null;
    fetcher.mockReset();
    fetcher.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (options?.method === "POST") {
        estado = "running";
        return { ejecucionId: "e1" };
      }
      if (path.endsWith("/estado")) return estadoFuente();
      if (path.endsWith("/ejecuciones")) return estado ? [carga({ estado })] : [];
      if (/\/(fuentes|sin-correspondencia)$/.test(path)) return [];
      return { total: 0, datos: [] };
    });
    const wrapper = mountPanel();
    try {
      await flushPromises();
      await wrapper.get('[data-menu="Ambos productos"]').trigger("click");
      await flushPromises();
      expect(add).toHaveBeenCalledWith(expect.objectContaining({
        actions: [expect.objectContaining({ to: "/admin#actividad-reciente" })],
      }));
      expect(fetcher.mock.calls.filter(([, opciones]) => opciones?.method === "POST")).toHaveLength(2);
      expect(wrapper.text()).toContain("En curso");
      estado = "completed";
      await vi.advanceTimersByTimeAsync(3000);
      expect(wrapper.text()).toContain("Publicada");
      const llamadas = fetcher.mock.calls.length;
      await vi.advanceTimersByTimeAsync(9000);
      expect(fetcher.mock.calls.length).toBe(llamadas);
    } finally {
      wrapper.unmount();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
