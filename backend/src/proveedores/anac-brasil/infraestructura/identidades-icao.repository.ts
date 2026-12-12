import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { OperacionVra } from '../adaptador/operacion-vra.js';

type Candidato = { id: string; icao: string | null; activa?: boolean | null };

/**
 * Id por código ICAO cuando el catálogo tiene un único candidato vigente. Entre aerolíneas
 * homónimas desempata la activa; si sigue habiendo más de una, el código queda sin resolver
 * en lugar de adivinar.
 */
export function unicosPorIcao(candidatos: readonly Candidato[]) {
  const porCodigo = new Map<string, Candidato[]>();
  for (const candidato of candidatos) {
    if (!candidato.icao) continue;
    porCodigo.set(candidato.icao, [
      ...(porCodigo.get(candidato.icao) ?? []),
      candidato,
    ]);
  }
  const ids = new Map<string, string>();
  for (const [codigo, lista] of porCodigo) {
    const activas =
      lista.length > 1 ? lista.filter((c) => c.activa === true) : lista;
    if (activas.length === 1) ids.set(codigo, activas[0].id);
  }
  return ids;
}

/**
 * El VRA identifica aeródromos y empresas por código ICAO, que el catálogo ya guarda: se
 * resuelven directo, sin tabla de correspondencias como la de BTS (sus ids son propios).
 */
@Injectable()
export class IdentidadesIcaoRepository {
  constructor(private readonly prisma: PrismaService) {}

  async correspondencias(lote: readonly OperacionVra[]) {
    const aeropuertos = [
      ...new Set(lote.flatMap((f) => [f.origenIcao, f.destinoIcao])),
    ];
    const empresas = [...new Set(lote.map((f) => f.empresaIcao))];
    const [filasAeropuertos, filasAerolineas] = await Promise.all([
      this.prisma.models.Aeropuerto.where({ archivadoEn: null })
        .where((a) => a.icao.in(aeropuertos))
        .select('id', 'icao')
        .all(),
      this.prisma.models.Aerolinea.where({ archivadoEn: null })
        .where((a) => a.icao.in(empresas))
        .select('id', 'icao', 'activa')
        .all(),
    ]);
    return {
      aeropuertos: unicosPorIcao(filasAeropuertos),
      aerolineas: unicosPorIcao(filasAerolineas),
    };
  }
}
