<script setup lang="ts">
import SelectorCatalogo from "~/features/catalogos/components/SelectorCatalogo.vue";
import {
  LIMITE_CORRESPONDENCIAS_BTS,
  useCorrespondenciasBts,
  type CorrespondenciaBts,
} from "../composables/useCorrespondenciasBts";

const { tipo, pendientes, total, pagina, cargando, error, cargar, vincular } = useCorrespondenciasBts();
onMounted(cargar);

const tipos = [
  { label: "Aeropuertos BTS", value: "aeropuertos" },
  { label: "Operadores DOT", value: "operadores" },
];
const seleccionada = ref<CorrespondenciaBts | null>(null);
const entidadId = ref<string | null>(null);
const guardando = ref(false);
const errorVinculo = ref("");
const aviso = ref("");

function abrir(fila: CorrespondenciaBts) {
  seleccionada.value = fila;
  entidadId.value = null;
  errorVinculo.value = "";
}
async function confirmar() {
  if (!seleccionada.value || !entidadId.value) return;
  guardando.value = true;
  errorVinculo.value = "";
  try {
    await vincular(seleccionada.value.identificador, entidadId.value);
    seleccionada.value = null;
    aviso.value = "Correspondencia guardada. Reintentá la carga del mes para incorporar sus operaciones.";
  } catch {
    errorVinculo.value = "No se pudo guardar la correspondencia.";
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <USelect v-model="tipo" :items="tipos" aria-label="Tipo de código BTS" class="w-56" :disabled="cargando" />
      <UButton variant="ghost" color="neutral" :loading="cargando" @click="cargar">Actualizar</UButton>
    </div>
    <p v-if="aviso" role="status" class="text-sm">{{ aviso }}</p>
    <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert" />
    <UEmpty
      v-else-if="!cargando && !pendientes.length"
      variant="naked"
      icon="i-lucide-link-2"
      title="No hay códigos BTS pendientes de vincular"
      description="Los códigos sin aeropuerto u operador en el catálogo aparecerán aquí."
    />
    <ul v-else class="divide-y divide-border-subtle" :aria-busy="cargando" aria-label="Códigos BTS sin vincular">
      <li v-for="fila in pendientes" :key="fila.identificador" class="flex items-center justify-between gap-4 py-2">
        <span>{{ fila.codigo || "Sin código" }} <span class="text-text-muted">· ID BTS {{ fila.identificador }}</span></span>
        <UButton color="neutral" variant="outline" size="sm" @click="abrir(fila)">Vincular</UButton>
      </li>
    </ul>
    <div v-if="total > LIMITE_CORRESPONDENCIAS_BTS" class="flex items-center justify-end gap-3">
      <UPagination v-model:page="pagina" :total="total" :items-per-page="LIMITE_CORRESPONDENCIAS_BTS" :disabled="cargando" />
    </div>

    <UModal
      :open="!!seleccionada"
      :title="seleccionada ? `Vincular ${seleccionada.codigo || seleccionada.identificador}` : 'Vincular código BTS'"
      :description="seleccionada ? `ID BTS ${seleccionada.identificador}. Elegí la entidad del catálogo que le corresponde.` : undefined"
      :dismissible="!guardando"
      @update:open="(abierto) => { if (!abierto) seleccionada = null; }"
    >
      <template #body>
        <form v-if="seleccionada" class="space-y-4" @submit.prevent="confirmar">
          <p v-if="errorVinculo" role="alert" class="text-sm text-error">{{ errorVinculo }}</p>
          <UFormField :label="tipo === 'operadores' ? 'Aerolínea' : 'Aeropuerto'" required>
            <SelectorCatalogo
              v-model="entidadId"
              :recurso="tipo === 'operadores' ? 'aerolineas' : 'aeropuertos'"
              :label="tipo === 'operadores' ? 'Aerolínea del código BTS' : 'Aeropuerto del código BTS'"
              :disabled="guardando"
            />
          </UFormField>
          <div class="flex flex-wrap justify-end gap-2">
            <UButton type="button" color="neutral" variant="ghost" :disabled="guardando" @click="seleccionada = null">Cancelar</UButton>
            <UButton type="submit" :loading="guardando" :disabled="!entidadId">Confirmar vínculo</UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
