<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from "vue";
import SelectorCatalogo from "~/features/catalogos/components/SelectorCatalogo.vue";
import EtlCambiosFuente from "~/features/etl-monitoring/components/EtlCambiosFuente.vue";
import type { PoblacionOperacion, ProcesoEtl, TriggerSyncOptions } from "~/features/etl-monitoring/types/etl";
import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import { API_CARGA_VUELOS, type SolicitudCargaVuelos } from "../composables/useCargaVuelos";

const props = defineProps<{ servicio?: ProcesoEtl }>();
const emit = defineEmits<{ cerrar: []; iniciar: [solicitud: SolicitudCargaVuelos]; sincronizar: [opciones: TriggerSyncOptions] }>();
const autorizadas = ref<PoblacionOperacion[]>([]);
const tramosConfigurados = computed(() => {
  const operacion = props.servicio?.operacion;
  return operacion?.tramos?.length ?? Number(!!operacion?.origenId && !!operacion.destinoId);
});
const request = useBackendRequest({ notificarError: false });
const opciones = ref<{ ultimoMesCerrado: string; coberturaMensual: string }>();
const alcance = ref<"mensual" | "tramo">("tramo");
const fecha = ref("");
const fechaMaxima = computed(() => {
  if (!opciones.value) return;
  const finDeMes = new Date(`${opciones.value.ultimoMesCerrado}-01T00:00:00Z`);
  finDeMes.setUTCMonth(finDeMes.getUTCMonth() + 1, 0);
  return finDeMes.toISOString().slice(0, 10);
});
const origenId = ref<string | null>(null);
const destinoId = ref<string | null>(null);
const error = ref("");
const vigente = new AbortController();
onScopeDispose(() => vigente.abort());

function ejecutar() {
  const servicio = props.servicio;
  if (servicio) {
    if (!servicio.operacion || servicio.pausado || servicio.estado === "running") return;
    emit("sincronizar", {
      procesoId: servicio.id,
      ...(autorizadas.value.length && { autorizarCambioFuente: autorizadas.value }),
    });
    return;
  }
  if (!opciones.value) return;
  const periodo = fecha.value.slice(0, 7) || undefined;
  if (alcance.value === "mensual") {
    emit("iniciar", { alcance: "mensual", ...(periodo && { periodo }) });
    return;
  }
  if (!origenId.value || !destinoId.value || origenId.value === destinoId.value) {
    error.value = "Seleccioná dos aeropuertos distintos.";
    return;
  }
  emit("iniciar", { alcance: "tramo", ...(periodo && { periodo }), origenId: origenId.value, destinoId: destinoId.value });
}

onMounted(async () => {
  if (props.servicio) return;
  try {
    opciones.value = await request<NonNullable<typeof opciones.value>>(API_CARGA_VUELOS, { signal: vigente.signal });
  } catch {
    if (!vigente.signal.aborted) error.value = "No pudimos consultar las opciones de carga.";
  }
});
</script>

<template>
  <UModal :open="true" :title="servicio ? `Cargar vuelos y puntualidad · ${servicio.nombre}` : 'Cargar vuelos y puntualidad'" @update:open="open => { if (!open) emit('cerrar') }">
    <template #body>
      <form v-if="servicio || opciones" aria-label="Cargar vuelos y puntualidad" class="space-y-4" @submit.prevent="ejecutar">
        <template v-if="servicio?.operacion">
          <UFormField label="Alcance">
            <p class="text-sm">Por tramo · {{ tramosConfigurados }} configurados</p>
          </UFormField>
          <UFormField label="Mes configurado">
            <p class="text-sm">{{ servicio.operacion.periodo || "Sin período configurado" }}</p>
          </UFormField>
          <EtlCambiosFuente v-model="autorizadas" :proceso-id="servicio.id" :proveedor="servicio.operacion.proveedor" />
        </template>
        <template v-else-if="opciones">
          <UFormField label="Alcance">
            <USelect v-model="alcance" class="w-full" :items="[
              { label: 'Por tramo', value: 'tramo' },
              { label: opciones.coberturaMensual, value: 'mensual' },
            ]" />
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
        </template>
        <div class="flex flex-wrap gap-2">
          <UButton type="submit" :disabled="!!servicio && (!servicio.operacion || servicio.pausado || servicio.estado === 'running')">Iniciar carga</UButton>
          <UButton type="button" color="neutral" variant="outline" @click="emit('cerrar')">Cancelar</UButton>
        </div>
      </form>
      <p v-if="error" role="alert" class="mt-3 text-error">{{ error }}</p>
    </template>
  </UModal>
</template>
