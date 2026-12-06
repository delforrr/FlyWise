<script setup lang="ts">
import { useFiltroPuntualidad } from "~/features/map/composables/useFiltroPuntualidad";
import { nombreMes } from "~/shared/utils/mesObservado";

/**
 * Fecha de viaje, que puede ser futura: el backend la lleva al mismo mes del último año con
 * datos publicados y el mes efectivamente usado se muestra debajo. Vacía, se ve el último mes publicado.
 * `hud` es compacto para la barra; `hero` es la versión destacada de la bienvenida.
 */
const props = withDefaults(defineProps<{ variante?: "hud" | "hero" }>(), { variante: "hud" });

const { filtro, periodoVigente, cargarOpciones } = useFiltroPuntualidad();
onMounted(() => { void cargarOpciones(); });

const idCampo = useId();
const periodoUsado = computed(() => (periodoVigente.value ? nombreMes(periodoVigente.value).toLowerCase() : null));
const leyenda = computed(() => {
  if (!periodoUsado.value) return filtro.value.fecha ? "Sin datos publicados para ese mes" : "Sin datos publicados";
  return filtro.value.fecha ? `Datos de ${periodoUsado.value}` : `Último mes publicado: ${periodoUsado.value}`;
});
</script>

<template>
  <div v-if="props.variante === 'hero'" class="flex flex-col gap-1.5">
    <label :for="idCampo" class="text-xs font-medium text-text-muted">Fecha de viaje</label>
    <UInput
      :id="idCampo" v-model="filtro.fecha" type="date" size="xl" icon="i-lucide-calendar-days"
      min="2000-01-01" max="2100-12-31" class="w-full" aria-describedby="fecha-viaje-leyenda"
      :ui="{ trailing: 'pe-1' }"
    >
      <template v-if="filtro.fecha" #trailing>
        <UButton icon="i-lucide-x" color="neutral" variant="link" size="sm" aria-label="Quitar la fecha" @click="filtro.fecha = ''" />
      </template>
    </UInput>
    <p id="fecha-viaje-leyenda" class="text-xs text-text-muted" aria-live="polite">{{ leyenda }}</p>
  </div>
  <div v-else class="flex shrink-0 items-center gap-1.5" :title="leyenda">
    <UInput
      v-model="filtro.fecha" type="date" size="xs" icon="i-lucide-calendar-days"
      min="2000-01-01" max="2100-12-31" aria-label="Fecha de viaje" :aria-description="leyenda"
    />
    <span class="hidden whitespace-nowrap text-xs capitalize text-text-muted xl:inline" aria-live="polite">{{ periodoUsado ?? "Sin datos" }}</span>
    <UButton v-if="filtro.fecha" icon="i-lucide-x" color="neutral" variant="ghost" size="xs" aria-label="Quitar la fecha" @click="filtro.fecha = ''" />
  </div>
</template>
