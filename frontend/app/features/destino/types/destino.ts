export interface ListadoTuristico {
  nombre: string
  descripcion: string | null
  url: string | null
}

export interface GuiaDestino {
  fuente: 'Wikivoyage'
  licencia: string
  idioma: 'es' | 'en'
  titulo: string
  url: string
  ver: ListadoTuristico[]
  hacer: ListadoTuristico[]
}

/** Escala oficial de cuatro niveles (0 = precauciones normales, 3 = evitar todo viaje). */
export type NivelAviso = 0 | 1 | 2 | 3

export interface AvisoViaje {
  fuente: string
  nivel: NivelAviso
  resumen: string
  avisosRegionales: boolean
  publicado: string | null
  url: string
}

export interface InformacionDestino {
  aeropuerto: { iata: string; nombre: string; ciudad: string | null; pais: string }
  guia: GuiaDestino | null
  aviso: AvisoViaje | null
  /** Fuentes que no respondieron: se informan sin ocultar la otra. */
  errores: ('guia' | 'aviso')[]
}
