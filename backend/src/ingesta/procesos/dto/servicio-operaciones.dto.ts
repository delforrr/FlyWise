import { EsPeriodo } from '../../../operaciones/dto/es-periodo.js';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PoblacionBtsDto } from '../../../operaciones/otp/dto/poblacion-bts.dto.js';

class TramoServicioDto {
  @IsUUID() origenId!: string;
  @IsUUID() destinoId!: string;
}

export class ServicioOperacionesDto {
  @IsString() @Length(1, 120) nombre!: string;
  @IsIn(['OAG', 'BTS']) proveedor!: 'OAG' | 'BTS';
  @EsPeriodo() periodo!: string;
  @IsOptional() @IsBoolean() pausado?: boolean;
  @IsOptional() @IsString() @MaxLength(100) expresionCron?: string;
  @IsOptional() @IsString() @Length(1, 100) zonaHoraria?: string;
  @IsOptional() @IsUUID() origenId?: string;
  @IsOptional() @IsUUID() destinoId?: string;
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => TramoServicioDto)
  tramos?: TramoServicioDto[];
}

export class CrearServicioOperacionesDto extends ServicioOperacionesDto {
  override proveedor: 'OAG' | 'BTS' = 'OAG';
}

export class EjecutarServicioDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => PoblacionBtsDto)
  autorizarCambioFuente?: PoblacionBtsDto[];
}
