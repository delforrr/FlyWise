import type { CreateInput } from '@prisma/orm-postgres/orm-client';
import type { Contract } from '../../src/infraestructura/postgres/generated/contract.d.js';
import type {
  Database,
  Transaction,
} from '../../src/infraestructura/postgres/db.js';
import { SERVICIOS_CATALOGO } from '../../src/proveedores/catalogos/servicios-catalogo.js';
import { SERVICIO_OAG } from '../../src/proveedores/oag/servicio-oag.js';

const SERVICIOS_SISTEMA = [...SERVICIOS_CATALOGO, SERVICIO_OAG];
import {
  SERVICIO_ANAC_ID,
  SERVICIO_BTS_ID,
  SERVICIOS_EUROCONTROL,
} from '../../src/ingesta/servicios/servicios.constants.js';

type Db = Database | Transaction;
type ServicioFixture = CreateInput<Contract, 'Servicio', 'public'> & {
  id: string;
};

const sistema = (entidadDestino: string, proveedor: string) => {
  const servicio = SERVICIOS_SISTEMA.find(
    (s) => s.entidadDestino === entidadDestino && s.proveedor === proveedor,
  );
  if (!servicio) throw new Error(`Sin servicio de sistema ${entidadDestino}`);
  return servicio as ServicioFixture;
};
const propio = (
  id: string,
  nombre: string,
  slug: string,
  proveedor: 'BTS' | 'ANAC' | 'EUROCONTROL',
  entidadDestino: 'otp_metrics' | 'actividad' | 'indicadores',
): ServicioFixture => ({
  id,
  nombre,
  slug,
  proveedor,
  entidadDestino,
  esSistema: true,
  configuracion: { conexion: {}, mapeoEsquema: [] },
});

/**
 * Servicio dueño de las ejecuciones de prueba, por la clave que antes era la
 * columna `fuente` (proveedor o dataset de catálogo).
 */
const SERVICIOS: Record<string, () => ServicioFixture> = {
  OAG: () => sistema('otp_metrics', 'OAG'),
  paises: () => sistema('paises', 'OurAirports'),
  aeropuertos: () => sistema('aeropuertos', 'OurAirports'),
  aerolineas: () => sistema('aerolineas', 'OpenFlights'),
  rutas: () => sistema('rutas', 'OpenFlights'),
  BTS: () =>
    propio(
      SERVICIO_BTS_ID,
      'BTS: On-Time Performance',
      'bts',
      'BTS',
      'otp_metrics',
    ),
  ANAC: () =>
    propio(
      SERVICIO_ANAC_ID,
      'ANAC: actividad aeroportuaria',
      'anac',
      'ANAC',
      'actividad',
    ),
  'EUROCONTROL:network': () =>
    propio(
      SERVICIOS_EUROCONTROL.network,
      'EUROCONTROL: network',
      'eurocontrol-network',
      'EUROCONTROL',
      'indicadores',
    ),
  'EUROCONTROL:stakeholder': () =>
    propio(
      SERVICIOS_EUROCONTROL.stakeholder,
      'EUROCONTROL: stakeholder',
      'eurocontrol-stakeholder',
      'EUROCONTROL',
      'indicadores',
    ),
};

/** Asegura el servicio de la clave y devuelve su id (idempotente). */
export async function servicioFixture(db: Db, clave: string) {
  const crear = SERVICIOS[clave];
  if (!crear) throw new Error(`Servicio de prueba desconocido: ${clave}`);
  const servicio = crear();
  await db.orm.public.Servicio.createAndCount([servicio], {
    onConflict: 'skip',
  });
  return servicio.id;
}

/** Asegura un país por nombre y devuelve su id. */
export async function paisFixture(db: Db, nombre = 'Argentina') {
  await db.orm.public.Pais.createAndCount([{ nombre }], { onConflict: 'skip' });
  const pais = await db.orm.public.Pais.select('id').firstOrThrow({ nombre });
  return pais.id;
}

type AeropuertoFixture = Omit<
  CreateInput<Contract, 'Aeropuerto', 'public'>,
  'paisId'
> & { paisId?: string; nombrePais?: string };

/** Crea un aeropuerto con su país normalizado (por id o nombre). */
export async function crearAeropuertoFixture(
  db: Db,
  { nombrePais, paisId, ...datos }: AeropuertoFixture,
) {
  return db.orm.public.Aeropuerto.create({
    ...datos,
    paisId: paisId ?? (await paisFixture(db, nombrePais)),
  });
}
