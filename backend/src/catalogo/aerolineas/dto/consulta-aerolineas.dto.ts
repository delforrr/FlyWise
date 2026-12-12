import { ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { IsOptional, IsString, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

@ApiSchema({
  name: 'ListarAerolineas',
  description: 'Búsqueda y paginación de aerolíneas.',
})
export class ConsultaAerolineasDto {
  @ApiPropertyOptional({
    description: 'Filtro por nombre o código IATA/ICAO',
    example: 'Aerolíneas Argentinas',
  })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({
    description: 'Página de resultados',
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    description: 'Cantidad de resultados por página',
    default: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}
