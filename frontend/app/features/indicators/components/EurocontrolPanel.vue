<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useEurocontrol } from "../composables/useEurocontrol";
import ChipsEstadoServicio from "~/shared/components/data/ChipsEstadoServicio.vue";
import { LIMITE_PAGINA } from "~/shared/services/http";
import { OPCIONES_PRODUCTO, TODOS, opcionesAmbito, opcionesGranularidad } from "../utils/presentacionEurocontrol";
import EurocontrolFuentes from "./EurocontrolFuentes.vue";
import EurocontrolIndicadores from "./EurocontrolIndicadores.vue";

defineProps<{ embedded?: boolean }>();
const {
  filtros, pagina, indicadores, total, fuentes, paginaInstantaneas, totalInstantaneas, opcionesInstantaneas,
  cargando, cargandoInstantaneas, error, aviso,
  consultar, irAPagina, cargarInstantaneas, actualizar, cambiarProducto, accionFuente, guardarFuente,
} = useEurocontrol();

// Los selectores no admiten el valor vacío: "todos"/"ultima" lo representan.
const conTodos = (clave: "ambito" | "granularidad") => computed({
  get: () => filtros[clave] || TODOS,
  set: (valor: string) => { filtros[clave] = valor === TODOS ? "" : valor; },
});
const ambito = conTodos("ambito");
const granularidad = conTodos("granularidad");
const instantanea = computed({
  get: () => filtros.instantaneaId || "ultima",
  set: (valor: string) => { filtros.instantaneaId = valor === "ultima" ? "" : valor; },
});
const pausadas = computed(() => fuentes.value.filter(fuente => fuente.pausado).length);
onMounted(actualizar);
</script>

<template>
  <section
    class="space-y-5"
    :aria-labelledby="embedded ? undefined : 'eurocontrol-title'"
    :aria-label="embedded ? 'Indicadores EUROCONTROL' : undefined"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div v-if="!embedded">
        <h1 id="eurocontrol-title" class="text-xl font-semibold">Indicadores EUROCONTROL</h1>
        <p class="text-sm text-text-muted">Puntualidad publicada por red, país y aeropuerto.</p>
      </div>
      <UButton
        color="neutral"
        variant="ghost"
        :class="embedded ? 'ms-auto' : ''"
        class="rounded border border-border-subtle px-3 py-2 text-sm"
        :disabled="cargando"
        @click="actualizar"
      >
        Actualizar
      </UButton>
    </div>
    <ChipsEstadoServicio
      v-if="fuentes.length"
      etiqueta="Estado de EUROCONTROL"
      :pausado="pausadas === fuentes.length"
      :parcial="pausadas > 0"
    />
    <p v-if="error" role="alert" class="text-error">{{ error }}</p>
    <p v-if="aviso" role="status" class="text-sm">{{ aviso }}</p>
    <EurocontrolFuentes :fuentes="fuentes" :guardar="guardarFuente" @accion="accionFuente" />
    <form class="space-y-4 rounded-lg bg-surface-card p-4 sm:p-5" @submit.prevent="consultar">
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <UFormField label="Producto">
          <USelect v-model="filtros.producto" aria-label="Producto" class="w-full" :items="OPCIONES_PRODUCTO" @update:model-value="cambiarProducto" />
        </UFormField>
        <UFormField label="Ámbito">
          <USelect v-model="ambito" :items="opcionesAmbito(filtros.producto)" class="w-full" />
        </UFormField>
        <UFormField label="Granularidad">
          <USelect v-model="granularidad" :items="opcionesGranularidad(filtros.producto)" aria-label="Granularidad" class="w-full" />
        </UFormField>
        <UFormField label="Mes de cierre">
          <UInput v-model="filtros.mes" type="month" class="w-full" />
        </UFormField>
        <UFormField label="Entidad">
          <UInput v-model="filtros.entidad" placeholder="Código ICAO o país exacto" class="w-full" />
        </UFormField>
        <UFormField label="Instantánea">
          <USelect v-model="instantanea" :items="opcionesInstantaneas" aria-label="Instantánea" class="w-full" />
        </UFormField>
      </div>
      <!-- Las instantáneas llegan de a veinte, de la más reciente a la más antigua. -->
      <div v-if="totalInstantaneas > LIMITE_PAGINA" class="flex items-center gap-2 text-xs">
        <UButton
          color="neutral"
          variant="ghost"
          :disabled="cargandoInstantaneas || paginaInstantaneas <= 1"
          @click="cargarInstantaneas(paginaInstantaneas - 1)"
        >
          Más recientes
        </UButton>
        <UButton
          color="neutral"
          variant="ghost"
          :disabled="cargandoInstantaneas || paginaInstantaneas * LIMITE_PAGINA >= totalInstantaneas"
          @click="cargarInstantaneas(paginaInstantaneas + 1)"
        >
          Más antiguas
        </UButton>
      </div>
      <UButton color="neutral" icon="i-lucide-search" type="submit" :disabled="cargando">Consultar</UButton>
    </form>
    <p class="text-sm text-text-muted">«Programaciones no operadas» es el contador nativo MISSING_SCHED_FLIGHTS. No son cancelaciones.</p>
    <EurocontrolIndicadores :indicadores="indicadores" :total="total" :pagina="pagina" :cargando="cargando" @pagina="irAPagina" />
  </section>
</template>
