import { COLA_BTS } from './bts.constants.js';
import { ADAPTADOR_BTS, AdaptadorBts } from './adaptador/adaptador-bts.js';
import { soloWorker } from '../../config/rol.js';
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { BtsController } from './bts.controller.js';
import { BtsService } from './bts.service.js';
import { ColaBts } from './cola-bts.js';
import { EjecucionesBtsRepository } from './infraestructura/ejecuciones-bts.repository.js';
import { ConsultasBts } from './consultas-bts.service.js';
import { EjecucionesBts } from './ejecuciones-bts.service.js';
import { ImportarMesBts } from './importar-mes-bts.service.js';
import { IdentidadesBtsRepository } from './infraestructura/identidades-bts.repository.js';
import { PreparacionBtsRepository } from './infraestructura/preparacion-bts.repository.js';
import { ProcesarBts } from './procesar-bts.service.js';
import { RecuperacionBts } from './recuperacion-bts.service.js';
import { BtsProcessor } from './bts.processor.js';
import { EjecutoresModule } from '../../ingesta/procesos/ejecutores.module.js';
import { EjecutorBts } from './ejecutor-bts.js';
import { EjecucionesModule } from '../../ingesta/ejecuciones/ejecuciones.module.js';
import { VuelosModule } from '../../operaciones/vuelos/vuelos.module.js';

/** Servicios de BTS sin la cola ni el procesador: las pruebas e2e los arman con una cola propia. */
export const proveedoresBts = [
  ColaBts,
  IdentidadesBtsRepository,
  EjecucionesBtsRepository,
  PreparacionBtsRepository,
  ImportarMesBts,
  EjecucionesBts,
  RecuperacionBts,
  ConsultasBts,
  ProcesarBts,
  BtsService,
];

@Module({
  imports: [
    EjecucionesModule,
    EjecutoresModule,
    VuelosModule,
    BullModule.registerQueue({ name: COLA_BTS }),
  ],
  exports: [BtsService],
  controllers: [BtsController],
  providers: [
    { provide: ADAPTADOR_BTS, useClass: AdaptadorBts },
    ...proveedoresBts,
    EjecutorBts,
    ...soloWorker(BtsProcessor),
  ],
})
export class BtsModule {}
