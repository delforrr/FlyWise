<script setup lang="ts">
import type { FormError, FormSubmitEvent } from "@nuxt/ui";
import {
  aeropuertoSchema,
  aerolineaSchema,
  rutaSchema,
  formularioDesdeRegistro,
  type DatosCatalogo,
} from "../schemas/catalogos";
import { esRuta, type RecursoCatalogo, type RegistroCatalogo } from "../types/catalogo";
import SelectorAeropuerto from "~/shared/components/pickers/SelectorAeropuerto.vue";
import SelectorCatalogo from "~/shared/components/pickers/SelectorCatalogo.vue";
import { useServerFormErrors } from "~/shared/composables/useServerFormErrors";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  recurso: RecursoCatalogo;
  registro: RegistroCatalogo | null;
  guardando: boolean;
  error: string;
  erroresCampo?: FormError[];
}>();
const emit = defineEmits<{ guardar: [datos: DatosCatalogo] }>();
const estado = reactive(formularioDesdeRegistro(null));
const ruta = computed(() => (props.registro && esRuta(props.registro) ? props.registro : null));
const schema = computed(() =>
  props.recurso === "aeropuertos"
    ? aeropuertoSchema
    : props.recurso === "aerolineas"
      ? aerolineaSchema
      : rutaSchema,
);
const singular = computed(
  () =>
    ({ aeropuertos: "aeropuerto", aerolineas: "aerolínea", rutas: "ruta" })[
      props.recurso
    ],
);
watch([open, () => props.registro], ([abierta, registro]) => {
  if (abierta) Object.assign(estado, formularioDesdeRegistro(registro));
});
// Los errores de los DTO del backend se muestran junto a su campo.
useServerFormErrors(() => props.erroresCampo);
function enviar(evento: FormSubmitEvent<DatosCatalogo>) {
  emit("guardar", evento.data);
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`${registro ? 'Editar' : 'Crear'} ${singular}`"
    description="Los cambios manuales se conservan durante las importaciones."
    :dismissible="!guardando"
    :close="!guardando"
  >
    <template #body>
      <UForm
        ref="formulario"
        :schema="schema"
        :state="estado"
        class="space-y-4"
        @submit="enviar"
      >
        <UAlert v-if="error" color="error" :description="error" role="alert" />
        <template v-if="recurso === 'rutas'">
          <UFormField label="Origen" name="origenId" required
            ><SelectorAeropuerto
              v-model="estado.origenId"
              :referencia="ruta?.origen"
              label="Aeropuerto de origen"
              :disabled="guardando || !!ruta?.ofertas.length"
          /></UFormField>
          <UFormField label="Destino" name="destinoId" required
            ><SelectorAeropuerto
              v-model="estado.destinoId"
              :referencia="ruta?.destino"
              label="Aeropuerto de destino"
              :disabled="guardando || !!ruta?.ofertas.length"
          /></UFormField>
          <UAlert
            v-if="ruta?.ofertas.length"
            color="info"
            description="Esta ruta tiene ofertas: sus aeropuertos no pueden modificarse."
          />
        </template>
        <template v-else>
          <UFormField label="Nombre" name="nombre" required
            ><UInput
              v-model="estado.nombre"
              class="w-full"
              :disabled="guardando"
          /></UFormField>
          <UFormField
            v-if="recurso === 'aeropuertos'"
            label="Ciudad"
            name="ciudad"
            ><UInput
              v-model="estado.ciudad"
              class="w-full"
              :disabled="guardando"
          /></UFormField>
          <UFormField
            label="País"
            name="paisId"
            :required="recurso === 'aeropuertos'"
            ><SelectorCatalogo
              v-model="estado.paisId"
              recurso="paises"
              label="País"
              :disabled="guardando"
          /></UFormField>
          <div class="grid grid-cols-2 gap-4">
            <UFormField label="IATA" name="iata"
              ><UInput
                v-model="estado.iata"
                class="w-full"
                :disabled="guardando"
            /></UFormField>
            <UFormField label="ICAO" name="icao"
              ><UInput
                v-model="estado.icao"
                class="w-full"
                :disabled="guardando"
            /></UFormField>
          </div>
          <div v-if="recurso === 'aeropuertos'" class="grid grid-cols-2 gap-4">
            <UFormField label="Latitud" name="latitud" required
              ><UInputNumber
                v-model="estado.latitud"
                :min="-90"
                :max="90"
                :step="0.0001"
                :format-options="{ maximumFractionDigits: 7 }"
                :disabled="guardando"
                class="w-full"
            /></UFormField>
            <UFormField label="Longitud" name="longitud" required
              ><UInputNumber
                v-model="estado.longitud"
                :min="-180"
                :max="180"
                :step="0.0001"
                :format-options="{ maximumFractionDigits: 7 }"
                :disabled="guardando"
                class="w-full"
            /></UFormField>
          </div>
          <UFormField v-else label="Actividad" name="actividad"
            ><USelect
              v-model="estado.actividad"
              :items="[
                { label: 'Desconocida', value: 'desconocida' },
                { label: 'Activa', value: 'activa' },
                { label: 'Inactiva', value: 'inactiva' },
              ]"
              :disabled="guardando"
              class="w-full"
          /></UFormField>
        </template>
        <div class="flex justify-end gap-3">
          <UButton
            color="neutral"
            variant="outline"
            :disabled="guardando"
            @click="open = false"
            >Cancelar</UButton
          ><UButton type="submit" :loading="guardando">Guardar</UButton>
        </div>
      </UForm>
    </template>
  </UModal>
</template>
