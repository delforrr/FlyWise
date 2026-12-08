<script setup lang="ts">
import ConfirmModal from "~/shared/components/feedback/ConfirmModal.vue";
import RolesGuide from "~/features/auth/components/RolesGuide.vue";
import UserFormModal from "~/features/auth/components/UserFormModal.vue";
import UsersTable from "~/features/auth/components/UsersTable.vue";
import { USUARIOS_POR_PAGINA, useUsuariosPagina } from "~/features/auth/composables/useUsuariosPagina";
import { FILTROS_ROL } from "~/features/auth/utils/roles";

definePageMeta({ layout: "admin" });
useSeoMeta({ title: "Usuarios · FlyWise" });

const {
  usuarios, currentUser, loading, saving, error, search, rol, filteredUsers, load,
  pagina, filas, formularioAbierto, editando, eliminando, confirmandoEliminacion, errorMutacion, erroresCampo, aviso,
  abrirFormulario, guardar, pedirEliminacion, eliminar, limpiarFiltros,
} = useUsuariosPagina();
const vacio = computed(() => usuarios.value.length
  ? {
      titulo: "Sin coincidencias",
      descripcion: "Probá con otro correo o cambiá el rol.",
      acciones: [{ label: "Limpiar filtros", color: "neutral" as const, variant: "outline" as const, onClick: limpiarFiltros }],
    }
  : { titulo: "Todavía no hay usuarios", descripcion: "Creá una cuenta para sumar a tu equipo de operaciones.", icono: "i-lucide-users" });
onMounted(load);
</script>

<template>
  <div class="usuarios-screen space-y-6">
    <header class="flex flex-wrap items-start justify-between gap-4">
      <h1 class="text-2xl font-semibold tracking-tight">Usuarios</h1>
      <UButton color="neutral" icon="i-lucide-plus" :disabled="loading || !!error" @click="abrirFormulario()">
        Crear usuario
      </UButton>
    </header>

    <output v-if="aviso" class="text-sm text-text-main">{{ aviso }}</output>

    <!-- Una grilla: (ancho disponible - 24px) = listado flexible + guía de 272px. -->
    <div class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_272px]">
      <UsersTable
        v-model:pagina="pagina"
        aria-label="Directorio de usuarios"
        class="min-w-0"
        :filas="filas"
        :total="filteredUsers.length"
        :por-pagina="USUARIOS_POR_PAGINA"
        :cargando="loading"
        :error="error"
        :vacio="vacio"
        :cuenta-actual-id="currentUser?.id"
        :guardando="saving"
        @editar="abrirFormulario"
        @eliminar="pedirEliminacion"
        @reintentar="load"
      >
        <template #encabezado>
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="text-base font-semibold">
                Directorio
                <span v-if="!loading && !error" class="ml-2 text-sm font-normal text-text-muted tabular-nums">{{ usuarios.length }} cuentas</span>
              </h2>
              <UButton color="neutral" variant="outline" icon="i-lucide-refresh-cw" :loading="loading" :disabled="saving" @click="load">
                Actualizar
              </UButton>
            </div>
            <div class="flex flex-col gap-3 sm:flex-row">
              <UInput
                v-model="search"
                aria-label="Buscar usuarios por correo"
                icon="i-lucide-search"
                placeholder="Buscar por correo…"
                class="min-w-0 flex-1"
                :disabled="loading"
              />
              <USelect v-model="rol" aria-label="Filtrar por rol" :items="[...FILTROS_ROL]" class="sm:w-48" :disabled="loading" />
            </div>
          </div>
        </template>
      </UsersTable>

      <RolesGuide />
    </div>

    <UserFormModal
      v-model:open="formularioAbierto"
      :user="editando"
      :saving="saving"
      :error="errorMutacion"
      :errores-campo="erroresCampo"
      @save="guardar"
    />
    <ConfirmModal
      v-model:open="confirmandoEliminacion"
      title="Eliminar usuario"
      description="Esta acción es permanente y elimina la cuenta registrada."
      confirm-label="Eliminar usuario"
      :loading="saving"
      :error="errorMutacion"
      @confirm="eliminar"
    >
      <p class="text-sm wrap-break-word">
        Vas a eliminar la cuenta <strong>{{ eliminando?.correo }}</strong>. Para volver a usarla, será necesario crearla otra vez.
      </p>
    </ConfirmModal>
  </div>
</template>
