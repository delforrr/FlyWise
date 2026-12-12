import { EsPeriodo } from '../../../operaciones/dto/es-periodo.js';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
import {
  PROVEEDORES_OPERACIONES,
  type ProveedorOperaciones,
} from '../ejecutor-proceso.js';
import { PoblacionBtsDto } from '../../../operaciones/otp/dto/poblacion-bts.dto.js';

class TramoServicioDto {
  @IsUUID() origenId!: string;
  @IsUUID() destinoId!: string;
}

/** Tramos de un servicio OAG; en el de sistema son rutas fijas y la lista puede ir vacía. */
export const MAXIMO_TRAMOS_SERVICIO = 100;

export class ServicioOperacionesDto {
  @IsString() @Length(1, 120) nombre!: string;
  @IsIn(PROVEEDORES_OPERACIONES) proveedor!: ProveedorOperaciones;
  @IsOptional() @IsBoolean() pausado?: boolean;
  @IsOptional() @IsString() @MaxLength(100) expresionCron?: string;
  @IsOptional() @IsString() @Length(1, 100) zonaHoraria?: string;
  @IsOptional() @IsUUID() origenId?: string;
  @IsOptional() @IsUUID() destinoId?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAXIMO_TRAMOS_SERVICIO)
  @ValidateNested({ each: true })
  @Type(() => TramoServicioDto)
  tramos?: TramoServicioDto[];
}

export class CrearServicioOperacionesDto extends ServicioOperacionesDto {
  override proveedor: ProveedorOperaciones = 'OAG';
}

export class EjecutarServicioDto {
  /** Mes a cargar; sin él, el último publicado (BTS) o cerrado (OAG). */
  @IsOptional() @EsPeriodo() periodo?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => PoblacionBtsDto)
  autorizarCambioFuente?: PoblacionBtsDto[];
}
