import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class CodigoAerolineaDto {
  @ApiProperty({ example: 'AR', description: 'Código IATA (2) o ICAO (3)' })
  @Matches(/^[A-Za-z0-9]{2,3}$/, {
    message: 'codigo debe ser un IATA de 2 o un ICAO de 3 caracteres',
  })
  codigo!: string;
}
