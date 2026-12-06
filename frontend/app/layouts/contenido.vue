<script setup lang="ts">
/** Páginas de lectura con la cabecera pública y el pie, sin el héroe de la portada. */
</script>

<template>
  <div class="relative flex min-h-screen w-full flex-col bg-background">
    <AppHeader :has-login="true" />
    <main class="mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-6 sm:py-8">
      <slot />
    </main>
    <AppFooter />
  </div>
</template>
