import { randomUUID } from 'node:crypto';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import {
  COLAS_RETIRADAS,
  retirarColas,
} from '../src/infraestructura/colas/colas-retiradas.js';
import type {
  CheckpointOag,
  VueloResuelto,
} from '../src/proveedores/oag/aplicacion/alcance-oag.js';
import {
  periodoFacturacionOag,
  PresupuestoOagAgotado,
} from '../src/proveedores/oag/aplicacion/presupuesto-oag.js';
import { cuotaOag } from '../src/proveedores/oag/cuota-oag.js';
import {
  fijarConsumoOag,
  leerConsumoOag,
  presupuestoOag,
} from '../src/proveedores/oag/presupuesto-oag.js';
import {
  RETENCION_OAG,
  RETENCION_PERIODICA,
  RETENCION_TRABAJO,
} from '../src/infraestructura/redis/redis.config.js';

const connection = {
  host: process.env.REDIS_HOST ?? 'localhost',
  port: Number(process.env.REDIS_PORT ?? 6379),
};
// Tope de filas por carga OAG (cargar-oag.ts): el peor checkpoint posible.
const MAX_FILAS_OAG = 10_000;

function candidato(i: number): [string, VueloResuelto] {
  const dia = String((i % 28) + 1).padStart(2, '0');
  const vuelo: VueloResuelto = {
    id: `OAG-${i}`,
    aerolineaId: `00000000-0000-4000-8000-${String(i % 500).padStart(12, '0')}`,
    fechaVuelo: `2026-10-${dia}`,
    numeroVuelo: `AB${1000 + (i % 9000)}`,
    horarios: {
      salidaProgramadaUtc: `2026-10-${dia}T08:00:00.000Z`,
      salidaRealUtc: `2026-10-${dia}T08:07:00.000Z`,
      llegadaProgramadaUtc: `2026-10-${dia}T10:00:00.000Z`,
      llegadaRealUtc: `2026-10-${dia}T10:12:00.000Z`,
      desfaseOrigenMinutos: 60,
      evidenciaFecha: 'desfase-origen',
    },
    revision: 1,
    estado: 'ARRIVED',
    demoraLlegadaMinutos: 12,
  };
  return [JSON.stringify([vuelo.aerolineaId, vuelo.id]), vuelo];
}

function observacion(i: number) {
  const [, vuelo] = candidato(i);
  return {
    idRegistroFuente: JSON.stringify([vuelo.aerolineaId, vuelo.id]),
    origenId: '00000000-0000-4000-8000-0000000000aa',
    destinoId: '00000000-0000-4000-8000-0000000000bb',
    aerolineaId: vuelo.aerolineaId,
    fechaVuelo: vuelo.fechaVuelo,
    numeroVuelo: vuelo.numeroVuelo,
    horarios: vuelo.horarios,
    estado: vuelo.estado,
    demoraLlegadaMinutos: vuelo.demoraLlegadaMinutos,
  };
}

function checkpoint(candidatos: number): CheckpointOag {
  return {
    cursores: ['cursor-sintetico'],
    total: candidatos,
    descartadas: 0,
    candidatos: Array.from({ length: candidatos }, (_, i) => candidato(i)),
  };
}

describe('Redis y BullMQ: política, retención y tamaño del checkpoint', () => {
  let redis: Redis;
  const colas: Queue[] = [];

  function nuevaCola() {
    const cola = new Queue(`flywise-redis-${randomUUID()}`, { connection });
    colas.push(cola);
    return cola;
  }

  beforeAll(() => {
    redis = new Redis(connection);
  });

  afterAll(async () => {
    for (const cola of colas) {
      await cola.obliterate({ force: true });
      await cola.close();
    }
    await redis.quit();
  });

  it('el presupuesto OAG se reserva atómicamente hasta el límite del mes', async () => {
    const clave = `presupuesto-${randomUUID()}`;
    const ahora = new Date('2026-12-07T12:00:00Z');
    const presupuesto = presupuestoOag(
      redis,
      clave,
      { limite: 5 },
      () => ahora,
    );
    await fijarConsumoOag(redis, clave, 2, periodoFacturacionOag(ahora));
    const reservas = await Promise.allSettled(
      Array.from({ length: 6 }, () => presupuesto.reservar()),
    );
    expect(reservas.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    expect(
      reservas.filter(
        (r) =>
          r.status === 'rejected' && r.reason instanceof PresupuestoOagAgotado,
      ),
    ).toHaveLength(3);
    await expect(
      leerConsumoOag(redis, clave, { limite: 5 }, ahora),
    ).resolves.toMatchObject({ usadas: 5, restantes: 0 });
    const enero = new Date('2027-01-01T00:00:00Z');
    await expect(
      leerConsumoOag(redis, clave, { limite: 5 }, enero),
    ).resolves.toMatchObject({ periodo: '2027-01', usadas: 0 });
    const otra = presupuestoOag(
      redis,
      `${clave}-b`,
      { limite: 5 },
      () => ahora,
    );
    await otra.reservar();
    await otra.agotar();
    await expect(otra.reservar()).rejects.toBeInstanceOf(PresupuestoOagAgotado);
  });

  it('el semáforo de OAG deja pasar una llamada por intervalo y respeta la pausa', async () => {
    const clave = `cuota-${randomUUID()}`;
    const intervaloMs = 200;
    const turnos: number[] = [];
    // Dos conexiones, como dos procesos que comparten la credencial.
    const otra = redis.duplicate();
    const cuotas = [redis, otra].map((r) => cuotaOag(r, clave, intervaloMs));
    await Promise.all(
      [...cuotas, ...cuotas].map((cuota) =>
        cuota.reservar().then(() => turnos.push(performance.now())),
      ),
    );
    expect(turnos).toHaveLength(4);
    for (let i = 1; i < turnos.length; i++)
      expect(turnos[i] - turnos[i - 1]).toBeGreaterThanOrEqual(
        intervaloMs - 50,
      );

    const inicio = Date.now();
    await cuotas[0].pausar(inicio + 500);
    await cuotas[1].reservar();
    expect(Date.now() - inicio).toBeGreaterThanOrEqual(490);
    await otra.quit();
  });

  it('Redis rechaza escrituras en lugar de expulsar colas o sesiones', async () => {
    const [, politica] = await redis.config('GET', 'maxmemory-policy');
    expect(politica).toBe('noeviction');
    const [, maxmemory] = await redis.config('GET', 'maxmemory');
    expect(Number(maxmemory)).toBe(256 * 1024 * 1024);
  });

  it.each([
    ['trabajo', RETENCION_TRABAJO, 100],
    ['periódico', RETENCION_PERIODICA, 10],
    ['OAG', RETENCION_OAG, 5],
  ])(
    'acota los jobs completos y fallidos de tipo %s',
    async (_nombre, retencion, tope) => {
      const cola = nuevaCola();
      const worker = new Worker(
        cola.name,
        (job) => {
          if (job.name === 'falla') throw new Error('falla sintética');
          return Promise.resolve();
        },
        { connection, concurrency: 5 },
      );
      // 130 de cada tipo: esperar a que todos terminen evita medir jobs en tránsito.
      const fin = new Promise<void>((resolve) => {
        let terminados = 0;
        const contar = () => ++terminados === 260 && resolve();
        worker.on('completed', contar);
        worker.on('failed', contar);
      });
      try {
        for (let i = 0; i < 130; i++) {
          await cola.add('ok', { i }, retencion);
          await cola.add('falla', { i }, retencion);
        }
        await fin;
        expect(await cola.getJobCountByTypes('completed')).toBe(tope);
        expect(await cola.getJobCountByTypes('failed')).toBe(tope);
      } finally {
        await worker.close();
      }
    },
  );

  it('mide el job OAG real (página + tramos preparados) y su peor caso retenido', async () => {
    const cola = nuevaCola();
    const filas: string[] = [];
    let anterior = 0;
    let peor = 0;
    for (const n of [100, 1_000, 5_000, MAX_FILAS_OAG]) {
      // Mismo total de filas repartido entre la página en curso y los tramos
      // ya preparados: MAX_FILAS acota la suma, no cada parte.
      const enPagina = Math.ceil(n / 2);
      const job = await cola.add('mes', {
        ejecucionId: 'sintetica',
        avance: {
          preparados: [
            {
              alcance: { periodo: '2026-10' },
              observaciones: Array.from({ length: n - enPagina }, (_, i) =>
                observacion(i),
              ),
            },
          ],
          progreso: { total: n, descartadas: 0, paginas: 1 },
          pagina: checkpoint(enPagina),
        },
      });
      const bytes = Number(
        // SAMPLES 0 mide todos los campos: el muestreo por defecto puede omitir `data`.
        await redis.call(
          'MEMORY',
          'USAGE',
          `bull:${cola.name}:${job.id}`,
          'SAMPLES',
          '0',
        ),
      );
      filas.push(
        `${n} filas: ${(bytes / 1024).toFixed(0)} KiB (${(bytes / n).toFixed(0)} B/fila)`,
      );
      expect(bytes).toBeGreaterThan(anterior);
      anterior = bytes;
      peor = bytes;
    }
    const retenidos =
      RETENCION_OAG.removeOnComplete.count + RETENCION_OAG.removeOnFail.count;
    const peorMiB = peor / 1048576;
    console.info(
      [
        'Job OAG en Redis',
        ...filas,
        `Peor caso retenido: ${retenidos} jobs x ${peorMiB.toFixed(1)} MiB = ${(retenidos * peorMiB).toFixed(1)} MiB`,
      ].join(String.fromCharCode(10)),
    );
    // La retención OAG debe dejar al menos la mitad del tope libre para sesiones y colas.
    expect(retenidos * peor).toBeLessThan((256 * 1024 * 1024) / 2);
  });
});

describe('Colas retiradas', () => {
  it('borra el programador y los trabajos que quedaron de una cola sin worker', async () => {
    const nombre = `retirada-${randomUUID()}`;
    const cola = new Queue(nombre, { connection });
    const cliente = new Redis(connection);
    try {
      // Lo que dejaba el barrido OTP: un programador cada 5 s y trabajos en espera.
      await cola.upsertJobScheduler('recalcular-pendientes', { every: 5000 });
      await cola.add('recalcular', {});
      expect(await cliente.keys(`bull:${nombre}:*`)).not.toHaveLength(0);

      await retirarColas(connection, [nombre]);
      expect(await cliente.keys(`bull:${nombre}:*`)).toEqual([]);
      // Idempotente: en el arranque siguiente la cola ya no existe.
      await retirarColas(connection, [nombre]);
    } finally {
      await cola.obliterate({ force: true });
      await cola.close();
      await cliente.quit();
    }
  });

  it('incluye la cola del barrido OTP de pendientes', () => {
    expect(COLAS_RETIRADAS).toContain('metrics-queue');
  });
});
