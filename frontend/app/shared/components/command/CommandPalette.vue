<script setup lang="ts">
const isPaletteOpen = useState("cockpit_command_palette_open", () => false);
const searchTerm = ref("");

const route = useRoute();
const colorMode = useColorMode();
const flightMap = useFlightMap();
const flightSelection = useFlightSelection();
const { findAirportByCode } = useCatalog();
const toast = useToast();

interface PaletteItem {
  id: string;
  label: string;
  descripcion?: string;
  icon?: string;
  suffix?: string;
  kbds?: string[];
  onSelect?: () => void | Promise<void>;
  [key: string]: unknown;
}

interface PaletteGroup {
  id: string;
  label: string;
  icon?: string;
  items: PaletteItem[];
  [key: string]: unknown;
}

async function selectAirport(iata: string) {
  isPaletteOpen.value = false;
  searchTerm.value = "";
  // La selección usa el ID del aeropuerto; el código del atajo se resuelve en la API.
  try {
    const { id } = await findAirportByCode(iata, new AbortController().signal);
    flightSelection.setOrigin(id);
  } catch {
    toast.add({ title: "No se pudo encontrar el aeropuerto", color: "error" });
    return;
  }
  if (route.path !== "/explorar") {
    await navigateTo("/explorar");
  }
}

async function handleToggle3D() {
  isPaletteOpen.value = false;
  searchTerm.value = "";
  if (route.path !== "/explorar") {
    await navigateTo("/explorar");
  }
  flightMap.toggle3D();
}

async function handleResetNorth() {
  isPaletteOpen.value = false;
  searchTerm.value = "";
  if (route.path !== "/explorar") {
    await navigateTo("/explorar");
  }
  flightMap.resetNorth();
}

async function handleFitRoute() {
  isPaletteOpen.value = false;
  searchTerm.value = "";
  if (route.path !== "/explorar") {
    await navigateTo("/explorar");
  }
  flightSelection.triggerFit();
}

function handleClearSelection() {
  isPaletteOpen.value = false;
  searchTerm.value = "";
  flightSelection.clearSelection();
}

async function handleNavigate(path: string) {
  isPaletteOpen.value = false;
  searchTerm.value = "";
  if (route.path !== path) {
    await navigateTo(path);
  }
}

function handleToggleTheme() {
  isPaletteOpen.value = false;
  searchTerm.value = "";
  colorMode.preference = colorMode.value === "dark" ? "light" : "dark";
}

async function handleOpenShortcuts() {
  isPaletteOpen.value = false;
  searchTerm.value = "";
  if (route.path !== "/explorar") {
    await navigateTo("/explorar");
  }
  useState("cockpit_shortcuts_modal", () => false).value = true;
}

const groups = computed<PaletteGroup[]>(() => [
  {
    id: 'global-map', label: 'Mapa global', items: [{
      id: 'filter-global-map', label: 'Filtrar mapa', icon: 'i-lucide-list-filter',
      onSelect: async () => {
        await handleNavigate('/explorar');
        useGlobalMap().isOpen.value = true;
      },
    }],
  },
  {
    id: "aeropuertos",
    label: "Aeropuertos Populares & Hubs",
    icon: "i-lucide-plane-takeoff",
    items: [
      {
        id: "airport-eze",
        label: "EZE — Buenos Aires (Ezeiza)",
        descripcion: "Aeropuerto Internacional Ministro Pistarini, Argentina",
        icon: "i-lucide-plane-takeoff",
        suffix: "Hub Cono Sur",
        onSelect: () => selectAirport("EZE"),
      },
      {
        id: "airport-mad",
        label: "MAD — Madrid (Barajas)",
        descripcion: "Aeropuerto Adolfo Suárez Madrid-Barajas, España",
        icon: "i-lucide-plane-takeoff",
        suffix: "Hub Europa",
        onSelect: () => selectAirport("MAD"),
      },
      {
        id: "airport-mia",
        label: "MIA — Miami International",
        descripcion: "Miami International Aeropuerto, Estados Unidos",
        icon: "i-lucide-plane-takeoff",
        suffix: "Hub Norte",
        onSelect: () => selectAirport("MIA"),
      },
      {
        id: "airport-jfk",
        label: "JFK — New York (JFK)",
        descripcion: "John F. Kennedy International Aeropuerto, Estados Unidos",
        icon: "i-lucide-plane-takeoff",
        suffix: "Hub Costa Este",
        onSelect: () => selectAirport("JFK"),
      },
      {
        id: "airport-bog",
        label: "BOG — Bogotá (El Dorado)",
        descripcion: "Aeropuerto Internacional El Dorado, Colombia",
        icon: "i-lucide-plane-takeoff",
        suffix: "Hub Andino",
        onSelect: () => selectAirport("BOG"),
      },
      {
        id: "airport-gru",
        label: "GRU — São Paulo (Guarulhos)",
        descripcion: "Aeroporto Internacional de São Paulo-Guarulhos, Brasil",
        icon: "i-lucide-plane-takeoff",
        suffix: "Hub Sudamérica",
        onSelect: () => selectAirport("GRU"),
      },
      {
        id: "airport-scl",
        label: "SCL — Santiago de Chile",
        descripcion: "Aeropuerto Internacional Arturo Merino Benítez, Chile",
        icon: "i-lucide-plane-takeoff",
        suffix: "Hub Pacífico",
        onSelect: () => selectAirport("SCL"),
      },
      {
        id: "airport-cor",
        label: "COR — Córdoba (Pajas Blancas)",
        descripcion:
          "Aeropuerto Internacional Ing. Ambrosio Taravella, Argentina",
        icon: "i-lucide-plane-takeoff",
        suffix: "Hub Central",
        onSelect: () => selectAirport("COR"),
      },
      {
        id: "airport-lim",
        label: "LIM — Lima (Jorge Chávez)",
        descripcion: "Aeropuerto Internacional Jorge Chávez, Perú",
        icon: "i-lucide-plane-takeoff",
        suffix: "Hub Pacífico",
        onSelect: () => selectAirport("LIM"),
      },
      {
        id: "airport-gig",
        label: "GIG — Río de Janeiro (Galeão)",
        descripcion: "Aeroporto Internacional Antônio Carlos Jobim, Brasil",
        icon: "i-lucide-plane-takeoff",
        suffix: "Hub Atlántico",
        onSelect: () => selectAirport("GIG"),
      },
    ],
  },
  {
    id: "map-actions",
    label: "Acciones Rápidas de Mapa",
    icon: "i-lucide-zap",
    items: [
      {
        id: "action-toggle-3d",
        label: "Alternar perspectiva 2D / 3D",
        descripcion:
          "Cambiar inclinación y ángulo visual del mapa de navegación",
        icon: "i-lucide-box",
        kbds: ["M"],
        onSelect: () => handleToggle3D(),
      },
      {
        id: "action-reset-north",
        label: "Orientar mapa al Norte (0°)",
        descripcion: "Restablecer orientación azimutal de navegación a 0°",
        icon: "i-lucide-compass",
        kbds: ["N"],
        onSelect: () => handleResetNorth(),
      },
      {
        id: "action-fit-route",
        label: "Reencuadrar cámara a la ruta",
        descripcion:
          "Ajustar la cámara a los puntos de vuelo y hubs seleccionados",
        icon: "i-lucide-focus",
        kbds: ["F"],
        onSelect: () => handleFitRoute(),
      },
      {
        id: "action-clear-selection",
        label: "Limpiar selección de ruta",
        descripcion:
          "Deseleccionar origen, destino y reiniciar visualización global",
        icon: "i-lucide-rotate-ccw",
        kbds: ["Esc"],
        onSelect: () => handleClearSelection(),
      },
    ],
  },
  {
    id: "navigation",
    label: "Navegación del Sistema",
    icon: "i-lucide-compass",
    items: [
      {
        id: "nav-explorar",
        label: "Explorador de Rutas y Puntualidad",
        descripcion: "Visualizador geoespacial interactivo y auditoría OTP-15",
        icon: "i-lucide-map",
        suffix: "/explorar",
        onSelect: () => handleNavigate("/explorar"),
      },
      {
        id: "nav-admin",
        label: "Consola de Monitoreo ETL",
        descripcion:
          "Estado de pipelines, métricas de ingesta y auditoría de descartes",
        icon: "i-lucide-activity",
        suffix: "/admin",
        onSelect: () => handleNavigate("/admin"),
      },
      {
        id: "nav-login",
        label: "Iniciar Sesión Administrativa",
        descripcion: "Panel de acceso y credenciales para operadores",
        icon: "i-lucide-lock",
        suffix: "/login",
        onSelect: () => handleNavigate("/login"),
      },
      {
        id: "nav-home",
        label: "Inicio / Portada",
        descripcion: "Pantalla principal del sistema FlyWise",
        icon: "i-lucide-home",
        suffix: "/",
        onSelect: () => handleNavigate("/"),
      },
    ],
  },
  {
    id: "cabin",
    label: "Preferencia de Cabina",
    icon: "i-lucide-sun-moon",
    items: [
      {
        id: "action-toggle-theme",
        label: "Alternar Modo Claro / Oscuro",
        descripcion: "Cambiar el esquema de iluminación instrumental de cabina",
        icon: "i-lucide-sun-moon",
        kbds: ["T"],
        onSelect: () => handleToggleTheme(),
      },
    ],
  },
  {
    id: "manual",
    label: "Manual de Cabina",
    icon: "i-lucide-circle-help",
    items: [
      {
        id: "action-shortcuts",
        label: "Ver atajos de teclado (?)",
        descripcion: "Desplegar la guía de comandos y atajos operacionales",
        icon: "i-lucide-help-circle",
        kbds: ["?"],
        onSelect: () => handleOpenShortcuts(),
      },
    ],
  },
]);

defineShortcuts({
  meta_k: {
    usingInput: true,
    handler: () => {
      isPaletteOpen.value = !isPaletteOpen.value;
    },
  },
});

function handlePaletteSelect(item: unknown) {
  if (!item || typeof item !== "object") return;
  isPaletteOpen.value = false;
  searchTerm.value = "";
}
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
            'px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted',
          item: 'group relative w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-mono transition-colors text-text-main hover:bg-surface-accent data-highlighted:bg-surface-accent cursor-pointer select-none',
          itemLabel: 'text-text-main font-medium text-xs',
          itemDescription: 'text-[11px] text-text-muted truncate',
          itemLeadingIcon: 'size-4 text-primary shrink-0',
          itemTrailing: 'ms-auto inline-flex items-center gap-1.5',
          itemTrailingKbds: 'inline-flex items-center shrink-0 gap-1',
          empty: 'py-8 text-center text-xs font-mono text-text-muted',
          viewport: 'max-h-80 overflow-y-auto divide-y divide-border-subtle/40',
        }"
        @update:model-value="handlePaletteSelect"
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
            class="flex items-center justify-between px-3.5 py-2.5 text-[11px] font-mono text-text-muted border-t border-border-subtle/60 bg-surface-card/60"
          >
            <div class="flex items-center gap-3">
              <span class="flex items-center gap-1">
                <UKbd value="↑" size="sm" />
                <UKbd value="↓" size="sm" />
                <span class="text-text-dim text-[10px]">Navegar</span>
              </span>
              <span class="flex items-center gap-1">
                <UKbd value="enter" size="sm" />
                <span class="text-text-dim text-[10px]">Ejecutar</span>
              </span>
              <span class="flex items-center gap-1">
                <UKbd value="esc" size="sm" />
                <span class="text-text-dim text-[10px]">Cerrar</span>
              </span>
            </div>
          </div>
        </template>
      </UCommandPalette>
    </template>
  </UModal>
</template>
