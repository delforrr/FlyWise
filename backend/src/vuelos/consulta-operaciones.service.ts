import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import { MetricsService } from '../metrics/metrics.service.js';
import type { ConsultaVuelosDto } from './dto/vuelo.dto.js';
import type { Rol } from '../auth/auth.guard.js';

// Solo lectura: los metadatos de edición manual se retiraron en T14.
const CAMPOS_OPERACION = [
  'id',
  'idRegistroFuente',
  'ejecucionId',
  'fechaVuelo',
  'horarios',
  'numeroVuelo',
  'origenId',
  'destinoId',
  'aerolineaId',
  'estado',
  'demoraLlegadaMinutos',
] as const;

/**
 * Expone la fuente (proveedor del servicio que cargó la operación) y quita al
 * OPERATOR la procedencia ETL y los errores internos de publicación.
 */
function paraRol<
  T extends {
    ejecucionId: string;
    ejecucion: { servicio: { proveedor: string } | null } | null;
  },
>(vuelo: T, rol: Rol) {
  const { ejecucion, ejecucionId, ...resto } = vuelo;
  const fuente = ejecucion?.servicio?.proveedor ?? null;
  return rol === 'ADMIN'
    ? { ...resto, ejecucionId, fuente }
    : { ...resto, fuente };
}

@Injectable()
export class ConsultaOperacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly metricas: MetricsService,
  ) {}

  private get operaciones() {
    return this.prisma.models.Vuelo.select(...CAMPOS_OPERACION)
      .include('origen', (a) => a.select('id', 'nombre', 'iata'))
      .include('destino', (a) => a.select('id', 'nombre', 'iata'))
      .include('aerolinea', (a) => a.select('id', 'nombre', 'iata'))
      .include('ejecucion', (e) =>
        e.select('id').include('servicio', (s) => s.select('proveedor')),
      );
  }

  async listar(consulta: ConsultaVuelosDto, rol: Rol) {
    let query = this.operaciones;
    // Sin período se consulta el mes UTC en curso; no hay operaciones futuras.
    const periodo = consulta.periodo ?? new Date().toISOString().slice(0, 7);
    const inicio = periodo + '-01';
    const fin = new Date(inicio);
    fin.setUTCMonth(fin.getUTCMonth() + 1, 0);
    query = query
      .where((v) => v.fechaVuelo.gte(inicio))
      .where((v) => v.fechaVuelo.lte(fin.toISOString().slice(0, 10)));
    if (consulta.origenId) query = query.where({ origenId: consulta.origenId });
    if (consulta.destinoId)
      query = query.where({ destinoId: consulta.destinoId });
    if (consulta.aerolineaId)
      query = query.where({ aerolineaId: consulta.aerolineaId });
    if (consulta.resultado) query = query.where({ estado: consulta.resultado });
    if (consulta.fuente) {
      const proveedor = consulta.fuente;
      query = query.where((v) =>
        v.ejecucion.some((e) => e.servicio.some({ proveedor })),
      );
    }
    const [datos, resumen] = await Promise.all([
      query
        .orderBy([(v) => v.fechaVuelo.desc(), (v) => v.id.asc()])
        .offset((consulta.pagina - 1) * consulta.limite)
        .limit(consulta.limite)
        .all(),
      query.aggregate((v) => ({ total: v.count() })),
    ]);
    return {
      datos: datos.map((vuelo) => paraRol(vuelo, rol)),
      total: Number(resumen.total),
      pagina: consulta.pagina,
      limite: consulta.limite,
    };
  }

  async detalle(id: string, rol: Rol) {
    const vuelo = await this.operaciones.first({ id });
    if (!vuelo) throw new NotFoundException('La operación no existe');
    const metrica = await this.metricas.metricaDeOperacion(vuelo);
    if (rol !== 'ADMIN' && metrica) {
      const { errorActualizacion, ...visible } = metrica;
      // El OPERATOR sabe que el cálculo falló, sin leer el mensaje interno del worker.
      return {
        ...paraRol(vuelo, rol),
        metrica: { ...visible, conErrorActualizacion: !!errorActualizacion },
      };
    }
    return { ...paraRol(vuelo, rol), metrica };
  }
}
