import { IsOptional } from 'class-validator';
import { ConsultaCatalogoDto } from '../../../common/dto/consulta-catalogo.dto.js';
import { EsPeriodo } from '../../../operaciones/dto/es-periodo.js';

export class ConsultaCambiosDto extends ConsultaCatalogoDto {
  /** Mes que se va a cargar; sin él, el que se usaría por defecto. */
  @IsOptional() @EsPeriodo() periodo?: string;
}
