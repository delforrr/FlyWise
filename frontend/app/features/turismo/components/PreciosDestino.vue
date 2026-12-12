<script setup lang="ts">
import SelectorAeropuerto from "~/shared/components/pickers/SelectorAeropuerto.vue";
import type { Aeropuerto } from "~/shared/types/airport";
import type { PreciosDestino } from "../types/turismo";

/**
 * Precios orientativos por mes desde un origen (RF-04.1), de menor a mayor. El origen se
 * busca por nombre, ciudad, país o código, con el mismo selector que la portada; la
 * cotización usa su IATA y pedir los precios lo resuelve la página.
 */
const props = defineProps<{ precios: PreciosDestino; actualizando?: boolean }>();
const origen = defineModel<string | null>("origen", { required: true });

/** Id del aeropuerto elegido; arranca en el origen que se cotizó. */
const elegido = ref<string | null | undefined>(props.precios.origenAeropuerto?.id);
watch(() => props.precios.origenAeropuerto?.id, (id) => { elegido.value = id; });
const referencia = computed(() => props.precios.origenAeropuerto
  ? { id: props.precios.origenAeropuerto.id, nombre: props.precios.origenAeropuerto.nombre, iata: props.precios.origenAeropuerto.iata }
  : null);

/** Solo se cotiza desde aeropuertos con IATA: es el código que entiende la fuente. */
function cotizar(aeropuerto: Aeropuerto) {
  if (/^[A-Z0-9]{3}$/.test(aeropuerto.iata) && aeropuerto.iata !== props.precios.origen) origen.value = aeropuerto.iata;
}

const moneda = computed(() => new Intl.NumberFormat("es-AR", { style: "currency", currency: props.precios.moneda, maximumFractionDigits: 0 }));
const nombreMes = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
const mes = (valor: string) => {
  const anio = Number(valor.slice(0, 4));
  const numero = Number(valor.slice(5, 7));
  return nombreMes.format(new Date(Date.UTC(anio, numero - 1, 1)));
};
// La fecha local del aeropuerto, tal como la informa la fuente: sin convertir de zona.
const dia = (valor: string | null) => (valor ? `${valor.slice(8, 10)}/${valor.slice(5, 7)}` : null);
const escalas = (cantidad: number) => (cantidad === 0 ? "Directo" : cantidad === 1 ? "1 escala" : `${cantidad} escalas`);
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center gap-2">
      <div class="flex max-w-md flex-1 items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-1.5">
        <UIcon name="i-lucide-plane-takeoff" class="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span class="text-sm text-text-muted">Desde</span>
        <SelectorAeropuerto
          v-model="elegido"
          mode="hero"
          label="Aeropuerto de origen"
          placeholder="Aeropuerto, ciudad o IATA"
          :referencia="referencia"
          @elegido="cotizar"
        />
      </div>
      <UIcon v-if="actualizando" name="i-lucide-loader-circle" class="size-4 animate-spin text-text-muted" aria-label="Cotizando" />
    </div>

    <p v-if="!precios.precios.length" class="text-sm text-text-muted">
      Aviasales no tiene precios recientes de {{ precios.origen }} a {{ precios.destino }}. Probá con otro origen.
    </p>
    <ol v-else class="divide-y divide-border-subtle/70" :class="{ 'opacity-60': actualizando }" :aria-busy="actualizando" :aria-label="`Precios de ${precios.origen} a ${precios.destino}, del más barato al más caro`">
      <li v-for="(precio, indice) in precios.precios" :key="precio.mes" class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
        <span class="w-36 text-sm font-medium capitalize text-text-main">{{ mes(precio.mes) }}</span>
        <span class="text-base font-semibold tabular-nums text-text-main">{{ moneda.format(precio.precio) }}</span>
        <UBadge v-if="indice === 0 && precios.precios.length > 1" color="success" variant="subtle" size="sm">Más barato</UBadge>
        <span class="text-xs text-text-muted">
          {{ precio.nombreAerolinea ?? precio.aerolinea ?? "Aerolínea sin informar" }}<template v-if="precio.aerolinea && precio.nombreAerolinea"> ({{ precio.aerolinea }})</template>
          · {{ escalas(precio.escalas) }}
          <template v-if="dia(precio.salida)"> · sale {{ dia(precio.salida) }}</template>
          <template v-if="dia(precio.regreso)">, vuelve {{ dia(precio.regreso) }}</template>
        </span>
      </li>
    </ol>
  </div>
</template>
