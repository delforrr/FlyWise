<script setup lang="ts">
import { nombreMes } from "~/shared/utils/mesObservado";
import { computed, ref } from "vue";
import { formatearCantidad, formatearFechaHora } from "~/shared/utils/formato";
import type { ConsumoOag } from "../types/oag";

/** Llamadas del mes calendario UTC y su corrección manual (las usadas fuera del sistema). */
const props = defineProps<{ consumo: ConsumoOag; guardando: boolean; error: string }>();
const emit = defineEmits<{ fijar: [usadas: number] }>();

const porcentaje = computed(() =>
  props.consumo.limite > 0 ? Math.min(100, (100 * props.consumo.usadas) / props.consumo.limite) : null,
);
const color = computed(() => {
  const restantes = props.consumo.restantes;
  if (restantes === null) return "primary";
  if (restantes === 0) return "error";
  return restantes < props.consumo.limite / 10 ? "warning" : "primary";
});

const corrigiendo = ref(false);
const usadas = ref<number | undefined>(undefined);
function abrir() {
  usadas.value = props.consumo.usadas;
  corrigiendo.value = true;
}
function guardar() {
  if (usadas.value === undefined || !Number.isInteger(usadas.value) || usadas.value < 0) return;
  emit("fijar", usadas.value);
  corrigiendo.value = false;
}
</script>

<template>
  <section class="space-y-2" aria-labelledby="consumo-oag-titulo">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h3 id="consumo-oag-titulo" class="text-sm font-semibold text-text-main">Cuota de {{ nombreMes(consumo.periodo).toLowerCase() }}</h3>
      <p class="text-sm text-text-muted" data-testid="consumo-oag">
        {{ formatearCantidad(consumo.usadas) }}
        <template v-if="consumo.limite > 0">de {{ formatearCantidad(consumo.limite) }} llamadas · quedan {{ formatearCantidad(consumo.restantes) }}</template>
        <template v-else>llamadas (sin límite configurado)</template>
      </p>
    </div>
    <UProgress v-if="porcentaje !== null" :model-value="porcentaje" :color="color" size="sm" :aria-label="`Cuota usada: ${Math.round(porcentaje)} %`" />
    <p class="text-2xs text-text-muted">Se renueva el {{ formatearFechaHora(consumo.renuevaEn) }} (mes calendario UTC).</p>

    <form v-if="corrigiendo" data-testid="form-consumo" class="flex flex-wrap items-end gap-2" @submit.prevent="guardar">
      <UFormField label="Llamadas usadas este mes" name="usadas" size="sm">
        <UInput v-model.number="usadas" type="number" :min="0" :max="consumo.limite || undefined" size="sm" class="w-32" />
      </UFormField>
      <UButton type="submit" size="sm" :loading="guardando">Guardar</UButton>
      <UButton type="button" size="sm" color="neutral" variant="ghost" @click="corrigiendo = false">Cancelar</UButton>
    </form>
    <UButton v-else icon="i-lucide-pencil" type="button" size="sm" color="neutral" variant="outline" data-testid="corregir-consumo" @click="abrir">
      Corregir llamadas usadas fuera del sistema
    </UButton>
    <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert" />
  </section>
</template>
