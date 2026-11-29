import { z } from "zod";
import { esAeropuerto, esRuta, type RegistroCatalogo } from "../types/catalogo";

export const aeropuertoSchema = z.object({
  nombre: z.string().trim().min(1, "Ingresá un nombre.").max(255),
  ciudad: z
    .string()
    .trim()
    .max(255)
    .nullish()
    .transform((v) => v || null),
  paisId: z.uuid("Seleccioná un país."),
  iata: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(?:[A-Z]{3})?$/)
    .nullish()
    .transform((v) => v || null),
  icao: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(?:[A-Z0-9]{4})?$/)
    .nullish()
    .transform((v) => v || null),
  latitud: z.number("Ingresá la latitud.").min(-90).max(90),
  longitud: z.number("Ingresá la longitud.").min(-180).max(180),
});
export const aerolineaSchema = z
  .object({
    nombre: z.string().trim().min(1, "Ingresá un nombre.").max(255),
    paisId: z
      .uuid()
      .nullish()
      .transform((v) => v || null),
    iata: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^(?:[A-Z0-9]{2})?$/)
      .nullish()
      .transform((v) => v || null),
    icao: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^(?:[A-Z0-9]{3})?$/)
      .nullish()
      .transform((v) => v || null),
    actividad: z.enum(["desconocida", "activa", "inactiva"]),
  })
  .transform(({ actividad, ...datos }) => ({
    ...datos,
    activa: actividad === "desconocida" ? null : actividad === "activa",
  }));
export const rutaSchema = z
  .object({
    origenId: z.uuid("Seleccioná un origen."),
    destinoId: z.uuid("Seleccioná un destino."),
  })
  .refine((v) => v.origenId !== v.destinoId, {
    path: ["destinoId"],
    message: "El destino debe ser distinto del origen.",
  });
export const ofertaRutaSchema = z.object({
  aerolineaId: z
    .uuid()
    .nullish()
    .transform((v) => v || null),
  codigoAerolinea: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(?:[A-Z0-9]{2,3})?$/)
    .nullish()
    .transform((v) => v || null),
  codigoCompartido: z.boolean(),
  escalas: z.number().int().min(0).max(2147483647),
});
export type DatosOferta =
  z.output<typeof ofertaRutaSchema> | { protegidoManualmente: false };
export type DatosCatalogo =
  | z.output<typeof aeropuertoSchema>
  | z.output<typeof aerolineaSchema>
  | z.output<typeof rutaSchema>;
/** Valores del editor de catálogo; un mismo formulario sirve a aeropuertos, aerolíneas y rutas. */
export interface FormularioCatalogo {
  nombre: string;
  ciudad: string;
  paisId: string | null;
  iata: string;
  icao: string;
  latitud: number;
  longitud: number;
  actividad: "activa" | "inactiva" | "desconocida";
  origenId: string | null;
  destinoId: string | null;
}

/** Carga un registro en el editor; sin registro devuelve el formulario de alta vacío. */
export function formularioDesdeRegistro(registro: RegistroCatalogo | null): FormularioCatalogo {
  const vacio: FormularioCatalogo = {
    nombre: "", ciudad: "", paisId: null, iata: "", icao: "", latitud: 0, longitud: 0,
    actividad: "desconocida", origenId: null, destinoId: null,
  };
  if (!registro) return vacio;
  if (esRuta(registro)) return { ...vacio, origenId: registro.origenId, destinoId: registro.destinoId };
  const comunes = { ...vacio, nombre: registro.nombre, paisId: registro.paisId, iata: registro.iata ?? "", icao: registro.icao ?? "" };
  if (esAeropuerto(registro))
    return { ...comunes, ciudad: registro.ciudad ?? "", latitud: registro.latitud, longitud: registro.longitud };
  return { ...comunes, actividad: registro.activa == null ? "desconocida" : registro.activa ? "activa" : "inactiva" };
}
