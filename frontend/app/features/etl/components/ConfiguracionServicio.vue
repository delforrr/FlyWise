<script setup lang="ts">
import { computed, reactive } from "vue";
import { useServiciosPagina } from "../composables/useServiciosPagina";
import ConfiguracionFuente from "./ConfiguracionFuente.vue";
import ModalesFuente from "./ModalesFuente.vue";

/** Configuración del servicio de una página de proveedor (BTS, OAG), con sus diálogos. */
const props = defineProps<{ slug: string }>();
const pagina = reactive(useServiciosPagina());
const proceso = computed(() => pagina.pipelines.find((p) => p.slug === props.slug));
</script>

<template>
  <UAlert
    v-if="pagina.errorCarga" color="error" variant="subtle" title="No se pudo consultar la configuración" :description="pagina.errorCarga"
    :actions="[{ label: 'Reintentar', color: 'neutral', variant: 'outline', onClick: () => void pagina.reintentarCarga() }]" />
  <USkeleton v-else-if="!pagina.cargado" class="h-32 w-full" aria-label="Cargando la configuración" />
  <ConfiguracionFuente
    v-else-if="proceso" :proceso="proceso"
    @editar="pagina.handleOpenEdit(proceso)" @alternar="pagina.alElegir('alternar', proceso)" />
  <UEmpty v-else variant="naked" icon="i-lucide-settings" title="Todavía no hay nada que configurar" description="El servicio se crea con la primera carga." />
  <ModalesFuente :pagina="pagina" />
</template>
