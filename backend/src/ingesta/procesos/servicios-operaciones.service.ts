import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoblacionBtsDto } from '../../operaciones/otp/dto/poblacion-bts.dto.js';
import { CambiosMetricasRepository } from '../../operaciones/otp/infraestructura/cambios-metricas.repository.js';
import type { ServicioOperacionesDto } from './dto/servicio-operaciones.dto.js';
import {
  DisparoOmitido,
  coincideProgramacion,
  validarProgramacion,
  type DisparoServicio,
} from '../servicios/programacion-servicio.js';
import { mesCalendarioAnterior } from '../../operaciones/dominio/periodos.js';
import { ProgramacionProcesos } from './programacion-procesos.service.js';
import { RegistroEjecutores } from './registro-ejecutores.js';
import type { EjecutorOperaciones } from './ejecutor-proceso.js';
import {
  ENTIDAD_OPERACIONES,
  ServiciosRepository,
} from './servicios.repository.js';
import {
  alcanceOperaciones,
  filaDe,
  vistaServicio,
  type FilaServicio,
} from '../aplicacion/configuracion-proceso.js';

function exigirNombreYMes(
  nombre: string,
  periodo: string,
  zonaHoraria: string,
) {
  if (!nombre.trim())
    throw new BadRequestException('Indicá el nombre del servicio');
  // El mes cierra en la zona horaria del servicio, igual que el disparo programado.
  if (periodo > mesCalendarioAnterior(zonaHoraria))
    throw new BadRequestException('Seleccioná un mes finalizado');
}

/** Mes que carga un disparo programado: el que indique el proveedor o el último cerrado. */
function periodoDelDisparo(
  ejecutor: EjecutorOperaciones,
  zonaHoraria: string,
): Promise<string> {
  return (
    ejecutor.periodoProgramado?.(zonaHoraria) ??
    Promise.resolve(mesCalendarioAnterior(zonaHoraria))
  );
}

@Injectable()
export class ServiciosOperacionesService {
  constructor(
    private readonly servicios: ServiciosRepository,
    private readonly cambios: CambiosMetricasRepository,
    private readonly ejecutores: RegistroEjecutores,
    private readonly programacion: ProgramacionProcesos,
  ) {}

  private presentar<T extends FilaServicio & { id: string }>(servicio: T) {
    const { conexion, ...datos } = vistaServicio(servicio);
    const { periodo, origenId, destinoId, tramos } =
      alcanceOperaciones(conexion);
    return {
      ...datos,
      operacion: {
        proveedor: servicio.proveedor as 'OAG' | 'BTS',
        periodo,
        origenId,
        destinoId,
        tramos,
      },
    };
  }

  async listar() {
    const servicios = await this.servicios.listarOperaciones();
    return servicios.map((servicio) => this.presentar(servicio));
  }

  private buscar(id: string) {
    return this.servicios.buscarOperacion(id);
  }

  async detalle(id: string) {
    const servicio = await this.buscar(id);
    return servicio && this.presentar(servicio);
  }

  async guardar(dto: ServicioOperacionesDto, id?: string) {
    const actual = id ? await this.buscar(id) : null;
    if (id && !actual)
      throw new NotFoundException('Servicio de operaciones no encontrado');
    const { conexion, datos } = await this.validarDatos(dto, id, actual);
    if (!id) {
      return this.presentar(
        await this.servicios.crear({
          ...datos,
          entidadDestino: ENTIDAD_OPERACIONES,
        }),
      );
    }
    if (actual?.esSistema && conexion.proveedor !== 'OAG')
      throw new BadRequestException(
        'El servicio OAG del sistema conserva su proveedor',
      );
    const row = await this.servicios.actualizarOperacion(id, datos);
    if (!row)
      throw new NotFoundException('Servicio de operaciones no encontrado');
    await this.programacion.sincronizar(id);
    return this.presentar(row);
  }

  /** Valida el alcance y la programación, y arma la fila que se persiste. */
  private async validarDatos(
    dto: ServicioOperacionesDto,
    id: string | undefined,
    actual: {
      expresionCron: string;
      zonaHoraria: string;
      esSistema: boolean;
    } | null,
  ) {
    const { nombre, pausado, tramos, expresionCron, zonaHoraria, ...config } =
      dto;
    const programacion = {
      expresionCron: expresionCron ?? actual?.expresionCron ?? '',
      zonaHoraria: zonaHoraria ?? actual?.zonaHoraria ?? 'UTC',
    };
    validarProgramacion(programacion);
    const conexion = {
      ...config,
      ...(tramos && { tramos: tramos.map((tramo) => ({ ...tramo })) }),
    };
    exigirNombreYMes(nombre, conexion.periodo, programacion.zonaHoraria);

    await this.ejecutores
      .operaciones(conexion.proveedor)
      .validar(conexion, { esSistema: actual?.esSistema });
    const datos = {
      nombre: nombre.trim(),
      pausado: id ? pausado : true,
      proveedor: conexion.proveedor,
      ...filaDe({ conexion, configuracionProgramacion: programacion }),
    };
    return { conexion, datos };
  }

  async pausar(id: string, pausado: boolean) {
    const row = await this.servicios.actualizarOperacion(id, { pausado });
    if (!row) return null;
    await this.programacion.sincronizar(id);
    return this.presentar(row);
  }

  async archivar(id: string) {
    const servicio = await this.buscar(id);
    if (!servicio) return null;
    if (servicio.esSistema)
      throw new BadRequestException(
        'Los servicios del sistema no pueden archivarse',
      );
    const row = await this.servicios.archivarOperacion(id);
    if (!row)
      throw new NotFoundException('Servicio de operaciones no encontrado');
    await this.programacion.sincronizar(id);
    return this.presentar(row);
  }

  async cambiosDisponibles(id: string, pagina: number, limite: number) {
    const servicio = await this.detalle(id);
    if (!servicio)
      throw new NotFoundException('Servicio de operaciones no encontrado');
    const { proveedor, periodo, tramos, origenId, destinoId } =
      servicio.operacion;
    const vacio = { datos: [], total: 0, pagina, limite };
    if (!periodo) return vacio;
    const tramosEnCambios = this.ejecutores
      .operaciones(proveedor)
      .tramosEnCambios({ proveedor, periodo, origenId, destinoId, tramos });
    if (tramosEnCambios && !tramosEnCambios.length) return vacio;
    const { datos, total } = await this.cambios.listar({
      periodo,
      proveedor,
      propios: await this.servicios.idsDe(proveedor),
      tramos: tramosEnCambios,
      pagina,
      limite,
    });
    return { datos, total, pagina, limite };
  }

  async ejecutar(
    id: string,
    solicitanteId: string | undefined,
    autorizadas: PoblacionBtsDto[],
    disparo?: DisparoServicio,
  ) {
    const servicio = await this.buscar(id);
    if (!servicio) return null;
    if (
      disparo &&
      (servicio.pausado || !coincideProgramacion(servicio, disparo))
    )
      return null;
    if (servicio.pausado) throw new ConflictException('Servicio pausado');
    const { operacion: config } = this.presentar(servicio);
    const referencia = { id, actualizadoEn: servicio.actualizadoEn, disparo };
    const ejecutor = this.ejecutores.operaciones(config.proveedor);
    try {
      if (disparo) {
        config.periodo = await periodoDelDisparo(ejecutor, disparo.zonaHoraria);
        if (
          !(await this.servicios.admitirDisparo(
            { ...referencia, disparo },
            config.periodo,
          ))
        )
          return null;
      }
      return await ejecutor.admitir(
        config,
        solicitanteId,
        autorizadas,
        referencia,
      );
    } catch (error) {
      if (error instanceof DisparoOmitido) return null;
      throw error;
    }
  }

  async disparosOmitidos(id: string) {
    const omitidas = await this.servicios.disparosOmitidos(id);
    return omitidas.map((fila) => ({
      id: fila.claveDisparo,
      periodo: fila.periodo,
      ejecucionActivaId: fila.ejecucionBloqueanteId,
      creadoEn: fila.creadoEn,
    }));
  }

  /** Reintenta una ejecución de OAG o BTS; null si el servicio no es de operaciones. */
  async reintentar(
    job: { id: string; servicioId: string },
    solicitanteId: string,
  ) {
    const servicio = await this.buscar(job.servicioId);
    const ejecutor =
      servicio && this.ejecutores.buscarOperaciones(servicio.proveedor);
    return ejecutor ? ejecutor.reintentar(job.id, solicitanteId) : null;
  }
}
