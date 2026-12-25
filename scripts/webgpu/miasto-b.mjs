// PALMA NOVA W PRAWDZIWEJ GRZE — zrzuty, czas karty i procesora, trójkąty, pipeline'y zbudowane w klatce.
//   node scripts/webgpu/miasto-b.mjs [--out .tmp/miasto-b/gra] [--kadry x0,x6,zapadlisko] [--noc x0,laguna | --noc 0] [--rozm 1920x1080]
//     [--wersje palma,dawne]    wersje po kolei w jednym Chrome; „dawne” to ten sam ring bez miasta rozrywki (sam przelot, bez nocy)
//     [--lot 30]                na koniec przelot kanałem przez miasto pod sterami (s): skoki klatek i pipeline'y
//     [--slad 1]                pierwszy przelot pod śladem Chrome: skąd najdłuższe klatki, co powstało i poszło na kartę w biegu
//     [--zejscie 1]             lot Atlasem do Zapadliska i nad wodę: czy pole miasta trzyma okręt
//     [--bez zestaw,ruch]       wyłącza części miasta (koszt jednej części: ta sama klatka z nią i bez niej)
//     [--karta 60] [--limit 900] [--okret klucz] [--graf 1]   samo przejście modułów przez Vite, bez Chrome
//     [--sesja 1]               po zrobieniu listy Chrome zostaje do końca limitu i czyta polecenia z <out>/polecenia.txt, po jednym w wierszu:
//                               kadry x0,laguna | noc x3 | punkt nazwa x,g,h x,g,h [r] | profil x sekund [0 — postój] | lot sekund | slad x sekund | sterta x sekund | gc x sekund | migawka | przeladuj [czysto — bez zaczepów śladu] | strona [zapytanie adresu; puste — zwykły start] | js <kod> | koniec      (poprawka w kodzie → przeladuj → kadry)
// Kadry x… to miejsca przelotu z kontraktu (okręt na osi kanału, zwykła kamera gry), reszta powtarza kamery projektu
// (`koncepcje/miasto-rozrywki/koncepcja.py: KADRY`), więc zrzut można położyć obok obrazu projektu. Jeden Chrome na komputer:
// skrypt sam ustawia HULLFALL_CHROME_MAX=1 i czeka w kolejce. Kod wyjścia 1: błąd strony albo konsoli, brak miasta, pipeline w klatce.
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ZACZEPY, ZNAKI, dlugie, drukujDlugie, kompilacje, sladuj, wBiegu } from './sladKlatek.mjs';
process.env.HULLFALL_CHROME_MAX ||= '1';
const { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } = await import('./wspolne.mjs');

const args = parseArgs(), OUT = join(repo, args.out || '.tmp/miasto-b/gra'), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number);
/** x — okręt w kanale; oko, cel — wolna kamera w planie (x, g, h); `r` — cel bliżej na tym samym promieniu [m]: bliska płaszczyzna rzutu to 10% odległości celu. */
export const KADRY = {
  ...Object.fromEntries([0, 3, 6, 9, 12, 16, 21, 27].map((x) => ['x' + x, { x: x * 1000 }])),
  'po-rampie': { x: 1500 }, 'dalej-7': { x: 7500 },
  'zapadlisko': { oko: [7500, -2150, -250], cel: [10700, 1300, -820] },
  'laguna': { oko: [7600, 4300, 1250], cel: [15800, 4950, 230] },
  'park': { oko: [15560, 330, 600], cel: [17850, 1470, 470] },
  'wir': { oko: [14560, 1640, 600], cel: [13905, 520, 165] },
  'promenada': { oko: [15760, 157, 50], cel: [18360, 1937, 215], r: 160 },
  'z-gory': { oko: [6700, -5300, 11200], cel: [11900, 3000, 0] },
  'pocztowka': { oko: [3300, 1750, 800], cel: [12800, 3300, 120] },
  'dworzec': { oko: [2650, 2150, 210], cel: [3700, 1600, 160] },
  'dno': { oko: [8600, -1700, -1750], cel: [10900, 700, -1900] },
  'granica-zachod': { oko: [2500, 900, 1500], cel: [-2600, 3800, 0] },
  'granica-wschod': { oko: [34500, 900, 1500], cel: [39800, 3800, 0] },
  'wejscie': { x: -9000 }, 'wybrzeze': { x: 20500 }, 'hologram': { oko: [10161, -3420, 2054], cel: [13300, -2145, 685] }, 'hologram-kolo': { oko: [4761, -3149, 2054], cel: [8000, -2155, 685] },
  'korona': { oko: [19350, 5000, 1000], cel: [16700, 5750, 260] }, 'marina-projekt': { oko: [20350, 1900, 420], cel: [22600, 900, 300] }, 'wachlarz-projekt': { oko: [23000, 1650, 900], cel: [25050, 980, 930] }, 'lej': { oko: [17030, 560, 330], cel: [17760, 1560, 420] },
  // zbliżenia do oceny styków i powierzchni
  'palma-korona': { oko: [15200, 3600, 900], cel: [16400, 5600, 420] }, 'palma-blisko': { oko: [14900, 4150, 260], cel: [15900, 5000, 170], r: 600 }, 'progi': { oko: [14300, 3300, 620], cel: [15700, 4900, 240] },
  'marina': { oko: [20300, -250, 380], cel: [22000, 230, 20] }, 'wachlarz': { oko: [23700, -500, 800], cel: [25050, 1080, 500] }, 'opera': { oko: [26900, -500, 420], cel: [27700, 300, 150] },
  'kurtyna': { oko: [11300, 900, -150], cel: [12500, 1700, -160] }, 'sierp': { oko: [8000, 1200, -330], cel: [9300, 2500, -540], r: 700 }, 'bastion': { oko: [4000, -1800, 1100], cel: [5800, -560, -60] }, 'bastion-wsch': { oko: [15600, -1700, 900], cel: [14000, -500, -40] },
  'rog-zachod': { oko: [600, -900, 520], cel: [-900, 500, 20] }, 'rog-wschod': { oko: [36600, -900, 520], cel: [38000, 500, 20] }, 'prog-portu': { oko: [9200, -1900, -1900], cel: [9900, -980, -2160], r: 500 }, 'lodzie': { oko: [2600, 2500, 260], cel: [3000, 3900, 14], r: 700 }, 'skrawki': { oko: [9000, 3000, 5200], cel: [9300, 11000, 1500] }, 'welon': { oko: [15200, 7600, 1500], cel: [18776, 10380, 2600] }
};
const PRZELOT = [0, 3, 6, 9, 12, 16, 21, 27].map((x) => 'x' + x), BLISKO = ['zapadlisko', 'laguna', 'park', 'wir'], lista = (v, d) => (v === undefined ? d : String(v) === '0' ? [] : String(v).split(','));
const DZIEN = lista(args.kadry, [...PRZELOT, ...BLISKO]), NOC = lista(args.noc, ['x3', 'x6', 'zapadlisko', 'laguna']), WERSJE = lista(args.wersje, ['palma', 'dawne']);

/**
 * Przejście całego grafu modułów gry przez Vite, zanim wejdzie Chrome. Przy zimnym cache (świeży worktree, nowy import z three) Vite składa
 * zależności od nowa w połowie wczytywania i strona dostaje dwa egzemplarze three: „Cannot read properties of null (reading 'If')” albo
 * nie wstaje wcale. Przy okazji wychodzą błędy składni i brakujące pliki, bez zajmowania karty. Zwraca listę błędów.
 */
async function przejdzGraf() {
  for (let proba = 0; ; proba++) {
    const { server: s, base } = await startVite(5750 + Math.floor(Math.random() * 40)), byly = new Set(['/gra.html']), kolejka = ['/gra.html'], bledy = []; let pracuje = 0;
    const wez = async (u) => { const r = await fetch(base + u), t = await r.text(); if (!r.ok) return void bledy.push(`${r.status} ${u} ${t.slice(0, 160)}`); for (const m of t.matchAll(/(?:from\s*|import\s*\(?\s*|src=)["'](\/[^"'\s]+)["']/g)) if (!/\.(png|jpg|webp|glb|bin|css)(\?|$)/.test(m[1]) && !byly.has(m[1])) { byly.add(m[1]); kolejka.push(m[1]); } };
    await new Promise((ok) => { const krok = () => { while (pracuje < 8 && kolejka.length) { pracuje++; wez(kolejka.shift()).catch((e) => bledy.push(String(e))).finally(() => { pracuje--; krok(); }); } if (!pracuje && !kolejka.length) ok(); }; krok(); });
    await sleep(3000); await s.close();
    if (!bledy.length || proba === 2) { console.log(`graf modułów: ${byly.size}, błędów ${bledy.length}`); return bledy; }
  }
}
{ const b = await przejdzGraf(); if (b.length) { console.log(b.slice(0, 10).join('\n')); process.exit(1); } if (args.graf) process.exit(0); }
const chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome);
let zaczepy = args.slad ? (await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: ZACZEPY })).identifier : null;
let server = null;
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server?.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra, B = h?.miastoB; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
let kod = 0, raport = null;
const zle = (t) => { raport?.uwagi.push(t); console.log('!! ' + t); kod = 1; };
const KARTA = (n) => `const C = window.Core3D, m = (a, q = .5) => { const b = a.filter((x) => x >= 0).sort((x, y) => x - y); return b.length ? +b[Math.floor((b.length - 1) * q)].toFixed(3) : null; }, id = [], c = [], g = [];
  for (let i = 0; i < ${n}; i++) { await h.runFrames(1); c.push(h.stats().klatka.cpuMs); id.push(C.gpuFrameId); g.push(-1); for (let j = Math.max(0, i - 40); j <= i; j++) if (g[j] < 0) g[j] = C.gpuFrameMsOf(id[j]); }
  return { kartaMs: m(g), kartaDecyl: m(g, .1), cpuMs: m(c), rysunki: h.stats().klatka.rysunki, trojkaty: C.lastFrameRenderInfo?.total?.triangles ?? null };`;
/** Okręt w kanale w miejscu `x` planu. Działa w obu wersjach: bez miasta miejsce liczy się z Korony i przęsła 1009. */
const POSTAW = (x, z = 0) => `const { u, F } = h.wnetrze, st = h.stocznia.stan(), o = st.orbita, c = st.srodekRingu, luk = 1009.5 * o.krok - 9900 + ${x}, a = o.kat - luk / o.r, kurs = a - Math.PI / 2;
  h.ustaw({ pauza: false, klawisze: [] }); await F.ustawGracza(c.x + o.r * Math.cos(a) - u.X, c.y + o.r * Math.sin(a) - u.Y, ${z}, kurs); await h.runFrames(8);`;
const PUNKT = `const pkt = ([x, g, h]) => { const s = 1009.5 * o.krok - 9900 + x, a = o.kat - s / o.r, r = o.r - 2160 - g; return [c.x + r * Math.cos(a), c.y + r * Math.sin(a), -419 + h]; };`;

async function kadr(nazwa, out, noc, zPomiarem = true) {
  const q = KADRY[nazwa]; if (!q) return zle('nieznany kadr ' + nazwa);
  if (q.x !== undefined) await js(POSTAW(q.x) + `h.kamera({ tryb: 'wolna' }); h.kamera({ zoom: h.wnetrze.kam.viewH / 4800 }); h.kamera({ tryb: 'zablokowana' }); await h.runFrames(10); return 1`);
  // Wolna kamera patrzy z `oko` na `cel`; okręt stoi w kanale daleko za kadrem, żeby go nie zasłaniał.
  else await js(POSTAW(q.oko[0] - 14000) + PUNKT + `const k = h.wnetrze.kam, E = pkt(${JSON.stringify(q.oko)}), T0 = pkt(${JSON.stringify(q.cel)}), L0 = Math.hypot(...T0.map((v, i) => v - E[i])), bliz = Math.min(1, ${q.r ?? 1e9} / L0), T = T0.map((v, i) => E[i] + (v - E[i]) * bliz), d = [0, 1, 2].map((i) => E[i] - T[i]), L = Math.hypot(...d), p = h.wnetrze.okr3d.obrazGracza().rama.pos;
    h.kamera({ tryb: 'wolna' }); if (k.ring) k.ring.podglad = false; k.zoomMin = Math.min(k.zoomMin, 1e-4);
    h.kamera({ az: Math.atan2(d[0], -d[1]) * 180 / Math.PI, kat: Math.acos(d[2] / L) * 180 / Math.PI, zoom: k.viewH / (2 * L * Math.tan(25 * Math.PI / 180)) / Math.exp((k.bitwa?.log || 0) + (k.ring?.log || 0)), przes: [T[0] - u.X - p[0], T[1] - u.Y - p[1], T[2] - p[2]] }); await h.runFrames(10); return 1`);
  await sleep(q.oko ? 3000 : 4200);
  await js('h.ustaw({ pauza: true }); await h.runFrames(8); return 1');
  const plik = nazwa + (noc ? '-noc' : '');
  await screenshotPng(cdp, join(out, plik + '.png'));
  const m = zPomiarem ? await js(KARTA(Number(args.karta) || 60)) : {}, s = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy, oko: s.kamera.pozycja, odl: s.kamera.odleglosc }');
  // Licznik three dodaje przy zestawie cały wspólny bufor indeksów, a nie to, co wybrały rysunki pośrednie: prawdę mówią części.
  const czesci = await js('return B?.stan()?.czesci?.map((q) => ({ id: q.id, ...q.stan })) ?? null'), miasto = czesci?.reduce((t, q) => t + (q.trojkaty || 0), 0) ?? 0;
  raport.kadry[plik] = { ...m, odl: s.odl, trojkatyMiasta: miasto, czesci };
  console.log(plik.padEnd(16), zPomiarem ? `karta ${m.kartaMs} ms (decyl ${m.kartaDecyl})  procesor ${m.cpuMs} ms  rysunki ${m.rysunki}  ` : '', `trójkąty miasta ${(miasto / 1e6).toFixed(2)} mln`);
  if (s.bledy?.length) zle(`${plik}: ${JSON.stringify(s.bledy).slice(0, 600)}`);
  if (s.sync) zle(`${plik}: pipeline w klatce ${s.sync} ${JSON.stringify(s.nazwy).slice(0, 300)}`);
}

/**
 * Na co idzie procesor w locie (`ruch` 1) albo na postoju (0): profil V8 od miejsca `x`, `s` sekund. Najdroższe funkcje, czas części miasta i klatki,
 * które trwały dłużej niż 9 ms, z rozbiciem na części.
 */
async function profil(x, s, ruch) {
  await js(POSTAW(x) + `h.kamera({ tryb: 'zablokowana' }); await h.runFrames(60); const W = window.__pomiarB = { t: {}, klatki: [] }; for (const q of B?.wnetrze()?.czesci ?? []) if (!q.O.klatka.oryg) { const f = q.O.klatka; q.O.klatka = function (...a) { const t = performance.now(); f.apply(this, a); W.t[q.id] = (W.t[q.id] || 0) + performance.now() - t; }; q.O.klatka.oryg = f; } ${ruch ? "h.ustaw({ klawisze: ['KeyW'] });" : ''} await h.runFrames(30); return 1`);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  const w = await js(`const W = window.__pomiarB; W.t = {}; const k = [], dlugie = [], razem = {}; let p = performance.now(), n = 0; const t0 = p; while (performance.now() - t0 < ${s * 1000}) { await h.runFrames(1); const q = performance.now(), d = q - p; p = q; n++; k.push(d); for (const i in W.t) razem[i] = (razem[i] || 0) + W.t[i]; if (d > 9 && dlugie.length < 60) dlugie.push([+(q - t0).toFixed(0), +d.toFixed(1), +h.stats().klatka.cpuMs.toFixed(1), Object.fromEntries(Object.entries(W.t).map(([a, b]) => [a, +b.toFixed(2)]))]); W.t = {}; } h.ustaw({ klawisze: [] }); k.sort((a, b) => a - b); for (const i in razem) razem[i] = +(razem[i] / n).toFixed(3); return { klatek: n, mediana: +k[n >> 1].toFixed(2), p95: +k[Math.floor(n * .95)].toFixed(2), p99: +k[Math.floor(n * .99)].toFixed(2), max: +k[n - 1].toFixed(2), naKlatke: razem, dlugie }`, 180000);
  const { profile: P } = await cdp.send('Profiler.stop'), T = new Map(), w2 = new Map(P.nodes.map((q) => [q.id, q])); P.samples.forEach((id, i) => { const q = w2.get(id).callFrame, k = `${q.functionName || '(anon)'} ${q.url.split('/').slice(-2).join('/').split('?')[0]}:${q.lineNumber + 1}`; T.set(k, (T.get(k) || 0) + P.timeDeltas[i]); });
  console.log(`profil x ${x}, ${ruch ? 'lot' : 'postój'}:`, JSON.stringify({ ...w, dlugie: undefined })); for (const d of w.dlugie.slice(0, 24)) console.log('  długa', JSON.stringify(d));
  for (const [k, v] of [...T].sort((a, b) => b[1] - a[1]).slice(0, 34)) console.log(`  ${(v / 1000 / w.klatek).toFixed(3)} ms/kl  ${k}`);
}

/** Przelot kanałem przez miasto pod sterami, `s` sekund od x −2,5 km. `slad` — pod śladem Chrome: najdłuższe klatki i co wtedy robiła strona i karta. */
async function lot(s, slad = false, x = -2500) {
  await js(POSTAW(x) + `h.kamera({ tryb: 'zablokowana' }); await h.runFrames(60); (window.__pam ??= {}).log = []; return 1`);
  const lec = () => js(`${slad ? ZNAKI : ''} h.ustaw({ klawisze: ['KeyW'] }); const k = [], c = [], p0 = h.stats().pipelineSync || 0, t0 = performance.now(); let p = t0;
      while (performance.now() - t0 < ${1000 * s}) { await h.runFrames(1); ${slad ? 'znak();' : ''} const q = performance.now(); k.push(q - p); p = q; c.push(h.stats().klatka.cpuMs); } h.ustaw({ klawisze: [], pauza: true });
      const kolejno = k.map((v, i) => [+v.toFixed(1), i]).sort((a, b) => b[0] - a[0]).slice(0, 8); k.sort((x, y) => x - y); c.sort((x, y) => x - y); const s = h.stats(); return { klatek: k.length, mediana: k[k.length >> 1], p95: k[Math.floor(k.length * .95)], p99: k[Math.floor(k.length * .99)], max: k[k.length - 1], cpuMs: c[c.length >> 1], najdluzsze: kolejno, sync: (s.pipelineSync || 0) - p0, nazwy: s.pipelineSyncNazwy, bledy: s.bledy }`, 180000);
  if (slad) { const { zd, w } = await sladuj(cdp, lec); raport.lot = w; console.log('lot', JSON.stringify(w)); raport.wBiegu = await wBiegu(js); kompilacje(zd); raport.dlugie = drukujDlugie('lot, ślad', dlugie(zd, 12)); } else { raport.lot = await lec(); console.log('lot', JSON.stringify(raport.lot)); }
  if (raport.lot.sync || raport.lot.bledy.length) zle('lot: ' + JSON.stringify(raport.lot).slice(0, 400));
}

/** Kto tworzy śmieci na postoju w miejscu `x`: próbkowany profil sterty przez `s` sekund, bajty na klatkę według funkcji. */
async function sterta(x, s) {
  await js(POSTAW(x) + `h.kamera({ tryb: 'zablokowana' }); await h.runFrames(60); return 1`); await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  const n = await js(`const t0 = performance.now(); let n = 0; while (performance.now() - t0 < ${s * 1000}) { await h.runFrames(1); n++; } return n`), { profile } = await cdp.send('HeapProfiler.stopSampling'), T = new Map(); let razem = 0;
  (function zbierz(q) { const f = q.callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-2).join('/').split('?')[0]}:${f.lineNumber + 1}`; T.set(k, (T.get(k) || 0) + q.selfSize); razem += q.selfSize; q.children.forEach(zbierz); })(profile.head);
  console.log(`sterta x ${x}: ${(razem / n / 1024).toFixed(1)} kB na klatkę, ${n} klatek`); for (const [k, v] of [...T].sort((a, b) => b[1] - a[1]).slice(0, 24)) console.log(`  ${(v / n / 1024).toFixed(2)} kB/kl  ${k}`);
}

/** Ile trwają przerwy na odśmiecanie na postoju w miejscu `x` przez `s` sekund i z jakiego powodu: ślad V8, zdarzenia dłuższe niż 0,2 ms. */
async function odsmiecanie(x, s) {
  await js(POSTAW(x) + `h.kamera({ tryb: 'zablokowana' }); await h.runFrames(60); return 1`); const zd = []; let koniec; const gotowe = new Promise((ok) => { koniec = ok; });
  cdp.on((m) => { if (m.method === 'Tracing.dataCollected') zd.push(...m.params.value); else if (m.method === 'Tracing.tracingComplete') koniec(); });
  await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['v8', 'devtools.timeline', 'disabled-by-default-v8.gc'] }, transferMode: 'ReportEvents' }); await js(`const t0 = performance.now(); while (performance.now() - t0 < ${s * 1000}) await h.runFrames(1); return 1`); await cdp.send('Tracing.end'); await gotowe;
  const T = new Map(); for (const e of zd) if (/GC|Scaveng|MarkCompact/i.test(e.name) && e.dur > 200) { const q = T.get(e.name) ?? { ile: 0, ms: 0, maks: 0, arg: '' }; q.ile++; q.ms += e.dur / 1000; q.maks = Math.max(q.maks, e.dur / 1000); q.arg ||= JSON.stringify(e.args).slice(0, 200); T.set(e.name, q); }
  console.log(`odśmiecanie x ${x}, ${s} s:`); for (const [k, q] of [...T].sort((a, b) => b[1].ms - a[1].ms).slice(0, 26)) console.log(`  ${k}: ${q.ile} razy, ${q.ms.toFixed(1)} ms, najdłużej ${q.maks.toFixed(1)} ${q.arg}`);
}

/** Migawka sterty do pliku: kto trzyma wielkie tablice (czyta ją `scripts/webgpu/sterta-tablice.mjs`). */
async function migawka(plik) {
  const f = createWriteStream(plik); cdp.on((m) => { if (m.method === 'HeapProfiler.addHeapSnapshotChunk') f.write(m.params.chunk); });
  await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); await sleep(1500); await new Promise((ok) => f.end(ok)); console.log('migawka', plik);
}

/** Praca na żywo: polecenia z pliku, aż przyjdzie „koniec” albo skończy się limit. */
async function sesja(out) {
  const plik = join(OUT, 'polecenia.txt'); let zrobione = 0; writeFileSync(plik, ''); console.log('sesja: czekam na polecenia w', plik);
  for (;;) {
    const w = readFileSync(plik, 'utf8').split('\n').map((q) => q.trim()).filter(Boolean);
    if (zrobione >= w.length) { await sleep(700); continue; }
    const [co, ...r] = w[zrobione++].split(' '), reszta = r.join(' '), t0 = Date.now();
    try {
      if (co === 'koniec') return;
      if (co === 'kadry' || co === 'noc') { if (co === 'noc') await js('return B.noc(true)'); for (const n of reszta.split(',')) await kadr(n, out, co === 'noc', co === 'kadry'); if (co === 'noc') await js('return B.noc()'); }
      else if (co === 'punkt') { const [n, o, c, d] = r; KADRY[n] = { oko: o.split(',').map(Number), cel: c.split(',').map(Number), ...(d ? { r: +d } : {}) }; await kadr(n, out, false, false); }
      else if (co === 'przeladuj') { logi.clear?.(); if (r[0] === 'czysto' && zaczepy) { await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: zaczepy }); zaczepy = null; } await cdp.send('Page.navigate', { url: 'about:blank' }); await server.close(); await wczytaj(true, out); console.log('części:', JSON.stringify(await js('return B?.stan()?.czesci.map((q) => q.id + (q.gotowe ? "" : "?"))')), 'błędy:', JSON.stringify(await js('return h.stats().bledy')).slice(0, 900)); }
      else if (co === 'strona') {      // ta sama gra z innym adresem (zwykły start, dawne miasto, Planeta 21), potem zrzut i stan
        await js(`setTimeout(() => { location.href = '/gra.html${reszta ? '?' + reszta : ''}'; }, 100); return 1`); await sleep(3000); const t1 = Date.now(); while (Date.now() - t1 < 240000) { const s = await js('return h ? { r: !!h.ready, e: h.error ? String(h.error) : null } : null').catch(() => null); if (s?.e) zle('strona: ' + s.e); if (s?.r) break; await sleep(500); }
        await sleep(6000); await screenshotPng(cdp, join(out, 'strona-' + (reszta.replace(/\W+/g, '-').slice(0, 60) || 'zwykly-start') + '.png')); await js("document.body.classList.add('bez-hud'); return 1"); console.log(JSON.stringify(await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, karta: s.klatka.gpuMs, procesor: s.klatka.cpuMs, sterta: Math.round(performance.memory.usedJSHeapSize / 1e6), miasto: B?.stan()?.czesci.map((q) => q.id) ?? null }')));
      }
      else if (co === 'profil') await profil(+r[0], +(r[1] ?? 10), r[2] !== '0');
      else if (co === 'lot') await lot(+(r[0] ?? 30)); else if (co === 'slad') await lot(+(r[1] ?? 10), true, +(r[0] ?? -2500));
      else if (co === 'sterta') await sterta(+r[0], +(r[1] ?? 4));
      else if (co === 'gc') await odsmiecanie(+r[0], +(r[1] ?? 4));
      else if (co === 'migawka') await migawka(join(OUT, 'sterta.heapsnapshot'));
      else if (co === 'js') console.log(JSON.stringify(await js(reszta)).slice(0, 4000));
      else console.log('nieznane polecenie', co);
    } catch (e) { console.log('!! ' + co, String(e?.message ?? e).slice(0, 900)); }
    console.log(`gotowe: ${co} ${reszta.slice(0, 60)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
}

/** Własny Vite i strona gry do chwili, gdy zniknie kurtyna. */
async function wczytaj(palma, out) {
  const zepsute = await przejdzGraf(); if (zepsute.length) throw new Error('moduły: ' + zepsute.slice(0, 5).join(' | '));      // w kolejce mogła minąć godzina
  let base; ({ server, base } = await startVite(5850 + Math.floor(Math.random() * 40)));
  const t0 = Date.now(); let zgloszony = false;
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy&miastoRozrywki=${palma ? 'palma' : 'dawne'}${args.okret ? '&okret=' + args.okret : ''}` });
  for (;;) {
    const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null);
    if (s?.error && !zgloszony) { zgloszony = true; zle('strona: ' + s.error); }      // gra często wstaje mimo błędu jednej części
    if (s?.ready) break;
    if (Date.now() - t0 > 240000) { await screenshotPng(cdp, join(out, 'nie-wstala.png')).catch(() => {}); throw new Error('strona nie wstała: ' + JSON.stringify(await js("return { kurtyna: document.body.innerText.slice(0, 400) }").catch(String)) + ' ' + logi.errors().slice(0, 6).map((l) => String(l).slice(0, 400)).join(' | ')); }
    await sleep(500);
  }
  await js("document.body.classList.add('bez-hud'); return 1");
  raport.startS = (Date.now() - t0) / 1000; console.log(`gra gotowa po ${raport.startS.toFixed(0)} s`);
}

async function wersja(nazwa) {
  const out = join(OUT, nazwa), palma = nazwa !== 'dawne';
  mkdirSync(out, { recursive: true }); logi.clear?.(); raport = { wersja: nazwa, czas: new Date().toISOString(), rozm: [W, H], kadry: {}, uwagi: [] };
  await wczytaj(palma, out);
  raport.miasto = await js("document.body.classList.add('bez-hud'); await h.runFrames(20); return B?.stan() ?? null");
  if (palma && !raport.miasto) throw new Error('Palma Nova nie wstała: ' + JSON.stringify(await js('return h.stats().bledy')));
  if (palma) console.log('części:', raport.miasto.czesci.map((q) => `${q.id}${q.gotowe ? '' : ' (nierozgrzana)'}`).join(', ') || 'żadnej', '· brak:', raport.miasto.braki.join(', ') || 'nic', '· przesunięcie', raport.miasto.przesuniecie.toFixed(0));
  if (!palma && raport.miasto) zle('wersja „dawne” ma miasto rozrywki');
  for (const id of lista(args.bez, [])) await js(`return B.czesc(${JSON.stringify(id)}, false)`);
  for (const n of palma ? DZIEN : DZIEN.filter((q) => KADRY[q]?.x !== undefined)) await kadr(n, out, false);
  if (palma && NOC.length) { await js('return B.noc(true)'); for (const n of NOC) await kadr(n, out, true, false); await js('return B.noc()'); }
  // Każda próba osobno: błąd jednej nie zabiera reszty ani sesji.
  const proba = async (f) => { try { await f(); } catch (e) { zle(String(e?.message ?? e).slice(0, 400)); } };
  if (args.zejscie && palma) await proba(async () => {
    raport.zejscie = await js(`h.kamera({ tryb: 'wolna' }); h.kamera({ zoom: h.wnetrze.kam.viewH / 4800 }); h.kamera({ tryb: 'zablokowana' }); await B.postaw(9900, -1700, 419, 90); await h.runFrames(20); h.ustaw({ pauza: false, klawisze: ['KeyF'] }); const w = [], t0 = performance.now(); let faza = 0;
      while (performance.now() - t0 < 40000) { await h.runFrames(10); const s = h.stats().gracz, p = h.wnetrze.fiz.gracz.model.bodies[0]; const o = B.wnetrze(), q = {}, S = o.uklad.srodekRingu; o.uklad.naPlan(p.pos.x + h.wnetrze.u.X - S.x, p.pos.y + h.wnetrze.u.Y - S.y, p.pos.z, q); w.push([+((performance.now() - t0) / 1000).toFixed(1), Math.round(q.x), Math.round(q.g), Math.round(q.h), Math.round(p.vel.z)]);
        if (faza === 0 && performance.now() - t0 > 22000) { faza = 1; h.ustaw({ klawisze: ['KeyW'] }); } }
      h.ustaw({ klawisze: [], pauza: true }); await h.runFrames(4); return { ostatni: w[w.length - 1], najnizej: Math.min(...w.map((q) => q[3])), slad: w.filter((_, i) => i % 24 === 0), bledy: h.stats().bledy };`, 120000);
    console.log('zejście', JSON.stringify(raport.zejscie)); await screenshotPng(cdp, join(out, 'zejscie.png'));
    if (raport.zejscie.bledy.length || raport.zejscie.najnizej < -2175 + 188) zle('zejście: ' + JSON.stringify(raport.zejscie).slice(0, 400));
  });
  if (args.lot) await proba(() => lot(Number(args.lot) > 1 ? Number(args.lot) : 30, args.slad));
  raport.pamiec = await js('const m = performance.memory; return { stertaMB: Math.round(m.usedJSHeapSize / 1e6), geometrie: window.Core3D.renderer.info.memory.geometries, tekstury: window.Core3D.renderer.info.memory.textures }'); console.log('pamięć strony', JSON.stringify(raport.pamiec));
  if (args.sesja) await sesja(out);
  for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 500));
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await cdp.send('Page.navigate', { url: 'about:blank' }); await server.close(); server = null;
}
for (const w of WERSJE) { console.log('== ' + w); try { await wersja(w); } catch (e) { zle(String(e?.stack || e)); try { writeFileSync(join(OUT, w, 'raport.json'), JSON.stringify(raport, null, 1)); } catch { /* */ } await server?.close(); server = null; } }
await zamknij();
console.log(kod ? 'BŁĄD' : 'OK', OUT);
process.exit(kod);
