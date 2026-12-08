/** `GET /metricas/aeropuertos/:id/indicadores`; porcentajes 0–100. */
export interface IndicadoresAeropuerto {
  /** Puntualidad de llegada de EUROCONTROL: no es el OTP-15 de las rutas. */
  puntualidad: {
    semanal: number | null;
    acumuladoAnual: number | null;
    desde: string;
    hasta: string;
    tendencia: { hasta: string; valor: number }[];
    atribucion: string;
  } | null;
  actividad: {
    periodo: string;
    despegues: number;
    aterrizajes: number;
    destinos: { codigo: string; nombre: string | null; despegues: number }[];
    atribucion: string;
  } | null;
}
