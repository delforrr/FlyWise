import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  EUROCONTROL_PRODUCTS,
  type ProductoEurocontrol,
} from '../adaptador/fuente-eurocontrol.js';

export class ProductoEurocontrolDto {
  @ApiProperty({ enum: EUROCONTROL_PRODUCTS })
  @IsIn(EUROCONTROL_PRODUCTS)
  producto!: ProductoEurocontrol;
}
export class ProgramacionEurocontrolDto {
  @ApiPropertyOptional({ description: 'Pausa la carga mensual programada' })
  @IsOptional()
  @IsBoolean()
  pausado?: boolean;
  @ApiPropertyOptional({
    example: '0 4 1 * *',
    description: 'Programación mensual: minuto, hora y día del mes',
  })
  @IsOptional()
  @Matches(/^([0-5]?\d) ([01]?\d|2[0-3]) ([1-9]|[12]\d|3[01]) \* \*$/)
  expresionCron?: string;
  @ApiPropertyOptional({ example: 'UTC' })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  zonaHoraria?: string;
  @ApiPropertyOptional({ description: 'Nombre visible del servicio' })
  @IsOptional()
  @IsString()
  @Length(1, 120)
  nombre?: string;
}
export class ConsultaIndicadoresDto {
  @ApiPropertyOptional({ enum: EUROCONTROL_PRODUCTS })
  @IsOptional()
  @IsIn(EUROCONTROL_PRODUCTS)
  producto?: ProductoEurocontrol;
  @ApiPropertyOptional({ enum: ['NETWORK', 'COUNTRY', 'AIRPORT'] })
  @IsOptional()
  @IsIn(['NETWORK', 'COUNTRY', 'AIRPORT'])
  ambito?: string;
  @ApiPropertyOptional({ enum: ['DY', 'WK', 'Y2D'] })
  @IsOptional()
  @IsIn(['DY', 'WK', 'Y2D'])
  granularidad?: string;
  @ApiPropertyOptional({
    description: 'Código/nombre exacto nativo de la entidad',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  entidad?: string;
  @ApiPropertyOptional({ example: '2026-08' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  mes?: string;
  @ApiPropertyOptional({
    description:
      'Snapshot histórico; por defecto último publicado por producto',
  })
  @IsOptional()
  @IsUUID('4')
  instantaneaId?: string;
  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  pagina = 1;
  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite = 20;
}
