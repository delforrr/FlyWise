import type { ZodSafeParseResult } from 'zod';
import type {
  FieldMappingRule, IngestionDataFormat, IngestionSourceType, PipelineConnectionConfig, ProcesoEtl, StoredPipeline, TargetEntity,
} from '../types/etl';
import { describirProgramacion } from './programacion';

/** Valores editables del asistente de servicios ETL. */
export interface FormularioPipeline {
  nombre: string;
  nombreConjunto: string;
  descripcion: string;
  icon: string;
  entidadDestino: TargetEntity;
  tipoFuente: IngestionSourceType;
  proveedor?: 'openflights' | 'ourairports';
  urlEndpoint: string;
  metodoHttp: 'GET';
  formatoDatos: IngestionDataFormat;
  separadorCsv?: string;
  csvConCabecera?: boolean;
  headers: { key: string; referenciaCredencial: string }[];
  mapeoEsquema: FieldMappingRule[];
  cron: string;
  zona: string;
  tamanoLote: number;
  tiempoLimiteSegundos: number;
  maximoReintentos: number;
}

export const ICONOS_SERVICIO = [
  'i-lucide-database', 'i-lucide-plane-takeoff', 'i-lucide-radar', 'i-lucide-route', 'i-lucide-timer',
  'i-lucide-map-pin', 'i-lucide-git-commit-horizontal', 'i-lucide-globe', 'i-lucide-radio', 'i-lucide-cpu',
];

export const ENTIDADES_DESTINO: { value: TargetEntity; label: string; descripcion: string; disabled?: boolean }[] = [
  { value: 'paises', label: 'Países', descripcion: 'Nombre y código ISO opcional.' },
  { value: 'aerolineas', label: 'Aerolíneas', descripcion: 'Identidad, códigos y estado del catálogo.' },
  { value: 'aeropuertos', label: 'Catálogo de Aeropuertos y Pistas', descripcion: 'Coordenadas SRID 4326, pistas y códigos ICAO/IATA.' },
  { value: 'rutas', label: 'Red de Conexiones y Rutas', descripcion: 'Pares origen-destino, operadoras y arcos geodésicos.' },
  { value: 'otp_metrics', label: 'OTP-15 (próxima entrega)', descripcion: 'Vuelos, demoras en minutos, cancelaciones y métricas.', disabled: true },
];

/** Guardrail RNF-04: lotes de 1.000 a 5.000 filas por chunk de BullMQ. */
export const TAMANOS_LOTE = [1000, 2000, 5000];

/** Un servicio nuevo arranca como fuente HTTP de aeropuertos con la programación diaria de las 04:00. */
export function formularioVacio(): FormularioPipeline {
  return {
    nombre: '', nombreConjunto: '', descripcion: '', icon: 'i-lucide-database', entidadDestino: 'aeropuertos',
    tipoFuente: 'http_stream', proveedor: undefined, urlEndpoint: 'https://', metodoHttp: 'GET', formatoDatos: 'csv',
    separadorCsv: ',', csvConCabecera: true, headers: [], mapeoEsquema: [],
    cron: '0 4 * * *', zona: 'UTC', tamanoLote: 2000, tiempoLimiteSegundos: 300, maximoReintentos: 2,
  };
}

/** Carga en el formulario el detalle guardado; exige la configuración completa que el editor necesita. */
export function formularioDesdeDetalle(detalle: StoredPipeline, icon = 'i-lucide-database'): FormularioPipeline {
  const { conexion, mapeoEsquema, configuracionProgramacion: plan, entidadDestino } = detalle;
  if (!conexion || !mapeoEsquema || !plan || !entidadDestino) throw new Error('La configuración del pipeline está incompleta.');
  return {
    nombre: detalle.nombre,
    nombreConjunto: detalle.nombreConjunto,
    descripcion: detalle.descripcion,
    icon,
    entidadDestino,
    tipoFuente: conexion.tipoFuente,
    proveedor: conexion.proveedor,
    urlEndpoint: conexion.urlEndpoint ?? 'https://',
    metodoHttp: conexion.metodoHttp ?? 'GET',
    formatoDatos: conexion.formatoDatos,
    separadorCsv: conexion.separadorCsv,
    csvConCabecera: conexion.csvConCabecera,
    headers: (conexion.headers ?? []).map(header => ({ ...header })),
    mapeoEsquema: [...mapeoEsquema],
    cron: plan.expresionCron,
    zona: plan.zonaHoraria ?? 'UTC',
    tamanoLote: plan.tamanoLote,
    tiempoLimiteSegundos: plan.tiempoLimiteSegundos,
    maximoReintentos: plan.maximoReintentos,
  };
}

/** Un servicio de archivo no tiene URL, cabeceras ni proveedor: se ejecuta al subir el archivo. */
export function conexionDe(form: FormularioPipeline): PipelineConnectionConfig {
  const csv = { formatoDatos: form.formatoDatos, separadorCsv: form.separadorCsv, csvConCabecera: form.csvConCabecera };
  if (form.tipoFuente === 'archivo') return { tipoFuente: 'archivo', ...csv };
  return {
    proveedor: form.proveedor,
    tipoFuente: form.tipoFuente,
    urlEndpoint: form.urlEndpoint,
    metodoHttp: form.metodoHttp,
    ...csv,
    headers: form.headers.filter(h => h.key.trim() !== ''),
  };
}

/** Servicio listo para guardar; una descripción vacía en el alta toma el texto por defecto. */
export function servicioDe(form: FormularioPipeline, editando: boolean): Partial<ProcesoEtl> {
  return {
    nombre: form.nombre.trim(),
    nombreConjunto: form.nombreConjunto.trim(),
    descripcion: editando ? form.descripcion : form.descripcion.trim() || 'Pipeline de ingesta de datos aeronáuticos.',
    icon: form.icon,
    entidadDestino: form.entidadDestino,
    conexion: conexionDe(form),
    mapeoEsquema: form.mapeoEsquema,
    scheduleDescription: describirProgramacion(form.cron, form.zona),
    configuracionProgramacion: {
      expresionCron: form.cron,
      zonaHoraria: form.zona,
      tamanoLote: form.tamanoLote,
      tiempoLimiteSegundos: form.tiempoLimiteSegundos,
      maximoReintentos: form.maximoReintentos,
    },
  };
}

/** Mensaje del primer error de validación de un campo; vacío si el campo es válido. */
export function errorDeCampo(resultado: ZodSafeParseResult<unknown>, campo: string) {
  if (resultado.success) return '';
  return resultado.error.issues.find(issue => issue.path[0] === campo)?.message ?? '';
}
