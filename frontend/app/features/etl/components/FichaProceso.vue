<script setup lang="ts">
import { computed, reactive } from "vue";
import { formatearFechaHora } from "~/shared/utils/formato";
import { useServiciosPagina } from "../composables/useServiciosPagina";
import { rutaDatos } from "../utils/accionFuente";
import AccionesFuente from "./AccionesFuente.vue";
import EtlEstadoBadge from "./EtlEstadoBadge.vue";
import HistorialServicio from "./HistorialServicio.vue";
import ModalesFuente from "./ModalesFuente.vue";

const props = defineProps<{ id: string }>();
const pagina = reactive(useServiciosPagina());
const proceso = computed(() => pagina.pipelines.find((p) => p.id === props.id));

const PESTANAS = [
  { label: "Historial", value: "historial", slot: "historial" as const },
  { label: "Configuración", value: "configuracion", slot: "configuracion" as const },
];
const configuracion = computed(() => {
  const p = proceso.value;
  if (!p) return [];
  const origen = p.operacion?.proveedor
    ?? (p.conexion?.tipoFuente === "archivo" ? "Archivo que subís" : p.conexion?.urlEndpoint);
  return [
    { dato: "Origen", valor: origen ?? "Sin dirección" },
    { dato: "Programación", valor: p.pausado ? "Pausada" : p.scheduleDescription },
    { dato: "Tipo", valor: p.esSistema ? "Incluida" : "Propia" },
  ];
});
</script>

<template>
  <UAlert
    v-if="pagina.errorCarga" color="error" variant="subtle" title="No se pudo consultar la fuente" :description="pagina.errorCarga"
    :actions="[{ label: 'Reintentar', color: 'neutral', variant: 'outline', onClick: () => void pagina.reintentarCarga() }]" />
  <USkeleton v-if="!proceso && !pagina.cargado && !pagina.errorCarga" class="h-24 w-full" aria-label="Cargando la fuente" />
  <UEmpty v-else-if="!proceso && pagina.cargado" variant="naked" icon="i-lucide-database" title="Esta fuente no existe" />
  <template v-else-if="proceso">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="space-y-1">
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="text-2xl font-semibold">{{ proceso.nombre }}</h1>
          <EtlEstadoBadge :estado="proceso.estado" />
        </div>
        <p class="text-sm text-text-muted">
          {{ proceso.lastRunAt ? `Última carga: ${formatearFechaHora(proceso.lastRunAt)}` : "Nunca se cargó" }}
        </p>
        <ULink v-if="proceso.operacion" :to="rutaDatos(proceso)" class="text-sm underline underline-offset-4">
          Ver datos publicados y pendientes de {{ proceso.operacion.proveedor }}
        </ULink>
      </div>
      <AccionesFuente :proceso="proceso" @accion="pagina.alElegir" />
    </header>
    <UProgress v-if="proceso.estado === 'running'" :model-value="proceso.progressPercent" size="xs" aria-label="Avance de la carga" />
    <UTabs :items="PESTANAS" default-value="historial" variant="link" color="neutral">
      <template #historial><HistorialServicio :key="proceso.id" :servicio="proceso" class="pt-2" /></template>
      <template #configuracion>
        <dl class="grid gap-3 pt-3 text-sm sm:grid-cols-[10rem_1fr]">
          <template v-for="fila in configuracion" :key="fila.dato">
            <dt class="text-text-muted">{{ fila.dato }}</dt>
            <dd class="break-all">{{ fila.valor }}</dd>
          </template>
        </dl>
        <UButton class="mt-4" color="neutral" variant="outline" icon="i-lucide-pencil" @click="pagina.handleOpenEdit(proceso)">Editar configuración</UButton>
      </template>
    </UTabs>
  </template>
  <ModalesFuente :pagina="pagina" />
</template>
