import { IsUUID } from 'class-validator';

/** Población (ruta y aerolínea) cuyo cambio de fuente autoriza el administrador. */
export class PoblacionBtsDto {
  @IsUUID() origenId!: string;
  @IsUUID() destinoId!: string;
  @IsUUID() aerolineaId!: string;
}
