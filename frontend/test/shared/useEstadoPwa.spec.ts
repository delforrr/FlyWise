import { describe, it, expect, vi } from "vitest";
import { reactive } from "vue";
import { useEstadoPwa } from "../../app/shared/composables/useEstadoPwa";

function conPwa(pwa: Record<string, unknown> | undefined) {
  vi.stubGlobal("useNuxtApp", () => ({ $pwa: pwa }));
}

describe("useEstadoPwa", () => {
  it("sin el módulo PWA no ofrece actualización ni falla al actuar", async () => {
    conPwa(undefined);
    const estado = useEstadoPwa();
    expect(estado.hayActualizacion.value).toBe(false);
    await expect(estado.actualizar()).resolves.toBeUndefined();
    expect(() => estado.descartarActualizacion()).not.toThrow();
  });

  it("refleja la versión nueva en espera y la activa recargando", async () => {
    const pwa = reactive({
      needRefresh: false,
      updateServiceWorker: vi.fn().mockResolvedValue(undefined),
      cancelPrompt: vi.fn().mockResolvedValue(undefined),
    });
    conPwa(pwa);
    const estado = useEstadoPwa();
    expect(estado.hayActualizacion.value).toBe(false);
    pwa.needRefresh = true;
    expect(estado.hayActualizacion.value).toBe(true);
    await estado.actualizar();
    expect(pwa.updateServiceWorker).toHaveBeenCalledWith(true);
    estado.descartarActualizacion();
    expect(pwa.cancelPrompt).toHaveBeenCalled();
  });

  it("informa la conexión del navegador", () => {
    conPwa(undefined);
    expect(useEstadoPwa().enLinea.value).toBe(navigator.onLine);
  });
});
