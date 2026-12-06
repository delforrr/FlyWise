import { jest } from '@jest/globals';
import type { Job } from 'bullmq';
import { AnacProcessor } from './anac.processor.js';
import type { AnacService } from './anac.service.js';

describe('AnacProcessor', () => {
  it.each([[{}], [{ ejecucionId: '' }], [{ ejecucionId: 7 }], [null]])(
    'rechaza un trabajo sin ejecución (%j)',
    async (data) => {
      const procesarEjecucion = jest.fn();
      const processor = new AnacProcessor({
        procesarEjecucion,
      } as unknown as AnacService);
      await expect(
        processor.process({ name: 'anac-importar', data } as Job),
      ).rejects.toThrow('no indica su ejecución');
      expect(procesarEjecucion).not.toHaveBeenCalled();
    },
  );
});
