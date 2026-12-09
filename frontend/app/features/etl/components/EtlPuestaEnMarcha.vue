<script setup lang="ts">
import { formatearCantidad } from "~/shared/utils/formato";
import type { TargetEntity } from "../types/etl";
import type { TotalesSistema } from "../types/monitoreo";
import { ORDEN_CARGA } from "../utils/ordenCarga";
import { PRESENTACION_ENTIDAD } from "../utils/entidadEtl";

/** Guía de la primera carga: desaparece cuando los cuatro catálogos tienen datos. */
const props = defineProps<{
  totales: TotalesSistema | null;
  /** Catálogos con una carga en curso o en cola. */
  cargando?: TargetEntity[];
}>();
const emit = defineEmits<{ iniciar: [entidad: TargetEntity] }>();

const pasos = computed(() => ORDEN_CARGA.map((entidad) => ({
  entidad,
  etiqueta: PRESENTACION_ENTIDAD[entidad].etiqueta,
  cantidad: props.totales?.[entidad as "paises" | "aeropuertos" | "aerolineas" | "rutas"] ?? 0,
})));
const siguiente = computed(() => pasos.value.find((paso) => !paso.cantidad)?.entidad);
</script>

<template>
  <UCard v-if="totales && siguiente" variant="subtle">
    <h2 class="text-lg font-semibold">Puesta en marcha</h2>
    <p class="mt-1 text-sm text-text-muted">Cargá los datos en este orden: cada paso necesita los anteriores.</p>
    <ol class="mt-3 grid gap-2 sm:grid-cols-4">
      <li
        v-for="(paso, indice) in pasos" :key="paso.entidad"
        class="rounded-lg border p-3 text-sm"
        :class="paso.entidad === siguiente ? 'border-primary' : 'border-border-subtle'"
        :aria-current="paso.entidad === siguiente ? 'step' : undefined">
        <p class="flex items-center gap-1.5 font-semibold">
          <UIcon :name="paso.cantidad ? 'i-lucide-circle-check' : 'i-lucide-circle'" :class="paso.cantidad ? 'text-success' : 'text-text-muted'" />
          {{ indice + 1 }}. {{ paso.etiqueta }}
        </p>
        <p class="text-text-muted tabular-nums">{{ paso.cantidad ? `${formatearCantidad(paso.cantidad)} cargados` : "Sin datos" }}</p>
        <!-- Solo se puede iniciar el paso que sigue: los demás dependen de él o ya tienen datos. -->
        <UButton
          v-if="!paso.cantidad"
          size="xs" class="mt-2" icon="i-lucide-play"
          :disabled="paso.entidad !== siguiente || !!cargando?.length"
          :loading="cargando?.includes(paso.entidad)"
          :aria-label="`Iniciar carga de ${paso.etiqueta}`"
          @click="emit('iniciar', paso.entidad)">
          {{ cargando?.includes(paso.entidad) ? "Cargando…" : "Iniciar" }}
        </UButton>
      </li>
    </ol>
    <UButton to="/admin/servicios" class="mt-3" size="sm" color="neutral" variant="outline">Ir a Fuentes de datos</UButton>
  </UCard>
</template>
