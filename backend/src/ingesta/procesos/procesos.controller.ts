import { ConsultaCambiosDto } from './dto/consulta-cambios.dto.js';
import {
  CrearServicioOperacionesDto,
  EjecutarServicioDto,
  ServicioOperacionesDto,
} from './dto/servicio-operaciones.dto.js';
import { ServiciosOperacionesService } from './servicios-operaciones.service.js';
import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import type { UsuarioDto } from '../../acceso/usuarios/dto/usuario.dto.js';
import {
  CrearProcesoDto,
  ConexionProcesoDto,
  ProcesoIdDto,
  ActualizarProcesoDto,
} from './dto/proceso.dto.js';
import { ProcesosService } from './procesos.service.js';
import { ProximasEjecuciones } from './proximas-ejecuciones.js';
import { ConsultaMuestrasDto } from '../../common/dto/consulta-muestras.dto.js';
import { filtrarExtension, type ArchivoSubido } from './cargas-archivo.js';
import {
  ApiAccesoAdministrativo,
  ApiCargaEnCurso,
} from '../../common/documentacion/respuestas-api.js';

@ApiTags('Ingesta')
@ApiResponse({ status: 403, description: 'Se requiere el rol ADMIN' })
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('etl')
export class ProcesosController {
  constructor(
    private readonly service: ProcesosService,
    private readonly operaciones: ServiciosOperacionesService,
    private readonly proximas: ProximasEjecuciones,
  ) {}
  @Get('procesos')
  @ApiOperation({
    summary: 'Lista configuraciones sin archivar',
    description:
      '`proximaEjecucion` (ISO 8601) es la próxima ejecución real del cron en BullMQ; null si no está programado.',
  })
  async listar() {
    const [catalogos, operaciones] = await Promise.all([
      this.service.listar(),
      this.operaciones.listar(),
    ]);
    return this.proximas.anotar([...operaciones, ...catalogos]);
  }
  @ApiOperation({
    summary:
      'Crea un servicio de carga de operaciones (OAG, BTS u otra fuente)',
  })
  @Post('procesos/operaciones')
  crearOperacion(@Body() dto: CrearServicioOperacionesDto) {
    return this.operaciones.guardar(dto);
  }
  @ApiOperation({ summary: 'Edita un servicio de carga de operaciones' })
  @Patch('procesos/operaciones/:id')
  editarOperacion(
    @Param() { id }: ProcesoIdDto,
    @Body() dto: ServicioOperacionesDto,
  ) {
    return this.operaciones.guardar(dto, id);
  }
  @Post('procesos')
  @ApiOperation({ summary: 'Crea una configuración de carga' })
  crear(@Body() dto: CrearProcesoDto) {
    return this.service.crear(dto);
  }
  @Post('procesos/probar')
  @ApiOperation({
    summary: 'Comprueba una conexión con hasta cinco filas',
    description:
      'Comprobar success en la respuesta, incluso con una respuesta HTTP exitosa.',
  })
  probar(@Body() dto: ConexionProcesoDto) {
    return this.service.probar(dto);
  }
  @Get('procesos/:id')
  @ApiOperation({ summary: 'Consulta la configuración de una carga' })
  async detalle(@Param() params: ProcesoIdDto) {
    return (
      (await this.operaciones.detalle(params.id)) ??
      this.service.buscar(params.id)
    );
  }
  @Patch('procesos/:id')
  @ApiOperation({ summary: 'Actualiza una configuración de carga' })
  async actualizar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ActualizarProcesoDto,
  ) {
    if (
      dto.pausado !== undefined &&
      Object.keys(dto).every((campo) => campo === 'pausado')
    ) {
      const actualizado = await this.operaciones.pausar(id, dto.pausado);
      if (actualizado) return actualizado;
    }
    return this.service.actualizar(id, dto);
  }
  @Delete('procesos/:id')
  @ApiOperation({
    summary: 'Archiva una configuración y conserva su historial',
  })
  async archivar(@Param('id', new ParseUUIDPipe()) id: string) {
    return (await this.operaciones.archivar(id)) ?? this.service.archivar(id);
  }
  @ApiCargaEnCurso()
  @Post('procesos/:id/ejecutar')
  @ApiOperation({
    summary: 'Solicita una ejecución y devuelve su identificador',
  })
  async ejecutar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() user: UsuarioDto,
    @Body() dto: EjecutarServicioDto,
  ) {
    const autorizadas = dto?.autorizarCambioFuente ?? [];
    const operacion = await this.operaciones.ejecutar(
      id,
      user.id,
      autorizadas,
      {
        periodo: dto?.periodo,
      },
    );
    if (operacion) return operacion;
    if (autorizadas.length)
      throw new BadRequestException(
        'La autorización sólo corresponde a ingestas de operaciones',
      );
    return this.service.ejecutar(id, user.id);
  }
  @Post('procesos/:id/archivo')
  @ApiOperation({
    summary:
      'Sube un archivo CSV para un servicio de tipo archivo y lo ejecuta',
  })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('archivo', {
      fileFilter: filtrarExtension,
    }),
  )
  ejecutarArchivo(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() user: UsuarioDto,
    @UploadedFile() archivo: ArchivoSubido | undefined,
  ) {
    if (!archivo) throw new BadRequestException('Adjuntá un archivo');
    return this.service.ejecutarArchivo(id, archivo, user.id);
  }
  @ApiOperation({
    summary:
      'Tramos del período cuya métrica publicaría otra fuente (requieren autorización)',
  })
  @Get('procesos/:id/cambios-de-fuente')
  cambiosDeFuente(
    @Param() { id }: ProcesoIdDto,
    @Query() consulta: ConsultaCambiosDto,
  ) {
    return this.operaciones.cambiosDisponibles(id, consulta);
  }
  @ApiOperation({ summary: 'Historial de ejecuciones del servicio' })
  @Get('procesos/:id/historial')
  historialServicio(@Param() { id }: ProcesoIdDto) {
    return this.service.historial(id);
  }
  @ApiOperation({
    summary:
      'Disparos programados que se omitieron por haber otra carga activa',
  })
  @Get('procesos/:id/disparos-omitidos')
  disparosOmitidos(@Param() { id }: ProcesoIdDto) {
    return this.operaciones.disparosOmitidos(id);
  }
  @Get('ejecuciones/:id')
  @ApiOperation({ summary: 'Consulta una ejecución' })
  ejecucion(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.ejecucion(id);
  }
  @Get('ejecuciones/:id/eventos')
  @ApiOperation({
    summary: 'Lista hasta 100 eventos, del más reciente al más antiguo',
  })
  eventos(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.eventos(id);
  }
  @Get('ejecuciones/:id/muestras')
  @ApiOperation({ summary: 'Lista hasta 100 muestras rechazadas por posición' })
  muestras(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ConsultaMuestrasDto,
  ) {
    return this.service.muestras(id, query.intento);
  }
  @ApiCargaEnCurso()
  @Post('ejecuciones/:id/reintentar')
  @ApiOperation({ summary: 'Crea una ejecución nueva desde el principio' })
  async reintentar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() user: UsuarioDto,
  ) {
    const job = await this.service.ejecucion(id);
    return (
      (await this.operaciones.reintentar(job, user.id)) ??
      this.service.reintentar(id, user.id)
    );
  }
}
