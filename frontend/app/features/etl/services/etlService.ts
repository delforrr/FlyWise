import type { BackendRequest } from '~/shared/services/http';
import type { Periodo } from '~/types/periodo';
import type {
  EtlJobRecord, EtlLogEntry, PipelineConnectionConfig, PoblacionOperacion, ProbeEndpointResult, ProcesoEtl, StoredPipeline,
} from '../types/etl';

export interface EventoEjecucion { id: string; creadoEn: string; nivel: EtlLogEntry['nivel']; mensaje: string }
export interface MuestraDescartadaApi {
  id: string;
  intento?: number;
  numeroFila: number;
  muestraOriginal: string;
  motivo: string;
  campo: string | null;
  creadoEn: string;
}
/** Disparo programado que no corrió porque otra ejecución del mismo servicio seguía activa. */
export interface DisparoOmitido { id: string; periodo: Periodo; ejecucionActivaId: string }
/** Población de operaciones que cambiaría de fuente al ejecutar el servicio. */
export type CambioFuente = PoblacionOperacion & {
  origen: { nombre: string; iata: string | null };
  destino: { nombre: string; iata: string | null };
  aerolinea: { nombre: string };
  ejecucionEtl: { fuente: string } | null;
  fuentes: unknown;
};
export interface DatosServicioOperaciones {
  nombre: string;
  pausado: boolean;
  proveedor: 'OAG' | 'BTS';
  periodo: Periodo;
  expresionCron: string;
  zonaHoraria: string;
  tramos?: { origenId?: string; destinoId?: string }[];
}

/** Servicios ETL (`/etl/*`): configuración, ejecución, historial y diagnóstico. */
export function createEtlService(request: BackendRequest) {
  const proceso = (id: string, sufijo = '') => `/etl/procesos/${id}${sufijo}`;
  return {
    procesos: () => request<StoredPipeline[]>('/etl/procesos'),
    historial: () => request<EtlJobRecord[]>('/etl/historial'),
    eventos: (ejecucionId: string) => request<EventoEjecucion[]>(`/etl/ejecuciones/${ejecucionId}/eventos`),
    muestras: (ejecucionId: string, intento: number) =>
      request<MuestraDescartadaApi[]>(`/etl/ejecuciones/${ejecucionId}/muestras`, { query: { intento } }),
    reintentar: (ejecucionId: string) => request<unknown>(`/etl/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),

    detalle: (id: string, signal?: AbortSignal) => request<StoredPipeline>(proceso(id), { signal }),
    crear: (datos: Partial<ProcesoEtl>) => request<ProcesoEtl>('/etl/procesos', { method: 'POST', body: datos }),
    actualizar: (id: string, cambios: object) => request<unknown>(proceso(id), { method: 'PATCH', body: cambios }),
    eliminar: (id: string) => request<unknown>(proceso(id), { method: 'DELETE' }),
    probarConexion: (conexion: PipelineConnectionConfig) =>
      request<ProbeEndpointResult>('/etl/procesos/probar', { method: 'POST', body: conexion }),

    /** Encola una ejecución; con `autorizarCambioFuente` acepta reemplazar la fuente de esas poblaciones. */
    ejecutar: (id: string, autorizarCambioFuente?: PoblacionOperacion[]) =>
      request<{ ejecucionId: string }>(proceso(id, '/ejecutar'), {
        method: 'POST',
        ...(autorizarCambioFuente?.length && { body: { autorizarCambioFuente } }),
      }),
    /** Sube el CSV de un servicio de tipo archivo y lo ejecuta. */
    subirArchivo(id: string, archivo: File) {
      const body = new FormData();
      body.append('archivo', archivo, archivo.name);
      return request<unknown>(proceso(id, '/archivo'), { method: 'POST', body });
    },
    historialProceso: (id: string, signal?: AbortSignal) => request<EtlJobRecord[]>(proceso(id, '/historial'), { signal }),
    disparosOmitidos: (id: string, signal?: AbortSignal) => request<DisparoOmitido[]>(proceso(id, '/disparos-omitidos'), { signal }),
    cambiosDeFuente: (id: string, pagina: number, limite: number, signal?: AbortSignal) =>
      request<CambioFuente[]>(proceso(id, '/cambios-de-fuente'), { query: { pagina, limite }, signal }),
    guardarServicioOperaciones: (datos: DatosServicioOperaciones, id?: string) =>
      request<unknown>(`/etl/procesos/operaciones${id ? `/${id}` : ''}`, { method: id ? 'PATCH' : 'POST', body: datos }),
  };
}
