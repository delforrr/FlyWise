<script setup lang="ts" generic="T">
import { computed, ref, shallowRef } from "vue";
import { LIMITE_PAGINA } from "../../services/http";
import type { CorrespondenciaPendiente, EntidadVinculable, RechazoCorrespondencias } from "../../types/correspondencia";
import { mensajeError } from "../../utils/errores";
import SelectorAeropuerto from "../pickers/SelectorAeropuerto.vue";
import SelectorCatalogo from "../pickers/SelectorCatalogo.vue";
import ConfirmModal from "../feedback/ConfirmModal.vue";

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
  /** Rechazar uno o todos los pendientes, o restaurar si la lista es de rechazados. */
  rechazo?: RechazoCorrespondencias<T>;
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
// Rechazos: el aviso y el error se muestran aquí, sobre la lista.
const rechazando = ref(false);
const confirmandoTodo = ref(false);
const aviso = ref("");
const falloRechazo = ref("");
async function rechazar(accion: () => Promise<string>) {
  rechazando.value = true;
  falloRechazo.value = "";
  aviso.value = "";
  try {
    aviso.value = await accion();
    confirmandoTodo.value = false;
  } catch (causa: unknown) {
    falloRechazo.value = mensajeError(causa, "No se pudo guardar el rechazo.");
  } finally {
    rechazando.value = false;
  }
}
const cambiarRechazo = (fila: T, rechazado: boolean) =>
  rechazar(async () => {
    await props.rechazo!.cambiar(fila, rechazado);
    return rechazado ? "Código rechazado." : "Código restaurado a pendientes.";
  });
const rechazarTodo = () =>
  rechazar(async () => {
    const cantidad = await props.rechazo!.rechazarTodo();
    return cantidad === 1 ? "Se rechazó 1 código." : `Se rechazaron ${cantidad} códigos.`;
  });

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
    <div v-if="rechazo && !rechazo.rechazados && filas.length" class="flex justify-end">
      <UButton color="error" variant="outline" :disabled="cargando || rechazando" @click="confirmandoTodo = true; falloRechazo = ''">Rechazar todo</UButton>
    </div>
    <p v-if="aviso" role="status" class="text-sm">{{ aviso }}</p>
    <UAlert v-if="falloRechazo && !confirmandoTodo" color="error" variant="subtle" :description="falloRechazo" role="alert" />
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
          <UButton v-if="!soloLectura && !rechazo?.rechazados" color="neutral" variant="outline" size="sm" @click="abrir(item)">Vincular</UButton>
          <template v-if="rechazo">
            <UButton v-if="rechazo.rechazados" color="neutral" variant="outline" size="sm" :disabled="rechazando" @click="cambiarRechazo(item.fila, false)">Restaurar</UButton>
            <UButton v-else icon="i-lucide-x" color="error" variant="ghost" size="sm" :disabled="rechazando" @click="cambiarRechazo(item.fila, true)">Rechazar</UButton>
          </template>
          <slot name="acciones" :fila="item.fila" />
        </div>
      </li>
    </ul>
    <div v-if="total > LIMITE_PAGINA" class="flex justify-end">
      <UPagination v-model:page="pagina" :total="total" :items-per-page="LIMITE_PAGINA" :disabled="cargando" />
    </div>

    <ConfirmModal
      v-if="rechazo"
      v-model:open="confirmandoTodo"
      :title="`¿Rechazar todos los ${rechazo.nombre} pendientes?`"
      confirm-label="Rechazar todo"
      :loading="rechazando"
      :error="falloRechazo"
      @confirm="rechazarTodo"
    >
      <p class="text-sm text-text-muted">
        Se rechazan todos, no solo los de esta página, y dejan de vincularse solos. Podés restaurarlos desde la lista de rechazados.
      </p>
    </ConfirmModal>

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
