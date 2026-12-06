import type { Type } from '@nestjs/common';
import { crearValidationPipe } from './validation-pipe.js';

/** Valida un valor armado dentro del sistema con las mismas reglas y errores que un cuerpo HTTP. */
export async function validarDto<T extends object>(
  metatype: Type<T>,
  valor: unknown,
): Promise<T> {
  return (await crearValidationPipe().transform(valor, {
    type: 'body',
    metatype,
  })) as T;
}
