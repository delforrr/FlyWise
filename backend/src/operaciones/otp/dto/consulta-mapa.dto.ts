import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import { DistintoDe } from '../../dto/distinto-de.js';
import { ExcluyenteCon } from '../../dto/excluyente-con.js';
import { EsFechaIso } from '../../dto/es-fecha-iso.js';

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
    example: '2027-03-15',
    description:
      'Fecha de viaje AAAA-MM-DD, puede ser futura. Se usa el mismo mes del año más reciente con datos publicados (la respuesta informa el período usado). Excluyente con periodo',
  })
  @Transform(({ value }: { value: unknown }) =>
    value === '' ? undefined : value,
  )
  @IsOptional()
  @EsFechaIso()
  @ExcluyenteCon('periodo')
  fecha?: string;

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

  @ApiPropertyOptional({
    minimum: 0,
    maximum: 100,
    example: 40,
    description:
      'Riesgo de retraso máximo (100 − OTP-15 combinado de las aerolíneas del par), en %. Excluye las rutas sin métrica publicada; ausente: sin filtro',
  })
  @Transform(({ value }: { value: unknown }) =>
    value === '' ? undefined : value,
  )
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  riesgoMaximo?: number;
}

/** Conexiones con una escala de un par para el mes del mapa. */
export class ConsultaEscalasDto extends ParRutaDto {
  // A→X→A no es una alternativa: sin este control la consulta recorre los vuelos de ida y vuelta.
  @ApiProperty()
  @IsUUID()
  @DistintoDe('origenId')
  declare destinoId: string;

  @ApiPropertyOptional({
    example: '2026-08',
    description:
      'Mes cerrado dentro de los últimos doce; vacío elige el último publicado',
  })
  @IsOptional()
  @Matches(/^(?:(?!0000)\d{4}-(0[1-9]|1[0-2]))?$/)
  periodo?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10, default: 5 })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  limite?: number;
}
