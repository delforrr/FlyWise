import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';

/** Año `AAAA` o mes `AAAA-MM`; el año 0000 no existe en las fechas de la base. */
export const PATRON_PERIODO_TRAMOS = /^(?!0000)\d{4}(-(0[1-9]|1[0-2]))?$/;

export class ConsultaTramosDto {
  @ApiProperty({
    example: '2026-01',
    description: 'Mes AAAA-MM, o año AAAA para sumar sus meses',
  })
  @Matches(PATRON_PERIODO_TRAMOS)
  periodo!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() origenId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() destinoId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() aerolineaId?: string;
  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina = 1;
  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite = 20;
}
