import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { EjecucionesBtsRepository } from './infraestructura/ejecuciones-bts.repository.js';
import { IdentidadesBtsRepository } from './infraestructura/identidades-bts.repository.js';
import type { ConsultaBtsDto, CorrespondenciaBtsDto } from './dto/bts.dto.js';

/** Lecturas de BTS para el administrador: meses publicados y correspondencias pendientes. */
@Injectable()
export class ConsultasBts {
  constructor(
    private readonly identidades: IdentidadesBtsRepository,
    private readonly ejecuciones: EjecucionesBtsRepository,
  ) {}

  /** Meses BTS publicados: la publicación vigente de cada período. */
  async cobertura() {
    const filas = await this.ejecuciones.publicacionesRecientes();
    return filas.flatMap(({ periodo, ejecucionId, publicadoEn, ejecucion }) =>
      ejecucion
        ? [
            {
              periodo,
              ejecucionId,
              filas: ejecucion.filasProcesadas,
              publicadoEn: publicadoEn.replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1'),
              descartadas: ejecucion.filasDescartadas,
            },
          ]
        : [],
    );
  }

  async pendientes(dto: ConsultaBtsDto) {
    const { filas, total } = await this.identidades.pendientes(dto);
    return {
      datos: filas.map(conCodigo),
      total,
      pagina: dto.pagina,
      limite: dto.limite,
    };
  }

  async resolver(dto: CorrespondenciaBtsDto) {
    const resultado = await this.identidades.resolver(dto);
    if (resultado === 'entidad-invalida')
      throw new BadRequestException('Entidad inexistente o archivada');
    if (resultado === 'conflicto')
      throw new ConflictException(
        'Correspondencia inexistente, ya resuelta o aeropuerto vinculado a otra identidad BTS',
      );
    return { resuelto: true };
  }
}

/** Identidad BTS pendiente con el código informado en su observación. */
function conCodigo(fila: { identificador: string; observacion: unknown }) {
  const { observacion } = fila;
  const codigo =
    observacion && typeof observacion === 'object' && 'codigo' in observacion
      ? observacion.codigo
      : null;
  return {
    identificador: fila.identificador,
    codigo: typeof codigo === 'string' ? codigo : '',
  };
}
