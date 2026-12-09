<script setup lang="ts">
import { onMounted, ref } from "vue";
import HistorialCargas from "~/shared/components/fuente/HistorialCargas.vue";
import PanelFuente from "~/shared/components/fuente/PanelFuente.vue";
import ResumenConfiguracion from "~/shared/components/fuente/ResumenConfiguracion.vue";
import ConfiguracionServicioModal from "~/shared/components/servicio/ConfiguracionServicioModal.vue";
import type { ValorServicio } from "~/shared/types/configuracionServicio";
import { EUROCONTROL } from "~/shared/utils/proveedoresIndicadores";
import { describirProgramacion } from "~/shared/utils/programacion";
import { useEurocontrol } from "../composables/useEurocontrol";
import type { Fuente } from "../types/eurocontrol";
import { NOMBRE_PRODUCTO, OPCIONES_PRODUCTO } from "../utils/presentacionEurocontrol";
import EurocontrolFiltros from "./EurocontrolFiltros.vue";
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

/** Cada producto se programa por separado: uno por bloque, con la misma presentación que las demás fuentes. */
const filasDe = (fuente: Fuente) => [
  { dato: "Programación", valor: describirProgramacion(fuente.expresionCron, fuente.zonaHoraria) },
  { dato: "Estado", valor: fuente.pausado ? "Pausada" : "Activa" },
];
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

    <template #configuracion>
      <ResumenConfiguracion
        v-for="fuente in fuentes" :key="fuente.producto"
        :titulo="NOMBRE_PRODUCTO[fuente.producto]" :filas="filasDe(fuente)" :pausado="fuente.pausado"
        @editar="configurando = fuente" @alternar="alternarPausa(fuente)" />
      <UEmpty v-if="!fuentes.length" variant="naked" icon="i-lucide-settings" title="Todavía no hay productos configurados" />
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
