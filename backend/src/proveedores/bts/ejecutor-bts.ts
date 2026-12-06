import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  ConfiguracionOperaciones,
  EjecutorOperaciones,
} from '../../ingesta/procesos/ejecutor-proceso.js';
import { RegistroEjecutores } from '../../ingesta/procesos/registro-ejecutores.js';
import { BtsService } from './bts.service.js';

@Injectable()
export class EjecutorBts implements EjecutorOperaciones {
  readonly proveedor = 'BTS';
  readonly cargaMensual = {
    cobertura: 'Vuelos domésticos de Estados Unidos',
    ejecutar: (periodo: string, solicitanteId: string) =>
      this.bts.ejecutar(periodo, solicitanteId),
  };

  constructor(
    registro: RegistroEjecutores,
    private readonly bts: BtsService,
  ) {
    registro.registrarOperaciones(this);
  }

  validar({ origenId, destinoId, tramos }: ConfiguracionOperaciones) {
    if (origenId || destinoId || tramos)
      throw new BadRequestException('BTS admite el mes completo');
  }

  admitir: EjecutorOperaciones['admitir'] = (
    config,
    solicitanteId,
    autorizadas,
    servicio,
  ) =>
    this.bts.ejecutar(config.periodo, solicitanteId, autorizadas, { servicio });

  reintentar: EjecutorOperaciones['reintentar'] = (
    ejecucionId,
    solicitanteId,
  ) => this.bts.reintentar(ejecucionId, solicitanteId);

  tramosEnCambios = () => null;
}
