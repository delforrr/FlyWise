import { BadRequestException } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { crearValidationPipe } from './validation-pipe.js';

class Oferta {
  @IsInt() @Min(0) escalas!: number;
}
class Ruta {
  @IsUUID() origenId!: string;
  @ValidateNested({ each: true }) @Type(() => Oferta) ofertas!: Oferta[];
}

describe('ValidationPipe global', () => {
  it('informa los errores de cada campo del DTO, incluidos los anidados', async () => {
    const error = await crearValidationPipe()
      .transform(
        { origenId: 'texto libre', ofertas: [{ escalas: -1 }], extra: 1 },
        { type: 'body', metatype: Ruta },
      )
      .catch((causa: unknown) => causa);
    expect(error).toBeInstanceOf(BadRequestException);
    const cuerpo = (error as BadRequestException).getResponse() as {
      errores: Record<string, string[]>;
      message: string[];
    };
    expect(Object.keys(cuerpo.errores).sort()).toEqual([
      'extra',
      'ofertas.0.escalas',
      'origenId',
    ]);
    expect(cuerpo.errores.origenId).toEqual([
      'Seleccioná un registro de la lista.',
    ]);
    expect(cuerpo.errores.extra).toEqual(['Este campo no se admite.']);
    expect(cuerpo.message).toEqual(Object.values(cuerpo.errores).flat());
  });

  it('conserva los mensajes propios del DTO', async () => {
    class Correo {
      @IsEmail({}, { message: 'Debe tener formato de correo' }) correo!: string;
      @MinLength(3, { message: 'nombre demasiado corto' }) nombre!: string;
    }
    const error = (await crearValidationPipe()
      .transform(
        { correo: 'x', nombre: 'a' },
        { type: 'body', metatype: Correo },
      )
      .catch((causa: unknown) => causa)) as BadRequestException;
    expect(error.getResponse()).toMatchObject({
      errores: {
        correo: ['Debe tener formato de correo'],
        nombre: ['nombre demasiado corto'],
      },
    });
  });
});
