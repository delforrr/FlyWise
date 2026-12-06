export interface EventoSse {
  /** Nombre del evento (`message` si el servidor no lo indica). */
  evento: string;
  datos: string;
}

function parsearBloque(bloque: string): EventoSse | undefined {
  let evento = 'message';
  const datos: string[] = [];
  for (const linea of bloque.split('\n')) {
    if (!linea || linea.startsWith(':')) continue;
    const separador = linea.indexOf(':');
    const campo = separador < 0 ? linea : linea.slice(0, separador);
    const valor = separador < 0 ? '' : linea.slice(separador + 1).replace(/^ /, '');
    if (campo === 'event') evento = valor;
    else if (campo === 'data') datos.push(valor);
  }
  return datos.length ? { evento, datos: datos.join('\n') } : undefined;
}

/**
 * Parser mínimo de Server-Sent Events: recibe texto en trozos de cualquier tamaño y
 * entrega cada evento completo (terminado por una línea en blanco). Ignora comentarios.
 */
export function crearParserSse(alEvento: (evento: EventoSse) => void) {
  let pendiente = '';
  return {
    alimentar(texto: string) {
      pendiente = (pendiente + texto).replace(/\r\n?/g, '\n');
      for (let fin = pendiente.indexOf('\n\n'); fin >= 0; fin = pendiente.indexOf('\n\n')) {
        const evento = parsearBloque(pendiente.slice(0, fin));
        pendiente = pendiente.slice(fin + 2);
        if (evento) alEvento(evento);
      }
    },
  };
}
