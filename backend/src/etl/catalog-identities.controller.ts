import { resolverIdentidadAeropuerto } from './resolver-identidad-aeropuerto.js';
import {
  cambiarRechazoIdentidadAeropuerto,
  rechazarTodasIdentidadesAeropuerto,
} from './rechazar-identidad-aeropuerto.js';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsString, IsUUID, Length } from 'class-validator';
import { JwtAuthGuard, RolesGuard, Roles } from '../auth/auth.guard.js';
import { ConsultaCatalogoDto } from '../common/dto/consulta-catalogo.dto.js';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import { escaparLike } from '../infrastructure/postgres/escape-like.js';

// Solo OurAirports aporta aeropuertos al catálogo; ANAC y BTS resuelven los suyos aparte.
class IdentityParams {
  @IsIn(['OurAirports']) fuente!: 'OurAirports';
  @IsString() @Length(1, 100) identificador!: string;
}
class ResolveIdentityDto {
  @IsUUID() aeropuertoId!: string;
}
class ConsultaIdentidadesDto extends ConsultaCatalogoDto {
  @ApiPropertyOptional({
    description: 'Listar rechazadas en lugar de pendientes',
  })
  @Transform(
    ({ value }: { value: unknown }) => value === true || value === 'true',
  )
  @IsBoolean()
  rechazadas: boolean = false;
}
class RechazoIdentityDto {
  @IsBoolean() rechazado!: boolean;
}

@ApiTags('Correspondencias de fuentes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/fuentes/identidades')
export class CatalogIdentitiesController {
  constructor(private readonly prisma: PrismaService) {}
  @Get()
  async pending(@Query() query: ConsultaIdentidadesDto) {
    let rows = this.prisma.models.IdentidadAeropuerto.where({
      aeropuertoId: null,
      proveedor: 'OurAirports',
    });
    rows = query.rechazadas
      ? rows.where((i) => i.rechazadoEn.isNotNull())
      : rows.where({ rechazadoEn: null });
    if (query.busqueda)
      rows = rows.where((i) =>
        i.identificador.ilike(`%${escaparLike(query.busqueda!)}%`),
      );
    const [datos, { total }] = await Promise.all([
      rows
        .orderBy((i) => i.identificador.asc())
        .offset((query.pagina - 1) * query.limite)
        .limit(query.limite)
        .all(),
      rows.aggregate((i) => ({ total: i.count() })),
    ]);
    return { datos, total, pagina: query.pagina, limite: query.limite };
  }
  @Patch('rechazar-todo')
  async rechazarTodo() {
    const rechazadas = await rechazarTodasIdentidadesAeropuerto(this.prisma.db);
    return { rechazadas };
  }
  @Patch(':fuente/:identificador/rechazo')
  async rechazar(
    @Param() params: IdentityParams,
    @Body() dto: RechazoIdentityDto,
  ) {
    return cambiarRechazoIdentidadAeropuerto(
      this.prisma.db,
      params,
      dto.rechazado,
    );
  }
  @Patch(':fuente/:identificador')
  async resolve(
    @Param() params: IdentityParams,
    @Body() dto: ResolveIdentityDto,
  ) {
    return resolverIdentidadAeropuerto(
      this.prisma.db,
      params,
      dto.aeropuertoId,
    );
  }
}
