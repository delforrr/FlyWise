import { EsPeriodo } from '../../../operaciones/dto/es-periodo.js';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

export class CargarVuelosDto {
  @IsIn(['mensual', 'tramo'])
  alcance!: 'mensual' | 'tramo';

  @IsOptional()
  @EsPeriodo()
  periodo?: string;

  @IsOptional() @IsUUID() origenId?: string;
  @IsOptional() @IsUUID() destinoId?: string;
}
