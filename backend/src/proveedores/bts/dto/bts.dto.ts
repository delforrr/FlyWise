import { EsPeriodo } from '../../../operaciones/dto/es-periodo.js';
import {
  IsBoolean,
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
import { PoblacionBtsDto } from '../../../operaciones/otp/dto/poblacion-bts.dto.js';
import { ApiProperty } from '@nestjs/swagger';

export class EjecutarBtsDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => PoblacionBtsDto)
  autorizarCambioFuente?: PoblacionBtsDto[];
  @ApiProperty({ example: '2026-08', description: 'Mes cerrado a importar' })
  @EsPeriodo()
  periodo!: string;
}
export class ConsultaBtsDto {
  @IsOptional() @IsIn(['aeropuertos', 'operadores']) tipo:
    'aeropuertos' | 'operadores' = 'aeropuertos';
  @IsOptional() @IsIn(['pendiente', 'rechazada']) estado:
    'pendiente' | 'rechazada' = 'pendiente';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pagina = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limite = 20;
}
export class CorrespondenciaBtsDto {
  @IsIn(['aeropuertos', 'operadores']) tipo!: 'aeropuertos' | 'operadores';
  @Matches(/^\d{1,12}$/) identificador!: string;
  @IsUUID() entidadId!: string;
}
export class RechazoPendientesBtsDto {
  @IsIn(['aeropuertos', 'operadores']) tipo!: 'aeropuertos' | 'operadores';
}
export class RechazoCorrespondenciaBtsDto {
  @IsIn(['aeropuertos', 'operadores']) tipo!: 'aeropuertos' | 'operadores';
  @Matches(/^\d{1,12}$/) identificador!: string;
  /** `false` restaura la identidad a pendiente. */
  @IsBoolean() rechazado!: boolean;
}
export class EjecucionBtsParams {
  @IsUUID() id!: string;
}

export class ConsultaDescartesBtsDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) intento?: number;
}
