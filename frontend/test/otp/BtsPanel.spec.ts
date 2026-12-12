import { flushPromises, mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import BtsPanel from "~/features/otp/components/BtsPanel.vue";
import { carga, estadoFuente, stubsPanel } from "../fixtures/fuente";

const request = vi.hoisted(() => vi.fn());
vi.mock("~/shared/composables/useBackendRequest", () => ({ useBackendRequest: () => request }));

it("no repite los meses publicados del historial y la carga lleva al diálogo único", async () => {
  request.mockImplementation(async (path: string) => {
    if (path === "/administracion/bts/estado") return estadoFuente({ ultimoPeriodo: "2026-08" });
    if (path === "/administracion/bts/cargas") return [carga()];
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
  expect(wrapper.text()).not.toContain("Meses publicados");
  expect(request).not.toHaveBeenCalledWith("/administracion/bts/cobertura");
  expect(wrapper.get('[data-testid="importar-bts"]').attributes("to")).toBe("/admin?cargar=BTS");
  wrapper.unmount();
});
