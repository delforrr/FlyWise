import { computed, reactive, ref, watch } from 'vue';
import type { DefinicionProveedor, ValorServicio } from '~/shared/types/configuracionServicio';

type Seccion = 'identidad' | 'parametros' | 'programacion';

/**
 * Estado del asistente común de configuración de servicios: pasos según el proveedor,
 * validación por paso y valor final. Un paso muestra sus errores recién después de intentar dejarlo.
 */
export function useConfiguracionServicio(proveedores: readonly DefinicionProveedor[], inicial: ValorServicio | null) {
  const primero = proveedores[0];
  if (!primero) throw new Error('El asistente necesita al menos un proveedor');
  const definicionInicial = proveedores.find((p) => p.id === inicial?.proveedor) ?? primero;
  const form = reactive<ValorServicio>(inicial
    ? { ...inicial, parametros: { ...inicial.parametros } }
    : {
      proveedor: definicionInicial.id,
      nombre: '',
      parametros: definicionInicial.parametrosIniciales(),
      expresionCron: '',
      zonaHoraria: 'UTC',
      pausado: true,
    });
  const definicion = computed(() => proveedores.find((p) => p.id === form.proveedor) ?? definicionInicial);
  const pasoActual = ref(1);
  const intentados = reactive<Record<Seccion, boolean>>({ identidad: false, parametros: false, programacion: false });

  const secciones = computed<Seccion[]>(() => (definicion.value.paso
    ? ['identidad', 'parametros', 'programacion'] : ['identidad', 'programacion']));
  const pasos = computed(() => secciones.value.map((seccion, indice) => ({
    num: indice + 1,
    label: seccion === 'identidad' ? 'Identidad'
      : seccion === 'parametros' ? definicion.value.paso?.titulo ?? 'Parámetros' : 'Planificación',
  })));

  /** Al cambiar de proveedor los parámetros del anterior no aplican. */
  watch(() => form.proveedor, () => {
    form.parametros = definicion.value.parametrosIniciales();
    intentados.parametros = false;
  });

  const cronObligatorio = computed(() => {
    const permitidas = definicion.value.frecuencias;
    return Boolean(permitidas?.length) && !permitidas?.includes('manual');
  });
  const erroresParametros = computed(() => definicion.value.validar(form.parametros));
  const errorCron = computed(() => (cronObligatorio.value && form.expresionCron.trim().split(/\s+/).length !== 5
    ? 'Indicá una programación válida de cinco campos.' : ''));
  const errorNombre = computed(() => (form.nombre.trim() ? '' : 'El nombre es obligatorio.'));
  const valida: Record<Seccion, () => boolean> = {
    identidad: () => !errorNombre.value,
    parametros: () => Object.keys(erroresParametros.value).length === 0,
    programacion: () => !errorCron.value,
  };
  const errores = computed(() => ({
    nombre: intentados.identidad ? errorNombre.value : '',
    parametros: intentados.parametros ? erroresParametros.value : {},
    cron: intentados.programacion ? errorCron.value : '',
  }));
  const seccionActual = computed(() => secciones.value[pasoActual.value - 1] ?? 'identidad');

  /** Para llegar a un paso hay que tener válidos los anteriores; si no, se muestra el primero inválido. */
  function irAPaso(destino: number) {
    for (const [indice, seccion] of secciones.value.entries()) {
      if (destino > indice + 1 && !valida[seccion]()) {
        intentados[seccion] = true;
        pasoActual.value = indice + 1;
        return;
      }
    }
    pasoActual.value = destino;
  }
  function siguiente() {
    const seccion = seccionActual.value;
    intentados[seccion] = true;
    if (valida[seccion]() && pasoActual.value < secciones.value.length) pasoActual.value++;
  }
  function anterior() {
    if (pasoActual.value > 1) pasoActual.value--;
  }
  /** Valor listo para guardar, o `null` si algún paso es inválido (y entonces se muestra ese paso). */
  function valorParaGuardar(): ValorServicio | null {
    for (const seccion of secciones.value) intentados[seccion] = true;
    const indice = secciones.value.findIndex((seccion) => !valida[seccion]());
    if (indice >= 0) {
      pasoActual.value = indice + 1;
      return null;
    }
    return { ...form, nombre: form.nombre.trim(), parametros: { ...form.parametros } };
  }

  return { form, definicion, pasos, pasoActual, seccionActual, errores, irAPaso, siguiente, anterior, valorParaGuardar };
}
