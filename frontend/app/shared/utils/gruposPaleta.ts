import { MINIMO_BUSQUEDA } from '../services/aeropuertos';
import type { Aeropuerto } from '../types/airport';
import { ATAJOS_MAPA, TECLA_MANUAL } from './atajos';

/** Acciones que ejecuta la paleta de comandos; la paleta decide cómo cerrar y adónde navegar. */
export interface AccionesPaleta {
  filtrarMapa: () => unknown;
  alternar3D: () => unknown;
  orientarNorte: () => unknown;
  encuadrarRuta: () => unknown;
  limpiarSeleccion: () => unknown;
  navegar: (ruta: string) => unknown;
  alternarTema: () => unknown;
  verAtajos: () => unknown;
  seleccionarAeropuerto: (aeropuerto: Aeropuerto) => unknown;
}

/** Estado de la búsqueda remota de aeropuertos que alimenta el grupo de resultados. */
export interface BusquedaAeropuertosPaleta {
  termino: string;
  resultados: Aeropuerto[];
  buscando: boolean;
  fallo: boolean;
}

export interface ItemPaleta {
  id: string;
  label: string;
  descripcion?: string;
  icon?: string;
  suffix?: string;
  kbds?: string[];
  disabled?: boolean;
  loading?: boolean;
  onSelect?: () => unknown;
}

export interface GrupoPaleta {
  id: string;
  label: string;
  icon?: string;
  /** Los resultados remotos ya vienen filtrados por el backend: Fuse no debe volver a filtrarlos. */
  ignoreFilter?: boolean;
  items: ItemPaleta[];
}

const SECCIONES: { ruta: string; id: string; label: string; descripcion: string; icon: string }[] = [
  { ruta: '/destinos', id: 'nav-destinos', label: 'Destinos', descripcion: 'Guías de viaje, datos prácticos, alertas y vuelos directos por ciudad', icon: 'i-lucide-compass' },
  { ruta: '/explorar', id: 'nav-explorar', label: 'Explorador de Rutas y Puntualidad', descripcion: 'Visualizador geoespacial interactivo y auditoría OTP-15', icon: 'i-lucide-map' },
  { ruta: '/admin', id: 'nav-admin', label: 'Consola de Monitoreo ETL', descripcion: 'Estado de pipelines, métricas de ingesta y auditoría de descartes', icon: 'i-lucide-activity' },
  { ruta: '/login', id: 'nav-login', label: 'Iniciar Sesión Administrativa', descripcion: 'Panel de acceso y credenciales para operadores', icon: 'i-lucide-lock' },
  { ruta: '/', id: 'nav-home', label: 'Inicio / Portada', descripcion: 'Pantalla principal del sistema FlyWise', icon: 'i-lucide-home' },
];

function itemEstado(id: string, label: string, icon: string, loading = false): ItemPaleta {
  return { id, label, icon, disabled: true, loading };
}

/** Grupo de aeropuertos: aparece desde `MINIMO_BUSQUEDA` caracteres y cubre carga, error y vacío. */
function crearGrupoAeropuertos(acciones: AccionesPaleta, busqueda: BusquedaAeropuertosPaleta): GrupoPaleta | null {
  const termino = busqueda.termino.trim();
  if (termino.length < MINIMO_BUSQUEDA) return null;
  const items: ItemPaleta[] = busqueda.resultados.map(aeropuerto => ({
    id: `airport-${aeropuerto.id}`,
    label: `${aeropuerto.iata} · ${aeropuerto.nombre}`,
    descripcion: [aeropuerto.ciudad, aeropuerto.pais].filter(Boolean).join(', '),
    icon: 'i-lucide-plane',
    suffix: aeropuerto.icao,
    onSelect: () => acciones.seleccionarAeropuerto(aeropuerto),
  }));
  if (!items.length) {
    if (busqueda.fallo) items.push(itemEstado('airports-error', 'No se pudo buscar aeropuertos', 'i-lucide-circle-alert'));
    else if (busqueda.buscando) items.push(itemEstado('airports-loading', 'Buscando aeropuertos…', 'i-lucide-loader-circle', true));
    else items.push(itemEstado('airports-empty', `Sin aeropuertos para «${termino}»`, 'i-lucide-search-x'));
  }
  return { id: 'airports', label: 'Aeropuertos', icon: 'i-lucide-plane', ignoreFilter: true, items };
}

/** Por cada aeropuerto encontrado, un acceso a la ficha turística de su ciudad. */
function crearGrupoDestinos(acciones: AccionesPaleta, busqueda: BusquedaAeropuertosPaleta): GrupoPaleta | null {
  if (busqueda.termino.trim().length < MINIMO_BUSQUEDA) return null;
  const items: ItemPaleta[] = busqueda.resultados.flatMap(({ id, codigoIata, ciudad, nombre }) => codigoIata
    ? [{
        id: `destino-${id}`,
        label: `Explorar destino · ${ciudad || nombre}`,
        descripcion: `Guía, datos prácticos y vuelos directos a ${codigoIata}`,
        icon: 'i-lucide-compass',
        suffix: codigoIata,
        onSelect: () => acciones.navegar(`/destinos/${codigoIata}`),
      }]
    : []);
  return items.length ? { id: 'destinations', label: 'Destinos', icon: 'i-lucide-compass', ignoreFilter: true, items } : null;
}

/** Grupos de la paleta de comandos, en el orden en que se muestran. */
export function crearGruposPaleta(acciones: AccionesPaleta, busqueda?: BusquedaAeropuertosPaleta): GrupoPaleta[] {
  const aeropuertos = busqueda ? crearGrupoAeropuertos(acciones, busqueda) : null;
  const destinos = busqueda ? crearGrupoDestinos(acciones, busqueda) : null;
  return [
    ...(aeropuertos ? [aeropuertos] : []),
    ...(destinos ? [destinos] : []),
    {
      id: 'global-map', label: 'Mapa global', items: [
        { id: 'filter-global-map', label: 'Filtrar mapa', icon: 'i-lucide-list-filter', onSelect: acciones.filtrarMapa },
      ],
    },
    {
      id: 'map-actions', label: 'Acciones Rápidas de Mapa', icon: 'i-lucide-zap', items: [
        { id: 'action-toggle-3d', label: 'Alternar perspectiva 2D / 3D', descripcion: 'Cambiar inclinación y ángulo visual del mapa de navegación', icon: 'i-lucide-box', kbds: [ATAJOS_MAPA.alternar3D.tecla], onSelect: acciones.alternar3D },
        { id: 'action-reset-north', label: 'Orientar mapa al Norte (0°)', descripcion: 'Restablecer orientación azimutal de navegación a 0°', icon: 'i-lucide-compass', kbds: [ATAJOS_MAPA.orientarNorte.tecla], onSelect: acciones.orientarNorte },
        { id: 'action-fit-route', label: 'Reencuadrar cámara a la ruta', descripcion: 'Ajustar la cámara a los aeropuertos seleccionados', icon: 'i-lucide-focus', kbds: [ATAJOS_MAPA.encuadrar.tecla], onSelect: acciones.encuadrarRuta },
        { id: 'action-clear-selection', label: 'Limpiar selección de ruta', descripcion: 'Deseleccionar origen, destino y reiniciar visualización global', icon: 'i-lucide-rotate-ccw', kbds: [ATAJOS_MAPA.limpiarSeleccion.tecla], onSelect: acciones.limpiarSeleccion },
      ],
    },
    {
      id: 'navigation', label: 'Navegación del Sistema', icon: 'i-lucide-compass',
      items: SECCIONES.map(({ ruta, ...seccion }) => ({ ...seccion, suffix: ruta, onSelect: () => acciones.navegar(ruta) })),
    },
    {
      id: 'cabin', label: 'Preferencia de Cabina', icon: 'i-lucide-sun-moon', items: [
        { id: 'action-toggle-theme', label: 'Alternar Modo Claro / Oscuro', descripcion: 'Cambiar el esquema de iluminación instrumental de cabina', icon: 'i-lucide-sun-moon', kbds: ['T'], onSelect: acciones.alternarTema },
      ],
    },
    {
      id: 'manual', label: 'Manual de Cabina', icon: 'i-lucide-circle-help', items: [
        { id: 'action-shortcuts', label: 'Ver atajos de teclado (?)', descripcion: 'Desplegar la guía de comandos y atajos operacionales', icon: 'i-lucide-help-circle', kbds: [TECLA_MANUAL], onSelect: acciones.verAtajos },
      ],
    },
  ];
}
