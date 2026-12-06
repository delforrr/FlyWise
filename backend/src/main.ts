import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configurarRed } from './common/red/configurar-red.js';
import { configurarSwagger } from './swagger.js';

async function bootstrap() {
  configurarRed();
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const config = app.get(ConfigService);
  app.enableCors({
    origin: config.get<string>('CORS_ORIGIN', 'http://localhost:3000'),
    credentials: true,
  });
  app.setGlobalPrefix('api');
  configurarSwagger(app);

  const puerto = config.get<number>('PORT', 3001);
  await app.listen(puerto);
  const logger = new Logger('Arranque');
  logger.log(`API disponible en http://localhost:${puerto}/api`);
  logger.log(`Swagger disponible en http://localhost:${puerto}/api/docs`);
}
void bootstrap();
