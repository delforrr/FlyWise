import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { LoggerFlyWise, nivelesDe } from './common/logging/logger-flywise.js';
import { configurarRed } from './common/red/configurar-red.js';
import { registrarFallosDeProceso } from './common/logging/fallos-de-proceso.js';
import { configurarSwagger } from './swagger.js';

async function bootstrap() {
  registrarFallosDeProceso();
  configurarRed();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new LoggerFlyWise(
      nivelesDe(process.env.LOG_LEVEL, process.env.NODE_ENV),
    ),
  });
  app.enableShutdownHooks();
  const config = app.get(ConfigService);
  // Detrás de un proxy, req.ip (y el límite de intentos por IP) debe salir de X-Forwarded-For.
  const saltosProxy = Number(config.get<number>('TRUST_PROXY', 0));
  if (saltosProxy > 0) app.set('trust proxy', saltosProxy);
  app.enableCors({
    origin: config.get<string>('CORS_ORIGIN', 'http://localhost:3000'),
    credentials: true,
  });
  app.setGlobalPrefix('api');
  configurarSwagger(app);

  const puerto = config.get<number>('PORT', 3001);
  await app.listen(puerto);
  const logger = new Logger('Arranque');
  logger.log(`API escuchando en el puerto ${puerto} (prefijo /api)`);
  logger.log('Swagger en /api/docs');
}
void bootstrap();
