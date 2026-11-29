import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { ref } from "vue";
import OperacionesAdmin from "../../app/features/otp/components/OperacionesAdmin.vue";

const request = vi.hoisted(() => vi.fn());
vi.mock("~/shared/composables/useBackendRequest", () => ({
  useBackendRequest: () => request,
}));
const sesion = ref<{ id: string; correo: string; rol: "ADMIN" | "OPERATOR" } | null>(null);
vi.mock("~/features/auth/composables/useAuth", () => ({
  useAuth: () => ({ user: sesion }),
}));
const vuelo = {
  id: "v1",
  fuente: "BTS",
  idRegistroFuente: "r1",
  ejecucionEtlId: "e1",
  fechaVuelo: "2020-02-01",
  numeroVuelo: "BTS1",
  origenId: "o",
  destinoId: "d",
  aerolineaId: "a",
  estado: "CANCELLED",
  demoraLlegadaMinutos: null,
  horarios: {
    salidaProgramadaUtc: "2020-02-01T13:00:00.000Z",
    salidaRealUtc: null,
    llegadaProgramadaUtc: "2020-02-01T15:30:00.000Z",
    llegadaRealUtc: null,
  },
  origen: { id: "o", nombre: "Origen", iata: "AAA" },
  destino: { id: "d", nombre: "Destino", iata: "BBB" },
  aerolinea: { id: "a", nombre: "Operador" },
};
const metrica = {
  vuelosTotales: 8,
  vuelosCancelados: 1,
  vuelosDesviados: 1,
  vuelosPuntuales: 0,
  otp15: 0,
  pendiente: true,
  errorActualizacion: null,
  fuentes: ["BTS"],
  actualizadoEn: "2020-02-01",
};
function montar() {
  return mount(OperacionesAdmin, {
    global: {
      stubs: {
        UFormField: { template: "<div><slot /></div>" },
        UModal: { template: '<div role="dialog"><slot name="body" /></div>' },
        UAlert: { props: ["title", "description"], template: '<div>{{title}} {{description}}<slot name="actions" /></div>' },
        UBadge: { props: ["color"], template: '<span :data-color="color"><slot /></span>' },
        UCollapsible: { template: '<div><slot /><slot name="content" /></div>' },
        UButton: { template: "<button><slot /></button>" },
        UInput: {
          props: ["modelValue"],
          emits: ["update:modelValue"],
          template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
        USelect: {
          props: ["modelValue", "items"],
          emits: ["update:modelValue"],
          template:
            '<select :value="modelValue" @change="$emit(\'update:modelValue\',$event.target.value)"><option v-for="item in items" :value="item.value">{{item.label}}</option></select>',
        },
        SelectorCatalogo: { template: "<input />" },
        SelectorAeropuerto: { template: "<input />" },
        UPopover: { template: "<div><slot /><slot name=\"content\" /></div>" },
        UEmpty: { props: ["title", "description"], template: '<div data-test="vacio">{{ title }} {{ description }}</div>' },
        // UTable reducido a celdas por columna para ejercitar los slots de la página.
        UTable: {
          props: ["data", "columns"],
          template: '<table><tbody><tr v-for="fila in data"><td v-for="columna in columns"><slot :name="`${columna.id ?? columna.accessorKey}-cell`" :row="{ original: fila }">{{ fila[columna.accessorKey] }}</slot></td></tr></tbody></table>',
        },
        UPagination: true,
      },
    },
  });
}
beforeEach(() => {
  sesion.value = { id: "admin", correo: "admin@flywise.aero", rol: "ADMIN" };
  request.mockReset().mockImplementation(async (path: string) =>
    path === "/administracion/vuelos/v1" ? { ...vuelo, metrica } : { datos: [vuelo], total: 1 },
  );
});
describe("Consulta de operaciones", () => {
  it("consulta el mes en curso por defecto y marca la demora con el color OTP", async () => {
    request.mockImplementation(async () => ({
      datos: [
        { ...vuelo, id: "v1", estado: "ARRIVED", demoraLlegadaMinutos: 10 },
        { ...vuelo, id: "v2", estado: "ARRIVED", demoraLlegadaMinutos: 40 },
        { ...vuelo, id: "v3", demoraLlegadaMinutos: null },
      ],
      total: 3,
    }));
    const wrapper = montar();
    await flushPromises();
    expect(request).toHaveBeenCalledWith("/administracion/vuelos", expect.objectContaining({
      query: expect.objectContaining({ periodo: new Date().toISOString().slice(0, 7) }),
    }));
    const chips = wrapper.findAll("tbody span[data-color]");
    expect(chips.map((chip) => chip.attributes("data-color"))).toEqual(["success", "error"]);
  });

  it("elige el mes con el calendario del mapa y no ofrece meses futuros", async () => {
    const [anio, mes] = new Date().toISOString().slice(0, 7).split("-").map(Number) as [number, number];
    const wrapper = montar();
    await flushPromises();
    await wrapper.get(`button[aria-label="Enero de ${anio}"]`).trigger("click");
    await wrapper.get('form[aria-label="Filtrar operaciones"]').trigger("submit");
    await flushPromises();
    expect(request).toHaveBeenLastCalledWith("/administracion/vuelos", expect.objectContaining({
      query: expect.objectContaining({ periodo: `${anio}-01` }),
    }));
    if (mes < 12) {
      const siguiente = wrapper.findAll('[role="group"] button')[mes]!;
      expect(siguiente.attributes("disabled")).toBeDefined();
      expect(siguiente.attributes("aria-label")).toContain("todavía no comenzó");
    }
  });

  it("filtra por fuente con un select y no envía la opción Todas", async () => {
    const wrapper = montar();
    await flushPromises();
    expect(request).toHaveBeenLastCalledWith("/administracion/vuelos", expect.objectContaining({
      query: expect.objectContaining({ fuente: undefined }),
    }));
    const fuente = wrapper.findAll("select").find((s) => s.text().includes("Todas las fuentes"))!;
    expect(fuente.findAll("option").map((o) => o.text())).toEqual(["Todas las fuentes", "OAG", "BTS"]);
    await fuente.setValue("OAG");
    await wrapper.get('form[aria-label="Filtrar operaciones"]').trigger("submit");
    await flushPromises();
    expect(request).toHaveBeenLastCalledWith("/administracion/vuelos", expect.objectContaining({
      query: expect.objectContaining({ fuente: "OAG" }),
    }));
  });

  it("sin operaciones muestra un estado vacío en lugar de la tabla y sin paginación", async () => {
    request.mockResolvedValue({ datos: [], total: 0 });
    const wrapper = montar();
    await flushPromises();
    expect(wrapper.get('[data-test="vacio"]').text()).toContain("No hay operaciones para estos filtros.");
    expect(wrapper.find("table").exists()).toBe(false);
    expect(wrapper.find('nav[aria-label="Páginas de operaciones"]').exists()).toBe(false);
  });

  it.each([
    { estado: "failed", mensajeError: "OAG devolvió un cursor de paginación inválido", filasProcesadas: 0, mensaje: "OAG devolvió un cursor de paginación inválido" },
    { estado: "completed", mensajeError: null, filasProcesadas: 15, mensaje: "15 operaciones procesadas." },
  ])("un ADMIN carga vuelos y ve el resultado $estado en la página", async ({ mensaje, ...resultado }) => {
    vi.useFakeTimers();
    let consultas = 0;
    request.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === "/administracion/cargas-vuelos") return options?.method === "POST"
        ? { ejecucionId: "carga-1", periodo: "2026-10" }
        : { ultimoMesCerrado: "2026-10", coberturaMensual: "Cobertura de prueba" };
      if (path === "/etl/ejecuciones/carga-1") return consultas++ === 0
        ? { estado: "running", filasProcesadas: 0, mensajeError: null }
        : resultado;
      return { datos: [], total: 0 };
    });
    const wrapper = montar();
    try {
      await wrapper.get('button[icon="i-lucide-download"]').trigger("click");
      await flushPromises();
      const modal = wrapper.get('[role="dialog"]');
      await modal.get("select").setValue("mensual");
      await modal.get("form").trigger("submit");
      await flushPromises();
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
      expect(wrapper.get('[role="status"]').text()).toContain("Carga de vuelos en curso");
      await vi.advanceTimersByTimeAsync(2000);
      expect(wrapper.text()).toContain(mensaje);
      if (resultado.estado === "completed")
        expect(request).toHaveBeenLastCalledWith("/administracion/vuelos", expect.objectContaining({
          query: expect.objectContaining({ periodo: "2026-10" }),
        }));
    } finally {
      wrapper.unmount();
      vi.useRealTimers();
    }
  });

  it("un OPERATOR consulta sin acceso a la carga ETL", async () => {
    sesion.value = { id: "op", correo: "op@flywise.aero", rol: "OPERATOR" };
    const wrapper = montar();
    await flushPromises();
    expect(wrapper.find('button[icon="i-lucide-download"]').exists()).toBe(false);
    expect(request).not.toHaveBeenCalledWith("/administracion/cargas-vuelos", expect.anything());
    expect(wrapper.text()).toContain("BTS1");
    const { ejecucionEtlId: _e, ...visible } = vuelo;
    const { errorActualizacion: _m, ...metricaVisible } = metrica;
    request.mockResolvedValueOnce({ ...visible, metrica: { ...metricaVisible, conErrorActualizacion: true } });
    await wrapper.get('[aria-label="Ver operación BTS1"]').trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain("La última actualización falló");
    expect(wrapper.text()).not.toContain("ejecución");
    wrapper.unmount();
  });

  it("permite quitar el filtro de resultado y volver a consultar todas las operaciones", async () => {
    const wrapper = montar();
    await flushPromises();
    const selector = wrapper.get('select[aria-label="Filtrar resultado"]');
    const todos = selector.get("option").attributes("value");
    expect(todos).toBeTruthy();
    await selector.setValue("CANCELLED");
    await wrapper.get("form").trigger("submit");
    expect(request).toHaveBeenLastCalledWith(
      "/administracion/vuelos",
      expect.objectContaining({ query: expect.objectContaining({ resultado: "CANCELLED" }) }),
    );
    await selector.setValue(todos!);
    await wrapper.get("form").trigger("submit");
    expect(request).toHaveBeenLastCalledWith(
      "/administracion/vuelos",
      expect.objectContaining({ query: expect.objectContaining({ resultado: undefined }) }),
    );
    wrapper.unmount();
  });

  it("muestra el detalle con horarios y la métrica en una sola lectura, sin acciones de escritura", async () => {
    const wrapper = montar();
    await flushPromises();
    await wrapper.get('[aria-label="Ver operación BTS1"]').trigger("click");
    await flushPromises();
    expect(request).toHaveBeenCalledWith("/administracion/vuelos/v1", expect.anything());
    expect(request).not.toHaveBeenCalledWith("/administracion/metricas/rutas", expect.anything());
    const texto = wrapper.text();
    expect(texto).toContain("Cancelado");
    expect(texto).toContain("2020-02-01 13:00 UTC");
    expect(texto).toContain("Sin dato");
    expect(texto).toContain("0%");
    expect(texto).toContain("Actualización pendiente");
    expect(texto).toContain("8 operaciones");
    for (const accion of ["Crear operación", "Guardar operación", "Archivar", "Restaurar", "Historial"])
      expect(texto).not.toContain(accion);
    expect(request.mock.calls.every(([, opciones]) => !opciones?.method || opciones.method === "GET")).toBe(true);
    wrapper.unmount();
  });
});
