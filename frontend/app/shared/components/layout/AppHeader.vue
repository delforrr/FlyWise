<script setup lang="ts">
import { useCountryLocale } from "../../composables/useCountryLocale";
import { usePaletaComandosAbierta } from "../../composables/useEstadoUi";

const { locale } = useCountryLocale();
const languages = [
  { value: "en", label: "EN" },
  { value: "es", label: "ES" },
];
interface Props {
  hasControls?: boolean;
  hasLogin?: boolean;
}

withDefaults(defineProps<Props>(), {
  hasControls: false,
  hasLogin: false,
});

// El panel de resultados y los controles se posicionan bajo el encabezado, sea cual sea su altura.
// UHeader tiene varias raíces: su $el no es un elemento, así que se busca el <header> dentro de un envoltorio.
const envoltorio = useTemplateRef<HTMLElement>("envoltorio");
const elEncabezado = () => envoltorio.value?.querySelector("header") ?? envoltorio.value?.firstElementChild ?? null;
let observador: ResizeObserver | undefined;
function publicarAlto() {
  const caja = elEncabezado()?.getBoundingClientRect();
  if (caja) document.documentElement.style.setProperty("--header-bottom", `${Math.ceil(caja.bottom)}px`);
}
onMounted(() => {
  publicarAlto();
  const elemento = elEncabezado();
  if (elemento) {
    observador = new ResizeObserver(publicarAlto);
    observador.observe(elemento);
  }
  window.addEventListener("resize", publicarAlto);
});
onBeforeUnmount(() => {
  observador?.disconnect();
  window.removeEventListener("resize", publicarAlto);
  document.documentElement.style.removeProperty("--header-bottom");
});

const isPaletteOpen = usePaletaComandosAbierta();
const { isOpen: isGlobalFilterOpen } = useGlobalMap();
</script>

<template>
  <div ref="envoltorio" class="contents">
  <UHeader
    title="FlyWise"
    :toggle="false"
    :ui="{
      root: 'mt-2 sm:mt-4 sticky top-2 sm:top-4 z-50 mx-3 sm:mx-6 rounded-2xl bg-surface-card/95 dark:bg-surface-base/85 backdrop-blur-2xl border border-border-subtle shadow-[0_10px_25px_-5px_rgba(11,28,48,0.08),0_4px_6px_-2px_rgba(11,28,48,0.03)] dark:shadow-2xl transition-all duration-400 h-auto',
      container:
        'w-full max-w-none px-3.5 sm:px-6 py-2 sm:py-2.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-3 gap-y-2',
      left: 'flex-none lg:flex-none flex items-center gap-3',
      center:
        'hidden md:flex order-last basis-full xl:order-none xl:basis-auto xl:flex-1 items-center justify-center xl:px-4 min-w-0',
      right: 'flex-none lg:flex-none flex items-center justify-end gap-2 sm:gap-3',
    }"
  >
    <!-- Logo & Título de Precisión Aeronáutica -->
    <template #title>
      <span class="flex flex-col group">
        <span class="flex flex-row items-center gap-2 sm:gap-2.5">
          <span
            class="font-display font-bold text-xl sm:text-2xl text-text-main tracking-tight group-hover:text-primary transition-colors"
          >
            FlyWise
          </span>
        </span>
        <span
          class="text-2xs font-mono text-text-muted hidden sm:block tracking-tight"
        >
          Volá con Confianza
        </span>
      </span>
    </template>

    <!-- Navs de la página principal -->
    <template #default>
      <FromToDate
        v-if="hasControls"
        class="w-full justify-center"
      />
    </template>

    <!-- Botón de login y controles -->
    <template #right>
      <UButton
        v-if="hasControls"
        icon="i-lucide-list-filter"
        color="neutral"
        variant="ghost"
        class="shrink-0 whitespace-nowrap"
        aria-label="Filtrar mapa"
        title="Filtrar mapa"
        @click="isGlobalFilterOpen = true"
      >
        <span class="hidden 2xl:inline">Filtrar mapa</span>
      </UButton>
      <UButton
        icon="i-lucide-compass"
        to="/destinos"
        variant="ghost"
        color="neutral"
        class="shrink-0 rounded-xl text-xs font-semibold text-text-main hover:text-primary hover:bg-surface-accent"
        aria-label="Destinos"
        label="Destinos"
        :ui="{ label: 'hidden sm:inline' }"
      />
      <UButton
        icon="i-lucide-command"
        variant="ghost"
        color="neutral"
        class="hidden md:flex rounded-xl font-mono text-xs text-text-muted hover:text-text-main hover:bg-surface-accent border border-border-subtle/70 transition-all shrink-0 px-2 sm:px-2.5"
        aria-label="Abrir paleta de comandos"
        title="Buscar comandos (⌘K)"
        @click="isPaletteOpen = true"
      >
        <span class="hidden 2xl:inline-flex items-center gap-0.5">
          <UKbd value="meta" />
          <UKbd value="k" />
        </span>
      </UButton>
      <UTabs
        v-model="locale"
        :items="languages"
        :content="false"
        size="xs"
        role="group"
        aria-label="Idioma de países y mapa"
        class="shrink-0"
      />
      <ThemeToggle />
      <UButton
        v-if="hasLogin"
        icon="i-lucide-user"
        size="md"
        variant="ghost"
        to="/login"
        class="rounded-xl font-semibold text-xs sm:text-sm text-text-main hover:text-primary hover:bg-surface-accent border border-border-subtle dark:border-border-subtle/60 transition-all active:scale-[0.98]"
        aria-label="Acceso administrativo"
        label="Acceso Admin"
        :ui="{ label: 'hidden 2xl:inline' }"
      />
    </template>
  </UHeader>
  </div>

  <CommandPalette />
</template>
