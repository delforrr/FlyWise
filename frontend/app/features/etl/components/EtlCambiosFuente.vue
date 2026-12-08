<script setup lang="ts">
import { useCambiosFuente } from "../composables/useCambiosFuente";
import type { CambioFuente } from "../services/etlService";
import type { PoblacionOperacion, ServicioOperaciones } from "../types/etl";

const props = defineProps<{ procesoId: string; periodo: string; proveedor: ServicioOperaciones["proveedor"] }>();
const autorizadas = defineModel<PoblacionOperacion[]>({ required: true });
const { cambios, total, cargando, error, pagina, limite, cargar } = useCambiosFuente(() => props.procesoId, () => props.periodo);

const clave = ({ origenId, destinoId, aerolineaId }: PoblacionOperacion) => JSON.stringify([origenId, destinoId, aerolineaId]);
const fuenteActual = ({ ejecucion, fuentes }: CambioFuente) =>
  ejecucion?.servicio?.proveedor || fuentes.join(", ") || "Fuente histórica";

function seleccionar({ origenId, destinoId, aerolineaId }: CambioFuente, activa: boolean) {
  const poblacion = { origenId, destinoId, aerolineaId };
  const restantes = autorizadas.value.filter((item) => clave(item) !== clave(poblacion));
  autorizadas.value = activa ? [...restantes, poblacion] : restantes;
}
</script>

<template>
  <div class="space-y-3">
    <UButton type="button" variant="outline" color="neutral" size="sm" :loading="cargando" @click="cargar(1)">Revisar cambios de fuente</UButton>
    <p v-if="error" role="alert">{{ error }}</p>
    <UCheckbox
      v-for="cambio in cambios"
      :key="clave(cambio)"
      :model-value="autorizadas.some(item => clave(item) === clave(cambio))"
      :label="`Autorizar ${cambio.origen.iata || cambio.origen.nombre} → ${cambio.destino.iata || cambio.destino.nombre} · ${cambio.aerolinea.nombre} · ${fuenteActual(cambio)} → ${proveedor}`"
      @update:model-value="valor => seleccionar(cambio, valor === true)"
    />
    <div v-if="total > limite" class="flex gap-2">
      <UButton icon="i-lucide-chevron-left" type="button" size="sm" color="neutral" variant="outline" :disabled="pagina === 1 || cargando" @click="cargar(pagina - 1)">Anterior</UButton>
      <UButton trailing-icon="i-lucide-chevron-right" type="button" size="sm" color="neutral" variant="outline" :disabled="pagina * limite >= total || cargando" @click="cargar(pagina + 1)">Siguiente</UButton>
    </div>
    <p v-if="autorizadas.length" role="status">{{ autorizadas.length }} cambios autorizados para esta ejecución.</p>
  </div>
</template>
