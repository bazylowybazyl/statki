// Budowle techniczne ringu Terra Novy (doki, wyrwa transportowa, krawędzie kanału) — te same kadry gry przed zmianą i po niej.
//   node scripts/webgpu/ring21-technika.mjs [--out .tmp/ring-technika] [--kadry kanal-orc,wneki] [--rozm 1920x1080] [--karta 60]
//     [--wersje przed,po]                wersje po kolei w jednym Chrome, każda do własnego podkatalogu (domyślnie po)
//     [--baza .tmp/ring-technika/baza]   w wersji „przed” pliki z tego katalogu (te same ścieżki co w repo) zastępują bieżące
//     [--lot 1]                          na koniec przelot kanałem: pipeline'y zbudowane w klatce i skoki klatek
//     [--wymus 'nazwa=0']                bez podanych siatek przęseł (po przecinku), żeby zmierzyć ich koszt
//     [--bezZaru 1]                      wygasza żar poszycia gracza (ogień wejścia w atmosferę) i wypisuje jego wartości przed wygaszeniem
// Miejsca w sektorach ringu (przęsłach od R01), kamera gry albo wolna: { obrot od kursu [°, + w lewo], kat od pionu, wysokosc kadru [m], wzdluz, bok, nad }.
// Kod wyjścia 1: błąd strony, konsoli albo pipeline zbudowany w klatce.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), OUT = join(repo, args.out || '.tmp/ring-technika'), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number);
const NOC = 7857;     // cztery elektrownie ORC pod rząd blisko środka cienia Ziemi
export const KADRY = {
  'kanal-orc': { s: 63.55 },
  'kanal-doki': { s: 59.4 },
  'port': { s: -4.49 },
  'przeladunek': { s: 12.75, z: -350 },
  'hala': { s: 19.35 },
  'brama': { s: -9.5, bok: 8950, wbok: true },
  'zaplecze-r01': { s: 8.2, kam: { obrot: 75, kat: 62, wysokosc: 4200, wzdluz: 500, bok: 5200, nad: -350 } },
  'wneki': { s: 64.5, z: -300, kam: { obrot: 66, kat: 83, wysokosc: 1250, wzdluz: 20, bok: 1400, nad: -1290 } },
  'wneki-miasto': { s: 64.5, z: -300, kam: { obrot: -66, kat: 83, wysokosc: 1250, wzdluz: 20, bok: -1400, nad: -1290 } },
  'doki-bliska': { s: 64.5, kam: { obrot: 48, kat: 80, wysokosc: 1150, wzdluz: 420, bok: 1950, nad: -430 } },
  'krawedz-bliska': { s: 64.5, kam: { obrot: 24, kat: 76, wysokosc: 620, wzdluz: 500, bok: 1540, nad: -590 } },
  'miasto-bliska': { s: 64.5, kam: { obrot: -30, kat: 78, wysokosc: 900, wzdluz: 500, bok: -1650, nad: -560 } },
  'z-gory': { s: 64.5, kam: { obrot: 0, kat: 34, wysokosc: 5200, wzdluz: 300, bok: 1900, nad: -500 } },
  'pochylnia': { s: 68.5, kam: { obrot: 62, kat: 80, wysokosc: 2100, wzdluz: 0, bok: 2300, nad: -250 } },
  'kosmos': { s: 64.5, bok: 15500, z: 300, kam: { obrot: -118, kat: 78, wysokosc: 5200, wzdluz: 500, bok: -3600, nad: -1500 } },
  'daleko': { s: 64.5, kam: { obrot: 8, kat: 66, wysokosc: 15000, wzdluz: 2500, bok: 1200, nad: -400 } },
  'noc-kanal': { s: NOC + .55 },
  'noc-wneki': { s: NOC + 1.5, z: -300, kam: { obrot: 66, kat: 83, wysokosc: 1250, wzdluz: 20, bok: 1400, nad: -1290 } },
  'noc-bliska': { s: NOC + 1.5, kam: { obrot: 48, kat: 80, wysokosc: 1150, wzdluz: 420, bok: 1950, nad: -430 } },
  'noc-miasto': { s: NOC + 1.5, kam: { obrot: -30, kat: 78, wysokosc: 900, wzdluz: 500, bok: -1650, nad: -560 } },
  'noc-daleko': { s: NOC + 1.5, kam: { obrot: 8, kat: 66, wysokosc: 15000, wzdluz: 2500, bok: 1200, nad: -400 } }
};
const WYBRANE = args.kadry ? String(args.kadry).split(',') : Object.keys(KADRY);
const WERSJE = String(args.wersje || 'po').split(',');

/** Vite z podmianą plików z kopii: moduły i manifesty przez `load`, modele GLB z serwera. */
async function serwerBazy(katalog) {
  const { createServer } = await import('vite');
  const zKopii = (sciezka) => { const p = decodeURIComponent(sciezka.split('?')[0]).replace(/\\/g, '/'), i = p.search(/\/(src|assets)\//); const f = i < 0 ? null : join(katalog, p.slice(i + 1)); return f && existsSync(f) ? f : null; };
  const wtyczka = { name: 'ring21-technika-baza', enforce: 'pre', load(id) { const f = /\.(js|json)(\?|$)/.test(id) && zKopii(id); return f ? readFileSync(f, 'utf8') : null; },
    configureServer(s) { s.middlewares.use((q, r, n) => { const f = /\.glb(\?|$)/.test(q.url) && zKopii(q.url); if (!f) return n(); console.log('baza:', q.url); r.setHeader('Content-Type', 'model/gltf-binary'); r.end(readFileSync(f)); }); } };
  const server = await createServer({ root: repo, logLevel: 'error', plugins: [wtyczka], server: { port: 5810 + Math.floor(Math.random() * 30), strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } });
  await server.listen(); return { server, base: `http://localhost:${server.httpServer.address().port}` };
}
const chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome);
let server = null;
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server?.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
let kod = 0, raport = null;
const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
/** Mediana czasu karty i procesora z `n` klatek postoju. */
const KARTA = (n) => `const C = window.Core3D, m = (a, q = .5) => { const b = a.filter((x) => x >= 0).sort((x, y) => x - y); return b.length ? +b[Math.floor((b.length - 1) * q)].toFixed(3) : null; }, id = [], c = [], g = [];
  for (let i = 0; i < ${n}; i++) { await h.runFrames(1); c.push(h.stats().klatka.cpuMs); id.push(C.gpuFrameId); g.push(-1); for (let j = Math.max(0, i - 40); j <= i; j++) if (g[j] < 0) g[j] = C.gpuFrameMsOf(id[j]); }
  const p = h.stocznia.przesla?.() ?? null; return { kartaMs: m(g), kartaDecyl: m(g, .1), cpuMs: m(c), rysunki: h.stats().klatka.rysunki, trojkaty: C.lastFrameRenderInfo?.total?.triangles ?? null };`;

async function wersja(nazwaWersji) {
  const out = join(OUT, nazwaWersji), przed = nazwaWersji === 'przed'; let base;
  mkdirSync(out, { recursive: true }); logi.clear?.();
  raport = { wersja: nazwaWersji, czas: new Date().toISOString(), rozm: [W, H], kadry: {}, uwagi: [] };
  ({ server, base } = przed ? await serwerBazy(join(repo, args.baza || '.tmp/ring-technika/baza')) : await startVite(5810 + Math.floor(Math.random() * 30)));
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy${args.query ? '&' + args.query : ''}` });
  for (;;) {
    const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null);
    if (s?.error) throw new Error('strona: ' + s.error);
    if (s?.ready) break;
    if (Date.now() - t0 > 400000) throw new Error('strona nie wstała');
    await sleep(500);
  }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await js("document.body.classList.add('bez-hud'); await h.runFrames(30); return 1");
  if (args.wymus) await js(`const G = h.wnetrze.Core3D.scene.getObjectByName('RingStocznia'); for (const n of ${JSON.stringify(String(args.wymus).split(',').map((q) => q.split('=')[0]))}) for (const m of G.children) if (m.name === 'RingStocznia:21:' + n) Object.defineProperty(m, 'visible', { get: () => false, set() {} }); return 1`);
  if (args.bezZaru) console.log('żar poszycia:', JSON.stringify(await js(`const P = h.wnetrze.okr3d?.obrazGracza?.()?.partie, U = P?.u; if (!U?.zar) return 'brak żaru'; const s = h.stats(), w = { zar: U.zar.value.toArray().map(String), ogien: U.ogien.value.toArray().map(String), gracz: s.gracz?.pozycja };
    P.ustawZar(null); P.ustawZar = () => {}; return w`)));
  for (const nazwa of WYBRANE) {
    const q = KADRY[nazwa]; if (!q) { zle('nieznany kadr ' + nazwa); continue; }
    const w = await js(`const { u, F, kam } = h.wnetrze, st = h.stocznia.stan(), o = st.orbita, c = st.srodekRingu, q = ${JSON.stringify(q)};
      h.ustaw({ pauza: false, klawisze: [] });
      const a = o.kat - q.s * o.krok / o.r, r = o.r + (q.bok || 0), kurs = a - Math.PI / 2 - (q.wbok ? Math.PI / 2 : 0);
      await F.ustawGracza(c.x + r * Math.cos(a) - u.X, c.y + r * Math.sin(a) - u.Y, q.z || 0, kurs); await h.runFrames(8);
      if (q.kam) { const v = q.kam, k = kam, C = Math.cos(kurs), S = Math.sin(kurs); h.kamera({ tryb: 'wolna' }); if (k.ring) k.ring.podglad = false;
        h.kamera({ az: kurs * 180 / Math.PI - 90 + v.obrot, kat: v.kat, zoom: k.viewH / v.wysokosc / Math.exp((k.bitwa?.log || 0) + (k.ring?.log || 0)), przes: [v.wzdluz * C - v.bok * S, v.wzdluz * S + v.bok * C, v.nad - (q.z || 0)] }); }
      else { h.kamera({ tryb: 'wolna' }); h.kamera({ zoom: kam.viewH / 4800 }); h.kamera({ tryb: 'zablokowana' }); }
      await h.runFrames(10); return { kurs };`);
    await sleep(q.kam ? 2600 : 4200);
    await js('h.ustaw({ pauza: true }); await h.runFrames(8); return 1');
    await screenshotPng(cdp, join(out, nazwa + '.png'));
    const m = await js(KARTA(Number(args.karta) || 60)), s = await js('const s = h.stats(), k = s.kamera; return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy, odl: k.odleglosc, kat: k.kat, gracz: s.gracz?.pozycja }');
    raport.kadry[nazwa] = { ...m, odl: s.odl, kat: s.kat, gracz: s.gracz };
    console.log(nazwa.padEnd(16), `karta ${m.kartaMs} ms (decyl ${m.kartaDecyl})  procesor ${m.cpuMs} ms  trójkąty ${m.trojkaty}  rysunki ${m.rysunki}  oko ${Math.round(s.odl)} m / ${s.kat.toFixed(1)}°`);
    if (s.bledy?.length) zle(`${nazwa}: ${JSON.stringify(s.bledy).slice(0, 400)}`);
    if (s.sync) zle(`${nazwa}: pipeline w klatce ${s.sync} ${JSON.stringify(s.nazwy).slice(0, 300)}`);
  }
  if (args.lot && !przed) {
    raport.lot = await js(`const { u, F, kam } = h.wnetrze, st = h.stocznia.stan(), o = st.orbita, c = st.srodekRingu, a = o.kat - 41.5 * o.krok / o.r; h.ustaw({ pauza: false });
      await F.ustawGracza(c.x + o.r * Math.cos(a) - u.X, c.y + o.r * Math.sin(a) - u.Y, 0, a - Math.PI / 2); h.kamera({ tryb: 'zablokowana' }); await h.runFrames(30); h.ustaw({ klawisze: ['KeyW'] });
      const k = [], C = window.Core3D, t0 = performance.now(); let p = t0; while (performance.now() - t0 < ${1000 * (Number(args.lot) > 1 ? Number(args.lot) : 25)}) { await h.runFrames(1); const q = performance.now(); k.push(q - p); p = q; } h.ustaw({ klawisze: [], pauza: true });
      k.sort((x, y) => x - y); const s = h.stats(); return { klatek: k.length, mediana: k[k.length >> 1], p99: k[Math.floor(k.length * .99)], max: k[k.length - 1], sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy, bledy: s.bledy }`, 180000);
    console.log('lot', JSON.stringify(raport.lot)); if (raport.lot.sync || raport.lot.bledy.length) zle('lot: ' + JSON.stringify(raport.lot).slice(0, 400));
  }
  for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 500));
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await cdp.send('Page.navigate', { url: 'about:blank' }); await server.close(); server = null;
}
for (const w of WERSJE) { console.log('== ' + w); try { await wersja(w); } catch (e) { zle(String(e?.stack || e)); } }
await zamknij();
console.log(kod ? 'BŁĄD' : 'OK', OUT);
process.exit(kod);
