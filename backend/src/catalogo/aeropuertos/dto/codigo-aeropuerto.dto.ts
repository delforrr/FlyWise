import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class CodigoAeropuertoDto {
  @ApiProperty({ example: 'EZE', description: 'Código IATA (3) o ICAO (4)' })
  @Matches(/^[A-Za-z0-9]{3,4}$/, {
    message: 'codigo debe ser un IATA de 3 o un ICAO de 4 caracteres',
  })
  codigo!: string;
}
