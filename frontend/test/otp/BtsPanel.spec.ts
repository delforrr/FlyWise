import { flushPromises, mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import BtsPanel from "~/features/otp/components/BtsPanel.vue";
import { carga, estadoFuente, stubsPanel } from "../fixtures/fuente";

const request = vi.hoisted(() => vi.fn());
vi.mock("~/shared/composables/useBackendRequest", () => ({ useBackendRequest: () => request }));

it("muestra los meses publicados e importa el mes elegido", async () => {
  request.mockImplementation(async (path: string) => {
    if (path === "/administracion/bts/estado") return estadoFuente({ ultimoPeriodo: "2026-08" });
    if (path === "/administracion/bts/cargas") return [carga()];
    if (path === "/administracion/bts/cobertura")
      return [{ periodo: "2026-08", ejecucionId: "e1", filas: 12, descartadas: 0, publicadoEn: "2026-10-01T00:00:00Z" }];
    return { datos: [], total: 0 };
  });
  const wrapper = mount(BtsPanel, {
    global: {
      stubs: {
        ...stubsPanel,
        CorrespondenciasBts: true,
        CargaVuelosModal: {
          name: "CargaVuelosModal",
          emits: ["iniciar", "cerrar"],
          template: '<button data-test="confirmar" @click="$emit(\'iniciar\', { alcance: \'mensual\', periodo: \'2026-07\' })" />',
        },
      },
    },
  });
  await flushPromises();
  expect(wrapper.get('[aria-label="Meses publicados de BTS"]').text()).toContain("Agosto de 2026");
  await wrapper.get('[data-testid="importar-bts"]').trigger("click");
  await wrapper.get('[data-test="confirmar"]').trigger("click");
  await flushPromises();
  expect(request).toHaveBeenCalledWith("/administracion/cargas-vuelos", {
    method: "POST",
    body: { alcance: "mensual", periodo: "2026-07" },
  });
  wrapper.unmount();
});
