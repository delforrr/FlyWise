import { Injectable } from '@nestjs/common';
import { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import { aCargaDto, type CargaDto } from '../comun/carga.dto.js';
import type { EstadoFuenteDto } from '../comun/estado-fuente.dto.js';
import { EjecucionesBtsRepository } from './infraestructura/ejecuciones-bts.repository.js';
import { periodoDe } from './periodo-bts.js';

/** Cargas y estado de BTS con la forma común de las fuentes de la administración. */
@Injectable()
export class ListadoBts {
  constructor(
    private readonly registro: EjecucionesRepository,
    private readonly ejecuciones: EjecucionesBtsRepository,
  ) {}

  async cargas(): Promise<CargaDto[]> {
    const ids = await this.ejecuciones.idsServicios();
    const [filas, { ids: vigentes }] = await Promise.all([
      this.registro.recientes(ids),
      this.registro.vigentes(ids),
    ]);
    return filas.map((fila) => ({
      ...aCargaDto(
        { ...fila, periodo: periodoDe(fila) ?? null },
        { reintentaDesde: ['failed'], vigentes },
      ),
      // BTS también reintenta una publicada con descartes (p. ej. tras vincular códigos).
      reintentable:
        fila.estado === 'failed' ||
        (fila.estado === 'completed' && fila.filasDescartadas > 0),
    }));
  }

  /** BTS es pública y su carga manual no depende de ningún servicio pausado. */
  async estado(): Promise<EstadoFuenteDto> {
    const [cargas, { periodos }] = await Promise.all([
      this.cargas(),
      this.ejecuciones
        .idsServicios()
        .then((ids) => this.registro.vigentes(ids)),
    ]);
    return {
      credencial: null,
      pausado: false,
      parcial: false,
      esperaCuotaMs: null,
      ultimaCarga: cargas[0] ?? null,
      ultimoPeriodo: periodos.at(-1) ?? null,
    };
  }
}
