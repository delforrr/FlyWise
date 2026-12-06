import { describe, expect, it, vi } from 'vitest';
import { conectarFlujoMonitoreo, ErrorFlujo } from '../../app/features/etl/services/monitoreoService';
import { crearParserSse, type EventoSse } from '../../app/features/etl/utils/sse';

const recibir = (trozos: string[]) => {
  const eventos: EventoSse[] = [];
  const parser = crearParserSse((e) => eventos.push(e));
  trozos.forEach((t) => parser.alimentar(t));
  return eventos;
};

describe('parser SSE', () => {
  it('entrega un evento con nombre y datos', () => {
    expect(recibir(['event: instantanea\ndata: {"a":1}\n\n'])).toEqual([{ evento: 'instantanea', datos: '{"a":1}' }]);
  });

  it('une eventos partidos en trozos arbitrarios', () => {
    expect(recibir(['event: ins', 'tantanea\nda', 'ta: 1\n', '\nevent: error\ndata: 2\n\n'])).toEqual([
      { evento: 'instantanea', datos: '1' },
      { evento: 'error', datos: '2' },
    ]);
  });

  it('ignora comentarios, acepta CRLF y concatena varias líneas data', () => {
    expect(recibir([': keep-alive\r\n\r\ndata: a\r\ndata: b\r\n\r\n'])).toEqual([{ evento: 'message', datos: 'a\nb' }]);
  });

  it('no entrega un evento incompleto', () => {
    expect(recibir(['data: 1\n'])).toEqual([]);
  });
});

function respuesta(trozos: string[], estado = 200) {
  const codificador = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controlador) {
      trozos.forEach((t) => controlador.enqueue(codificador.encode(t)));
      controlador.close();
    },
  });
  return new Response(estado === 200 ? body : null, { status: estado });
}

describe('conectarFlujoMonitoreo', () => {
  const instantanea = { generadoEn: 'x', colas: [], ejecuciones: [] };

  it('envía Authorization por encabezado (no en la URL) y entrega las instantáneas', async () => {
    const fetcher = vi.fn().mockResolvedValue(respuesta([`event: instantanea\ndata: ${JSON.stringify(instantanea)}\n\n`]));
    const alRecibir = vi.fn();
    await conectarFlujoMonitoreo({ token: 'jwt', signal: new AbortController().signal, alRecibir, fetcher });
    expect(fetcher).toHaveBeenCalledWith('/api/etl/monitoreo/stream', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer jwt' }) }));
    expect(alRecibir).toHaveBeenCalledWith(instantanea);
  });

  it('informa el evento error del servidor sin cortar el flujo', async () => {
    const fetcher = vi.fn().mockResolvedValue(respuesta(['event: error\ndata: {"mensaje":"sin Redis"}\n\n']));
    const alFallar = vi.fn();
    await conectarFlujoMonitoreo({ token: null, signal: new AbortController().signal, alRecibir: vi.fn(), alFallar, fetcher });
    expect(alFallar).toHaveBeenCalledWith('sin Redis');
  });

  it('rechaza con el estado HTTP para que la sesión pueda renovarse ante un 401', async () => {
    const fetcher = vi.fn().mockResolvedValue(respuesta([], 401));
    const error = await conectarFlujoMonitoreo({ token: 'x', signal: new AbortController().signal, alRecibir: vi.fn(), fetcher }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorFlujo);
    expect(error).toMatchObject({ statusCode: 401 });
  });
});
