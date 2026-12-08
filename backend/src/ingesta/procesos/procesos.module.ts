import { CargasArchivo, opcionesMulter } from './cargas-archivo.js';
import { proveedorPoliticaFuentes } from '../../proveedores/comun/politica-fuentes.provider.js';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { COLA_PROCESOS } from './procesos.constants.js';
import {
  CARGAS_VUELOS,
  type CargasVuelos,
} from '../aplicacion/carga-vuelos.js';
import { CargasVuelosController } from './cargas-vuelos.controller.js';
import { EjecutoresModule } from './ejecutores.module.js';
import { RegistroEjecutores } from './registro-ejecutores.js';
import { ServiciosOperacionesService } from './servicios-operaciones.service.js';
import { OtpModule } from '../../operaciones/otp/otp.module.js';
import { EjecucionesModule } from '../ejecuciones/ejecuciones.module.js';
import { PoliticaFuentes } from '../../proveedores/comun/adaptador/politica-fuentes.js';
import { soloWorker } from '../../config/rol.js';
import { Module } from '@nestjs/common';
import { MonitoreoModule } from '../monitoreo/monitoreo.module.js';
import { ProximasEjecuciones } from './proximas-ejecuciones.js';
import { BullModule } from '@nestjs/bullmq';
import { ProcesosProcessor } from './procesos.processor.js';
import { ProcesosService } from './procesos.service.js';
import { proveedoresProcesos } from './proveedores-procesos.js';
import { ProcesosController } from './procesos.controller.js';
import { HistorialController } from './historial.controller.js';

@Module({
  imports: [
    EjecucionesModule,
    OtpModule,
    EjecutoresModule,
    MonitoreoModule,
    BullModule.registerQueue({
      name: COLA_PROCESOS,
    }),
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: opcionesMulter,
    }),
  ],
  exports: [ProcesosService, CargasArchivo, PoliticaFuentes],
  controllers: [
    HistorialController,
    ProcesosController,
    CargasVuelosController,
  ],
  providers: [
    proveedorPoliticaFuentes,
    CargasArchivo,
    ProximasEjecuciones,
    ...soloWorker(ProcesosProcessor),
    ...proveedoresProcesos,
    ServiciosOperacionesService,
    {
      provide: CARGAS_VUELOS,
      inject: [RegistroEjecutores],
      // Se resuelven al atender cada solicitud: los proveedores se registran al arrancar.
      useFactory: (registro: RegistroEjecutores): CargasVuelos => ({
        get coberturaMensual() {
          return registro.cargaMensual().cobertura;
        },
        ultimoPeriodoMensual: () => registro.cargaMensual().ultimoPeriodo(),
        mensual: ({ periodo }, actor) =>
          registro.cargaMensual().ejecutar(periodo, actor),
        tramo: (consulta, actor) => registro.cargaPorTramo()(consulta, actor),
      }),
    },
  ],
})
export class ProcesosModule {}
