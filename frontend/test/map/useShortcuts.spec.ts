import { describe, it, expect, vi, beforeEach } from "vitest";
import { unref, type MaybeRef } from 'vue';

import { useShortcuts } from "../../app/features/map/composables/useShortcuts";

// Mock de useMapaCompartido y useFlightSelection
const mockToggle3D = vi.fn();
const mockResetNorth = vi.fn();
const mockZoomIn = vi.fn();
const mockZoomOut = vi.fn();
const mockTriggerFit = vi.fn();
const mockClearSelection = vi.fn();

vi.mock("~/features/map/composables/useMapaCompartido", () => ({
  useMapaCompartido: () => ({
    toggle3D: mockToggle3D,
    resetNorth: mockResetNorth,
    zoomIn: mockZoomIn,
    zoomOut: mockZoomOut,
  }),
}));

vi.mock("~/features/map/composables/useFlightSelection", () => ({
  useFlightSelection: () => ({
    triggerFit: mockTriggerFit,
    clearSelection: mockClearSelection,
  }),
}));

describe("useShortcuts — Composable de Atajos de Teclado Aeronáuticos del Cockpit", () => {
  type Atajo = (() => void) & { handler: (event?: KeyboardEvent) => void };
  let registeredShortcuts: Record<string, Atajo> = {};
  let readShortcuts: () => Record<string, unknown> = () => ({});
  const defineShortcuts = vi.fn((shortcutsObj: MaybeRef<Record<string, unknown>>) => {
    readShortcuts = () => unref(shortcutsObj);
    registeredShortcuts = readShortcuts() as Record<string, Atajo>;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.__clearStateStore();
    registeredShortcuts = {};
    vi.stubGlobal("defineShortcuts", defineShortcuts);
  });

  it("registra todos los atajos de teclado requeridos en el cockpit HUD", () => {
    useShortcuts();

    expect(defineShortcuts).toHaveBeenCalledTimes(1);
    expect(registeredShortcuts).toHaveProperty("escape");
    expect(registeredShortcuts).toHaveProperty("f");
    expect(registeredShortcuts).toHaveProperty("m");
    expect(registeredShortcuts).toHaveProperty("n");
    expect(registeredShortcuts).toHaveProperty("+");
    expect(registeredShortcuts).toHaveProperty("=");
    expect(registeredShortcuts).toHaveProperty("-");
  });

  it('deja Escape y las teclas de los selectores al modal sin prevenir sus eventos', () => {
    useShortcuts();
    const open = useState('global_map_modal', () => false);
    open.value = true;
    expect(readShortcuts()).toEqual({});
    open.value = false;
    expect(readShortcuts()).toHaveProperty('escape');
    const dialog = document.createElement('div'); dialog.setAttribute('role', 'dialog');
    const button = document.createElement('button'); dialog.append(button);
    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    Object.defineProperty(event, 'target', { value: button });
    registeredShortcuts.escape.handler(event);
    expect(mockClearSelection).not.toHaveBeenCalled();
  });

  describe("Atajo 'escape'", () => {
    it("deselecciona la ruta o el aeropuerto activo", () => {
      useShortcuts();
      registeredShortcuts.escape.handler();
      expect(mockClearSelection).toHaveBeenCalledTimes(1);
    });
  });

  describe("Atajos de Navegación y Cámara 3D / 2D", () => {
    it("atajo 'f' dispara triggerFit() para encuadrar la ruta seleccionada", () => {
      useShortcuts();
      registeredShortcuts.f();
      expect(mockTriggerFit).toHaveBeenCalledTimes(1);
    });

    it("atajo 'm' alterna la perspectiva 3D (toggle3D)", () => {
      useShortcuts();
      registeredShortcuts.m();
      expect(mockToggle3D).toHaveBeenCalledTimes(1);
    });

    it("atajo 'n' orienta el mapa al norte (resetNorth)", () => {
      useShortcuts();
      registeredShortcuts.n();
      expect(mockResetNorth).toHaveBeenCalledTimes(1);
    });

    it("atajos '+' y '=' aumentan el nivel de zoom (zoomIn)", () => {
      useShortcuts();
      registeredShortcuts["+"]();
      expect(mockZoomIn).toHaveBeenCalledTimes(1);

      registeredShortcuts["="]();
      expect(mockZoomIn).toHaveBeenCalledTimes(2);
    });

    it("atajo '-' reduce el nivel de zoom (zoomOut)", () => {
      useShortcuts();
      registeredShortcuts["-"]();
      expect(mockZoomOut).toHaveBeenCalledTimes(1);
    });
  });
});
