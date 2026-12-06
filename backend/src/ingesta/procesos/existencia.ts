import { NotFoundException } from '@nestjs/common';

/** Devuelve el servicio de catálogo o responde 404. */
export function exigirPipeline<T>(fila: T | null | undefined): T {
  if (!fila) throw new NotFoundException('Pipeline no encontrado');
  return fila;
}

/** Devuelve la ejecución o responde 404. */
export function exigirEjecucion<T>(fila: T | null | undefined): T {
  if (!fila) throw new NotFoundException('Ejecución no encontrada');
  return fila;
}
