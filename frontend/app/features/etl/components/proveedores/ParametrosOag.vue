<script setup lang="ts">
import SelectorAeropuerto from "~/shared/components/pickers/SelectorAeropuerto.vue";
import { useAeropuertosConocidos } from "../../composables/useAeropuertosConocidos";
import WizardCampoError from "~/shared/components/servicio/WizardCampoError.vue";
import CampoPeriodo from "./CampoPeriodo.vue";

export interface TramoOag {
  id: number;
  origenId?: string;
  destinoId?: string;
}
export interface ParametrosOag {
  periodo: string;
  tramos: TramoOag[];
}

const MAXIMO_TRAMOS = 20;
const parametros = defineModel<ParametrosOag>({ required: true });
defineProps<{ errores: Record<string, string> }>();

const { conocidos, precargar } = useAeropuertosConocidos();
precargar(parametros.value.tramos.flatMap(({ origenId, destinoId }) => [origenId, destinoId]));

let siguiente = Math.max(0, ...parametros.value.tramos.map(({ id }) => id + 1));
const agregar = () => parametros.value.tramos.push({ id: siguiente++ });
</script>

<template>
  <div class="space-y-4">
    <CampoPeriodo v-model="parametros.periodo" :error="errores.periodo" />
    <fieldset v-for="(tramo, indice) in parametros.tramos" :key="tramo.id" class="grid gap-3 sm:grid-cols-2">
      <legend class="mb-1 font-semibold text-text-main">Tramo {{ indice + 1 }}</legend>
      <div>
        <span class="mb-1 block text-2xs font-semibold text-text-muted">Origen *</span>
        <SelectorAeropuerto v-model="tramo.origenId" :conocidos="conocidos" placeholder="Seleccioná el origen" :label="`Origen del tramo ${indice + 1}`" />
      </div>
      <div>
        <span class="mb-1 block text-2xs font-semibold text-text-muted">Destino *</span>
        <SelectorAeropuerto v-model="tramo.destinoId" :conocidos="conocidos" placeholder="Seleccioná el destino" :label="`Destino del tramo ${indice + 1}`" />
      </div>
      <UButton
        v-if="parametros.tramos.length > 1"
        type="button"
        size="sm"
        color="error"
        variant="ghost"
        class="justify-self-start"
        @click="parametros.tramos.splice(indice, 1)"
      >
        Quitar tramo {{ indice + 1 }}
      </UButton>
    </fieldset>
    <WizardCampoError :mensaje="errores.tramos ?? ''" />
    <UButton type="button" variant="outline" color="neutral" size="sm" icon="i-lucide-plus" :disabled="parametros.tramos.length >= MAXIMO_TRAMOS" @click="agregar">
      Agregar tramo
    </UButton>
  </div>
</template>
