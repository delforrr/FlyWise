<script setup lang="ts">
import { PUBLICADAS } from "~/features/etl/utils/fuentesPublicadas";
import FichaProceso from "~/features/etl/components/FichaProceso.vue";
import ActividadAnac from "~/features/indicators/components/ActividadAnac.vue";
import EurocontrolPanel from "~/features/indicators/components/EurocontrolPanel.vue";
import BtsPanel from "~/features/otp/components/BtsPanel.vue";
import OagPanel from "~/features/oag/components/OagPanel.vue";

definePageMeta({ layout: "admin" });

/** `anac`, `eurocontrol`, `bts` y `oag` abren los datos del proveedor; otro valor es un proceso. */
const id = String(useRoute().params.id);
const NOMBRES: Record<string, string> = {
  ...Object.fromEntries(PUBLICADAS.map((fuente) => [fuente.id, fuente.nombre])),
  bts: "BTS: operaciones de EE. UU.",
  oag: "OAG: puntualidad por tramo",
};
const nombre = NOMBRES[id];
useSeoMeta({ title: `FlyWise — ${nombre ?? "Fuente"}` });
</script>

<template>
  <div class="space-y-5">
    <UButton to="/admin" color="neutral" variant="link" icon="i-lucide-arrow-left" class="px-0">Cargas</UButton>
    <template v-if="nombre">
      <h1 class="text-2xl font-semibold">{{ nombre }}</h1>
      <ActividadAnac v-if="id === 'anac'" />
      <EurocontrolPanel v-else-if="id === 'eurocontrol'" />
      <BtsPanel v-else-if="id === 'bts'" />
      <OagPanel v-else />
    </template>
    <FichaProceso v-else :id="id" />
  </div>
</template>
