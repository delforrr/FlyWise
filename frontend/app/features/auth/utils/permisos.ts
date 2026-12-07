import type { Rol } from "../types/sesion";

export type { Rol };

export interface SeccionAdministracion {
  label: string;
  to: string;
  icon: string;
  roles: readonly Rol[];
  grupo: GrupoAdministracion;
}

export type GrupoAdministracion = "Cargas" | "Datos" | "Administración";

const SOLO_ADMIN: readonly Rol[] = ["ADMIN"];
const ADMIN_Y_OPERADOR: readonly Rol[] = ["ADMIN", "OPERATOR"];

// Espeja los @Roles del backend; la API sigue siendo la barrera real.
export const seccionesAdministracion: readonly SeccionAdministracion[] = [
  { label: "Resumen", to: "/admin", icon: "i-lucide-activity", roles: SOLO_ADMIN, grupo: "Cargas" },
  { label: "Estado del sistema", to: "/admin/sistema", icon: "i-lucide-gauge", roles: SOLO_ADMIN, grupo: "Administración" },
  { label: "Fuentes de datos", to: "/admin/servicios", icon: "i-lucide-server", roles: SOLO_ADMIN, grupo: "Cargas" },
  { label: "Indicadores", to: "/admin/indicadores", icon: "i-lucide-chart-line", roles: SOLO_ADMIN, grupo: "Cargas" },
  { label: "Aeropuertos", to: "/admin/aeropuertos", icon: "i-lucide-map-pin", roles: ADMIN_Y_OPERADOR, grupo: "Datos" },
  { label: "Aerolíneas", to: "/admin/aerolineas", icon: "i-lucide-plane", roles: ADMIN_Y_OPERADOR, grupo: "Datos" },
  { label: "Países", to: "/admin/paises", icon: "i-lucide-flag", roles: ADMIN_Y_OPERADOR, grupo: "Datos" },
  { label: "Rutas y ofertas", to: "/admin/rutas", icon: "i-lucide-route", roles: ADMIN_Y_OPERADOR, grupo: "Datos" },
  { label: "Vuelos", to: "/admin/vuelos", icon: "i-lucide-plane-takeoff", roles: ADMIN_Y_OPERADOR, grupo: "Datos" },
  { label: "Usuarios", to: "/admin/usuarios", icon: "i-lucide-users", roles: SOLO_ADMIN, grupo: "Administración" },
];

function seccionDe(path: string) {
  const ruta = path.replace(/\/+$/, "") || "/";
  return [...seccionesAdministracion]
    .sort((a, b) => b.to.length - a.to.length)
    .find((s) => ruta === s.to || ruta.startsWith(`${s.to}/`));
}

/** Secciones que el rol puede ver en la navegación. */
export function navegacionPara(rol: Rol | undefined) {
  return seccionesAdministracion.filter((s) => !!rol && s.roles.includes(rol));
}

/** Las secciones visibles del rol, agrupadas por tema; un grupo sin secciones no aparece. */
export function gruposPara(rol: Rol | undefined) {
  const visibles = navegacionPara(rol);
  return (["Cargas", "Datos", "Administración"] as const)
    .map((grupo) => ({ grupo, secciones: visibles.filter((s) => s.grupo === grupo) }))
    .filter(({ secciones }) => secciones.length > 0);
}

/** Una ruta administrativa desconocida solo se permite a ADMIN. */
export function puedeAcceder(rol: Rol | undefined, path: string) {
  if (!rol) return false;
  const seccion = seccionDe(path);
  return seccion ? seccion.roles.includes(rol) : rol === "ADMIN";
}

/** Primera sección visible del rol, o `null` si la cuenta no tiene acceso al panel. */
export function inicioAdministracion(rol: Rol | undefined) {
  return navegacionPara(rol)[0]?.to ?? null;
}

export function esAdministrador(rol: Rol | undefined) {
  return rol === "ADMIN";
}
