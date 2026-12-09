import { guardar, type BackendRequest } from '~/shared/services/http';
import type { Pagina } from '~/shared/types/paginacion';
import type { Periodo } from '~/shared/types/periodo';
import type { MuestraDescartada, ProveedorOperaciones } from '~/shared/types/ejecucion';
import type { AerolineaRef } from '~/shared/types/aerolinea';
import type { AeropuertoRef } from '~/shared/types/airport';
import type {
  CambiosProceso, EjecucionHistorial, PipelineConnectionConfig, PoblacionOperacion, ProbeEndpointResult, ProcesoEtl, StoredPipeline, TriggerSyncOptions,
} from '../types/etl';

/** Disparo programado que no corrió porque otra ejecución del mismo servicio seguía activa. */
export interface DisparoOmitido { id: string; periodo: Periodo; ejecucionActivaId: string }
/** Población de operaciones que cambiaría de fuente al ejecutar el servicio. */
export type CambioFuente = PoblacionOperacion & {
  origen: Pick<AeropuertoRef, 'nombre' | 'iata'>;
  destino: Pick<AeropuertoRef, 'nombre' | 'iata'>;
  aerolinea: Pick<AerolineaRef, 'nombre'>;
  ejecucion: { servicio: { proveedor: string } | null } | null;
  fuentes: string[];
};
export interface DatosServicioOperaciones {
  nombre: string;
  pausado: boolean;
  proveedor: ProveedorOperaciones;
  expresionCron: string;
  zonaHoraria: string;
  tramos?: { origenId?: string; destinoId?: string }[];
}

/** Servicios ETL (`/etl/*`): configuración, ejecución, historial y diagnóstico. */
export interface EventoEjecucion { id: string; creadoEn: string; nivel: 'info' | 'success' | 'warn' | 'error'; mensaje: string }

export function createEtlService(request: BackendRequest) {
  const proceso = (id: string, sufijo = '') => `/etl/procesos/${id}${sufijo}`;
  return {
    procesos: () => request<StoredPipeline[]>('/etl/procesos'),
    historial: () => request<EjecucionHistorial[]>('/etl/historial'),
    eventos: (ejecucionId: string, signal?: AbortSignal) => request<EventoEjecucion[]>(`/etl/ejecuciones/${ejecucionId}/eventos`, { signal }),
    muestras: (ejecucionId: string, intento: number) =>
      request<MuestraDescartada[]>(`/etl/ejecuciones/${ejecucionId}/muestras`, { query: { intento } }),
    reintentar: (ejecucionId: string) => request<{ ejecucionId: string }>(`/etl/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),

    detalle: (id: string, signal?: AbortSignal) => request<StoredPipeline>(proceso(id), { signal }),
    crear: (datos: Partial<ProcesoEtl>) => request<ProcesoEtl>('/etl/procesos', { method: 'POST', body: datos }),
    actualizar: (id: string, cambios: CambiosProceso) => request<StoredPipeline>(proceso(id), { method: 'PATCH', body: cambios }),
    eliminar: (id: string) => request<StoredPipeline>(proceso(id), { method: 'DELETE' }),
    probarConexion: (conexion: PipelineConnectionConfig) =>
      request<ProbeEndpointResult>('/etl/procesos/probar', { method: 'POST', body: conexion }),

    /** Encola una ejecución; con `autorizarCambioFuente` acepta reemplazar la fuente de esas poblaciones. */
    ejecutar(id: string, { autorizarCambioFuente, periodo }: Pick<TriggerSyncOptions, 'autorizarCambioFuente' | 'periodo'> = {}) {
      const body = { ...(periodo && { periodo }), ...(autorizarCambioFuente?.length && { autorizarCambioFuente }) };
      return request<{ ejecucionId: string }>(proceso(id, '/ejecutar'), { method: 'POST', ...(Object.keys(body).length && { body }) });
    },
    /** Sube el CSV de un servicio de tipo archivo y lo ejecuta. */
    subirArchivo(id: string, archivo: File) {
      const body = new FormData();
      body.append('archivo', archivo, archivo.name);
      return request<{ ejecucionId: string }>(proceso(id, '/archivo'), { method: 'POST', body });
    },
    historialProceso: (id: string, signal?: AbortSignal) => request<EjecucionHistorial[]>(proceso(id, '/historial'), { signal }),
    disparosOmitidos: (id: string, signal?: AbortSignal) => request<DisparoOmitido[]>(proceso(id, '/disparos-omitidos'), { signal }),
    cambiosDeFuente: (id: string, query: { periodo: Periodo; pagina: number; limite: number }, signal?: AbortSignal) =>
      request<Pagina<CambioFuente>>(proceso(id, '/cambios-de-fuente'), { query, signal }),
    guardarServicioOperaciones: (datos: DatosServicioOperaciones, id?: string) =>
      guardar<StoredPipeline>(request, '/etl/procesos/operaciones', id, datos),
  };
}
