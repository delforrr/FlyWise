import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EstadoEjecucion } from '../../ingesta/aplicacion/ciclo-ejecucion.js';
import {
  aerolineasDeCarga,
  esProgresoTramos,
  estimarCargaOag,
} from './aplicacion/seguimiento-oag.js';
import { ColaOag } from './cola-oag.service.js';
import {
  ConsumoOagService,
  intervaloMinimoOag,
} from './consumo-oag.service.js';
import { ConsultasOagRepository } from './infraestructura/consultas-oag.repository.js';
import { ListadoOag } from './listado-oag.service.js';

const EN_CURSO: readonly EstadoEjecucion[] = ['pending', 'running'];

/** Informe por tramo de una ejecución: en vivo desde BullMQ o, al terminar, desde la base. */
@Injectable()
export class LecturaProgresoOag {
  constructor(
    private readonly cola: ColaOag,
    private readonly consultas: ConsultasOagRepository,
  ) {}

  async leer(ejecucionId: string, enCurso: boolean) {
    if (enCurso) {
      const trabajo = await this.cola.queue.getJob(ejecucionId);
      if (esProgresoTramos(trabajo?.progress)) return trabajo.progress;
    }
    const resultado = await this.consultas.resultado(ejecucionId);
    return esProgresoTramos(resultado) ? resultado : null;
  }
}

/** Panel de la carga mensual: cuota del mes, estado por tramo, aerolíneas y tiempo restante. */
@Injectable()
export class SeguimientoOagService {
  constructor(
    private readonly consumo: ConsumoOagService,
    private readonly listado: ListadoOag,
    private readonly lectura: LecturaProgresoOag,
    private readonly entorno: ConfigService,
  ) {}

  async leer() {
    const [consumo, cargas] = await Promise.all([
      this.consumo.leer(),
      this.listado.listar(),
    ]);
    const carga = cargas[0] ?? null;
    const enCurso = !!carga && EN_CURSO.includes(carga.estado);
    const progreso = carga ? await this.lectura.leer(carga.id, enCurso) : null;
    return {
      consumo,
      carga,
      progreso,
      aerolineas: progreso ? aerolineasDeCarga(progreso.tramos) : [],
      estimacion:
        enCurso && progreso
          ? estimarCargaOag(
              progreso,
              consumo.restantes,
              intervaloMinimoOag(this.entorno),
            )
          : null,
    };
  }
}
