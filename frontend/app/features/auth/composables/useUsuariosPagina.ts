import type { FormError } from '@nuxt/ui';
import { computed, ref } from 'vue';
import { usePaginaPorFiltro } from '../../../shared/composables/usePaginaPorFiltro';
import { camposDe } from '../../../shared/utils/erroresCampo';
import type { UserForm } from '../schemas/userSchemas';
import type { Usuario } from '../types/sesion';
import { useUsers } from './useUsers';
import { mensajeError } from '~/shared/utils/errores';

export const USUARIOS_POR_PAGINA = 10;

/** Estado de la pantalla de usuarios: paginación del directorio, formulario y confirmación de borrado. */
export function useUsuariosPagina() {
  const crud = useUsers();
  const { filteredUsers, search, rol, save, remove } = crud;

  const totalPaginas = computed(() => Math.max(1, Math.ceil(filteredUsers.value.length / USUARIOS_POR_PAGINA)));
  const pagina = usePaginaPorFiltro(() => [search.value, rol.value], () => totalPaginas.value);
  const filas = computed(() => filteredUsers.value.slice((pagina.value - 1) * USUARIOS_POR_PAGINA, pagina.value * USUARIOS_POR_PAGINA));

  const formularioAbierto = ref(false);
  const editando = ref<Usuario | null>(null);
  const eliminando = ref<Usuario | null>(null);
  const errorMutacion = ref('');
  const erroresCampo = ref<FormError[]>([]);
  const aviso = ref('');
  const confirmandoEliminacion = computed({
    get: () => !!eliminando.value,
    set: (abierto: boolean) => { if (!abierto) eliminando.value = null; },
  });

  function abrirFormulario(usuario: Usuario | null = null) {
    editando.value = usuario;
    errorMutacion.value = '';
    erroresCampo.value = [];
    formularioAbierto.value = true;
  }

  async function guardar(formulario: UserForm) {
    errorMutacion.value = '';
    erroresCampo.value = [];
    try {
      if (!(await save(formulario, editando.value?.id))) return;
      aviso.value = editando.value ? 'Cambios guardados.' : 'Usuario creado.';
      formularioAbierto.value = false;
    } catch (causa: unknown) {
      erroresCampo.value = camposDe(causa);
      errorMutacion.value = mensajeError(causa, 'No pudimos guardar el usuario.');
    }
  }

  function pedirEliminacion(usuario: Usuario) {
    errorMutacion.value = '';
    eliminando.value = usuario;
  }

  async function eliminar() {
    if (!eliminando.value) return;
    errorMutacion.value = '';
    try {
      if (!(await remove(eliminando.value))) return;
      aviso.value = 'Usuario eliminado.';
      eliminando.value = null;
    } catch (causa: unknown) {
      errorMutacion.value = mensajeError(causa, 'No pudimos eliminar el usuario.');
    }
  }

  function limpiarFiltros() {
    search.value = '';
    rol.value = 'all';
  }

  return {
    ...crud,
    pagina, filas,
    formularioAbierto, editando, eliminando, confirmandoEliminacion, errorMutacion, erroresCampo, aviso,
    abrirFormulario, guardar, pedirEliminacion, eliminar, limpiarFiltros,
  };
}
