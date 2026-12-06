import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';

const IATA = /^[A-Za-z0-9]{3}$/;
const vacioComoAusente = ({ value }: { value: unknown }) =>
  value === '' ? undefined : value;

export class BuscarDestinosDto {
  @ApiProperty({
    example: 'buenos',
    description: 'Nombre de la ciudad (sin distinguir tildes) o código IATA',
  })
  @IsString()
  @Length(2, 60)
  q!: string;
}

export class ConsultaDestinoDto {
  @ApiPropertyOptional({
    example: 'MIA',
    description:
      'IATA del origen buscado en el mapa: su llegada directa se destaca primero',
  })
  @Transform(vacioComoAusente)
  @IsOptional()
  @Matches(IATA, { message: 'origen debe tener tres caracteres' })
  origen?: string;
}
