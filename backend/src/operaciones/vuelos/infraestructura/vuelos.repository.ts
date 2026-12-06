import { Injectable } from '@nestjs/common';
import { desplazamiento } from '../../../common/utilidades/paginacion.js';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { ObservacionVuelo } from '../../dominio/operacion.js';
import type { ConsultaVuelosDto } from '../dto/vuelo.dto.js';
import { guardarObservaciones } from './observaciones.repository.js';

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

/** Rango de fechas de vuelo, inclusivo, en `YYYY-MM-DD`. */
export interface RangoFechas {
  inicio: string;
  fin: string;
}

/** Persistencia de las operaciones (vuelos observados). */
@Injectable()
export class VuelosRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get operaciones() {
    return this.prisma.models.Vuelo.select(...CAMPOS_OPERACION)
      .include('origen', (a) => a.select('id', 'nombre', 'iata'))
      .include('destino', (a) => a.select('id', 'nombre', 'iata'))
      .include('aerolinea', (a) => a.select('id', 'nombre', 'iata'))
      .include('ejecucion', (e) =>
        e.select('id').include('servicio', (s) => s.select('proveedor')),
      );
  }

  /**
   * Guarda el lote. Si el llamador pasa su transacción de publicación, la usa para que una
   * cobertura completa se vuelva visible junta; si no, abre la suya.
   */
  guardarLote(
    observaciones: ObservacionVuelo[],
    ejecucionId: string,
    transaccion?: Transaction,
  ) {
    const guardar = (tx: Transaction) =>
      guardarObservaciones(tx, observaciones, ejecucionId);
    return transaccion
      ? guardar(transaccion)
      : this.prisma.db.transaction(guardar);
  }

  async listar(consulta: ConsultaVuelosDto, rango: RangoFechas) {
    let query = this.operaciones
      .where((v) => v.fechaVuelo.gte(rango.inicio))
      .where((v) => v.fechaVuelo.lte(rango.fin));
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
        .offset(desplazamiento(consulta))
        .limit(consulta.limite)
        .all(),
      query.aggregate((v) => ({ total: v.count() })),
    ]);
    return { datos, total: Number(resumen.total) };
  }

  buscar(id: string) {
    return this.operaciones.first({ id });
  }
}
