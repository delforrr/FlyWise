import type { FormError } from '@nuxt/ui';
import { computed, ref } from 'vue';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { camposDe } from '~/shared/utils/erroresCampo';
import type { DatosCatalogo, DatosOferta } from '../schemas/catalogos';
import { esRuta, type RegistroCatalogo, type RutaAdmin } from '../types/catalogo';
import type { useAdministracionCatalogo } from './useAdministracionCatalogo';
import { mensajeError } from '~/shared/utils/errores';

type Catalogo = Pick<ReturnType<typeof useAdministracionCatalogo>,
  'detalle' | 'guardar' | 'archivar' | 'guardarOferta' | 'archivarOferta'>;

/**
 * Diálogos de una pantalla de catálogo: editor, ofertas de una ruta y confirmación de archivo.
 * Abrir un registro relee su detalle; solo la última apertura aplica.
 */
export function useCatalogoEdicion(catalogo: Catalogo) {
  const editorAbierto = ref(false);
  const editando = ref<RegistroCatalogo | null>(null);
  const archivando = ref<RegistroCatalogo | null>(null);
  const ofertas = ref<RutaAdmin | null>(null);
  const errorMutacion = ref('');
  const erroresCampo = ref<FormError[]>([]);
  const lecturaDetalle = useSolicitudVigente();
  const confirmandoArchivo = computed({
    get: () => !!archivando.value,
    set: (abierto: boolean) => { if (!abierto) archivando.value = null; },
  });

  function fallo(causa: unknown) {
    erroresCampo.value = camposDe(causa);
    errorMutacion.value = mensajeError(causa, 'No pudimos completar la operación.');
  }

  /** Corre una acción del usuario limpiando el error anterior y mostrando el nuevo si falla. */
  async function intentar(accion: () => Promise<void>, { limpiarCampos = false } = {}) {
    errorMutacion.value = '';
    if (limpiarCampos) erroresCampo.value = [];
    try {
      await accion();
    } catch (causa) {
      fallo(causa);
    }
  }

  /** Lee el detalle vigente del registro; `null` si otra apertura la reemplazó. */
  async function leerDetalle(registro: RegistroCatalogo) {
    const signal = lecturaDetalle.iniciar();
    errorMutacion.value = '';
    try {
      const detalle = await catalogo.detalle(registro.id, signal);
      return signal.aborted ? null : detalle;
    } catch (causa) {
      if (!signal.aborted) fallo(causa);
      return null;
    }
  }

  async function editar(registro: RegistroCatalogo | null) {
    if (!registro) {
      lecturaDetalle.cancelar();
      errorMutacion.value = '';
      editando.value = null;
      editorAbierto.value = true;
      return;
    }
    const detalle = await leerDetalle(registro);
    if (!detalle) return;
    editando.value = detalle;
    editorAbierto.value = true;
  }

  async function verOfertas(ruta: RegistroCatalogo) {
    const detalle = await leerDetalle(ruta);
    if (detalle && esRuta(detalle)) ofertas.value = detalle;
  }

  function pedirArchivo(registro: RegistroCatalogo) {
    errorMutacion.value = '';
    archivando.value = registro;
  }

  const enviar = (datos: DatosCatalogo) => intentar(async () => {
    if (await catalogo.guardar(datos, editando.value?.id)) editorAbierto.value = false;
  }, { limpiarCampos: true });

  const confirmarArchivo = () => intentar(async () => {
    if (archivando.value && await catalogo.archivar(archivando.value.id)) archivando.value = null;
  });

  const liberar = (registro: RegistroCatalogo) => intentar(async () => {
    await catalogo.guardar({ protegidoManualmente: false }, registro.id);
  });

  /** Tras guardar o archivar una oferta se relee la ruta para mostrar sus ofertas vigentes. */
  async function releerRuta(cambio: (rutaId: string) => Promise<boolean>) {
    const ruta = ofertas.value;
    if (!ruta || !await cambio(ruta.id)) return;
    const detalle = await catalogo.detalle(ruta.id);
    if (esRuta(detalle)) ofertas.value = detalle;
  }

  const enviarOferta = (datos: DatosOferta, id?: string) =>
    intentar(() => releerRuta(rutaId => catalogo.guardarOferta(rutaId, datos, id)), { limpiarCampos: true });

  const archivarOferta = (id: string) =>
    intentar(() => releerRuta(rutaId => catalogo.archivarOferta(rutaId, id)));

  return {
    editorAbierto, editando, archivando, confirmandoArchivo, ofertas, errorMutacion, erroresCampo,
    editar, verOfertas, pedirArchivo, enviar, confirmarArchivo, liberar, enviarOferta, archivarOferta,
  };
}
