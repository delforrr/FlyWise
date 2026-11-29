<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import ConfirmModal from "~/shared/components/feedback/ConfirmModal.vue";
import { useAdministracionCatalogo } from "../composables/useAdministracionCatalogo";
import { useCatalogoEdicion } from "../composables/useCatalogoEdicion";
import type { RecursoCatalogo, RegistroCatalogo } from "../schemas/catalogos";
import { detalleRegistro, nombreRegistro } from "../utils/presentacionCatalogo";
import CatalogoAcciones from "./CatalogoAcciones.vue";
import CatalogoFiltros from "./CatalogoFiltros.vue";
import EditorCatalogo from "./EditorCatalogo.vue";
import OfertasRuta from "./OfertasRuta.vue";

const props = defineProps<{ recurso: RecursoCatalogo; titulo: string }>();
const catalogo = useAdministracionCatalogo(props.recurso);
const { registros, total, pagina, limite, busqueda, estado, filtroOfertas, cargando, guardando, error, cargar } = catalogo;
const {
  editorAbierto, editando, archivando, confirmandoArchivo, ofertas, errorMutacion, erroresCampo,
  editar, verOfertas, pedirArchivo, enviar, confirmarArchivo, liberar, enviarOferta, archivarOferta,
} = useCatalogoEdicion(catalogo);
const nombre = (registro: RegistroCatalogo) => nombreRegistro(props.recurso, registro);

const columns: TableColumn<RegistroCatalogo>[] = [
  { id: "registro", header: "Registro", meta: { class: { th: "w-[45%]", td: "w-[45%]" } } },
  { id: "estado", header: "Estado", meta: { class: { th: "w-1/4 text-center", td: "w-1/4 text-center" } } },
  { id: "acciones", header: "Acciones", meta: { class: { th: "w-[30%] text-right", td: "w-[30%] text-right" } } },
];
onMounted(cargar);
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-2xl font-semibold">{{ titulo }}</h1>
      <UButton icon="i-lucide-plus" :disabled="guardando" @click="editar(null)">Crear registro</UButton>
    </header>
    <UAlert
      v-if="errorMutacion && !editorAbierto && !archivando && !ofertas"
      color="error"
      :description="errorMutacion"
      role="alert"
    />
    <UCard>
      <template #header>
        <CatalogoFiltros
          v-model:busqueda="busqueda"
          v-model:estado="estado"
          v-model:ofertas="filtroOfertas"
          :recurso="recurso"
          :cargando="cargando"
          @actualizar="cargar"
        />
      </template>
      <UAlert v-if="error" color="error" :description="error" role="alert">
        <template #actions>
          <UButton variant="outline" color="neutral" @click="cargar">Reintentar</UButton>
        </template>
      </UAlert>
      <UEmpty
        v-else-if="!cargando && !registros.length"
        variant="naked"
        icon="i-lucide-search-x"
        title="Sin registros"
        description="Probá con otra búsqueda o creá un registro."
      />
      <UTable v-else :data="registros" :columns="columns" :loading="cargando">
        <template #registro-cell="{ row }">
          <div class="max-w-96 whitespace-normal">
            <p class="font-medium">{{ nombre(row.original) }}</p>
            <p class="mt-1 text-xs text-text-muted">{{ detalleRegistro(row.original) }}</p>
          </div>
        </template>
        <template #estado-cell="{ row }">
          <UBadge :color="row.original.archivadoEn ? 'neutral' : 'success'" variant="subtle">
            {{ row.original.archivadoEn ? "Archivado" : "Vigente" }}
          </UBadge>
          <p v-if="row.original.protegidoManualmente" class="mt-1 text-xs text-text-muted">Edición manual protegida</p>
        </template>
        <template #acciones-cell="{ row }">
          <CatalogoAcciones
            :recurso="recurso"
            :registro="row.original"
            :guardando="guardando"
            @ofertas="verOfertas(row.original)"
            @editar="editar(row.original)"
            @liberar="liberar(row.original)"
            @archivar="pedirArchivo(row.original)"
          />
        </template>
      </UTable>
      <template v-if="total" #footer>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="text-sm text-text-muted">{{ total }} registros</span>
          <UPagination v-model:page="pagina" :total="total" :items-per-page="limite" :disabled="cargando" />
        </div>
      </template>
    </UCard>
    <EditorCatalogo
      v-model:open="editorAbierto"
      :recurso="recurso"
      :registro="editando"
      :guardando="guardando"
      :error="errorMutacion"
      :errores-campo="erroresCampo"
      @guardar="enviar"
    />
    <OfertasRuta
      :ruta="ofertas"
      :guardando="guardando"
      :error="errorMutacion"
      :errores-campo="erroresCampo"
      @cerrar="ofertas = null"
      @guardar="enviarOferta"
      @archivar="archivarOferta"
    />
    <ConfirmModal
      v-model:open="confirmandoArchivo"
      title="Archivar registro"
      description="Se oculta de las consultas públicas y conserva sus relaciones e historial."
      confirm-label="Archivar"
      confirm-color="warning"
      :loading="guardando"
      :error="errorMutacion"
      @confirm="confirmarArchivo"
    >
      <p>{{ archivando ? nombre(archivando) : "" }}</p>
    </ConfirmModal>
  </div>
</template>
