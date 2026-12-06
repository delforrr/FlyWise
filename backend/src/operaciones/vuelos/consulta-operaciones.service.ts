import { Injectable, NotFoundException } from '@nestjs/common';
import { OtpService } from '../otp/otp.service.js';
import { VuelosRepository } from './infraestructura/vuelos.repository.js';
import type { ConsultaVuelosDto } from './dto/vuelo.dto.js';
import type { Rol } from '../../common/seguridad/rol.js';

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
    private readonly repository: VuelosRepository,
    private readonly metricas: OtpService,
  ) {}

  async listar(consulta: ConsultaVuelosDto, rol: Rol) {
    // Sin período se consulta el mes UTC en curso; no hay operaciones futuras.
    const periodo = consulta.periodo ?? new Date().toISOString().slice(0, 7);
    const inicio = periodo + '-01';
    const fin = new Date(inicio);
    fin.setUTCMonth(fin.getUTCMonth() + 1, 0);
    const { datos, total } = await this.repository.listar(consulta, {
      inicio,
      fin: fin.toISOString().slice(0, 10),
    });
    return {
      datos: datos.map((vuelo) => paraRol(vuelo, rol)),
      total,
      pagina: consulta.pagina,
      limite: consulta.limite,
    };
  }

  async detalle(id: string, rol: Rol) {
    const vuelo = await this.repository.buscar(id);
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
