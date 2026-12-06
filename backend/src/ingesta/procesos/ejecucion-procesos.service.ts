import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  configuracionDe,
  uriFuenteDe,
  type PipelineConfiguration,
} from '../aplicacion/configuracion-proceso.js';
import type { Ejecucion } from '../ejecuciones/ejecuciones.repository.js';
import { encolarORecuperar } from '../ejecuciones/encolado.js';
import {
  coincideProgramacion,
  type DisparoServicio,
} from '../servicios/programacion-servicio.js';
import { CargasArchivo, type ArchivoSubido } from './cargas-archivo.js';
import { ColaProcesos } from './cola-procesos.js';
import type { CatalogTarget } from './dto/proceso.dto.js';
import { exigirEjecucion, exigirPipeline } from './existencia.js';
import {
  SolicitudesCatalogoRepository,
  type EjecucionPendiente,
} from './solicitudes-catalogo.repository.js';
import { ValidacionProceso } from './validacion-proceso.js';

interface SolicitudCatalogo {
  dataset: CatalogTarget;
  configuracion: PipelineConfiguration;
  servicioId: string;
  solicitanteId?: string;
  disparo?: DisparoServicio;
}

/** Ejecuta servicios de catálogo: manual, por archivo, programada o como reintento. */
@Injectable()
export class EjecucionProcesos {
  private readonly logger = new Logger(EjecucionProcesos.name);

  constructor(
    private readonly solicitudes: SolicitudesCatalogoRepository,
    private readonly cola: ColaProcesos,
    private readonly validacion: ValidacionProceso,
    private readonly cargas: CargasArchivo,
  ) {}

  async ejecutar(
    id: string,
    solicitanteId?: string,
    disparo?: DisparoServicio,
  ) {
    const encontrada = await this.solicitudes.buscarServicio(id);
    // Un disparo programado de un servicio que ya no existe se descarta sin error.
    if (!encontrada && disparo) return null;
    const row = exigirPipeline(encontrada);
    if (disparo && !coincideProgramacion(row, disparo)) return null;
    if (row.pausado) {
      if (disparo) return null;
      throw new ConflictException('Pipeline pausado');
    }
    const configuracion = configuracionDe(row);
    if (configuracion.conexion.tipoFuente === 'archivo')
      throw new BadRequestException(
        'Este servicio se carga con un archivo. Subilo para ejecutarlo.',
      );
    return this.encolar({
      dataset: row.entidadDestino as CatalogTarget,
      configuracion,
      servicioId: row.id,
      solicitanteId,
      disparo,
    });
  }

  /** Ejecuta un servicio de tipo archivo con el archivo recién subido; si no se admite, lo borra. */
  async ejecutarArchivo(
    id: string,
    archivo: ArchivoSubido,
    solicitanteId: string,
  ) {
    try {
      const row = exigirPipeline(await this.solicitudes.buscarServicio(id));
      const configuracion = configuracionDe(row);
      const conexion = configuracion.conexion;
      if (conexion.tipoFuente !== 'archivo')
        throw new BadRequestException('Este servicio no se carga con archivos');
      if (row.pausado) throw new ConflictException('Pipeline pausado');
      const resultado = await this.encolar({
        dataset: row.entidadDestino as CatalogTarget,
        configuracion: {
          ...configuracion,
          conexion: {
            ...conexion,
            archivoId: archivo.filename,
            nombreArchivo: archivo.originalname.slice(0, 255),
          },
        },
        servicioId: row.id,
        solicitanteId,
      });
      if (!resultado) throw new ConflictException('La ejecución cambió');
      return resultado;
    } catch (error) {
      await this.cargas
        .borrar(archivo.filename)
        .catch((falloBorrado: unknown) => {
          this.logger.warn(`No se pudo borrar el archivo ${archivo.filename}`);
          this.logger.warn(falloBorrado);
        });
      throw error;
    }
  }

  async reintentar(id: string, solicitanteId: string) {
    const job = exigirEjecucion(await this.solicitudes.buscarEjecucion(id));
    const servicio = await this.solicitudes.buscarServicio(job.servicioId);
    if (!servicio || !job.instantaneaConfiguracion)
      throw new ConflictException(
        'Reintentá desde la administración del proveedor',
      );
    if (job.estado !== 'failed' && job.estado !== 'completed')
      throw new ConflictException('La ejecución todavía está activa');
    const resultado = await this.encolar({
      dataset: servicio.entidadDestino as CatalogTarget,
      configuracion: job.instantaneaConfiguracion as PipelineConfiguration,
      servicioId: servicio.id,
      solicitanteId,
    });
    if (!resultado) throw new ConflictException('La ejecución cambió');
    return resultado;
  }

  /** Vuelve a encolar una ejecución perdida si le quedan intentos; false si no. */
  async reencolar(ejecucion: Ejecucion, dataset: CatalogTarget) {
    const config = await this.validacion
      .validarConfiguracion(dataset, ejecucion.instantaneaConfiguracion)
      .catch((error: unknown) => {
        if (!(error instanceof BadRequestException)) throw error;
        return null;
      });
    if (
      !config ||
      ejecucion.intento > config.configuracionProgramacion.maximoReintentos
    )
      return false;
    await this.cola.encolarCatalogo(
      ejecucion.id,
      dataset,
      config,
      ejecucion.intento,
    );
    return true;
  }

  private async encolar(solicitud: SolicitudCatalogo) {
    const { dataset, servicioId, solicitanteId, disparo } = solicitud;
    const configuracion = await this.validacion.validarConfiguracion(
      dataset,
      solicitud.configuracion,
    );
    const datos: EjecucionPendiente = {
      id: randomUUID(),
      servicioId,
      solicitanteId,
      instantaneaConfiguracion: configuracion,
      estado: 'pending',
      uriFuente: uriFuenteDe(configuracion.conexion),
    };
    const creada = disparo
      ? await this.solicitudes.crearDisparada(datos, disparo)
      : await this.solicitudes.crear(datos);
    if (!creada) return null;
    await encolarORecuperar(this.logger, `Catálogo ${datos.id}`, () =>
      this.cola.encolarCatalogo(datos.id, dataset, configuracion),
    );
    return { ejecucionId: datos.id };
  }
}
