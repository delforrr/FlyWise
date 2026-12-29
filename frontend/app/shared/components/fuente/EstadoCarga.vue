<script setup lang="ts">
import { computed } from "vue";
import { nombreMes } from "../../utils/mesObservado";
import type { CargaFuente } from "../../types/fuente";
import { cargaEnCurso, presentarCarga } from "../../utils/presentacionCarga";

/** Cómo terminó (o cómo va) la última carga y qué hacer al respecto. `verHistorial` ofrece ir a su detalle. */
const props = defineProps<{ carga: CargaFuente; guardando?: boolean; verHistorial?: boolean; reanudaEn?: string | null; ritmo?: string | null }>();
const emit = defineEmits<{ reintentar: [id: string]; historial: [] }>();
/** Una carga en curso se sigue en el historial y una fallida se diagnostica ahí: el botón dice cuál de las dos. */
const enCurso = computed(() => cargaEnCurso(props.carga));
const conDetalle = computed(() => props.verHistorial && (enCurso.value || props.carga.estado === "failed"));

const vista = computed(() => presentarCarga(props.carga, props.reanudaEn));
/** Esperando la cuota no avanza: sin barra, que sugeriría trabajo en marcha. */
const enEspera = computed(() => enCurso.value && !!props.reanudaEn);
const detalle = computed(() => {
  if (enEspera.value) return { etiqueta: "Ver carga en espera", icono: "i-lucide-hourglass" };
  if (enCurso.value) return { etiqueta: "Ver carga en proceso", icono: "i-lucide-activity" };
  return { etiqueta: "Ver historial", icono: "i-lucide-history" };
});
const descripcion = computed(() => [
  [props.carga.periodo && nombreMes(props.carga.periodo), props.carga.alcance].filter(Boolean).join(" · "),
  vista.value.accion,
  enCurso.value && !enEspera.value && props.ritmo && `${props.ritmo} (límite de la fuente)`,
  props.carga.mensajeError && `Detalle: ${props.carga.mensajeError}`,
].filter(Boolean).join(" — "));
</script>

<template>
  <div role="status" data-testid="estado-carga">
    <UAlert
      :color="vista.color" variant="subtle" :icon="vista.icono" :title="vista.titulo" :description="descripcion || undefined"
      orientation="horizontal" :ui="{ actions: 'items-center self-center' }">
      <!-- El avance va dentro del aviso: suelto debajo parecía un separador. -->
      <template #description>
        <p v-if="descripcion">{{ descripcion }}</p>
        <UProgress v-if="enCurso && !enEspera" :model-value="carga.progresoPercent" size="xs" class="mt-2" aria-label="Avance de la carga" />
      </template>
      <template #actions>
        <UButton v-if="conDetalle" :color="vista.color" variant="soft" :icon="detalle.icono" @click="emit('historial')">{{ detalle.etiqueta }}</UButton>
        <UButton
          v-if="carga.estado === 'failed' && carga.reintentable"
          color="neutral" variant="outline" size="sm" :disabled="guardando" @click="emit('reintentar', carga.id)">
          Reintentar
        </UButton>
      </template>
    </UAlert>
  </div>
</template>
