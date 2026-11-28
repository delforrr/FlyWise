<script setup lang="ts">
import { useFiltroPuntualidad } from "~/features/flight-map/composables/useFiltroPuntualidad";

/**
 * Selector de mes observado: un calendario de meses limitado a los publicados.
 * `hud` es compacto para la barra; `hero` es la versión destacada de la bienvenida.
 */
const props = withDefaults(defineProps<{ variante?: "hud" | "hero" }>(), { variante: "hud" });

const { filtro, periodoVigente, opciones, cargarOpciones } = useFiltroPuntualidad();
onMounted(() => { void cargarOpciones(); });

const nombresMes = new Intl.DateTimeFormat("es-AR", { month: "short", timeZone: "UTC" });
const nombreMesLargo = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
const disponibles = computed(() => new Set(opciones.value?.periodos ?? []));
const sinMeses = computed(() => !disponibles.value.size);
const mesActivo = computed(() => filtro.value.periodo || periodoVigente.value || "");
const etiqueta = computed(() => {
  if (!mesActivo.value) return "Sin datos";
  const texto = nombreMesLargo.format(new Date(`${mesActivo.value}-01T00:00:00Z`));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
});
const esUltimo = computed(() => !filtro.value.periodo);

const anioVista = ref(new Date().getUTCFullYear());
watch(mesActivo, (mes) => { if (mes) anioVista.value = Number(mes.slice(0, 4)); }, { immediate: true });
const anios = computed(() => [...new Set([...disponibles.value].map((mes) => Number(mes.slice(0, 4))))].sort());
const puedeAnterior = computed(() => anios.value.some((anio) => anio < anioVista.value));
const puedeSiguiente = computed(() => anios.value.some((anio) => anio > anioVista.value));
const meses = computed(() => Array.from({ length: 12 }, (_, indice) => {
  const valor = `${anioVista.value}-${String(indice + 1).padStart(2, "0")}`;
  return {
    valor,
    nombre: nombresMes.format(new Date(`${valor}-01T00:00:00Z`)).replace(".", ""),
    disponible: disponibles.value.has(valor),
  };
}));
const abierto = ref(false);
function elegir(valor: string) {
  filtro.value.periodo = valor;
  abierto.value = false;
}
function usarUltimo() {
  filtro.value.periodo = "";
  abierto.value = false;
}
</script>

<template>
  <UPopover v-model:open="abierto" :content="{ side: 'bottom', align: 'end', sideOffset: 10 }">
    <button
      v-if="props.variante === 'hero'"
      type="button"
      aria-label="Mes observado"
      :disabled="sinMeses"
      class="group relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border border-primary/40 bg-linear-to-r from-secondary/15 via-primary/10 to-transparent p-4 text-left shadow-lg shadow-primary/10 transition hover:border-primary hover:shadow-primary/25 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
    >
      <span class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-secondary to-primary text-white shadow-md">
        <UIcon name="i-lucide-calendar-days" class="size-6" aria-hidden="true" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-text-muted">Mes observado</span>
        <span class="block truncate font-display text-xl font-bold text-text-main sm:text-2xl">{{ etiqueta }}</span>
        <span class="block text-xs text-text-muted">{{ esUltimo ? "Último mes publicado" : "Mes elegido" }}</span>
      </span>
      <UIcon name="i-lucide-chevron-down" class="size-5 shrink-0 text-primary transition group-data-[state=open]:rotate-180" aria-hidden="true" />
    </button>
    <button
      v-else
      type="button"
      aria-label="Mes observado"
      :title="`Mes observado: ${etiqueta}`"
      :disabled="sinMeses"
      class="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs text-text-muted transition hover:bg-surface-accent hover:text-text-main focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60 sm:h-9"
    >
      <UIcon name="i-lucide-calendar-days" class="size-4 shrink-0 text-primary" aria-hidden="true" />
      <span class="hidden font-mono md:inline">{{ mesActivo || "—" }}</span>
      <UIcon name="i-lucide-chevron-down" class="hidden size-3.5 md:block" aria-hidden="true" />
    </button>

    <template #content>
      <section class="w-72 max-w-[calc(100vw-2rem)] space-y-3 p-3" aria-label="Elegir mes observado">
        <header class="flex items-center justify-between">
          <UButton icon="i-lucide-chevron-left" color="neutral" variant="ghost" size="sm" aria-label="Año anterior"
            :disabled="!puedeAnterior" @click="anioVista--" />
          <span class="font-semibold tabular-nums" aria-live="polite">{{ anioVista }}</span>
          <UButton icon="i-lucide-chevron-right" color="neutral" variant="ghost" size="sm" aria-label="Año siguiente"
            :disabled="!puedeSiguiente" @click="anioVista++" />
        </header>
        <div class="grid grid-cols-3 gap-1.5" role="group" aria-label="Meses">
          <UButton
            v-for="mes in meses"
            :key="mes.valor"
            :label="mes.nombre"
            size="md"
            class="justify-center capitalize"
            :color="mesActivo === mes.valor ? 'primary' : 'neutral'"
            :variant="mesActivo === mes.valor ? 'solid' : 'ghost'"
            :disabled="!mes.disponible"
            :aria-pressed="mesActivo === mes.valor"
            :aria-label="`${mes.nombre} ${anioVista}`"
            @click="elegir(mes.valor)"
          />
        </div>
        <UButton block color="neutral" variant="soft" size="sm" icon="i-lucide-history" label="Último publicado"
          :disabled="esUltimo" @click="usarUltimo" />
      </section>
    </template>
  </UPopover>
</template>
