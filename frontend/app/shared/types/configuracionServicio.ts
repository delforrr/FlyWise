import type { Component } from "vue";
import type { Frecuencia } from "~/shared/components/servicio/EtlScheduleFields.vue";

/** Parámetros propios de un proveedor; cada definición sabe qué contiene. */
export type ParametrosServicio = Record<string, unknown>;

/**
 * Lo que sabe un proveedor para configurarse con el asistente común: su paso de parámetros,
 * los valores iniciales y cómo validarlos. El asistente no conoce a ningún proveedor.
 */
export interface DefinicionProveedor {
  id: string;
  etiqueta: string;
  descripcion: string;
  /** Frecuencias de programación admitidas; vacío o ausente admite todas. */
  frecuencias?: readonly Frecuencia[];
  /** Paso de parámetros; un proveedor sin parámetros editables lo omite. */
  paso?: { titulo: string; componente: Component };
  parametrosIniciales: () => ParametrosServicio;
  /** Mensaje de error por campo; vacío cuando los parámetros son válidos. */
  validar: (parametros: ParametrosServicio) => Record<string, string>;
}

/** Valor que el asistente edita y entrega al guardar. */
export interface ValorServicio {
  proveedor: string;
  nombre: string;
  parametros: ParametrosServicio;
  expresionCron: string;
  zonaHoraria: string;
  pausado: boolean;
}
