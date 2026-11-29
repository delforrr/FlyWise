<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import SelectorCatalogo from "~/features/catalogos/components/SelectorCatalogo.vue";
import { useOpcionesCargaVuelos, type SolicitudCargaVuelos } from "../composables/useCargaVuelos";

const emit = defineEmits<{ cerrar: []; iniciar: [solicitud: SolicitudCargaVuelos] }>();
const { opciones, error: errorOpciones, cargarOpciones } = useOpcionesCargaVuelos();
const alcance = ref<"mensual" | "tramo">("tramo");
const fecha = ref("");
/** La fecha elegible termina el último día del último mes cerrado. */
const fechaMaxima = computed(() => {
  if (!opciones.value) return;
  const finDeMes = new Date(`${opciones.value.ultimoMesCerrado}-01T00:00:00Z`);
  finDeMes.setUTCMonth(finDeMes.getUTCMonth() + 1, 0);
  return finDeMes.toISOString().slice(0, 10);
});
const origenId = ref<string | null>(null);
const destinoId = ref<string | null>(null);
const errorTramo = ref("");
const error = computed(() => errorTramo.value || errorOpciones.value);

function ejecutar() {
  if (!opciones.value) return;
  const periodo = fecha.value.slice(0, 7) || undefined;
  if (alcance.value === "mensual") {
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
  <UModal :open="true" title="Cargar vuelos y puntualidad" @update:open="open => { if (!open) emit('cerrar') }">
    <template #body>
      <form v-if="opciones" aria-label="Cargar vuelos y puntualidad" class="space-y-4" @submit.prevent="ejecutar">
        <UFormField label="Alcance">
          <USelect
            v-model="alcance"
            class="w-full"
            :items="[
              { label: 'Por tramo', value: 'tramo' },
              { label: opciones.coberturaMensual, value: 'mensual' },
            ]"
          />
        </UFormField>
        <div v-if="alcance === 'tramo'" class="grid gap-4 sm:grid-cols-2">
          <UFormField label="Origen" required>
            <SelectorCatalogo v-model="origenId" recurso="aeropuertos" label="Origen de la carga" />
          </UFormField>
          <UFormField label="Destino" required>
            <SelectorCatalogo v-model="destinoId" recurso="aeropuertos" label="Destino de la carga" />
          </UFormField>
        </div>
        <UFormField label="Fecha" :description="`Se usa el mes y el año de la fecha elegida. Vacío usa el último mes cerrado (${opciones.ultimoMesCerrado}).`">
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
