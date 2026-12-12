import { acumularPuntualidad, resumirPuntualidad } from '../dominio/otp.js';
import type { Operacion } from '../../dominio/operacion.js';

/** Clave de publicación de OTP-15: una aerolínea en un par dirigido durante un mes (AAAA-MM). */
export type Poblacion = {
  origenId: string;
  destinoId: string;
  aerolineaId: string;
  periodo: string;
};

type FilaOtp = Pick<Operacion, 'estado' | 'demoraLlegadaMinutos'> & {
  fuente: string;
};

interface RepositorioPublicacionOtp {
  leer(): AsyncIterable<ReadonlyArray<FilaOtp>>;
  publicar(
    resumen: ReturnType<typeof resumirPuntualidad>,
    fuentes: string[],
  ): Promise<void>;
}

export async function publicarOtp(
  repositorio: RepositorioPublicacionOtp,
  fuenteVigente?: string,
) {
  const resumen = resumirPuntualidad([]);
  const fuentes = new Set<string>(fuenteVigente ? [fuenteVigente] : []);
  for await (const lote of repositorio.leer()) {
    for (const vuelo of lote) {
      acumularPuntualidad(resumen, vuelo);
      fuentes.add(vuelo.fuente);
    }
  }
  await repositorio.publicar(resumen, [...fuentes]);
}
