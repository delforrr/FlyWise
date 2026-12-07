import './config/rol-worker.js';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { LoggerFlyWise, nivelesDe } from './common/logging/logger-flywise.js';
import { configurarRed } from './common/red/configurar-red.js';
import { registrarFallosDeProceso } from './common/logging/fallos-de-proceso.js';

/**
 * Proceso del worker (RNF-04): contexto Nest sin HTTP que ejecuta los procesadores
 * de BullMQ, los programadores, la siembra de servicios y la recuperación. La API
 * (`main.ts`) solo encola.
 */
async function bootstrap() {
  registrarFallosDeProceso();
  configurarRed();
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: new LoggerFlyWise(
      nivelesDe(process.env.LOG_LEVEL, process.env.NODE_ENV),
    ),
  });
  app.enableShutdownHooks();
  new Logger('Arranque').log('Worker en ejecución (sin HTTP)');
}
void bootstrap();
