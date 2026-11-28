import {
  ApiProperty,
  ApiPropertyOptional,
  PartialType,
  PickType,
  ApiSchema,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class PipelineIdDto {
  @ApiProperty({ format: 'uuid' })
  @Type(() => String)
  @IsUUID()
  id!: string;
}

export const CATALOG_TARGETS = [
  'paises',
  'aeropuertos',
  'aerolineas',
  'rutas',
] as const;
export type CatalogTarget = (typeof CATALOG_TARGETS)[number];

@ApiSchema({
  name: 'CabeceraDeCarga',
  description: 'Nombre y referencia de credencial autorizada.',
})
export class PipelineHeaderDto {
  @IsString()
  @Length(1, 100)
  @ApiProperty({
    description: 'Nombre de cabecera',
    minLength: 1,
    maxLength: 100,
  })
  key!: string;
  @IsString()
  @Matches(/^[A-Za-z_][A-Za-z0-9_]*$/)
  @MaxLength(100)
  @ApiProperty({
    description:
      'Referencia de credencial autorizada; no admite secretos literales',
    maxLength: 100,
  })
  referenciaCredencial!: string;
}

@ApiSchema({
  name: 'ConexionDeCarga',
  description: 'Parámetros de lectura del archivo.',
})
export class PipelineConnectionDto {
  @ApiPropertyOptional({ enum: ['openflights', 'ourairports'] })
  @IsOptional()
  @IsIn(['openflights', 'ourairports'])
  proveedor?: 'openflights' | 'ourairports';
  @ApiProperty({
    description:
      'Tipo de conexión: URL HTTPS o archivo subido a mano desde Servicios',
    enum: ['http_stream', 'archivo'],
  })
  @IsIn(['http_stream', 'archivo'])
  tipoFuente!: 'http_stream' | 'archivo';
  @ApiPropertyOptional({
    description:
      'URL HTTPS autorizada, sin credenciales, consulta ni fragmento. Solo HTTP.',
    maxLength: 2048,
  })
  @ValidateIf((c: PipelineConnectionDto) => c.tipoFuente === 'http_stream')
  @IsString()
  @Length(1, 2048)
  urlEndpoint?: string;
  @ApiPropertyOptional({
    description: 'Método de lectura. Solo HTTP.',
    enum: ['GET'],
  })
  @ValidateIf((c: PipelineConnectionDto) => c.tipoFuente === 'http_stream')
  @IsIn(['GET'])
  metodoHttp?: 'GET';
  @ApiPropertyOptional({
    description: 'Archivo cargado; lo registra la ejecución, no el servicio',
  })
  @ValidateIf((c: PipelineConnectionDto) => c.tipoFuente === 'archivo')
  @IsOptional()
  @Matches(/^[a-f0-9]{32}$/)
  archivoId?: string;
  @ApiPropertyOptional({
    description: 'Nombre original del archivo cargado',
    maxLength: 255,
  })
  @ValidateIf((c: PipelineConnectionDto) => c.tipoFuente === 'archivo')
  @IsOptional()
  @IsString()
  @MaxLength(255)
  nombreArchivo?: string;
  @ApiProperty({ description: 'Formato de entrada', enum: ['csv'] })
  @IsIn(['csv'])
  formatoDatos!: 'csv';
  @ApiPropertyOptional({
    description: 'Separador de columnas',
    minLength: 1,
    maxLength: 1,
  })
  @IsOptional()
  @IsString()
  @Length(1, 1)
  separadorCsv?: string;
  @ApiPropertyOptional({
    description: 'Indica si la primera fila contiene nombres de columnas',
  })
  @IsOptional()
  @IsBoolean()
  csvConCabecera?: boolean;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PipelineHeaderDto)
  @ApiPropertyOptional({
    description: 'Cabeceras con referencias autorizadas',
    type: () => [PipelineHeaderDto],
    maxItems: 20,
  })
  headers?: PipelineHeaderDto[];
}

@ApiSchema({
  name: 'CorrespondenciaDeCampo',
  description: 'Columna de entrada y campo de destino.',
})
export class FieldMappingDto {
  @ApiProperty({
    description: 'Columna de entrada; sin cabecera, posición desde 0',
    minLength: 1,
    maxLength: 128,
  })
  @IsString()
  @Length(1, 128)
  columnaOrigen!: string;
  @ApiProperty({
    description: 'Campo admitido por el destino; no puede repetirse',
    minLength: 1,
    maxLength: 100,
  })
  @IsString()
  @Length(1, 100)
  campoDestino!: string;
  @IsOptional()
  @IsIn(['none', 'trim', 'uppercase', 'to_number', 'to_boolean'])
  @ApiPropertyOptional({
    description: 'Conversión del valor',
    enum: ['none', 'trim', 'uppercase', 'to_number', 'to_boolean'],
  })
  transform?: 'none' | 'trim' | 'uppercase' | 'to_number' | 'to_boolean';
  @ApiPropertyOptional({ description: 'Rechaza la fila si falta el valor' })
  @IsOptional()
  @IsBoolean()
  required?: boolean;
}

@ApiSchema({
  name: 'ProgramacionDeCarga',
  description: 'Programación y límites de ejecución.',
})
export class PipelineScheduleDto {
  @ApiProperty({
    description: 'Programación en UTC; vacío para ejecución manual',
    maxLength: 100,
  })
  @IsString()
  @MaxLength(100)
  expresionCron!: string;
  @IsOptional()
  @IsString()
  @Length(1, 100)
  zonaHoraria?: string;
  @ApiProperty({ description: 'Filas por lote', minimum: 1000, maximum: 5000 })
  @IsInt()
  @Min(1000)
  @Max(5000)
  tamanoLote!: number;
  @ApiProperty({
    description: 'Tiempo máximo de lectura en segundos',
    minimum: 1,
    maximum: 3600,
  })
  @IsInt()
  @Min(1)
  @Max(3600)
  tiempoLimiteSegundos!: number;
  @ApiProperty({
    description: 'Reintentos permitidos',
    minimum: 0,
    maximum: 10,
  })
  @IsInt()
  @Min(0)
  @Max(10)
  maximoReintentos!: number;
}

@ApiSchema({
  name: 'CrearCarga',
  description: 'Configuración de una carga de datos.',
})
export class CreatePipelineDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 120)
  @ApiProperty({
    description: 'Nombre de la configuración',
    minLength: 1,
    maxLength: 120,
  })
  nombre!: string;
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 120)
  @ApiProperty({
    description: 'Nombre del conjunto de datos',
    minLength: 1,
    maxLength: 120,
  })
  nombreConjunto!: string;
  @ApiPropertyOptional({
    description: 'Descripción de la configuración',
    maxLength: 1000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  descripcion?: string;
  @ApiProperty({
    description: 'Destino de los registros',
    enum: CATALOG_TARGETS,
  })
  @IsIn(CATALOG_TARGETS)
  entidadDestino!: CatalogTarget;
  @ApiPropertyOptional({ description: 'Impide iniciar nuevas ejecuciones' })
  @IsOptional()
  @IsBoolean()
  pausado?: boolean;
  @IsDefined()
  @ValidateNested()
  @Type(() => PipelineConnectionDto)
  @ApiProperty({
    description: 'Parámetros de conexión',
    type: () => PipelineConnectionDto,
  })
  conexion!: PipelineConnectionDto;
  @IsDefined()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => FieldMappingDto)
  @ApiProperty({
    description: 'Correspondencias de columnas y campos',
    type: () => [FieldMappingDto],
    maxItems: 40,
  })
  mapeoEsquema!: FieldMappingDto[];
  @IsDefined()
  @ValidateNested()
  @Type(() => PipelineScheduleDto)
  @ApiProperty({
    description: 'Programación y límites de lectura',
    type: () => PipelineScheduleDto,
  })
  configuracionProgramacion!: PipelineScheduleDto;
}

@ApiSchema({
  name: 'ActualizarCarga',
  description: 'Cambios opcionales de una configuración.',
})
export class UpdatePipelineDto extends PartialType(CreatePipelineDto) {}

export class PipelineExecutionDto extends PickType(CreatePipelineDto, [
  'entidadDestino',
  'conexion',
  'mapeoEsquema',
  'configuracionProgramacion',
] as const) {}

export const CATALOG_FIELDS: Record<CatalogTarget, readonly string[]> = {
  paises: ['nombre', 'codigoIso'],
  aeropuertos: [
    'idOpenflights',
    'nombre',
    'ciudad',
    'nombrePais',
    'iata',
    'icao',
    'latitud',
    'longitud',
    'fuente',
  ],
  aerolineas: ['idOpenflights', 'nombre', 'iata', 'icao', 'pais', 'activa'],
  rutas: [
    'codigoAerolinea',
    'idOpenflightsAerolinea',
    'idOpenflightsOrigen',
    'codigoOrigen',
    'idOpenflightsDestino',
    'codigoDestino',
    'codigoCompartido',
    'escalas',
  ],
};
