<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import TablaPaginada from "~/shared/components/data/TablaPaginada.vue";
import type { EstadoVacio } from "~/shared/types/listado";
import { formatearFecha } from "~/shared/utils/formato";
import type { Usuario } from "../types/sesion";
import { ETIQUETA_ROL } from "../utils/roles";

const pagina = defineModel<number>("pagina", { required: true });
defineProps<{
  filas: Usuario[];
  total: number;
  porPagina: number;
  cargando: boolean;
  error: string;
  vacio: EstadoVacio;
  cuentaActualId?: string;
  guardando: boolean;
}>();
const emit = defineEmits<{ editar: [usuario: Usuario]; eliminar: [usuario: Usuario]; reintentar: [] }>();
defineSlots<{ encabezado: () => unknown }>();

// Rol y alta se ocultan en pantallas angostas; el rol se repite debajo del correo.
const columnas: TableColumn<Usuario>[] = [
  { id: "usuario", header: "Usuario", meta: { class: { th: "px-5", td: "w-full max-w-0 px-5 py-4 md:w-2/5" } } },
  { id: "rol", header: "Rol", meta: { class: { th: "hidden px-3 md:table-cell", td: "hidden whitespace-nowrap px-3 py-4 text-text-muted md:table-cell" } } },
  { id: "alta", header: "Alta", meta: { class: { th: "hidden px-3 text-right lg:table-cell", td: "hidden whitespace-nowrap px-3 py-4 text-right text-text-muted tabular-nums lg:table-cell" } } },
  { id: "acciones", header: "Acciones", meta: { class: { th: "px-5 text-right", td: "w-24 whitespace-nowrap px-3 py-4" } } },
];
</script>

<template>
  <TablaPaginada
    v-model:pagina="pagina"
    :filas="filas"
    :columnas="columnas"
    :total="total"
    :por-pagina="porPagina"
    :cargando="cargando"
    :error="error"
    unidad="usuarios"
    titulo="Cuentas registradas en FlyWise y sus roles"
    :vacio="vacio"
    @reintentar="emit('reintentar')"
  >
    <template #encabezado><slot name="encabezado" /></template>
    <template #usuario-cell="{ row: { original: usuario } }">
      <div class="flex items-center gap-3">
        <span
          class="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-accent text-xs font-medium sm:flex"
          aria-hidden="true"
        >{{ usuario.correo.slice(0, 2).toUpperCase() }}</span>
        <div class="min-w-0">
          <p class="break-all font-medium md:truncate" :title="usuario.correo">{{ usuario.correo }}</p>
          <span v-if="usuario.id === cuentaActualId" class="text-xs text-primary">Tu cuenta</span>
          <p class="mt-1 text-xs text-text-muted md:hidden">{{ ETIQUETA_ROL[usuario.rol] }}</p>
        </div>
      </div>
    </template>
    <template #rol-cell="{ row: { original: usuario } }">{{ ETIQUETA_ROL[usuario.rol] }}</template>
    <template #alta-cell="{ row: { original: usuario } }">{{ formatearFecha(usuario.creadoEn) }}</template>
    <template #acciones-cell="{ row: { original: usuario } }">
      <div class="flex items-center justify-end gap-1">
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-lucide-pencil"
          :aria-label="`Editar ${usuario.correo}`"
          title="Editar usuario"
          :disabled="guardando"
          @click="emit('editar', usuario)"
        />
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-lucide-trash-2"
          :aria-label="`Eliminar ${usuario.correo}`"
          :title="usuario.id === cuentaActualId ? 'No podés eliminar tu propia cuenta' : 'Eliminar usuario'"
          :disabled="guardando || usuario.id === cuentaActualId"
          @click="emit('eliminar', usuario)"
        />
      </div>
    </template>
  </TablaPaginada>
</template>
