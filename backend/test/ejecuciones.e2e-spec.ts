import { disposableDatabase } from './helpers/disposable-database.js';
import { servicioFixture } from './helpers/esquema-fixture.js';
import type { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { EjecucionesRepository } from '../src/ingesta/ejecuciones/ejecuciones.repository.js';

describe('Ciclo de vida de una ejecución (PostgreSQL)', () => {
  const db = disposableDatabase();
  const prisma = { db, models: db.orm.public } as PrismaService;
  const repository = new EjecucionesRepository(prisma);
  const creadas: string[] = [];
  let servicioId: string;

  beforeAll(async () => {
    servicioId = await servicioFixture(db, 'EUROCONTROL:network');
  });
  afterAll(async () => {
    for (const id of creadas) {
      await db.orm.public.EventoEjecucion.where({
        ejecucionId: id,
      }).deleteAndCount();
      await db.orm.public.MuestraDescartada.where({
        ejecucionId: id,
      }).deleteAndCount();
      await db.orm.public.Ejecucion.where({ id }).delete();
    }
    await db.close();
  });

  async function crear() {
    const { id } = await repository.crear(
      { servicioId, estado: 'pending' },
      'Solicitada',
    );
    creadas.push(id);
    return id;
  }
  const eventos = async (ejecucionId: string) =>
    (
      await db.orm.public.EventoEjecucion.where({ ejecucionId })
        .orderBy((e) => e.intento.asc())
        .all()
    ).map(({ intento, nivel, mensaje }) => ({ intento, nivel, mensaje }));
  const inicio = (ejecucionId: string) => ({
    ejecucionId,
    intento: 1,
    desde: { estado: 'pending' as const, intento: 0 },
    evento: 'Inicio',
  });

  it('reserva el intento una sola vez', async () => {
    const id = await crear();
    await expect(repository.iniciar(inicio(id))).resolves.toBe(true);
    await expect(repository.iniciar(inicio(id))).resolves.toBe(false);
    expect(await repository.buscar(id)).toMatchObject({
      estado: 'running',
      intento: 1,
    });
    expect(await eventos(id)).toEqual([
      { intento: 0, nivel: 'info', mensaje: 'Solicitada' },
      { intento: 1, nivel: 'info', mensaje: 'Inicio' },
    ]);
  });

  it('solo anota el error mientras quedan intentos y luego la deja fallida', async () => {
    const id = await crear();
    await repository.iniciar(inicio(id));
    const fallo = {
      ejecucionId: id,
      intento: 1,
      desde: ['running' as const],
      mensaje: 'falló',
    };
    await repository.fallar({ ...fallo, reintenta: true });
    expect(await repository.buscar(id)).toMatchObject({
      estado: 'running',
      mensajeError: 'falló',
      finalizadoEn: null,
    });
    await repository.fallar({ ...fallo, evento: 'detalle' });
    expect((await repository.buscar(id))?.estado).toBe('failed');
    await expect(repository.fallar(fallo)).resolves.toBe(false);
    expect((await eventos(id)).map((e) => e.mensaje)).toEqual(
      expect.arrayContaining(['falló', 'detalle']),
    );
    expect(await eventos(id)).toHaveLength(4);
  });

  it('no completa un intento reemplazado', async () => {
    const id = await crear();
    await repository.iniciar(inicio(id));
    await expect(repository.completar(id, 2, 'Lista')).resolves.toBe(false);
    await expect(repository.completar(id, 1, 'Lista')).resolves.toBe(true);
    expect((await repository.buscar(id))?.estado).toBe('completed');
  });

  it('recorta las muestras descartadas', async () => {
    const id = await crear();
    await repository.registrarMuestra({
      ejecucionId: id,
      intento: 1,
      numeroFila: 1,
      motivo: 'formato',
      muestraOriginal: 'x'.repeat(5000),
    });
    const [muestra] = await repository.muestras(id, 1);
    expect(muestra.muestraOriginal).toHaveLength(4096);
  });

  it('pagina las pendientes por id', async () => {
    const id = await crear();
    const pendientes = await repository.pagina([servicioId], ['pending'], '');
    expect(pendientes.map((e) => e.id)).toContain(id);
    const resto = await repository.pagina([servicioId], ['pending'], id);
    expect(resto.map((e) => e.id)).not.toContain(id);
  });

  it('no deja la ejecución fallida si no puede registrar el evento', async () => {
    const id = await crear();
    await repository.iniciar(inicio(id));
    // Un mensaje vacío viola la restricción del evento después del cambio de estado.
    await expect(
      repository.fallar({
        ejecucionId: id,
        intento: 1,
        desde: ['running'],
        mensaje: 'falló',
        evento: ' ',
      }),
    ).rejects.toThrow();
    expect(await repository.buscar(id)).toMatchObject({
      estado: 'running',
      mensajeError: null,
    });
  });
});
