import { and, or, type ModelAccessor } from '@prisma/orm-postgres/orm-client';
import type { Contract } from '../../infraestructura/postgres/generated/contract.d.js';

/** Oferta que puede verse en público: no archivada y sin aerolínea retirada. */
export function ofertaVigente(oferta: ModelAccessor<Contract, 'OfertaRuta'>) {
  return and(
    oferta.archivadoEn.isNull(),
    or(
      oferta.aerolineaId.isNull(),
      oferta.aerolinea.some({ archivadoEn: null }),
    ),
  );
}
