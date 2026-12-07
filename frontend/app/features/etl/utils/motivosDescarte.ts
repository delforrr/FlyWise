import type { MuestraDescartada } from '~/shared/types/ejecucion';

export interface MotivoExplicado {
  titulo: string;
  accion: string;
}

/** Los motivos técnicos del backend, explicados con lo que se puede hacer. */
const MOTIVOS: readonly [RegExp, MotivoExplicado][] = [
  [/^endpoints:/, { titulo: 'No se encontró el aeropuerto de origen o de destino', accion: 'Cargá primero países y aeropuertos y volvé a cargar las rutas.' }],
  [/coincidencia ambigua/, { titulo: 'La ruta está repetida o se confunde con otra', accion: 'No hace falta hacer nada: se conserva la que ya estaba.' }],
  [/instalación sin aeropuerto operativo/, { titulo: 'No es un aeropuerto en funcionamiento', accion: 'Es normal: helipuertos y pistas cerradas no se incluyen.' }],
  [/idOpenflights:/, { titulo: 'La fila no tiene un identificador válido', accion: 'Es un dato incompleto de la fuente.' }],
  [/columns:/, { titulo: 'La fila no tiene las columnas esperadas', accion: 'Revisá que la fuente configurada sea la correcta.' }],
  [/obligatorio/, { titulo: 'Falta un dato obligatorio', accion: 'Revisá las columnas configuradas en la fuente.' }],
];

export function explicarMotivo(motivo: string): MotivoExplicado {
  return MOTIVOS.find(([patron]) => patron.test(motivo))?.[1]
    ?? { titulo: motivo, accion: 'Revisá la fila original.' };
}

/** Motivos de las muestras, del más frecuente al menos. */
export function resumirMotivos(muestras: readonly Pick<MuestraDescartada, 'motivo'>[]) {
  const grupos = new Map<string, MotivoExplicado & { cantidad: number }>();
  for (const { motivo } of muestras) {
    const explicado = explicarMotivo(motivo);
    const grupo = grupos.get(explicado.titulo) ?? { ...explicado, cantidad: 0 };
    grupo.cantidad++;
    grupos.set(explicado.titulo, grupo);
  }
  return [...grupos.values()].sort((a, b) => b.cantidad - a.cantidad);
}
