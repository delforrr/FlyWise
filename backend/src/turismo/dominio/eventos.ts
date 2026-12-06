/**
 * Qué eventos de GDACS se informan para un destino: recientes (últimos 30 días o aún
 * activos) y cercanos según su severidad. Los avisos son objetivos (la alerta la pone
 * GDACS); acá solo se decide el alcance geográfico.
 */
export type NivelAlerta = 'verde' | 'naranja' | 'rojo';

export interface EventoGdacs {
  /** Tipo y número de evento GDACS (`TC-1001234`): estable entre episodios. */
  id: string;
  /** EQ sismo, TC ciclón tropical, FL inundación, VO volcán, DR sequía, WF incendio forestal. */
  tipo: string;
  nivel: NivelAlerta;
  nombre: string;
  lat: number;
  lon: number;
  desde: string;
  hasta: string;
  severidad: string | null;
  paisesAfectados: string[];
  url: string | null;
}

export const VENTANA_EVENTOS_DIAS = 30;

/** Radio de influencia por nivel: un ciclón afecta mucho más lejos que un sismo leve. */
const RADIO_KM: Record<NivelAlerta, number> = {
  verde: 150,
  naranja: 300,
  rojo: 1000,
};
const RADIO_CICLON_KM: Record<NivelAlerta, number> = {
  verde: 300,
  naranja: 1000,
  rojo: 1000,
};
const ORDEN_NIVEL: Record<NivelAlerta, number> = {
  rojo: 0,
  naranja: 1,
  verde: 2,
};

export function radioKm({ tipo, nivel }: Pick<EventoGdacs, 'tipo' | 'nivel'>) {
  return (tipo === 'TC' ? RADIO_CICLON_KM : RADIO_KM)[nivel];
}

export interface EventoCercano extends EventoGdacs {
  /** Distancia ortodrómica al centro del destino, en km. */
  distanciaKm: number;
}

interface Contexto {
  /** Distancia de cada evento (por id) al destino, calculada en PostGIS. */
  distancias: Map<string, number>;
  /** País del destino (ISO alfa-2), para las sequías que GDACS ubica en un centroide regional. */
  paisIso2: string | null;
  ahora: Date;
}

function alcanza(
  evento: EventoGdacs,
  distanciaKm: number,
  iso2: string | null,
) {
  // El punto de una sequía es el centroide de una región enorme: cuenta el país afectado.
  if (evento.tipo === 'DR')
    return Boolean(iso2) && evento.paisesAfectados.includes(iso2!);
  return distanciaKm <= radioKm(evento);
}

/** Eventos que alcanzan al destino, del más grave al más leve y, a igual nivel, el más reciente. */
export function eventosCercanos(
  eventos: EventoGdacs[],
  { distancias, paisIso2, ahora }: Contexto,
): EventoCercano[] {
  const desde = ahora.getTime() - VENTANA_EVENTOS_DIAS * 24 * 3600 * 1000;
  return eventos
    .flatMap((evento) => {
      const distanciaKm = distancias.get(evento.id);
      if (distanciaKm === undefined || Date.parse(evento.hasta) < desde)
        return [];
      return alcanza(evento, distanciaKm, paisIso2?.toUpperCase() ?? null)
        ? [{ ...evento, distanciaKm: Math.round(distanciaKm) }]
        : [];
    })
    .sort(
      (a, b) =>
        ORDEN_NIVEL[a.nivel] - ORDEN_NIVEL[b.nivel] ||
        Date.parse(b.hasta) - Date.parse(a.hasta),
    );
}

/** Une eventos de varias consultas (global y por país) sin repetir. */
export function unirEventos(...listas: EventoGdacs[][]): EventoGdacs[] {
  return [...new Map(listas.flat().map((e) => [e.id, e])).values()];
}
