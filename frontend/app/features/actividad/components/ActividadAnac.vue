<script setup lang="ts">
import { onMounted } from "vue";
import { useActividadAnac } from "../composables/useActividadAnac";
import ActividadConfiguracion from "./ActividadConfiguracion.vue";
import ActividadCorrespondencias from "./ActividadCorrespondencias.vue";
import ActividadEjecuciones from "./ActividadEjecuciones.vue";
import ActividadResultados from "./ActividadResultados.vue";

const MOVIMIENTOS = [
  { label: "Todos", value: "todos" },
  { label: "Despegue", value: "DESPEGUE" },
  { label: "Aterrizaje", value: "ATERRIZAJE" },
];
const {
  filtros, conectividad, pagina, paginaIdentidades, vistaConectividad, periodoConsultado,
  resultado, revisiones, ejecuciones, identidades, configuracion, seleccionadas, muestras, ejecucionMuestras, intentoMuestras,
  cargando, guardando, error, aviso, buscador,
  cargar, consultar, irAPagina, cambiarCorrespondencias, cargarConfiguracion, guardarConfiguracion, ejecutar, vincular, verMuestras,
} = useActividadAnac();
const { termino, opciones, buscando } = buscador;
const desplegable = { trailingIcon: "group-data-[state=open]:rotate-180" };

onMounted(async () => {
  await cargar();
  await cargarConfiguracion();
});
</script>

<template>
  <section class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <!-- Atribución exigida por la licencia de los datos abiertos de ANAC. -->
      <p class="text-sm text-text-muted">Fuente: ANAC, licencia CC BY 4.0.</p>
      <div class="ms-auto flex gap-2">
        <UButton color="neutral" variant="outline" :loading="cargando" @click="cargar">Actualizar</UButton>
        <UButton color="neutral" :disabled="guardando || cargando" @click="ejecutar()">Importar mes</UButton>
      </div>
    </div>
    <p v-if="error" role="alert" class="text-error">{{ error }}</p>
    <p v-if="aviso" role="status" class="text-sm">{{ aviso }}</p>
    <form aria-label="Consultar actividad" class="space-y-4 rounded-lg bg-surface-card p-4 sm:p-5" @submit.prevent="consultar">
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <UFormField label="Mes UTC" class="col-span-2 sm:col-span-1">
          <UInput v-model="filtros.periodo" class="w-full" type="month" required min="1900-01" max="2099-12" />
        </UFormField>
        <UFormField label="Aeropuerto ANAC"><UInput v-model="filtros.aeropuerto" class="w-full" placeholder="Código, p. ej. AER" /></UFormField>
        <UFormField label="Operador"><UInput v-model="filtros.operador" class="w-full" placeholder="Nombre en la fuente" /></UFormField>
        <UFormField label="Clasificación"><UInput v-model="filtros.clasificacion" class="w-full" placeholder="Doméstico" /></UFormField>
        <UFormField label="Calidad"><UInput v-model="filtros.calidad" class="w-full" placeholder="PROVISORIO" /></UFormField>
        <UFormField label="Movimiento" class="col-span-2 sm:col-span-1">
          <USelect v-model="filtros.movimiento" class="w-full" :items="MOVIMIENTOS" />
        </UFormField>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
        <UCheckbox v-model="conectividad" label="Conectividad · solo despegues" />
        <UButton type="submit" icon="i-lucide-search" color="neutral" :loading="cargando">Consultar</UButton>
      </div>
    </form>
    <div v-if="cargando" role="status" class="py-6">Consultando movimientos…</div>
    <ActividadResultados
      v-else-if="resultado"
      :resultado="resultado"
      :vista-conectividad="vistaConectividad"
      :periodo-consultado="periodoConsultado"
      :pagina="pagina"
      :cargando="cargando"
      @pagina="irAPagina"
    />
    <UCollapsible class="border-t border-border-subtle pt-3">
      <UButton variant="ghost" color="neutral" trailing-icon="i-lucide-chevron-down" class="group" :ui="desplegable">
        Programación mensual y ficha de origen
      </UButton>
      <template #content>
        <ActividadConfiguracion v-if="configuracion" v-model="configuracion" :guardando="guardando" @guardar="guardarConfiguracion" />
      </template>
    </UCollapsible>
    <UCollapsible class="border-t border-border-subtle pt-3" :default-open="true">
      <UButton variant="ghost" color="neutral" trailing-icon="i-lucide-chevron-down" class="group" :ui="desplegable">
        Ejecuciones, descartes y revisiones
      </UButton>
      <template #content>
        <ActividadEjecuciones
          v-model:intento="intentoMuestras"
          :ejecuciones="ejecuciones"
          :revisiones="revisiones"
          :muestras="muestras"
          :ejecucion-muestras="ejecucionMuestras"
          :guardando="guardando"
          @ver-muestras="verMuestras"
          @reintentar="ejecutar"
        />
      </template>
    </UCollapsible>
    <UCollapsible class="border-t border-border-subtle pt-3">
      <UButton variant="ghost" color="neutral" trailing-icon="i-lucide-chevron-down" class="group" :ui="desplegable">
        Correspondencias de aeropuertos ANAC
      </UButton>
      <template #content>
        <ActividadCorrespondencias
          v-model:seleccionadas="seleccionadas"
          v-model:termino="termino"
          :identidades="identidades"
          :opciones="opciones"
          :buscando="buscando"
          :pagina="paginaIdentidades"
          :cargando="cargando"
          :guardando="guardando"
          @vincular="vincular"
          @pagina="cambiarCorrespondencias"
        />
      </template>
    </UCollapsible>
  </section>
</template>
