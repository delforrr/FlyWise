import type { NivelOtp } from '~/shared/types/route';

/** Contrato de /destinos (módulo turístico). Las fuentes externas pueden faltar: van en null. */

/** Imagen de Wikimedia Commons con la atribución que exige su licencia. */
export interface Imagen {
  url: string;
  ancho: number | null;
  alto: number | null;
  /** Página del archivo en Commons, con su licencia completa. */
  pagina: string;
  autor: string | null;
  licencia: string | null;
  licenciaUrl: string | null;
}

export interface CiudadIndice {
  /** IATA del aeropuerto más conectado: es la URL de la ciudad. */
  iata: string;
  /** Nombre del catálogo (suele estar en inglés). */
  ciudad: string;
  /** Nombre de Wikidata, en español si existe; null si la fuente no respondió a tiempo. */
  nombreEs: string | null;
  foto: Imagen | null;
  pais: string;
  codigoIsoPais: string | null;
  aeropuertos: { iata: string; nombre: string }[];
  cantidadRutas: number;
}

export interface Punto {
  lat: number;
  lon: number;
}

export interface AeropuertoDeCiudad {
  id: string;
  iata: string;
  nombre: string;
  latitud: number;
  longitud: number;
}

export interface CiudadFicha {
  iata: string;
  nombre: string;
  pais: string;
  codigoIsoPais: string | null;
  centro: Punto;
  aeropuertos: AeropuertoDeCiudad[];
}

export type Portada = Imagen;

/** Foto de la galería: una imagen del artículo de Wikivoyage con su epígrafe. */
export interface ImagenGaleria extends Imagen {
  leyenda: string | null;
}

export type ClaveSeccion = 'ver' | 'hacer' | 'comer' | 'salir' | 'comprar' | 'seguridad';

export interface ListadoTuristico {
  nombre: string;
  descripcion: string | null;
  url: string | null;
  lat: number | null;
  lon: number | null;
}

export interface SeccionGuia {
  clave: ClaveSeccion;
  listados: ListadoTuristico[];
  parrafos: string[];
}

export interface GuiaDestino {
  fuente: 'Wikivoyage';
  licencia: string;
  /** `en` cuando no hay artículo útil en español: la página lo aclara. */
  idioma: 'es' | 'en';
  titulo: string;
  url: string;
  introduccion: string | null;
  secciones: SeccionGuia[];
}

export interface DatosPracticos {
  monedas: { nombre: string; codigo: string | null }[];
  idiomas: string[];
  husos: string[];
  enchufes: string[];
  prefijo: string | null;
  fuente: 'Wikidata';
  licencia: string;
  url: string;
}

export type NivelAlerta = 'verde' | 'naranja' | 'rojo';

export interface EventoCercano {
  id: string;
  /** Código GDACS: EQ, TC, FL, VO, DR, WF. */
  tipo: string;
  nivel: NivelAlerta;
  nombre: string;
  lat: number;
  lon: number;
  desde: string;
  hasta: string | null;
  severidad: string | null;
  paisesAfectados: string[];
  url: string | null;
  distanciaKm: number;
}

export interface EventosDestino {
  fuente: 'GDACS';
  url: string;
  eventos: EventoCercano[];
}

export interface LlegadaDestino {
  origenId: string;
  origenIata: string | null;
  origenNombre: string;
  origenCiudad: string | null;
  origenPais: string;
  destinoId: string;
  destinoIata: string;
  aerolineas: number;
  otp15: number | null;
  nivel: NivelOtp;
  /** Es el par que se venía mirando en el mapa. */
  destacada: boolean;
}

export interface LlegadasDestino {
  periodo: string | null;
  origen: string | null;
  llegadas: LlegadaDestino[];
}

/** Bloque de la ficha cuya fuente falló. */
export type BloqueDestino = 'datos' | 'guia' | 'portada' | 'galeria' | 'eventos' | 'llegadas';

export interface FichaDestino {
  ciudad: CiudadFicha;
  portada: Portada | null;
  galeria: ImagenGaleria[] | null;
  guia: GuiaDestino | null;
  datosPracticos: DatosPracticos | null;
  eventos: EventosDestino | null;
  llegadas: LlegadasDestino | null;
  errores: BloqueDestino[];
}
