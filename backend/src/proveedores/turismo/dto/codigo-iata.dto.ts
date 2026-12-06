import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class CodigoIataDto {
  @ApiProperty({ example: 'MAD' })
  @Matches(/^[A-Za-z0-9]{3}$/, { message: 'iata debe tener tres caracteres' })
  iata!: string;
}
