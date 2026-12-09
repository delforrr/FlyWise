<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import HistorialCargas from "~/shared/components/fuente/HistorialCargas.vue";
import PanelFuente from "~/shared/components/fuente/PanelFuente.vue";
import VincularCorrespondencias from "~/shared/components/data/VincularCorrespondencias.vue";
import ResumenConfiguracion from "~/shared/components/fuente/ResumenConfiguracion.vue";
import ConfiguracionServicioModal from "~/shared/components/servicio/ConfiguracionServicioModal.vue";
import type { ValorServicio } from "~/shared/types/configuracionServicio";
import type { CorrespondenciaPendiente, RechazoCorrespondencias } from "~/shared/types/correspondencia";
import { formatearCantidad } from "~/shared/utils/formato";
import { describirProgramacion } from "~/shared/utils/programacion";
import { ANAC } from "~/shared/utils/proveedoresIndicadores";
import { useActividadAnac } from "../composables/useActividadAnac";
import type { Identidad } from "../types/actividad";
import ActividadFiltros from "./ActividadFiltros.vue";
import ActividadResultados from "./ActividadResultados.vue";
import ImportarMesModal from "./ImportarMesModal.vue";

const {
  filtros, conectividad, opciones, resultado, vistaConectividad, pagina, cargandoDatos, errorDatos, consultar,
  cargas, mesPropuesto, configuracion, guardarConfiguracion,
  muestras, cargaMuestras, intentoMuestras, verMuestras,
  estadoVinculo, identidades, vincular, cambiarRechazo, rechazarTodo, iniciar,
} = useActividadAnac();
const { estado, cargas: historial, cargando, guardando, error, actualizar, ejecutar, reintentar } = cargas;
const { registros, total, pagina: paginaIdentidades, cargando: cargandoIdentidades, error: errorIdentidades } = identidades;

const VINCULOS = [{ label: "Pendientes", value: "pendiente" }, { label: "Vinculadas", value: "vinculada" }, { label: "Rechazadas", value: "rechazada" }];
/** Las vinculadas no se rechazan: la lista no ofrece la acción. */
const rechazo = computed<RechazoCorrespondencias<Identidad> | undefined>(() => estadoVinculo.value === "vinculada" ? undefined : {
  rechazados: estadoVinculo.value === "rechazada",
  nombre: "códigos de aeropuerto",
  cambiar: cambiarRechazo,
  rechazarTodo,
});
/** Los códigos se muestran tal como los publica ANAC. */
const describir = (identidad: Identidad): CorrespondenciaPendiente => ({
  clave: identidad.codigo,
  titulo: identidad.codigo,
  detalle: `${formatearCantidad(identidad.movimientos)} movimientos · ${identidad.nombre ? `Vinculado con ${identidad.nombre}` : identidad.rechazado ? "Rechazado" : "Sin vincular"}`,
});
const configurando = ref(false);
const importando = ref(false);
const PROVEEDORES = [ANAC];
/** El asistente lee la programación inicial una sola vez: solo se monta con la configuración cargada. */
const valorConfiguracion = (): ValorServicio | null => (configuracion.value ? {
  proveedor: ANAC.id,
  nombre: configuracion.value.nombre,
  parametros: { fichaUrl: configuracion.value.fichaUrl },
  expresionCron: configuracion.value.expresionCron,
  zonaHoraria: configuracion.value.zonaHoraria,
  pausado: configuracion.value.pausado,
} : null);

const filasConfiguracion = computed(() => {
  const actual = configuracion.value;
  if (!actual) return [];
  return [
    { dato: "Nombre", valor: actual.nombre },
    { dato: "Origen", valor: actual.fichaUrl || "Sin ficha" },
    { dato: "Programación", valor: describirProgramacion(actual.expresionCron, actual.zonaHoraria) },
    { dato: "Estado", valor: actual.pausado ? "Pausada" : "Activa" },
  ];
});
/** Pausar o reanudar guarda la misma configuración con la pausa invertida. */
async function alternarPausa() {
  const valor = valorConfiguracion();
  if (valor) await guardarConfiguracion({ ...valor, pausado: !valor.pausado }).catch(() => undefined);
}

async function importar(periodo: string) {
  importando.value = false;
  await ejecutar(periodo);
}
watch(estadoVinculo, () => identidades.reiniciar());
onMounted(iniciar);
</script>

<template>
  <PanelFuente nombre="ANAC" :estado="estado" :error="error" :cargando="cargando" :guardando="guardando" @actualizar="actualizar" @reintentar="reintentar">
    <template #importar>
      <UButton color="neutral" variant="outline" icon="i-lucide-download" :disabled="guardando" @click="importando = true">Importar</UButton>
    </template>

    <template #datos>
      <!-- Atribución exigida por la licencia de los datos abiertos de ANAC. -->
      <p class="text-sm text-text-muted">Fuente: ANAC, licencia CC BY 4.0.</p>
      <ActividadFiltros v-model="filtros" v-model:conectividad="conectividad" :opciones="opciones" :cargando="cargandoDatos" @consultar="consultar()" />
      <UAlert v-if="errorDatos" color="error" variant="subtle" :description="errorDatos" role="alert">
        <template #actions><UButton color="neutral" variant="outline" @click="consultar()">Reintentar</UButton></template>
      </UAlert>
      <p v-else-if="cargandoDatos" role="status" class="py-6">Consultando movimientos…</p>
      <ActividadResultados
        v-else-if="resultado"
        :resultado="resultado"
        :vista-conectividad="vistaConectividad"
        :periodo-consultado="filtros.periodo"
        :pagina="pagina"
        :cargando="cargandoDatos"
        @pagina="consultar" />
      <UEmpty v-else variant="naked" icon="i-lucide-calendar" title="Todavía no hay meses publicados" description="Importá un mes para consultar sus movimientos." />
    </template>

    <template #cargas>
      <HistorialCargas :cargas="historial" :cargando="cargando" :guardando="guardando" @reintentar="reintentar">
        <template #acciones="{ carga }">
          <UButton icon="i-lucide-file-text" color="neutral" variant="outline" size="sm" @click="verMuestras(carga)">Ver descartes</UButton>
        </template>
      </HistorialCargas>
      <section v-if="cargaMuestras" class="space-y-2 border-t border-border-subtle pt-3 text-sm" aria-label="Descartes de la carga">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="font-semibold">Descartes de {{ cargaMuestras.periodo }}</h3>
          <USelect
            v-if="cargaMuestras.intento > 1"
            v-model="intentoMuestras"
            aria-label="Intento de descartes"
            :items="Array.from({ length: cargaMuestras.intento }, (_, i) => ({ label: `Intento ${i + 1}`, value: i + 1 }))"
            @update:model-value="verMuestras()" />
        </div>
        <p v-if="!muestras" role="status">Consultando descartes…</p>
        <p v-else-if="!muestras.length" role="status">Este intento no tiene muestras rechazadas.</p>
        <ul v-else>
          <li v-for="muestra in muestras" :key="muestra.numeroFila">Fila {{ muestra.numeroFila }}: {{ muestra.motivo }}</li>
        </ul>
      </section>
    </template>

    <template #vinculaciones>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="max-w-prose text-sm text-text-muted">
          Al publicar un mes se vinculan solos los aeródromos con código OACI conocido. El resto se vincula a mano; no se equiparan a códigos IATA.
        </p>
        <USelect v-model="estadoVinculo" :items="VINCULOS" aria-label="Estado del vínculo" />
      </div>
      <UAlert v-if="errorIdentidades" color="error" variant="subtle" :description="errorIdentidades" role="alert" />
      <VincularCorrespondencias
        :pagina="paginaIdentidades"
        :filas="registros"
        :total="total"
        :cargando="cargandoIdentidades"
        :describir="describir"
        entidad="aeropuertos"
        :vincular="vincular"
        :rechazo="rechazo"
        etiqueta="Códigos de aeropuerto ANAC"
        :vacio="{ titulo: { pendiente: 'No hay códigos pendientes', vinculada: 'Todavía no hay códigos vinculados', rechazada: 'No hay códigos rechazados' }[estadoVinculo] }"
        @update:pagina="identidades.irAPagina" />
    </template>

    <template #configuracion>
      <ResumenConfiguracion
        v-if="configuracion" :filas="filasConfiguracion" :pausado="configuracion.pausado"
        @editar="configurando = true" @alternar="alternarPausa" />
      <USkeleton v-else class="h-32 w-full" aria-label="Cargando la configuración" />
    </template>
  </PanelFuente>
  <ImportarMesModal v-if="importando" :mes="mesPropuesto" @cerrar="importando = false" @importar="importar" />
  <ConfiguracionServicioModal
    v-if="configurando && configuracion"
    :proveedores="PROVEEDORES"
    :servicio="valorConfiguracion()"
    fijar-proveedor
    :guardar="guardarConfiguracion"
    @close="configurando = false" />
</template>
