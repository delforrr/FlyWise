<script setup lang="ts">
import { useCambiosFuente } from "../composables/useCambiosFuente";
import type { CambioFuente } from "../services/etlService";
import type { PoblacionOperacion, ServicioOperaciones } from "../types/etl";

const props = defineProps<{ procesoId: string; proveedor: ServicioOperaciones["proveedor"] }>();
const autorizadas = defineModel<PoblacionOperacion[]>({ required: true });
const { cambios, cargando, error, pagina, limite, cargar } = useCambiosFuente(() => props.procesoId);

const clave = ({ origenId, destinoId, aerolineaId }: PoblacionOperacion) => JSON.stringify([origenId, destinoId, aerolineaId]);
const fuenteActual = ({ ejecucionEtl, fuentes }: CambioFuente) =>
  ejecucionEtl?.fuente || (Array.isArray(fuentes) && fuentes.join(", ")) || "Fuente histórica";

function seleccionar({ origenId, destinoId, aerolineaId }: CambioFuente, activa: boolean) {
  const poblacion = { origenId, destinoId, aerolineaId };
  const restantes = autorizadas.value.filter((item) => clave(item) !== clave(poblacion));
  autorizadas.value = activa ? [...restantes, poblacion] : restantes;
}
</script>

<template>
  <div class="space-y-3">
    <UButton type="button" variant="outline" color="neutral" size="sm" :loading="cargando" @click="cargar(1)">Revisar cambios de fuente</UButton>
    <p v-if="error" role="alert">No se pudieron consultar las publicaciones vigentes.</p>
    <UCheckbox
      v-for="cambio in cambios"
      :key="clave(cambio)"
      :model-value="autorizadas.some(item => clave(item) === clave(cambio))"
      :label="`Autorizar ${cambio.origen.iata || cambio.origen.nombre} → ${cambio.destino.iata || cambio.destino.nombre} · ${cambio.aerolinea.nombre} · ${fuenteActual(cambio)} → ${proveedor}`"
      @update:model-value="valor => seleccionar(cambio, valor === true)"
    />
    <div v-if="pagina > 1 || cambios.length === limite" class="flex gap-2">
      <UButton type="button" size="sm" variant="ghost" :disabled="pagina === 1 || cargando" @click="cargar(pagina - 1)">Anterior</UButton>
      <UButton type="button" size="sm" variant="ghost" :disabled="cambios.length < limite || cargando" @click="cargar(pagina + 1)">Siguiente</UButton>
    </div>
    <p v-if="autorizadas.length" role="status">{{ autorizadas.length }} cambios autorizados para esta ejecución.</p>
  </div>
</template>
