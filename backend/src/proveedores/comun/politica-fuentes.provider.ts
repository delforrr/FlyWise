import type { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  crearPoliticaFuentes,
  PoliticaFuentes,
} from './adaptador/politica-fuentes.js';

export const proveedorPoliticaFuentes: Provider = {
  provide: PoliticaFuentes,
  inject: [ConfigService],
  useFactory: (config: ConfigService) =>
    crearPoliticaFuentes((nombre) => config.get<string>(nombre)),
};
