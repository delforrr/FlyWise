<script setup lang="ts">
import OperacionesAdmin from "~/features/otp/components/OperacionesAdmin.vue";
definePageMeta({ layout: "admin" });
useSeoMeta({ title: "Vuelos · FlyWise" });
/** `?periodo=AAAA-MM` abre la consulta en ese mes; otro valor se ignora. */
const { periodo } = useRoute().query;
const periodoInicial = typeof periodo === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo) ? periodo : undefined;
</script>
<template><OperacionesAdmin :periodo-inicial="periodoInicial" /></template>
