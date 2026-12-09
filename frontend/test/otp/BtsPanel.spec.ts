import { flushPromises, mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import BtsPanel from "~/features/otp/components/BtsPanel.vue";
import { carga, estadoFuente, stubsPanel } from "../fixtures/fuente";

const request = vi.hoisted(() => vi.fn());
vi.mock("~/shared/composables/useBackendRequest", () => ({ useBackendRequest: () => request }));

it("muestra los meses publicados y la carga lleva al diálogo único", async () => {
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
      },
    },
  });
  await flushPromises();
  expect(wrapper.get('[aria-label="Meses publicados de BTS"]').text()).toContain("Agosto de 2026");
  expect(wrapper.get('[data-testid="importar-bts"]').attributes("to")).toBe("/admin?cargar=BTS");
  wrapper.unmount();
});
