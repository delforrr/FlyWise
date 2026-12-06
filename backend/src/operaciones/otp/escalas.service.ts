import { Injectable, Optional } from '@nestjs/common';
import { LecturasCacheService } from '../../infraestructura/cache/lecturas-cache.service.js';
import { rankearEscalas } from './dominio/escalas.js';
import type { ConsultaEscalasDto } from './dto/consulta-mapa.dto.js';
import { EscalasRepository } from './infraestructura/escalas.repository.js';
import { OtpService } from './otp.service.js';

/**
 * Alternativas A→X→B con vuelo directo en cada tramo. El OTP combinado es una
 * aproximación (producto de los OTP de los tramos): no modela la conexión.
 */
@Injectable()
export class EscalasService {
  constructor(
    private readonly repository: EscalasRepository,
    private readonly otp: OtpService,
    @Optional() private readonly cache?: LecturasCacheService,
  ) {}

  async consultar({ periodo: pedido, limite = 5, ...par }: ConsultaEscalasDto) {
    const periodo = await this.otp.resolverPeriodo({ periodo: pedido });
    const leer = async () => ({
      periodo,
      conexiones: rankearEscalas(
        await this.repository.candidatas(par, periodo),
        limite,
      ),
    });
    return this.cache
      ? this.cache.leer(
          {
            dominios: ['metricas', 'catalogo'],
            recurso: 'metricas-escalas',
            parametros: { ...par, periodo, limite },
            ttlSegundos: 300,
          },
          leer,
        )
      : leer();
  }
}
