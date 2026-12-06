import { Injectable, NotFoundException } from '@nestjs/common';
import type { ConsultaCatalogoDto } from '../../common/dto/consulta-catalogo.dto.js';
import { sumarCantidadesRutas } from '../compartido/cantidades-rutas.js';
import { countryContinent } from '../dominio/continentes.js';
import { PaisesRepository } from './paises.repository.js';

@Injectable()
export class PaisesService {
  constructor(private readonly repository: PaisesRepository) {}

  async listar() {
    const paises = await this.repository.listar();
    return paises.map((pais) => ({
      ...pais,
      continent: countryContinent(pais.codigoIso),
    }));
  }

  /** Lectura administrativa paginada; cuenta aeropuertos y aerolíneas vigentes de cada país. */
  async listarAdmin(consulta: ConsultaCatalogoDto) {
    const { datos, total } = await this.repository.listarConConteos(consulta);
    return {
      datos: datos.map(({ aeropuertos, aerolineas, ...pais }) => ({
        ...pais,
        cantidadAeropuertos: aeropuertos,
        cantidadAerolineas: aerolineas,
      })),
      total,
      pagina: consulta.pagina,
      limite: consulta.limite,
    };
  }

  async buscarPorNombre(nombre: string) {
    const pais = await this.repository.buscarPorNombre(nombre);
    if (!pais) throw new NotFoundException(`País "${nombre}" no encontrado`);
    // El conteo se calcula junto con el filtro y se ordena aquí: en SQL se recalcularía por fila.
    const aeropuertos = (await this.repository.aeropuertosVigentes(pais.id))
      .map(sumarCantidadesRutas)
      .sort((a, b) => b.cantidadRutas - a.cantidadRutas)
      .slice(0, 50);
    return { ...pais, aeropuertos };
  }
}
