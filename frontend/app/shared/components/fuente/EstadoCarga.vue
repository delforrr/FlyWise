<script setup lang="ts">
import { computed } from "vue";
import { nombreMes } from "../../utils/mesObservado";
import type { CargaFuente } from "../../types/fuente";
import { cargaEnCurso, presentarCarga } from "../../utils/presentacionCarga";

/** Cómo terminó (o cómo va) la última carga y qué hacer al respecto. `verHistorial` ofrece ir a su detalle. */
const props = defineProps<{ carga: CargaFuente; guardando?: boolean; verHistorial?: boolean }>();
const emit = defineEmits<{ reintentar: [id: string]; historial: [] }>();
/** Una carga en curso o fallida se sigue o se diagnostica en el historial. */
const conDetalle = computed(() => props.verHistorial && (cargaEnCurso(props.carga) || props.carga.estado === "failed"));

const vista = computed(() => presentarCarga(props.carga));
const descripcion = computed(() => [
  [props.carga.periodo && nombreMes(props.carga.periodo), props.carga.alcance].filter(Boolean).join(" · "),
  vista.value.accion,
  props.carga.mensajeError && `Detalle: ${props.carga.mensajeError}`,
].filter(Boolean).join(" — "));
</script>

<template>
  <div role="status" data-testid="estado-carga">
    <UAlert :color="vista.color" variant="subtle" :icon="vista.icono" :title="vista.titulo" :description="descripcion || undefined">
      <!-- El avance va dentro del aviso: suelto debajo parecía un separador. -->
      <template #description>
        <p v-if="descripcion">{{ descripcion }}</p>
        <UProgress v-if="cargaEnCurso(carga)" :model-value="carga.progresoPercent" size="xs" class="mt-2" aria-label="Avance de la carga" />
      </template>
      <template #actions>
        <UButton v-if="conDetalle" color="neutral" variant="outline" size="sm" icon="i-lucide-history" @click="emit('historial')">Ver historial</UButton>
        <UButton
          v-if="carga.estado === 'failed' && carga.reintentable"
          color="neutral" variant="outline" size="sm" :disabled="guardando" @click="emit('reintentar', carga.id)">
          Reintentar
        </UButton>
      </template>
    </UAlert>
  </div>
</template>
