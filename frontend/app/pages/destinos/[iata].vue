<script setup lang="ts">
import AeropuertoDestino from "~/features/turismo/components/AeropuertoDestino.vue";
import ItinerarioDestino from "~/features/turismo/components/ItinerarioDestino.vue";
import PreciosDestino from "~/features/turismo/components/PreciosDestino.vue";
import { useFichaDestino } from "~/features/turismo/composables/useFichaDestino";
import { DIAS_ITINERARIO, useItinerario } from "~/features/turismo/composables/useItinerario";
import { usePrecios } from "~/features/turismo/composables/usePrecios";
import { useAtraccionElegida } from "~/features/turismo/composables/useAtraccionElegida";
import { useSeccionActiva } from "~/features/turismo/composables/useSeccionActiva";
import {
  normalizarIata,
  bloqueGuiaSinSecciones,
  estadoBloque,
  indiceFicha,
  puntosAtracciones,
  SECCIONES_GUIA,
} from "~/features/turismo/utils/presentacionTurismo";

definePageMeta({ layout: "contenido" });

const route = useRoute();
const iata = computed(() => String(route.params.iata ?? "").toUpperCase());
const origen = computed(() => normalizarIata(route.query.origen));
const { ficha, estado, mensajeError, puedeReintentar, cargar } = useFichaDestino(iata, origen);
const recargar = () => void cargar();

useSeoMeta({
  title: () => `${ficha.value?.ciudad.nombre ?? iata.value} · Destinos · FlyWise`,
  description: () => `Guía, datos prácticos, alertas y vuelos directos a ${ficha.value?.ciudad.nombre ?? iata.value}.`,
});

const guia = computed(() => ficha.value?.guia ?? null);
const puntos = computed(() => puntosAtracciones(guia.value));
const indice = computed(() => indiceFicha(ficha.value));
const activa = useSeccionActiva(() => indice.value.map((entrada) => entrada.id));
const galeria = computed(() => ficha.value?.galeria ?? []);
const { elegir } = useAtraccionElegida();
const datos = computed(() => ficha.value?.datosPracticos ?? null);
const eventos = computed(() => ficha.value?.eventos ?? null);
const clima = computed(() => ficha.value?.clima ?? null);
const llegadas = computed(() => ficha.value?.llegadas ?? null);
const { dias, itinerario, estado: estadoItinerario, actualizando, reintentar: reintentarItinerario } = useItinerario(iata);
const { origen: origenPrecios, precios, estado: estadoPrecios, actualizando: cotizando, reintentar: reintentarPrecios } = usePrecios(iata, origen);
const estadoGuia = computed(() => estadoBloque(ficha.value, "guia", !guia.value?.secciones.length));
</script>

<template>
  <div v-if="estado === 'error'" class="mx-auto max-w-lg py-10">
    <UEmpty icon="i-lucide-map-pin-off" :title="`No se pudo abrir ${iata}`" :description="mensajeError ?? undefined">
      <template #actions>
        <div class="mt-3 flex justify-center gap-2">
          <UButton v-if="puedeReintentar" label="Reintentar" icon="i-lucide-rotate-ccw" size="sm" @click="recargar" />
          <UButton to="/destinos" label="Ver destinos" icon="i-lucide-compass" size="sm" variant="subtle" color="neutral" />
        </div>
      </template>
    </UEmpty>
  </div>

  <div v-else class="space-y-6">
    <UButton to="/destinos" label="Volver a destinos" icon="i-lucide-arrow-left" size="sm" variant="link" color="neutral" class="px-0" />

    <PortadaDestino :ficha="ficha" :iata="iata" />

    <div class="lg:grid lg:grid-cols-[13rem_1fr] lg:gap-6">
      <aside class="sticky top-[calc(var(--header-bottom,5rem)+0.5rem)] z-10 -mx-3 mb-4 bg-background/90 px-3 py-2 backdrop-blur lg:mx-0 lg:mb-0 lg:self-start lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <IndiceFicha :entradas="indice" :activa="activa" />
      </aside>

      <div class="min-w-0 space-y-5">
        <IntroduccionDestino :ficha="ficha" />

        <BloqueFicha
          v-if="galeria.length"
          id="galeria"
          titulo="Fotos"
          icono="i-lucide-images"
          estado="listo"
          mensaje-vacio=""
        >
          <GaleriaDestino :fotos="galeria" :ciudad="ficha?.ciudad.nombre ?? iata" />
          <template #fuente>Fotos de Wikimedia Commons elegidas por la guía de Wikivoyage. Tocá una para verla en grande con su autor y licencia.</template>
        </BloqueFicha>

        <BloqueFicha
          id="clima"
          titulo="Clima"
          icono="i-lucide-cloud-sun"
          :estado="estadoBloque(ficha, 'clima', !clima?.dias.length && !clima?.actual)"
          mensaje-vacio="No hay pronóstico para esta ciudad."
          mensaje-error="El servicio del clima no respondió. Probá recargar en unos minutos."
        >
          <ClimaDestino v-if="clima" :clima="clima" />
          <template v-if="clima" #fuente>
            Datos: <a :href="clima.url" target="_blank" rel="noopener noreferrer" class="underline">Open-Meteo</a> · {{ clima.licencia }}.
            Pronóstico actualizado cada hora; promedios mensuales del reanálisis ERA5 de los últimos 5 años.
          </template>
        </BloqueFicha>

        <BloqueFicha
          v-if="puntos.length"
          id="mapa"
          titulo="Mapa de atracciones"
          icono="i-lucide-map-pin"
          estado="listo"
          mensaje-vacio=""
        >
          <ClientOnly>
            <MapaAtracciones v-if="ficha" :puntos="puntos" :centro="ficha.ciudad.centro" :aeropuertos="ficha.ciudad.aeropuertos" />
            <template #fallback><USkeleton class="h-72 w-full rounded-xl sm:h-96" /></template>
          </ClientOnly>
        </BloqueFicha>

        <BloqueFicha
          v-if="guia"
          id="itinerario"
          titulo="Itinerario sugerido"
          icono="i-lucide-route"
          :estado="estadoItinerario"
          mensaje-vacio="La guía no ubica sus atracciones en el mapa: no hay datos para armar un itinerario."
          mensaje-error="No se pudo armar el itinerario porque la guía no respondió."
        >
          <ItinerarioDestino v-if="itinerario" v-model:dias="dias" :itinerario="itinerario" :opciones="DIAS_ITINERARIO" :actualizando="actualizando" :con-mapa="puntos.length > 0" @ver-en-mapa="elegir" />
          <template v-if="itinerario?.guia" #fuente>
            Las atracciones más populares de
            <a :href="itinerario.guia.url" target="_blank" rel="noopener noreferrer" class="underline">Wikivoyage — {{ itinerario.guia.titulo }}</a>
            <template v-if="itinerario.guia.idioma === 'en'"> (en inglés)</template>
            ({{ itinerario.guia.licencia }}), ordenadas por la cantidad de Wikipedias que las tratan (Wikidata) y agrupadas por cercanía. Distancias en línea recta.
          </template>
          <template #accion-error>
            <UButton size="xs" variant="subtle" color="neutral" icon="i-lucide-rotate-ccw" label="Reintentar" class="mt-2" @click="reintentarItinerario()" />
          </template>
        </BloqueFicha>

        <template v-if="guia?.secciones.length">
          <BloqueFicha
            v-for="seccion in guia.secciones"
            :id="`seccion-${seccion.clave}`"
            :key="seccion.clave"
            :titulo="SECCIONES_GUIA[seccion.clave].titulo"
            :icono="SECCIONES_GUIA[seccion.clave].icono"
            estado="listo"
            mensaje-vacio=""
          >
            <div :lang="guia.idioma">
              <SeccionGuia :seccion="seccion" :lista-id="`lista-${seccion.clave}`" @ver-en-mapa="elegir" />
            </div>
            <template #fuente>
              Fuente: <a :href="guia.url" target="_blank" rel="noopener noreferrer" class="underline">Wikivoyage — {{ guia.titulo }}</a>
              <template v-if="guia.idioma === 'en'"> (en inglés)</template>
              · <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener noreferrer license" class="underline">{{ guia.licencia }}</a>
            </template>
          </BloqueFicha>
        </template>
        <BloqueFicha
          v-else-if="bloqueGuiaSinSecciones(ficha)"
          id="guia"
          titulo="Guía"
          icono="i-lucide-book-open"
          :estado="estadoGuia"
          mensaje-vacio="Wikivoyage no tiene qué ver, hacer o comer para este destino."
          mensaje-error="La guía de Wikivoyage no respondió. Probá recargar en unos minutos."
        />

        <BloqueFicha
          id="datos"
          titulo="Datos prácticos"
          icono="i-lucide-clipboard-list"
          :estado="estadoBloque(ficha, 'datos', !datos)"
          mensaje-vacio="Wikidata no tiene datos prácticos para esta ciudad."
        >
          <DatosPracticosDestino v-if="datos" :datos="datos" />
          <template v-if="datos" #fuente>
            Fuente: <a :href="datos.url" target="_blank" rel="noopener noreferrer" class="underline">Wikidata</a> · {{ datos.licencia }}
          </template>
        </BloqueFicha>

        <BloqueFicha
          id="eventos"
          titulo="Eventos y alertas"
          icono="i-lucide-siren"
          :estado="estadoBloque(ficha, 'eventos', !eventos?.eventos.length)"
          mensaje-vacio="Sin desastres naturales informados cerca en los últimos 30 días."
        >
          <EventosDestino v-if="eventos" :eventos="eventos.eventos" />
          <template v-if="eventos" #fuente>
            Fuente: <a :href="eventos.url" target="_blank" rel="noopener noreferrer" class="underline">GDACS</a>
            (Sistema Global de Alertas y Coordinación de Desastres). Informativo: consultá a las autoridades locales.
          </template>
        </BloqueFicha>

        <AeropuertoDestino v-for="aeropuerto in ficha?.ciudad.aeropuertos ?? []" :key="aeropuerto.id" :aeropuerto="aeropuerto" />

        <BloqueFicha
          id="llegar"
          titulo="Llegar en avión"
          icono="i-lucide-plane-landing"
          :estado="estadoBloque(ficha, 'llegadas', !llegadas?.llegadas.length)"
          mensaje-vacio="No hay vuelos directos a esta ciudad en el catálogo."
        >
          <LlegadasDestino v-if="llegadas && ficha" :llegadas="llegadas" :ciudad="ficha.ciudad.nombre" />
        </BloqueFicha>

        <BloqueFicha
          id="precios"
          titulo="Precios orientativos"
          icono="i-lucide-tag"
          :estado="estadoPrecios"
          mensaje-vacio="La consulta de precios de pasajes no está configurada en este servidor."
          mensaje-error="El servicio de precios no respondió. Probá en unos minutos."
        >
          <PreciosDestino v-if="precios" v-model:origen="origenPrecios" :precios="precios" :actualizando="cotizando" />
          <template v-if="precios" #fuente>
            Precio orientativo: el pasaje de ida y vuelta más barato de cada mes en búsquedas recientes de
            <a :href="precios.url" target="_blank" rel="noopener noreferrer" class="underline">{{ precios.fuente }}</a>, en {{ precios.moneda }}.
            No es una oferta: puede cambiar o no estar disponible al comprar.
          </template>
          <template #accion-error>
            <UButton size="xs" variant="subtle" color="neutral" icon="i-lucide-rotate-ccw" label="Reintentar" class="mt-2" @click="reintentarPrecios()" />
          </template>
        </BloqueFicha>
      </div>
    </div>
  </div>
</template>
