<script setup lang="ts">
import { crearGruposPaleta } from "~/shared/utils/gruposPaleta";

const isPaletteOpen = useState("cockpit_command_palette_open", () => false);
const searchTerm = ref("");

const route = useRoute();
const colorMode = useColorMode();
const flightMap = useFlightMap();
const flightSelection = useFlightSelection();
const globalMap = useGlobalMap();
const { findAirportByCode } = useCatalog();
const toast = useToast();

function cerrar() {
  isPaletteOpen.value = false;
  searchTerm.value = "";
}
async function irA(ruta: string) {
  if (route.path !== ruta) await navigateTo(ruta);
}
/** Las acciones del mapa cierran la paleta y llevan a /explorar antes de ejecutarse. */
const enMapa = (accion: () => void) => async () => {
  cerrar();
  await irA("/explorar");
  accion();
};

const groups = computed(() => crearGruposPaleta({
  // La selección usa el ID del aeropuerto; el código del atajo se resuelve en la API.
  async seleccionarAeropuerto(iata) {
    cerrar();
    try {
      const { id } = await findAirportByCode(iata, new AbortController().signal);
      flightSelection.setOrigin(id);
    } catch {
      toast.add({ title: "No se pudo encontrar el aeropuerto", color: "error" });
      return;
    }
    await irA("/explorar");
  },
  filtrarMapa: enMapa(() => { globalMap.isOpen.value = true; }),
  alternar3D: enMapa(() => flightMap.toggle3D()),
  orientarNorte: enMapa(() => flightMap.resetNorth()),
  encuadrarRuta: enMapa(() => flightSelection.triggerFit()),
  verAtajos: enMapa(() => { useState("cockpit_shortcuts_modal", () => false).value = true; }),
  limpiarSeleccion() {
    cerrar();
    flightSelection.clearSelection();
  },
  async navegar(ruta) {
    cerrar();
    await irA(ruta);
  },
  alternarTema() {
    cerrar();
    colorMode.preference = colorMode.value === "dark" ? "light" : "dark";
  },
}));

defineShortcuts({
  meta_k: {
    usingInput: true,
    handler: () => {
      isPaletteOpen.value = !isPaletteOpen.value;
    },
  },
});


</script>

<template>
  <UModal
    v-model:open="isPaletteOpen"
    title="Atajos de Teclado"
    description="Acceso rápido a aeropuertos, controles de mapa y navegación de vuelo"
    :ui="{
      overlay: 'bg-black/60 backdrop-blur-sm',
      content:
        'sm:max-w-2xl bg-surface-card/95 dark:bg-surface-base/95 backdrop-blur-2xl border border-border-subtle border-t-white/35 dark:border-t-white/15 rounded-2xl shadow-2xl p-0 overflow-hidden ring-1 ring-white/10',
      header:
        'px-4 py-3 border-b border-border-subtle/70 bg-surface-card/40 flex items-center justify-between',
      title:
        'font-mono text-xs font-bold text-text-main tracking-tight uppercase flex items-center gap-2',
      body: 'p-0',
    }"
  >
    <template #title>
      <div class="flex items-center gap-2.5">
        <div
          class="flex items-center justify-center size-6 rounded-lg bg-primary/10 border border-primary/20 text-primary shadow-xs"
        >
          <UIcon name="i-lucide-command" class="size-3.5" />
        </div>
        <span>Atajos de Teclado</span>
      </div>
    </template>

    <template #body>
      <UCommandPalette
        v-model:search-term="searchTerm"
        :groups="groups"
        placeholder="Buscar comando, aeropuerto (IATA) o acción de vuelo..."
        autofocus
        :fuse="{
          fuseOptions: {
            threshold: 0.2,
            keys: ['label', 'descripcion', 'suffix', 'id'],
          },
          resultLimit: 25,
        }"
        :ui="{
          root: 'divide-y divide-border-subtle/50 bg-transparent min-h-0',
          input:
            '[&>input]:h-12 [&>input]:text-xs [&>input]:font-mono [&>input]:placeholder:text-text-muted [&>input]:text-text-main [&>input]:bg-transparent',
          group: 'p-1.5 isolate',
          label:
            'px-3 py-1.5 text-3xs font-mono font-bold uppercase tracking-wider text-text-muted',
          item: 'group relative w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-mono transition-colors text-text-main hover:bg-surface-accent data-highlighted:bg-surface-accent cursor-pointer select-none',
          itemLabel: 'text-text-main font-medium text-xs',
          itemDescription: 'text-2xs text-text-muted truncate',
          itemLeadingIcon: 'size-4 text-primary shrink-0',
          itemTrailing: 'ms-auto inline-flex items-center gap-1.5',
          itemTrailingKbds: 'inline-flex items-center shrink-0 gap-1',
          empty: 'py-8 text-center text-xs font-mono text-text-muted',
          viewport: 'max-h-80 overflow-y-auto divide-y divide-border-subtle/40',
        }"
        @update:model-value="(item: unknown) => { if (item && typeof item === 'object') cerrar(); }"
      >
        <template #group-label="{ group, label }">
          <div class="flex items-center gap-1.5">
            <UIcon
              v-if="group.icon"
              :name="group.icon"
              class="size-3.5 shrink-0 text-text-muted"
            />
            <span>{{ label }}</span>
          </div>
        </template>

        <template #footer>
          <div
            class="flex items-center justify-between px-3.5 py-2.5 text-2xs font-mono text-text-muted border-t border-border-subtle/60 bg-surface-card/60"
          >
            <div class="flex items-center gap-3">
              <span class="flex items-center gap-1">
                <UKbd value="↑" size="sm" />
                <UKbd value="↓" size="sm" />
                <span class="text-text-dim text-3xs">Navegar</span>
              </span>
              <span class="flex items-center gap-1">
                <UKbd value="enter" size="sm" />
                <span class="text-text-dim text-3xs">Ejecutar</span>
              </span>
              <span class="flex items-center gap-1">
                <UKbd value="esc" size="sm" />
                <span class="text-text-dim text-3xs">Cerrar</span>
              </span>
            </div>
          </div>
        </template>
      </UCommandPalette>
    </template>
  </UModal>
</template>
