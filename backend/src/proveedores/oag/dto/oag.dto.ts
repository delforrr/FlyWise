import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class EjecutarOagDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  autorizarCambioFuente?: string[];
}

/** Consumo del mes ya gastado, por ejemplo en pruebas hechas fuera del sistema. */
export class ConsumoOagDto {
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  usadas!: number;
}
