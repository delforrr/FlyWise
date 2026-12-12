import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  DIAS_MAXIMOS,
  DIAS_MINIMOS,
  DIAS_POR_DEFECTO,
} from '../dominio/itinerario.js';

export class ConsultaItinerarioDto {
  @ApiPropertyOptional({
    minimum: DIAS_MINIMOS,
    maximum: DIAS_MAXIMOS,
    default: DIAS_POR_DEFECTO,
    example: 3,
    description: 'Días del viaje',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(DIAS_MINIMOS)
  @Max(DIAS_MAXIMOS)
  dias: number = DIAS_POR_DEFECTO;
}
