<script setup lang="ts">
import { computed, reactive, watch } from "vue";
import { useServiciosPagina } from "../composables/useServiciosPagina";
import { resolverFuente } from "../utils/accionFuente";
import { PRESENTACION_ENTIDAD } from "../utils/entidadEtl";
import AccionesFuente from "./AccionesFuente.vue";
import CargasFuente from "./CargasFuente.vue";
import ConfiguracionFuente from "./ConfiguracionFuente.vue";
import EtlEstadoBadge from "./EtlEstadoBadge.vue";
import ModalesFuente from "./ModalesFuente.vue";

/** Página de una fuente de catálogo o creada por un administrador: si está sana y qué hacer. */
const props = defineProps<{ slug: string }>();
const pagina = reactive(useServiciosPagina());
const resultado = computed(() => resolverFuente(pagina.pipelines, props.slug));
const proceso = computed(() => (resultado.value && "proceso" in resultado.value ? resultado.value.proceso : undefined));

// Una URL vieja (con el id) o la de un servicio de BTS u OAG lleva a la página que corresponde.
watch(resultado, (actual) => {
  if (actual && "redirigir" in actual) void navigateTo(actual.redirigir, { replace: true });
}, { immediate: true });

/** Qué mostrar mientras se resuelve: una redirección pendiente sigue «cargando». */
const vista = computed(() => {
  if (pagina.errorCarga) return "error";
  if (proceso.value) return "fuente";
  return pagina.cargado && !resultado.value ? "inexistente" : "cargando";
});

useSeoMeta({ title: () => `FlyWise — ${proceso.value?.nombre ?? "Fuente"}` });

/** Página de administración de los datos que alimenta la fuente. */
const datos = computed(() => {
  const entidad = proceso.value?.entidadDestino;
  if (!entidad || entidad === "otp_metrics") return null;
  return { to: `/admin/${entidad}`, etiqueta: `Ver ${PRESENTACION_ENTIDAD[entidad].etiqueta.toLowerCase()} cargados` };
});
</script>

<template>
  <UAlert
    v-if="vista === 'error'" color="error" variant="subtle" title="No se pudo consultar la fuente" :description="pagina.errorCarga ?? undefined"
    :actions="[{ label: 'Reintentar', color: 'neutral', variant: 'outline', onClick: () => void pagina.reintentarCarga() }]" />
  <div v-else-if="vista === 'cargando'" class="space-y-3" role="status" aria-label="Cargando la fuente">
    <USkeleton class="h-8 w-64" />
    <USkeleton class="h-24 w-full" />
  </div>
  <UEmpty
    v-else-if="vista === 'inexistente'" variant="naked" icon="i-lucide-database" title="Esta fuente no existe"
    description="Puede que se haya eliminado." :actions="[{ label: 'Volver a Cargas', to: '/admin', color: 'neutral', variant: 'outline' }]" />
  <div v-else-if="proceso" class="space-y-6">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0 space-y-1">
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="text-2xl font-semibold">{{ proceso.nombre }}</h1>
          <EtlEstadoBadge :estado="proceso.estado" />
        </div>
        <p v-if="proceso.descripcion" class="text-sm text-text-muted">{{ proceso.descripcion }}</p>
        <ULink v-if="datos" :to="datos.to" class="inline-flex items-center gap-1 text-sm underline underline-offset-4">
          {{ datos.etiqueta }}<UIcon name="i-lucide-arrow-right" class="size-3.5" />
        </ULink>
      </div>
      <AccionesFuente :proceso="proceso" en-detalle @accion="pagina.alElegir" />
    </header>
    <CargasFuente :key="proceso.id" :proceso="proceso" />
    <section class="space-y-3" aria-labelledby="configuracion-fuente">
      <h2 id="configuracion-fuente" class="text-lg font-semibold">Configuración</h2>
      <ConfiguracionFuente :proceso="proceso" @editar="pagina.handleOpenEdit(proceso)" @alternar="pagina.alElegir('alternar', proceso)" />
    </section>
  </div>
  <ModalesFuente :pagina="pagina" />
</template>
