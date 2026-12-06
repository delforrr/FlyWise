<script setup lang="ts">
import { onMounted } from "vue";
import { formatearCantidad } from "~/shared/utils/formato";
import { useOag } from "../composables/useOag";
import type { EjecucionOag } from "../types/oag";

const { estado, ejecuciones, cargando, guardando, error, aviso, bloqueo, esperaCuotaSegundos, cargar, ejecutar, reintentar } = useOag();

const COLOR_ESTADO = { completed: "success", failed: "error", running: "info", pending: "info", ready: "warning" } as const;
const ETIQUETA_ESTADO = { completed: "Completada", failed: "Fallida", running: "En curso", pending: "En cola", ready: "Lista para publicar" } as const;
const tramo = (e: EjecucionOag) => (e.origenCodigo && e.destinoCodigo ? `${e.origenCodigo} → ${e.destinoCodigo}` : "Tramos configurados");
const reintentable = (e: EjecucionOag) => e.estado === "failed" || e.estado === "completed";

onMounted(cargar);
</script>

<template>
  <section class="space-y-5" aria-label="Carga OAG">
    <div class="flex flex-wrap items-center gap-3">
      <p class="text-sm text-text-muted">
        Carga el último mes cerrado de los tramos configurados en Servicios.
      </p>
      <div class="ms-auto flex gap-2">
        <UButton color="neutral" variant="outline" icon="i-lucide-refresh-cw" :loading="cargando" @click="cargar">Actualizar</UButton>
        <UButton color="neutral" icon="i-lucide-play" :disabled="guardando || cargando || !!bloqueo" @click="ejecutar">Ejecutar carga</UButton>
      </div>
    </div>

    <div v-if="estado" class="flex flex-wrap gap-2" aria-label="Estado de OAG">
      <UBadge :color="estado.credencialConfigurada ? 'success' : 'error'" variant="subtle" :label="estado.credencialConfigurada ? 'Credencial configurada' : 'Sin credencial'" />
      <UBadge :color="estado.pausado ? 'warning' : 'success'" variant="subtle" :label="estado.pausado ? 'Servicio pausado' : 'Servicio activo'" />
      <UBadge :color="esperaCuotaSegundos ? 'warning' : 'neutral'" variant="subtle" :label="esperaCuotaSegundos ? `Cuota: espera de ${esperaCuotaSegundos} s` : 'Cuota disponible'" />
    </div>
    <UAlert v-if="bloqueo" color="warning" variant="subtle" icon="i-lucide-triangle-alert" :description="bloqueo" />
    <p v-if="error" role="alert" class="text-error">{{ error }}</p>
    <p v-if="aviso" role="status" class="text-sm">{{ aviso }}</p>

    <UProgress v-if="cargando && !ejecuciones.length" :model-value="null" size="xs" aria-label="Cargando ejecuciones OAG" />
    <ul v-else-if="ejecuciones.length" class="divide-y divide-border-subtle">
      <li v-for="ejecucion in ejecuciones" :key="ejecucion.id" class="flex flex-wrap items-center gap-3 py-3 text-sm">
        <UBadge :color="COLOR_ESTADO[ejecucion.estado as keyof typeof COLOR_ESTADO] ?? 'neutral'" variant="subtle" :label="ETIQUETA_ESTADO[ejecucion.estado as keyof typeof ETIQUETA_ESTADO] ?? ejecucion.estado" />
        <span class="min-w-0 flex-1">
          {{ ejecucion.periodo ?? "—" }} · {{ tramo(ejecucion) }} · Intento {{ ejecucion.intento }} ·
          {{ formatearCantidad(ejecucion.filasProcesadas) }} procesadas / {{ formatearCantidad(ejecucion.filasDescartadas) }} descartadas
          <span v-if="ejecucion.mensajeError" class="block text-error">{{ ejecucion.mensajeError }}</span>
        </span>
        <UButton v-if="reintentable(ejecucion)" color="neutral" variant="outline" :disabled="guardando" @click="reintentar(ejecucion.id)">Reintentar</UButton>
      </li>
    </ul>
    <UEmpty v-else variant="naked" icon="i-lucide-calendar-clock" title="Todavía no hay ejecuciones OAG." />
  </section>
</template>
