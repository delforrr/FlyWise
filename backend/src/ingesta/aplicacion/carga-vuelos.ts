type ConsultaCargaVuelos =
  | { alcance: 'mensual'; periodo: string }
  | { alcance: 'tramo'; periodo: string; origenId: string; destinoId: string };

type EjecutarCarga<Alcance extends ConsultaCargaVuelos['alcance']> = (
  consulta: Extract<ConsultaCargaVuelos, { alcance: Alcance }>,
  solicitanteId: string,
) => Promise<{ ejecucionId: string }>;

export interface CargasVuelos {
  coberturaMensual: string;
  /** Último mes que publicó la fuente de la carga mensual; null si no se pudo determinar. */
  ultimoPeriodoMensual: () => Promise<string | null>;
  mensual: EjecutarCarga<'mensual'>;
  tramo: EjecutarCarga<'tramo'>;
}

/** Token de inyección del puerto CargasVuelos. */
export const CARGAS_VUELOS = Symbol('CARGAS_VUELOS');
