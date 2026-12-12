import { Module } from '@nestjs/common';
import { OtpModule } from '../operaciones/otp/otp.module.js';
import { crearPedirJson } from './adaptador/pedir-json.js';
import { DestinosController } from './destinos.controller.js';
import { DestinosRepository } from './destinos.repository.js';
import { DestinosService } from './destinos.service.js';
import { FuentesTurismo, PEDIR_JSON_TURISMO } from './fuentes-turismo.js';
import { ItinerarioService } from './itinerario.service.js';
import { PreciosService } from './precios.service.js';

@Module({
  imports: [OtpModule],
  controllers: [DestinosController],
  providers: [
    DestinosService,
    ItinerarioService,
    PreciosService,
    DestinosRepository,
    FuentesTurismo,
    { provide: PEDIR_JSON_TURISMO, useFactory: () => crearPedirJson() },
  ],
})
export class TurismoModule {}
