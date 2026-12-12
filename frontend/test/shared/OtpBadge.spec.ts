import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import OtpBadge from "../../app/shared/components/hud/OtpBadge.vue";

const UBadgeStub = {
  name: "UBadge",
  props: ["color", "variant", "size", "ariaLabel"],
  template: '<span class="u-badge-stub" :data-color="color" :aria-label="ariaLabel"><slot /></span>',
};
const UIconStub = { name: "UIcon", props: ["name"], template: '<i class="u-icon-stub" />' };

const montar = (props: Record<string, unknown>) =>
  mount(OtpBadge, { props, global: { stubs: { UBadge: UBadgeStub, UIcon: UIconStub } } });

describe("OtpBadge — presentación del nivel publicado", () => {
  it.each([
    ["ALTA", 91.4, "Alta", "success", "i-lucide-shield-check", "bg-success"],
    ["MEDIA", 72.8, "Media", "warning", "i-lucide-alert-triangle", "bg-warning"],
    ["BAJA", 0, "Baja", "error", "i-lucide-clock-alert", "bg-error"],
  ])("presenta %s con su resultado, color e icono", (nivel, otp15, etiqueta, color, icono, punto) => {
    const wrapper = montar({ nivel, otp15 });
    expect(wrapper.text()).toContain(etiqueta);
    expect(wrapper.text()).toContain(`${otp15.toFixed(1).replace(".", ",")}\u00a0%`);
    expect(wrapper.findComponent(UBadgeStub).props("color")).toBe(color);
    expect(wrapper.findComponent(UIconStub).props("name")).toBe(icono);
    expect(wrapper.find(`.${punto}`).exists()).toBe(true);
  });

  it("no reclasifica: el nivel del backend manda sobre el número", () => {
    const wrapper = montar({ nivel: "MEDIA", otp15: 85 });
    expect(wrapper.findComponent(UBadgeStub).props("color")).toBe("warning");
  });

  it.each([
    ["ALTA", "> 85 %"],
    ["MEDIA", "60 – 85 %"],
    ["BAJA", "< 60 %"],
  ])("sin resultado muestra el rango de la leyenda para %s", (nivel, rango) => {
    expect(montar({ nivel }).text()).toContain(rango);
  });

  it("expone una etiqueta accesible con el resultado", () => {
    const badge = montar({ nivel: "ALTA", otp15: 88.5 }).findComponent(UBadgeStub);
    expect(badge.props("ariaLabel")).toBe("Puntualidad Alta: 88,5\u00a0%");
  });

  it("distingue una muestra sin OTP de la ausencia de datos, ambas en neutro", () => {
    const sinOtp = montar({ nivel: "SIN_OTP", otp15: null });
    const sinDatos = montar({ nivel: "SIN_DATOS", otp15: null });
    expect(sinOtp.text()).toContain("Sin datos");
    expect(sinDatos.text()).toBe("Sin datos");
    for (const w of [sinOtp, sinDatos]) {
      expect(w.findComponent(UBadgeStub).props("color")).toBe("neutral");
      expect(w.text()).not.toContain("0,0\u00a0%");
    }
  });
});
