<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import CargaVuelosModal from "~/shared/components/fuente/CargaVuelosModal.vue";
import DatosTramos from "~/shared/components/fuente/DatosTramos.vue";
import HistorialCargas from "~/shared/components/fuente/HistorialCargas.vue";
import PanelFuente from "~/shared/components/fuente/PanelFuente.vue";
import type { SolicitudCargaVuelos } from "~/shared/services/cargasVuelos";
import type { CargaFuente } from "~/shared/types/fuente";
import { formatearCantidad } from "~/shared/utils/formato";
import { useOag } from "../composables/useOag";
import { useProgresoOag } from "../composables/useProgresoOag";
import OagCampania from "./OagCampania.vue";
import OagConsumo from "./OagConsumo.vue";
import OagProgreso from "./OagProgreso.vue";

/** La página rellena «configuracion» con la del servicio, que es de otra feature. */
defineSlots<{ configuracion: () => unknown }>();
const { filtros, listado, cargas, bloqueo, sinReconocer, errorVinculos, campania, iniciar, actualizar, cargarTramo, detener } = useOag();
const { registros, total, pagina, cargando: cargandoDatos, error: errorDatos } = listado;
const { estado: estadoFuente, cargas: cargasFuente, cargando, guardando, error, ejecutar } = cargas;
// OAG no ofrece reintentar: «Importar» toma solo lo que falta y no repite llamadas.
const sinReintento = (carga: CargaFuente) => ({ ...carga, reintentable: false });
const historial = computed(() => cargasFuente.value.map(sinReintento));
const estado = computed(() => {
  const actual = estadoFuente.value;
  return actual?.ultimaCarga ? { ...actual, ultimaCarga: sinReintento(actual.ultimaCarga) } : actual;
});

const seguimiento = useProgresoOag();
const { vista: progreso, error: errorProgreso, enCurso, errorConsumo, guardandoConsumo, fijarConsumo } = seguimiento;

/** Tras encolar o reintentar, el avance se vuelve a leer y se sigue mientras dure. */
async function importar() {
  await ejecutar();
  await seguimiento.actualizar();
}
/** La carga que todavía se puede detener. */
const activa = computed(() => {
  const carga = estado.value?.ultimaCarga;
  return carga && (carga.estado === "pending" || carga.estado === "running") ? carga : null;
});
const confirmando = ref(false);
async function confirmarDetencion() {
  const id = activa.value?.id;
  confirmando.value = false;
  if (!id) return;
  await detener(id);
  await seguimiento.actualizar();
}

const eligiendoTramo = ref(false);
async function importarTramo(solicitud: SolicitudCargaVuelos) {
  eligiendoTramo.value = false;
  await cargarTramo(solicitud);
  await seguimiento.actualizar();
}
onMounted(iniciar);
</script>

<template>
  <PanelFuente
    nombre="OAG"
    :estado="estado"
    :error="error"
    :cargando="cargando"
    :guardando="guardando"
    @actualizar="actualizar"
  >
    <template #importar>
      <UButton color="neutral" variant="outline" icon="i-lucide-route" :disabled="guardando || cargando || !!bloqueo" data-testid="cargar-tramo" @click="eligiendoTramo = true">Cargar un tramo</UButton>
      <UButton color="neutral" variant="outline" icon="i-lucide-download" :disabled="guardando || cargando || !!bloqueo" @click="importar">Importar</UButton>
      <!-- Junto a las demás acciones de la fuente: se ve desde cualquier pestaña mientras la carga sigue. -->
      <UButton v-if="activa" color="warning" variant="outline" icon="i-lucide-circle-stop" data-testid="detener-oag" aria-label="Detener la carga de OAG" @click="confirmando = true">
        Detener
      </UButton>
    </template>

    <template #datos>
      <DatosTramos
        v-model="filtros"
        :filas="registros"
        :total="total"
        :pagina="pagina"
        :cargando="cargandoDatos"
        :error="errorDatos"
        @consultar="listado.reiniciar()"
        @reintentar="listado.cargar()"
        @pagina="listado.irAPagina"
      />
    </template>

    <template #cargas>
      <p class="text-sm text-text-muted">Importar muestrea las rutas más populares que faltan del mes; los tramos configurados en Cargas van primero.</p>
      <OagCampania v-if="campania" :campania="campania" />
      <UAlert v-if="bloqueo" color="warning" variant="subtle" icon="i-lucide-triangle-alert" :description="bloqueo" />
      <UAlert v-if="errorProgreso" color="error" variant="subtle" :description="errorProgreso" role="alert" />
      <template v-if="progreso">
        <OagConsumo :consumo="progreso.consumo" :guardando="guardandoConsumo" :error="errorConsumo" @fijar="fijarConsumo" />
        <OagProgreso :vista="progreso" :en-curso="enCurso" />
      </template>
      <HistorialCargas :cargas="historial" :cargando="cargando" :guardando="guardando" por-mes />
    </template>

    <template #vinculaciones>
      <p class="max-w-prose text-sm text-text-muted">Códigos de aerolínea que la última carga no encontró en el catálogo.</p>
      <UAlert v-if="errorVinculos" color="error" variant="subtle" :description="errorVinculos" role="alert" />
      <ul v-else-if="sinReconocer.length" class="divide-y divide-border-subtle text-sm" aria-label="Códigos sin reconocer">
        <li v-for="fila in sinReconocer" :key="fila.codigo" class="py-2">
          <span class="font-medium">{{ fila.codigo }}</span> · {{ formatearCantidad(fila.filas) }} filas
        </li>
      </ul>
      <UEmpty v-else variant="naked" icon="i-lucide-link" title="No hay códigos sin reconocer" />
    </template>

    <template #configuracion><slot name="configuracion" /></template>
  </PanelFuente>
  <UModal
    v-model:open="confirmando"
    :ui="{ footer: 'justify-end' }"
    title="¿Detener la carga de OAG?"
    description="No se piden más datos a OAG. Lo que ya se leyó se guarda y se publica; los tramos sin leer quedan pendientes para la próxima carga.">
    <template #footer>
      <UButton color="neutral" variant="ghost" @click="confirmando = false">Seguir cargando</UButton>
      <UButton color="warning" icon="i-lucide-circle-stop" data-testid="confirmar-detener" @click="confirmarDetencion">Detener</UButton>
    </template>
  </UModal>
  <CargaVuelosModal v-if="eligiendoTramo" @cerrar="eligiendoTramo = false" @iniciar="importarTramo" />
</template>
