// Skok gracza (bryła kilwatera) oglądany z WOLNEJ KAMERY — prawdziwa gra (`gra.html`), reguła `warp-efekty`, „Bryła kilwatera”.
// Gra dobiega do wybranej chwili skoku (ładowanie, kop, lot, wyjście) i staje w pauzie (zegar efektu stoi razem z fizyką),
// potem kamera obchodzi okręt i każde ujęcie dostaje zrzut z efektem i bez niego — z różnicy wychodzi, ile kadru efekt
// naprawdę zajmuje i czy nie jest ucięty przy brzegu bryły. Zrzuty składają się w arkusz na chwilę.
//
//   node scripts/webgpu/warp-kamera-gra.mjs [--out .tmp/warp-kamera/narzedzie] [--rozm 960x540] [--sceny kierunek,ladowanie,lot,wyjscie]
//     [--ujecia blok,tylNisko,…] [--yaw 126] [--query a=b] [--przelaczniki id=wartosc,…] [--zostaw 1 (także pojedyncze kadry)]
//     [--koszt 1 (koszt GPU efektu w każdym ujęciu: mediana klatki z efektem − bez, na przemian, ta sama zamrożona chwila)]
//
// Sceny:
//   kierunek  — oś ładowania wobec dziobu: pierwszy skok po wczytaniu, skok w inną stronę po poprzednim skoku, pochylony
//               dziób, ładowanie ponowione zaraz po przerwaniu (kod 1 przy odchyleniu > 2°)
//   ladowanie — postęp 25 / 55 / 95%
//   lot       — 0,08 / 0,4 / 1,5 s po kopie
//   wyjscie   — 0,35 / 0,9 s po wyjściu ze skoku
// Wynik: <out>/arkusz-*.png (kolejność kafli = kolejność ujęć), <out>/raport.json: udział kadru zmienionego przez efekt
// w każdym ujęciu. Kod 1: błąd strony albo konsoli, pipeline skompilowany w klatce, zły kierunek, ujęcie bez efektu.
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng, writeJson } from './wspolne.mjs';
import { readPng, writePng } from './png.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/warp-kamera/narzedzie');
const [W, H] = String(args.rozm || '960x540').split('x').map(Number);
const sceny = String(args.sceny || 'kierunek,ladowanie,lot,wyjscie').split(',').map((s) => s.trim()).filter(Boolean);
const YAW = Number(args.yaw ?? 126) * Math.PI / 180;
mkdirSync(out, { recursive: true });
for (const n of readdirSync(out)) if (/\.png$|^raport\.json$/.test(n)) rmSync(join(out, n), { force: true });

const HAK = 'window.__gra';
const raport = { czas: new Date().toISOString(), rozm: [W, H], sceny: {}, bledy: [] };
let kod = 0;

const { server, base } = await startVite(5630 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const { cdp } = chrome;
const L = await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 60000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const klatki = (n) => json(`${HAK}.runFrames(${n})`);

/** Ujęcia wolnej kamery: `rel` — azymut wobec kursu skoku (0 za rufą, 90 z boku, 180 przed dziobem), kat od pionu, zoom × domyślny. */
const UJECIA = {
  blok: { blok: true, z: 1 },
  tylNisko: { rel: 0, kat: 78, z: 1 },
  tylBlisko: { rel: 12, kat: 82, z: 3.2 },
  tylWysoko: { rel: 0, kat: 45, z: 1 },
  bok: { rel: 90, kat: 80, z: 1 },
  bokBlisko: { rel: 80, kat: 72, z: 2.6 },
  bokDaleko: { rel: 100, kat: 70, z: 0.35 },
  skos: { rel: 145, kat: 68, z: 1 },
  przod: { rel: 180, kat: 80, z: 1.2 },
  gora: { rel: 30, kat: 6, z: 1 }
};
const wybrane = String(args.ujecia || 'blok,tylNisko,tylBlisko,bok,bokBlisko,skos,przod,gora,bokDaleko').split(',').filter((u) => UJECIA[u]);
const ZOOM = H / 4800;

async function start() {
  const query = [args.query || '', 'ai=0'].filter(Boolean).join('&');
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&${query}` });
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await ev(`(() => { const h = ${HAK}; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) break;
    if (Date.now() - t0 > 240000) throw new Error('strona nie wstała w 240 s');
    await sleep(500);
  }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // pomocnik strony: czeka w rAF na warunek (stan napędu `n`, warp `w`, stan bryły `b`) i zatrzymuje grę dokładnie w tej klatce
  await ev(`(async () => {
    const mod = (await import('/src/gra/naped/modul.js'));
    const naped = mod.modulNapedu;
    window.__wk = {
      naped, tK: -1,
      stop(kod, limitMs = 20000) {
        const f = new Function('n', 'w', 'b', 't', 'return !!(' + kod + ')');
        const t0 = performance.now(); let c0 = null;
        return new Promise((ok) => {
          const krok = () => {
            const n = ${HAK}.naped.stan(), w = n && n.warp, b = naped && naped.obraz && naped.obraz.bryla ? naped.obraz.bryla.statsBryla : null;
            const czas = ${HAK}.wnetrze.fiz.czas; if (c0 === null) c0 = czas;
            if (w && f(n, w, b, czas - c0)) { ${HAK}.ustaw({ pauza: true }); ok({ w: JSON.parse(JSON.stringify(w)), b: { ...b }, t: czas - c0 }); return; }
            if (performance.now() - t0 > limitMs) { ok(null); return; }
            requestAnimationFrame(krok);
          };
          krok();
        });
      },
      bryla: () => naped.obraz.bryla,
      /** Efekt schowany / pokazany bez ruszania stanu (warstwa siatek kilwatera). */
      efekt(wl) {
        const B = naped.obraz.bryla, M = B.kg.meshes, l = [B.meshBryla, B.meshNitki].filter(Boolean);
        for (const m of l) { if (m.userData.__w === undefined) m.userData.__w = m.layers.mask; m.layers.mask = wl ? m.userData.__w : 0; }
        for (const k of Object.keys(M)) { const m = M[k]; if (!m || !m.layers) continue; if (m.userData.__w === undefined) m.userData.__w = m.layers.mask; m.layers.mask = wl ? m.userData.__w : 0; }
        return l.length;
      },
      /** Koszt GPU efektu w tym ujęciu [ms]: 3 rundy na przemian z efektem i bez, mediany. */
      async koszt() {
        const C = ${HAK}.wnetrze.Core3D, z = [], b = [];
        const med = (a) => { const t = [...a].sort((x, y) => x - y); return t.length ? t[t.length >> 1] : NaN; };
        const probki = async (cel) => {
          let n0 = C.gpuFrameSamples | 0, k = 0; const t0 = performance.now();
          while (k < 7 && performance.now() - t0 < 2500) {
            await ${HAK}.runFrames(2);
            const n = C.gpuFrameSamples | 0; if (n !== n0) { n0 = n; if (++k > 2) cel.push(+C.gpuFrameMs); }   // dwie pierwsze — klatki sprzed zmiany
          }
        };
        for (let r = 0; r < 3; r++) { this.efekt(true); await probki(z); this.efekt(false); await probki(b); }
        this.efekt(true);
        return { efekt: +(med(z) - med(b)).toFixed(2), klatka: +med(z).toFixed(2), probek: z.length + b.length };
      },
      /** Oś kadłuba (dziób) z ramy obrazu gracza — fizyka = scena. */
      dziob() { const R = ${HAK}.wnetrze.okr3d.obrazGracza().rama.R; return [R[0], R[3], R[6]]; },
      /** Oś rysowanego efektu z pierścieni bryły w pobliżu kadłuba (s 12 … −6 j. prototypu). */
      osEfektu() {
        const UBs = window.__wkUB.uSlad.array, n = UBs.length / 2; let a = null, z = null;
        for (let i = 0; i < n; i++) { const p = UBs[i]; if (p.w <= 12 && !a) a = p; if (p.w >= -6) z = p; }
        if (!a || !z || a === z) return null;
        const d = [a.x - z.x, a.y - z.y, a.z - z.z], l = Math.hypot(...d) || 1; return d.map((v) => v / l);
      }
    };
    window.__wkUB = (await import('/src/3d/warp/kilwater/brylaTSL.js')).UB;
    return !!naped;
  })()`);
  for (const p of String(args.przelaczniki || '').split(',').filter(Boolean)) { const [id, v] = p.split('='); await json(`${HAK}.przelaczniki.ustaw('${id}', '${v}')`); }
}

const stop = (warunek, limit) => json(`window.__wk.stop(${JSON.stringify(warunek)}, ${limit || 20000})`, (limit || 20000) + 30000);
const bieg = () => json(`${HAK}.ustaw({ pauza: false })`);

/** Okręt w pustej przestrzeni (na zachód od Ziemi), kurs `yaw`, po poprzednim skoku (rampa wyjścia i ślizg skończone). */
async function naMiejsce(yaw, dx = -900000, dy = 260000, z = 0) {
  await bieg();
  await json(`${HAK}.naped.przerwij()`);
  if (!await stop('w.state === "idle" && !w.slide && !(w.exitRamp && w.exitRamp.active)', 20000)) throw new Error('poprzedni skok się nie skończył');
  await bieg();
  await json(`${HAK}.ustawGracza('earth', ${dx}, ${dy}, ${z}, ${yaw})`);
  if (!await stop('w.state === "idle" && t > 0.4', 20000)) throw new Error('napęd nie stanął po przestawieniu okrętu');
  await bieg();
  await klatki(6);
}
/** Ładowanie do ułamka `p`; null — nie ruszyło. */
async function laduj(p) {
  await json(`${HAK}.naped.warp()`);
  return stop(`w.state === "charging" && w.charge / w.chargeTime >= ${p}`);
}

async function kamera(u, kurs) {
  if (u.blok) { await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${ZOOM * (u.z || 1)} })`); await klatki(3); return; }
  const az = kurs * 180 / Math.PI - 90 + u.rel;
  await json(`${HAK}.kamera({ tryb: 'wolna', az: ${az.toFixed(3)}, kat: ${u.kat}, zoom: ${ZOOM * u.z}, przes: [0, 0, 0] })`);
  await klatki(3);
}

function arkusz(plik, kafle, kol = 3) {
  const w = Math.round(kafle[0].width / 2), h = Math.round(kafle[0].height / 2), wier = Math.ceil(kafle.length / kol), od = 4;
  const aw = kol * w + (kol - 1) * od, ah = wier * h + (wier - 1) * od, d = new Uint8Array(aw * ah * 4).fill(255);
  kafle.forEach((k, i) => {
    const x0 = (i % kol) * (w + od), y0 = Math.floor(i / kol) * (h + od);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = ((y0 + y) * aw + x0 + x) * 4;
      for (let c = 0; c < 3; c++) {
        const p = (2 * y * k.width + 2 * x) * 4 + c, q = p + k.width * 4;
        d[o + c] = (k.data[p] + k.data[p + 4] + k.data[q] + k.data[q + 4]) >> 2;
      }
    }
  });
  writePng(plik, { width: aw, height: ah, data: d });
}

/** Ułamek pikseli zmienionych przez efekt i średnia siła zmiany (0–255). */
function pokrycie(a, b) {
  let n = 0, s = 0; const N = a.width * a.height;
  for (let i = 0; i < N * 4; i += 4) {
    const r = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
    if (r > 6) n++; s += r;
  }
  return { pokrycie: +(n / N).toFixed(4), sila: +(s / N).toFixed(2) };
}

async function ujecia(nazwa, kurs, opis = {}) {
  const kafle = [], wiersze = [];
  for (const u of wybrane) {
    await kamera(UJECIA[u], kurs);
    const f = join(out, `${nazwa}-${u}.png`), g = join(out, `_bez.png`);
    await screenshotPng(cdp, f);
    await json('window.__wk.efekt(false)'); await klatki(2);
    await screenshotPng(cdp, g);
    await json('window.__wk.efekt(true)'); await klatki(1);
    const a = readPng(f), b = readPng(g); kafle.push(a);
    const st = await json(`({ ...window.__wk.bryla().statsBryla, near: ${HAK}.stats().kamera.near })`);
    const p = pokrycie(a, b);
    const w = { ujecie: u, ...p, wObrysie: st.wObrysie, near: Math.round(st.near) };
    if (args.koszt) w.gpu = await json('window.__wk.koszt()');
    wiersze.push(w);
    if (p.pokrycie < 0.0008) { kod = 1; console.log(`  ${nazwa}: efektu nie widać w ujęciu ${u}`); }
  }
  rmSync(join(out, '_bez.png'), { force: true });
  arkusz(join(out, `arkusz-${nazwa}.png`), kafle);
  if (!args.zostaw) for (const u of wybrane) rmSync(join(out, `${nazwa}-${u}.png`), { force: true });
  console.log(`  ${nazwa}: ${wiersze.map((w) => `${w.ujecie} ${(w.pokrycie * 100).toFixed(0)}%${w.wObrysie ? 'w' : ''}${w.gpu ? ` ${w.gpu.efekt} ms z ${w.gpu.klatka}` : ''}`).join(' · ')}`);
  return { ...opis, ujecia: wiersze };
}

const katMiedzy = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180 / Math.PI;

try {
  await start();
  const sync0 = (await json(`${HAK}.stats()`)).pipelineSync;
  if (sceny.includes('kierunek')) {
    const proby = [];
    const proba = async (nazwa, yaw, przygotuj) => {
      await naMiejsce(yaw);
      if (przygotuj) await przygotuj();
      const s = await laduj(0.6);
      if (!s) { proby.push({ nazwa, blad: 'brak ładowania' }); kod = 1; return; }
      const d = await json('window.__wk.dziob()'), o = await json('window.__wk.osEfektu()');
      const kat = o ? +katMiedzy(d, o).toFixed(2) : null;
      await kamera({ rel: 90, kat: 40, z: 0.8 }, yaw);
      await screenshotPng(cdp, join(out, `kierunek-${nazwa}.png`));
      proby.push({ nazwa, yaw: +(yaw * 180 / Math.PI).toFixed(1), dziob: d.map((v) => +v.toFixed(3)), os: o?.map((v) => +v.toFixed(3)), odchylenie: kat });
      console.log(`  kierunek ${nazwa}: oś efektu odchylona od dziobu o ${kat}°`);
      if (!(kat < 2)) kod = 1;
      await bieg();
    };
    await proba('pierwszy', YAW);
    await stop('w.state === "active"', 8000); await bieg();
    await stop('t > 1'); await bieg();
    await json(`${HAK}.naped.warp()`);                                   // wyjście ze skoku
    await proba('poSkoku', YAW + 2.4);
    await proba('pochylony', YAW - 1.1, async () => {
      await json(`${HAK}.ustaw({ klawisze: ['ArrowDown'] })`); await stop('t > 1.1'); await bieg();
      await json(`${HAK}.ustaw({ klawisze: [] })`);
    });
    await proba('ponowione', YAW + 1.3, async () => {
      await laduj(0.7); await bieg();
      await json(`${HAK}.naped.przerwij()`); await stop('t >= 0.15'); await bieg();
    });
    raport.sceny.kierunek = proby;
  }
  if (sceny.includes('ladowanie')) {
    const w = raport.sceny.ladowanie = {};
    for (const [nazwa, p] of [['25', 0.25], ['55', 0.55], ['95', 0.95]]) {
      await naMiejsce(YAW);
      const s = await laduj(p);
      if (!s) { console.log(`ładowanie ${nazwa}: brak`); kod = 1; continue; }
      w[nazwa] = await ujecia(`ladowanie-${nazwa}`, YAW, { postep: +(s.w.charge / s.w.chargeTime).toFixed(3) });
    }
  }
  const skok = async () => {
    await naMiejsce(YAW);
    await json(`${HAK}.naped.warp()`);
    const s = await stop('w.state === "active"', 20000);
    if (!s) { kod = 1; throw new Error('brak skoku'); }
  };
  if (sceny.includes('lot')) {
    const w = raport.sceny.lot = {};
    for (const [nazwa, t] of [['008', 0.08], ['040', 0.4], ['150', 1.5]]) {
      await skok(); await bieg(); await stop(`t > ${t}`);
      const kurs = await json(`(() => { const d = ${HAK}.naped.stan().warp.dir; return Math.atan2(d.y, d.x); })()`);
      w[nazwa] = await ujecia(`lot-${nazwa}`, kurs, { t });
    }
  }
  if (sceny.includes('wyjscie')) {
    const w = raport.sceny.wyjscie = {};
    for (const [nazwa, t] of [['035', 0.35], ['090', 0.9]]) {
      await skok(); await bieg(); await stop('t > 1.5'); await bieg();
      const kurs = await json(`(() => { const d = ${HAK}.naped.stan().warp.dir; return Math.atan2(d.y, d.x); })()`);
      await json(`${HAK}.naped.warp()`);
      await stop('w.state !== "active"', 20000); await bieg();
      await stop(`t > ${t}`);
      w[nazwa] = await ujecia(`wyjscie-${nazwa}`, kurs, { t });
    }
  }
  const st = await json(`${HAK}.stats()`);
  raport.pipelineSync = st.pipelineSync - sync0; raport.bledyStrony = st.bledy;
  if (raport.pipelineSync > 0) { kod = 1; console.log(`pipeline'y w klatce: ${raport.pipelineSync} ${JSON.stringify(st.pipelineSyncNazwy).slice(0, 400)}`); }
  if (st.bledy.length) { kod = 1; console.log(`błędy strony: ${st.bledy.slice(0, 3).join(' | ').slice(0, 900)}`); }
} catch (e) {
  kod = 1; raport.bledy.push(String(e?.stack || e)); console.log(`BŁĄD: ${e?.stack || e}`);
} finally {
  const zle = L.errors();
  raport.konsola = zle.slice(0, 20).map((l) => String(l).slice(0, 600));
  if (zle.length) { kod = 1; console.log(`konsola (${zle.length}): ${String(zle[0]).slice(0, 700)}`); }
  writeJson(join(relative(repo, out), 'raport.json').replace(/\\/g, '/'), raport);
  await chrome.close(); await server.close();
  console.log(`WYNIK: ${kod ? 'ŹLE' : 'dobrze'} — pipeline'y w klatce ${raport.pipelineSync ?? '?'}, błędy strony ${raport.bledyStrony?.length ?? '?'}, konsola ${zle.length}`);
}
process.exit(kod);
