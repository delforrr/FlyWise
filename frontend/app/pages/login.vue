<script setup lang="ts">
definePageMeta({
  layout: "hero-split",
});

useSeoMeta({
  title: "Iniciar sesión · FlyWise",
  description: "Acceso administrativo al sistema FlyWise.",
});
</script>

<template>
  <LoginForm class="w-full max-w-lg lg:max-w-none" />
</template>
