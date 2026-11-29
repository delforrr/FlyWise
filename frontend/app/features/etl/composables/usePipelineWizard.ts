import { computed, reactive, ref, watch } from 'vue';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { pipelineConnectionSchema, pipelineIdentitySchema, pipelineScheduleConfigSchema, pipelineSchema } from '../schemas/pipelineSchemas';
import { TARGET_FIELDS_CATALOG, type ProbeEndpointResult, type ProcesoEtl } from '../types/etl';
import { columnasDeArchivo } from '../utils/columnasCsv';
import { conexionDe, errorDeCampo, formularioDesdeDetalle, formularioVacio, servicioDe } from '../utils/pipelineWizard';
import { usePipelineCrud } from './usePipelineCrud';
import { mensajeError } from '~/shared/utils/errores';

export const TOTAL_PASOS = 4;
type Paso = 1 | 2 | 3 | 4;

/**
 * Estado del asistente de servicios ETL: formulario, validación por paso, prueba de la
 * conexión y columnas detectadas. Abrir el asistente (o cambiar el servicio editado)
 * relee el detalle; las respuestas de una apertura anterior se descartan.
 */
export function usePipelineWizard(abierto: () => boolean, servicio: () => ProcesoEtl | null) {
  const { loadPipeline, testEndpoint } = usePipelineCrud();
  const form = reactive(formularioVacio());
  const pasoActual = ref<number>(1);
  /** Un paso muestra sus errores recién después de intentar dejarlo. */
  const intentados = reactive<Record<Paso, boolean>>({ 1: false, 2: false, 3: false, 4: false });
  const cargandoDetalle = ref(false);
  const errorDetalle = ref('');
  const probando = ref(false);
  const resultadoPrueba = ref<ProbeEndpointResult | null>(null);
  const columnasDetectadas = ref<string[]>([]);
  // Archivo de ejemplo: solo se lee su primera fila en el navegador para detectar columnas.
  const archivoMuestra = ref<File | null>(null);
  const errorMuestra = ref('');
  /** Señal de la apertura vigente: reabrir o cambiar de servicio descarta lo que siga en vuelo. */
  const apertura = useSolicitudVigente();
  let vigente = apertura.iniciar();

  const esArchivo = computed(() => form.tipoFuente === 'archivo');
  const conexion = computed(() => conexionDe(form));

  const identidad = computed(() => pipelineIdentitySchema.safeParse({
    nombre: form.nombre, nombreConjunto: form.nombreConjunto, descripcion: form.descripcion, icon: form.icon, entidadDestino: form.entidadDestino,
  }));
  const conexionValida = computed(() => pipelineConnectionSchema.safeParse(conexion.value));
  const programacion = computed(() => pipelineScheduleConfigSchema.safeParse({
    cronPreset: form.cron ? 'custom' : 'manual',
    expresionCron: form.cron,
    scheduleDescription: 'Cadencia',
    tamanoLote: form.tamanoLote,
    tiempoLimiteSegundos: form.tiempoLimiteSegundos,
    maximoReintentos: form.maximoReintentos,
  }));
  /** OurAirports trae su formato oficial: no requiere mapear campos a mano. */
  const camposSinMapear = computed(() => (form.proveedor === 'ourairports' ? [] : TARGET_FIELDS_CATALOG[form.entidadDestino] ?? [])
    .filter(campo => campo.required)
    .filter(campo => !form.mapeoEsquema.find(regla => regla.campoDestino === campo.key)?.columnaOrigen?.trim()));

  const pasoValido: Record<Paso, () => boolean> = {
    1: () => identidad.value.success,
    2: () => conexionValida.value.success,
    3: () => camposSinMapear.value.length === 0,
    4: () => programacion.value.success,
  };
  /** Errores visibles por campo: solo después de intentar dejar el paso. */
  const errores = computed(() => ({
    nombre: intentados[1] ? errorDeCampo(identidad.value, 'nombre') : '',
    nombreConjunto: intentados[1] ? errorDeCampo(identidad.value, 'nombreConjunto') : '',
    urlEndpoint: intentados[2] ? errorDeCampo(conexionValida.value, 'urlEndpoint') : '',
    separadorCsv: intentados[2] ? errorDeCampo(conexionValida.value, 'separadorCsv') : '',
    mapeo: intentados[3] && camposSinMapear.value.length > 0,
    cron: intentados[4] ? errorDeCampo(programacion.value, 'expresionCron') : '',
  }));

  watch([abierto, () => servicio()?.id], async ([abre, id]) => {
    const signal = vigente = apertura.iniciar();
    probando.value = false;
    errorDetalle.value = '';
    cargandoDetalle.value = Boolean(abre && id);
    if (!abre) return;
    pasoActual.value = 1;
    resultadoPrueba.value = null;
    Object.assign(intentados, { 1: false, 2: false, 3: false, 4: false });
    if (!id) {
      Object.assign(form, formularioVacio());
      columnasDetectadas.value = [];
    } else {
      try {
        const detalle = await loadPipeline(id, signal);
        if (signal.aborted) return;
        Object.assign(form, formularioDesdeDetalle(detalle, servicio()?.icon));
        columnasDetectadas.value = form.mapeoEsquema.map(regla => regla.columnaOrigen);
      } catch (error) {
        if (!signal.aborted) errorDetalle.value = mensajeError(error, 'No se pudo cargar el pipeline.');
        return;
      } finally {
        if (!signal.aborted) cargandoDetalle.value = false;
      }
    }
    archivoMuestra.value = null;
    errorMuestra.value = '';
  }, { immediate: true });

  // Al pasar a archivo se descartan la programación, el proveedor instalado y la prueba de la URL.
  watch(() => form.tipoFuente, tipo => {
    if (tipo !== 'archivo') return;
    form.cron = '';
    form.proveedor = undefined;
    resultadoPrueba.value = null;
  });

  async function detectarDesdeMuestra() {
    const archivo = archivoMuestra.value;
    const signal = vigente;
    if (!archivo) return;
    try {
      const columnas = await columnasDeArchivo(archivo, form.separadorCsv, form.csvConCabecera);
      if (signal.aborted || archivo !== archivoMuestra.value) return;
      errorMuestra.value = columnas.length ? '' : 'El archivo no tiene filas para detectar columnas.';
      columnasDetectadas.value = columnas;
    } catch {
      if (!signal.aborted) errorMuestra.value = 'No se pudo leer el archivo de ejemplo.';
    }
  }
  watch([() => form.separadorCsv, () => form.csvConCabecera], () => void detectarDesdeMuestra());

  function elegirMuestra(archivo: File | null) {
    archivoMuestra.value = archivo;
    void detectarDesdeMuestra();
  }

  async function probarConexion() {
    const signal = vigente;
    probando.value = true;
    try {
      const resultado = await testEndpoint(conexion.value);
      if (signal.aborted) return;
      resultadoPrueba.value = resultado;
      columnasDetectadas.value = resultado.detectedColumns;
    } catch (error) {
      if (signal.aborted) return;
      resultadoPrueba.value = {
        success: false, statusCode: 0, latencyMs: 0, contentType: '', sampleRows: [], detectedColumns: [],
        mensajeError: mensajeError(error, 'No se pudo comprobar el recurso'),
      };
    } finally {
      if (!signal.aborted) probando.value = false;
    }
  }

  /** Las columnas de la prueba pasan al mapeo, que es el paso siguiente. */
  function aplicarColumnas(columnas: string[]) {
    columnasDetectadas.value = columnas;
    intentados[2] = false;
    pasoActual.value = 3;
  }

  /** Para llegar a un paso hay que tener válidos los anteriores; si no, se muestra el primero inválido. */
  function irAPaso(destino: number) {
    for (const paso of [1, 2, 3] as const) {
      if (destino > paso && !pasoValido[paso]()) {
        intentados[paso] = true;
        pasoActual.value = paso;
        return;
      }
    }
    pasoActual.value = destino;
  }

  function siguiente() {
    const paso = pasoActual.value as Paso;
    if (paso < TOTAL_PASOS) {
      intentados[paso] = true;
      if (!pasoValido[paso]()) return;
      pasoActual.value++;
    }
  }

  function anterior() {
    if (pasoActual.value > 1) pasoActual.value--;
  }

  /** Servicio listo para guardar, o `null` si algún paso es inválido (y entonces se muestra ese paso). */
  function servicioParaGuardar(): Partial<ProcesoEtl> | null {
    if (cargandoDetalle.value || errorDetalle.value) return null;
    Object.assign(intentados, { 1: true, 2: true, 3: true, 4: true });
    const invalido = ([1, 2, 3, 4] as const).find(paso => !pasoValido[paso]());
    if (invalido) {
      pasoActual.value = invalido;
      return null;
    }
    const datos = servicioDe(form, Boolean(servicio()));
    return pipelineSchema.safeParse(datos).success ? datos : null;
  }

  return {
    form, pasoActual, esArchivo, conexion, errores, camposSinMapear, cargandoDetalle, errorDetalle,
    probando, resultadoPrueba, columnasDetectadas, archivoMuestra, errorMuestra,
    elegirMuestra, probarConexion, aplicarColumnas, irAPaso, siguiente, anterior, servicioParaGuardar,
  };
}
