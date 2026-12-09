<script setup lang="ts">
import type { DetalleOperacion, EstadoOperacion, Vuelo } from "../types/operaciones";
import { colorDemora, etiquetasEstado, horarioUtc } from "../utils/presentacionOperaciones";

defineProps<{
  vuelo: Vuelo;
  detalle: DetalleOperacion | null;
  cargando: boolean;
  error: string;
}>();
const emit = defineEmits<{ cerrar: []; recargar: [] }>();

// Color y símbolo de cada resultado; 
const presentacionEstado: Record<EstadoOperacion, { color: "success" | "error" | "warning" | "neutral"; icono: string }> = {
  ARRIVED: { color: "success", icono: "i-lucide-plane-landing" },
  CANCELLED: { color: "error", icono: "i-lucide-ban" },
  DIVERTED: { color: "warning", icono: "i-lucide-corner-up-right" },
  UNKNOWN: { color: "neutral", icono: "i-lucide-circle-help" },
};
const porcentaje = (valor: number) => Math.round(valor * 100) / 100;
</script>

<template>
  <UModal
    :open="true"
    :title="`Operación ${vuelo.numeroVuelo}`"
    :description="`${vuelo.fechaVuelo} · ${vuelo.aerolinea.nombre}`"
    :ui="{ content: 'sm:max-w-3xl' }"
    @update:open="(abierto: boolean) => !abierto && emit('cerrar')"
  >
    <template #body>
      <div class="space-y-5" :aria-busy="cargando">
        <UAlert v-if="error" color="error" :description="error" role="alert">
          <template #actions><UButton color="neutral" variant="outline" @click="emit('recargar')">Volver a cargar</UButton></template>
        </UAlert>
        <p v-else-if="cargando" role="status" class="text-text-muted">Cargando operación…</p>
        <template v-else-if="detalle">
          <section class="flex flex-wrap items-center gap-3 rounded-lg border border-border-subtle p-4" aria-label="Resumen de la ruta">
            <div class="flex items-center gap-3 text-xl font-semibold tabular-nums">
              <span>{{ detalle.origen.iata ?? detalle.origen.nombre }}</span>
              <UIcon name="i-lucide-plane" class="size-5 text-primary" aria-hidden="true" />
              <span>{{ detalle.destino.iata ?? detalle.destino.nombre }}</span>
            </div>
            <UBadge :color="presentacionEstado[detalle.estado].color" variant="subtle" class="ml-auto gap-1.5">
              <UIcon :name="presentacionEstado[detalle.estado].icono" class="size-4" aria-hidden="true" />
              {{ etiquetasEstado[detalle.estado] }}
            </UBadge>
            <p class="w-full text-sm text-text-muted">{{ detalle.origen.nombre }} → {{ detalle.destino.nombre }}</p>
          </section>

          <section class="grid gap-3 sm:grid-cols-2" aria-label="Horarios">
            <div class="rounded-lg border border-border-subtle p-4 space-y-1">
              <h3 class="flex items-center gap-2 text-sm font-medium text-text-muted">
                <UIcon name="i-lucide-plane-takeoff" class="size-4" aria-hidden="true" />Salida
              </h3>
              <p class="text-sm"><span class="text-text-muted">Programada · </span>{{ horarioUtc(detalle.horarios?.salidaProgramadaUtc) }}</p>
              <p class="text-sm"><span class="text-text-muted">Real · </span>{{ horarioUtc(detalle.horarios?.salidaRealUtc) }}</p>
            </div>
            <div class="rounded-lg border border-border-subtle p-4 space-y-1">
              <h3 class="flex items-center gap-2 text-sm font-medium text-text-muted">
                <UIcon name="i-lucide-plane-landing" class="size-4" aria-hidden="true" />Llegada
              </h3>
              <p class="text-sm"><span class="text-text-muted">Programada · </span>{{ horarioUtc(detalle.horarios?.llegadaProgramadaUtc) }}</p>
              <p class="text-sm"><span class="text-text-muted">Real · </span>{{ horarioUtc(detalle.horarios?.llegadaRealUtc) }}</p>
              <p class="flex items-center gap-2 pt-1 text-sm">
                <span class="text-text-muted">Demora de llegada</span>
                <UBadge
                  v-if="detalle.demoraLlegadaMinutos !== null" :color="colorDemora(detalle.demoraLlegadaMinutos)" variant="subtle"
                  class="font-mono tabular-nums rounded-full">{{ detalle.demoraLlegadaMinutos }} min</UBadge>
                <span v-else>Sin dato</span>
              </p>
            </div>
          </section>

          <section class="flex items-start gap-2 text-sm" aria-label="Procedencia">
            <UIcon name="i-lucide-database" class="mt-0.5 size-4 text-text-muted" aria-hidden="true" />
            <p>
              <span class="text-text-muted">Procedencia · </span>{{ detalle.fuente }}<span v-if="detalle.ejecucionId" class="text-text-muted"> · ejecución {{ detalle.ejecucionId }}</span>
            </p>
          </section>

          <section class="space-y-3 border-t border-border-subtle pt-4" aria-labelledby="otp-titulo">
            <h3 id="otp-titulo" class="flex items-center gap-2 font-semibold">
              <UIcon name="i-lucide-gauge" class="size-4 text-primary" aria-hidden="true" />
              Puntualidad de esta ruta y aerolínea · {{ detalle.fechaVuelo.slice(0, 7) }}
            </h3>
            <template v-if="detalle.metrica">
              <p class="text-3xl font-semibold tabular-nums">
                {{ detalle.metrica.otp15 === null ? "Sin denominador" : `${porcentaje(detalle.metrica.otp15)}%` }}
              </p>
              <dl class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <div class="rounded-md bg-surface-card p-2"><dt class="text-text-muted">Total</dt><dd class="tabular-nums">{{ detalle.metrica.vuelosTotales }} operaciones</dd></div>
                <div class="rounded-md bg-surface-card p-2"><dt class="text-text-muted">Puntuales</dt><dd class="tabular-nums">{{ detalle.metrica.vuelosPuntuales }} puntuales</dd></div>
                <div class="rounded-md bg-surface-card p-2"><dt class="text-text-muted">Canceladas</dt><dd class="tabular-nums">{{ detalle.metrica.vuelosCancelados }} canceladas</dd></div>
                <div class="rounded-md bg-surface-card p-2"><dt class="text-text-muted">Desviadas</dt><dd class="tabular-nums">{{ detalle.metrica.vuelosDesviados }} desviadas</dd></div>
              </dl>
              <UBadge v-if="detalle.metrica.pendiente" color="warning" variant="subtle" role="status">
                Actualización pendiente. Se conserva el último cálculo válido.
              </UBadge>
              <UAlert v-if="detalle.metrica.errorActualizacion" color="error" variant="soft" :description="detalle.metrica.errorActualizacion" role="alert" />
              <UAlert v-else-if="detalle.metrica.conErrorActualizacion" color="error" variant="soft" description="La última actualización falló. Un administrador puede revisarla en Monitoreo." role="alert" />
              <p class="text-sm text-text-muted">
                Fuentes: {{ detalle.metrica.fuentes.join(", ") || "Sin operaciones vigentes" }} ·
                Último cálculo: {{ detalle.metrica.actualizadoEn ? detalle.metrica.actualizadoEn + " UTC" : "Todavía no publicado" }}
              </p>
            </template>
            <p v-else class="text-sm text-text-muted">Sin cálculo publicado todavía.</p>
          </section>
        </template>
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" @click="emit('cerrar')">Cerrar</UButton>
    </template>
  </UModal>
</template>
