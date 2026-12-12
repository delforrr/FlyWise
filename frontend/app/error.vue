<script setup lang="ts">
import { es } from "@nuxt/ui/locale";
import type { NuxtError } from "#app";

/**
 * Página de error de la aplicación (404, fallos de render y errores de SSR). Sustituye a
 * `app.vue`, así que monta el mismo contenedor visual que las páginas públicas para no
 * romper la identidad del sitio al navegar a una URL inexistente.
 */
defineProps<{ error: NuxtError }>();
</script>

<template>
  <UApp :locale="es">
    <div class="relative flex min-h-screen w-full flex-col bg-background">
      <AppHeader :has-login="true" />
      <main class="mx-auto flex w-full max-w-6xl flex-1 items-center px-3 py-10 sm:px-6">
        <UError
          :error="error"
          redirect="/"
          :clear="{ label: 'Volver al inicio', icon: 'i-lucide-house' }"
          class="w-full"
        />
      </main>
      <AppFooter />
    </div>
  </UApp>
</template>
