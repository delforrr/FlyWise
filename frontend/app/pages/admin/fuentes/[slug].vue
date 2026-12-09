<script setup lang="ts">
import { PUBLICADAS } from "~/features/etl/utils/fuentesPublicadas";
import ConfiguracionServicio from "~/features/etl/components/ConfiguracionServicio.vue";
import DetalleFuente from "~/features/etl/components/DetalleFuente.vue";
import ActividadAnac from "~/features/indicators/components/ActividadAnac.vue";
import EurocontrolPanel from "~/features/indicators/components/EurocontrolPanel.vue";
import BtsPanel from "~/features/otp/components/BtsPanel.vue";
import OagPanel from "~/features/oag/components/OagPanel.vue";

definePageMeta({ layout: "admin" });

/**
 * `/admin/fuentes/<slug>`: `anac`, `eurocontrol`, `bts` y `oag` son las páginas de proveedor, con sus
 * datos publicados, cargas y pendientes; cualquier otro slug es una fuente de catálogo o propia.
 */
const route = useRoute();
const slug = computed(() => String(route.params.slug));
const NOMBRES: Record<string, string> = {
  ...Object.fromEntries(PUBLICADAS.map((fuente) => [fuente.id, fuente.nombre])),
  bts: "BTS: operaciones de EE. UU.",
  oag: "OAG: puntualidad por tramo",
};
const nombre = computed(() => NOMBRES[slug.value]);
/** `?pestana=cargas` llega desde Cargas al pedir el historial o el avance de BTS u OAG. */
const pestana = computed(() => {
  const pedida = route.query.pestana;
  return pedida === "cargas" || pedida === "configuracion" ? pedida : undefined;
});
useSeoMeta({ title: () => (nombre.value ? `FlyWise — ${nombre.value}` : "FlyWise — Fuente") });
</script>

<template>
  <div class="space-y-5">
    <UButton to="/admin" color="neutral" variant="link" icon="i-lucide-arrow-left" class="px-0">Cargas</UButton>
    <template v-if="nombre">
      <h1 class="text-2xl font-semibold">{{ nombre }}</h1>
      <ActividadAnac v-if="slug === 'anac'" />
      <EurocontrolPanel v-else-if="slug === 'eurocontrol'" />
      <BtsPanel v-else-if="slug === 'bts'" :pestana-inicial="pestana">
        <template #configuracion><ConfiguracionServicio slug="bts" /></template>
      </BtsPanel>
      <OagPanel v-else :pestana-inicial="pestana">
        <template #configuracion><ConfiguracionServicio slug="oag" /></template>
      </OagPanel>
    </template>
    <DetalleFuente v-else :key="slug" :slug="slug" />
  </div>
</template>
