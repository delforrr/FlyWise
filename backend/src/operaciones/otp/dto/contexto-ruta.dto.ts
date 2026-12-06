import { EsPeriodo } from '../../dto/es-periodo.js';
import {} from 'class-validator';
import { ParRutaDto } from './consulta-mapa.dto.js';

export class ContextoRutaDto extends ParRutaDto {
  @EsPeriodo()
  periodo!: string;
}
