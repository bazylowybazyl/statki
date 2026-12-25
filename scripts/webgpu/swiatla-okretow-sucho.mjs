// Światła okrętów, próba na sucho: cała strona podglądu (`dema/swiatla-okretow.html`) w Node, na atrapie karty i strony, z prawdziwymi
// modelami z dysku. Zajmuje ok. 40 s i nie czeka w kolejce Chrome. Przechodzi wszystkie sceny i ujęcia w każdym trybie świateł i wypisuje, ile
// świateł weszło do siatki. Łapie wyjątki JS, błędy budowy shaderów, potoki spoza rozgrzewki i użycie zniszczonych tekstur. Sprawdza też, czy
// światła zgaszone i zapalone przełącznikiem przy stojącym zegarze wracają od razu w tej samej liczbie (na tym stoi pomiar kosztu na karcie).
// NIE sprawdza WGSL na karcie ani obrazu: od tego jest `swiatla-okretow-demo.mjs`.
//   node scripts/webgpu/swiatla-okretow-sucho.mjs [--sceny SAM,RING] [--tryby nowe,stare]
// Nowy moduł świateł (`src/3d/swiatlaOkretow/index.js`) ładuje się tu tak samo jak na stronie. Kod wyjścia 1: błąd.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
import { atrapaGpu } from '../../tests/helpers/atrapaGpu.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1].split(',') : null; };
const A = atrapaGpu({ szer: 1280, wys: 720 }), G = globalThis, nic = () => {}, brak = new Set(), konsola = [];

// `import.meta.glob` to rozszerzenie Vite: podstawiamy to, co dałby Vite dla nowego modułu świateł
const NOWY = join(repo, 'src/3d/swiatlaOkretow/index.js');
registerHooks({ load(url, ctx, dalej) {
  const r = dalej(url, ctx);
  if (!url.endsWith('/dema/swiatla-okretow/swiatla.js')) return r;
  const lista = existsSync(NOWY) ? `{ nowe: () => import(${JSON.stringify(pathToFileURL(NOWY).href)}) }` : '{}';
  return { ...r, source: String(r.source).replace(/import\.meta\.glob\([^)]*\)/, lista) };
} });

// ------------------------------------------------------------------------------------------ strona i karta
const element = (id) => ({ id, style: {}, dataset: {}, children: [], textContent: '', title: '', width: 1280, height: 720, classList: { toggle: nic, add: nic, remove: nic, contains: () => false },
  appendChild(c) { this.children.push(c); }, addEventListener: nic, setAttribute: nic, setPointerCapture: nic, blur: nic, getContext: () => null, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ width: 1280, height: 720, left: 0, top: 0 }) });
const E = { gl: Object.assign(A.kanwa, element('gl'), { getContext: () => A.kontekst }) };
G.document = { getElementById: (i) => (E[i] ??= element(i)), createElement: element, createElementNS: (_n, t) => element(t), addEventListener: nic, body: element('body'), documentElement: element('html'), head: element('head'), visibilityState: 'visible', hidden: false, querySelector: () => null, querySelectorAll: () => [] };
Object.assign(G, { window: G, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, localStorage: { getItem: () => null, setItem: nic, removeItem: nic },
  location: { search: '', href: 'http://localhost/dema/swiatla-okretow.html', pathname: '/dema/swiatla-okretow.html', hostname: 'localhost' } });
G.addEventListener ??= nic; G.removeEventListener ??= nic;
A.device.limits = new Proxy(A.device.limits, { get: (t, k) => t[k] ?? 16 });
G.navigator.gpu.requestAdapter = async () => ({ features: new Set(['timestamp-query', 'float32-filterable']), limits: A.device.limits, info: {}, requestDevice: async () => A.device });
let raf = [];
G.requestAnimationFrame = (f) => raf.push(f);
G.requestIdleCallback = (f) => setTimeout(() => f({ timeRemaining: () => 8, didTimeout: false }), 0); G.cancelIdleCallback = nic;
G.Request = class { constructor(u) { this.url = String(u); } };
G.fetch = async (co) => {
  let p = decodeURIComponent(String(co?.url ?? co).split('?')[0]).replace(/^file:\/\/\//, '').replace(/^http:\/\/localhost/, '');
  if (!/^[A-Za-z]:/.test(p)) p = [join(repo, 'public', p), join(repo, p)].find((q) => existsSync(q)) ?? p;
  if (!existsSync(p) || statSync(p).isDirectory()) { brak.add(p); return { ok: false, status: 404, headers: { get: () => 'text/html' }, text: async () => '' }; }
  const b = readFileSync(p);
  return { ok: true, status: 200, headers: { get: () => 'application/octet-stream' }, json: async () => JSON.parse(b), text: async () => b.toString('utf8'), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), blob: async () => new Blob([b]) };
};
G.createImageBitmap = async () => ({ width: 4, height: 4, close: nic });
const kontekst2d = () => new Proxy({}, { set: (t, k, v) => { t[k] = v; return true; }, get: (t, k) => {
  if (k in t) return t[k];
  if (k === 'getImageData' || k === 'createImageData') return (x, y, w = x, h = y) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
  return k === 'measureText' ? () => ({ width: 10 }) : String(k).startsWith('create') ? () => ({ addColorStop: nic }) : nic;
} });
G.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return kontekst2d(); } };
G.Worker = class { postMessage() {} addEventListener() {} terminate() {} };     // faza krawędzi, widoczność belek i mapy planet zostają w stanie startowym
console.warn = nic;
console.error = (...a) => konsola.push(a.map((x) => x?.stack || String(x)).join(' ').slice(0, 1200));
process.removeAllListeners('warning');     // uwagi samego Node (np. o package.json) idą przez console.error, a to nie są błędy strony
process.on('unhandledRejection', (e) => konsola.push(`Promise: ${e?.stack || e}`));

// ------------------------------------------------------------------------------------------ przebieg
const t0 = performance.now(), klatka = async () => { const L = raf; raf = []; for (const f of L) f(performance.now()); await new Promise((r) => setTimeout(r, 0)); };
await import('../../dema/swiatla-okretow/scena.js');
const H = G.__swiatla;
H.limit = 0;     // atrapa nie ma ekranu ani taktu
while (!H.ready && !H.error && performance.now() - t0 < 300000) await klatka();
if (!H.ready) { console.log(`strona nie wstała: ${H.error ?? 'limit czasu'}\n${konsola.join('\n')}`); process.exit(1); }
const czekaj = async (p) => { let k = false; p.then(() => { k = true; }, (e) => { k = true; konsola.push(`Hak: ${e?.stack || e}`); }); while (!k) await klatka(); };
console.log(`strona wstała w ${Math.round(performance.now() - t0)} ms`);
for (const t of arg('tryby') ?? H.stats().swiatla.dostepne.filter((x) => x !== 'bez')) {
  await czekaj(H.tryb(t));
  for (const id of arg('sceny') ?? Object.keys(H.sceny)) {
    const sc = H.sceny[id], opis = (n) => { const s = H.stats(); console.log(`${t} ${id}/${n}: okręty ${s.okrety}, wieże ${s.wieze}, Słońce ${s.slonce}, światła siatki ${s.siatka.swiatla}, ${JSON.stringify(s.swiatla[t])}`); };
    // kolejność jak w narzędziu na karcie: jedno przewinięcie na scenę, reflektor za myszą od zera
    for (let u = 0; u < sc.ujecia.length; u++) {
      if (u && !sc.szukacz[u]) await czekaj(H.ujecie(u)); else await czekaj(H.scena({ id, ujecie: u }));
      if (sc.klatki) for (const c of sc.klatki) { await czekaj(H.przewin(c)); opis(c); } else { await czekaj(H.przewin(1)); opis(sc.ujecia[u]); }
    }
    if (sc.klatki || t === 'bez') continue;
    const ile = () => H.stats().siatka.swiatla, z = ile();
    await czekaj(H.tryb('bez')); const b = ile();
    await czekaj(H.tryb(t)); const p = ile();
    if (p !== z || b >= z) konsola.push(`${t} ${id}: światła w siatce ${z}, zgaszone ${b}, znów zapalone ${p}: przy stojącym zegarze mają wrócić od razu`);
  }
}
await czekaj(H.tryb('bez'));
const s = H.stats(), zle = [...new Set([...s.bledy, ...konsola])];
console.log(`potoki spoza rozgrzewki: ${s.pipelineSync} ${s.pipelineSyncNazwy.join(' | ')}\nbrak plików: ${[...brak].join(', ') || 'nic'}\nusterki karty: ${A.zle.slice(0, 5).join(' | ') || 'żadnych'}\nbłędy: ${zle.length ? `\n${zle.slice(0, 10).join('\n---\n')}` : 'żadnych'}`);
process.exit(zle.length || s.pipelineSync || A.zle.length ? 1 : 0);
