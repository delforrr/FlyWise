// Mide latencia de las lecturas públicas contra una API en marcha (T18).
// Uso: node scripts/bench-lecturas.mjs [urlBase] [repeticiones]
// Solo lee: no crea ni modifica datos. Con la caché activa la 1.ª petición es
// un fallo y el resto son aciertos; se reporta "frío" (1.ª) y p50/p95 en caliente,
// secuencial y con 20 concurrentes. Los resultados dependen de los datos de la base.
const base = process.argv[2] ?? 'http://localhost:3001/api';
const n = Number(process.argv[3] ?? 40);
const rutas = [
  '/metricas/mapa/opciones',
  '/metricas/resumen',
  '/rutas/globales?mode=global&limit=50',
  '/rutas/globales?mode=global&limit=100',
];

const pct = (v, p) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor((p / 100) * v.length))];
async function una(ruta) {
  const t = performance.now();
  const r = await fetch(base + ruta);
  const bytes = (await r.arrayBuffer()).byteLength;
  return { ms: performance.now() - t, status: r.status, bytes };
}
async function concurrente(ruta, c) {
  const out = [];
  await Promise.all(Array.from({ length: c }, async () => {
    for (let i = 0; i < n / c; i++) out.push(await una(ruta));
  }));
  return out;
}
const f = (x) => x.toFixed(1);
console.log('ruta | estado | bytes | frío ms | p50/p95 (1) | p50/p95 (20)');
for (const ruta of rutas) {
  const frio = await una(ruta);
  const sec = [];
  for (let i = 0; i < n; i++) sec.push(await una(ruta));
  const con = await concurrente(ruta, 20);
  const m = (x) => x.map((e) => e.ms);
  console.log([ruta, frio.status, frio.bytes, f(frio.ms),
    `${f(pct(m(sec), 50))}/${f(pct(m(sec), 95))}`,
    `${f(pct(m(con), 50))}/${f(pct(m(con), 95))}`].join(' | '));
}
