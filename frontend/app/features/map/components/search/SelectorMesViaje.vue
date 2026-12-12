<script setup lang="ts">
import { useFiltroPuntualidad } from "~/features/map/composables/useFiltroPuntualidad";
import SelectorMesPopover from "~/shared/components/ui/SelectorMesPopover.vue";
import { nombreMes } from "~/shared/utils/mesObservado";

/**
 * Mes del viaje, que puede ser futuro: el backend lo lleva al mismo mes del último año con
 * datos publicados y el mes efectivamente usado se muestra al lado. Vacío, se ve el último publicado.
 * `hud` es compacto para la barra; `hero` es la versión destacada de la bienvenida.
 */
const props = withDefaults(defineProps<{ variante?: "hud" | "hero" }>(), { variante: "hud" });

const { filtro, periodoVigente, opciones, cargarOpciones } = useFiltroPuntualidad();
const idCampo = useId();
onMounted(() => { void cargarOpciones(); });

/** La API recibe una fecha de viaje; como los datos son mensuales, va el día 1. */
const mes = computed({
  get: () => filtro.value.fecha.slice(0, 7),
  set: (valor: string) => { filtro.value.fecha = valor ? `${valor}-01` : ""; },
});
const anio = new Date().getFullYear();
const mesElegido = computed(() => (mes.value ? nombreMes(mes.value) : "Elegir mes"));

/** Meses del año con alguna publicación: son los que van a mostrar datos. */
const conDatos = computed(() => new Set((opciones.value?.publicados ?? []).map((periodo) => periodo.slice(5))));
const marcados = computed(() => new Set(
  [anio - 1, anio, anio + 1, anio + 2].flatMap((a) => [...conDatos.value].map((m) => `${a}-${m}`)),
));
const describir = (valor: string) => (conDatos.value.has(valor.slice(5)) ? "con datos" : "sin datos publicados");

/**
 * Fuera del mapa (bienvenida) todavía no hubo lectura: sin mes elegido, el último publicado lo dicen
 * las opciones. Así no se afirma «Sin datos publicados» al lado del promedio de ese mismo mes.
 */
const periodoMostrado = computed(() => periodoVigente.value ?? (mes.value ? null : opciones.value?.periodoInicial ?? null));
const periodoUsado = computed(() => (periodoMostrado.value ? nombreMes(periodoMostrado.value).toLowerCase() : null));
const leyenda = computed(() => {
  if (!periodoUsado.value) return mes.value ? "Sin datos publicados para ese mes" : "Sin datos publicados";
  return mes.value ? `Datos de ${periodoUsado.value}` : `Último mes publicado: ${periodoUsado.value}`;
});
const calendario = computed(() => ({
  minAnio: anio - 1, maxAnio: anio + 2, habilitado: () => true,
  marcados: marcados.value, describir, etiqueta: "Mes del viaje",
}));
</script>

<template>
  <div v-if="props.variante === 'hero'" class="flex flex-col gap-1.5 sm:gap-2 w-full min-w-0">
    <div class="flex items-center px-1">
      <label
        :for="idCampo"
        class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-mono text-2xs sm:text-xs font-semibold uppercase tracking-wider bg-primary/10 text-primary border border-primary/25"
      >
        <UIcon name="i-lucide-calendar-days" class="size-3.5 shrink-0" />
        <span>Mes del viaje</span>
      </label>
    </div>
    <div
      class="relative flex items-center gap-2.5 sm:gap-3.5 rounded-xl border border-border-subtle bg-surface-card/90 dark:bg-surface-card/75 backdrop-blur-md shadow-xs p-3 sm:p-4 md:p-5 transition-all duration-200 hover:border-primary/50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/40"
    >
      <div
        class="flex items-center justify-center shrink-0 size-11 sm:size-13 md:size-14 rounded-xl bg-surface-accent/60 border border-border-subtle/60 text-text-muted"
        aria-hidden="true"
      >
        <UIcon name="i-lucide-calendar-days" class="size-4 sm:size-5 opacity-60" />
      </div>
      <div class="flex flex-col flex-1 min-w-0">
        <div class="flex items-center gap-1">
          <SelectorMesPopover v-model="mes" v-bind="calendario">
            <UButton
              :id="idCampo" color="neutral" variant="ghost" size="xl" trailing-icon="i-lucide-chevron-down"
              class="flex-1 justify-between ps-1 sm:ps-2.5 text-sm sm:text-base font-semibold" aria-describedby="fecha-viaje-leyenda"
            >
              {{ mesElegido }}
            </UButton>
          </SelectorMesPopover>
          <UButton
            v-if="mes" icon="i-lucide-x" color="neutral" variant="link" size="sm"
            class="text-text-muted hover:text-text-main" aria-label="Quitar el mes" @click="mes = ''"
          />
        </div>
        <p
          id="fecha-viaje-leyenda"
          class="text-2xs sm:text-xs text-text-muted px-1 sm:px-2.5 pt-0.5 truncate flex items-center gap-1.5 font-mono"
          aria-live="polite"
        >
          <UIcon name="i-lucide-info" class="size-3 text-text-dim shrink-0" />
          <span class="truncate">{{ leyenda }}</span>
        </p>
      </div>
    </div>
  </div>
  <div v-else class="flex shrink-0 items-center gap-1.5" :title="leyenda">
    <div
      class="group flex items-center gap-1.5 rounded-xl border border-border-subtle bg-surface-card/80 px-2 py-0.5 shadow-2xs transition-all duration-200 hover:border-primary/50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/40"
    >
      <SelectorMesPopover v-model="mes" v-bind="calendario">
        <UButton
          color="neutral" variant="ghost" size="xs" icon="i-lucide-calendar-days"
          class="font-mono font-semibold text-xs sm:text-sm" aria-label="Mes del viaje" :aria-description="leyenda"
        >
          {{ mesElegido }}
        </UButton>
      </SelectorMesPopover>
      <span
        class="hidden whitespace-nowrap rounded-md border border-primary/25 bg-primary/10 px-1.5 py-0.5 font-mono text-2xs font-semibold text-primary xl:inline"
        aria-live="polite"
      >{{ periodoUsado ? `Datos de ${periodoUsado}` : "Sin datos" }}</span>
    </div>
    <UButton
      v-if="mes" icon="i-lucide-x" color="neutral" variant="ghost" size="xs"
      class="rounded-full text-text-muted hover:bg-surface-accent hover:text-text-main"
      aria-label="Quitar el mes" @click="mes = ''"
    />
  </div>
</template>
