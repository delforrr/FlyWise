<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import SelectorAeropuerto from "../pickers/SelectorAeropuerto.vue";
import SelectorMes from "./SelectorMes.vue";
import { useOpcionesCargaVuelos } from "../../composables/useOpcionesCargaVuelos";
import type { SolicitudCargaVuelos } from "../../services/cargasVuelos";

/** `mensual` carga un mes completo (BTS); `tramo`, un origen y destino (OAG). */
const props = defineProps<{ alcance: "mensual" | "tramo" }>();
const emit = defineEmits<{ cerrar: []; iniciar: [solicitud: SolicitudCargaVuelos] }>();
const { opciones, error: errorOpciones, cargarOpciones } = useOpcionesCargaVuelos();
const elegido = ref("");
/** Sin elegir, la carga mensual usa el último mes que publicó su fuente; la de tramo, el último cerrado. */
const mes = computed({
  get: () => {
    if (elegido.value || !opciones.value) return elegido.value;
    const { ultimoMesCerrado, ultimoMesMensual } = opciones.value;
    return props.alcance === "mensual" ? ultimoMesMensual ?? ultimoMesCerrado : ultimoMesCerrado;
  },
  set: (valor: string) => { elegido.value = valor; },
});
const origenId = ref<string | null>(null);
const destinoId = ref<string | null>(null);
const errorTramo = ref("");
const error = computed(() => errorTramo.value || errorOpciones.value);

function ejecutar() {
  if (!opciones.value) return;
  const periodo = mes.value;
  if (props.alcance === "mensual") {
    emit("iniciar", { alcance: "mensual", periodo });
    return;
  }
  if (!origenId.value || !destinoId.value || origenId.value === destinoId.value) {
    errorTramo.value = "Seleccioná dos aeropuertos distintos.";
    return;
  }
  emit("iniciar", { alcance: "tramo", periodo, origenId: origenId.value, destinoId: destinoId.value });
}

onMounted(cargarOpciones);
</script>

<template>
  <UModal :open="true" :title="alcance === 'mensual' ? 'Cargar un mes de BTS' : 'Cargar un tramo de OAG'" @update:open="open => { if (!open) emit('cerrar') }">
    <template #body>
      <form v-if="opciones" aria-label="Cargar vuelos y puntualidad" class="space-y-4" @submit.prevent="ejecutar">
        <p v-if="alcance === 'mensual'" class="text-sm text-text-muted">{{ opciones.coberturaMensual }}</p>
        <div v-if="alcance === 'tramo'" class="grid gap-4 sm:grid-cols-2">
          <UFormField label="Origen" required>
            <SelectorAeropuerto v-model="origenId" label="Origen de la carga" />
          </UFormField>
          <UFormField label="Destino" required>
            <SelectorAeropuerto v-model="destinoId" label="Destino de la carga" />
          </UFormField>
        </div>
        <UFormField label="Mes" required>
          <SelectorMes v-model="mes" :max="opciones.ultimoMesCerrado" label="Mes de la carga" />
        </UFormField>
        <div class="flex flex-wrap gap-2">
          <UButton type="submit">Iniciar carga</UButton>
          <UButton type="button" color="neutral" variant="outline" @click="emit('cerrar')">Cancelar</UButton>
        </div>
      </form>
      <p v-if="error" role="alert" class="mt-3 text-error">{{ error }}</p>
    </template>
  </UModal>
</template>
