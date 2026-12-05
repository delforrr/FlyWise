import { randomUUID } from 'node:crypto';
import { exigirIngestaDisponible } from '../src/ingestion/infrastructure/admision-operaciones.js';
import { bloquear } from '../src/infrastructure/postgres/bloqueo-transaccional.js';
import type { Transaction } from '../src/infrastructure/postgres/db.js';
import { servicioFixture } from './helpers/esquema-fixture.js';
import { disposableDatabase } from './helpers/disposable-database.js';

describe('Admisión exclusiva de operaciones', () => {
  const db = disposableDatabase();
  afterAll(() => db.close());

  it('admite una sola ejecución concurrente y reabre el cupo al terminar', async () => {
    const oagId = randomUUID();
    const btsId = randomUUID();
    const admitir = (fuente: 'OAG' | 'BTS', id: string) =>
      db.transaction(async (tx) => {
        await exigirIngestaDisponible(tx);
        await tx.orm.public.Ejecucion.create({
          id,
          servicioId: await servicioFixture(tx, fuente),
          estado: 'pending',
        });
        return id;
      });

    try {
      const resultados = await Promise.allSettled([
        admitir('OAG', oagId),
        admitir('BTS', btsId),
      ]);
      const aceptadas = resultados.filter((r) => r.status === 'fulfilled');
      const rechazadas = resultados.filter((r) => r.status === 'rejected');
      expect(aceptadas).toHaveLength(1);
      expect(rechazadas).toHaveLength(1);
      const activa = aceptadas[0].value;
      expect(rechazadas[0].reason).toMatchObject({
        status: 409,
        response: { ejecucionId: activa },
      });
      await db.orm.public.Ejecucion.where({ id: activa }).update({
        estado: 'failed',
      });
      if (activa === oagId)
        await expect(admitir('BTS', btsId)).resolves.toBe(btsId);
      else await expect(admitir('OAG', oagId)).resolves.toBe(oagId);
    } finally {
      await db.execute(
        db.raw.sql`DELETE FROM ejecuciones WHERE id IN (${oagId}, ${btsId})`
          .affectedCount()
          .build(),
      );
    }
  });
  it('el bloqueo consultivo serializa un recurso sin bloquear otro', async () => {
    const otraConexion = disposableDatabase();
    // Intenta tomar el recurso sin esperar: false si otra transacción lo retiene.
    const intentar = (tx: Transaction, recurso: string) =>
      tx.query(
        tx.raw
          .sql`SELECT pg_try_advisory_xact_lock(hashtext(${recurso})) AS tomado`
          .returnsRow({ tomado: 'pg/bool@1' })
          .build(),
      );
    try {
      await db.transaction(async (tx) => {
        await bloquear(tx, 'anac:2099-07');
        const [mismo] = await otraConexion.transaction((otro) =>
          intentar(otro, 'anac:2099-07'),
        );
        const [otro] = await otraConexion.transaction((o) =>
          intentar(o, 'anac:2099-08'),
        );
        expect(mismo.tomado).toBe(false);
        expect(otro.tomado).toBe(true);
      });
      // Al confirmar, el bloqueo de la transacción se libera.
      const [liberado] = await otraConexion.transaction((otro) =>
        intentar(otro, 'anac:2099-07'),
      );
      expect(liberado.tomado).toBe(true);
    } finally {
      await otraConexion.close();
    }
  });
});
