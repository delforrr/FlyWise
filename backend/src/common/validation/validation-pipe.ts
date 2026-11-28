import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';

export type ErroresPorCampo = Record<string, string[]>;

// Los mensajes por defecto de class-validator están en inglés y empiezan con la propiedad; se conservan los del DTO.
const MENSAJES: Record<string, string> = {
  isDefined: 'Es obligatorio.',
  isNotEmpty: 'No puede quedar vacío.',
  isString: 'Debe ser texto.',
  isBoolean: 'Debe ser verdadero o falso.',
  isInt: 'Debe ser un número entero.',
  isNumber: 'Debe ser un número.',
  isUuid: 'Seleccioná un registro de la lista.',
  isEmail: 'Debe tener formato de correo.',
  isIn: 'Elegí una opción válida.',
  matches: 'El formato no es válido.',
  maxLength: 'Es demasiado largo.',
  minLength: 'Es demasiado corto.',
  min: 'Es menor que el mínimo permitido.',
  max: 'Supera el máximo permitido.',
  whitelistValidation: 'Este campo no se admite.',
};

function mensaje(error: ValidationError, regla: string, texto: string) {
  // Un mensaje propio en español que empiece con la propiedad no se reemplaza.
  const porDefecto =
    (texto.startsWith(`${error.property} `) &&
      /\b(must|should)\b/.test(texto)) ||
    texto === `property ${error.property} should not exist`;
  return porDefecto ? (MENSAJES[regla] ?? texto) : texto;
}

/** Aplana los errores de class-validator en rutas con puntos, p. ej. `ofertas.0.escalas`. */
export function erroresPorCampo(
  errores: ValidationError[],
  prefijo = '',
): ErroresPorCampo {
  const resultado: ErroresPorCampo = {};
  for (const error of errores) {
    const campo = prefijo ? `${prefijo}.${error.property}` : error.property;
    const mensajes = Object.entries(error.constraints ?? {}).map(
      ([regla, texto]) => mensaje(error, regla, texto),
    );
    if (mensajes.length) resultado[campo] = mensajes;
    Object.assign(resultado, erroresPorCampo(error.children ?? [], campo));
  }
  return resultado;
}

/** Pipe global: lista blanca estricta de DTO y mensajes por campo para mostrar junto a cada input. */
export function crearValidationPipe() {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errores) => {
      const campos = erroresPorCampo(errores);
      return new BadRequestException({
        message: Object.values(campos).flat(),
        error: 'Bad Request',
        errores: campos,
      });
    },
  });
}
