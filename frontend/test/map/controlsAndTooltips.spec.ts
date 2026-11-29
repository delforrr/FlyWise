import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { ref, shallowRef } from "vue";
import AirportTooltipContent from "../../app/features/map/components/tooltips/AirportTooltipContent.vue";
import RouteTooltipContent from "../../app/features/map/components/tooltips/RouteTooltipContent.vue";
import ControlButton from "../../app/features/map/components/controls/ControlButton.vue";
import type { Aeropuerto } from "../../app/shared/types/airport";
import type { FlightRoute } from "../../app/shared/types/route";
import { puntualidadFixture, aeropuertoFixture } from "../fixtures/routes";

const UBadgeStub = {
  name: "UBadge",
  props: ["size", "variant", "color"],
  template: '<span class="u-badge-stub" :data-color="color"><slot /></span>',
};

const UIconStub = {
  name: "UIcon",
  props: ["name"],
  template: '<i class="u-icon-stub" :data-icon="nombre" />',
};

const OtpBadgeStub = {
  name: "OtpBadge",
  props: ["nivel", "otp15"],
  template: '<span class="otp-badge-stub" :data-otp="otp15">{{ nivel }} {{ otp15 }}%</span>',
};

const UButtonStub = {
  name: "UButton",
  props: ["disabled", "ariaLabel", "title"],
  emits: ["click"],
  template: '<button :disabled="disabled" :aria-label="ariaLabel" @click="$emit(\'click\', $event)"><slot /></button>',
};

const pitchMapa = ref(0);
const rumboMapa = ref(0);
vi.stubGlobal("useFlightMap", () => ({
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    toggle3D: vi.fn(),
    fitRoute: vi.fn(),
    resetNorth: vi.fn(),
    currentPitch: pitchMapa,
    currentBearing: rumboMapa,
    mapInstance: shallowRef(null),
}));

describe("Map Tooltips — Componentes Visuales del Mapa Aeronáutico", () => {
  describe("AirportTooltipContent.vue — Ficha Táctica de Aeropuerto", () => {
    const mockLargeAirport: Aeropuerto = {
      id: "eze-01",
      iata: "EZE",
      icao: "SAEZ",
      nombre: "Ministro Pistarini International Aeropuerto",
      ciudad: "Buenos Aires",
      pais: "Argentina",
      coordenadas: [-58.5358, -34.8222],
      cantidadConexiones: 42,
    };

    it("renderiza IATA, OACI, nombre y ubicación", () => {
      const wrapper = mount(AirportTooltipContent, {
        props: { airport: mockLargeAirport },
        global: { stubs: { UBadge: UBadgeStub, UIcon: UIconStub } },
      });

      expect(wrapper.text()).toContain("EZE");
      expect(wrapper.text()).toContain("(SAEZ)");
      expect(wrapper.text()).toContain("Ministro Pistarini International Aeropuerto");
      expect(wrapper.text()).toContain("Buenos Aires, Argentina");
    });

    it("formatea coordenadas geográficas bajo estándar SRID 4326 (WGS 84)", () => {
      const wrapper = mount(AirportTooltipContent, {
        props: { airport: mockLargeAirport },
        global: { stubs: { UBadge: UBadgeStub, UIcon: UIconStub } },
      });

      // [-58.5358, -34.8222] -> 34.8222°S, 58.5358°W
      expect(wrapper.text()).toContain("34.8222°S, 58.5358°W");
    });

    it("renderiza el contador de conexiones directas cuando está definido", () => {
      const wrapper = mount(AirportTooltipContent, {
        props: { airport: mockLargeAirport },
        global: { stubs: { UBadge: UBadgeStub, UIcon: UIconStub } },
      });

      expect(wrapper.text()).toContain("Conexiones directas:");
      expect(wrapper.text()).toContain("42");
    });
  });

  describe("RouteTooltipContent.vue — Ficha Táctica de Ruta y OTP-15", () => {
    const mockRoute: FlightRoute = {
      id: "R-EZE-MIA",
      origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
      destino: aeropuertoFixture({ id: "MIA", iata: "MIA", nombre: "Miami International Aeropuerto", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
      distanciaKm: 7100,
      distanciaNm: 3833.7,
      puntualidad: puntualidadFixture(88.5, "ALTA"),
      primaryAirline: "Aerolíneas Argentinas",
      flightType: "direct",
      aerolineas: [
        {
          codigoAerolinea: "AR",
          nombreAerolinea: "Aerolíneas Argentinas",
        },
      ],
    };

    it("renderiza el par de aeropuertos, ciudades y aerolínea principal", () => {
      const wrapper = mount(RouteTooltipContent, {
        props: { route: mockRoute },
        global: { stubs: { UIcon: UIconStub, OtpBadge: OtpBadgeStub } },
      });

      expect(wrapper.text()).toContain("EZE");
      expect(wrapper.text()).toContain("MIA");
      expect(wrapper.text()).toContain("Buenos Aires");
      expect(wrapper.text()).toContain("Miami");
      expect(wrapper.text()).toContain("Aerolíneas Argentinas");
    });

    it("presenta la distancia en kilómetros y millas náuticas que publica el backend", () => {
      const wrapper = mount(RouteTooltipContent, {
        props: { route: mockRoute },
        global: { stubs: { UIcon: UIconStub, OtpBadge: OtpBadgeStub } },
      });

      // Separador de miles '.' o ',' según el locale del entorno.
      expect(wrapper.text()).toMatch(/7[.,]100\s*km/);
      expect(wrapper.text()).toMatch(/3[.,]833[.,]7\s*nm/);
    });

    it("presenta con OtpBadge el nivel y el resultado que publicó el backend", () => {
      const wrapper = mount(RouteTooltipContent, {
        props: { route: mockRoute },
        global: { stubs: { UIcon: UIconStub, OtpBadge: OtpBadgeStub } },
      });

      const otpBadge = wrapper.findComponent(OtpBadgeStub);
      expect(otpBadge.exists()).toBe(true);
      expect(otpBadge.props("nivel")).toBe("ALTA");
      expect(otpBadge.props("otp15")).toBe(88.5);
    });
  });

  describe("ControlButton.vue — Botón Táctico de Cabina HUD", () => {
    it("renderiza botón con ícono predeterminado i-lucide-plus para zoomIn", () => {
      const wrapper = mount(ControlButton, {
        props: { type: "zoomIn" },
        global: { stubs: { UButton: UButtonStub, UIcon: UIconStub } },
      });

      const icon = wrapper.findComponent(UIconStub);
      expect(icon.exists()).toBe(true);
      expect(icon.props("name")).toBe("i-lucide-plus");
    });

    it("ejecuta callback personalizado y emite evento click al interactuar", async () => {
      const mockAction = vi.fn();
      const wrapper = mount(ControlButton, {
        props: { type: "zoomIn", action: mockAction },
        global: { stubs: { UButton: UButtonStub, UIcon: UIconStub } },
      });

      const button = wrapper.find("button");
      await button.trigger("click");

      expect(mockAction).toHaveBeenCalledTimes(1);
      expect(wrapper.emitted("click")).toHaveLength(1);
    });

    it("renderiza badge con texto 2D cuando type='toggle3D'", () => {
      const wrapper = mount(ControlButton, {
        props: { type: "toggle3D" },
        global: { stubs: { UButton: UButtonStub, UIcon: UIconStub } },
      });

      expect(wrapper.text()).toContain("2D");
    });

    it("refleja la perspectiva 3D y el rumbo del mapa en ícono y etiqueta", () => {
      pitchMapa.value = 30;
      rumboMapa.value = -90.04;
      const stubs = { UButton: UButtonStub, UIcon: UIconStub };
      const perspectiva = mount(ControlButton, { props: { type: "toggle3D" }, global: { stubs } });
      expect(perspectiva.findComponent(UIconStub).props("name")).toBe("i-lucide-box");
      expect(perspectiva.text()).toContain("3D");
      const brujula = mount(ControlButton, { props: { type: "resetNorth" }, global: { stubs } });
      expect(brujula.find("button").attributes("aria-label")).toBe("Restablecer orientación al norte (270°)");
      pitchMapa.value = 0;
      rumboMapa.value = 0;
    });

    it("deshabilita el botón cuando el prop disabled es true", () => {
      const wrapper = mount(ControlButton, {
        props: { type: "zoomIn", disabled: true },
        global: { stubs: { UButton: UButtonStub, UIcon: UIconStub } },
      });

      const button = wrapper.find("button");
      expect(button.attributes("disabled")).toBeDefined();
    });
  });
});

