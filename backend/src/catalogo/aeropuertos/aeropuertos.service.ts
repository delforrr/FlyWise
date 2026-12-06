import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ConsultaCatalogoDto } from '../../common/dto/consulta-catalogo.dto.js';
import { sumarCantidadesRutas } from '../compartido/cantidades-rutas.js';
import { withCountryCode } from './aeropuerto-api.js';
import { AeropuertosEscrituraRepository } from './aeropuertos-escritura.repository.js';
import { AeropuertosRepository } from './aeropuertos.repository.js';
import type { AeropuertosCercanosDto } from './dto/aeropuertos-cercanos.dto.js';
import type {
  CrearAeropuertoDto,
  EditarAeropuertoDto,
} from './dto/administrar-aeropuerto.dto.js';
import type { BuscarAeropuertosDto } from './dto/buscar-aeropuertos.dto.js';
import type { CatalogoAeropuertosDto } from './dto/catalogo-aeropuertos.dto.js';

/** Más rutas primero; a igual cantidad, por nombre e identificador. */
function ordenarPorRutas<
  T extends {
    id: string;
    nombre: string;
    rutasOrigen: number;
    rutasDestino: number;
  },
>(filas: T[]) {
  return filas
    .map(sumarCantidadesRutas)
    .sort(
      (a, b) =>
        b.cantidadRutas - a.cantidadRutas ||
        a.nombre.localeCompare(b.nombre) ||
        a.id.localeCompare(b.id),
    );
}

@Injectable()
export class AeropuertosService {
  constructor(
    private readonly repository: AeropuertosRepository,
    private readonly escritura: AeropuertosEscrituraRepository,
  ) {}

  catalogo(dto: CatalogoAeropuertosDto) {
    return this.repository.catalogo(dto);
  }

  async buscar(searchDto: BuscarAeropuertosDto) {
    const term = searchDto.q.trim();
    const limit = searchDto.limit ?? 20;
    const upperTerm = term.toUpperCase();
    const code = /^[A-Z0-9]{3,4}$/.test(upperTerm) ? upperTerm : null;
    const matches = await this.buscarCoincidencias(term, limit, code);
    return this.repository.conCantidades(matches);
  }

  /**
   * Primero los códigos exactos y luego los nombres; en cada grupo, el aeropuerto con
   * más rutas. Ordenar con ese conteo en SQL lo recalcula por fila candidata, así que
   * se cuenta en la misma consulta que filtra y se ordena aquí; solo los elegidos
   * cargan su detalle.
   */
  private async buscarCoincidencias(
    term: string,
    limit: number,
    code: string | null,
  ) {
    const exact = code
      ? ordenarPorRutas(await this.repository.candidatasPorCodigo(code)).slice(
          0,
          limit,
        )
      : [];
    let elegidos = exact;
    if (exact.length < limit) {
      const byName = ordenarPorRutas(
        await this.repository.candidatasPorNombre(term),
      );
      const exactIds = new Set(exact.map(({ id }) => id));
      elegidos = [
        ...exact,
        ...byName.filter(({ id }) => !exactIds.has(id)),
      ].slice(0, limit);
    }
    if (!elegidos.length) return [];
    const posicion = new Map(elegidos.map(({ id }, indice) => [id, indice]));
    const filas = await this.repository.detalleDe(elegidos.map(({ id }) => id));
    return filas
      .sort((a, b) => (posicion.get(a.id) ?? 0) - (posicion.get(b.id) ?? 0))
      .map(withCountryCode);
  }

  cercanos(nearbyDto: AeropuertosCercanosDto) {
    return this.repository.cercanos(nearbyDto);
  }

  async buscarPorCodigo(code: string) {
    const upperCode = code.trim().toUpperCase();
    const aeropuertos =
      await this.repository.buscarVigentesPorCodigo(upperCode);
    if (aeropuertos.length > 1)
      throw new ConflictException(
        'Código ambiguo; seleccione la entidad por su identidad interna',
      );
    const [airport] = aeropuertos;

    if (!airport) {
      throw new NotFoundException(
        `Aeropuerto con código ${upperCode} no encontrado`,
      );
    }

    const [origen, ...destinos] = await this.repository.conCantidades([
      withCountryCode(airport),
      ...airport.rutasOrigen.map((ruta) => ruta.destino),
    ]);
    return {
      ...origen,
      rutasOrigen: airport.rutasOrigen.map((ruta, i) => ({
        ...ruta,
        destino: destinos[i],
      })),
    };
  }

  async listarAdmin(consulta: ConsultaCatalogoDto) {
    const { datos, total } =
      await this.repository.listarConCantidades(consulta);
    return {
      datos: datos.map((fila) => withCountryCode(sumarCantidadesRutas(fila))),
      total,
      pagina: consulta.pagina,
      limite: consulta.limite,
    };
  }

  async detalleAdmin(id: string) {
    const registro = await this.repository.buscarConCantidades(id);
    if (!registro) throw new NotFoundException('El aeropuerto no existe');
    return withCountryCode(sumarCantidadesRutas(registro));
  }

  crearAdmin(datos: CrearAeropuertoDto) {
    return this.escritura.crear(datos);
  }

  editarAdmin(id: string, datos: EditarAeropuertoDto) {
    return this.escritura.editar(id, datos);
  }

  archivarAdmin(id: string) {
    return this.escritura.archivar(id);
  }
}
