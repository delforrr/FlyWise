import { ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
@ApiSchema({
  name: 'ListarAeropuertos',
  description: 'Límite y desplazamiento del listado.',
})
export class CatalogoAeropuertosDto {
  @ApiPropertyOptional({
    description: 'Cantidad de aeropuertos',
    minimum: 1,
    maximum: 1000,
    default: 1000,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit = 1000;
  @ApiPropertyOptional({
    description: 'Cantidad de aeropuertos que se omiten',
    minimum: 0,
    maximum: 1000000,
    default: 0,
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000)
  offset = 0;
}
