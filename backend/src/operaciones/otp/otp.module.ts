import { Module, type Provider } from '@nestjs/common';
import { LecturaContextoRuta } from './aplicacion/contexto-ruta.js';
import { LecturaContextoRutaPostgres } from './infraestructura/lectura-contexto-ruta.js';
import { ContextoRutaService } from './contexto-ruta.service.js';
import { OtpRepository } from './infraestructura/otp.repository.js';
import { TendenciaRutaRepository } from './infraestructura/tendencia-ruta.repository.js';
import { TendenciaRutaService } from './tendencia-ruta.service.js';
import { EscalasService } from './escalas.service.js';
import { EscalasController } from './escalas.controller.js';
import { EscalasRepository } from './infraestructura/escalas.repository.js';
import { TendenciaRutaController } from './tendencia-ruta.controller.js';
import { CambiosMetricasRepository } from './infraestructura/cambios-metricas.repository.js';
import { OtpService } from './otp.service.js';
import { OtpController } from './otp.controller.js';

export const proveedoresContextoRuta: Provider[] = [
  ContextoRutaService,
  { provide: LecturaContextoRuta, useClass: LecturaContextoRutaPostgres },
];

@Module({
  providers: [
    OtpService,
    OtpRepository,
    CambiosMetricasRepository,
    TendenciaRutaService,
    TendenciaRutaRepository,
    EscalasService,
    EscalasRepository,
    ...proveedoresContextoRuta,
  ],
  controllers: [OtpController, TendenciaRutaController, EscalasController],
  exports: [OtpService, CambiosMetricasRepository],
})
export class OtpModule {}
