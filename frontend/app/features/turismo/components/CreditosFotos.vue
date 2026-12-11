<script setup lang="ts">
import type { CiudadIndice } from "../types/turismo";

/**
 * Atribución de las fotos de las tarjetas. Las tarjetas son enlaces enteros y no pueden
 * contener otro enlace, así que los créditos que piden las licencias van juntos acá.
 */
const props = defineProps<{ ciudades: CiudadIndice[] }>();
const conFoto = computed(() =>
  props.ciudades.flatMap(({ iata, nombreEs, ciudad, foto }) => (foto ? [{ iata, nombre: nombreEs ?? ciudad, foto }] : [])));
</script>

<template>
  <UCollapsible v-if="conFoto.length" class="text-xs text-text-muted">
    <UButton
      variant="link"
      color="neutral"
      size="xs"
      icon="i-lucide-camera"
      trailing-icon="i-lucide-chevron-down"
      label="Créditos de las fotos (Wikimedia Commons)"
      class="px-0"
    />
    <template #content>
      <ul class="mt-2 gap-x-6 sm:columns-2">
        <li v-for="{ iata, nombre, foto } in conFoto" :key="iata" class="mb-1 break-inside-avoid">
          {{ nombre }}:
          <a :href="foto.pagina" target="_blank" rel="noopener noreferrer" class="underline">{{ foto.autor ?? "autor en Commons" }}</a>
          <template v-if="foto.licencia">
            ·
            <a v-if="foto.licenciaUrl" :href="foto.licenciaUrl" target="_blank" rel="noopener noreferrer license" class="underline">{{ foto.licencia }}</a>
            <span v-else>{{ foto.licencia }}</span>
          </template>
        </li>
      </ul>
    </template>
  </UCollapsible>
</template>
