import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  Min,
  Max,
  Matches,
  IsOptional,
  IsString,
  validateSync,
} from 'class-validator';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment = Environment.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  PORT: number = 3001;

  @IsString()
  @Matches(/^postgres(?:ql)?:\/\/\S+$/)
  DATABASE_URL!: string;

  @IsString()
  @Matches(/^\S+$/)
  @IsOptional()
  REDIS_HOST: string = 'localhost';

  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  REDIS_PORT: number = 6379;

  @IsString()
  @IsOptional()
  REDIS_USERNAME?: string;

  @IsString()
  @IsOptional()
  REDIS_PASSWORD?: string;

  // Saltos de proxy confiables para leer la IP real (X-Forwarded-For): 0 sin proxy,
  // 1 detrás de Caddy. Lo usa el límite de intentos de inicio de sesión.
  @IsInt()
  @Min(0)
  @Max(5)
  @IsOptional()
  TRUST_PROXY: number = 0;

  // Token de la Data API de Travelpayouts (precios orientativos, RF-04.1). Sin él la ficha
  // muestra el bloque de precios como no configurado (vacío cuenta como ausente: el compose
  // de producción lo pasa así cuando no se define).
  @IsString()
  @IsOptional()
  TRAVELPAYOUTS_TOKEN?: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  OAG_PAGE_SIZE: number = 10;

  @IsInt()
  @Min(0)
  @Max(60_000)
  @IsOptional()
  OAG_MIN_REQUEST_INTERVAL_MS: number = 6100;

  // Llamadas por mes calendario UTC del plan de OAG (gratuito: 1.000); 0 no limita.
  @IsInt()
  @Min(0)
  @IsOptional()
  OAG_MONTHLY_CALL_LIMIT: number = 1000;

  @IsString()
  @IsOptional()
  OAG_SUBSCRIPTION_KEY?: string;

  @IsString()
  @IsOptional()
  ETL_UPLOAD_DIR?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  ETL_UPLOAD_MAX_MB: number = 512;

  @IsString()
  @IsOptional()
  ETL_ALLOWED_HOSTS?: string;

  @IsString()
  @IsOptional()
  ETL_ALLOWED_CREDENTIAL_REFS?: string;

  @IsString()
  @Matches(/^\S{32,}$/)
  JWT_SECRET!: string;

  @IsString()
  @IsOptional()
  JWT_EXPIRES_IN: string = '15m';

  @IsIn(['api', 'worker', 'todo'])
  @IsOptional()
  FLYWISE_ROL: string = 'todo';

  // Sin valor: debug en desarrollo, info en producción.
  @IsIn(['error', 'warn', 'info', 'debug'])
  @IsOptional()
  LOG_LEVEL?: string;

  @IsString()
  @IsOptional()
  CORS_ORIGIN: string = 'http://localhost:3000';
}

export function validate(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(
      `Environment validation error: ${errors.map((error) => error.property).join(', ')}`,
    );
  }
  return validatedConfig;
}
