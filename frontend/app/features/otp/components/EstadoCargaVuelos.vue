<script setup lang="ts">
import type { EstadoCargaVuelos } from "../composables/useCargaVuelos";

const props = defineProps<{ estado: EstadoCargaVuelos; consultando: boolean; enMonitoreo?: boolean }>();
const emit = defineEmits<{ consultar: [] }>();
const titulos = {
  iniciando: "Iniciando carga de vuelos",
  pending: "Carga de vuelos en cola",
  running: "Carga de vuelos en curso",
  ready: "Publicando la carga de vuelos",
  completed: "Carga de vuelos completada",
  failed: "La carga de vuelos falló",
  error: "No se pudo actualizar la carga de vuelos",
};
const periodo = computed(() => "periodo" in props.estado ? props.estado.periodo : undefined);
const fallo = computed(() => props.estado.fase === "failed" || props.estado.fase === "error");
const descripcion = computed(() => {
  const estado = props.estado;
  if (estado.fase === "error" || estado.fase === "failed") return estado.mensajeError ?? undefined;
  if (estado.fase === "completed")
    return estado.filasProcesadas ? `${estado.filasProcesadas} operaciones procesadas.` : "Sin cobertura nueva.";
  return undefined;
});
</script>

<template>
  <UAlert
    :role="fallo ? 'alert' : 'status'"
    variant="subtle"
    :color="fallo ? 'error' : estado.fase === 'completed' ? 'success' : 'info'"
    :title="periodo ? `${titulos[estado.fase]} · ${periodo}` : estado.fase === 'error' ? 'No se pudo iniciar la carga de vuelos' : titulos[estado.fase]"
    :description="descripcion"
  >
    <template #actions>
      <UButton
        v-if="estado.fase === 'error' && periodo"
        color="neutral"
        variant="outline"
        :loading="consultando"
        @click="emit('consultar')"
      >
        Consultar estado
      </UButton>
      <UButton to="/admin#actividad-reciente" color="neutral" variant="link">
        {{ enMonitoreo ? "Ver actividad reciente" : "Ver en Monitoreo" }}
      </UButton>
    </template>
  </UAlert>
</template>
