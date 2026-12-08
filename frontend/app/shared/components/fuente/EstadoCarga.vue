<script setup lang="ts">
import { computed } from "vue";
import { ENLACE_MONITOREO } from "../../composables/useCargasFuente";
import type { CargaFuente } from "../../types/fuente";
import { cargaEnCurso, presentarCarga } from "../../utils/presentacionCarga";

/** Cómo terminó (o cómo va) la última carga y qué hacer al respecto. */
const props = defineProps<{ carga: CargaFuente; guardando?: boolean }>();
const emit = defineEmits<{ reintentar: [id: string] }>();

const vista = computed(() => presentarCarga(props.carga));
const descripcion = computed(() => [
  [props.carga.periodo, props.carga.alcance].filter(Boolean).join(" · "),
  vista.value.accion,
  props.carga.mensajeError && `Detalle: ${props.carga.mensajeError}`,
].filter(Boolean).join(" — "));
</script>

<template>
  <div class="space-y-1" role="status" data-testid="estado-carga">
    <UAlert :color="vista.color" variant="subtle" :icon="vista.icono" :title="vista.titulo" :description="descripcion || undefined">
      <template #actions>
        <UButton
          v-if="carga.estado === 'failed' && carga.reintentable"
          color="neutral" variant="outline" size="sm" :disabled="guardando" @click="emit('reintentar', carga.id)">
          Reintentar
        </UButton>
        <UButton color="neutral" variant="ghost" size="sm" :to="ENLACE_MONITOREO">Ver en Monitoreo</UButton>
      </template>
    </UAlert>
    <UProgress v-if="cargaEnCurso(carga)" :model-value="carga.progresoPercent" size="xs" aria-label="Avance de la carga" />
  </div>
</template>
