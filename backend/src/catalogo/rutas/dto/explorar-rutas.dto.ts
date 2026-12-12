import { ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { IsOptional, IsUUID, IsString, IsInt, Min, Max } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { IsBoolean } from 'class-validator';
import { FiltroPuntualidadDto } from '../../../operaciones/otp/dto/consulta-mapa.dto.js';

@ApiSchema({
  name: 'ExplorarRutas',
  description:
    'Filtros de aeropuertos, aerolínea, cantidad de rutas y puntualidad publicada.',
})
export class ExplorarRutasDto extends FiltroPuntualidadDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  @ApiPropertyOptional({
    description: 'Incluye ambos sentidos, exige ambos UUID y no aplica limit',
    type: Boolean,
  })
  incluirRegreso?: boolean;
  @ApiPropertyOptional({
    description: 'UUID del aeropuerto de origen',
    format: 'uuid',
  })
  @IsOptional()
  @IsUUID()
  origenId?: string;
  @ApiPropertyOptional({
    description: 'UUID del aeropuerto de destino',
    format: 'uuid',
  })
  @IsOptional()
  @IsUUID()
  destinoId?: string;

  @ApiPropertyOptional({
    description: 'Código IATA de origen o destino',
    example: 'EZE',
  })
  @IsOptional()
  @IsString()
  origen?: string;

  @ApiPropertyOptional({
    description: 'Código IATA de la aerolínea',
    example: 'AR',
  })
  @IsOptional()
  @IsString()
  aerolinea?: string;

  @ApiPropertyOptional({
    description: 'Máximo de rutas; de 1 a 500',
    default: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 100;
}
