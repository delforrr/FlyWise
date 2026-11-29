import { flushPromises, mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import CargaVuelosModal from "~/features/vuelos/components/CargaVuelosModal.vue";

const request = vi.hoisted(() => vi.fn());
vi.mock("~/shared/composables/useBackendRequest", () => ({
  useBackendRequest: () => request,
}));

function montarModal() {
  return mount(CargaVuelosModal, {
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
