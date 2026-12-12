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
import type {
  EjecutorOperaciones,
  ProveedorOperaciones,
} from './ejecutor-proceso.js';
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

function exigirNombre(nombre: string) {
  if (!nombre.trim())
    throw new BadRequestException('Indicá el nombre del servicio');
}

function exigirMesCerrado(periodo: string, zonaHoraria: string) {
  // El mes cierra en la zona horaria del servicio, igual que el disparo programado.
  if (periodo > mesCalendarioAnterior(zonaHoraria))
    throw new BadRequestException('Seleccioná un mes finalizado');
}

/** Un disparo obsoleto o de un servicio pausado se ignora; a mano, la pausa se informa. */
function admiteEjecucion(
  // La revisión (actualizadoEn) identifica a qué versión del servicio pertenece un disparo.
  servicio: FilaServicio & { pausado: boolean; actualizadoEn: string },
  disparo?: DisparoServicio,
) {
  if (disparo)
    return !servicio.pausado && coincideProgramacion(servicio, disparo);
  if (servicio.pausado) throw new ConflictException('Servicio pausado');
  return true;
}

/** Zona en la que se decide si un mes cerró; rechaza el elegido que sigue en curso. */
function zonaDeCarga(
  servicio: FilaServicio,
  disparo?: DisparoServicio,
  elegido?: string,
) {
  const zonaHoraria = disparo?.zonaHoraria ?? servicio.zonaHoraria;
  if (elegido) exigirMesCerrado(elegido, zonaHoraria);
  return zonaHoraria;
}

/** Mes cuando no se elige uno: el que indique el proveedor o el último cerrado. */
function periodoPorDefecto(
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
    const { origenId, destinoId, tramos } = alcanceOperaciones(conexion);
    return {
      ...datos,
      operacion: {
        proveedor: servicio.proveedor as ProveedorOperaciones,
        origenId,
        destinoId,
        tramos,
      },
    };
  }

  /** Servicios con la espera de cuota de su proveedor, consultada una vez por proveedor. */
  async listar() {
    const servicios = await this.servicios.listarOperaciones();
    const proveedores = [...new Set(servicios.map((s) => s.proveedor))];
    const esperas = new Map(
      await Promise.all(
        proveedores.map(
          async (proveedor) =>
            [
              proveedor,
              (await this.ejecutores
                .buscarOperaciones(proveedor)
                ?.esperaCuotaHasta?.()) ?? null,
            ] as const,
        ),
      ),
    );
    return servicios.map((servicio) => ({
      ...this.presentar(servicio),
      esperaCuotaHasta: esperas.get(servicio.proveedor) ?? null,
    }));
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
    if (actual?.esSistema && conexion.proveedor !== actual.proveedor)
      throw new BadRequestException(
        `El servicio ${actual.proveedor} del sistema conserva su proveedor`,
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
    exigirNombre(nombre);
    const conexion = {
      ...config,
      ...(tramos && { tramos: tramos.map((tramo) => ({ ...tramo })) }),
    };

    await this.ejecutores.operaciones(conexion.proveedor).validar(
      {
        ...conexion,
        periodo: mesCalendarioAnterior(programacion.zonaHoraria),
      },
      { esSistema: actual?.esSistema },
    );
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

  async cambiosDisponibles(
    id: string,
    {
      pagina,
      limite,
      periodo: elegido,
    }: { pagina: number; limite: number; periodo?: string },
  ) {
    const servicio = await this.detalle(id);
    if (!servicio)
      throw new NotFoundException('Servicio de operaciones no encontrado');
    const { proveedor, tramos, origenId, destinoId } = servicio.operacion;
    const vacio = { datos: [], total: 0, pagina, limite };
    const ejecutor = this.ejecutores.operaciones(proveedor);
    const periodo =
      elegido ??
      (await periodoPorDefecto(
        ejecutor,
        servicio.configuracionProgramacion.zonaHoraria ?? 'UTC',
      ));
    const tramosEnCambios = ejecutor.tramosEnCambios({
      proveedor,
      periodo,
      origenId,
      destinoId,
      tramos,
    });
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
    { disparo, periodo }: { disparo?: DisparoServicio; periodo?: string } = {},
  ) {
    const servicio = await this.buscar(id);
    if (!servicio) return null;
    if (!admiteEjecucion(servicio, disparo)) return null;
    const zonaHoraria = zonaDeCarga(servicio, disparo, periodo);
    const { operacion } = this.presentar(servicio);
    const referencia = { id, actualizadoEn: servicio.actualizadoEn, disparo };
    const ejecutor = this.ejecutores.operaciones(operacion.proveedor);
    try {
      const config = {
        ...operacion,
        periodo: periodo ?? (await periodoPorDefecto(ejecutor, zonaHoraria)),
      };
      if (disparo) {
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
