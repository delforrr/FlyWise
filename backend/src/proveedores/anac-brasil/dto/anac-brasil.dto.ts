import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Min } from 'class-validator';
import { EsPeriodo } from '../../../operaciones/dto/es-periodo.js';

export class EjecutarAnacBrasilDto {
  @ApiProperty({
    example: '2026-10',
    description: 'Mes finalizado del VRA a importar (desde 2020-01)',
  })
  @EsPeriodo()
  periodo!: string;
}

export class EjecucionAnacBrasilParams {
  @IsUUID() id!: string;
}

export class ConsultaDescartesAnacBrasilDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) intento?: number;
}
