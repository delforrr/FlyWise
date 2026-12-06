import { computed, onMounted, onUnmounted, watch } from 'vue';
import type { GlobalMapFilter } from './useGlobalMap';
import { useFiltroPuntualidad } from './useFiltroPuntualidad';

/**
 * Orquesta la página del explorador: sin selección muestra el mapa global con su panel de
 * filtros; con origen o destino lee las rutas del par. El filtro de puntualidad relee la
 * vista vigente. useCatalog, useFlightSelection y useGlobalMap llegan por autoimport, como
 * en la página, para que las pruebas puedan reemplazarlos.
 */
export function useExplorador() {
  const { loadRoutes } = useCatalog();
  const { selectedOrigin, selectedDestination, clearSelection } = useFlightSelection();
  const globalMap = useGlobalMap();
  const { filtro, recarga } = useFiltroPuntualidad();
  const hasSelection = computed(() => Boolean(selectedOrigin.value || selectedDestination.value));
  /** Aplicar filtros globales limpia la selección: ese vaciado no debe disparar otra lectura. */
  let applying = false;

  watch([() => filtro.value.fecha, () => filtro.value.aerolineaId, () => filtro.value.riesgoMaximo, recarga], () => {
    if (hasSelection.value) void loadRoutes(selectedOrigin.value, selectedDestination.value);
    else void globalMap.reload();
  });
  onMounted(() => {
    if (hasSelection.value) void loadRoutes(selectedOrigin.value, selectedDestination.value);
    else { globalMap.isOpen.value = true; void globalMap.load(); }
  });
  onUnmounted(() => { globalMap.isOpen.value = false; });
  watch([selectedOrigin, selectedDestination], ([origen, destino]) => {
    if (origen || destino) { void loadRoutes(origen, destino); return; }
    if (applying) { applying = false; return; }
    globalMap.isOpen.value = true;
    void globalMap.load();
  });

  function applyGlobalFilters(next: GlobalMapFilter) {
    applying = hasSelection.value;
    globalMap.filter.value = next;
    clearSelection();
    globalMap.isOpen.value = false;
    void globalMap.load();
  }
  /** Con conexiones a la vista se reintenta sin vaciarlas; solo una vista vacía se vuelve a cargar y encuadrar. */
  function reintentarGlobal() {
    void (globalMap.visibleRoutes.value.length ? globalMap.reload() : globalMap.load());
  }

  return { globalMap, hasSelection, applyGlobalFilters, reintentarGlobal };
}
