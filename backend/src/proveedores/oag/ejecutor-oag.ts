import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  ConfiguracionOperaciones,
  EjecutorOperaciones,
} from '../../ingesta/procesos/ejecutor-proceso.js';
import { RegistroEjecutores } from '../../ingesta/procesos/registro-ejecutores.js';
import { PROCESO_OAG_ID } from '../../ingesta/servicios/servicios.constants.js';
import { CampaniaOag } from './campania-oag.service.js';
import { SERVICIO_OAG } from './servicio-oag.js';
import { OagService } from './oag.service.js';
import { ResolverAlcanceOag } from './resolver-alcance-oag.js';

const claveTramo = ({
  origenId,
  destinoId,
}: {
  origenId: string;
  destinoId: string;
}) => JSON.stringify([origenId, destinoId]);

@Injectable()
export class EjecutorOag implements EjecutorOperaciones {
  readonly proveedor = 'OAG';

  constructor(
    registro: RegistroEjecutores,
    private readonly oag: OagService,
    private readonly alcance: ResolverAlcanceOag,
    private readonly campania: CampaniaOag,
  ) {
    registro.registrarOperaciones(this);
    registro.registrarServicios([SERVICIO_OAG]);
  }

  readonly esperaCuotaHasta: EjecutorOperaciones['esperaCuotaHasta'] = () =>
    this.campania.esperaCuotaHasta();

  readonly cargaPorTramo: EjecutorOperaciones['cargaPorTramo'] = (
    consulta,
    solicitanteId,
  ) => this.oag.ejecutarTramo(consulta, solicitanteId);

  /** El servicio de sistema admite no tener tramos: la carga mensual elige las rutas. */
  async validar(
    config: ConfiguracionOperaciones,
    { esSistema }: { esSistema?: boolean } = {},
  ) {
    if (!esSistema || tramosDe(config).length) await this.alcances(config);
  }

  async admitir(
    config: ConfiguracionOperaciones,
    solicitanteId: string | undefined,
    autorizadas: { origenId: string; destinoId: string; aerolineaId: string }[],
    servicio: Parameters<EjecutorOperaciones['admitir']>[3],
  ) {
    // En el servicio de sistema los tramos son las rutas fijas de la carga mensual.
    if (servicio.id === PROCESO_OAG_ID)
      return this.campania.abrirTanda(config.periodo, servicio, solicitanteId);
    const alcances = await this.alcances(config, servicio.disparo?.zonaHoraria);
    const tramos = new Map(
      alcances.map((tramo) => [
        claveTramo(tramo),
        { ...tramo, autorizarCambioFuente: [] as string[] },
      ]),
    );
    for (const autorizada of autorizadas) {
      const tramo = tramos.get(claveTramo(autorizada));
      if (!tramo)
        throw new BadRequestException(
          'La autorización debe corresponder a un tramo configurado',
        );
      tramo.autorizarCambioFuente.push(autorizada.aerolineaId);
    }
    const [principal, ...otrosTramos] = tramos.values();
    return this.oag.ejecutar(solicitanteId, {
      alcance: { ...principal, otrosTramos },
      autorizarCambioFuente: principal.autorizarCambioFuente,
      servicio,
    });
  }

  reintentar: EjecutorOperaciones['reintentar'] = (
    ejecucionId,
    solicitanteId,
  ) => this.oag.reintentar(ejecucionId, solicitanteId);

  tramosEnCambios(config: ConfiguracionOperaciones) {
    return tramosDe(config);
  }

  private alcances(config: ConfiguracionOperaciones, zonaHoraria?: string) {
    const tramos = tramosDe(config);
    if (!tramos.length)
      throw new BadRequestException('Seleccioná al menos un tramo');
    if (new Set(tramos.map(claveTramo)).size !== tramos.length)
      throw new BadRequestException('Los tramos deben ser distintos');
    return Promise.all(
      tramos.map((tramo) =>
        this.alcance.resolverAlcance(
          { ...tramo, periodo: config.periodo },
          zonaHoraria,
        ),
      ),
    );
  }
}

function tramosDe({ tramos, origenId, destinoId }: ConfiguracionOperaciones) {
  return tramos ?? (origenId && destinoId ? [{ origenId, destinoId }] : []);
}
