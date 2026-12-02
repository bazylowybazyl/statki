// Huta na ringu: pomiary i kadry dzielnicy huty w gospodarzu dzielnic (headless Chrome z GPU przez CDP, własny Vite 5458).
//
// (etap 4b-b baterii) WARIANT DOMYŚLNY = BATERIA TRZECH PIECÓW (`?d=huta` bez parametru); `--bateria 0` — kompleks z jednym
// kotłem (do adresów dochodzi `bateria=0`; części i nazwy plików jak przed etapem — porównanie zasady G).
//
//   node scripts/webgpu/huta-ring.mjs [--out .tmp/huta/bateria/etap4bb/kadry] [--rozmiar 5120x1440] [--bateria 1|0]
//        [--tylko …] [--sekundy 20] [--ksiegaS 300] [--query a=1&b=2] [--prefiks nazwa] [--port 5458]
//
// BATERIA (domyślnie; części `--tylko start,kadry,kino,konflikt,atlas,ksiega,naZywo,ring,ringZywy`):
//   start     `?d=huta&shot=1`: czas startu (harness, rozbieg modelu, ogon), pipeline'y (przy starcie i synchroniczne PO
//             starcie — ma być 0), błędy, rysunki kadru 1
//   kadry     chwila zrzutu (pierwszy metal na wardze + 2 s): wszystkie widoki dzielnicy (kamera gry; PNG + JPEG)
//   kino      z ukosa na tle ringu: od strony kosmosu i od strony ringu
//   konflikt  statek rudy w obrocie przy S-A (zdarzenie `statek-obrot:S-A`) z kamery gry: kadr bez rysunku i z naniesionym
//             łukiem autostrady v 14 000 (gospodarz nic tam nie rysuje), okręgiem obrotu i obrysem statku
//   atlas     Atlas (API gospodarza): przelot drogą przez dzielnicę odcinkami (bez trafień), dolot do kotła K-P od pasa
//             dokowego, w pirs S-C, w statek rudy w ruchu (obrót S-B) — kolizja i bryła, która zatrzymała
//   ksiega    `--ksiegaS` s symulacji (kroki bez zegara ściany): złe kroki księgi baterii, najgorszy bilans, zrzuty
//   naZywo    pętla na żywo (`?d=huta` bez `shot`) `--sekundy` s: kl/s, ms kroku strony (mediana, p95, szczyt), ms klatki
//             montażu, rysunki, pipeline'y synchroniczne po starcie, błędy
//   ring      całe złożenie (`?shot=1`): start, kadr całości i kadr dzielnicy huty (klawisz dzielnicy) z bryłami baterii
//   ringZywy  całe złożenie na żywo (pętla strony — kłęby dymu i warstwa w płaszczyźnie gry płyną): kadr dzielnicy huty po
//             20 s z kłębami trzech kominów
// JEDEN KOCIOŁ (`--bateria 0`; części jak przed etapem: `huta,atlas,dzielnica,ring,kadry`; `--ringBateria 1` — w części `kadry`
// dodatkowo złożenie ringu z baterią: `ring-calosc-bateria`, `ring-huta-bateria` — porównanie z kadrem jednego kotła).
// Wynik: <out>/<prefiks>raport.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startChrome, attachLogs, waitFor, evaluate, sleep, screenshotPng, repo } from './wspolne.mjs';

const args = parseArgs();
const BATERIA = String(args.bateria ?? '1') !== '0';
const [W, H] = (args.rozmiar || (BATERIA ? '5120x1440' : '1600x900')).split('x').map(Number);
if (W > 5120 || H > 1440) throw new Error('kadr najwyżej 5120 × 1440');
const out = resolve(repo, args.out || (BATERIA ? '.tmp/huta/bateria/etap4bb/kadry' : '.tmp/huta/kompleks/runda3/etap2/zrzuty'));
mkdirSync(out, { recursive: true });
const only = args.tylko ? String(args.tylko).split(',') : null;
const want = (k) => !only || only.includes(k);
const pre = args.prefiks ? `${args.prefiks}-` : '';
const SEK = Number(args.sekundy || (BATERIA ? 20 : 6));
// --query a=1&b=2 — dopisane do adresu gospodarza dzielnic (np. ring=0: bez ringu z gry — koszt samych dzielnic)
const Q = `${BATERIA ? '' : '&bateria=0'}${args.query ? `&${args.query}` : ''}`;

// Vite z hakiem „przed”: wybrane pliki z kopii
const przed = args.przed ? resolve(repo, String(args.przed)) : null;
const SWAP = przed ? {
  'dema/ring-dzielnica.js': join(przed, 'ring-dzielnica.js.przed'),
  'dema/ring-dzielnice/huta/index.js': join(przed, 'index.js.przed'),
  'dema/huta.js': join(przed, 'huta.js.przed')
} : {};
const { createServer } = await import('vite');
const server = await createServer({
  root: repo, logLevel: 'error',
  server: { port: Number(args.port || 5458), strictPort: false, hmr: false, watch: { ignored: ['**/*'] } },
  plugins: przed ? [{
    name: 'huta-przed', enforce: 'pre',
    load(id) {
      const p = id.split('?')[0].replace(/\\/g, '/');
      for (const [k, f] of Object.entries(SWAP)) if (p.endsWith(k)) return readFileSync(f, 'utf8');
      return null;
    }
  }] : []
});
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}`;
const chrome = await startChrome({ width: W, height: H, takt: true });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 1800000) => evaluate(cdp, e, t);
const report = { rozmiar: [W, H], bateria: BATERIA, przed: !!przed, pomiary: {}, zrzuty: {}, atlas: null };

async function open(path, flag) {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}${path}` });
  const ok = await waitFor(cdp, `window.${flag} && (window.${flag}.ready || window.${flag}.errors.length > 0)`, 900000);
  if (!ok) throw new Error(`strona nie wstała: ${path}`);
  const errs = await ev(`window.${flag}.errors`);
  if (errs.length) throw new Error(`błąd strony ${path}: ${errs[0]}`);
  return Date.now() - t0;
}
const r2 = (v) => +(+v).toFixed(2);

/** Pomiar na żywo: `SEK` s pętli strony (takt monitora), średnie z próbek co 0,5 s. */
async function live(name, path, flag, statsExpr) {
  const t0 = Date.now();
  await open(path, flag);
  const startMs = Date.now() - t0;
  await sleep(1500);
  const samples = [];
  for (let i = 0; i < SEK * 2; i++) { await sleep(500); samples.push(await ev(statsExpr)); }
  const avg = (f) => r2(samples.reduce((a, s) => a + (f(s) || 0), 0) / samples.length);
  const max = (f) => r2(Math.max(...samples.map((s) => f(s) || 0)));
  const last = samples[samples.length - 1];
  const r = {
    startS: r2(startMs / 1000), fps: avg((s) => s.fps), rysunki: avg((s) => s.calls), gpuMs: avg((s) => s.gpuMs), gpuMsMax: max((s) => s.gpuMs),
    gpuComputeMs: avg((s) => s.gpuComputeMs), krokMs: avg((s) => s.krokMs), krokMsMax: max((s) => s.krokMs),
    rudaMs: avg((s) => s.rudaMs), syncPoStarcie: last.sync, syncLista: last.syncList, bilans: last.bilans, extra: last.extra
  };
  report.pomiary[name] = r;
  console.log(name, JSON.stringify(r));
  return r;
}

// ---------------------------------------------------------------------------------------------------------------------
// BATERIA
async function jpeg(file) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, captureBeyondViewport: false });
  writeFileSync(file, Buffer.from(data, 'base64'));
}
const DZ = 'window.__dzielnica';
const HP = "window.__dzielnica.part('huta')";
/** Kadr (PNG + JPEG) po `frames` klatkach (bez kroków baterii w trybie zrzutów); `draw` — wyrażenie rysujące na kanwie 2D. */
async function shotB(name, setup, { frames = 3, draw = null, png = true } = {}) {
  if (setup) await ev(setup);
  await ev(`${DZ}.renderFramesAsync(${frames})`);
  if (draw) await ev(draw);
  if (png) await screenshotPng(cdp, join(out, `${pre}${name}.png`));
  await jpeg(join(out, `${pre}${name}.jpg`));
  const s = await ev(`(() => { const s = ${DZ}.stats(); return { calls: s.calls, sync: s.pipelines.syncAfterReady, syncList: s.pipelines.syncAfterReadyList, errors: s.errors.length }; })()`);
  report.zrzuty[`${pre}${name}`] = { rysunki: s.calls, sync: s.sync, syncLista: s.syncList, bledy: s.errors };
  console.log(`  ${name}: rys. ${s.calls}, sync po starcie ${s.sync}${s.errors ? `, BŁĘDY ${s.errors}` : ''}`);
  return s;
}
const hutaStats = () => ev(`${HP}.stats()`);
const kotlyTxt = (h) => (h.kotly ? h.kotly.map((k, i) => `${['K-N', 'K-S', 'K-P'][i]} ${k.faza}${k.leje ? ' LEJE' : ''}`).join(' | ') : '');

async function startB() {
  const ms = await open(`/dema/ring-dzielnica.html?d=huta&shot=1${Q}`, '__dzielnica');
  const s = await ev(`(() => { const s = ${DZ}.stats(); const m = ${HP}.mount(); return { pip: s.pipelines, errors: s.errors, mount: m.stats(), huta: s.district.huta }; })()`);
  report.start = {
    msHarness: ms, czasyBudowy: s.mount.czasyBudowy, krok: s.mount.krok,
    pipelines: { render: s.pip.total, syncPrzedStartem: s.pip.sync, syncPoStarcie: s.pip.syncAfterReady, syncLista: s.pip.syncAfterReadyList }, bledy: s.errors, huta: s.huta
  };
  console.log(`start ?d=huta: harness ${(ms / 1000).toFixed(1)} s; rozbieg modelu ${Math.round(s.mount.krok.runUpMs)} ms, ogon ${Math.round(s.mount.krok.tailMs)} ms; pipeline'y ${s.pip.total} (sync przed startem ${s.pip.sync}, po starcie ${s.pip.syncAfterReady}); ${kotlyTxt(s.huta)}`);
  await shotB(`00-start-w1-${W}x${H}`, `${DZ}.view(1)`);
}

async function kadryB() {
  await open(`/dema/ring-dzielnica.html?d=huta&shot=1${Q}`, '__dzielnica');
  const u = await ev(`${HP}.until('warga', 400)`);
  await ev(`${HP}.stepAsync(2)`);
  const h = await hutaStats();
  report.kadryChwila = { zdarzenie: u.zdarzenie, czas: h.time, kotly: h.kotly, leje: h.leje };
  console.log(`kadry: ${u.zdarzenie && u.zdarzenie.kociol} na wardze (t ${u.czas} s); ${kotlyTxt(h)}`);
  const views = await ev(`${DZ}.views()`);
  for (const v of views) {
    const k = Number(v.split(' ')[0]);
    if (k === 9 || k === 0) continue;
    const name = v.split(' · ')[1].normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
    await shotB(`10-w${k}-${name}-${W}x${H}`, `${DZ}.view(${k})`);
  }
}

async function kinoB() {
  await open(`/dema/ring-dzielnica.html?d=huta&shot=1${Q}`, '__dzielnica');
  await ev(`${HP}.until('warga', 400)`);
  await ev(`${HP}.stepAsync(2)`);
  // kamera z ukosa nad baterią (s 0, v ~10 500): od strony kosmosu (ring i Ziemia w tle) i od strony ringu
  await shotB(`20-kino-od-kosmosu-${W}x${H}`, `${DZ}.cine(-Math.PI / 2 - 0.55, 0.36, 15500, 600, 10200)`);
  await shotB(`21-kino-od-ringu-${W}x${H}`, `${DZ}.cine(Math.PI / 2 + 0.45, 0.4, 17000, 600, 10200)`);
  await shotB(`22-kino-kotly-${W}x${H}`, `${DZ}.cine(-Math.PI / 2 + 0.9, 0.42, 7600, 600, 9000)`);
}

async function konfliktB() {
  await open(`/dema/ring-dzielnica.html?d=huta&shot=1${Q}`, '__dzielnica');
  const u = await ev(`${HP}.until('statek-obrot:S-A', 900, 0.25)`);
  // obrót trwa kilka sekund — kadr w połowie obrotu (statek ukośnie)
  await ev(`${HP}.stepAsync(2)`);
  await ev(`${DZ}.renderFramesAsync(2)`);
  const g = await ev(`(() => {
    const D = window.__dzielnica; const p = D.parts.find((q) => q.id === 'huta');
    const t = p.layout.huta.oreDock.turns[0]; const sh = ${HP}.ships().statki.find((s) => /S-A/.test(s.id));
    const w = p.toWorld(t.x, t.z, [0, 0]);
    return { turn: { x: t.x, z: t.z, r: t.r, s: t.s, v: t.v, vMax: t.vMax, over: t.overHighway }, center: w, ship: sh || null };
  })()`);
  report.konflikt = { zdarzenie: u.zdarzenie, ...g };
  console.log(`konflikt: obrót S-A t ${u.czas} s; okrąg r ${g.turn.r.toFixed(0)} wystaje za v 14 000 o ${g.turn.over.toFixed(0)} j.; statek ${g.ship ? `kurs ${(g.ship.kurs * 180 / Math.PI).toFixed(0)}°` : 'niewidoczny'}`);
  // kadr: okrąg obrotu + łuk autostrady (kamera gry, zoom: średnica okręgu ok. 0,8 wysokości kadru)
  const zoom = (H * 0.8) / (2.6 * g.turn.r);
  const setup = `${DZ}.centerXZ(${g.center[0].toFixed(1)}, ${(g.center[1] + 250).toFixed(1)}, ${zoom.toFixed(4)})`;
  await shotB(`30-konflikt-S-A-bez-${W}x${H}`, setup);
  const draw = `(async () => {
    const U = await import('/dema/ring-dzielnice/kit/uklad.js');
    const D = window.__dzielnica; const p = D.parts.find((q) => q.id === 'huta');
    const cam = D.state.cam; const z = cam.zoom;
    const cv = document.getElementById('c'); const c = cv.getContext('2d'); const W = cv.width, H = cv.height;
    // P0 gospodarza = kamera − środek kadru (centerXZ: cam = P0 + punkt)
    const P0x = cam.x - ${g.center[0].toFixed(3)}, P0y = cam.y - ${(g.center[1] + 250).toFixed(3)};
    const toS = (x, zz) => [(P0x + x - cam.x) * z + W / 2, (P0y + zz - cam.y) * z + H / 2];
    const loc = (x, zz) => { const w = p.toWorld(x, zz, [0, 0]); return toS(w[0], w[1]); };
    c.save(); c.lineWidth = 4;
    // łuk autostrady v 14 000 (granica kontraktu dzielnic) — czerwony przerywany
    c.strokeStyle = '#ff5050'; c.setLineDash([22, 12]); c.beginPath();
    for (let i = 0; i <= 200; i++) { const s = p.sMin + (p.sMax - p.sMin) * i / 200; const [x, zz] = U.yardPoint(s, 14000); const q = toS(x, zz); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }
    c.stroke();
    // okrąg obrotu S-A (zielony) i jego część za łukiem
    const t = p.layout.huta.oreDock.turns[0];
    c.setLineDash([]); c.strokeStyle = '#5fe08a'; c.beginPath();
    for (let k = 0; k <= 128; k++) { const a = k / 128 * Math.PI * 2; const q = loc(t.x + Math.cos(a) * t.r, t.z + Math.sin(a) * t.r); if (k) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }
    c.stroke();
    // pas dokowy (krawędzie, żółte przerywane)
    const L = p.layout.huta.oreDock.lane; c.strokeStyle = '#ffd24a'; c.setLineDash([12, 10]); c.lineWidth = 3;
    for (const zz of [L.z - L.half, L.z + L.half]) { c.beginPath(); const a = loc(L.x0, zz), b = loc(L.x1, zz); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
    // obrys statku S-A z pozy modelu (biały)
    const sh = ${HP}.ships().statki.find((s) => /S-A/.test(s.id));
    if (sh) {
      const hl = 900, hw = 360, co = Math.cos(sh.kurs), si = Math.sin(sh.kurs); c.setLineDash([]); c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.beginPath();
      [[hl, hw], [-hl, hw], [-hl, -hw], [hl, -hw], [hl, hw]].forEach(([u, v], i) => { const q = loc(sh.x + co * u - si * v, sh.z + si * u + co * v); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); });
      c.stroke();
    }
    const fs = Math.round(H / 34); c.font = '600 ' + fs + 'px Segoe UI, system-ui, sans-serif'; c.textAlign = 'left';
    const lab = (t1, q, col) => { const w = c.measureText(t1).width; c.fillStyle = 'rgba(4,6,9,0.78)'; c.fillRect(q[0] - 10, q[1] - fs, w + 20, fs * 1.45); c.fillStyle = col; c.fillText(t1, q[0], q[1]); };
    const [ax, az] = U.yardPoint(t.s - 600, 14000); const qa = toS(ax, az);
    lab('AUTOSTRADA — łuk v 14 000 (granica dzielnicy; gospodarz tu nic nie rysuje)', [qa[0] - W * 0.25, qa[1] + fs * 1.6], '#ff8080');
    lab('okrąg obrotu S-A: wystaje ' + Math.round(t.overHighway) + ' j. za łuk', loc(t.x + t.r * 0.75, t.z - t.r * 0.95), '#7fffa8');
    lab('pas dokowy v 12 990 ± 360', loc(t.x - t.r * 2.6, L.z - L.half - 120), '#ffd24a');
    if (sh) lab('statek rudy S-A w obrocie (kurs ' + Math.round(sh.kurs * 180 / Math.PI) + '°)', loc(sh.x - 900, sh.z - 700), '#ffffff');
    c.restore(); return true;
  })()`;
  await shotB(`31-konflikt-S-A-opis-${W}x${H}`, setup, { draw });
  // z ukosa nad okręgiem (pas dokowy, statek w obrocie, przestrzeń za łukiem)
  await shotB(`32-konflikt-S-A-ukos-${W}x${H}`, `${DZ}.cine(-Math.PI / 2 - 0.25, 0.5, 6500, ${g.turn.s.toFixed(1)}, ${g.turn.v.toFixed(1)})`);
}

async function atlasB() {
  await open(`/dema/ring-dzielnica.html?d=huta&shot=1${Q}`, '__dzielnica');
  const res = {};
  const st = () => ev(`(() => { const s = ${DZ}.stats(); return { x: s.player.x, z: s.player.z, speed: s.player.speed, hits: s.collision.hits, lastHit: s.collision.lastHit, place: s.place }; })()`);
  // teleport na punkt dzielnicy (x, z) z kursem świata `angle` (kurs dzielnicy = kurs świata, `d=huta` bez obrotu)
  const tp = (x, z, angle, zoom = 0.3) => ev(`(async () => { const U = await import('/dema/ring-dzielnice/kit/uklad.js'); const a = U.yardToArc(${x}, ${z}, {}); ${DZ}.teleport(a.s, a.v, ${angle}, ${zoom}); return true; })()`);
  const fly = async (sec, keys = ['KeyW']) => {
    for (const k of keys) await ev(`${DZ}.key('${k}', true)`);
    const tor = [];
    for (let t = 0; t < sec; t += 0.5) { await ev(`${DZ}.simulate(0.5)`); const s = await st(); tor.push([r2(t + 0.5), Math.round(s.x), Math.round(s.z), Math.round(s.speed)]); }
    for (const k of keys) await ev(`${DZ}.key('${k}', false)`);
    return tor;
  };
  // (1) przelot DROGĄ przez dzielnicę odcinkami 2 000 j. (kurs wzdłuż łuku na początku odcinka) — bez trafień
  {
    const h0 = (await st()).hits;
    const seg = [];
    for (let s = -8800; s <= 8800; s += 2000) {
      await ev(`(async () => { const U = await import('/dema/ring-dzielnice/kit/uklad.js'); const D = window.__dzielnica; D.teleport(${s}, D.ring.merged.v.road + 650, U.yardTangent(${s}), 0.2); return true; })()`);
      const tor = await fly(3, ['KeyW']);
      const s1 = await st();
      seg.push({ s0: s, koniec: tor[tor.length - 1], trafien: s1.hits - h0, ostatnie: s1.lastHit, miejsce: s1.place });
    }
    const hits = (await st()).hits - h0;
    res.droga = { odcinki: seg, trafien: hits };
    console.log(`atlas: przelot drogą — ${seg.length} odcinków, trafień ${hits}`);
    await shotB(`40-atlas-droga-${W}x${H}`, null);
  }
  const layout = await ev(`(() => { const L = ${DZ}.parts.find((q) => q.id === 'huta').layout; return { kotly: L.solids.filter((s) => /kocioł K-/.test(s.id)).map((s) => ({ id: s.id, pts: s.points })), pirs: L.solids.filter((s) => /pirs rudy S-C/.test(s.id)).map((s) => ({ id: s.id, pts: s.points })) }; })()`);
  const cen = (pts) => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  const hitRun = async (name, x, z, angle, sec, keys) => {
    const h0 = await st();
    await tp(x, z, angle);
    const tor = await fly(sec, keys);
    const s1 = await st();
    const r = { start: [Math.round(x), Math.round(z), r2(angle)], tor, trafien: s1.hits - h0.hits, bryla: s1.lastHit, koniec: [Math.round(s1.x), Math.round(s1.z)] };
    res[name] = r;
    console.log(`atlas: ${name} — trafień ${r.trafien}, bryła „${r.bryla}”, koniec ${r.koniec}`);
    return r;
  };
  // (2) dolot do baterii od pasa dokowego w kocioł K-P (kurs ku ringowi, −z)
  const kp = layout.kotly.find((k) => /K-P/.test(k.id));
  const [kx, kz] = cen(kp.pts);
  await hitRun('kociolKP', kx, kz + 1900, -Math.PI / 2, 8, ['KeyW', 'ShiftLeft']);
  await shotB(`41-atlas-kociol-KP-${W}x${H}`, null);
  // (3) w pirs S-C od pasa dokowego (kurs −z)
  const [px] = cen(layout.pirs[0].pts);
  const pz = Math.max(...layout.pirs[0].pts.map((p) => p[1]));
  await hitRun('pirsSC', px, pz + 1500, -Math.PI / 2, 6, ['KeyW']);
  await shotB(`42-atlas-pirs-SC-${W}x${H}`, null);
  // (4) w statek rudy w ruchu (obrót S-B): bateria stoi w chwili obrotu, bryły statków z pozy tej klatki
  const u = await ev(`${HP}.until('statek-obrot:S-B', 900, 0.25)`);
  await ev(`${HP}.stepAsync(1.5)`);
  await ev(`${DZ}.renderFramesAsync(2)`);
  const sh = await ev(`${HP}.ships()`);
  const sb = sh.statki.find((s) => /S-B/.test(s.id));
  res.statekSB = { zdarzenie: u.zdarzenie, statek: sb, bryly: sh.bryly };
  if (sb) {
    await hitRun('statekWRuchu', sb.x + 2600, sb.z, Math.PI, 6, ['KeyW']);
    res.statekWRuchu.statek = sb;
    await shotB(`43-atlas-statek-SB-${W}x${H}`, null);
  }
  report.atlas = res;
}

async function ksiegaB() {
  await open(`/dema/ring-dzielnica.html?d=huta&shot=1${Q}`, '__dzielnica');
  const S = Number(args.ksiegaS || 300);
  const t0 = Date.now();
  await ev(`(() => { const m = ${HP}.mount(); const L = m.ledger; L.bad = 0; L.steps = 0; L.worst = 0; L.worstStyk = 0; L.firstBad = null; return true; })()`);
  const z0 = await ev(`${HP}.mount().bat.stats.pours.length`);
  for (let t = 0; t < S; t += 10) await ev(`${HP}.stepAsync(10)`);
  const a = await ev(`(() => { const m = ${HP}.mount(); const a = m.audit(); const b = m.battery(); return { bilans: a.bilans, ok: a.ok, zlychKrokow: a.zlychKrokow, krokow: a.krokow, najgorszyBilans: a.najgorszyBilans, najgorszeStyki: a.najgorszeStyki, pierwszyZly: a.pierwszyZly, zrzutow: b.stats.zrzutow, glodS: b.stats.glodS, czas: b.czas, magazyn: m.yardCounters() }; })()`);
  a.zrzutowWOknie = a.zrzutow - z0;
  a.scianaS = r2((Date.now() - t0) / 1000);
  report.ksiega = a;
  console.log(`księga ${S} s: złych kroków ${a.zlychKrokow} z ${a.krokow}, najgorszy bilans ${a.najgorszyBilans}, zrzutów w oknie ${a.zrzutowWOknie}, głód ${a.glodS} s (ściana ${a.scianaS} s)`);
}

async function naZywoB() {
  await open(`/dema/ring-dzielnica.html?d=huta${Q}`, '__dzielnica');
  await sleep(3000);
  await ev(`${HP}.mount().profReset()`);
  const samples = [];
  for (let i = 0; i < SEK * 2; i++) {
    await sleep(500);
    samples.push(await ev(`(() => { const s = ${DZ}.stats(); return { fps: ${DZ}.state.fps, calls: s.calls, krok: s.district.huta.sim.stepMs }; })()`));
  }
  const m = await ev(`(() => { const s = ${DZ}.stats(); const ms = ${HP}.mount().stats(); return { klatka: ms.kosztKlatki, krok: ms.kosztKroku, sync: s.pipelines.syncAfterReady, syncList: s.pipelines.syncAfterReadyList, errors: s.errors, huta: s.district.huta }; })()`);
  const avg = (f) => r2(samples.reduce((a, s) => a + f(s), 0) / samples.length);
  report.naZywo = { sekund: SEK, klS: avg((s) => s.fps), rysunki: avg((s) => s.calls), rysunkiMax: Math.max(...samples.map((s) => s.calls)), krokStronyMs: m.krok, klatkaMontazuMs: m.klatka, syncPoStarcie: m.sync, syncLista: m.syncList, bledy: m.errors, ksiega: m.huta.ksiega, czas: m.huta.time };
  console.log(`na żywo ${SEK} s: ${report.naZywo.klS} kl/s, rysunki ${report.naZywo.rysunki} (najwięcej ${report.naZywo.rysunkiMax}), krok strony ${JSON.stringify(m.krok)}, klatka montażu ${JSON.stringify(m.klatka)}, sync po starcie ${m.sync}, błędy ${m.errors.length}`);
}

async function ringB() {
  const ms = await open(`/dema/ring-dzielnica.html?shot=1${Q}`, '__dzielnica');
  const s0 = await ev(`(() => { const s = ${DZ}.stats(); return { pip: s.pipelines, huta: s.district.huta, budowle: s.buildings.length }; })()`);
  report.ring = { msHarness: ms, pipelines: s0.pip.total, syncPrzedStartem: s0.pip.sync, huta: s0.huta, budowle: s0.budowle };
  console.log(`złożenie ringu: start ${(ms / 1000).toFixed(1)} s, pipeline'y ${s0.pip.total}, huta ${JSON.stringify(s0.huta)}`);
  // kłęby dymu płyną w klatkach `renderFrames` (warstwa w płaszczyźnie gry — tylko z pętlą strony: część `ringZywy`)
  await ev(`${DZ}.renderFramesAsync(600)`);
  report.ring.calosc = await shotB(`50-ring-calosc-${W}x${H}`, `${DZ}.view(1)`);
  const views = await ev(`${DZ}.views()`);
  const hk = views.find((v) => /Huta/.test(v));
  report.ring.huta = await shotB(`51-ring-huta-${W}x${H}`, `${DZ}.view(${Number(hk.split(' ')[0])})`);
  // kino z ukosa: huta na tle ringu w złożeniu
  const sH = await ev(`(() => { const p = ${DZ}.parts.find((q) => q.id === 'huta'); return (p.sMin + p.sMax) / 2; })()`);
  report.ring.kino = await shotB(`52-ring-huta-kino-${W}x${H}`, `${DZ}.cine(-Math.PI / 2 - 0.5 + ${sH} / 43752, 0.34, 22000, ${sH + 600}, 10000)`);
}

async function ringZywyB() {
  await open(`/dema/ring-dzielnica.html${Q ? `?${Q.slice(1)}` : ''}`, '__dzielnica');
  const views = await ev(`${DZ}.views()`);
  const hk = views.find((v) => /Huta/.test(v));
  await ev(`${DZ}.view(${Number(hk.split(' ')[0])})`);
  await sleep(20000);
  await screenshotPng(cdp, join(out, `${pre}53-ring-huta-zywy-${W}x${H}.png`));
  await jpeg(join(out, `${pre}53-ring-huta-zywy-${W}x${H}.jpg`));
  // zbliżenie: kominy huty z kłębami (kamera gry nad trzema kominami)
  await ev(`(() => { const D = window.__dzielnica; const p = D.parts.find((q) => q.id === 'huta'); const k = p.layout.huta.kominy; const x = k.reduce((a, c) => a + c.x, 0) / k.length; const z = k.reduce((a, c) => a + c.z, 0) / k.length; const w = p.toWorld(x, z + 700, [0, 0]); D.centerXZ(w[0], w[1], 0.22); return true; })()`);
  await sleep(4000);
  await screenshotPng(cdp, join(out, `${pre}54-ring-huta-kominy-zywy-${W}x${H}.png`));
  await jpeg(join(out, `${pre}54-ring-huta-kominy-zywy-${W}x${H}.jpg`));
  const s = await ev(`(() => { const s = ${DZ}.stats(); return { calls: s.calls, fps: ${DZ}.state.fps, sync: s.pipelines.syncAfterReady, syncList: s.pipelines.syncAfterReadyList, errors: s.errors, dym: s.dym }; })()`);
  report.ringZywy = s;
  console.log(`złożenie na żywo: rys. ${s.calls}, ${r2(s.fps)} kl/s, sync po starcie ${s.sync}, błędy ${s.errors.length}`);
}

try {
  if (BATERIA) {
    if (want('start')) await startB();
    if (want('kadry')) await kadryB();
    if (want('kino')) await kinoB();
    if (want('konflikt')) await konfliktB();
    if (want('atlas')) await atlasB();
    if (want('ksiega')) await ksiegaB();
    if (want('naZywo')) await naZywoB();
    if (want('ring')) await ringB();
    if (want('ringZywy')) await ringZywyB();
  } else {
    // JEDEN KOCIOŁ (jak przed etapem 4b-b; adresy z `bateria=0`)
    if (want('huta')) {
      await live('huta.html', '/dema/huta.html?bateria=0', '__huta', `(() => { const s = window.__huta.stats(); return { fps: s.fps, calls: s.calls, gpuMs: s.gpuMs, gpuComputeMs: s.gpuComputeMs, krokMs: s.sim.stepMs, rudaMs: s.ruda.msKroku, sync: s.pipelines.syncAfterReady, syncList: s.pipelines.syncAfterReadyList, bilans: s.ksiega.ok ? 0 : s.ksiega.bilans, extra: { faza: s.phase, czas: s.time } }; })()`);
    }
    if (want('atlas')) {
      await open('/dema/huta.html?bateria=0&shot=1', '__huta');
      const L = await ev('window.__huta.layout()');
      const res = {};
      // 1) od drogi w oś kotła (kurs +z), pełny ciąg z dopalaczem 8 s
      await ev(`window.__huta.atlas(${L.XC}, 6900, Math.PI / 2, true)`);
      res.kociol = await ev(`window.__huta.atlasFly(8, ['KeyW', 'ShiftLeft'], 0.5)`);
      await ev('window.__huta.renderFrames(3)');
      await ev(`window.__huta.camera(${L.XC}, ${L.ZC - 900}, 0.5)`);
      await ev('window.__huta.renderFrames(3)');
      await screenshotPng(cdp, join(out, `${pre}atlas-kociol.png`));
      // 2) od drogi w skład K (kurs +z)
      await ev(`window.__huta.atlas(9500, 6600, Math.PI / 2, true)`);
      res.magazynK = await ev(`window.__huta.atlasFly(8, ['KeyW', 'ShiftLeft'], 0.5)`);
      // 3) od kosmosu w kocioł po skosie (kurs −z, z przesunięciem — ma się zsunąć po ścianie bryły albo stanąć)
      await ev(`window.__huta.atlas(${L.XC + 300}, 12400, -Math.PI / 2, true)`);
      res.odKosmosu = await ev(`window.__huta.atlasFly(10, ['KeyW'], 0.5)`);
      await ev('window.__huta.renderFrames(3)');
      const s = await ev('window.__huta.stats()');
      res.koniec = s.atlas;
      report.atlas = res;
      for (const [k, v] of Object.entries(res)) if (v && v.tor) console.log('atlas', k, 'trafienia', JSON.stringify(v.hits), 'koniec', JSON.stringify(v.tor[v.tor.length - 1]));
    }
    if (want('dzielnica')) {
      await live('dzielnica ?d=huta', `/dema/ring-dzielnica.html?d=huta${Q}`, '__dzielnica', `(async () => { const C = (await import('/src/3d/core3d.js')).Core3D; const s = window.__dzielnica.stats(); const h = s.district.huta || {}; return { fps: s.fps ?? window.__dzielnica.state.fps, calls: s.calls, gpuMs: s.gpuMs ?? C.gpuFrameMs, gpuComputeMs: s.gpuComputeMs ?? C.gpuComputeMs, krokMs: h.sim ? h.sim.stepMs : 0, rudaMs: h.ruda ? h.ruda.msKroku : 0, sync: s.pipelines ? s.pipelines.syncAfterReady : -1, syncList: s.pipelines ? s.pipelines.syncAfterReadyList : [], bilans: h.ksiega ? (h.ksiega.ok ? 0 : h.ksiega.bilans) : null, extra: { faza: h.phase, czas: h.time, budowle: s.buildings.length, budowaHuty: window.__dzielnica.part && window.__dzielnica.part('huta').mount ? (window.__dzielnica.part('huta').mount() || {}).buildMs : null, rozbiegMs: h.sim ? h.sim.runUpMs : null } }; })()`);
    }
    if (want('ring')) {
      await live('ring (całość)', `/dema/ring-dzielnica.html?${Q.slice(1)}`, '__dzielnica', `(async () => { const C = (await import('/src/3d/core3d.js')).Core3D; const s = window.__dzielnica.stats(); const h = s.district.huta || {}; return { fps: s.fps ?? window.__dzielnica.state.fps, calls: s.calls, gpuMs: s.gpuMs ?? C.gpuFrameMs, gpuComputeMs: s.gpuComputeMs ?? C.gpuComputeMs, krokMs: h.sim ? h.sim.stepMs : 0, rudaMs: 0, sync: s.pipelines ? s.pipelines.syncAfterReady : -1, syncList: s.pipelines ? s.pipelines.syncAfterReadyList : [], bilans: null, extra: { huta: h.live === undefined ? 'stara' : h.live ? 'na żywo' : 'bryły', budowle: s.buildings.length, budowaHuty: window.__dzielnica.part && window.__dzielnica.part('huta').mount ? (window.__dzielnica.part('huta').mount() || {}).buildMs : null } }; })()`);
    }
    if (want('kadry')) {
      const shot = async (name, setup, frames = 3) => {
        await ev(setup);
        await ev(`window.__dzielnica.renderFramesAsync ? window.__dzielnica.renderFramesAsync(${frames}) : window.__dzielnica.renderFrames(${frames})`);
        await sleep(400);
        await ev('window.__dzielnica.renderFrames(1)');
        await screenshotPng(cdp, join(out, `${pre}${name}.png`));
        const s = await ev('window.__dzielnica.stats()');
        report.zrzuty[`${pre}${name}.png`] = { rysunki: s.calls, sync: s.pipelines ? s.pipelines.syncAfterReady : -1, syncLista: s.pipelines ? s.pipelines.syncAfterReadyList : [] };
        console.log(name, 'rys.', s.calls, 'sync', s.pipelines ? s.pipelines.syncAfterReady : '?');
      };
      const t0 = Date.now();
      await open(`/dema/ring-dzielnica.html?d=huta&shot=1${Q}`, '__dzielnica');
      report.startJedenKociolMs = Date.now() - t0;
      const errs0 = await ev('window.__dzielnica.errors');
      report.startJedenKocioł = { ms: report.startJedenKociolMs, bledy: errs0, syncPoStarcie: (await ev('window.__dzielnica.stats()')).pipelines.syncAfterReady };
      // kompleks pracuje 4 s (kroki bez zegara ściany), potem kadry
      await ev('window.__dzielnica.stepAsync ? window.__dzielnica.stepAsync(4) : window.__dzielnica.simulate(4)');
      const L = await ev('(() => { const l = window.__dzielnica.layout; return { DX: l.huta.DX ?? -2400, box: l.huta.complexBox, bays: l.truckBays.map((b) => ({ id: b.id, s: b.s, v: b.v, x: b.x, z: b.z })) }; })()');
      // kamera gry (z góry): cała dzielnica od drogi po statek rudy (v ~900…13 700), przy bramie (droga, rząd, ulica, skład K)
      // i nad kotłem
      await shot('dz-gra-calosc', `window.__dzielnica.centerXZ(0, 7300, ${Math.min(W / 14000, H / 12800).toFixed(4)})`);
      const gIn = await ev('window.__dzielnica.layout.huta.gates ? window.__dzielnica.layout.huta.gates[0].x : 0');
      await shot('dz-gra-droga', `window.__dzielnica.centerXZ(${(gIn + 1600).toFixed(0)}, 5200, ${Math.min(W / 9000, H / 6400).toFixed(4)})`);
      await shot('dz-gra-kociol', `window.__dzielnica.centerXZ(${(2400 + L.DX).toFixed(0)}, 8600, ${(H / 3600).toFixed(4)})`);
      // z ukosa od drogi (kamera po stronie ringu, patrzy w przestrzeń) i od kosmosu
      await shot('dz-ukos-droga', `window.__dzielnica.cine(Math.PI / 2 + 0.35, 0.42, 16000, 0, 9500)`);
      await shot('dz-ukos-kosmos', `window.__dzielnica.cine(-Math.PI / 2 - 0.4, 0.38, 16000, 0, 9500)`);
      // zatoka K-E z bliska: z góry nad składem K i z ukosa nisko od wschodu (pod posadzką)
      const be = L.bays.find((b) => b.id.endsWith('T1')) || L.bays[0];
      await shot('dz-zatoka-K-gora', `window.__dzielnica.centerXZ(${be.x.toFixed(0)}, ${be.z.toFixed(0)}, ${(H / 1500).toFixed(4)})`);
      await shot('dz-zatoka-K-ukos', `window.__dzielnica.cine(0.25, 0.22, 2600, ${be.s.toFixed(0)}, ${be.v.toFixed(0)})`);
      // pod posadzką składu K (kamera między posadzką a pokładem, wzdłuż pasa zatoki od wschodu): stoły wydawania w dole
      await shot('dz-zatoka-K-spod', `window.__dzielnica.cine(0.12, -0.16, 1700, ${(be.s - 200).toFixed(0)}, ${be.v.toFixed(0)})`);
      // całe złożenie ringu z hutą: kadr całości i kadr dzielnicy huty
      await open(`/dema/ring-dzielnica.html?shot=1${Q}`, '__dzielnica');
      await shot('ring-calosc', 'window.__dzielnica.view(1)');
      const views = await ev('window.__dzielnica.views()');
      const hk = views.find((v) => /Huta/.test(v));
      if (hk) await shot('ring-huta', `window.__dzielnica.view(${Number(hk.split(' ')[0])})`);
      // (etap 4b-b) to samo złożenie z hutą w wariancie domyślnym (bateria) — kadr przed / po różni się tylko w wycinku huty
      if (args.ringBateria) {
        await open(`/dema/ring-dzielnica.html?shot=1${args.query ? `&${args.query}` : ''}`, '__dzielnica');
        await shot('ring-calosc-bateria', 'window.__dzielnica.view(1)');
        if (hk) await shot('ring-huta-bateria', `window.__dzielnica.view(${Number(hk.split(' ')[0])})`);
      }
    }
  }
} catch (err) {
  console.error('BŁĄD', err.stack || err);
  report.blad = String(err.stack || err);
} finally {
  report.bledy = logs.errors().slice(0, 30);
  writeFileSync(join(out, `${pre}raport.json`), JSON.stringify(report, null, 1));
  await chrome.close();
  await server.close();
}
