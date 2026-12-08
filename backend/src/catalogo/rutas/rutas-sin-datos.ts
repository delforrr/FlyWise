import { Injectable, Module } from '@nestjs/common';

/** Quién sabe qué rutas dirigidas (`origenId/destinoId`) no tienen puntualidad. */
type LectorRutasSinDatos = () => Promise<ReadonlySet<string>>;

/**
 * El catálogo no conoce a los proveedores: quien descubre que una ruta no tiene datos se
 * registra aquí y los tops del mapa la reemplazan por la siguiente.
 */
@Injectable()
export class RutasSinDatos {
  private lector: LectorRutasSinDatos = () => Promise.resolve(new Set());

  registrar(lector: LectorRutasSinDatos) {
    this.lector = lector;
  }

  leer() {
    return this.lector();
  }
}

@Module({ providers: [RutasSinDatos], exports: [RutasSinDatos] })
export class RutasSinDatosModule {}
