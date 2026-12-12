import { flushPromises, mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import AnacBrasilPanel from "~/features/otp/components/AnacBrasilPanel.vue";
import { carga, estadoFuente, stubsPanel } from "../fixtures/fuente";

const request = vi.hoisted(() => vi.fn());
vi.mock("~/shared/composables/useBackendRequest", () => ({ useBackendRequest: () => request }));

it("abre los datos en el último mes publicado y carga el mes elegido del VRA", async () => {
  request.mockImplementation(async (path: string) => {
    if (path === "/administracion/anac-brasil/estado") return estadoFuente({ ultimoPeriodo: "2026-10" });
    if (path === "/administracion/anac-brasil/cargas") return [carga()];
    if (path === "/administracion/anac-brasil/ejecutar") return { ejecucionId: "e2" };
    return { datos: [], total: 0 };
  });
  const wrapper = mount(AnacBrasilPanel, { global: { stubs: stubsPanel } });
  await flushPromises();
  expect(request).toHaveBeenCalledWith("/administracion/anac-brasil/puntualidad", expect.objectContaining({
    query: expect.objectContaining({ periodo: "2026-10" }),
  }));
  expect(wrapper.text()).toContain("no hay códigos para vincular");

  await wrapper.get('[data-testid="importar-anac-brasil"]').trigger("click");
  await flushPromises();
  expect(request).toHaveBeenCalledWith("/administracion/anac-brasil/ejecutar", {
    method: "POST",
    body: { periodo: expect.stringMatching(/^\d{4}-\d{2}$/) },
  });
  wrapper.unmount();
});
