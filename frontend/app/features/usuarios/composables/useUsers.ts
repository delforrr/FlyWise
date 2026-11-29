import { authService } from '../../autenticacion/services/authService';
import { createUserService } from '../services/userService';
import { useAuth } from '../../autenticacion/composables/useAuth';
import type { Rol } from '../../autenticacion/types/sesion';
import { computed, ref } from 'vue';
import { ZodError } from 'zod';
import { ErrorSolicitud, erroresDeCampo } from '../../../shared/utils/erroresCampo';
import { estadoHttp, mensajeBackend } from '../../../shared/services/http';
import { createUserSchema, updateUserSchema, userSchema, type ManagedUser, type UserForm } from '../schemas/userSchemas';

export function useUsers() {
  const { user: sessionUser, authenticatedRequest } = useAuth();
  const userService = createUserService();
  const usuarios = ref<ManagedUser[]>([]);
  const currentUser = ref<ManagedUser | null>(null);
  const loading = ref(true);
  const saving = ref(false);
  const error = ref('');
  const search = ref('');
  const rol = ref<Rol | 'all'>('all');
  const filteredUsers = computed(() => usuarios.value.filter(user =>
    user.correo.toLowerCase().includes(search.value.trim().toLowerCase()) &&
    (rol.value === 'all' || user.rol === rol.value),
  ));

  async function request<T>(action: (accessToken: string | null) => Promise<T>): Promise<T> {
    try {
      return await authenticatedRequest(action);
    } catch (cause: unknown) {
      const estado = estadoHttp(cause);
      if (estado === 400) {
        const campos = erroresDeCampo(cause);
        throw new ErrorSolicitud(campos[0]?.message ?? 'Revisá los datos ingresados.', campos);
      }
      // El backend también responde 409 cuando el cambio dejaría al sistema sin ADMIN.
      if (estado === 409 && /ADMIN/.test(mensajeBackend(cause) ?? ''))
        throw new Error('Debe quedar al menos una cuenta de administrador.', { cause });
      if (estado === 409) throw new ErrorSolicitud('Ese correo ya pertenece a otra cuenta.', [{ name: 'correo', message: 'Ese correo ya pertenece a otra cuenta.' }]);
      if (estado === 403) throw new Error('No tenés permiso para realizar esta acción.', { cause });
      if (estado === 404) throw new Error('La cuenta ya no existe. Actualizá el listado.', { cause });
      if (cause instanceof Error && !estado) throw cause;
      throw new Error('No pudimos completar la solicitud. Intentá nuevamente.', { cause });
    }
  }

  async function load() {
    loading.value = true;
    error.value = '';
    try {
      const [profile, rows] = await Promise.all([request(token => authService.getProfile(token)), request(token => userService.list(token))]);
      currentUser.value = userSchema.parse(profile);
      sessionUser.value = currentUser.value;
      usuarios.value = rows;
    } catch (cause: unknown) {
      if (cause instanceof ZodError) error.value = 'La API devolvió datos de usuarios incompatibles.';
      else error.value = cause instanceof Error ? cause.message : 'No pudimos cargar los usuarios.';
    } finally {
      loading.value = false;
    }
  }

  async function save(form: UserForm, id?: string) {
    if (saving.value) return false;
    saving.value = true;
    try {
      const user = await guardarCuenta(form, id);
      if (id) usuarios.value = usuarios.value.map(row => row.id === id ? user : row);
      else usuarios.value.unshift(user);
      if (id === currentUser.value?.id) {
        currentUser.value = user;
        sessionUser.value = user;
      }
      return true;
    } finally {
      saving.value = false;
    }
  }

  function guardarCuenta(form: UserForm, id?: string) {
    if (!id) {
      const alta = createUserSchema.parse(form);
      return request(token => userService.create(token, alta));
    }
    const cambios = updateUserSchema.parse(form);
    return request(token => userService.update(token, id, cambios));
  }

  async function remove(user: ManagedUser) {
    if (saving.value) return false;
    if (user.id === currentUser.value?.id) throw new Error('No podés eliminar tu propia cuenta desde esta pantalla.');
    saving.value = true;
    try {
      await request(token => userService.remove(token, user.id));
      usuarios.value = usuarios.value.filter(row => row.id !== user.id);
      return true;
    } finally {
      saving.value = false;
    }
  }

  return { usuarios, currentUser, loading, saving, error, search, rol, filteredUsers, load, save, remove };
}
