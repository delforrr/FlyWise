<script setup lang="ts">
import { PUBLICADAS } from "~/features/etl/utils/fuentesPublicadas";
import ConfiguracionServicio from "~/features/etl/components/ConfiguracionServicio.vue";
import DetalleFuente from "~/features/etl/components/DetalleFuente.vue";
import SourceIdentities from "~/features/catalog/components/SourceIdentities.vue";
import ActividadAnac from "~/features/indicators/components/ActividadAnac.vue";
import EurocontrolPanel from "~/features/indicators/components/EurocontrolPanel.vue";
import AnacBrasilPanel from "~/features/otp/components/AnacBrasilPanel.vue";
import BtsPanel from "~/features/otp/components/BtsPanel.vue";
import OagPanel from "~/features/oag/components/OagPanel.vue";

definePageMeta({ layout: "admin" });

/**
 * `/admin/fuentes/<slug>`: `anac`, `eurocontrol`, `bts`, `anac-brasil` y `oag` son las páginas de proveedor, con sus
 * datos publicados, cargas y pendientes; cualquier otro slug es una fuente de catálogo o propia.
 */
const route = useRoute();
const slug = computed(() => String(route.params.slug));
const NOMBRES: Record<string, string> = {
  ...Object.fromEntries(PUBLICADAS.map((fuente) => [fuente.id, fuente.nombre])),
  bts: "BTS: operaciones de EE. UU.",
  "anac-brasil": "ANAC Brasil: vuelos regulares (VRA)",
  oag: "OAG: puntualidad por tramo",
};
const nombre = computed(() => NOMBRES[slug.value]);
useSeoMeta({ title: () => (nombre.value ? `${nombre.value} · FlyWise` : "Fuente · FlyWise") });
</script>

<template>
  <div class="space-y-5">
    <UButton to="/admin" color="neutral" variant="link" icon="i-lucide-arrow-left" class="px-0">Cargas</UButton>
    <template v-if="nombre">
      <h1 class="text-2xl font-semibold">{{ nombre }}</h1>
      <ActividadAnac v-if="slug === 'anac'" />
      <EurocontrolPanel v-else-if="slug === 'eurocontrol'" />
      <BtsPanel v-else-if="slug === 'bts'">
        <template #configuracion><ConfiguracionServicio slug="bts" /></template>
      </BtsPanel>
      <AnacBrasilPanel v-else-if="slug === 'anac-brasil'">
        <template #configuracion><ConfiguracionServicio slug="anac-brasil" /></template>
      </AnacBrasilPanel>
      <OagPanel v-else>
        <template #configuracion><ConfiguracionServicio slug="oag" /></template>
      </OagPanel>
    </template>
    <DetalleFuente v-else :key="slug" :slug="slug">
      <template #pendientes><SourceIdentities /></template>
    </DetalleFuente>
  </div>
</template>
