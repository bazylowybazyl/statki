// LEWA STRONA RINGU w prawdziwej grze: te same kadry przed zmianą i po niej, czas karty z pokładem i bez, pamięć strony, pipeline'y w klatce.
//   node scripts/webgpu/lewa21-gra.mjs [--out .tmp/lewa21/obraz] [--kadry start,M2] [--rozm 1280x720] [--karta 40] [--wersja po] [--czekaj 3000]
//     [--root <katalog>]     strona z innej kopii repozytorium (stan „przed”), wyniki dalej do --out
//     [--koszt 1]            czas karty z lewą stroną i bez niej (na zmianę w jednym uruchomieniu, w tych samych klatkach)
//     [--kolej 1]            otwory i hala bez szyn: jak pokład wygląda, gdy obraz toru powie, że szyny leżą
//     [--lot 12]             na koniec lot kanałem: pipeline'y zbudowane w klatce i skoki klatek
// Miejsca podane w metrach od R01 (`s`) i od osi kanału (`bok`), kamera gry albo wolna: { obrot od kursu [°, + w lewo], kat od pionu, wysokosc kadru [m], wzdluz, bok, nad }.
// Kod wyjścia 1: błąd strony, konsoli albo pipeline zbudowany w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), WERSJA = String(args.wersja || 'po'), OUT = join(resolve(repo, args.out || '.tmp/lewa21/obraz'), WERSJA), [W, H] = String(args.rozm || '1280x720').split('x').map(Number);
export const KADRY = {
  start: { start: true },
  'po-skrecie': { s: -18000 },
  'km-13': { s: -13500 },
  'km-13-w-lewo': { s: -13500, kam: { obrot: 42, kat: 80, wysokosc: 2600, wzdluz: 300, bok: 900, nad: 250 } },
  M2: { s: 112600 },
  'M2-parking': { s: 113500, kam: { obrot: 38, kat: 74, wysokosc: 3600, wzdluz: 400, bok: 1500, nad: 200 } },
  dok: { s: 141000 },
  'brama-G': { s: 144900, bok: 9900, wbok: true },
  poklad: { s: -12300, bok: 5300, z: -420, kam: { obrot: 25, kat: 84, wysokosc: 420, wzdluz: 0, bok: 0, nad: 0 } },
  parking: { s: 118000, bok: 6400, z: -300, kam: { obrot: 60, kat: 70, wysokosc: 900, wzdluz: 0, bok: 0, nad: -260 } },
  'od-kosmosu': { s: 114000, bok: 16500, z: 900, kam: { obrot: -122, kat: 66, wysokosc: 6000, wzdluz: 600, bok: -8200, nad: -700 } },
  'z-gory': { s: 114000, kam: { obrot: 0, kat: 34, wysokosc: 9000, wzdluz: 300, bok: 3900, nad: -500 } },
  orbita: { s: 114000, bok: 3000, z: 2000, kam: { obrot: 20, kat: 42, wysokosc: 110000, wzdluz: 0, bok: 0, nad: 0 } },
  reszta: { s: 5676000 }, 'port-szyny': { s: -14600, kolej: true, kam: { obrot: 40, kat: 78, wysokosc: 3400, wzdluz: 1400, bok: 2300, nad: -250 } },
  'noc-kanal': { s: 14864000 }, 'noc-pokład': { s: 14864000, kam: { obrot: 38, kat: 74, wysokosc: 3600, wzdluz: 400, bok: 1500, nad: 200 } }
};
const WYBRANE = args.kadry ? String(args.kadry).split(',') : Object.keys(KADRY);
mkdirSync(OUT, { recursive: true });
const chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome); let server = null, kod = 0;
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server?.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t)), raport = { wersja: WERSJA, rozm: [W, H], kadry: {}, uwagi: [] };
const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
/** Mediana czasu karty i procesora z `n` klatek postoju; z `koszt` — osobno klatki bez lewej strony. */
const KARTA = (n, koszt) => `const C = window.Core3D, m = (a, q = .5) => { const b = a.filter((x) => x >= 0).sort((x, y) => x - y); return b.length ? +b[Math.floor((b.length - 1) * q)].toFixed(3) : null; }, id = [], c = [], g = [], bez = [], G = h.wnetrze.Core3D.scene.getObjectByName('RingStocznia'), L = G.children.filter((q) => q.name.includes(':lewa:')), P = L.filter((q) => q.name.endsWith(':pokład'));
  const wyl = new Set(), blokuj = (lista, tak) => { for (const q of lista) if (tak) { if (!wyl.has(q)) { wyl.add(q); q.layers.disableAll(); } } else if (wyl.delete(q)) q.layers.set(0); };
  const serie = ${koszt ? '[[[], 0], [P, 1], [L, 2]]' : '[[[], 0]]'}, wynik = {};
  for (let i = 0; i < ${n} * serie.length; i++) { const [lista, nr] = serie[Math.floor(i / 8) % serie.length]; blokuj(L, false); blokuj(lista, true); await h.runFrames(1); c.push(h.stats().klatka.cpuMs); id.push(C.gpuFrameId); bez.push(i % 8 < 2 ? -1 : nr); g.push(-1); for (let j = Math.max(0, i - 40); j <= i; j++) if (g[j] < 0) g[j] = C.gpuFrameMsOf(id[j]); }
  blokuj(L, false); const w = (nr) => m(g.filter((_, i) => bez[i] === nr)); return { kartaMs: w(0), bezPokladuMs: w(1), bezLewejMs: w(2), cpuMs: m(c), rysunki: h.stats().klatka.rysunki, trojkaty: C.lastFrameRenderInfo?.total?.triangles ?? null, lewa: (() => { const s = h.stocznia.stan().obraz?.przesla?.lewa; return s ? { rysunki: s.rysunki, trojkaty: s.trojkaty, brak: s.brak, statki: s.statki, wRuchu: s.wRuchu } : null; })(), przesla: h.stocznia.stan().obraz?.przesla?.trojkaty };`;

try {
  let base; ({ server, base } = args.root ? await (async () => { const { createServer } = await import('vite'); const s = await createServer({ root: resolve(args.root), logLevel: 'error', server: { port: 5840 + Math.floor(Math.random() * 30), strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } }); await s.listen(); return { server: s, base: `http://localhost:${s.httpServer.address().port}` }; })() : await startVite(5840 + Math.floor(Math.random() * 30)));
  const t0 = Date.now(); await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy${args.query ? '&' + args.query : ''}` });
  for (;;) { const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null); if (s?.error) throw new Error('strona: ' + s.error); if (s?.ready) break; if (Date.now() - t0 > 400000) throw new Error('strona nie wstała'); await sleep(500); }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`); await js("document.body.classList.add('bez-hud'); await h.runFrames(30); return 1"); if (args.kolej) await js('h.stocznia.lewa?.()?.kolej(true); await h.runFrames(4); return 1');
  for (const nazwa of WYBRANE) {
    const q = KADRY[nazwa]; if (!q) { zle('nieznany kadr ' + nazwa); continue; }
    if (!q.start) await js(`const { u, F, kam } = h.wnetrze, st = h.stocznia.stan(), o = st.orbita, c = st.srodekRingu, q = ${JSON.stringify(q)}; h.ustaw({ pauza: false, klawisze: [] });
      const a = o.kat - q.s / o.r, r = o.r + (q.bok || 0), kurs = a - Math.PI / 2 - (q.wbok ? Math.PI / 2 : 0); await F.ustawGracza(c.x + r * Math.cos(a) - u.X, c.y + r * Math.sin(a) - u.Y, q.z || 0, kurs); await h.runFrames(8);
      if (q.kam) { const v = q.kam, k = kam, C = Math.cos(kurs), S = Math.sin(kurs); h.kamera({ tryb: 'wolna' }); if (k.ring) k.ring.podglad = false; h.kamera({ az: kurs * 180 / Math.PI - 90 + v.obrot, kat: v.kat, zoom: k.viewH / v.wysokosc / Math.exp((k.bitwa?.log || 0) + (k.ring?.log || 0)), przes: [v.wzdluz * C - v.bok * S, v.wzdluz * S + v.bok * C, v.nad - (q.z || 0)] }); }
      else { h.kamera({ tryb: 'wolna' }); h.kamera({ zoom: kam.viewH / 4800 }); h.kamera({ tryb: 'zablokowana' }); } await h.runFrames(10); return 1;`);
    if (q.kolej) await js('h.stocznia.lewa?.()?.kolej(true); return 1');      // hala, maszty i otwory; bez tego stan taki, jaki ustawił obraz toru
    await sleep(q.start ? 400 : Number(args.czekaj) || (q.kam ? 1800 : 3600)); await js('h.ustaw({ pauza: true }); await h.runFrames(12); return 1'); await screenshotPng(cdp, join(OUT, nazwa + '.png'));
    const m = await js(KARTA(Number(args.karta) || 40, !!args.koszt)), s = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); raport.kadry[nazwa] = m;
    console.log(nazwa.padEnd(14), `karta ${m.kartaMs} ms${args.koszt ? ` (bez pokładu ${m.bezPokladuMs}, bez lewej ${m.bezLewejMs})` : ''}  procesor ${m.cpuMs} ms  trójkąty ${m.trojkaty}  rysunki ${m.rysunki}  lewa ${JSON.stringify(m.lewa)}  przęsła ${m.przesla}`);
    if (s.bledy?.length) zle(`${nazwa}: ${JSON.stringify(s.bledy).slice(0, 600)}`); if (s.sync) zle(`${nazwa}: pipeline w klatce ${s.sync} ${JSON.stringify(s.nazwy).slice(0, 400)}`);
  }
  if (args.lot) {
    raport.lot = await js(`const { u, F, kam } = h.wnetrze, st = h.stocznia.stan(), o = st.orbita, c = st.srodekRingu, a = o.kat - 104000 / o.r; h.ustaw({ pauza: false }); await F.ustawGracza(c.x + o.r * Math.cos(a) - u.X, c.y + o.r * Math.sin(a) - u.Y, 0, a - Math.PI / 2); h.kamera({ tryb: 'zablokowana' }); await h.runFrames(30); h.ustaw({ klawisze: ['KeyW'] });
      const k = [], t0 = performance.now(); let p = t0; while (performance.now() - t0 < ${1000 * (Number(args.lot) > 1 ? Number(args.lot) : 12)}) { await h.runFrames(1); const q = performance.now(); k.push(q - p); p = q; } h.ustaw({ klawisze: [], pauza: true }); k.sort((x, y) => x - y); const s = h.stats(); return { klatek: k.length, mediana: k[k.length >> 1], p99: k[Math.floor(k.length * .99)], max: k[k.length - 1], sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy, bledy: s.bledy, cien: h.stocznia.lewa?.()?.cien.stan }`, 180000);
    console.log('lot', JSON.stringify(raport.lot)); if (raport.lot.sync || raport.lot.bledy.length) zle('lot: ' + JSON.stringify(raport.lot).slice(0, 400));
  }
  raport.pamiec = await js(`const m = performance.memory, C = window.Core3D, R = C.renderer.info.memory; return { sterta: Math.round(m.usedJSHeapSize / 1e6), zadeklarowana: Math.round(m.totalJSHeapSize / 1e6), geometrie: R.geometries, tekstury: R.textures, lewa: h.stocznia.lewa?.()?.stan ?? null }`); console.log('pamięć', JSON.stringify(raport.pamiec));
  for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 900));
} catch (e) { zle(String(e?.stack || e)); }
writeFileSync(join(OUT, 'raport.json'), JSON.stringify(raport, null, 1)); await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', OUT); process.exit(kod);
