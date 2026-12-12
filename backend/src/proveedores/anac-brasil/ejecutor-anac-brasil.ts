import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  ConfiguracionOperaciones,
  EjecutorOperaciones,
} from '../../ingesta/procesos/ejecutor-proceso.js';
import { RegistroEjecutores } from '../../ingesta/procesos/registro-ejecutores.js';
import { mesCalendarioAnterior } from '../../operaciones/dominio/periodos.js';
import { ultimoPeriodoPublicadoVra } from './adaptador/fuente-vra.js';
import { PROVEEDOR_ANAC_BRASIL } from './anac-brasil.constants.js';
import { AnacBrasilService } from './anac-brasil.service.js';
import { SERVICIO_ANAC_BRASIL } from './servicio-anac-brasil.js';

/** ANAC Brasil como proveedor de operaciones: carga meses completos del VRA. */
@Injectable()
export class EjecutorAnacBrasil implements EjecutorOperaciones {
  readonly proveedor = PROVEEDOR_ANAC_BRASIL;

  constructor(
    registro: RegistroEjecutores,
    private readonly servicio: AnacBrasilService,
  ) {
    registro.registrarOperaciones(this);
    registro.registrarServicios([SERVICIO_ANAC_BRASIL]);
  }

  /** ANAC publica con un mes de demora: el disparo carga el último mes ya publicado. */
  periodoProgramado = async (zonaHoraria: string) => {
    const hasta = mesCalendarioAnterior(zonaHoraria);
    try {
      return (await ultimoPeriodoPublicadoVra(hasta)) ?? hasta;
    } catch {
      return hasta;
    }
  };

  validar({ origenId, destinoId, tramos }: ConfiguracionOperaciones) {
    if (origenId || destinoId || tramos)
      throw new BadRequestException('ANAC Brasil admite el mes completo');
  }

  admitir: EjecutorOperaciones['admitir'] = (
    config,
    solicitanteId,
    _autorizadas,
    servicio,
  ) => this.servicio.ejecutar(config.periodo, solicitanteId, { servicio });

  reintentar: EjecutorOperaciones['reintentar'] = (
    ejecucionId,
    solicitanteId,
  ) => this.servicio.reintentar(ejecucionId, solicitanteId);

  tramosEnCambios = () => null;
}
