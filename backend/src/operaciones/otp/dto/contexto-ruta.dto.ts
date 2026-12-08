import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import { EsPeriodo } from '../../dto/es-periodo.js';
import { ParRutaDto } from './consulta-mapa.dto.js';

export class ContextoRutaDto extends ParRutaDto {
  @ApiPropertyOptional({
    example: '2026-10',
    description: 'Sin mes, cada fuente usa lo último que publicó',
  })
  @IsOptional()
  @EsPeriodo()
  periodo?: string;
}
