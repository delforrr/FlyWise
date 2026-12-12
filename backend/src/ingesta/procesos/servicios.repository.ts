import { Injectable } from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { ahoraUtc } from '../../infraestructura/postgres/timestamp.js';
import { admitirDisparo } from '../servicios/admision-operaciones.js';
import { serviciosDe } from '../servicios/servicios.js';
import type { Proveedor } from '../aplicacion/configuracion-proceso.js';
import { CATALOG_TARGETS } from './dto/proceso.dto.js';
import { slugDeNombre, slugLibre } from '../aplicacion/slug-servicio.js';

const MAX_SERVICIOS_LISTADOS = 1000;
/** Intentos de alta cuando otra alta simultánea toma el mismo slug. */
const INTENTOS_SLUG = 3;
const DISPAROS_OMITIDOS_RECIENTES = 20;
/** Tamaño de página al recorrer los servicios programables. */
const PAGINA_SERVICIOS = 100;
export const ENTIDAD_OPERACIONES = 'otp_metrics' as const;
const operacion = { entidadDestino: ENTIDAD_OPERACIONES, archivadoEn: null };

type Servicios = PrismaService['models']['Servicio'];
type Admision = Parameters<typeof admitirDisparo>[1];
type DatosNuevos = Parameters<Servicios['create']>[0];
/** Colección de un servicio por id; de ella se deriva el tipo de los cambios que acepta `update`. */
const porId = (servicios: Servicios, id: string) => servicios.where({ id });
type Cambios = Parameters<ReturnType<typeof porId>['update']>[0];

type EntidadDestino =
  (typeof CATALOG_TARGETS)[number] | typeof ENTIDAD_OPERACIONES;

/** Persistencia de los servicios: los de catálogo, los de operaciones y los de sistema. */
@Injectable()
export class ServiciosRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Catálogos ---------------------------------------------------------------------

  /** Servicios de catálogo no archivados. */
  private get catalogos() {
    return this.prisma.models.Servicio.where({ archivadoEn: null }).where(
      (servicio) => servicio.entidadDestino.in([...CATALOG_TARGETS]),
    );
  }

  async listarCatalogos() {
    return await this.catalogos
      .orderBy((p) => p.creadoEn.desc())
      .limit(MAX_SERVICIOS_LISTADOS)
      .all();
  }

  buscarCatalogo(id: string) {
    return this.catalogos.where({ id }).first();
  }

  /** Crea el servicio con el primer slug libre derivado de su nombre. */
  async crear(datos: Omit<DatosNuevos, 'slug'>) {
    const base = slugDeNombre(datos.nombre);
    for (let intento = 1; ; intento += 1) {
      const slug = slugLibre(base, await this.slugsQueEmpiezanCon(base));
      try {
        return await this.prisma.models.Servicio.create({ ...datos, slug });
      } catch (error) {
        if (intento >= INTENTOS_SLUG || !esSlugRepetido(error)) throw error;
      }
    }
  }

  private async slugsQueEmpiezanCon(base: string) {
    // La base solo tiene [a-z0-9-]: no contiene comodines de LIKE.
    const filas = await this.prisma.models.Servicio.where((servicio) =>
      servicio.slug.like(`${base}%`),
    )
      .select('slug')
      .all();
    return new Set(filas.map(({ slug }) => slug));
  }

  /** Actualiza un servicio de catálogo no archivado; null si no existe. */
  actualizarCatalogo(id: string, cambios: Cambios) {
    return this.prisma.models.Servicio.where({
      id,
      archivadoEn: null,
    }).update(cambios);
  }

  /** Archiva y pausa el servicio; null si no existe. */
  archivar(id: string) {
    return porId(this.prisma.models.Servicio, id).update({
      archivadoEn: ahoraUtc(),
      pausado: true,
    });
  }

  /** Id y destino de todos los servicios de catálogo, archivados incluidos. */
  async idsYDestinosDeCatalogos() {
    return await this.prisma.models.Servicio.where((servicio) =>
      servicio.entidadDestino.in([...CATALOG_TARGETS]),
    )
      .select('id', 'entidadDestino')
      .all();
  }

  // ----- Operaciones -------------------------------------------------------------------

  async listarOperaciones() {
    return await this.prisma.models.Servicio.where(operacion)
      .orderBy((p) => p.creadoEn.desc())
      .limit(MAX_SERVICIOS_LISTADOS)
      .all();
  }

  buscarOperacion(id: string) {
    return this.prisma.models.Servicio.first({ id, ...operacion });
  }

  /** Actualiza un servicio de operaciones no archivado; null si no existe. */
  actualizarOperacion(id: string, cambios: Cambios) {
    return this.prisma.models.Servicio.where({ id, ...operacion }).update(
      cambios,
    );
  }

  archivarOperacion(id: string) {
    return this.actualizarOperacion(id, {
      pausado: true,
      archivadoEn: ahoraUtc(),
    });
  }

  // ----- Disparos programados ---------------------------------------------------------

  /** Abre la transacción de admisión; false si el disparo ya se atendió o quedó omitido. */
  admitirDisparo(admision: Admision, periodo: string) {
    return this.prisma.db.transaction((tx) =>
      admitirDisparo(tx, admision, periodo),
    );
  }

  /** Disparos que no se ejecutaron porque había otra ejecución activa, del más reciente al más antiguo. */
  async disparosOmitidos(servicioId: string) {
    return await this.prisma.models.Ejecucion.where({
      servicioId,
      estado: 'omitted',
    })
      .orderBy([(fila) => fila.creadoEn.desc(), (fila) => fila.id.desc()])
      .limit(DISPAROS_OMITIDOS_RECIENTES)
      .all();
  }

  // ----- Comunes -----------------------------------------------------------------------

  buscar(id: string) {
    return this.prisma.models.Servicio.first({ id });
  }

  /** Ids de los servicios de un proveedor. */
  idsDe(proveedor: Proveedor) {
    return serviciosDe(this.prisma.db, proveedor);
  }

  /** Siembra los servicios de sistema sin pisar lo que el administrador cambió. */
  sembrar(servicios: DatosNuevos[]) {
    return this.prisma.models.Servicio.createAndCount(servicios, {
      onConflict: 'skip',
    });
  }

  /** Página de ids de servicios de esas entidades, posteriores a `cursor`. */
  async idsDeEntidadesDesde(
    entidades: readonly EntidadDestino[],
    cursor: string,
  ) {
    const filas = await this.prisma.models.Servicio.where((row) =>
      and(row.id.gt(cursor), row.entidadDestino.in([...entidades])),
    )
      .select('id')
      .orderBy((row) => row.id.asc())
      .limit(PAGINA_SERVICIOS)
      .all();
    return {
      ids: filas.map(({ id }) => id),
      hayMas: filas.length === PAGINA_SERVICIOS,
    };
  }

  /**
   * Abre la transacción, bloquea la fila del servicio y calcula con ella; el cálculo no debe
   * hacer I/O externa para no sostener el bloqueo.
   */
  conFilaBloqueada<T>(
    id: string,
    calcular: (fila: Awaited<ReturnType<Servicios['first']>>) => T,
  ): Promise<T> {
    return this.prisma.db.transaction(async (tx) =>
      calcular(await tx.orm.public.Servicio.where({ id }).forUpdate().first()),
    );
  }
}

function esSlugRepetido(error: unknown) {
  return (
    error instanceof Error &&
    'sqlState' in error &&
    error.sqlState === '23505' &&
    String(error.message).includes('servicios_slug_key')
  );
}
