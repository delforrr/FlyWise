<script setup lang="ts">
import { useFiltroPuntualidad } from "~/features/flight-map/composables/useFiltroPuntualidad";
import { nombreMes, nombreMesCorto } from "~/shared/utils/mesObservado";
import CalendarioMeses from "~/shared/components/ui/CalendarioMeses.vue";

/**
 * Selector de mes observado: un calendario limitado a los doce meses cerrados que acepta el backend;
 * un punto marca los meses con puntualidad publicada.
 * `hud` es compacto para la barra; `hero` es la versión destacada de la bienvenida.
 */
const props = withDefaults(defineProps<{ variante?: "hud" | "hero" }>(), { variante: "hud" });

const { filtro, periodoVigente, opciones, cargarOpciones } = useFiltroPuntualidad();
onMounted(() => { void cargarOpciones(); });

const disponibles = computed(() => new Set(opciones.value?.periodos ?? []));
const publicados = computed(() => new Set(opciones.value?.publicados ?? []));
const sinMeses = computed(() => !disponibles.value.size);
const mesActivo = computed(() => filtro.value.periodo || periodoVigente.value || "");
const etiqueta = computed(() => (mesActivo.value ? nombreMes(mesActivo.value) : "Sin datos"));
const etiquetaCorta = computed(() =>
  mesActivo.value ? `${nombreMesCorto(mesActivo.value)} ${mesActivo.value.slice(0, 4)}` : "Sin datos",
);
const esUltimo = computed(() => !filtro.value.periodo);

/** Años navegables de la ventana; sin opciones todavía, solo el año en curso. */
const rangoAnios = computed(() => {
  const anios = [...disponibles.value].map((mes) => Number(mes.slice(0, 4)));
  const actual = new Date().getUTCFullYear();
  return anios.length ? { min: Math.min(...anios), max: Math.max(...anios) } : { min: actual, max: actual };
});
const describir = (mes: string, disponible: boolean) =>
  !disponible ? "fuera de los doce meses cerrados" : publicados.value.has(mes) ? "con puntualidad publicada" : "sin puntualidad publicada";
const abierto = ref(false);
/** Solo se eligen meses de la ventana que acepta el backend; el calendario ya filtra los demás. */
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
        <span class="block text-xs font-medium text-text-muted">Mes observado</span>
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
      <span class="hidden whitespace-nowrap capitalize md:inline">{{ etiquetaCorta }}</span>
      <UIcon name="i-lucide-chevron-down" class="hidden size-3.5 md:block" aria-hidden="true" />
    </button>

    <template #content>
      <section class="w-72 max-w-[calc(100vw-2rem)] space-y-3 p-3" aria-label="Elegir mes observado">
        <CalendarioMeses
          :model-value="mesActivo"
          :min-anio="rangoAnios.min"
          :max-anio="rangoAnios.max"
          :habilitado="(mes) => disponibles.has(mes)"
          :marcados="publicados"
          :describir="describir"
          @update:model-value="elegir"
        />
        <p class="flex items-center gap-1.5 text-xs text-text-muted">
          <span class="size-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
          Con puntualidad publicada en alguna conexión. En los demás, el mapa se ve en gris.
        </p>
        <UButton block color="neutral" variant="soft" size="sm" icon="i-lucide-history" label="Último publicado"
          :disabled="esUltimo" @click="usarUltimo" />
      </section>
    </template>
  </UPopover>
</template>
