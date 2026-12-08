<script setup lang="ts">
import type { RecursoCatalogo, RegistroCatalogo } from "../types/catalogo";
import { motivoSinEdicion, nombreRegistro } from "../utils/presentacionCatalogo";

const props = defineProps<{ recurso: RecursoCatalogo; registro: RegistroCatalogo; guardando: boolean }>();
const emit = defineEmits<{ ofertas: []; editar: []; liberar: []; archivar: [] }>();

const nombre = computed(() => nombreRegistro(props.registro));
const motivo = computed(() => motivoSinEdicion(props.registro));
</script>

<template>
  <div class="flex flex-wrap justify-end gap-1">
    <UButton v-if="recurso === 'rutas'" variant="outline" color="neutral" :disabled="guardando" @click="emit('ofertas')">
      Ofertas
    </UButton>
    <UTooltip :text="motivo" :disabled="!motivo">
      <!-- El span recibe el puntero: un botón deshabilitado no dispara el tooltip. -->
      <span class="inline-flex">
        <UButton
          icon="i-lucide-pencil"
          variant="ghost"
          color="neutral"
          :aria-label="motivo ? `Editar ${nombre}: ${motivo}` : `Editar ${nombre}`"
          :disabled="guardando || !!motivo"
          @click="emit('editar')"
        />
      </span>
    </UTooltip>
    <UButton
      v-if="recurso !== 'rutas' && registro.protegidoManualmente && !registro.archivadoEn"
      icon="i-lucide-lock-open"
      variant="outline"
      color="neutral"
      :disabled="guardando"
      @click="emit('liberar')"
    >
      Permitir actualizaciones ETL
    </UButton>
    <UButton
      icon="i-lucide-archive"
      variant="ghost"
      color="neutral"
      :aria-label="`Archivar ${nombre}`"
      :disabled="guardando || !!registro.archivadoEn"
      @click="emit('archivar')"
    />
  </div>
</template>
