import { describe, expect, it, vi } from "vitest";
import { createResumenService } from "../../app/features/metricas/services/resumenService";

const resumen = { periodo: "2026-10", otp15: 81.25, nivel: "MEDIA", rutasConMetrica: 120, aerolineasConMetrica: 14 };

describe("resumenService", () => {
  it("lee el resumen público de la red y propaga la señal de cancelación", async () => {
    const request = vi.fn().mockResolvedValue(resumen);
    const signal = new AbortController().signal;
    await expect(createResumenService(request).resumen(signal)).resolves.toEqual(resumen);
    expect(request).toHaveBeenCalledWith("/metricas/resumen", { signal });
  });
});
