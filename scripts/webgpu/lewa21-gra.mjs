// LEWA STRONA RINGU w prawdziwej grze: te same kadry przed zmianą i po niej, czas karty z pokładem i bez, pamięć strony, pipeline'y w klatce.
//   node scripts/webgpu/lewa21-gra.mjs [--out .tmp/lewa21/obraz] [--kadry start,M2] [--rozm 1280x720] [--karta 40] [--wersja po] [--czekaj 3000]
//     [--root <katalog>]     strona z innej kopii repozytorium (stan „przed”), wyniki dalej do --out
//     [--koszt 1]            czas karty z lewą stroną i bez niej (na zmianę w jednym uruchomieniu, w tych samych klatkach)
//     [--kolej 1]            otwory i hala bez szyn: jak pokład wygląda, gdy obraz toru powie, że szyny leżą
//     [--lot 12]             lot kanałem tyle sekund: czasy klatek, karty i kroku fizyki, pipeline'y zbudowane w klatce; [--lotOd 104000] skąd [m]
//     [--sciany 1]           klawiszami w kolizje: otarcie o keję, nalot na halę stacji, na parking i na zjazd, zrzuty uderzeń i szkody okrętu
// Kadry kształtu (`mur-…`) mają własne oko: { okret, oko, cel } w osiach ringu [s, bok, z], `noc` obraca Słońce (`okoRingu.mjs`); działają też na kopii sprzed zmiany.
// Miejsca podane w metrach od R01 (`s`) i od osi kanału (`bok`), kamera gry albo wolna: { obrot od kursu [°, + w lewo], kat od pionu, wysokosc kadru [m], wzdluz, bok, nad }.
// Kod wyjścia 1: błąd strony, konsoli albo pipeline zbudowany w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { OKO, ustawOko } from './okoRingu.mjs';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), WERSJA = String(args.wersja || 'po'), OUT = join(resolve(repo, args.out || '.tmp/lewa21/obraz'), WERSJA), [W, H] = String(args.rozm || '1280x720').split('x').map(Number);
const G4 = 144780;      // oś bramy G0004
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
  'mur-kanal': { okret: [122600, 0, -200], oko: [120300, -250, 1150], cel: [126500, 1500, -700] }, 'mur-kanal-wstecz': { okret: [163000, 0, -200], oko: [165300, -250, 1150], cel: [159100, 1500, -700] },
  'mur-dolot': { okret: [G4, 24000, -300], oko: [G4 - 4200, 27500, 900], cel: [G4 - 2600, 9500, -1300] }, 'mur-od-kosmosu': { okret: [126000, 15000, -900], oko: [118500, 15500, 900], cel: [126000, 6600, -1500] }, 'mur-z-gory': { okret: [125000, 16000, 0], oko: [122500, 7000, 9500], cel: [131000, 5600, -900] },
  'mur-spod': { okret: [125000, 14000, -5000], oko: [125000, 9000, -8000], cel: [131500, 5200, -3300] }, 'mur-spod-z-bliska': { okret: [125000, 14000, 0], oko: [133300, 7900, -5200], cel: [135800, 6900, -3400] }, 'mur-skos': { okret: [128000, 14000, 0], oko: [131800, 9300, 500], cel: [136300, 7600, -1100] }, 'mur-skos-poklad': { okret: [128000, 14000, 0], oko: [134300, 4300, -420], cel: [138000, 7000, -900] },
  'mur-parking': { okret: [109000, 17000, 0], oko: [106200, 13800, 700], cel: [109300, 7800, -900] }, 'mur-start': { okret: [-17974, 21500, 0], oko: [-22500, 17800, 1500], cel: [-15500, 9000, -1300] }, 'mur-doki': { okret: [-45000, 17000, 0], oko: [-53500, 14500, 1200], cel: [-47000, 9000, -1500] }, 'mur-brama-miasta': { okret: [300000, 17000, 0], oko: [294500, 15500, 1600], cel: [301500, 8000, -1500] }, 'mur-koniec-miasta': { okret: [-66000, 17000, 0], oko: [-69500, 15000, 1300], cel: [-62500, 9500, -1500] },
  'mur-orbita': { okret: [120000, 15000, 2000], oko: [118000, 40000, 130000], cel: [132000, 5000, -900] }, 'mur-orbita-335': { okret: [120000, 15000, 2000], oko: [110000, 90000, 334000], cel: [130000, 4000, -900] },
  'noc-mur-kanal': { noc: true, okret: [122600, 0, -200], oko: [120300, -250, 1150], cel: [126500, 1500, -700] }, 'noc-mur-od-kosmosu': { noc: true, okret: [126000, 15000, -900], oko: [118500, 15500, 900], cel: [126000, 6600, -1500] }, 'noc-mur-z-gory': { noc: true, okret: [125000, 16000, 0], oko: [122500, 7000, 9500], cel: [131000, 5600, -900] }, 'noc-mur-spod': { noc: true, okret: [125000, 14000, -5000], oko: [125000, 9000, -8000], cel: [131500, 5200, -3300] }, 'noc-mur-orbita': { noc: true, okret: [120000, 15000, 2000], oko: [118000, 40000, 130000], cel: [132000, 5000, -900] },
  // sąsiedzi, którzy mają wyglądać jak dotąd, i miejsca na styku z koleją
  zajezdnia: { s: -13300, kam: { obrot: -52, kat: 58, wysokosc: 2700, wzdluz: -1250, bok: 3300, nad: -640 } }, 'port-z-gory': { s: -14500, kam: { obrot: 0, kat: 32, wysokosc: 9500, wzdluz: 1600, bok: 4300, nad: -600 } }, 'port-parking': { s: -14600, kam: { obrot: 24, kat: 66, wysokosc: 3600, wzdluz: 2300, bok: 6600, nad: -600 } }, wykop: { s: 131500, kam: { obrot: 26, kat: 76, wysokosc: 2600, wzdluz: 1500, bok: 2700, nad: -500 } }, 'rampa-portu': { s: 38500, kurs: 180, kam: { obrot: 0, kat: 68, wysokosc: 3200, wzdluz: 2600, bok: 0, nad: -1500 } },
  'miasto-A': { s: 60000, kam: { obrot: -58, kat: 72, wysokosc: 7000, wzdluz: 1500, bok: -5200, nad: 0 } }, 'R01-od-kosmosu': { s: -3000, bok: 17000, z: 500, wbok: true, kam: { obrot: -6, kat: 74, wysokosc: 9000, wzdluz: 5200, bok: 0, nad: -600 } }, 'palma-kanal': { s: 1905000 }, 'palma-z-gory': { s: 1905000, kam: { obrot: -70, kat: 60, wysokosc: 14000, wzdluz: 2500, bok: -8000, nad: 200 } },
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

/** Uderzenia klawiszami gracza: okręt w osiach ringu, zrzut w chwili pierwszego uderzenia i po nim. */
async function sciany() {
  raport.sciany = {}; const lec = (s, k, koniec = 'false') => js(`h.ustaw({ klawisze: ${JSON.stringify(k)} }); const f = h.wnetrze.fiz, t0 = f.czas; let i = 0; while (f.czas - t0 < ${s} && i++ < 40000) { await h.runFrames(1); const U = h.kolizje.uderzenia(200), R = h.ruchRingu.stan(); if (${koniec}) break; } h.ustaw({ klawisze: [] }); return f.czas - t0`, 200000), zrzut = async (n) => { await js('h.ustaw({ pauza: true }); await h.runFrames(2); return 1'); await screenshotPng(cdp, join(OUT, n + '.png')); await js('h.ustaw({ pauza: false }); return 1'); };
  for (const [nazwa, m, klawisze, limit, koniec, ma] of [['keja', { luk: 104000, bok: 940, z: -560, kurs: 7, v: 240 }, ['KeyW'], 14, 'U.length > 2', 'sciana'], ['hala', { luk: -12700, bok: 7700, z: -420, kurs: -90, v: 300 }, ['KeyW'], 12, 'U.some((z) => z.zblizanie > 60)', 'sciana'], ['portal', { luk: 133300, bok: 2900, z: -420, kurs: 0, v: 300 }, ['KeyW'], 12, 'U.some((z) => z.zblizanie > 40)', 'sciana'], ['parking', { luk: 114300, bok: 9900, z: -706, kurs: -90, v: 220 }, ['KeyW'], 14, 'R.rozbite > window.__roz + 1', 'statki']]) {
    await js(`h.ustaw({ klawisze: [], pauza: false }); h.kamera({ tryb: 'zablokowana' }); await h.reset(); await h.kolizje.postaw(${JSON.stringify(m)}); h.kolizje.wyczysc(); window.__roz = h.ruchRingu.stan().rozbite; await h.runFrames(20); return 1`); await sleep(1500); const t = await lec(limit, klawisze, koniec); await zrzut('sciana-' + nazwa); await lec(.5, klawisze); await zrzut('sciana-' + nazwa + '-po'); await lec(2, []);
    const s = await js(`const g = h.wnetrze.fiz.gracz, k = await h.kolizje.stan(), p = await h.kolizje.przeswit(); return { gdzie: h.kolizje.gdzie(), belki: g.zerwLicz, plyty: g.stan.licz.oderwane, uderzen: k.uderzen, przeswit: p?.odstep ?? null, sciana: p?.sciana ?? null, rozbite: h.ruchRingu.stan().rozbite - window.__roz }`); raport.sciany[nazwa] = { po: +t.toFixed(1), ...s }; console.log('ściana ' + nazwa.padEnd(8), JSON.stringify(raport.sciany[nazwa]));
    if (ma === 'sciana' && !(s.uderzen.udar + s.uderzen.zgniot + s.uderzen.tarcie)) zle(`${nazwa}: okręt nie uderzył w ścianę`); if (ma === 'statki' && !s.rozbite) zle(`${nazwa}: żaden statek na parkingu się nie rozbił`);
  }
  await js('await h.reset(); h.ustaw({ pauza: true }); return 1'); const s = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); if (s.sync || s.bledy?.length) zle('ściany: ' + JSON.stringify(s).slice(0, 700));
}

try {
  let base; ({ server, base } = args.root ? await (async () => { const { createServer } = await import('vite'); const s = await createServer({ root: resolve(args.root), logLevel: 'error', server: { port: 5840 + Math.floor(Math.random() * 30), strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } }); await s.listen(); return { server: s, base: `http://localhost:${s.httpServer.address().port}` }; })() : await startVite(5840 + Math.floor(Math.random() * 30)));
  const t0 = Date.now(); await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy${args.query ? '&' + args.query : ''}` });
  for (;;) { const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null); if (s?.error) throw new Error('strona: ' + s.error); if (s?.ready) break; if (Date.now() - t0 > 400000) throw new Error('strona nie wstała'); await sleep(500); }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`); await js("document.body.classList.add('bez-hud'); await h.runFrames(30); return 1"); await js(OKO); if (args.kolej) await js('h.stocznia.lewa?.()?.kolej(true); await h.runFrames(4); return 1');
  for (const nazwa of WYBRANE) {
    const q = KADRY[nazwa]; if (!q) { zle('nieznany kadr ' + nazwa); continue; }
    if (q.okret) { await js(ustawOko(q)); await sleep(Number(args.czekaj) || 3200); await js('h.ustaw({ pauza: true }); await h.runFrames(12); return 1'); await screenshotPng(cdp, join(OUT, nazwa + '.png')); }
    else if (!q.start) await js(`window.__oko = null; h.miastoB?.noc(undefined); const { u, F, kam } = h.wnetrze, st = h.stocznia.stan(), o = st.orbita, c = st.srodekRingu, q = ${JSON.stringify(q)}; h.ustaw({ pauza: false, klawisze: [] });
      const a = o.kat - q.s / o.r, r = o.r + (q.bok || 0), kurs = a - Math.PI / 2 - (q.wbok ? Math.PI / 2 : 0) + (q.kurs || 0) * Math.PI / 180; await F.ustawGracza(c.x + r * Math.cos(a) - u.X, c.y + r * Math.sin(a) - u.Y, q.z || 0, kurs); await h.runFrames(8);
      if (q.kam) { const v = q.kam, k = kam, C = Math.cos(kurs), S = Math.sin(kurs); h.kamera({ tryb: 'wolna' }); if (k.ring) k.ring.podglad = false; h.kamera({ az: kurs * 180 / Math.PI - 90 + v.obrot, kat: v.kat, zoom: k.viewH / v.wysokosc / Math.exp((k.bitwa?.log || 0) + (k.ring?.log || 0)), przes: [v.wzdluz * C - v.bok * S, v.wzdluz * S + v.bok * C, v.nad - (q.z || 0)] }); }
      else { h.kamera({ tryb: 'wolna' }); h.kamera({ zoom: kam.viewH / 4800 }); h.kamera({ tryb: 'zablokowana' }); } await h.runFrames(10); return 1;`);
    if (q.kolej) await js('h.stocznia.lewa?.()?.kolej(true); return 1');      // hala, maszty i otwory; bez tego stan taki, jaki ustawił obraz toru
    if (!q.okret) { await sleep(q.start ? 400 : Number(args.czekaj) || (q.kam ? 1800 : 3600)); await js('h.ustaw({ pauza: true }); await h.runFrames(12); return 1'); await screenshotPng(cdp, join(OUT, nazwa + '.png')); }
    const m = await js(KARTA(Number(args.karta) || 40, !!args.koszt)), s = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); raport.kadry[nazwa] = m;
    console.log(nazwa.padEnd(14), `karta ${m.kartaMs} ms${args.koszt ? ` (bez pokładu ${m.bezPokladuMs}, bez lewej ${m.bezLewejMs})` : ''}  procesor ${m.cpuMs} ms  trójkąty ${m.trojkaty}  rysunki ${m.rysunki}  lewa ${JSON.stringify(m.lewa)}  przęsła ${m.przesla}`);
    if (s.bledy?.length) zle(`${nazwa}: ${JSON.stringify(s.bledy).slice(0, 600)}`); if (s.sync) zle(`${nazwa}: pipeline w klatce ${s.sync} ${JSON.stringify(s.nazwy).slice(0, 400)}`);
  }
  if (args.lot) {
    raport.lot = await js(`const { u, F, kam } = h.wnetrze, st = h.stocznia.stan(), o = st.orbita, c = st.srodekRingu, a = o.kat - ${Number(args.lotOd) || 104000} / o.r; h.ustaw({ pauza: false }); await F.ustawGracza(c.x + o.r * Math.cos(a) - u.X, c.y + o.r * Math.sin(a) - u.Y, 0, a - Math.PI / 2); h.kamera({ tryb: 'zablokowana' }); await new Promise((r) => setTimeout(r, 4000)); await h.runFrames(30); h.ustaw({ klawisze: ['KeyW'] });
      const C = window.Core3D, fz = h.wnetrze.fiz, sr = (a, q = .5) => { const b = a.filter((x) => x >= 0).sort((x, y) => x - y); return b.length ? +b[Math.floor((b.length - 1) * q)].toFixed(2) : null; }, g = [], cpu = [], kr = [], sc = [], ru = []; let b0 = -1; const k = [], t0 = performance.now(); let p = t0; while (performance.now() - t0 < ${1000 * (Number(args.lot) > 1 ? Number(args.lot) : 12)}) { await h.runFrames(1); const q = performance.now(); k.push(q - p); p = q; g.push((C.gpuFrameMs || 0) + (C.gpuComputeMs || 0)); cpu.push(h.stats().klatka.cpuMs); if (fz.stat.kroki !== b0) { b0 = fz.stat.kroki; kr.push(fz.stat.fizMs); sc.push(fz.stat.ringMs || 0); ru.push(fz.stat.ruchRinguMs || 0); } } h.ustaw({ klawisze: [], pauza: true }); k.sort((x, y) => x - y); const s = h.stats(); return { klatek: k.length, mediana: k[k.length >> 1], p99: k[Math.floor(k.length * .99)], max: k[k.length - 1], dluzszych33: k.filter((v) => v > 33).length, karta: sr(g), karta95: sr(g, .95), procesor: sr(cpu), krok: sr(kr), krok95: sr(kr, .95), sciany: sr(sc), sciany95: sr(sc, .95), ruch: sr(ru), droga: h.kolizje?.gdzie?.() ?? null, uderzen: (await h.kolizje?.stan?.())?.uderzen ?? null, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy, bledy: s.bledy, cien: h.stocznia.lewa?.()?.cien.stan }`, 180000);
    console.log('lot', JSON.stringify(raport.lot)); if (raport.lot.sync || raport.lot.bledy.length) zle('lot: ' + JSON.stringify(raport.lot).slice(0, 400));
  }
  if (args.sciany) await sciany();
  await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await sleep(1500); const sterta = await cdp.send('Runtime.getHeapUsage');
  raport.pamiec = await js(`const m = performance.memory, C = window.Core3D, R = C.renderer.info.memory; return { sterta: Math.round(m.usedJSHeapSize / 1e6), zadeklarowana: Math.round(m.totalJSHeapSize / 1e6), geometrie: R.geometries, tekstury: R.textures, lewa: h.stocznia.lewa?.()?.stan ?? null }`); raport.pamiec.poSprzataniuMB = Math.round(sterta.usedSize / 1e6); raport.pamiec.tabliceMB = Math.round((sterta.backingStorageSize ?? 0) / 1e6); console.log('pamięć', JSON.stringify(raport.pamiec));
  for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 900));
} catch (e) { zle(String(e?.stack || e)); }
writeFileSync(join(OUT, 'raport.json'), JSON.stringify(raport, null, 1)); await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', OUT); process.exit(kod);
