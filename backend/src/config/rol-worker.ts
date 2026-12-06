// Se importa primero en main-worker.ts: fija el rol antes de que se evalúen los módulos.
process.env.FLYWISE_ROL = 'worker';
