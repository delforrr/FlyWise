import type { ConfigService } from '@nestjs/config';
import type { ColaOag } from './cola-oag.service.js';
import type { ConsumoOagService } from './consumo-oag.service.js';
import type { ConsultasOagRepository } from './infraestructura/consultas-oag.repository.js';
import type { ListadoOag } from './listado-oag.service.js';
import {
  LecturaProgresoOag,
  SeguimientoOagService,
} from './seguimiento-oag.service.js';

const informe = {
  origenId: 'o',
  destinoId: 'd',
  origenCodigo: 'EZE',
  destinoCodigo: 'COR',
  estado: 'leyendo',
  paginas: 2,
  paginasEsperadas: 10,
  filas: 20,
  filasEsperadas: 100,
  descartadas: 0,
  hasta: null,
  aerolineas: { AR: { filas: 20, descartadas: 0 } },
};
const enVivo = {
  tramos: [informe],
  paginas: 2,
  filas: 20,
  descartadas: 0,
  repeticiones: 1,
};
const guardado = { ...enVivo, tramos: [{ ...informe, estado: 'parcial' }] };

function crear(estado: string, progresoTrabajo: unknown) {
  const cola = {
    queue: { getJob: () => Promise.resolve({ progress: progresoTrabajo }) },
  } as unknown as ColaOag;
  const consultas = {
    resultado: () => Promise.resolve(guardado),
  } as unknown as ConsultasOagRepository;
  const consumo = {
    leer: () =>
      Promise.resolve({
        periodo: '2026-12',
        usadas: 995,
        limite: 1000,
        restantes: 5,
        renuevaEn: '2027-01-01T00:00:00.000Z',
      }),
  } as unknown as ConsumoOagService;
  const listado = {
    listar: () => Promise.resolve([{ id: 'e1', estado }]),
  } as unknown as ListadoOag;
  const entorno = { get: () => 1000 } as unknown as ConfigService;
  return new SeguimientoOagService(
    consumo,
    listado,
    new LecturaProgresoOag(cola, consultas),
    entorno,
  );
}

describe('SeguimientoOagService', () => {
  it('en curso lee el avance en vivo y estima con la cuota que queda', async () => {
    const vista = await crear('running', enVivo).leer();
    expect(vista.progreso).toBe(enVivo);
    expect(vista.aerolineas).toEqual([
      { codigo: 'AR', filas: 20, descartadas: 0 },
    ]);
    // Faltan 8 páginas pero quedan 5 llamadas del mes.
    expect(vista.estimacion).toEqual({
      paginasRestantes: 8,
      llamadas: 5,
      cortaPorCuota: true,
      etaMs: 5000,
    });
  });

  it('sin avance en vivo (p. ej. un porcentaje) recurre a lo guardado', async () => {
    const vista = await crear('running', 40).leer();
    expect(vista.progreso).toBe(guardado);
  });

  it('terminada muestra lo guardado y no estima', async () => {
    const vista = await crear('completed', enVivo).leer();
    expect(vista.progreso).toBe(guardado);
    expect(vista.estimacion).toBeNull();
  });
});
