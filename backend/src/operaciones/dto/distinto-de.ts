import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

/** La propiedad no puede tener el mismo valor que otra (por ejemplo, origen y destino). */
export function DistintoDe(
  otra: string,
  opciones?: ValidationOptions,
): PropertyDecorator {
  return (objeto, propiedad) =>
    registerDecorator({
      name: 'distintoDe',
      target: objeto.constructor,
      propertyName: String(propiedad),
      constraints: [otra],
      options: {
        message: `${String(propiedad)} debe ser distinto de ${otra}`,
        ...opciones,
      },
      validator: {
        validate: (valor: unknown, { object }: ValidationArguments) =>
          valor !== (object as Record<string, unknown>)[otra],
      },
    });
}
