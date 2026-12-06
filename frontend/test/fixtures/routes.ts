import type { Aeropuerto } from "~/shared/types/airport";
import type { FlightRoute, NivelOtp, PuntualidadRuta } from "~/shared/types/route";

/** Extremo de ruta ficticio: el IATA hace de id, ciudad y nombre si no se indican. */
export const aeropuertoFixture = (datos: Pick<Aeropuerto, "iata" | "coordenadas"> & Partial<Aeropuerto>): Aeropuerto => ({
  id: datos.iata, nombre: datos.ciudad ?? datos.iata, ciudad: datos.iata, pais: "Argentina", ...datos,
});

/** Puntualidad ficticia ya clasificada, como la publicaría el backend. */
export const puntualidadFixture = (otp15: number | null, nivel: NivelOtp): PuntualidadRuta => ({
  periodo: "2026-08",
  aerolinea: null,
  resultado: { otp15, nivel, tasaCancelacion: null, demoraPromedioMin: null },
});

export const SEED_ROUTES: FlightRoute[] = [
  // ==========================================
  // Rutas desde el HUB EZE (Buenos Aires)
  // ==========================================
  {
    id: "EZE-MAD",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    distanciaKm: 10080,
    distanciaNm: 5442.8,
    puntualidad: puntualidadFixture(91.2, "ALTA"),
    primaryAirline: "Iberia",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "IB",
        nombreAerolinea: "Iberia",
      },
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
    ],
  },
  {
    id: "EZE-MIA",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "MIA", iata: "MIA", nombre: "Miami International Aeropuerto", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
    distanciaKm: 7100,
    distanciaNm: 3833.7,
    puntualidad: puntualidadFixture(78.4, "MEDIA"),
    primaryAirline: "American Airlines",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AA",
        nombreAerolinea: "American Airlines",
      },
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
    ],
  },
  {
    id: "EZE-JFK",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "JFK", iata: "JFK", nombre: "John F. Kennedy Int. Aeropuerto", ciudad: "New York", coordenadas: [-73.7781, 40.6413] }),
    distanciaKm: 8530,
    distanciaNm: 4605.8,
    puntualidad: puntualidadFixture(54.8, "BAJA"),
    primaryAirline: "Delta Air Lines",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "DL",
        nombreAerolinea: "Delta Air Lines",
      },
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
    ],
  },
  {
    id: "EZE-BCN",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "BCN", iata: "BCN", nombre: "Josep Tarradellas Barcelona-El Prat", ciudad: "Barcelona", coordenadas: [2.0785, 41.2974] }),
    distanciaKm: 10480,
    distanciaNm: 5658.7,
    puntualidad: puntualidadFixture(82.5, "MEDIA"),
    primaryAirline: "Level",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "IB",
        nombreAerolinea: "Level / Iberia",
      },
    ],
  },
  {
    id: "EZE-FCO",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "FCO", iata: "FCO", nombre: "Leonardo da Vinci-Fiumicino", ciudad: "Roma", coordenadas: [12.2389, 41.8003] }),
    distanciaKm: 11150,
    distanciaNm: 6020.5,
    puntualidad: puntualidadFixture(71.0, "MEDIA"),
    primaryAirline: "Aerolíneas Argentinas",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
      {
        codigoAerolinea: "AZ",
        nombreAerolinea: "ITA Airways",
      },
    ],
  },
  {
    id: "EZE-CDG",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "CDG", iata: "CDG", nombre: "Charles de Gaulle Int.", ciudad: "París", coordenadas: [2.5479, 49.0097] }),
    distanciaKm: 11090,
    distanciaNm: 5988.1,
    puntualidad: puntualidadFixture(88.3, "ALTA"),
    primaryAirline: "Air France",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AF",
        nombreAerolinea: "Air France",
      },
    ],
  },
  {
    id: "EZE-LHR",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "LHR", iata: "LHR", nombre: "Heathrow Aeropuerto", ciudad: "Londres", coordenadas: [-0.4543, 51.47] }),
    distanciaKm: 11140,
    distanciaNm: 6015.1,
    puntualidad: puntualidadFixture(89.6, "ALTA"),
    primaryAirline: "British Airways",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "BA",
        nombreAerolinea: "British Airways",
      },
    ],
  },
  {
    id: "EZE-FRA",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "FRA", iata: "FRA", nombre: "Frankfurt am Main Aeropuerto", ciudad: "Frankfurt", coordenadas: [8.5706, 50.0379] }),
    distanciaKm: 11500,
    distanciaNm: 6209.5,
    puntualidad: puntualidadFixture(87.8, "ALTA"),
    primaryAirline: "Lufthansa",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "LH",
        nombreAerolinea: "Lufthansa",
      },
    ],
  },
  {
    id: "EZE-SCL",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "SCL", iata: "SCL", nombre: "Arturo Merino Benítez Int.", ciudad: "Santiago", coordenadas: [-70.7944, -33.393] }),
    distanciaKm: 1150,
    distanciaNm: 621.0,
    puntualidad: puntualidadFixture(89.4, "ALTA"),
    primaryAirline: "LATAM",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "LA",
        nombreAerolinea: "LATAM Airlines",
      },
      {
        codigoAerolinea: "H2",
        nombreAerolinea: "Sky Aerolinea",
      },
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
    ],
  },
  {
    id: "EZE-GRU",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "GRU", iata: "GRU", nombre: "São Paulo/Guarulhos Int.", ciudad: "São Paulo", coordenadas: [-46.4731, -23.4356] }),
    distanciaKm: 1720,
    distanciaNm: 928.7,
    puntualidad: puntualidadFixture(74.2, "MEDIA"),
    primaryAirline: "LATAM Brasil",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "JJ",
        nombreAerolinea: "LATAM Brasil",
      },
      {
        codigoAerolinea: "G3",
        nombreAerolinea: "Gol Linhas Aéreas",
      },
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
    ],
  },
  {
    id: "EZE-GIG",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "GIG", iata: "GIG", nombre: "Tom Jobim/Galeão Int.", ciudad: "Río de Janeiro", coordenadas: [-43.2506, -22.8089] }),
    distanciaKm: 1990,
    distanciaNm: 1074.5,
    puntualidad: puntualidadFixture(79.5, "MEDIA"),
    primaryAirline: "Gol",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "G3",
        nombreAerolinea: "Gol Linhas Aéreas",
      },
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
    ],
  },
  {
    id: "EZE-LIM",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "LIM", iata: "LIM", nombre: "Jorge Chávez Int.", ciudad: "Lima", coordenadas: [-77.1143, -12.0219] }),
    distanciaKm: 3150,
    distanciaNm: 1700.9,
    puntualidad: puntualidadFixture(81.3, "MEDIA"),
    primaryAirline: "LATAM Perú",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "LP",
        nombreAerolinea: "LATAM Perú",
      },
      {
        codigoAerolinea: "JA",
        nombreAerolinea: "JetSMART",
      },
    ],
  },
  {
    id: "EZE-BOG",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "BOG", iata: "BOG", nombre: "El Dorado Int.", ciudad: "Bogotá", coordenadas: [-74.1469, 4.7016] }),
    distanciaKm: 4680,
    distanciaNm: 2527.0,
    puntualidad: puntualidadFixture(69.4, "MEDIA"),
    primaryAirline: "Avianca",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AV",
        nombreAerolinea: "Avianca",
      },
      {
        codigoAerolinea: "G3",
        nombreAerolinea: "Gol Linhas Aéreas",
      },
    ],
  },
  {
    id: "EZE-MVD",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "MVD", iata: "MVD", nombre: "Carrasco Int.", ciudad: "Montevideo", coordenadas: [-56.0308, -34.8384] }),
    distanciaKm: 230,
    distanciaNm: 124.2,
    puntualidad: puntualidadFixture(93.5, "ALTA"),
    primaryAirline: "Aerolíneas Argentinas",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
    ],
  },
  {
    id: "EZE-COR",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "COR", iata: "COR", nombre: "Ambrosio Taravella", ciudad: "Córdoba", coordenadas: [-64.2081, -31.3236] }),
    distanciaKm: 650,
    distanciaNm: 351.0,
    puntualidad: puntualidadFixture(92.4, "ALTA"),
    primaryAirline: "Aerolíneas Argentinas",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
      {
        codigoAerolinea: "FO",
        nombreAerolinea: "Flybondi",
      },
    ],
  },
  {
    id: "EZE-MDZ",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "MDZ", iata: "MDZ", nombre: "Francisco Gabrielli", ciudad: "Mendoza", coordenadas: [-68.7929, -32.8317] }),
    distanciaKm: 990,
    distanciaNm: 534.6,
    puntualidad: puntualidadFixture(58.7, "BAJA"),
    primaryAirline: "Flybondi",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
      {
        codigoAerolinea: "FO",
        nombreAerolinea: "Flybondi",
      },
    ],
  },
  {
    id: "EZE-BRC",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "BRC", iata: "BRC", nombre: "San Carlos de Bariloche Int.", ciudad: "Bariloche", coordenadas: [-71.1578, -41.1512] }),
    distanciaKm: 1340,
    distanciaNm: 723.5,
    puntualidad: puntualidadFixture(86.8, "ALTA"),
    primaryAirline: "Aerolíneas Argentinas",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
      {
        codigoAerolinea: "FO",
        nombreAerolinea: "Flybondi",
      },
    ],
  },
  {
    id: "EZE-USH",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "USH", iata: "USH", nombre: "Malvinas Argentinas Int.", ciudad: "Ushuaia", coordenadas: [-68.2958, -54.8433] }),
    distanciaKm: 2370,
    distanciaNm: 1279.7,
    puntualidad: puntualidadFixture(77.2, "MEDIA"),
    primaryAirline: "Aerolíneas Argentinas",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
    ],
  },
  {
    id: "EZE-IGR",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "IGR", iata: "IGR", nombre: "Mayor D. Carlos Eduardo Krause", ciudad: "Puerto Iguazú", coordenadas: [-54.4734, -25.7374] }),
    distanciaKm: 1070,
    distanciaNm: 577.8,
    puntualidad: puntualidadFixture(90.1, "ALTA"),
    primaryAirline: "Aerolíneas Argentinas",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
      {
        codigoAerolinea: "FO",
        nombreAerolinea: "Flybondi",
      },
    ],
  },
  {
    id: "EZE-SLA",
    origen: aeropuertoFixture({ id: "EZE", iata: "EZE", nombre: "Ministro Pistarini Int. Aeropuerto", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
    destino: aeropuertoFixture({ id: "SLA", iata: "SLA", nombre: "Martín Miguel de Güemes", ciudad: "Salta", coordenadas: [-65.4861, -24.856] }),
    distanciaKm: 1290,
    distanciaNm: 696.5,
    puntualidad: puntualidadFixture(84.5, "MEDIA"),
    primaryAirline: "Aerolíneas Argentinas",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AR",
        nombreAerolinea: "Aerolíneas Argentinas",
      },
    ],
  },

  // ==========================================
  // Rutas desde el HUB MAD (Madrid)
  // ==========================================
  {
    id: "MAD-JFK",
    origen: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    destino: aeropuertoFixture({ id: "JFK", iata: "JFK", nombre: "John F. Kennedy Int. Aeropuerto", ciudad: "New York", coordenadas: [-73.7781, 40.6413] }),
    distanciaKm: 5760,
    distanciaNm: 3110.2,
    puntualidad: puntualidadFixture(86.1, "ALTA"),
    primaryAirline: "Iberia",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "IB",
        nombreAerolinea: "Iberia",
      },
      {
        codigoAerolinea: "UX",
        nombreAerolinea: "Air Europa",
      },
    ],
  },
  {
    id: "MAD-MIA",
    origen: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    destino: aeropuertoFixture({ id: "MIA", iata: "MIA", nombre: "Miami International Aeropuerto", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
    distanciaKm: 7100,
    distanciaNm: 3833.7,
    puntualidad: puntualidadFixture(84.0, "MEDIA"),
    primaryAirline: "Iberia",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "IB",
        nombreAerolinea: "Iberia",
      },
      {
        codigoAerolinea: "UX",
        nombreAerolinea: "Air Europa",
      },
    ],
  },
  {
    id: "MAD-BCN",
    origen: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    destino: aeropuertoFixture({ id: "BCN", iata: "BCN", nombre: "Josep Tarradellas Barcelona-El Prat", ciudad: "Barcelona", coordenadas: [2.0785, 41.2974] }),
    distanciaKm: 500,
    distanciaNm: 270.0,
    puntualidad: puntualidadFixture(94.2, "ALTA"),
    primaryAirline: "Iberia",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "IB",
        nombreAerolinea: "Iberia",
      },
      {
        codigoAerolinea: "VY",
        nombreAerolinea: "Vueling",
      },
    ],
  },
  {
    id: "MAD-CDG",
    origen: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    destino: aeropuertoFixture({ id: "CDG", iata: "CDG", nombre: "Charles de Gaulle Int.", ciudad: "París", coordenadas: [2.5479, 49.0097] }),
    distanciaKm: 1060,
    distanciaNm: 572.4,
    puntualidad: puntualidadFixture(88.4, "ALTA"),
    primaryAirline: "Air France",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AF",
        nombreAerolinea: "Air France",
      },
      {
        codigoAerolinea: "IB",
        nombreAerolinea: "Iberia",
      },
    ],
  },
  {
    id: "MAD-LHR",
    origen: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    destino: aeropuertoFixture({ id: "LHR", iata: "LHR", nombre: "Heathrow Aeropuerto", ciudad: "Londres", coordenadas: [-0.4543, 51.47] }),
    distanciaKm: 1260,
    distanciaNm: 680.3,
    puntualidad: puntualidadFixture(89.0, "ALTA"),
    primaryAirline: "British Airways",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "BA",
        nombreAerolinea: "British Airways",
      },
      {
        codigoAerolinea: "IB",
        nombreAerolinea: "Iberia",
      },
    ],
  },
  {
    id: "MAD-FRA",
    origen: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    destino: aeropuertoFixture({ id: "FRA", iata: "FRA", nombre: "Frankfurt am Main Aeropuerto", ciudad: "Frankfurt", coordenadas: [8.5706, 50.0379] }),
    distanciaKm: 1430,
    distanciaNm: 772.1,
    puntualidad: puntualidadFixture(85.3, "ALTA"),
    primaryAirline: "Lufthansa",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "LH",
        nombreAerolinea: "Lufthansa",
      },
      {
        codigoAerolinea: "IB",
        nombreAerolinea: "Iberia",
      },
    ],
  },
  {
    id: "MAD-FCO",
    origen: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    destino: aeropuertoFixture({ id: "FCO", iata: "FCO", nombre: "Leonardo da Vinci-Fiumicino", ciudad: "Roma", coordenadas: [12.2389, 41.8003] }),
    distanciaKm: 1360,
    distanciaNm: 734.3,
    puntualidad: puntualidadFixture(55.4, "BAJA"),
    primaryAirline: "Ryanair",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "FR",
        nombreAerolinea: "Ryanair",
      },
      {
        codigoAerolinea: "I2",
        nombreAerolinea: "Iberia Express",
      },
    ],
  },
  {
    id: "MAD-BOG",
    origen: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    destino: aeropuertoFixture({ id: "BOG", iata: "BOG", nombre: "El Dorado Int.", ciudad: "Bogotá", coordenadas: [-74.1469, 4.7016] }),
    distanciaKm: 8020,
    distanciaNm: 4330.5,
    puntualidad: puntualidadFixture(72.8, "MEDIA"),
    primaryAirline: "Avianca",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AV",
        nombreAerolinea: "Avianca",
      },
      {
        codigoAerolinea: "IB",
        nombreAerolinea: "Iberia",
      },
    ],
  },
  {
    id: "MAD-MEX",
    origen: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    destino: aeropuertoFixture({ id: "MEX", iata: "MEX", nombre: "Benito Juárez Int.", ciudad: "Ciudad de México", coordenadas: [-99.0721, 19.4363] }),
    distanciaKm: 9070,
    distanciaNm: 4897.4,
    puntualidad: puntualidadFixture(80.5, "MEDIA"),
    primaryAirline: "Aeroméxico",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AM",
        nombreAerolinea: "Aeroméxico",
      },
      {
        codigoAerolinea: "IB",
        nombreAerolinea: "Iberia",
      },
    ],
  },
  {
    id: "MAD-DXB",
    origen: aeropuertoFixture({ id: "MAD", iata: "MAD", nombre: "Adolfo Suárez Madrid-Barajas", ciudad: "Madrid", coordenadas: [-3.5673, 40.4839] }),
    destino: aeropuertoFixture({ id: "DXB", iata: "DXB", nombre: "Dubai International Aeropuerto", ciudad: "Dubái", coordenadas: [55.3644, 25.2532] }),
    distanciaKm: 5650,
    distanciaNm: 3050.8,
    puntualidad: puntualidadFixture(90.3, "ALTA"),
    primaryAirline: "Emirates",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "EK",
        nombreAerolinea: "Emirates",
      },
    ],
  },

  // ==========================================
  // Rutas Transatlánticas e Interamericanas
  // ==========================================
  {
    id: "JFK-LHR",
    origen: aeropuertoFixture({ id: "JFK", iata: "JFK", nombre: "John F. Kennedy Int. Aeropuerto", ciudad: "New York", coordenadas: [-73.7781, 40.6413] }),
    destino: aeropuertoFixture({ id: "LHR", iata: "LHR", nombre: "Heathrow Aeropuerto", ciudad: "Londres", coordenadas: [-0.4543, 51.47] }),
    distanciaKm: 5560,
    distanciaNm: 3002.2,
    puntualidad: puntualidadFixture(87.2, "ALTA"),
    primaryAirline: "British Airways",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "BA",
        nombreAerolinea: "British Airways",
      },
      {
        codigoAerolinea: "VS",
        nombreAerolinea: "Virgin Atlantic",
      },
      {
        codigoAerolinea: "DL",
        nombreAerolinea: "Delta Air Lines",
      },
    ],
  },
  {
    id: "JFK-CDG",
    origen: aeropuertoFixture({ id: "JFK", iata: "JFK", nombre: "John F. Kennedy Int. Aeropuerto", ciudad: "New York", coordenadas: [-73.7781, 40.6413] }),
    destino: aeropuertoFixture({ id: "CDG", iata: "CDG", nombre: "Charles de Gaulle Int.", ciudad: "París", coordenadas: [2.5479, 49.0097] }),
    distanciaKm: 5840,
    distanciaNm: 3153.3,
    puntualidad: puntualidadFixture(79.5, "MEDIA"),
    primaryAirline: "Air France",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AF",
        nombreAerolinea: "Air France",
      },
      {
        codigoAerolinea: "DL",
        nombreAerolinea: "Delta Air Lines",
      },
    ],
  },
  {
    id: "JFK-LAX",
    origen: aeropuertoFixture({ id: "JFK", iata: "JFK", nombre: "John F. Kennedy Int. Aeropuerto", ciudad: "New York", coordenadas: [-73.7781, 40.6413] }),
    destino: aeropuertoFixture({ id: "LAX", iata: "LAX", nombre: "Los Angeles Int. Aeropuerto", ciudad: "Los Angeles", coordenadas: [-118.4085, 33.9416] }),
    distanciaKm: 3980,
    distanciaNm: 2149.0,
    puntualidad: puntualidadFixture(56.0, "BAJA"),
    primaryAirline: "JetBlue",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "B6",
        nombreAerolinea: "JetBlue",
      },
      {
        codigoAerolinea: "DL",
        nombreAerolinea: "Delta Air Lines",
      },
      {
        codigoAerolinea: "AA",
        nombreAerolinea: "American Airlines",
      },
    ],
  },
  {
    id: "JFK-MIA",
    origen: aeropuertoFixture({ id: "JFK", iata: "JFK", nombre: "John F. Kennedy Int. Aeropuerto", ciudad: "New York", coordenadas: [-73.7781, 40.6413] }),
    destino: aeropuertoFixture({ id: "MIA", iata: "MIA", nombre: "Miami International Aeropuerto", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
    distanciaKm: 1760,
    distanciaNm: 950.3,
    puntualidad: puntualidadFixture(86.4, "ALTA"),
    primaryAirline: "American Airlines",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AA",
        nombreAerolinea: "American Airlines",
      },
      {
        codigoAerolinea: "DL",
        nombreAerolinea: "Delta Air Lines",
      },
    ],
  },
  {
    id: "JFK-ORD",
    origen: aeropuertoFixture({ id: "JFK", iata: "JFK", nombre: "John F. Kennedy Int. Aeropuerto", ciudad: "New York", coordenadas: [-73.7781, 40.6413] }),
    destino: aeropuertoFixture({ id: "ORD", iata: "ORD", nombre: "O'Hare International Aeropuerto", ciudad: "Chicago", coordenadas: [-87.9073, 41.9742] }),
    distanciaKm: 1190,
    distanciaNm: 642.5,
    puntualidad: puntualidadFixture(71.2, "MEDIA"),
    primaryAirline: "United Airlines",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "UA",
        nombreAerolinea: "United Airlines",
      },
      {
        codigoAerolinea: "AA",
        nombreAerolinea: "American Airlines",
      },
    ],
  },

  // Rutas desde MIA (Miami) hacia Sudamérica
  {
    id: "MIA-GRU",
    origen: aeropuertoFixture({ id: "MIA", iata: "MIA", nombre: "Miami International Aeropuerto", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
    destino: aeropuertoFixture({ id: "GRU", iata: "GRU", nombre: "São Paulo/Guarulhos Int.", ciudad: "São Paulo", coordenadas: [-46.4731, -23.4356] }),
    distanciaKm: 6560,
    distanciaNm: 3542.1,
    puntualidad: puntualidadFixture(52.5, "BAJA"),
    primaryAirline: "American Airlines",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AA",
        nombreAerolinea: "American Airlines",
      },
      {
        codigoAerolinea: "JJ",
        nombreAerolinea: "LATAM Brasil",
      },
    ],
  },
  {
    id: "MIA-BOG",
    origen: aeropuertoFixture({ id: "MIA", iata: "MIA", nombre: "Miami International Aeropuerto", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
    destino: aeropuertoFixture({ id: "BOG", iata: "BOG", nombre: "El Dorado Int.", ciudad: "Bogotá", coordenadas: [-74.1469, 4.7016] }),
    distanciaKm: 2430,
    distanciaNm: 1312.1,
    puntualidad: puntualidadFixture(68.4, "MEDIA"),
    primaryAirline: "Avianca",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AV",
        nombreAerolinea: "Avianca",
      },
      {
        codigoAerolinea: "AA",
        nombreAerolinea: "American Airlines",
      },
    ],
  },
  {
    id: "MIA-SCL",
    origen: aeropuertoFixture({ id: "MIA", iata: "MIA", nombre: "Miami International Aeropuerto", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
    destino: aeropuertoFixture({ id: "SCL", iata: "SCL", nombre: "Arturo Merino Benítez Int.", ciudad: "Santiago", coordenadas: [-70.7944, -33.393] }),
    distanciaKm: 6650,
    distanciaNm: 3590.7,
    puntualidad: puntualidadFixture(85.0, "MEDIA"),
    primaryAirline: "LATAM Chile",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "LA",
        nombreAerolinea: "LATAM Chile",
      },
      {
        codigoAerolinea: "AA",
        nombreAerolinea: "American Airlines",
      },
    ],
  },
  {
    id: "MIA-LAX",
    origen: aeropuertoFixture({ id: "MIA", iata: "MIA", nombre: "Miami International Aeropuerto", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
    destino: aeropuertoFixture({ id: "LAX", iata: "LAX", nombre: "Los Angeles Int. Aeropuerto", ciudad: "Los Angeles", coordenadas: [-118.4085, 33.9416] }),
    distanciaKm: 3760,
    distanciaNm: 2030.2,
    puntualidad: puntualidadFixture(73.6, "MEDIA"),
    primaryAirline: "American Airlines",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AA",
        nombreAerolinea: "American Airlines",
      },
    ],
  },

  // Rutas Sudamericanas Regionales
  {
    id: "GRU-SCL",
    origen: aeropuertoFixture({ id: "GRU", iata: "GRU", nombre: "São Paulo/Guarulhos Int.", ciudad: "São Paulo", coordenadas: [-46.4731, -23.4356] }),
    destino: aeropuertoFixture({ id: "SCL", iata: "SCL", nombre: "Arturo Merino Benítez Int.", ciudad: "Santiago", coordenadas: [-70.7944, -33.393] }),
    distanciaKm: 2600,
    distanciaNm: 1403.9,
    puntualidad: puntualidadFixture(88.9, "ALTA"),
    primaryAirline: "LATAM",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "LA",
        nombreAerolinea: "LATAM",
      },
      {
        codigoAerolinea: "H2",
        nombreAerolinea: "Sky Aerolinea",
      },
    ],
  },
  {
    id: "GRU-LHR",
    origen: aeropuertoFixture({ id: "GRU", iata: "GRU", nombre: "São Paulo/Guarulhos Int.", ciudad: "São Paulo", coordenadas: [-46.4731, -23.4356] }),
    destino: aeropuertoFixture({ id: "LHR", iata: "LHR", nombre: "Heathrow Aeropuerto", ciudad: "Londres", coordenadas: [-0.4543, 51.47] }),
    distanciaKm: 9480,
    distanciaNm: 5118.8,
    puntualidad: puntualidadFixture(83.4, "MEDIA"),
    primaryAirline: "British Airways",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "BA",
        nombreAerolinea: "British Airways",
      },
      {
        codigoAerolinea: "JJ",
        nombreAerolinea: "LATAM Brasil",
      },
    ],
  },
  {
    id: "GRU-CDG",
    origen: aeropuertoFixture({ id: "GRU", iata: "GRU", nombre: "São Paulo/Guarulhos Int.", ciudad: "São Paulo", coordenadas: [-46.4731, -23.4356] }),
    destino: aeropuertoFixture({ id: "CDG", iata: "CDG", nombre: "Charles de Gaulle Int.", ciudad: "París", coordenadas: [2.5479, 49.0097] }),
    distanciaKm: 9400,
    distanciaNm: 5075.6,
    puntualidad: puntualidadFixture(85.6, "ALTA"),
    primaryAirline: "Air France",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AF",
        nombreAerolinea: "Air France",
      },
      {
        codigoAerolinea: "JJ",
        nombreAerolinea: "LATAM Brasil",
      },
    ],
  },
  {
    id: "SCL-MDZ",
    origen: aeropuertoFixture({ id: "SCL", iata: "SCL", nombre: "Arturo Merino Benítez Int.", ciudad: "Santiago", coordenadas: [-70.7944, -33.393] }),
    destino: aeropuertoFixture({ id: "MDZ", iata: "MDZ", nombre: "Francisco Gabrielli", ciudad: "Mendoza", coordenadas: [-68.7929, -32.8317] }),
    distanciaKm: 200,
    distanciaNm: 108.0,
    puntualidad: puntualidadFixture(93.1, "ALTA"),
    primaryAirline: "LATAM",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "LA",
        nombreAerolinea: "LATAM",
      },
      {
        codigoAerolinea: "H2",
        nombreAerolinea: "Sky Aerolinea",
      },
    ],
  },
  {
    id: "SCL-LIM",
    origen: aeropuertoFixture({ id: "SCL", iata: "SCL", nombre: "Arturo Merino Benítez Int.", ciudad: "Santiago", coordenadas: [-70.7944, -33.393] }),
    destino: aeropuertoFixture({ id: "LIM", iata: "LIM", nombre: "Jorge Chávez Int.", ciudad: "Lima", coordenadas: [-77.1143, -12.0219] }),
    distanciaKm: 2460,
    distanciaNm: 1328.3,
    puntualidad: puntualidadFixture(83.7, "MEDIA"),
    primaryAirline: "LATAM",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "LA",
        nombreAerolinea: "LATAM",
      },
      {
        codigoAerolinea: "H2",
        nombreAerolinea: "Sky Aerolinea",
      },
    ],
  },
  {
    id: "LIM-BOG",
    origen: aeropuertoFixture({ id: "LIM", iata: "LIM", nombre: "Jorge Chávez Int.", ciudad: "Lima", coordenadas: [-77.1143, -12.0219] }),
    destino: aeropuertoFixture({ id: "BOG", iata: "BOG", nombre: "El Dorado Int.", ciudad: "Bogotá", coordenadas: [-74.1469, 4.7016] }),
    distanciaKm: 1880,
    distanciaNm: 1015.1,
    puntualidad: puntualidadFixture(57.8, "BAJA"),
    primaryAirline: "Avianca",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "AV",
        nombreAerolinea: "Avianca",
      },
      {
        codigoAerolinea: "LP",
        nombreAerolinea: "LATAM Perú",
      },
    ],
  },
  {
    id: "LHR-DXB",
    origen: aeropuertoFixture({ id: "LHR", iata: "LHR", nombre: "Heathrow Aeropuerto", ciudad: "Londres", coordenadas: [-0.4543, 51.47] }),
    destino: aeropuertoFixture({ id: "DXB", iata: "DXB", nombre: "Dubai International Aeropuerto", ciudad: "Dubái", coordenadas: [55.3644, 25.2532] }),
    distanciaKm: 5500,
    distanciaNm: 2969.8,
    puntualidad: puntualidadFixture(91.8, "ALTA"),
    primaryAirline: "Emirates",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "EK",
        nombreAerolinea: "Emirates",
      },
      {
        codigoAerolinea: "BA",
        nombreAerolinea: "British Airways",
      },
    ],
  },
  {
    id: "CDG-NRT",
    origen: aeropuertoFixture({ id: "CDG", iata: "CDG", nombre: "Charles de Gaulle Int.", ciudad: "París", coordenadas: [2.5479, 49.0097] }),
    destino: aeropuertoFixture({ id: "NRT", iata: "NRT", nombre: "Narita International Aeropuerto", ciudad: "Tokio", coordenadas: [140.3929, 35.772] }),
    distanciaKm: 9710,
    distanciaNm: 5243.0,
    puntualidad: puntualidadFixture(92.6, "ALTA"),
    primaryAirline: "ANA",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "NH",
        nombreAerolinea: "All Nippon Airways (ANA)",
      },
      {
        codigoAerolinea: "AF",
        nombreAerolinea: "Air France",
      },
    ],
  },
  {
    id: "LAX-SYD",
    origen: aeropuertoFixture({ id: "LAX", iata: "LAX", nombre: "Los Angeles Int. Aeropuerto", ciudad: "Los Angeles", coordenadas: [-118.4085, 33.9416] }),
    destino: aeropuertoFixture({ id: "SYD", iata: "SYD", nombre: "Sydney Kingsford Smith Aeropuerto", ciudad: "Sydney", coordenadas: [151.1772, -33.9461] }),
    distanciaKm: 12050,
    distanciaNm: 6506.5,
    puntualidad: puntualidadFixture(84.1, "MEDIA"),
    primaryAirline: "Qantas",
    flightType: "direct",
    aerolineas: [
      {
        codigoAerolinea: "QF",
        nombreAerolinea: "Qantas",
      },
      {
        codigoAerolinea: "UA",
        nombreAerolinea: "United Airlines",
      },
    ],
  },
];
