<script setup lang="ts">
import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import { useAuth } from "~/features/auth/composables/useAuth";
import { esAdministrador } from "~/features/auth/permisos";
import CargaVuelosModal from "./CargaVuelosModal.vue";
import DetalleOperacionModal from "./DetalleOperacionModal.vue";
import EstadoCargaVuelos from "./EstadoCargaVuelos.vue";
import SelectorMesOperaciones from "./SelectorMesOperaciones.vue";
import { useCargaVuelos } from "../composables/useCargaVuelos";
import SelectorCatalogo from "~/features/catalogos/components/SelectorCatalogo.vue";
import {
  colorDemora,
  etiquetasEstado,
  fuentesOperacion,
  type DetalleOperacion,
  type EstadoOperacion,
  type Pagina,
  type Vuelo,
} from "../operaciones";

const request = useBackendRequest();
const { user } = useAuth();
// La carga es ETL: solo un ADMIN la ve, y la API la rechaza para el resto.
const puedeCargar = computed(() => esAdministrador(user.value?.rol));
const mostrarCarga = ref(false);
const { estadoCarga, cargaActiva, iniciarCarga, consultarCarga, consultando } = useCargaVuelos(actualizarCarga);
const registros = ref<Vuelo[]>([]),
  total = ref(0),
  pagina = ref(1);
const filtros = reactive({
  periodo: new Date().toISOString().slice(0, 7),
  origenId: null as string | null,
  destinoId: null as string | null,
  aerolineaId: null as string | null,
  resultado: "todos",
  fuente: "todas",
});
const error = ref(""),
  errorDetalle = ref(""),
  cargando = ref(false),
  cargandoDetalle = ref(false);
const seleccion = ref<DetalleOperacion | null>(null),
  abierta = ref<Vuelo | null>(null);
const resultados = (Object.keys(etiquetasEstado) as EstadoOperacion[]).map((value) => ({
  label: etiquetasEstado[value],
  value,
}));
/** Una consulta terminada sin filas ni error se muestra como estado vacío, no como tabla vacía. */
const sinResultados = computed(() => !cargando.value && !error.value && !registros.value.length);
let lectura: AbortController | undefined;
onScopeDispose(() => lectura?.abort());
function mensaje(causa: unknown) {
  return causa instanceof Error ? causa.message : "No pudimos completar la consulta.";
}
async function cargar() {
  cargando.value = true;
  error.value = "";
  try {
    const respuesta = await request<Pagina<Vuelo>>("/administracion/vuelos", {
      query: {
        periodo: filtros.periodo || undefined,
        origenId: filtros.origenId ?? undefined,
        destinoId: filtros.destinoId ?? undefined,
        aerolineaId: filtros.aerolineaId ?? undefined,
        resultado: filtros.resultado === "todos" ? undefined : filtros.resultado,
        fuente: filtros.fuente === "todas" ? undefined : filtros.fuente,
        pagina: pagina.value,
        limite: 20,
      },
    });
    registros.value = respuesta.datos;
    total.value = respuesta.total;
  } catch (causa) {
    error.value = mensaje(causa);
  } finally {
    cargando.value = false;
  }
}
async function buscar() {
  pagina.value = 1;
  await cargar();
}
async function actualizarCarga(periodo: string) {
  filtros.periodo = periodo;
  await buscar();
}
async function abrir(vuelo: Vuelo) {
  lectura?.abort();
  const actual = new AbortController();
  lectura = actual;
  abierta.value = vuelo;
  seleccion.value = null;
  errorDetalle.value = "";
  cargandoDetalle.value = true;
  try {
    const detalle = await request<DetalleOperacion>(`/administracion/vuelos/${vuelo.id}`, { signal: actual.signal });
    if (!actual.signal.aborted) seleccion.value = detalle;
  } catch (causa) {
    if (!actual.signal.aborted) errorDetalle.value = mensaje(causa);
  } finally {
    if (!actual.signal.aborted) cargandoDetalle.value = false;
  }
}
function cerrar() {
  lectura?.abort();
  abierta.value = null;
  seleccion.value = null;
}
onMounted(cargar);
</script>

<template>
  <section class="space-y-5" aria-labelledby="operaciones-titulo">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 id="operaciones-titulo" class="text-2xl font-semibold">Vuelos</h1>
        <p class="mt-1 text-sm text-text-muted">
          Operaciones del mes elegido, de la más reciente a la más antigua. El OTP se calcula al publicar; aquí solo se consulta.
        </p>
      </div>
      <UButton v-if="puedeCargar" icon="i-lucide-download" :disabled="cargaActiva" @click="mostrarCarga = true">Cargar vuelos y OTP</UButton>
    </header>
    <template v-if="puedeCargar">
      <CargaVuelosModal v-if="mostrarCarga" @cerrar="mostrarCarga = false" @iniciar="mostrarCarga = false; iniciarCarga($event)" />
      <EstadoCargaVuelos v-if="estadoCarga" :estado="estadoCarga" :consultando="consultando" @consultar="consultarCarga" />
    </template>
    <form aria-label="Filtrar operaciones" class="rounded-lg bg-surface-card p-4 sm:p-5 space-y-4" @submit.prevent="buscar">
      <div class="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <UFormField label="Mes UTC"><SelectorMesOperaciones v-model="filtros.periodo" /></UFormField>
        <UFormField label="Resultado"><USelect class="w-full" v-model="filtros.resultado" aria-label="Filtrar resultado"
          :items="[{ label: 'Todos los resultados', value: 'todos' }, ...resultados]" /></UFormField>
        <UButton type="submit" color="neutral" icon="i-lucide-search" :loading="cargando" class="justify-center">Buscar</UButton>
      </div>
      <UCollapsible class="border-t border-border-subtle pt-3">
        <UButton type="button" color="neutral" variant="ghost" icon="i-lucide-sliders-horizontal"
          trailing-icon="i-lucide-chevron-down" class="group"
          :ui="{ trailingIcon: 'group-data-[state=open]:rotate-180' }">Más filtros</UButton>
        <template #content>
          <div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <UFormField label="Origen"><SelectorCatalogo v-model="filtros.origenId" recurso="aeropuertos" label="Filtrar origen" /></UFormField>
            <UFormField label="Destino"><SelectorCatalogo v-model="filtros.destinoId" recurso="aeropuertos" label="Filtrar destino" /></UFormField>
            <UFormField label="Aerolínea"><SelectorCatalogo v-model="filtros.aerolineaId" recurso="aerolineas" label="Filtrar aerolínea" /></UFormField>
            <UFormField label="Fuente"><USelect class="w-full" v-model="filtros.fuente" aria-label="Filtrar fuente" :items="[...fuentesOperacion]" /></UFormField>
          </div>
        </template>
      </UCollapsible>
    </form>
    <UAlert v-if="error" color="error" :description="error" role="alert">
      <template #actions><UButton color="neutral" variant="outline" @click="cargar">Reintentar</UButton></template>
    </UAlert>
    <DetalleOperacionModal
      v-if="abierta"
      :vuelo="abierta"
      :detalle="seleccion"
      :cargando="cargandoDetalle"
      :error="errorDetalle"
      @cerrar="cerrar"
      @recargar="abrir(abierta)"
    />
    <UEmpty
      v-if="sinResultados"
      variant="subtle"
      icon="i-lucide-plane"
      title="Sin operaciones"
      description="No hay operaciones para estos filtros. Probá con otro mes o resultado."
    />
    <div v-else class="overflow-x-auto border border-border-subtle rounded-lg" :aria-busy="cargando">
      <table class="w-full text-sm text-left">
        <caption class="text-left p-3 text-text-muted">
          {{ cargando ? "Actualizando…" : `${total} operaciones` }}
        </caption>
        <thead class="text-text-muted">
          <tr>
            <th class="p-3 font-medium">ID</th>
            <th class="p-3 font-medium">Fecha</th>
            <th class="p-3 font-medium">Ruta y operador</th>
            <th class="p-3 font-medium">Resultado</th>
            <th class="p-3 font-medium text-right">Demora</th>
            <th class="p-3 font-medium">Procedencia</th>
            <th class="p-3 font-medium text-right">Detalle</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="vuelo in registros" :key="vuelo.id" class="border-t border-border-subtle">
            <td class="p-3 font-medium">{{ vuelo.numeroVuelo }}</td>
            <td class="p-3 tabular-nums">{{ vuelo.fechaVuelo }}</td>
            <td class="p-3">
              {{ vuelo.origen.iata ?? vuelo.origen.nombre }} → {{ vuelo.destino.iata ?? vuelo.destino.nombre }}
              <p class="text-text-muted">{{ vuelo.aerolinea.nombre }}</p>
            </td>
            <td class="p-3">{{ etiquetasEstado[vuelo.estado] }}</td>
            <td class="p-3 text-right tabular-nums">
              <UBadge v-if="vuelo.demoraLlegadaMinutos !== null" :color="colorDemora(vuelo.demoraLlegadaMinutos)" variant="subtle" size="sm"
                class="font-mono tabular-nums rounded-full">{{ vuelo.demoraLlegadaMinutos }} min</UBadge>
              <span v-else>—</span>
            </td>
            <td class="p-3">{{ vuelo.fuente }}</td>
            <td class="p-3 text-right">
              <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-eye"
                :aria-label="`Ver operación ${vuelo.numeroVuelo}`" @click="abrir(vuelo)">Ver detalle</UButton>
            </td>
          </tr>
          <tr v-if="!registros.length">
            <td colspan="7" class="p-6 text-text-muted">Cargando operaciones…</td>
          </tr>
        </tbody>
      </table>
    </div>
    <nav v-if="registros.length || pagina > 1" class="flex justify-between items-center" aria-label="Páginas de operaciones">
      <UButton color="neutral" variant="outline" :disabled="pagina === 1 || cargando" @click="pagina--; cargar();">Anterior</UButton>
      <span class="text-sm">Página {{ pagina }}</span>
      <UButton color="neutral" variant="outline" :disabled="pagina * 20 >= total || cargando" @click="pagina++; cargar();">Siguiente</UButton>
    </nav>
  </section>
</template>
