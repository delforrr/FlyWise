import { Inject, Injectable } from '@nestjs/common';
import {
  EstadisticasRepository,
  type AlmacenamientoSistema,
  type AporteFuente,
  type TotalesSistema,
  type UltimaEjecucionFuente,
} from './estadisticas.repository.js';
import { resumirLatencias, type ResumenLatencia } from './percentiles.js';

/** Token del puerto de lectura de las muestras de latencia. */
export const LECTURA_LATENCIAS = Symbol('LECTURA_LATENCIAS');

export interface LecturaLatencias {
  /** Muestras en milisegundos por clave `MÉTODO /ruta/:plantilla`. */
  leerMuestras(): Promise<Record<string, number[]>>;
}

/** Fuentes que el sistema reconoce (enum `Proveedor` del contrato), en orden de presentación. */
export const PROVEEDORES = [
  'BTS',
  'OAG',
  'ANAC_BRASIL',
  'ANAC',
  'EUROCONTROL',
  'OurAirports',
  'OpenFlights',
  'Personalizado',
] as const;

export interface DesgloseFuente extends AporteFuente {
  ultimaEjecucion: Omit<UltimaEjecucionFuente, 'proveedor'> | null;
}

export interface LatenciaEndpoint extends ResumenLatencia {
  endpoint: string;
}

export interface EstadisticasSistema {
  generadoEn: string;
  totales: TotalesSistema;
  /** null si PostgreSQL no informó tamaños (permisos); el resto sigue siendo útil. */
  almacenamiento: AlmacenamientoSistema | null;
  fuentes: DesgloseFuente[];
  latencias: LatenciaEndpoint[];
}

@Injectable()
export class EstadisticasService {
  constructor(
    private readonly repository: EstadisticasRepository,
    @Inject(LECTURA_LATENCIAS) private readonly latencias: LecturaLatencias,
  ) {}

  async estadisticas(): Promise<EstadisticasSistema> {
    const [totales, almacenamiento, aportes, ultimas, muestras] =
      await Promise.all([
        this.repository.totales(),
        this.repository.almacenamiento().catch(() => null),
        this.repository.aportes(),
        this.repository.ultimasEjecuciones(),
        // Sin Redis no hay latencias, pero el resto de las cifras siguen siendo útiles.
        this.latencias.leerMuestras().catch(() => ({})),
      ]);
    return {
      generadoEn: new Date().toISOString(),
      totales,
      almacenamiento,
      fuentes: desglosarFuentes(aportes, ultimas),
      latencias: resumirPorEndpoint(muestras),
    };
  }
}

export function desglosarFuentes(
  aportes: AporteFuente[],
  ultimas: UltimaEjecucionFuente[],
): DesgloseFuente[] {
  return PROVEEDORES.map((proveedor) => {
    const aporte = aportes.find((a) => a.proveedor === proveedor);
    const ultima = ultimas.find((u) => u.proveedor === proveedor);
    return {
      proveedor,
      registros: aporte?.registros ?? 0,
      publicaciones: aporte?.publicaciones ?? 0,
      ultimoPeriodo: aporte?.ultimoPeriodo ?? null,
      ultimaPublicacion: aporte?.ultimaPublicacion ?? null,
      ultimaEjecucion: ultima
        ? {
            ejecucionId: ultima.ejecucionId,
            estado: ultima.estado,
            creadoEn: ultima.creadoEn,
            finalizadoEn: ultima.finalizadoEn,
          }
        : null,
    };
  });
}

/** Resumen por endpoint, del más lento (p95) al más rápido. */
export function resumirPorEndpoint(
  muestras: Record<string, number[]>,
): LatenciaEndpoint[] {
  return Object.entries(muestras)
    .map(([endpoint, valores]) => ({ endpoint, ...resumirLatencias(valores) }))
    .filter(({ muestras: n }) => n > 0)
    .sort((a, b) => b.p95 - a.p95 || a.endpoint.localeCompare(b.endpoint));
}
