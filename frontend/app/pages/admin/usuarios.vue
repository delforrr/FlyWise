<script setup lang="ts">
import ConfirmModal from "~/shared/components/feedback/ConfirmModal.vue";
import RolesGuide from "~/features/usuarios/components/RolesGuide.vue";
import UserFormModal from "~/features/usuarios/components/UserFormModal.vue";
import UsersTable from "~/features/usuarios/components/UsersTable.vue";
import { USUARIOS_POR_PAGINA, useUsuariosPagina } from "~/features/usuarios/composables/useUsuariosPagina";
import { FILTROS_ROL } from "~/features/usuarios/utils/roles";

definePageMeta({ layout: "admin" });
useSeoMeta({ title: "Usuarios · FlyWise" });

const {
  usuarios, currentUser, loading, saving, error, search, rol, filteredUsers, load,
  pagina, filas, formularioAbierto, editando, eliminando, confirmandoEliminacion, errorMutacion, erroresCampo, aviso,
  abrirFormulario, guardar, pedirEliminacion, eliminar, limpiarFiltros,
} = useUsuariosPagina();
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
      <section aria-label="Directorio de usuarios" class="min-w-0 rounded-lg border border-border-subtle/50 bg-surface-card">
        <div class="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 class="text-base font-semibold">
            Directorio
            <span v-if="!loading && !error" class="ml-2 text-sm font-normal text-text-muted tabular-nums">{{ usuarios.length }} cuentas</span>
          </h2>
          <UButton color="neutral" variant="ghost" icon="i-lucide-refresh-cw" :loading="loading" :disabled="saving" @click="load">
            Actualizar
          </UButton>
        </div>
        <div class="flex flex-col gap-3 px-5 pb-5 sm:flex-row">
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

        <output v-if="loading" class="px-5 py-12 text-center text-sm text-text-muted">Cargando usuarios…</output>
        <div v-else-if="error" role="alert" class="space-y-3 px-5 py-10 text-center">
          <p class="text-sm text-error">{{ error }}</p>
          <UButton color="neutral" variant="outline" @click="load">Reintentar</UButton>
        </div>
        <UEmpty
          v-else-if="!filas.length"
          variant="naked"
          :icon="usuarios.length ? 'i-lucide-search-x' : 'i-lucide-users'"
          :title="usuarios.length ? 'Sin coincidencias' : 'Todavía no hay usuarios'"
          :description="usuarios.length ? 'Probá con otro correo o cambiá el rol.' : 'Creá una cuenta para sumar a tu equipo de operaciones.'"
          :actions="usuarios.length ? [{ label: 'Limpiar filtros', color: 'neutral', variant: 'outline', onClick: limpiarFiltros }] : []"
        />
        <UsersTable
          v-else
          v-model:pagina="pagina"
          :filas="filas"
          :total="filteredUsers.length"
          :por-pagina="USUARIOS_POR_PAGINA"
          :cuenta-actual-id="currentUser?.id"
          :guardando="saving"
          @editar="abrirFormulario"
          @eliminar="pedirEliminacion"
        />
      </section>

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
