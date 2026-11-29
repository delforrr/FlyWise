import type { FormError } from "@nuxt/ui";
import { datosError } from "../services/http";

/** Error de una petición que conserva los mensajes por campo de los DTO del backend. */
export class ErrorSolicitud extends Error {
  constructor(
    message: string,
    readonly campos: FormError[] = [],
  ) {
    super(message);
    this.name = "ErrorSolicitud";
  }
}

/**
 * Traduce `errores` del ValidationPipe a errores de UForm.
 * `alias` renombra propiedades del DTO que el formulario presenta con otro nombre.
 */
export function erroresDeCampo(causa: unknown, alias: Record<string, string> = {}): FormError[] {
  const errores = datosError(causa)?.errores;
  if (!errores || typeof errores !== "object") return [];
  return Object.entries(errores as Record<string, unknown>)
    .filter((par): par is [string, string[]] => Array.isArray(par[1]))
    .map(([campo, mensajes]) => ({ name: alias[campo] ?? campo, message: mensajes.join(" ") }));
}

export function camposDe(causa: unknown): FormError[] {
  return causa instanceof ErrorSolicitud ? causa.campos : [];
}
