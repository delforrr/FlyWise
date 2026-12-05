import { ahoraUtc } from '../infrastructure/postgres/timestamp.js';
import { ResolverAlcanceOag } from '../ingestion/oag/resolver-alcance-oag.js';
import { and, not, or } from '@prisma/orm-postgres/orm-client';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OagService } from '../ingestion/oag/oag.service.js';
import { BtsService } from '../bts/bts.service.js';
import type { PoblacionBtsDto } from '../bts/bts.dto.js';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import type { ServicioOperacionesDto } from './dto/servicio-operaciones.dto.js';
import {
  DisparoOmitido,
  coincideProgramacion,
  mesCalendarioAnterior,
  validarProgramacion,
  type DisparoServicio,
} from '../ingestion/infrastructure/programacion-servicio.js';
import { PipelinesService } from './pipelines.service.js';
import { admitirDisparo } from '../ingestion/infrastructure/admision-operaciones.js';
import { serviciosDe } from '../infrastructure/postgres/servicios.js';
import {
  filaDe,
  vistaServicio,
  type FilaServicio,
} from '../adapters/pipeline-configuration.js';

type Configuracion = Omit<
  ServicioOperacionesDto,
  'nombre' | 'pausado' | 'expresionCron' | 'zonaHoraria'
>;
const claveTramo = ({
  origenId,
  destinoId,
}: {
  origenId: string;
  destinoId: string;
}) => JSON.stringify([origenId, destinoId]);

const operacion = { entidadDestino: 'otp_metrics' as const, archivadoEn: null };

@Injectable()
export class ServiciosOperacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly oag: OagService,
    private readonly bts: BtsService,
    private readonly alcanceOag: ResolverAlcanceOag,
    private readonly pipelines: PipelinesService,
  ) {}

  private presentar<T extends FilaServicio & { id: string }>(servicio: T) {
    const { conexion, ...datos } = vistaServicio(servicio);
    const { periodo, origenId, destinoId, tramos } =
      conexion as unknown as Configuracion;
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
    const servicios = await this.prisma.models.Servicio.where(operacion)
      .orderBy((p) => p.creadoEn.desc())
      .limit(1000)
      .all();
    return servicios.map((servicio) => this.presentar(servicio));
  }

  private buscar(id: string) {
    return this.prisma.models.Servicio.first({ id, ...operacion });
  }

  async detalle(id: string) {
    const servicio = await this.buscar(id);
    return servicio && this.presentar(servicio);
  }

  async guardar(dto: ServicioOperacionesDto, id?: string) {
    const { nombre, pausado, tramos, expresionCron, zonaHoraria, ...config } =
      dto;
    const actual = id ? await this.buscar(id) : null;
    if (id && !actual)
      throw new NotFoundException('Servicio de operaciones no encontrado');
    const programacion = {
      expresionCron: expresionCron ?? actual?.expresionCron ?? '',
      zonaHoraria: zonaHoraria ?? actual?.zonaHoraria ?? 'UTC',
    };
    validarProgramacion(programacion);
    const conexion = {
      ...config,
      ...(tramos && { tramos: tramos.map((tramo) => ({ ...tramo })) }),
    };
    if (!nombre.trim())
      throw new BadRequestException('Indicá el nombre del servicio');
    if (conexion.periodo >= new Date().toISOString().slice(0, 7))
      throw new BadRequestException('Seleccioná un mes finalizado');

    if (conexion.proveedor === 'OAG') {
      await this.alcancesOag(conexion);
    } else if (conexion.origenId || conexion.destinoId || conexion.tramos) {
      throw new BadRequestException('BTS admite el mes completo');
    }
    const datos = {
      nombre: nombre.trim(),
      pausado: id ? pausado : true,
      proveedor: conexion.proveedor,
      ...filaDe({ conexion, configuracionProgramacion: programacion }),
    };
    if (!id) {
      return this.presentar(
        await this.prisma.models.Servicio.create({
          ...datos,
          entidadDestino: 'otp_metrics',
        }),
      );
    }
    if (actual?.esSistema && conexion.proveedor !== 'OAG')
      throw new BadRequestException(
        'El servicio OAG del sistema conserva su proveedor',
      );
    const row = await this.prisma.models.Servicio.where({
      id,
      ...operacion,
    }).update(datos);
    if (!row)
      throw new NotFoundException('Servicio de operaciones no encontrado');
    await this.pipelines.sincronizarProgramacion(id);
    return this.presentar(row);
  }

  async pausar(id: string, pausado: boolean) {
    const row = await this.prisma.models.Servicio.where({
      id,
      ...operacion,
    }).update({ pausado });
    if (!row) return null;
    await this.pipelines.sincronizarProgramacion(id);
    return this.presentar(row);
  }

  async archivar(id: string) {
    const servicio = await this.buscar(id);
    if (!servicio) return null;
    if (servicio.esSistema)
      throw new BadRequestException(
        'Los servicios del sistema no pueden archivarse',
      );
    const row = await this.prisma.models.Servicio.where({
      id,
      ...operacion,
    }).update({
      pausado: true,
      archivadoEn: ahoraUtc(),
    });
    if (!row)
      throw new NotFoundException('Servicio de operaciones no encontrado');
    await this.pipelines.sincronizarProgramacion(id);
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
    const tramosOag =
      tramos ?? (origenId && destinoId ? [{ origenId, destinoId }] : []);
    const propios = await serviciosDe(this.prisma.db, proveedor);
    let metricas = this.prisma.models.MetricaRuta.where({
      periodo: periodo + '-01',
    }).where((m) =>
      or(
        m.ejecucion.some((e) => not(e.servicioId.in(propios))),
        and(
          m.ejecucionId.isNull(),
          m.actualizadoEn.isNotNull(),
          m.vuelosTotales.gt(0),
          not(m.fuentes.eq(['Administrativa'])),
          not(m.fuentes.eq([proveedor])),
        ),
      ),
    );
    if (proveedor === 'OAG') {
      if (!tramosOag.length) return vacio;
      metricas = metricas.where((m) =>
        or(
          ...tramosOag.map((tramo) =>
            and(m.origenId.eq(tramo.origenId), m.destinoId.eq(tramo.destinoId)),
          ),
        ),
      );
    }
    const [datos, { total }] = await Promise.all([
      metricas
        .select('origenId', 'destinoId', 'aerolineaId', 'fuentes')
        .include('origen', (a) => a.select('nombre', 'iata'))
        .include('destino', (a) => a.select('nombre', 'iata'))
        .include('aerolinea', (a) => a.select('nombre'))
        .include('ejecucion', (e) =>
          e.select('id').include('servicio', (s) => s.select('proveedor')),
        )
        .orderBy([
          (m) => m.origenId.asc(),
          (m) => m.destinoId.asc(),
          (m) => m.aerolineaId.asc(),
        ])
        .offset((pagina - 1) * limite)
        .limit(limite)
        .all(),
      metricas.aggregate((m) => ({ total: m.count() })),
    ]);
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
    try {
      if (disparo) {
        config.periodo = mesCalendarioAnterior(disparo.zonaHoraria);
        if (
          !(await this.prisma.db.transaction((tx) =>
            admitirDisparo(tx, { ...referencia, disparo }, config.periodo),
          ))
        )
          return null;
      }
      return await this.admitir(config, solicitanteId, autorizadas, referencia);
    } catch (error) {
      if (error instanceof DisparoOmitido) return null;
      throw error;
    }
  }

  private async admitir(
    config: Configuracion,
    solicitanteId: string | undefined,
    autorizadas: PoblacionBtsDto[],
    referencia: {
      id: string;
      actualizadoEn: string;
      disparo?: DisparoServicio;
    },
  ) {
    switch (config.proveedor) {
      case 'OAG': {
        const alcances = await this.alcancesOag(
          config,
          referencia.disparo?.zonaHoraria,
        );
        const tramos = new Map(
          alcances.map((tramo) => [
            claveTramo(tramo),
            {
              ...tramo,
              autorizarCambioFuente: [] as string[],
            },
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
        return this.oag.ejecutar(
          solicitanteId,
          { ...principal, otrosTramos },
          undefined,
          principal.autorizarCambioFuente,
          referencia,
        );
      }
      case 'BTS':
        return this.bts.ejecutar(
          config.periodo,
          solicitanteId,
          autorizadas,
          referencia,
        );
      default:
        throw new BadRequestException('Proveedor de operaciones inválido');
    }
  }

  async disparosOmitidos(id: string) {
    const omitidas = await this.prisma.models.Ejecucion.where({
      servicioId: id,
      estado: 'omitted',
    })
      .orderBy([(fila) => fila.creadoEn.desc(), (fila) => fila.id.desc()])
      .limit(20)
      .all();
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
    if (servicio?.proveedor === 'OAG')
      return this.oag.reintentar(job.id, solicitanteId);
    if (servicio?.proveedor === 'BTS')
      return this.bts.reintentar(job.id, solicitanteId);
    return null;
  }

  private alcancesOag(config: Configuracion, zonaHoraria?: string) {
    const { origenId, destinoId, periodo } = config;
    const tramos =
      config.tramos ?? (origenId && destinoId ? [{ origenId, destinoId }] : []);
    if (!tramos.length)
      throw new BadRequestException('Seleccioná al menos un tramo');
    if (new Set(tramos.map(claveTramo)).size !== tramos.length)
      throw new BadRequestException('Los tramos deben ser distintos');
    return Promise.all(
      tramos.map((tramo) =>
        this.alcanceOag.resolverAlcance(
          {
            ...tramo,
            periodo,
          },
          zonaHoraria,
        ),
      ),
    );
  }
}
