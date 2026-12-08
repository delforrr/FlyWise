<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import SelectorAeropuerto from "../pickers/SelectorAeropuerto.vue";
import { useOpcionesCargaVuelos } from "../../composables/useOpcionesCargaVuelos";
import type { SolicitudCargaVuelos } from "../../services/cargasVuelos";

/** `mensual` carga un mes completo (BTS); `tramo`, un origen y destino (OAG). */
const props = defineProps<{ alcance: "mensual" | "tramo" }>();
const emit = defineEmits<{ cerrar: []; iniciar: [solicitud: SolicitudCargaVuelos] }>();
const { opciones, error: errorOpciones, cargarOpciones } = useOpcionesCargaVuelos();
const fecha = ref("");
/** La fecha elegible termina el último día del último mes cerrado. */
const fechaMaxima = computed(() => {
  if (!opciones.value) return;
  const finDeMes = new Date(`${opciones.value.ultimoMesCerrado}-01T00:00:00Z`);
  finDeMes.setUTCMonth(finDeMes.getUTCMonth() + 1, 0);
  return finDeMes.toISOString().slice(0, 10);
});
/** Sin fecha, la carga mensual usa el último mes que publicó su fuente; la de tramo, el último cerrado. */
const mesPorDefecto = computed(() => {
  if (!opciones.value) return "";
  const { ultimoMesCerrado, ultimoMesMensual } = opciones.value;
  return props.alcance === "mensual" ? ultimoMesMensual ?? ultimoMesCerrado : ultimoMesCerrado;
});
const origenId = ref<string | null>(null);
const destinoId = ref<string | null>(null);
const errorTramo = ref("");
const error = computed(() => errorTramo.value || errorOpciones.value);

function ejecutar() {
  if (!opciones.value) return;
  const periodo = fecha.value.slice(0, 7) || undefined;
  if (props.alcance === "mensual") {
    emit("iniciar", { alcance: "mensual", ...(periodo && { periodo }) });
    return;
  }
  if (!origenId.value || !destinoId.value || origenId.value === destinoId.value) {
    errorTramo.value = "Seleccioná dos aeropuertos distintos.";
    return;
  }
  emit("iniciar", { alcance: "tramo", ...(periodo && { periodo }), origenId: origenId.value, destinoId: destinoId.value });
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
        <UFormField
          label="Fecha"
          orientation="horizontal"
          :ui="{ root: 'items-center gap-4' }"
          :description="`Se usa el mes y el año de la fecha elegida. Vacío usa ${alcance === 'mensual' ? 'el último mes publicado' : 'el último mes cerrado'} (${mesPorDefecto}).`"
        >
          <UInput v-model="fecha" type="date" aria-label="Fecha de la carga" :max="fechaMaxima" />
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
