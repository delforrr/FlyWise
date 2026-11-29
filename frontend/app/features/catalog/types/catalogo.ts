import type { ReferenciaCatalogo } from "~/shared/types/referencia";

/** Contrato de `/administracion/{aeropuertos,aerolineas,rutas}`. */
export type RecursoCatalogo = "aeropuertos" | "aerolineas" | "rutas";

/** Estado administrativo común a todos los registros del catálogo. */
interface EstadoRegistro {
  id: string;
  fuente: string | null;
  archivadoEn: string | null;
  protegidoManualmente: boolean;
}

export interface AeropuertoAdmin extends EstadoRegistro {
  nombre: string;
  ciudad: string | null;
  nombrePais: string;
  paisId: string | null;
  iata: string | null;
  icao: string | null;
  latitud: number;
  longitud: number;
}

export interface AerolineaAdmin extends EstadoRegistro {
  nombre: string;
  pais: string | null;
  paisId: string | null;
  iata: string | null;
  icao: string | null;
  activa: boolean | null;
}

export interface OfertaRuta extends EstadoRegistro {
  aerolineaId: string | null;
  codigoAerolinea: string | null;
  codigoCompartido: boolean;
  escalas: number;
  aerolinea: ReferenciaCatalogo | null;
}

export interface RutaAdmin extends EstadoRegistro {
  origenId: string;
  destinoId: string;
  origen: ReferenciaCatalogo;
  destino: ReferenciaCatalogo;
  ofertas: OfertaRuta[];
}

export type RegistroCatalogo = AeropuertoAdmin | AerolineaAdmin | RutaAdmin;

export const esRuta = (registro: RegistroCatalogo): registro is RutaAdmin => "origenId" in registro;
export const esAeropuerto = (registro: RegistroCatalogo): registro is AeropuertoAdmin => "latitud" in registro;
