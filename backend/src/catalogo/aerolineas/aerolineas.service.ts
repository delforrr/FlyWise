import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ConsultaCatalogoDto } from '../../common/dto/consulta-catalogo.dto.js';
import { AerolineasRepository } from './aerolineas.repository.js';
import type {
  CrearAerolineaDto,
  EditarAerolineaDto,
} from './dto/administrar-aerolinea.dto.js';
import type { ConsultaAerolineasDto } from './dto/consulta-aerolineas.dto.js';

@Injectable()
export class AerolineasService {
  constructor(private readonly repository: AerolineasRepository) {}

  async listar(consulta: ConsultaAerolineasDto) {
    const { page = 1, limit = 20 } = consulta;
    const { datos, total } = await this.repository.listar(consulta);
    // Mismo envelope que el resto de los listados paginados.
    return { datos, total, pagina: page, limite: limit };
  }

  async buscarPorCodigo(code: string) {
    const upperCode = code.trim().toUpperCase();
    const aerolineas = await this.repository.buscarVigentesPorCodigo(upperCode);
    if (aerolineas.length > 1)
      throw new ConflictException(
        'Código ambiguo; seleccione la entidad por su identidad interna',
      );
    const [aerolinea] = aerolineas;
    if (!aerolinea)
      throw new NotFoundException(
        `Aerolínea con código ${upperCode} no encontrada`,
      );
    return aerolinea;
  }

  async listarAdmin(consulta: ConsultaCatalogoDto) {
    const { datos, total } = await this.repository.listarConPais(consulta);
    return { datos, total, pagina: consulta.pagina, limite: consulta.limite };
  }

  async detalleAdmin(id: string) {
    const registro = await this.repository.buscarConPais(id);
    if (!registro) throw new NotFoundException('La aerolínea no existe');
    return registro;
  }

  crearAdmin(datos: CrearAerolineaDto) {
    return this.repository.crear(datos);
  }

  editarAdmin(id: string, datos: EditarAerolineaDto) {
    return this.repository.editar(id, datos);
  }

  archivarAdmin(id: string) {
    return this.repository.archivar(id);
  }
}
