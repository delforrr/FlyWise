import './config/rol-worker.js';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configurarRed } from './common/red/configurar-red.js';

/**
 * Proceso del worker (RNF-04): contexto Nest sin HTTP que ejecuta los procesadores
 * de BullMQ, los programadores, la siembra de servicios y la recuperación. La API
 * (`main.ts`) solo encola.
 */
async function bootstrap() {
  configurarRed();
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();
  new Logger('Arranque').log('Worker en ejecución (sin HTTP)');
}
void bootstrap();
