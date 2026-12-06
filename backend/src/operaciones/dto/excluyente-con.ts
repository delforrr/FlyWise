import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

const vacio = (valor: unknown) => valor === undefined || valor === '';

/** La propiedad no puede venir junto con otra; el texto vacío cuenta como ausente. */
export function ExcluyenteCon(
  otra: string,
  opciones?: ValidationOptions,
): PropertyDecorator {
  return (objeto, propiedad) =>
    registerDecorator({
      name: 'excluyenteCon',
      target: objeto.constructor,
      propertyName: String(propiedad),
      constraints: [otra],
      options: {
        message: `${String(propiedad)} y ${otra} son excluyentes`,
        ...opciones,
      },
      validator: {
        validate: (valor: unknown, { object }: ValidationArguments) =>
          vacio(valor) || vacio((object as Record<string, unknown>)[otra]),
      },
    });
}
