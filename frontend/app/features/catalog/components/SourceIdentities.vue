<script setup lang="ts">
import { onMounted, ref } from 'vue';
import ConfirmModal from '~/shared/components/feedback/ConfirmModal.vue';
import VincularCorrespondencias from '~/shared/components/data/VincularCorrespondencias.vue';
import type { CorrespondenciaPendiente } from '~/shared/types/correspondencia';
import { mensajeError } from '~/shared/utils/errores';
import { useSourceIdentities } from '../composables/useSourceIdentities';
import type { PendingIdentity } from '../types/identidades';

const { identities, total, loading, error, pagina, verRechazadas, irAPagina, load, resolve, reject, rejectAll } = useSourceIdentities();
const saving = ref(false);
const confirmandoMasivo = ref(false);
const notice = ref('');
const fallo = ref('');

const describir = (identity: PendingIdentity): CorrespondenciaPendiente => ({
  clave: `${identity.proveedor}:${identity.identificador}`,
  titulo: identity.observacion.nombre ?? identity.identificador,
  detalle: `${identity.proveedor} · ${identity.observacion.iata ?? identity.observacion.icao ?? 'Sin código'}`,
});

/** Mutación con aviso propio: los errores se muestran aquí, no en un toast. */
async function mutar(accion: () => Promise<string>, alternativo: string) {
  saving.value = true;
  notice.value = '';
  fallo.value = '';
  try {
    notice.value = await accion();
  } catch (causa: unknown) {
    fallo.value = mensajeError(causa, alternativo);
  } finally {
    saving.value = false;
  }
}

const cambiarRechazo = (identity: PendingIdentity, rechazado: boolean) => mutar(async () => {
  await reject(identity, rechazado);
  return rechazado ? 'Correspondencia rechazada. No volverá a aparecer como pendiente.' : 'Correspondencia restaurada.';
}, rechazado ? 'No se pudo rechazar la correspondencia.' : 'No se pudo restaurar la correspondencia.');

const rechazarTodo = () => mutar(async () => {
  const { rechazadas } = await rejectAll();
  confirmandoMasivo.value = false;
  return rechazadas
    ? `Se rechazaron ${rechazadas} correspondencias. Podés recuperarlas desde «Ver rechazadas».`
    : 'No había correspondencias pendientes para rechazar.';
}, 'No se pudieron rechazar las correspondencias pendientes.');

async function toggleVista() {
  verRechazadas.value = !verRechazadas.value;
  pagina.value = 1;
  notice.value = '';
  fallo.value = '';
  await load();
}
onMounted(load);
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-base font-semibold">
          {{ verRechazadas ? 'Correspondencias rechazadas' : 'Correspondencias pendientes' }}
        </h2>
        <div class="flex flex-wrap items-center gap-2">
          <UButton v-if="!verRechazadas" color="error" variant="outline" :disabled="loading || saving" @click="confirmandoMasivo = true">Rechazar todo</UButton>
          <UButton color="neutral" variant="ghost" :disabled="loading || saving" @click="toggleVista">
            {{ verRechazadas ? 'Ver pendientes' : 'Ver rechazadas' }}
          </UButton>
          <UButton variant="ghost" color="neutral" :loading="loading" @click="load">Actualizar</UButton>
        </div>
      </div>
    </template>
    <div class="space-y-3">
      <UAlert v-if="error || fallo" color="error" variant="subtle" :description="error || fallo" role="alert" />
      <p v-if="notice" role="status" class="text-sm">{{ notice }}</p>
      <VincularCorrespondencias
        :pagina="pagina"
        :filas="identities"
        :total="total"
        :cargando="loading"
        :describir="describir"
        entidad="aeropuertos"
        :vincular="resolve"
        :solo-lectura="verRechazadas"
        :etiqueta="verRechazadas ? 'Correspondencias rechazadas' : 'Correspondencias pendientes'"
        :vacio="verRechazadas
          ? { titulo: 'No hay correspondencias rechazadas' }
          : { titulo: 'No hay aeropuertos pendientes de vincular', descripcion: 'Las coincidencias ambiguas de los catálogos aparecerán aquí.' }"
        @update:pagina="irAPagina"
        @vinculada="notice = 'Correspondencia guardada.'"
      >
        <template #acciones="{ fila }">
          <UButton v-if="verRechazadas" color="neutral" variant="outline" size="sm" :disabled="saving" @click="cambiarRechazo(fila, false)">Restaurar</UButton>
          <UButton v-else color="error" variant="ghost" size="sm" :disabled="saving" @click="cambiarRechazo(fila, true)">Rechazar</UButton>
        </template>
      </VincularCorrespondencias>
    </div>
    <ConfirmModal
      v-model:open="confirmandoMasivo"
      title="¿Rechazar todas las correspondencias pendientes?"
      confirm-label="Confirmar rechazo"
      :loading="saving"
      :error="fallo"
      @confirm="rechazarTodo"
    >
      <p class="text-sm text-text-muted">
        Se rechazarán todas las identidades pendientes de OurAirports y OpenFlights, no solo las de esta página. Podés restaurarlas después desde «Ver rechazadas».
      </p>
    </ConfirmModal>
  </UCard>
</template>
