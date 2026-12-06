import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  ConsultaRutasAdminDto,
  CrearOfertaRutaDto,
  CrearRutaDto,
  EditarOfertaRutaDto,
  EditarRutaDto,
} from './dto/administrar-ruta.dto.js';
import type { ConsultaRutaDirectaDto } from './dto/consulta-ruta-directa.dto.js';
import type { ExplorarRutasDto } from './dto/explorar-rutas.dto.js';
import type { RutasGlobalesDto } from './dto/rutas-globales.dto.js';
import { ExploracionRutas } from './exploracion-rutas.js';
import type { FiltroRiesgo } from './riesgo-rutas.repository.js';
import { RutasAdminRepository } from './rutas-admin.repository.js';

export type { DeckGlArcRoute, GlobalConnection } from './exploracion-rutas.js';
export type { FiltroRiesgo } from './riesgo-rutas.repository.js';

/** Punto de entrada de las rutas: lectura pública (exploración) y administración del catálogo. */
@Injectable()
export class RutasService {
  constructor(
    private readonly exploracion: ExploracionRutas,
    private readonly admin: RutasAdminRepository,
  ) {}

  globales(dto: RutasGlobalesDto, riesgo?: FiltroRiesgo) {
    return this.exploracion.globales(dto, riesgo);
  }

  explorar(dto: ExplorarRutasDto, riesgo?: FiltroRiesgo) {
    return this.exploracion.explorar(dto, riesgo);
  }

  buscarDirecta(dto: ConsultaRutaDirectaDto) {
    return this.exploracion.buscarDirecta(dto);
  }

  async listarAdmin(consulta: ConsultaRutasAdminDto) {
    const { datos, total } = await this.admin.listar(consulta);
    return { datos, total, pagina: consulta.pagina, limite: consulta.limite };
  }

  async detalleAdmin(id: string) {
    const registro = await this.admin.buscar(id);
    if (!registro) throw new NotFoundException('La ruta no existe');
    return registro;
  }

  crearAdmin(datos: CrearRutaDto) {
    return this.admin.crear(datos);
  }

  editarAdmin(id: string, datos: EditarRutaDto) {
    return this.admin.editar(id, datos);
  }

  archivarAdmin(id: string) {
    return this.admin.archivar(id);
  }

  crearOferta(rutaId: string, datos: CrearOfertaRutaDto) {
    return this.admin.crearOferta(rutaId, datos);
  }

  editarOferta(rutaId: string, id: string, datos: EditarOfertaRutaDto) {
    return this.admin.editarOferta({ rutaId, id }, datos);
  }

  archivarOferta(rutaId: string, id: string) {
    return this.admin.archivarOferta(rutaId, id);
  }
}
