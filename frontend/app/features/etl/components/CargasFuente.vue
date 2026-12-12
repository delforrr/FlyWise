<script setup lang="ts">
import { computed, ref } from "vue";
import type { MuestraDescartada } from "~/shared/types/ejecucion";
import { formatearFechaHora } from "~/shared/utils/formato";
import { useEtlData } from "../composables/useEtlData";
import { useHistorialServicio } from "../composables/useHistorialServicio";
import type { EjecucionHistorial, ProcesoEtl } from "../types/etl";
import { enCurso, resumenFuente } from "../utils/resumenFuente";
import CargaEnCurso from "./CargaEnCurso.vue";
import EtlDiscardedModal from "./EtlDiscardedModal.vue";
import HistorialServicio from "./HistorialServicio.vue";
import ResumenFuente from "./ResumenFuente.vue";

/**
 * Fuente de catálogo con la misma navegación que las de proveedor: pestañas Resumen (en vez de
 * Datos, que viven en el catálogo), Historial, Pendientes de vincular (solo si la página los aporta en el slot)
 * y Configuración.
 */
const props = defineProps<{ proceso: ProcesoEtl; datos?: { to: string; etiqueta: string } | null }>();
const slots = defineSlots<{ pendientes?: () => unknown; configuracion: () => unknown }>();
const PESTANAS = computed(() => [
  { label: "Resumen", value: "resumen", slot: "resumen" as const },
  { label: "Historial", value: "historial", slot: "historial" as const },
  ...(slots.pendientes ? [{ label: "Pendientes de vincular", value: "pendientes", slot: "pendientes" as const }] : []),
  { label: "Configuración", value: "configuracion", slot: "configuracion" as const },
]);
// Desde Cargas, «Historial» llega con #historial: abre esa pestaña.
const pestana = ref(useRoute().hash === "#historial" ? "historial" : "resumen");
const { trabajos, cargando, error, reintentando, cargar, reintentar, registros, verRegistro } = useHistorialServicio(props.proceso);

const activa = computed(() => trabajos.value.find(enCurso));
const terminadas = computed(() => trabajos.value.filter((trabajo) => !enCurso(trabajo)));
const resumen = computed(() => resumenFuente(props.proceso, trabajos.value));
const irAlHistorial = () => { pestana.value = "historial"; };

const registroAbierto = ref<EjecucionHistorial | null>(null);
async function abrirRegistro(trabajo: EjecucionHistorial) {
  registroAbierto.value = trabajo;
  await verRegistro(trabajo.id);
}

const { loadSamples } = useEtlData();
const toast = useToast();
const descartes = ref<{ proceso: ProcesoEtl; muestras: MuestraDescartada[] } | null>(null);
async function verDescartes(trabajo: EjecucionHistorial) {
  const proceso = { ...props.proceso, latestJobId: trabajo.id, intento: trabajo.intento };
  try {
    descartes.value = { proceso, muestras: await loadSamples(proceso) };
  } catch {
    toast.add({ title: "No se pudieron cargar las filas con errores", color: "error" });
  }
}
</script>

<template>
  <div class="space-y-5">
    <UTabs v-model="pestana" :items="PESTANAS" variant="link" color="neutral">
      <template #resumen>
        <div class="space-y-5 pt-2">
          <ResumenFuente :datos="resumen" />
          <CargaEnCurso v-if="activa" :trabajo="activa" :eventos="registros[activa.id]" @historial="irAlHistorial" />
          <ULink v-if="datos" :to="datos.to" class="inline-flex items-center gap-1 text-sm underline underline-offset-4">
            {{ datos.etiqueta }}<UIcon name="i-lucide-arrow-right" class="size-3.5" />
          </ULink>
        </div>
      </template>
      <template #historial>
        <div class="pt-2">
          <HistorialServicio
            :trabajos="terminadas"
            :cargando="cargando"
            :error="error"
            :reintentando="reintentando"
            @actualizar="cargar"
            @registro="abrirRegistro"
            @descartes="verDescartes"
            @reintentar="reintentar"
          />
        </div>
      </template>
      <template v-if="slots.pendientes" #pendientes>
        <div class="space-y-4 pt-2">
          <p class="max-w-prose text-sm text-text-muted">Aeropuertos que una carga no reconoció. Indicá a cuál corresponden o rechazalos.</p>
          <slot name="pendientes" />
        </div>
      </template>
      <template #configuracion><div class="pt-2"><slot name="configuracion" /></div></template>
    </UTabs>
    <UModal
      :open="!!registroAbierto"
      :title="registroAbierto ? `Registro de la carga del ${formatearFechaHora(registroAbierto.iniciadoEn)}` : 'Registro'"
      @update:open="(abierto) => { if (!abierto) registroAbierto = null; }"
    >
      <template #body>
        <ol v-if="registroAbierto && registros[registroAbierto.id]?.length" class="space-y-1 text-sm">
          <li v-for="evento in registros[registroAbierto.id]" :key="evento.id" :class="{ 'text-error': evento.nivel === 'error', 'text-warning': evento.nivel === 'warn' }">
            <span class="tabular-nums text-text-muted">{{ formatearFechaHora(evento.creadoEn) }}</span> {{ evento.mensaje }}
          </li>
        </ol>
        <p v-else-if="registroAbierto && registros[registroAbierto.id]" class="text-sm text-text-muted">Esta carga no dejó registro.</p>
        <USkeleton v-else class="h-16 w-full" aria-label="Cargando el registro" />
      </template>
    </UModal>
    <EtlDiscardedModal :is-open="!!descartes" :proceso="descartes?.proceso ?? null" :muestras="descartes?.muestras ?? []" @close="descartes = null" />
  </div>
</template>
