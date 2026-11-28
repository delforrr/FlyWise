<script setup lang="ts">
import AdministracionCatalogo from "~/features/catalogos/components/AdministracionCatalogo.vue";
definePageMeta({ layout: "admin" });
useSeoMeta({ title: "Rutas · FlyWise" });
</script>

<template>
  <AdministracionCatalogo recurso="rutas" titulo="Rutas y ofertas" />
</template>
