<script setup lang="ts">
import VincularCorrespondencias from "~/shared/components/data/VincularCorrespondencias.vue";
import { computed, onMounted, ref } from "vue";
import type { CorrespondenciaPendiente, RechazoCorrespondencias } from "~/shared/types/correspondencia";
import { useCorrespondenciasBts, type CorrespondenciaBts } from "../composables/useCorrespondenciasBts";

const { tipo, estado, pendientes, total, pagina, cargando, error, cargar, vincular, cambiarRechazo, rechazarTodo } = useCorrespondenciasBts();
onMounted(cargar);

const tipos = [
  { label: "Aeropuertos", value: "aeropuertos" },
  { label: "Aerolíneas", value: "operadores" },
];
const estados = [
  { label: "Pendientes", value: "pendiente" },
  { label: "Rechazados", value: "rechazada" },
];
const aviso = ref("");
const rechazo = computed<RechazoCorrespondencias<CorrespondenciaBts>>(() => ({
  rechazados: estado.value === "rechazada",
  nombre: tipo.value === "operadores" ? "códigos de aerolínea" : "códigos de aeropuerto",
  cambiar: (fila, rechazado) => cambiarRechazo(fila.identificador, rechazado),
  rechazarTodo,
}));
const describir = (fila: CorrespondenciaBts): CorrespondenciaPendiente => ({
  clave: fila.identificador,
  titulo: fila.codigo || "Sin código",
  detalle: `Código de la fuente ${fila.identificador}`,
});
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap gap-2">
        <USelect v-model="tipo" :items="tipos" aria-label="Tipo de código BTS" class="w-56" :disabled="cargando" />
        <USelect v-model="estado" :items="estados" aria-label="Estado de los códigos BTS" class="w-40" :disabled="cargando" />
      </div>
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
      :rechazo="rechazo"
      :etiqueta="estado === 'rechazada' ? 'Códigos BTS rechazados' : 'Códigos BTS sin vincular'"
      :vacio="estado === 'rechazada' ? { titulo: 'No hay códigos BTS rechazados' } : {
        titulo: 'No hay códigos BTS pendientes de vincular',
        descripcion: 'Los códigos sin aeropuerto u operador en el catálogo aparecerán aquí.',
      }"
      @vinculada="aviso = 'Correspondencia guardada. Reintentá la carga del mes para incorporar sus operaciones.'"
    />
  </div>
</template>
