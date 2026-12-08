import { ProgresoBts } from './progreso-bts.js';

describe('ProgresoBts', () => {
  it('estima el total con la porción del CSV leída', () => {
    const progreso = new ProgresoBts();
    progreso.total = 1000;
    progreso.bytesTotales = 4000;
    progreso.bytesLeidos = 1000;
    expect(progreso.totalEstimado()).toBe(4000);
  });

  it('sin conocer el tamaño informa las leídas como total', () => {
    const progreso = new ProgresoBts();
    progreso.total = 1000;
    progreso.bytesLeidos = 1000;
    expect(progreso.totalEstimado()).toBe(1000);
  });
});
