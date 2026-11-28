import {
  ArrayMaxSize,
  IsArray,
  ValidateNested,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class PoblacionBtsDto {
  @IsUUID() origenId!: string;
  @IsUUID() destinoId!: string;
  @IsUUID() aerolineaId!: string;
}

export class EjecutarBtsDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => PoblacionBtsDto)
  autorizarCambioFuente?: PoblacionBtsDto[];
  @ApiProperty({ example: '2026-08', description: 'Mes cerrado a importar' })
  @Matches(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/)
  periodo!: string;
}
export class ConsultaBtsDto {
  @IsOptional() @IsIn(['aeropuertos', 'operadores']) tipo:
    'aeropuertos' | 'operadores' = 'aeropuertos';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pagina = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limite = 20;
}
export class CorrespondenciaBtsDto {
  @IsIn(['aeropuertos', 'operadores']) tipo!: 'aeropuertos' | 'operadores';
  @Matches(/^\d{1,12}$/) identificador!: string;
  @IsUUID() entidadId!: string;
}
export class EjecucionBtsParams {
  @IsUUID() id!: string;
}

export class ConsultaDescartesBtsDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) intento?: number;
}
