<script setup lang="ts">
import VincularCorrespondencias from "~/shared/components/data/VincularCorrespondencias.vue";
import type { CorrespondenciaPendiente } from "~/shared/types/correspondencia";
import { useCorrespondenciasBts, type CorrespondenciaBts } from "../composables/useCorrespondenciasBts";

const { tipo, pendientes, total, pagina, cargando, error, cargar, vincular } = useCorrespondenciasBts();
onMounted(cargar);

const tipos = [
  { label: "Aeropuertos", value: "aeropuertos" },
  { label: "Aerolíneas", value: "operadores" },
];
const aviso = ref("");
const describir = (fila: CorrespondenciaBts): CorrespondenciaPendiente => ({
  clave: fila.identificador,
  titulo: fila.codigo || "Sin código",
  detalle: `Código de la fuente ${fila.identificador}`,
});
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <USelect v-model="tipo" :items="tipos" aria-label="Tipo de código BTS" class="w-56" :disabled="cargando" />
      <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" :loading="cargando" @click="cargar">Actualizar</UButton>
    </div>
    <p v-if="aviso" role="status" class="text-sm">{{ aviso }}</p>
    <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert" />
    <VincularCorrespondencias
      v-else
      v-model:pagina="pagina"
      :filas="pendientes"
      :total="total"
      :cargando="cargando"
      :describir="describir"
      :entidad="tipo === 'operadores' ? 'aerolineas' : 'aeropuertos'"
      :vincular="(fila, entidadId) => vincular(fila.identificador, entidadId)"
      etiqueta="Códigos BTS sin vincular"
      :vacio="{
        titulo: 'No hay códigos BTS pendientes de vincular',
        descripcion: 'Los códigos sin aeropuerto u operador en el catálogo aparecerán aquí.',
      }"
      @vinculada="aviso = 'Correspondencia guardada. Reintentá la carga del mes para incorporar sus operaciones.'"
    />
  </div>
</template>
