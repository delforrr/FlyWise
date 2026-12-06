import { BadRequestException, Injectable } from '@nestjs/common';
import { esDatasetOpenFlights } from '../../catalogo/dominio/dataset.js';
import { validarDto } from '../../common/validacion/validar-dto.js';
import {
  sourceHeaders,
  validateSourceUrl,
} from '../../proveedores/comun/adaptador/fuente-http.js';
import { PoliticaFuentes } from '../../proveedores/comun/adaptador/politica-fuentes.js';
import type { PipelineConfiguration } from '../aplicacion/configuracion-proceso.js';
import { validarProgramacion } from '../servicios/programacion-servicio.js';
import { CATALOG_FIELDS, EjecucionProcesoDto } from './dto/proceso.dto.js';

/** Valida la configuración de un servicio de catálogo (conexión, programación y mapeo). */
@Injectable()
export class ValidacionProceso {
  constructor(private readonly politica: PoliticaFuentes) {}

  async validarConfiguracion(fuente: string, configuration: unknown) {
    if (
      !configuration ||
      typeof configuration !== 'object' ||
      Array.isArray(configuration)
    )
      throw new BadRequestException('Configuración de ejecución inválida');
    const dto = await validarDto(EjecucionProcesoDto, {
      ...configuration,
      entidadDestino: fuente,
    });
    this.validar(dto);
    // validar() ya comprobó que la conexión cumple su variante (HTTP o archivo).
    return {
      conexion: dto.conexion as PipelineConfiguration['conexion'],
      mapeoEsquema: dto.mapeoEsquema,
      configuracionProgramacion: dto.configuracionProgramacion,
    } satisfies PipelineConfiguration;
  }

  validar(dto: EjecucionProcesoDto) {
    validarProgramacion(dto.configuracionProgramacion);
    if (dto.conexion.tipoFuente === 'archivo') validarArchivo(dto);
    else this.validarHttp(dto);
    if (dto.conexion.proveedor === 'ourairports') validarOurAirports(dto);
    else validarOpenFlights(dto);
  }

  private validarHttp(dto: EjecucionProcesoDto) {
    validateSourceUrl(dto.conexion.urlEndpoint ?? '', this.politica);
    sourceHeaders(
      dto.conexion as PipelineConfiguration['conexion'],
      this.politica,
    );
  }
}

function validarArchivo(dto: EjecucionProcesoDto) {
  const { conexion } = dto;
  if (conexion.urlEndpoint || conexion.headers?.length || conexion.proveedor)
    throw new BadRequestException(
      'Un servicio de archivo no usa URL, cabeceras ni proveedor',
    );
  if (dto.configuracionProgramacion.expresionCron)
    throw new BadRequestException(
      'Un servicio de archivo se carga a mano; no admite programación',
    );
}

function validarOurAirports(dto: EjecucionProcesoDto) {
  if (
    !['paises', 'aeropuertos'].includes(dto.entidadDestino) ||
    !dto.conexion.csvConCabecera ||
    dto.mapeoEsquema.length
  )
    throw new BadRequestException(
      'OurAirports requiere países o aeropuertos, cabecera y mapeo propio',
    );
}

function validarOpenFlights(dto: EjecucionProcesoDto) {
  const destino = dto.entidadDestino;
  if (!esDatasetOpenFlights(destino))
    throw new BadRequestException(
      'Países y aeropuertos se importan solo desde OurAirports',
    );
  const campos = dto.mapeoEsquema.map((rule) => rule.campoDestino);
  if (
    new Set(campos).size !== campos.length ||
    campos.some((campo) => !CATALOG_FIELDS[destino].includes(campo))
  )
    throw new BadRequestException(
      'Mapeo duplicado o campo de destino desconocido',
    );
  const obligatorios =
    destino === 'rutas' ? ['escalas'] : ['idOpenflights', 'nombre'];
  if (obligatorios.some((campo) => !campos.includes(campo)))
    throw new BadRequestException(
      'El mapeo no cubre los campos obligatorios del destino',
    );
  if (destino === 'rutas' && !identificaExtremos(campos))
    throw new BadRequestException('El mapeo debe identificar origen y destino');
}

/** Una ruta necesita mapear su origen y su destino, por código o por id de OpenFlights. */
function identificaExtremos(campos: string[]) {
  const mapea = (opciones: string[]) =>
    campos.some((campo) => opciones.includes(campo));
  return (
    mapea(['codigoOrigen', 'idOpenflightsOrigen']) &&
    mapea(['codigoDestino', 'idOpenflightsDestino'])
  );
}
