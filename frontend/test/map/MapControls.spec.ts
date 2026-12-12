import { describe, it, expect } from "vitest";
import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { flushPromises, mount } from "@vue/test-utils";
import MapControls from "../../app/features/map/components/controls/MapControls.vue";
import { useMapPerformance } from "../../app/features/map/composables/useMapPerformance";

const contenedor = { template: "<div><slot /></div>" };
const componentes = {
  HudContainer: contenedor, UPopover: contenedor, UTooltip: contenedor,
  UButton: { template: "<button />" }, USeparator: { template: "<hr />" }, LeyendaNiveles: { template: "<ul />" },
  ControlButton: { props: ["type"], template: '<button :data-control="type" />' },
};

describe("MapControls", () => {
  it("el HTML del servidor no depende del dispositivo, así un móvil hidrata sin desajustes", async () => {
    useMapPerformance().setPerformanceOverride({ isMobileOrTouch: false });
    const app = createSSRApp({ render: () => h(MapControls) });
    Object.entries(componentes).forEach(([nombre, c]) => app.component(nombre, c));
    expect(await renderToString(app)).not.toContain('data-control="toggle3D"');
  });

  it("muestra el control 3D al montarse en un equipo de escritorio", async () => {
    useMapPerformance().setPerformanceOverride({ isMobileOrTouch: false });
    const wrapper = mount(MapControls, { global: { components: componentes } });
    await flushPromises();
    expect(wrapper.find('[data-control="toggle3D"]').exists()).toBe(true);
  });
});
