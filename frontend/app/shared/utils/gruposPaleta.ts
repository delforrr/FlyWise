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
}

export interface ItemPaleta {
  id: string;
  label: string;
  descripcion?: string;
  icon?: string;
  suffix?: string;
  kbds?: string[];
  onSelect: () => unknown;
}

export interface GrupoPaleta {
  id: string;
  label: string;
  icon?: string;
  items: ItemPaleta[];
}

const SECCIONES: { ruta: string; id: string; label: string; descripcion: string; icon: string }[] = [
  { ruta: '/explorar', id: 'nav-explorar', label: 'Explorador de Rutas y Puntualidad', descripcion: 'Visualizador geoespacial interactivo y auditoría OTP-15', icon: 'i-lucide-map' },
  { ruta: '/admin', id: 'nav-admin', label: 'Consola de Monitoreo ETL', descripcion: 'Estado de pipelines, métricas de ingesta y auditoría de descartes', icon: 'i-lucide-activity' },
  { ruta: '/login', id: 'nav-login', label: 'Iniciar Sesión Administrativa', descripcion: 'Panel de acceso y credenciales para operadores', icon: 'i-lucide-lock' },
  { ruta: '/', id: 'nav-home', label: 'Inicio / Portada', descripcion: 'Pantalla principal del sistema FlyWise', icon: 'i-lucide-home' },
];

/** Grupos de la paleta de comandos, en el orden en que se muestran. */
export function crearGruposPaleta(acciones: AccionesPaleta): GrupoPaleta[] {
  return [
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
