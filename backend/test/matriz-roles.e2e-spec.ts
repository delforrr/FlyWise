import { RequestMethod, type INestApplication } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import {
  DiscoveryModule,
  DiscoveryService,
  MetadataScanner,
  Reflector,
} from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { crearValidationPipe } from '../src/common/validacion/validation-pipe.js';
import { FiltroExcepcionesHttp } from '../src/common/filtros/http-exception.filter.js';
import { UsuariosService } from '../src/acceso/usuarios/usuarios.service.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { ROLES_KEY } from '../src/common/seguridad/roles.decorator.js';
import { type Rol } from '../src/common/seguridad/rol.js';

type Metodo = 'get' | 'post' | 'patch' | 'delete';
type Paso = [Metodo, string, object?];
type Cuerpo<T> = { body: T };
type Ruta = { metodo: Metodo; url: string; roles: Rol[] | undefined };

const METODOS: Partial<Record<RequestMethod, Metodo>> = {
  [RequestMethod.GET]: 'get',
  [RequestMethod.POST]: 'post',
  [RequestMethod.PATCH]: 'patch',
  [RequestMethod.DELETE]: 'delete',
};

/** Enumera cada handler registrado con su ruta concreta y los roles que declara. */
function rutasRegistradas(
  discovery: DiscoveryService,
  scanner: MetadataScanner,
  reflector: Reflector,
): Ruta[] {
  const rutas: Ruta[] = [];
  for (const { instance, metatype } of discovery.getControllers()) {
    if (!instance || !metatype) continue;
    const base = String(reflector.get<string>(PATH_METADATA, metatype) ?? '');
    const prototipo = Object.getPrototypeOf(instance) as object;
    for (const nombre of scanner.getAllMethodNames(prototipo)) {
      const handler = (prototipo as Record<string, () => unknown>)[nombre];
      const ruta = reflector.get<string | undefined>(PATH_METADATA, handler);
      const metodo =
        METODOS[reflector.get<RequestMethod>(METHOD_METADATA, handler)];
      if (ruta === undefined || !metodo) continue;
      const url = `/${base}/${ruta}`
        .replace(/\/+/g, '/')
        .replace(/\/$/, '')
        .replace(/:[A-Za-z]+/g, randomUUID());
      rutas.push({
        metodo,
        url: url || '/',
        roles: reflector.getAllAndOverride<Rol[] | undefined>(ROLES_KEY, [
          handler,
          metatype,
        ]),
      });
    }
  }
  return rutas;
}

// Recorre la matriz rol × acción con login real, JWT, RolesGuard y PostgreSQL.
// Corre contra la base indicada en FLYWISE_TEST_DATABASE_URL y borra sus fixtures al terminar.
describe('Matriz de permisos de administración (HTTP de punta a punta)', () => {
  let app: INestApplication<App>;
  let usuarios: UsuariosService;
  let prisma: PrismaService;
  let rutas: Ruta[] = [];
  const marca = randomUUID().slice(0, 8);
  const clave = 'contrasena-fixture';
  const tokens: Record<'ADMIN' | 'OPERATOR', string> = {
    ADMIN: '',
    OPERATOR: '',
  };
  const ids = {
    admin: '',
    operador: '',
    pais: '',
    origen: '',
    destino: '',
  };
  // Filas creadas por HTTP que afterAll debe borrar, en orden de dependencia.
  const creados = {
    ofertas: [] as string[],
    rutas: [] as string[],
    aerolineas: [] as string[],
    usuarios: [] as string[],
  };

  beforeAll(async () => {
    const url = process.env.FLYWISE_TEST_DATABASE_URL;
    if (!url)
      throw new Error(
        'FLYWISE_TEST_DATABASE_URL debe indicar la base de la prueba: crea usuarios y catálogos y los borra al terminar.',
      );
    // AppModule abre su propia conexión con DATABASE_URL: se redirige a la base de la prueba.
    process.env.DATABASE_URL = url;
    const { AppModule } = await import('../src/app.module.js');
    const module = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    }).compile();
    rutas = rutasRegistradas(
      module.get(DiscoveryService),
      module.get(MetadataScanner),
      module.get(Reflector),
    );
    app = module.createNestApplication();
    app.useGlobalPipes(crearValidationPipe());
    app.useGlobalFilters(new FiltroExcepcionesHttp());
    await app.init();
    usuarios = module.get(UsuariosService);
    prisma = module.get(PrismaService);

    for (const rol of ['ADMIN', 'OPERATOR'] as const) {
      const correo = `${rol.toLowerCase()}-${marca}@example.test`;
      const creado = await usuarios.crear({
        correo,
        password: clave,
        rol,
      });
      ids[rol === 'ADMIN' ? 'admin' : 'operador'] = creado.id;
      const sesion = (await request(app.getHttpServer())
        .post('/autenticacion/iniciar-sesion')
        .send({ correo, password: clave })
        .expect(200)) as Cuerpo<{ accessToken: string }>;
      tokens[rol] = sesion.body.accessToken;
    }
    const pais = await prisma.models.Pais.create({
      nombre: `País fixture ${marca}`,
      codigoIso: null,
    });
    ids.pais = pais.id;
    for (const extremo of ['origen', 'destino'] as const) {
      const aeropuerto = await prisma.models.Aeropuerto.create({
        nombre: `${extremo} ${marca}`,
        paisId: pais.id,
        latitud: 0,
        longitud: extremo === 'origen' ? 0 : 1,
        ubicacion: ubicacionAeropuerto(0, extremo === 'origen' ? 0 : 1),
      });
      ids[extremo] = aeropuerto.id;
    }
  }, 30000);

  // Ninguna cuenta con la clave del fixture debe quedar en la base: se borran
  // primero y aunque falle la limpieza de los catálogos.
  afterAll(async () => {
    try {
      if (!prisma) return;
      const db = prisma.models;
      for (const id of [ids.admin, ids.operador, ...creados.usuarios].filter(
        Boolean,
      ))
        await db.Usuario.where({ id }).delete();
      for (const id of creados.ofertas)
        await db.OfertaRuta.where({ id }).delete();
      for (const id of creados.rutas) await db.Ruta.where({ id }).delete();
      for (const id of creados.aerolineas)
        await db.Aerolinea.where({ id }).delete();
      for (const id of [ids.origen, ids.destino].filter(Boolean))
        await db.Aeropuerto.where({ id }).delete();
      if (ids.pais) await db.Pais.where({ id: ids.pais }).delete();
    } finally {
      await app?.close();
    }
  });

  const api = (rol?: 'ADMIN' | 'OPERATOR') => {
    const llamar = (metodo: Metodo, url: string, cuerpo?: object) => {
      const pedido = request(app.getHttpServer())[metodo](url);
      if (rol) void pedido.set('Authorization', `Bearer ${tokens[rol]}`);
      return cuerpo ? pedido.send(cuerpo) : pedido;
    };
    return llamar;
  };

  const etl: Paso[] = [
    ['get', '/etl/procesos'],
    ['post', '/etl/procesos', {}],
    ['patch', `/etl/procesos/${randomUUID()}`, {}],
    ['post', `/etl/procesos/${randomUUID()}/ejecutar`, {}],
    ['get', '/etl/historial'],
    ['get', `/etl/procesos/${randomUUID()}/historial`],
    ['get', `/etl/ejecuciones/${randomUUID()}`],
    ['post', `/etl/ejecuciones/${randomUUID()}/reintentar`, {}],
    ['post', '/administracion/oag/ejecutar', {}],
    ['get', '/administracion/oag/ejecuciones'],
    ['get', '/administracion/oag/consumo'],
    ['get', '/administracion/oag/campania'],
    ['post', '/administracion/oag/campania'],
    ['get', '/administracion/oag/progreso'],
    ['post', '/administracion/oag/ejecuciones/no-uuid/detener'],
    ['get', '/administracion/bts/estado'],
    ['get', '/administracion/bts/cargas'],
    ['patch', '/administracion/oag/consumo', {}],
    ['post', `/administracion/oag/ejecuciones/${randomUUID()}/reintentar`],
    ['post', '/administracion/bts/ejecutar', {}],
    ['get', '/administracion/bts/ejecuciones'],
    ['post', '/administracion/actividad-anac/ejecutar', {}],
    ['patch', '/administracion/actividad-anac/configuracion', {}],
    ['get', '/administracion/actividad-anac/ejecuciones'],
    ['get', '/administracion/indicadores/eurocontrol/fuentes'],
    ['post', '/administracion/indicadores/eurocontrol/fuentes/x/ejecutar'],
    ['get', '/administracion/cargas-vuelos'],
    ['post', '/administracion/cargas-vuelos', {}],
    ['get', '/administracion/fuentes/identidades'],
    ['patch', '/administracion/fuentes/identidades/rechazar-todo', {}],
  ];
  const lecturaAdministrativa: Paso[] = [
    ['get', '/administracion/aeropuertos'],
    ['get', '/administracion/aerolineas'],
    ['get', '/administracion/rutas'],
    ['get', '/administracion/paises'],
    ['get', '/administracion/vuelos'],
  ];
  const gestionUsuarios = (id: string): Paso[] => [
    ['get', '/usuarios'],
    ['get', `/usuarios/${id}`],
    [
      'post',
      '/usuarios',
      { correo: `x-${marca}@example.test`, password: clave },
    ],
    ['patch', `/usuarios/${id}`, { correo: `y-${marca}@example.test` }],
    ['delete', `/usuarios/${id}`],
  ];
  const escrituraRetirada: Paso[] = [
    ['post', '/administracion/vuelos', {}],
    ['patch', `/administracion/vuelos/${randomUUID()}`, {}],
    ['post', `/administracion/vuelos/${randomUUID()}/archivar`, {}],
    ['get', `/administracion/vuelos/${randomUUID()}/historial`],
    ['get', '/administracion/metricas/rutas?periodo=2026-01'],
    ['post', '/metricas/rutas', {}],
    ['post', '/autenticacion/registrar', {}],
  ];

  it('toda ruta administrativa registrada declara roles; ETL, servicios y usuarios son solo ADMIN', () => {
    const administrativas = rutas.filter(({ url }) =>
      /^\/(administracion|usuarios|etl)(\/|$)/.test(url),
    );
    // Piso de cobertura: si el escaneo dejara de ver controladores, la prueba no pasa vacía.
    expect(administrativas.length).toBeGreaterThanOrEqual(77);
    expect(administrativas.filter((r) => !r.roles?.length)).toEqual([]);
    const deOperador =
      /^\/administracion\/(aeropuertos|aerolineas|rutas|paises|vuelos)(\/|$)/;
    for (const ruta of administrativas)
      expect([ruta.url, ruta.roles]).toEqual([
        ruta.url,
        deOperador.test(ruta.url) ? ['ADMIN', 'OPERATOR'] : ['ADMIN'],
      ]);
  });

  it('anónimo recibe 401 y OPERATOR 403 en cada ruta registrada que lo excluye', async () => {
    for (const { metodo, url, roles } of rutas) {
      if (!roles) continue;
      await api()(metodo, url, {}).expect(401);
      if (!roles.includes('OPERATOR'))
        await api('OPERATOR')(metodo, url, {}).expect(403);
    }
  }, 60000);

  it('anónimo: ve el mapa público y recibe 401 en toda la API administrativa', async () => {
    const anonimo = api();
    await anonimo('get', '/metricas/mapa/opciones').expect(200);
    await anonimo('get', '/metricas/resumen').expect(200);
    await anonimo(
      'get',
      `/rutas/explorar?origenId=${ids.origen}&destinoId=${ids.destino}`,
    ).expect(200);
    await anonimo('get', '/paises').expect(200);
    for (const [metodo, url, cuerpo] of [...lecturaAdministrativa, ...etl])
      await anonimo(metodo, url, cuerpo).expect(401);
  }, 30000);

  it('OPERATOR: recibe 403 en ETL, historial y usuarios, y lee operaciones y catálogos', async () => {
    const operador = api('OPERATOR');
    for (const [metodo, url, cuerpo] of [
      ...etl,
      ...gestionUsuarios(ids.operador),
    ])
      await operador(metodo, url, cuerpo).expect(403);
    for (const [metodo, url] of lecturaAdministrativa)
      await operador(metodo, url).expect(200);
    for (const [metodo, url, cuerpo] of escrituraRetirada)
      await operador(metodo, url, cuerpo).expect(404);
  }, 30000);

  it('OPERATOR: administra catálogos por ID, con errores por campo, y archivar conserva relaciones', async () => {
    const operador = api('OPERATOR');
    const invalida = (await operador('post', '/administracion/aerolineas', {
      nombre: '',
      paisId: 'Argentina',
    }).expect(400)) as Cuerpo<{ errores: Record<string, string[]> }>;
    expect(Object.keys(invalida.body.errores).sort()).toEqual([
      'nombre',
      'paisId',
    ]);
    expect(invalida.body.errores.paisId).toEqual([
      'Seleccioná un registro de la lista.',
    ]);

    const aerolinea = (await operador('post', '/administracion/aerolineas', {
      nombre: `Aerolínea ${marca}`,
      paisId: ids.pais,
    }).expect(201)) as Cuerpo<{ id: string }>;
    creados.aerolineas.push(aerolinea.body.id);
    await operador('patch', `/administracion/aerolineas/${aerolinea.body.id}`, {
      activa: true,
    }).expect(200);
    const ruta = (await operador('post', '/administracion/rutas', {
      origenId: ids.origen,
      destinoId: ids.destino,
    }).expect(201)) as Cuerpo<{ id: string }>;
    creados.rutas.push(ruta.body.id);
    const oferta = (await operador(
      'post',
      `/administracion/rutas/${ruta.body.id}/ofertas`,
      { aerolineaId: aerolinea.body.id, escalas: 0 },
    ).expect(201)) as Cuerpo<{ id: string }>;
    creados.ofertas.push(oferta.body.id);

    await operador(
      'delete',
      `/administracion/aerolineas/${aerolinea.body.id}`,
    ).expect(204);
    const archivada = (await operador(
      'get',
      `/administracion/aerolineas/${aerolinea.body.id}`,
    ).expect(200)) as Cuerpo<{ archivadoEn: string | null; paisId: string }>;
    expect(archivada.body.archivadoEn).not.toBeNull();
    expect(archivada.body.paisId).toBe(ids.pais);
    expect(
      await prisma.models.OfertaRuta.first({ id: oferta.body.id }),
    ).toMatchObject({ aerolineaId: aerolinea.body.id, rutaId: ruta.body.id });

    const paises = (await operador('get', '/administracion/paises').query({
      busqueda: `fixture ${marca}`,
    })) as Cuerpo<{ datos: { id: string; cantidadAeropuertos: number }[] }>;
    expect(paises.body.datos).toEqual([
      expect.objectContaining({ id: ids.pais, cantidadAeropuertos: 2 }),
    ]);
  }, 30000);

  it('OPERATOR: no lista, crea, edita ni borra cuentas', async () => {
    const operador = api('OPERATOR');
    for (const objetivo of [ids.admin, ids.operador])
      for (const [metodo, url, cuerpo] of gestionUsuarios(objetivo))
        await operador(metodo, url, cuerpo).expect(403);
    expect(await usuarios.buscarPorId(ids.admin)).toMatchObject({
      rol: 'ADMIN',
      correo: `admin-${marca}@example.test`,
    });
    expect(await usuarios.buscarPorId(ids.operador)).toMatchObject({
      rol: 'OPERATOR',
      correo: `operator-${marca}@example.test`,
    });
    expect(
      await usuarios.buscarPorCorreo(`x-${marca}@example.test`),
    ).toBeNull();
  }, 30000);

  it('ADMIN: gestiona cuentas de ambos roles y no borra la propia', async () => {
    const admin = api('ADMIN');
    const correo = (n: string) => `${n}-${marca}@example.test`;
    await admin('get', '/usuarios').expect(200);
    const nuevo = (await admin('post', '/usuarios', {
      correo: correo('nuevo'),
      password: clave,
    }).expect(201)) as Cuerpo<{ id: string; rol: string }>;
    creados.usuarios.push(nuevo.body.id);
    expect(nuevo.body.rol).toBe('OPERATOR');
    await admin('patch', `/usuarios/${nuevo.body.id}`, {
      correo: correo('renombrado'),
      password: 'otra-clave-fixture',
    }).expect(200);
    await admin('patch', `/usuarios/${ids.operador}`, {
      correo: correo('tomado'),
    }).expect(200);
    await admin('patch', `/usuarios/${nuevo.body.id}`, {
      correo: correo('tomado'),
    }).expect(409);
    await admin('delete', `/usuarios/${ids.admin}`).expect(403);
    await admin('delete', `/usuarios/${nuevo.body.id}`).expect(204);
    await admin('delete', `/usuarios/${randomUUID()}`).expect(404);
    await admin('patch', `/usuarios/${randomUUID()}`, {
      correo: correo('fantasma'),
    }).expect(404);
  }, 30000);

  it('ADMIN: accede a ETL, historial y usuarios ADMIN, pero no muta operaciones ni métricas', async () => {
    const admin = api('ADMIN');
    await admin('get', '/etl/procesos').expect(200);
    await admin('get', '/etl/historial').expect(200);
    await admin('get', '/administracion/oag/ejecuciones').expect(200);
    await admin('get', '/administracion/bts/ejecuciones').expect(200);
    for (const [metodo, url] of lecturaAdministrativa)
      await admin(metodo, url).expect(200);
    for (const [metodo, url, cuerpo] of escrituraRetirada)
      await admin(metodo, url, cuerpo).expect(404);
    const otro = (await admin('post', '/usuarios', {
      correo: `otro-admin-${marca}@example.test`,
      password: clave,
      rol: 'ADMIN',
    }).expect(201)) as Cuerpo<{ id: string }>;
    creados.usuarios.push(otro.body.id);
    await admin('patch', `/usuarios/${otro.body.id}`, {
      rol: 'OPERATOR',
    }).expect(200);
    await admin('delete', `/usuarios/${otro.body.id}`).expect(204);
  }, 30000);
});
