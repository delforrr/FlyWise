import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterAll, describe, expect, it, vi } from "vitest";
import { createError } from "h3";
import { clearNuxtData } from "nuxt/app";
import AppHero from "../../app/shared/components/layout/AppHero.vue";

const resumen = { periodo: "2026-10", otp15: 81.25, nivel: "MEDIA", rutasConMetrica: 120, aerolineasConMetrica: 14 };
const vacio = { periodo: null, otp15: null, nivel: "SIN_DATOS", rutasConMetrica: 0, aerolineasConMetrica: 0 };

let respuesta: "ok" | "vacio" | "error" = "ok";
const restaurar = registerEndpoint("/api/metricas/resumen", () => {
  if (respuesta === "error") throw createError({ statusCode: 500, message: "caído" });
  return respuesta === "ok" ? resumen : vacio;
});
afterAll(restaurar);

async function montar() {
  clearNuxtData("resumen-red");
  const wrapper = await mountSuspended(AppHero);
  await flushPromises();
  return wrapper;
}

describe("AppHero con datos de SSR", () => {
  it("no promete tiempo real ni probabilidad: los datos son históricos mensuales", async () => {
    respuesta = "vacio";
    const texto = (await montar()).text();
    expect(texto).not.toMatch(/tiempo real|probabilidad/i);
    expect(texto).toContain("puntualidad histórica");
    expect(texto).not.toContain("88.4");
  });

  it("muestra el OTP-15 de la red que resolvió useAsyncData", async () => {
    respuesta = "ok";
    const wrapper = await montar();
    await vi.waitFor(() => expect(wrapper.get('[data-testid="otp-red"]').text()).toBe("81,3\u00a0%"));
    expect(wrapper.text()).toContain("octubre de 2026");
    expect(wrapper.text()).toContain("Destinos Turísticos");
  });

  it("explica la ausencia de datos y el error sin inventar un promedio", async () => {
    respuesta = "vacio";
    const vacioMontado = await montar();
    await vi.waitFor(() => expect(vacioMontado.text()).toContain("Todavía no hay puntualidad publicada"));
    expect(vacioMontado.find('[data-testid="otp-red"]').exists()).toBe(false);

    respuesta = "error";
    const fallido = await montar();
    await vi.waitFor(() => expect(fallido.text()).toContain("no está disponible por ahora"));
  });
});
