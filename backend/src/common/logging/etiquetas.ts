/** Etiqueta que antecede cada línea, según el contexto del `Logger` que la emite. */
const CONTEXTOS_POR_ETIQUETA: Record<string, string[]> = {
  ARRANQUE: ['Arranque'],
  'JOB BULLMQ': [
    'ColaBullMQ',
    'CalentamientoProcessor',
    'LimpiezaColasRetiradas',
  ],
  INGESTA: [
    'Ejecuciones',
    'CargasArchivo',
    'EjecucionProcesos',
    'ProgramacionProcesos',
    'ProgramacionEtl',
    'ProximasEjecuciones',
    'MonitoreoService',
    'EjecucionesBts',
    'RecuperacionBts',
    'PublicacionBts',
    'EjecucionCatalogoService',
    'ImportadorCatalogo',
    'ImportacionCatalogoService',
    'EurocontrolService',
    'CampaniaOag',
    'RecuperacionOag',
    'SolicitudesOag',
    'ProcesarOag',
    'AnacService',
    'AnacBrasilService',
    'RecuperacionAnacBrasil',
    'FuenteHttp',
  ],
  MAPA: ['OtpService'],
  CACHE: [
    'ColaCalentamiento',
    'LecturasCacheService',
    'OrquestadorCalentamiento',
  ],
  ACCESO: ['AutenticacionService', 'SesionesRefrescoService'],
  ADMIN: ['UsuariosService'],
  TURISMO: [
    'FuentesTurismo',
    'DestinosService',
    'ItinerarioService',
    'PreciosService',
  ],
  BASE: ['PrismaService'],
  REDIS: ['RedisService', 'LatenciasRedis'],
  API: ['FiltroExcepcionesHttp', 'InterceptorTiempoRespuesta'],
};

const ETIQUETAS = new Map(
  Object.entries(CONTEXTOS_POR_ETIQUETA).flatMap(([etiqueta, contextos]) =>
    contextos.map((contexto) => [contexto, etiqueta] as const),
  ),
);

export const etiquetaDe = (contexto: string | undefined) =>
  ETIQUETAS.get(contexto ?? '');

const ETIQUETAS_DE_RUTA: [RegExp, string][] = [
  [/^\/api\/(administracion|usuarios)\b/, 'ADMIN'],
  [/^\/api\/autenticacion\b/, 'ACCESO'],
  [/^\/api\/etl\b/, 'INGESTA'],
  [/^\/api\/(rutas|metricas)\b/, 'MAPA'],
  [/^\/api\/(aeropuertos|aerolineas|paises)\b/, 'CATALOGO'],
  [/^\/api\/destinos\b/, 'TURISMO'],
  [/^\/api\/salud\b/, 'SALUD'],
];

export const etiquetaDeRuta = (url: string) =>
  ETIQUETAS_DE_RUTA.find(([patron]) => patron.test(url))?.[1] ?? 'API';
