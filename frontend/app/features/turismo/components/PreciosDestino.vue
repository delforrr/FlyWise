<script setup lang="ts">
import type { PreciosDestino } from "../types/turismo";

/**
 * Precios orientativos por mes desde un origen (RF-04.1), de menor a mayor. El origen se
 * elige con su código IATA; pedir los precios lo resuelve la página.
 */
const props = defineProps<{ precios: PreciosDestino; actualizando?: boolean }>();
const origen = defineModel<string | null>("origen", { required: true });

const borrador = ref(props.precios.origen);
watch(() => props.precios.origen, (valor) => { borrador.value = valor; });
const codigo = computed(() => borrador.value.trim().toUpperCase());
const valido = computed(() => /^[A-Z0-9]{3}$/.test(codigo.value));
function cotizar() {
  if (valido.value && codigo.value !== props.precios.origen) origen.value = codigo.value;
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
    <form class="flex flex-wrap items-end gap-2" @submit.prevent="cotizar">
      <label class="flex items-center gap-2 text-sm text-text-muted">
        Desde
        <UInput v-model="borrador" size="sm" maxlength="3" placeholder="EZE" autocomplete="off" class="w-20 font-mono uppercase" aria-label="Aeropuerto de origen (código IATA)" />
      </label>
      <UButton type="submit" size="sm" icon="i-lucide-search" label="Cotizar" :disabled="!valido || codigo === precios.origen" />
      <span v-if="borrador && !valido" class="text-xs text-warning">Usá el código IATA de 3 letras.</span>
      <UIcon v-if="actualizando" name="i-lucide-loader-circle" class="mb-2 size-4 animate-spin text-text-muted" aria-hidden="true" />
    </form>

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
