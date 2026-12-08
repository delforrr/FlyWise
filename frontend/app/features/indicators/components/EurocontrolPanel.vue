<script setup lang="ts">
import { onMounted, ref } from "vue";
import HistorialCargas from "~/shared/components/fuente/HistorialCargas.vue";
import PanelFuente from "~/shared/components/fuente/PanelFuente.vue";
import ConfiguracionServicioModal from "~/shared/components/servicio/ConfiguracionServicioModal.vue";
import type { ValorServicio } from "~/shared/types/configuracionServicio";
import { EUROCONTROL } from "~/shared/utils/proveedoresIndicadores";
import { useEurocontrol } from "../composables/useEurocontrol";
import type { Fuente } from "../types/eurocontrol";
import { NOMBRE_PRODUCTO, OPCIONES_PRODUCTO } from "../utils/presentacionEurocontrol";
import EurocontrolFiltros from "./EurocontrolFiltros.vue";
import EurocontrolFuentes from "./EurocontrolFuentes.vue";
import EurocontrolIndicadores from "./EurocontrolIndicadores.vue";

const {
  filtros, pagina, indicadores, total, fuentes, paginaInstantaneas, totalInstantaneas, opcionesInstantaneas,
  cargando, cargandoInstantaneas, error, aviso, cargas, sinCorrespondencia, errorVinculos,
  consultar, irAPagina, cargarInstantaneas, actualizar, cambiarProducto, alternarPausa, guardarFuente,
} = useEurocontrol();
const {
  estado, cargas: historial, cargando: cargandoCargas, guardando, error: errorCargas, ejecutar, reintentar,
} = cargas;

const configurando = ref<Fuente | null>(null);
const PROVEEDORES = [EUROCONTROL];
const valorDe = ({ producto, nombre, expresionCron, zonaHoraria, pausado }: Fuente): ValorServicio => ({
  proveedor: EUROCONTROL.id, nombre: nombre || NOMBRE_PRODUCTO[producto], parametros: {}, expresionCron, zonaHoraria, pausado,
});
const guardar = ({ nombre, expresionCron, zonaHoraria, pausado }: ValorServicio) =>
  guardarFuente(configurando.value!.producto, { nombre, expresionCron, zonaHoraria, pausado });

const opcionesConfigurar = () => fuentes.value.map(fuente => ({
  label: NOMBRE_PRODUCTO[fuente.producto],
  onSelect: () => { configurando.value = fuente; },
}));
const OPCIONES_IMPORTAR = [
  { label: "Ambos productos", onSelect: () => ejecutar() },
  ...OPCIONES_PRODUCTO.map(({ label, value }) => ({ label, onSelect: () => ejecutar(value) })),
];
onMounted(actualizar);
</script>

<template>
  <PanelFuente
    nombre="EUROCONTROL"
    :estado="estado"
    :error="errorCargas || error"
    :cargando="cargandoCargas || cargando"
    :guardando="guardando"
    @actualizar="actualizar"
    @reintentar="reintentar"
  >
    <template #configurar>
      <UDropdownMenu :items="opcionesConfigurar()">
        <UButton color="neutral" variant="outline" trailing-icon="i-lucide-chevron-down" :disabled="!fuentes.length">Configurar</UButton>
      </UDropdownMenu>
    </template>
    <template #importar>
      <UDropdownMenu :items="OPCIONES_IMPORTAR">
        <UButton color="neutral" icon="i-lucide-download" trailing-icon="i-lucide-chevron-down" :disabled="guardando">Importar</UButton>
      </UDropdownMenu>
    </template>

    <template #datos>
      <EurocontrolFiltros
        v-model="filtros"
        :instantaneas="opcionesInstantaneas"
        :pagina="paginaInstantaneas"
        :total="totalInstantaneas"
        :cargando-instantaneas="cargandoInstantaneas"
        :cargando="cargando"
        @consultar="consultar"
        @producto="cambiarProducto"
        @instantaneas="cargarInstantaneas"
      />
      <EurocontrolIndicadores :indicadores="indicadores" :total="total" :pagina="pagina" :cargando="cargando" @pagina="irAPagina" />
    </template>

    <template #cargas>
      <p v-if="aviso" role="status" class="text-sm">{{ aviso }}</p>
      <EurocontrolFuentes :fuentes="fuentes" @pausar="alternarPausa" @configurar="configurando = $event" />
      <HistorialCargas :cargas="historial" :cargando="cargandoCargas" :guardando="guardando" @reintentar="reintentar" />
    </template>

    <template #vinculaciones>
      <p class="max-w-prose text-sm text-text-muted">
        Entidades publicadas cuyo código no coincide con el catálogo: sus indicadores no llegan a las fichas públicas.
      </p>
      <UAlert v-if="errorVinculos" color="error" variant="subtle" :description="errorVinculos" role="alert" />
      <ul v-else-if="sinCorrespondencia.length" class="divide-y divide-border-subtle text-sm" aria-label="Entidades sin correspondencia">
        <li v-for="entidad in sinCorrespondencia" :key="entidad.codigo" class="py-2">
          <span class="font-medium">{{ entidad.codigo }}</span> · {{ entidad.nombre }}
        </li>
      </ul>
      <UEmpty v-else variant="naked" icon="i-lucide-link" title="No hay entidades sin correspondencia" />
    </template>
  </PanelFuente>
  <ConfiguracionServicioModal
    v-if="configurando"
    :proveedores="PROVEEDORES"
    :servicio="valorDe(configurando)"
    fijar-proveedor
    :guardar="guardar"
    @close="configurando = null"
  />
</template>
