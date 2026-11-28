import { flushPromises, mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import type { ProcesoEtl } from "~/features/etl-monitoring/types/etl";
import EtlCambiosFuente from "~/features/etl-monitoring/components/EtlCambiosFuente.vue";
import CargaVuelosModal from "~/features/vuelos/components/CargaVuelosModal.vue";

const request = vi.hoisted(() => vi.fn());
vi.mock("~/shared/composables/useBackendRequest", () => ({
  useBackendRequest: () => request,
}));

function montarModal(servicio?: ProcesoEtl) {
  return mount(CargaVuelosModal, {
    props: { servicio },
    global: {
      stubs: {
        UModal: { template: '<div><slot name="body" /></div>' },
        UFormField: { template: "<div><slot /></div>" },
        USelect: {
          props: ["modelValue", "items"],
          emits: ["update:modelValue"],
          template: '<select :value="modelValue" @change="$emit(\'update:modelValue\',$event.target.value)"><option v-for="item in items" :value="item.value">{{item.label}}</option></select>',
        },
        UInput: {
          props: ["modelValue"],
          emits: ["update:modelValue"],
          template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
        UButton: { template: "<button><slot /></button>" },
        UCheckbox: {
          props: ["modelValue"],
          emits: ["update:modelValue"],
          template: '<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />',
        },
        UInputMenu: {
          props: ["modelValue", "items", "searchTerm"],
          emits: ["update:modelValue", "update:searchTerm"],
          template: '<div><input @input="$emit(\'update:searchTerm\', $event.target.value)" /><button type="button" v-for="item in items" @click="$emit(\'update:modelValue\', item)">{{item.label}}</button><output>{{modelValue?.label ?? modelValue}}</output></div>',
        },
      },
    },
  });
}

it("usa el formulario de carga para OAG y conserva las autorizaciones de la fuente", async () => {
  const tramo = { origenId: "origen", destinoId: "destino" };
  const poblacion = { ...tramo, aerolineaId: "operadora" };
  request.mockResolvedValue([{
    ...poblacion,
    origen: { nombre: "Origen" },
    destino: { nombre: "Destino" },
    aerolinea: { nombre: "Operadora" },
    fuentes: ["BTS"],
  }]);
  const wrapper = montarModal({
    id: "oag",
    nombre: "OAG",
    nombreConjunto: "Vuelos",
    descripcion: "",
    icon: "i-lucide-database",
    estado: "idle",
    operacion: { proveedor: "OAG", periodo: "2026-10", tramos: [tramo] },
    progressPercent: 0,
    filasProcesadas: 0,
    filasDescartadas: 0,
    totalEstimatedRows: 0,
    lastSyncAt: null,
    nextScheduledSync: "Manual",
    scheduleDescription: "Manual",
    averageSpeedRowsPerSec: 0,
    muestrasDescartadas: [],
  });
  try {
    expect(wrapper.text()).toContain("2026-10");
    expect(wrapper.get('button[type="submit"]').text()).toBe("Iniciar carga");
    await wrapper.getComponent(EtlCambiosFuente).get("button").trigger("click");
    await flushPromises();
    await wrapper.get('input[type="checkbox"]').setValue(true);
    await wrapper.get("form").trigger("submit");
    expect(wrapper.emitted("sincronizar")).toEqual([[{ procesoId: "oag", autorizarCambioFuente: [poblacion] }]]);
    expect(request).toHaveBeenCalledExactlyOnceWith("/etl/procesos/oag/cambios-de-fuente", {
      query: { pagina: 1, limite: 10 },
      signal: expect.any(AbortSignal),
    });
  } finally {
    wrapper.unmount();
    request.mockReset();
  }
});

it("solicita la cobertura mensual sin elegir fuente ni período", async () => {
  request.mockImplementation(async (path: string) => {
    if (path === "/administracion/aeropuertos") return { datos: [] };
    return { ultimoMesCerrado: "2026-10", coberturaMensual: "Cobertura de prueba" };
  });
  const wrapper = montarModal();
  try {
    await flushPromises();
    expect(wrapper.text()).toContain("Cobertura de prueba");
    await wrapper.get("select").setValue("mensual");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(wrapper.emitted("iniciar")).toEqual([[{ alcance: "mensual" }]]);
  } finally {
    wrapper.unmount();
    request.mockReset();
  }
});

it("aplica debounce, conserva el nombre elegido y emite el mes de la fecha", async () => {
  vi.useFakeTimers();
  const origenId = "7d60a727-012d-4790-8921-1f87a73ba325";
  const destinoId = "f38b8d20-c2d7-4b69-a2b6-534eee5463d3";
  request.mockImplementation(async (path: string, opciones?: { method?: string; query?: { busqueda: string } }) => {
    if (path === "/administracion/aeropuertos")
      return { datos: opciones?.query?.busqueda ? [] : [
        { id: origenId, iata: "EZE", nombre: "Ezeiza" },
        { id: destinoId, iata: "COR", nombre: "Córdoba" },
      ] };
    return { ultimoMesCerrado: "2024-02", coberturaMensual: "Cobertura de prueba" };
  });
  const wrapper = montarModal();
  try {
    await flushPromises();
    const origen = wrapper.get('[aria-label="Origen de la carga"]');
    const destino = wrapper.get('[aria-label="Destino de la carga"]');
    await origen.get("button").trigger("click");
    await destino.findAll("button")[1]!.trigger("click");
    request.mockClear();
    await origen.get("input").setValue("otro");
    await vi.advanceTimersByTimeAsync(100);
    await origen.get("input").setValue("otro aeropuerto");
    await vi.advanceTimersByTimeAsync(249);
    expect(request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledExactlyOnceWith("/administracion/aeropuertos", {
      query: { busqueda: "otro aeropuerto", limite: 20, estado: "vigentes" },
      signal: expect.any(AbortSignal),
    });
    expect(origen.find("button").exists()).toBe(false);
    expect(origen.get("output").text()).toBe("EZE · Ezeiza");
    expect(destino.get("output").text()).toBe("COR · Córdoba");

    const fecha = wrapper.get('input[type="date"]');
    expect(fecha.attributes("max")).toBe("2024-02-29");
    await fecha.setValue("2024-02-29");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(wrapper.emitted("iniciar")).toEqual([[{ alcance: "tramo", periodo: "2024-02", origenId, destinoId }]]);
  } finally {
    wrapper.unmount();
    request.mockReset();
    vi.useRealTimers();
  }
});
