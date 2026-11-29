<script setup lang="ts">
import type { RecursoCatalogo } from "../schemas/catalogos";
import { OPCIONES_ESTADO_CATALOGO, OPCIONES_OFERTAS_RUTA } from "../utils/presentacionCatalogo";

const busqueda = defineModel<string>("busqueda", { required: true });
const estado = defineModel<string>("estado", { required: true });
const ofertas = defineModel<"todas" | "con" | "sin">("ofertas", { required: true });
defineProps<{ recurso: RecursoCatalogo; cargando: boolean }>();
const emit = defineEmits<{ actualizar: [] }>();
</script>

<template>
  <div class="flex flex-wrap gap-3">
    <UInput v-model="busqueda" icon="i-lucide-search" placeholder="Buscar…" aria-label="Buscar registros" class="min-w-48 flex-1" />
    <USelect v-model="estado" aria-label="Estado del catálogo" :items="OPCIONES_ESTADO_CATALOGO" />
    <USelect v-if="recurso === 'rutas'" v-model="ofertas" aria-label="Rutas según sus ofertas" :items="[...OPCIONES_OFERTAS_RUTA]" />
    <UButton
      icon="i-lucide-refresh-cw"
      variant="outline"
      color="neutral"
      aria-label="Actualizar catálogo"
      :loading="cargando"
      @click="emit('actualizar')"
    />
  </div>
</template>
