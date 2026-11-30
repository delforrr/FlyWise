import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { EUROCONTROL_PRODUCTS } from '../adapters/eurocontrol/eurocontrol-source.js';
import { EurocontrolService } from './eurocontrol.service.js';
import type { ProductoEurocontrol } from '../adapters/eurocontrol/eurocontrol-source.js';
import { IndicadoresStore } from './infrastructure/indicadores.store.js';
@Processor('eurocontrol-queue', { concurrency: 1 })
export class EurocontrolProcessor extends WorkerHost {
  private readonly logger = new Logger(EurocontrolProcessor.name);

  constructor(
    private readonly service: EurocontrolService,
    private readonly store: IndicadoresStore,
  ) {
    super();
  }
  async process(
    job: Job<{ producto: ProductoEurocontrol; ejecucionId?: string }>,
  ) {
    const { producto, ejecucionId } = job.data;
    if (!EUROCONTROL_PRODUCTS.includes(producto))
      throw new Error('Producto EUROCONTROL desconocido');
    if (job.name === 'scheduled-eurocontrol')
      return this.service.enqueue(producto, undefined, true);
    if (!ejecucionId) throw new Error('Ejecución obligatoria');
    const existing = await this.store.buscarEjecucion(ejecucionId);
    if (!existing || existing.fuente !== `EUROCONTROL:${producto}`)
      throw new Error('Ejecución incompatible');
    if (existing.estado === 'completed') return { completed: true };
    const intento = Math.max(
      existing.intento + 1,
      job.attemptsStarted || job.attemptsMade + 1,
    );
    await this.store.iniciarEjecucion(ejecucionId, intento, producto);
    let source: Awaited<ReturnType<EurocontrolService['download']>> | undefined;
    try {
      source = await this.service.download(producto);
      return await this.service.importWorkbook(
        producto,
        source.path,
        ejecucionId,
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message.slice(0, 500)
          : 'Falló EUROCONTROL';
      await this.store.fallarEjecucion(ejecucionId, intento, message);
      throw new Error(message);
    } finally {
      await source?.cleanup().catch(() => {
        this.logger.warn(`No se pudo limpiar el temporal de ${ejecucionId}`);
      });
    }
  }
}
