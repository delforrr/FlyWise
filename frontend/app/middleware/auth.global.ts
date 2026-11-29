import { useAuth } from '../features/autenticacion/composables/useAuth';
import { inicioAdministracion, puedeAcceder } from '../features/autenticacion/utils/permisos';

export default defineNuxtRouteMiddleware(async to => {
  if (to.path !== '/admin' && !to.path.startsWith('/admin/') && to.path !== '/login') return;
  const auth = useAuth();
  let authenticated = auth.isAuthenticated() || await auth.restoreSession();
  // El rol decide la sección: un token sin usuario cargado se completa con la sesión.
  if (authenticated && !auth.user.value) authenticated = await auth.restoreSession();
  const inicio = inicioAdministracion(auth.user.value?.rol);
  // Una cuenta sin secciones accesibles no entra al panel ni rebota entre rutas.
  if (authenticated && !inicio) {
    auth.clearSession();
    authenticated = false;
  }
  if (to.path === '/login') {
    if (authenticated && inicio) return navigateTo(inicio);
  } else if (!authenticated || !inicio) return navigateTo('/login');
  else if (!puedeAcceder(auth.user.value?.rol, to.path)) return navigateTo(inicio);
});
