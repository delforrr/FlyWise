<script setup lang="ts" generic="T">
import { computed, ref, shallowRef } from "vue";
import { LIMITE_PAGINA } from "../../services/http";
import type { CorrespondenciaPendiente, EntidadVinculable } from "../../types/correspondencia";
import { mensajeError } from "../../utils/errores";
import SelectorAeropuerto from "../pickers/SelectorAeropuerto.vue";
import SelectorCatalogo from "../pickers/SelectorCatalogo.vue";

/**
 * Códigos externos pendientes de vincular con el catálogo: lista paginada y un modal que
 * elige la entidad y confirma. El padre presenta los avisos, errores de lectura y acciones
 * propias de su fuente (slot `acciones`).
 */
const pagina = defineModel<number>("pagina", { required: true });
const props = defineProps<{
  filas: T[];
  total: number;
  cargando: boolean;
  describir: (fila: T) => CorrespondenciaPendiente;
  entidad: EntidadVinculable;
  /** Guarda el vínculo; si falla, el modal queda abierto con el error. */
  vincular: (fila: T, entidadId: string) => Promise<unknown>;
  etiqueta: string;
  vacio: { titulo: string; descripcion?: string };
  /** Oculta el botón de vincular, p. ej. al listar códigos rechazados. */
  soloLectura?: boolean;
}>();
const emit = defineEmits<{ vinculada: [fila: T] }>();
defineSlots<{ acciones?: (props: { fila: T }) => unknown }>();

const filas = computed(() => props.filas.map((fila) => ({ fila, vista: props.describir(fila) })));
const nombreEntidad = computed(() => (props.entidad === "aerolineas" ? "Aerolínea" : "Aeropuerto"));

// shallowRef: la fila es del padre y se devuelve tal cual, sin desenvolver.
const seleccionada = shallowRef<{ fila: T; vista: CorrespondenciaPendiente } | null>(null);
const entidadId = ref<string | null>(null);
const guardando = ref(false);
const error = ref("");

function abrir(item: { fila: T; vista: CorrespondenciaPendiente }) {
  seleccionada.value = item;
  entidadId.value = null;
  error.value = "";
}
function cerrar(abierto: boolean) {
  if (!abierto && !guardando.value) seleccionada.value = null;
}
async function confirmar() {
  const actual = seleccionada.value;
  if (!actual || !entidadId.value) return;
  guardando.value = true;
  error.value = "";
  try {
    await props.vincular(actual.fila, entidadId.value);
    seleccionada.value = null;
    emit("vinculada", actual.fila);
  } catch (causa: unknown) {
    error.value = mensajeError(causa, "No se pudo guardar la correspondencia.");
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <div class="space-y-3">
    <UEmpty
      v-if="!cargando && !filas.length"
      variant="naked"
      icon="i-lucide-link-2"
      :title="pagina > 1 ? 'No hay correspondencias en esta página' : vacio.titulo"
      :description="pagina > 1 ? undefined : vacio.descripcion"
    />
    <ul v-else class="divide-y divide-border-subtle" :aria-busy="cargando" :aria-label="etiqueta">
      <li v-for="item in filas" :key="item.vista.clave" class="flex flex-wrap items-center justify-between gap-3 py-3">
        <div class="min-w-48 flex-1">
          <p class="font-medium">{{ item.vista.titulo }}</p>
          <p v-if="item.vista.detalle" class="text-sm text-text-muted">{{ item.vista.detalle }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UButton v-if="!soloLectura" color="neutral" variant="outline" size="sm" @click="abrir(item)">Vincular</UButton>
          <slot name="acciones" :fila="item.fila" />
        </div>
      </li>
    </ul>
    <div v-if="total > LIMITE_PAGINA" class="flex justify-end">
      <UPagination v-model:page="pagina" :total="total" :items-per-page="LIMITE_PAGINA" :disabled="cargando" />
    </div>

    <UModal
      :open="!!seleccionada"
      :title="seleccionada ? `Vincular ${seleccionada.vista.titulo}` : 'Vincular código'"
      :description="seleccionada?.vista.detalle"
      :dismissible="!guardando"
      :close="!guardando"
      @update:open="cerrar"
    >
      <template #body>
        <form v-if="seleccionada" class="space-y-4" @submit.prevent="confirmar">
          <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert" />
          <UFormField :label="nombreEntidad" required>
            <SelectorAeropuerto
              v-if="entidad === 'aeropuertos'"
              v-model="entidadId"
              :label="`${nombreEntidad} que corresponde a ${seleccionada.vista.titulo}`"
              :disabled="guardando"
            />
            <SelectorCatalogo
              v-else
              v-model="entidadId"
              recurso="aerolineas"
              :label="`${nombreEntidad} que corresponde a ${seleccionada.vista.titulo}`"
              :disabled="guardando"
            />
          </UFormField>
          <div class="flex flex-wrap justify-end gap-2">
            <UButton type="button" color="neutral" variant="ghost" :disabled="guardando" @click="seleccionada = null">Cancelar</UButton>
            <UButton type="submit" :loading="guardando" :disabled="!entidadId">Confirmar vínculo</UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
