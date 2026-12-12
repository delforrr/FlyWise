import { useMapaCompartido } from "./useMapaCompartido";
import { useFlightSelection } from "~/features/map/composables/useFlightSelection";
import { useFiltroGlobalAbierto } from "./useGlobalMap";

/**
 * Atajos de teclado del mapa (defineShortcuts de Nuxt UI). Cada tecla figura en el tooltip de su control:
 * Esc deselecciona, F encuadra, M alterna 3D, N orienta al norte, + / = y - hacen zoom.
 */
export function useShortcuts() {
  const { toggle3D, resetNorth, zoomIn, zoomOut } = useMapaCompartido();
  const { triggerFit, clearSelection } = useFlightSelection();
  const globalFilter = useFiltroGlobalAbierto();

  function handleEscape(event?: KeyboardEvent): void {
    // El diálogo gestiona Escape; no borrar la selección al cerrarlo o cerrar su selector.
    if (globalFilter.value || (event?.target instanceof Element && event.target.closest('[role="dialog"]'))) return;
    clearSelection();
  }

  defineShortcuts(computed(() => globalFilter.value ? {} : {
    escape: {
      usingInput: true,
      handler: (event: KeyboardEvent) => handleEscape(event),
    },
    f: () => triggerFit(),
    m: () => toggle3D(),
    n: () => resetNorth(),
    '+': () => zoomIn(),
    '=': () => zoomIn(),
    '-': () => zoomOut(),
  }));
}

