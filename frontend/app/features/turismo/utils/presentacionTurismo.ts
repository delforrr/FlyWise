import { estadoHttp } from '~/shared/services/http';
import { formatearFecha } from '~/shared/utils/formato';
import type {
  BloqueDestino,
  ClaveSeccion,
  EventoCercano,
  FichaDestino,
  GuiaDestino,
  NivelAlerta,
  Punto,
} from '../types/turismo';

/** Listados que se ven antes de «Ver todos»; el backend envía hasta 40 por sección. */
export const LISTADOS_VISIBLES = 8;

export const SECCIONES_GUIA: Record<ClaveSeccion, { titulo: string; icono: string }> = {
  ver: { titulo: 'Ver', icono: 'i-lucide-landmark' },
  hacer: { titulo: 'Hacer', icono: 'i-lucide-ticket' },
  comer: { titulo: 'Comer', icono: 'i-lucide-utensils' },
  salir: { titulo: 'Salir', icono: 'i-lucide-wine' },
  comprar: { titulo: 'Comprar', icono: 'i-lucide-shopping-bag' },
  seguridad: { titulo: 'Seguridad y salud', icono: 'i-lucide-shield-plus' },
};

export const PRESENTACION_ALERTA: Record<NivelAlerta, { etiqueta: string; color: 'success' | 'warning' | 'error' }> = {
  verde: { etiqueta: 'Alerta verde', color: 'success' },
  naranja: { etiqueta: 'Alerta naranja', color: 'warning' },
  rojo: { etiqueta: 'Alerta roja', color: 'error' },
};

const TIPOS_EVENTO: Record<string, { nombre: string; icono: string }> = {
  EQ: { nombre: 'Sismo', icono: 'i-lucide-activity' },
  TC: { nombre: 'Ciclón tropical', icono: 'i-lucide-tornado' },
  FL: { nombre: 'Inundación', icono: 'i-lucide-waves' },
  VO: { nombre: 'Erupción volcánica', icono: 'i-lucide-mountain' },
  DR: { nombre: 'Sequía', icono: 'i-lucide-sun' },
  WF: { nombre: 'Incendio forestal', icono: 'i-lucide-flame' },
};

export function tipoEvento(tipo: string) {
  return TIPOS_EVENTO[tipo] ?? { nombre: 'Evento', icono: 'i-lucide-triangle-alert' };
}

/** «3 nov 2026 – 5 nov 2026», o una sola fecha si coinciden; las inválidas se muestran como «—». */
export function periodoEvento({ desde, hasta }: Pick<EventoCercano, 'desde' | 'hasta'>): string {
  const inicio = formatearFecha(desde);
  const fin = formatearFecha(hasta);
  return fin === '—' || fin === inicio ? inicio : `${inicio} – ${fin}`;
}

/** «2026-10» → «octubre de 2026»; null si no hay período publicado. */
export function periodoLlegadas(periodo: string | null): string | null {
  const [anio, mes] = (periodo ?? '').split('-').map(Number);
  if (!anio || !mes || mes > 12) return null;
  return new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(anio, mes - 1, 1)));
}

export interface EntradaIndice {
  id: string;
  titulo: string;
  icono: string;
}

export interface PuntoAtraccion {
  nombre: string;
  descripcion: string | null;
  clave: ClaveSeccion;
  seccion: string;
  lat: number;
  lon: number;
  /** Miniatura para el popup, si el listado tiene foto. */
  imagen: string | null;
}

/** Listados de la guía con coordenadas, para el mapa de atracciones. */
export function puntosAtracciones(guia: GuiaDestino | null): PuntoAtraccion[] {
  return (guia?.secciones ?? []).flatMap(({ clave, listados }) =>
    listados.flatMap(({ nombre, descripcion, lat, lon, imagen }) =>
      lat === null || lon === null
        ? []
        : [{ nombre, descripcion, clave, seccion: SECCIONES_GUIA[clave].titulo, lat, lon, imagen: imagen?.url ?? null }]));
}

/**
 * Color de cada sección en el mapa: los cinco primeros tonos categóricos de la paleta de
 * referencia de dataviz, en orden fijo y validados en claro y oscuro con su script. En
 * modo claro varios quedan bajo 3:1 contra el fondo: el borde oscuro del punto, la leyenda
 * y el listado de cada sección dan el alivio que pide el validador.
 */
export const COLOR_SECCION: Record<ClaveSeccion, { claro: string; oscuro: string }> = {
  ver: { claro: '#257de0', oscuro: '#338ced' },
  hacer: { claro: '#f47230', oscuro: '#e76624' },
  comer: { claro: '#00b894', oscuro: '#00a888' },
  salir: { claro: '#f2a600', oscuro: '#d28e05' },
  comprar: { claro: '#ee7fac', oscuro: '#e24d8b' },
  seguridad: { claro: '#64748b', oscuro: '#94a3b8' },
};

/** Secciones presentes en el mapa, en el orden de la guía, con su color y cantidad. */
export function seccionesDelMapa(puntos: PuntoAtraccion[]) {
  const cantidades = new Map<ClaveSeccion, number>();
  for (const { clave } of puntos) cantidades.set(clave, (cantidades.get(clave) ?? 0) + 1);
  return (Object.keys(SECCIONES_GUIA) as ClaveSeccion[])
    .filter((clave) => cantidades.has(clave))
    .map((clave) => ({ clave, titulo: SECCIONES_GUIA[clave].titulo, colores: COLOR_SECCION[clave], cantidad: cantidades.get(clave) ?? 0 }));
}

/** Zoom del mapa de atracciones: más cerca se pierde el contexto de la calle; más lejos, la ciudad. */
export const ZOOM_ATRACCIONES = { minimo: 9, maximo: 16 } as const;
/** Margen mínimo alrededor de lo que se muestra, en grados (≈ 20 km en latitud). */
const MARGEN_MINIMO_GRADOS = 0.2;

/**
 * Rectángulo [[oeste, sur], [este, norte]] en el que se puede mover el mapa: abarca las
 * atracciones, los aeropuertos y el centro, con un margen de la mitad de su tamaño.
 */
export function limitesNavegacion(puntos: Punto[]): [[number, number], [number, number]] | null {
  if (!puntos.length) return null;
  const lats = puntos.map((p) => p.lat);
  const lons = puntos.map((p) => p.lon);
  const [sur, norte, oeste, este] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const margenLat = Math.max((norte - sur) / 2, MARGEN_MINIMO_GRADOS);
  const margenLon = Math.max((este - oeste) / 2, MARGEN_MINIMO_GRADOS);
  return [
    [Math.max(oeste - margenLon, -180), Math.max(sur - margenLat, -85)],
    [Math.min(este + margenLon, 180), Math.min(norte + margenLat, 85)],
  ];
}

/**
 * Si va el bloque «Guía» genérico en lugar de las secciones: mientras carga (como lugar
 * reservado) o cuando la guía existe pero no trae secciones. Sin guía o con su fuente
 * caída no va: el resumen ya lo dice y repetirlo sería ruido.
 */
export function bloqueGuiaSinSecciones(ficha: FichaDestino | null): boolean {
  return !ficha || (Boolean(ficha.guia) && !ficha.guia!.secciones.length);
}

/** Índice lateral de la ficha: los bloques fijos y las secciones que trae la guía. */
export function indiceFicha(ficha: FichaDestino | null): EntradaIndice[] {
  const secciones = ficha?.guia?.secciones.map(({ clave }) => ({ id: `seccion-${clave}`, ...SECCIONES_GUIA[clave] }));
  return [
    { id: 'resumen', titulo: 'Resumen', icono: 'i-lucide-info' },
    ...(ficha?.galeria?.length ? [{ id: 'galeria', titulo: 'Fotos', icono: 'i-lucide-images' }] : []),
    { id: 'clima', titulo: 'Clima', icono: 'i-lucide-cloud-sun' },
    ...(puntosAtracciones(ficha?.guia ?? null).length ? [{ id: 'mapa', titulo: 'Mapa', icono: 'i-lucide-map-pin' }] : []),
    ...(ficha?.guia ? [{ id: 'itinerario', titulo: 'Itinerario', icono: 'i-lucide-route' }] : []),
    ...(secciones?.length ? secciones : bloqueGuiaSinSecciones(ficha) ? [{ id: 'guia', titulo: 'Guía', icono: 'i-lucide-book-open' }] : []),
    { id: 'datos', titulo: 'Datos prácticos', icono: 'i-lucide-clipboard-list' },
    { id: 'eventos', titulo: 'Eventos', icono: 'i-lucide-siren' },
    { id: 'llegar', titulo: 'Llegar en avión', icono: 'i-lucide-plane-landing' },
    { id: 'precios', titulo: 'Precios', icono: 'i-lucide-tag' },
  ];
}

export type EstadoBloque = 'cargando' | 'error' | 'vacio' | 'listo';

/** Estado de un bloque: la ficha llega entera y cada fuente puede fallar o venir vacía. */
export function estadoBloque(ficha: FichaDestino | null, bloque: BloqueDestino, vacio: boolean): EstadoBloque {
  if (!ficha) return 'cargando';
  if (ficha.errores.includes(bloque)) return 'error';
  return vacio ? 'vacio' : 'listo';
}

/** Mensaje de una ficha que no se pudo abrir, según la respuesta del backend. */
export function mensajeErrorFicha(error: unknown): string {
  switch (estadoHttp(error)) {
    case 404: return 'No encontramos un aeropuerto con ese código IATA.';
    case 409: return 'Ese código IATA corresponde a más de un aeropuerto del catálogo.';
    case 400: return 'El código debe tener 3 letras o números (por ejemplo, EZE).';
    default: return 'No se pudo cargar el destino. Probá de nuevo en unos minutos.';
  }
}

/** Código IATA de la URL normalizado, o null si no tiene forma de código. */
export function normalizarIata(valor: unknown): string | null {
  const texto = typeof valor === 'string' ? valor.trim().toUpperCase() : '';
  return /^[A-Z0-9]{3}$/.test(texto) ? texto : null;
}

/** Largo máximo de la primera oración para destacarla: una más larga pesaría como un bloque. */
const LARGO_DESTACADO = 240;

/**
 * Parte la introducción en su primera oración (que se lee como bajada) y el resto. Usa el
 * segmentador del navegador para no cortar en abreviaturas como «aprox.» o «S. XIX».
 */
export function partirIntroduccion(texto: string, idioma = 'es'): { destacado: string | null; resto: string } {
  const completo = texto.trim();
  const segmentador = new Intl.Segmenter(idioma, { granularity: 'sentence' });
  const primera = segmentador.segment(completo)[Symbol.iterator]().next().value?.segment.trim() ?? '';
  if (!primera || primera.length > LARGO_DESTACADO) return { destacado: null, resto: completo };
  return { destacado: primera, resto: completo.slice(primera.length).trim() };
}
