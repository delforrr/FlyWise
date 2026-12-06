import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsString, IsUUID, Length } from 'class-validator';
import { ConsultaCatalogoDto } from '../../../common/dto/consulta-catalogo.dto.js';

// Solo OurAirports aporta aeropuertos al catálogo; ANAC y BTS resuelven los suyos aparte.
export class IdentidadParams {
  @IsIn(['OurAirports']) fuente!: 'OurAirports';
  @IsString() @Length(1, 100) identificador!: string;
}
export class ResolverIdentidadDto {
  @IsUUID() aeropuertoId!: string;
}
export class ConsultaIdentidadesDto extends ConsultaCatalogoDto {
  @ApiPropertyOptional({
    description: 'Listar rechazadas en lugar de pendientes',
  })
  @Transform(
    ({ value }: { value: unknown }) => value === true || value === 'true',
  )
  @IsBoolean()
  rechazadas: boolean = false;
}
export class RechazoIdentidadDto {
  @IsBoolean() rechazado!: boolean;
}
