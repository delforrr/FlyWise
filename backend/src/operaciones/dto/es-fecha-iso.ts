import { registerDecorator, type ValidationOptions } from 'class-validator';
import { esFechaIso } from '../dominio/fechas.js';

/** Valida una fecha `AAAA-MM-DD` que exista en el calendario. */
export function EsFechaIso(opciones?: ValidationOptions): PropertyDecorator {
  return (objeto, propiedad) =>
    registerDecorator({
      name: 'esFechaIso',
      target: objeto.constructor,
      propertyName: String(propiedad),
      options: {
        message: `${String(propiedad)} debe ser una fecha AAAA-MM-DD válida`,
        ...opciones,
      },
      validator: {
        validate: (valor: unknown) =>
          typeof valor === 'string' && esFechaIso(valor),
      },
    });
}
