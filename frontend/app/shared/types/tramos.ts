/** Filtros de los tramos de una fuente; `mes` vacío suma todo el año. */
export interface FiltrosTramos {
  anio: string;
  mes: string;
  origenId: string | null;
  destinoId: string | null;
  aerolineaId: string | null;
}

/** Métricas de un tramo y aerolínea sumadas sobre el período pedido. */
export interface TramoFuente {
  origenId: string;
  destinoId: string;
  aerolineaId: string;
  origen: string | null;
  destino: string | null;
  aerolinea: string | null;
  aerolineaCodigo: string | null;
  vuelosTotales: number;
  vuelosCancelados: number;
  vuelosDesviados: number;
  vuelosPuntuales: number;
  vuelosSinEvidencia: number;
  vuelosSinEstado: number;
  otp15: number | null;
  tasaCancelacion: number | null;
  demoraPromedioMin: number | null;
  fuentes: string[];
}
