// Verifica el render en servidor de las rutas públicas contra una instancia real.
//
//   npm run build && npm run preview     # en otra terminal
//   npm run verificar:ssr
//
// FLYWISE_SSR_URL cambia el origen (por defecto http://127.0.0.1:3000).
// FLYWISE_SSR_DESTINO / FLYWISE_SSR_CIUDAD exigen que la ficha ya traiga la ciudad en el
// HTML (por ejemplo EZE / "Buenos Aires"); sin ellas solo se comprueban estado y shell.
const base = (process.env.FLYWISE_SSR_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const destino = process.env.FLYWISE_SSR_DESTINO ?? "EZE";
const ciudad = process.env.FLYWISE_SSR_CIUDAD;

const casos = [
  { ruta: "/", estado: 200, contiene: ["Puntualidad de Vuelos"] },
  { ruta: "/destinos", estado: 200, contiene: ["Destinos"] },
  { ruta: `/destinos/${destino}`, estado: 200, contiene: ["Destinos · FlyWise", ...(ciudad ? [ciudad] : [])] },
  // El mapa es solo de cliente: el servidor debe entregar la página sin cargar MapLibre ni Deck.gl.
  { ruta: "/explorar", estado: 200, contiene: ["Explorar rutas"] },
  { ruta: "/login", estado: 200 },
  { ruta: `/no-existe-${Date.now()}`, estado: 404 },
];

let fallos = 0;
for (const caso of casos) {
  const url = `${base}${caso.ruta}`;
  try {
    const respuesta = await fetch(url, { redirect: "manual" });
    const html = await respuesta.text();
    const problemas = [];
    if (respuesta.status !== caso.estado) problemas.push(`estado ${respuesta.status} (esperado ${caso.estado})`);
    for (const texto of caso.contiene ?? []) {
      if (!html.includes(texto)) problemas.push(`no aparece «${texto}» en el HTML inicial`);
    }
    if (problemas.length) {
      fallos++;
      console.error(`✗ ${caso.ruta}: ${problemas.join("; ")}`);
    } else {
      console.log(`✓ ${caso.ruta} (${respuesta.status})`);
    }
  } catch (error) {
    fallos++;
    console.error(`✗ ${caso.ruta}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

if (fallos) {
  console.error(`\n${fallos} comprobación(es) de SSR fallaron.`);
  process.exit(1);
}
console.log("\nEl HTML inicial de las rutas públicas ya trae su contenido.");
