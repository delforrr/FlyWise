import { Injectable } from '@nestjs/common';
import { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import { aCargaDto, type CargaDto } from '../comun/carga.dto.js';
import { alcanceDe } from './aplicacion/alcance-oag.js';
import { ServiciosOagRepository } from './infraestructura/servicios-oag.repository.js';

function descripcionDe(snapshot: unknown) {
  const alcance = alcanceDe(snapshot);
  if (!alcance?.origenCodigo || !alcance.destinoCodigo) return null;
  const otros = alcance.otrosTramos?.length;
  return `${alcance.origenCodigo} → ${alcance.destinoCodigo}${otros ? ` y ${otros} más` : ''}`;
}

/** Cargas OAG recientes con el alcance con el que se pidieron. */
@Injectable()
export class ListadoOag {
  constructor(
    private readonly servicios: ServiciosOagRepository,
    private readonly registro: EjecucionesRepository,
  ) {}

  async listar(): Promise<CargaDto[]> {
    const ids = await this.servicios.idsServicios();
    const [filas, { ids: vigentes }] = await Promise.all([
      this.registro.recientes(ids),
      this.registro.vigentes(ids),
    ]);
    return filas.map((fila) =>
      aCargaDto(fila, {
        alcance: descripcionDe(fila.instantaneaConfiguracion),
        reintentaDesde: ['failed', 'completed'],
        vigentes,
      }),
    );
  }
}
