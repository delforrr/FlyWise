import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { soloWorker } from '../../config/rol.js';
import { EjecucionesModule } from '../../ingesta/ejecuciones/ejecuciones.module.js';
import { EjecutoresModule } from '../../ingesta/procesos/ejecutores.module.js';
import { VuelosModule } from '../../operaciones/vuelos/vuelos.module.js';
import { ADAPTADOR_VRA, AdaptadorVra } from './adaptador/adaptador-vra.js';
import { COLA_ANAC_BRASIL } from './anac-brasil.constants.js';
import { AnacBrasilController } from './anac-brasil.controller.js';
import { AnacBrasilProcessor } from './anac-brasil.processor.js';
import { AnacBrasilService } from './anac-brasil.service.js';
import { ColaAnacBrasil } from './cola-anac-brasil.js';
import { EjecutorAnacBrasil } from './ejecutor-anac-brasil.js';
import { ImportarMesVra } from './importar-mes-vra.service.js';
import { EjecucionesAnacBrasilRepository } from './infraestructura/ejecuciones-anac-brasil.repository.js';
import { IdentidadesIcaoRepository } from './infraestructura/identidades-icao.repository.js';
import { TramosAnacBrasilRepository } from './infraestructura/tramos-anac-brasil.repository.js';
import { PreparacionVraRepository } from './infraestructura/preparacion-vra.repository.js';
import { ProcesarVra } from './procesar-vra.service.js';
import { RecuperacionAnacBrasil } from './recuperacion-anac-brasil.service.js';

/** Servicios de ANAC Brasil sin la cola ni el procesador: las pruebas e2e los arman con una cola propia. */
export const proveedoresAnacBrasil = [
  { provide: ADAPTADOR_VRA, useClass: AdaptadorVra },
  ColaAnacBrasil,
  IdentidadesIcaoRepository,
  TramosAnacBrasilRepository,
  PreparacionVraRepository,
  EjecucionesAnacBrasilRepository,
  ImportarMesVra,
  ProcesarVra,
  RecuperacionAnacBrasil,
  AnacBrasilService,
];

@Module({
  imports: [
    EjecucionesModule,
    EjecutoresModule,
    VuelosModule,
    BullModule.registerQueue({ name: COLA_ANAC_BRASIL }),
  ],
  controllers: [AnacBrasilController],
  providers: [
    ...proveedoresAnacBrasil,
    EjecutorAnacBrasil,
    ...soloWorker(AnacBrasilProcessor),
  ],
})
export class AnacBrasilModule {}
