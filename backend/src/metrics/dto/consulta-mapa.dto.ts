import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsUUID, Matches } from 'class-validator';

export const MAX_PARES_MAPA = 100;

export class ParRutaDto {
  @ApiProperty() @IsUUID() origenId!: string;
  @ApiProperty() @IsUUID() destinoId!: string;
}

/** Filtro de la puntualidad publicada que acompaña a las lecturas del mapa. */
export class FiltroPuntualidadDto {
  @ApiPropertyOptional({
    example: '2026-08',
    description:
      'Mes cerrado dentro de los últimos doce; vacío elige el último publicado',
  })
  @IsOptional()
  @Matches(/^(?:(?!0000)\d{4}-(0[1-9]|1[0-2]))?$/)
  periodo?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Vacío o ausente: todas las aerolíneas',
  })
  @Transform(({ value }: { value: unknown }) =>
    value === '' ? undefined : value,
  )
  @IsOptional()
  @IsUUID()
  aerolineaId?: string;
}
