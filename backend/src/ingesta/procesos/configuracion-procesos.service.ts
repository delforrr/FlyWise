import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { validarDto } from '../../common/validacion/validar-dto.js';
import {
  filaDe,
  proveedorDeConexion,
  vistaServicio,
  type PipelineConfiguration,
} from '../aplicacion/configuracion-proceso.js';
import {
  CrearProcesoDto,
  type ActualizarProcesoDto,
  type ConexionProcesoDto,
} from './dto/proceso.dto.js';
import { ProgramacionProcesos } from './programacion-procesos.service.js';
import { exigirPipeline } from './existencia.js';
import { ServiciosRepository } from './servicios.repository.js';
import { SondeoCsv } from './sondeo-csv.js';
import { ValidacionProceso } from './validacion-proceso.js';

/** Alta, edición y archivo de los servicios de catálogo. */
@Injectable()
export class ConfiguracionProcesos {
  constructor(
    private readonly servicios: ServiciosRepository,
    private readonly validacion: ValidacionProceso,
    private readonly programacion: ProgramacionProcesos,
    private readonly sondeo: SondeoCsv,
  ) {}

  async listar() {
    const filas = await this.servicios.listarCatalogos();
    return filas.map((fila) => vistaServicio(fila));
  }

  async buscar(id: string) {
    return vistaServicio(
      exigirPipeline(await this.servicios.buscarCatalogo(id)),
    );
  }

  validarConfiguracion(fuente: string, configuration: unknown) {
    return this.validacion.validarConfiguracion(fuente, configuration);
  }

  probar(dto: ConexionProcesoDto) {
    return this.sondeo.probar(dto);
  }

  async crear(dto: CrearProcesoDto) {
    dto = await validarDto(CrearProcesoDto, dto);
    this.validacion.validar(dto);
    const row = await this.servicios.crear({
      nombre: dto.nombre,
      descripcion: dto.descripcion ?? '',
      entidadDestino: dto.entidadDestino,
      proveedor: proveedorDeConexion(dto.conexion),
      pausado: true,
      ...filaDe(copiaConfiguracion(dto)),
    });
    return vistaServicio(row);
  }

  async actualizar(id: string, patch: ActualizarProcesoDto) {
    const row = await this.buscar(id);
    const dto = await validarDto(CrearProcesoDto, {
      nombre: row.nombre,
      descripcion: row.descripcion,
      entidadDestino: row.entidadDestino,
      pausado: row.pausado,
      conexion: row.conexion,
      mapeoEsquema: row.mapeoEsquema,
      configuracionProgramacion: row.configuracionProgramacion,
      ...patch,
    });
    this.validacion.validar(dto);
    const saved = await this.servicios.actualizarCatalogo(id, {
      nombre: patch.nombre === undefined ? undefined : dto.nombre,
      descripcion:
        patch.descripcion === undefined ? undefined : dto.descripcion,
      entidadDestino: patch.entidadDestino,
      pausado: patch.pausado,
      ...(patch.conexion && {
        proveedor: proveedorDeConexion(dto.conexion, row.proveedor),
      }),
      ...(cambiaConfiguracion(patch) && filaDe(copiaConfiguracion(dto))),
    });
    if (!saved) throw new NotFoundException('Pipeline no encontrado');
    await this.programacion.sincronizar(id);
    return vistaServicio(saved);
  }

  async archivar(id: string) {
    const row = await this.buscar(id);
    if (row.esSistema)
      throw new BadRequestException(
        'Los pipelines de sistema no pueden archivarse',
      );
    const saved = await this.servicios.archivar(id);
    if (!saved) throw new NotFoundException('Pipeline no encontrado');
    await this.programacion.sincronizar(id);
    return saved;
  }
}

function cambiaConfiguracion(patch: ActualizarProcesoDto) {
  return !!(
    patch.conexion ||
    patch.mapeoEsquema ||
    patch.configuracionProgramacion
  );
}

/** Copia profunda de lo que se persiste, para no guardar instancias de los DTO. */
function copiaConfiguracion(dto: CrearProcesoDto): PipelineConfiguration {
  return {
    conexion: {
      ...dto.conexion,
      headers: dto.conexion.headers?.map((h) => ({ ...h })) ?? [],
    } as PipelineConfiguration['conexion'],
    mapeoEsquema: dto.mapeoEsquema.map((r) => ({ ...r })),
    configuracionProgramacion: { ...dto.configuracionProgramacion },
  };
}
