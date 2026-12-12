import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class NombrePaisDto {
  @ApiProperty({ example: 'Argentina' })
  // Letras de cualquier alfabeto y la puntuación de nombres como «Côte d'Ivoire» o «Korea, South».
  @Matches(/^[\p{L}][\p{L} .,'()-]{1,99}$/u, {
    message: 'nombre debe ser un nombre de país de 2 a 100 caracteres',
  })
  nombre!: string;
}
