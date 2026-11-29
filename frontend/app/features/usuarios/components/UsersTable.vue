<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import { formatearFecha } from "~/shared/utils/formato";
import type { ManagedUser } from "../schemas/userSchemas";
import { ETIQUETA_ROL } from "../utils/roles";

const pagina = defineModel<number>("pagina", { required: true });
defineProps<{
  filas: ManagedUser[];
  total: number;
  porPagina: number;
  cuentaActualId?: string;
  guardando: boolean;
}>();
const emit = defineEmits<{ editar: [usuario: ManagedUser]; eliminar: [usuario: ManagedUser] }>();

// Rol y alta se ocultan en pantallas angostas; el rol se repite debajo del correo.
const columnas: TableColumn<ManagedUser>[] = [
  { id: "usuario", header: "Usuario", meta: { class: { th: "px-5", td: "w-full max-w-0 px-5 py-4 md:w-2/5" } } },
  { id: "rol", header: "Rol", meta: { class: { th: "hidden px-3 md:table-cell", td: "hidden whitespace-nowrap px-3 py-4 text-text-muted md:table-cell" } } },
  { id: "alta", header: "Alta", meta: { class: { th: "hidden px-3 text-right lg:table-cell", td: "hidden whitespace-nowrap px-3 py-4 text-right text-text-muted tabular-nums lg:table-cell" } } },
  { id: "acciones", header: "Acciones", meta: { class: { th: "px-5 text-right", td: "w-24 whitespace-nowrap px-3 py-4" } } },
];
</script>

<template>
  <UTable
    :data="filas"
    :columns="columnas"
    caption="Cuentas registradas en FlyWise y sus roles"
    :ui="{ caption: 'sr-only', thead: 'text-xs text-text-muted', th: 'pb-3 font-medium', tr: 'border-t border-border-subtle/40' }"
  >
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
  </UTable>
  <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle/40 px-5 py-4 text-xs text-text-muted">
    <span class="tabular-nums">{{ (pagina - 1) * porPagina + 1 }}–{{ Math.min(pagina * porPagina, total) }} de {{ total }} usuarios</span>
    <UPagination
      v-if="total > porPagina"
      v-model:page="pagina"
      :total="total"
      :items-per-page="porPagina"
      size="sm"
    />
  </div>
</template>
