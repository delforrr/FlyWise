import { ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsUUID, ValidateIf } from 'class-validator';
import { CONTINENTS, type Continent } from '../../dominio/continentes.js';
import { FiltroPuntualidadDto } from '../../../operaciones/otp/dto/consulta-mapa.dto.js';

@ApiSchema({
  name: 'RutasGlobales',
  description:
    'Ámbito (países o continentes), cantidad de rutas y puntualidad publicada.',
})
export class RutasGlobalesDto extends FiltroPuntualidadDto {
  @IsIn(['global', 'domestic', 'paises', 'continents'])
  @ApiPropertyOptional({
    description:
      'global: todas; domestic: dentro de un país; paises: entre dos países; continents: entre dos continentes',
    enum: ['global', 'domestic', 'paises', 'continents'],
    default: 'global',
  })
  mode: 'global' | 'domestic' | 'paises' | 'continents' = 'global';

  @Type(() => Number)
  @IsInt()
  @IsIn([10, 20, 50, 100])
  @ApiPropertyOptional({
    description: 'Cantidad de rutas',
    enum: [10, 20, 50, 100],
    default: 50,
  })
  limit: number = 50;

  @ValidateIf(
    (dto: RutasGlobalesDto) =>
      dto.mode === 'domestic' ||
      dto.mode === 'paises' ||
      dto.paisOrigenId !== undefined,
  )
  @ApiPropertyOptional({
    description: 'UUID del país de origen; obligatorio con domestic o paises',
    format: 'uuid',
  })
  @IsUUID()
  paisOrigenId?: string;

  @ValidateIf(
    (dto: RutasGlobalesDto) =>
      dto.mode === 'paises' || dto.paisDestinoId !== undefined,
  )
  @ApiPropertyOptional({
    description:
      'UUID del país de destino, distinto del de origen; obligatorio con paises',
    format: 'uuid',
  })
  @IsUUID()
  paisDestinoId?: string;

  @ValidateIf(
    (dto: RutasGlobalesDto) =>
      dto.mode === 'continents' || dto.continenteOrigen !== undefined,
  )
  @ApiPropertyOptional({
    description: 'Continente de origen; obligatorio con continents',
    enum: CONTINENTS,
  })
  @IsIn(CONTINENTS)
  continenteOrigen?: Continent;

  @ValidateIf(
    (dto: RutasGlobalesDto) =>
      dto.mode === 'continents' || dto.continenteDestino !== undefined,
  )
  @ApiPropertyOptional({
    description:
      'Continente de destino, distinto del de origen; obligatorio con continents',
    enum: CONTINENTS,
  })
  @IsIn(CONTINENTS)
  continenteDestino?: Continent;
}
