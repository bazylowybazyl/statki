// MODUŁOWOŚĆ PANCERZA: Bellator z kreatora (prawdziwy kompozytor, demo w headless Chrome) obok sprite'a gry w tej samej
// skali i kadrze (j. świata jak scripts/kreator-tn-ab.mjs: x od środka pudła alfy ku dziobowi, y od osi). Ten sam
// algorytm na obu obrazach (kadr „caly” w natywnej skali sprite'a, maska kadłuba bez 2 px brzegu sylwetki; jasność
// względem mediany kadłuba — `ciemny` i `szew` × mediana) liczy, co daje wrażenie „modułowości”:
//   - PŁYTY: jasne spójne kawałki kadłuba rozdzielone CIEMNYM (≥ `plyta` j²) i udział 5 największych w kadłubie —
//     ile osobnych płyt widzi oko i czy pancerz to kilka dużych płaszczyzn, czy mozaika,
//   - PRZEJŚCIA na liniach skanu (poziomo i pionowo, co piksel; na 100 j. drogi po kadłubie): ciemne / szarawe odcinki
//     między jasnymi — SZEW (tylko szarawy, ≤ `waski` j.: linia podziału), SZPARA (ciemna ≤ `waski` j.), RÓW (ciemny
//     `waski`–`otw` j.: szczelina albo wąski rów między płytami), OTWARTE (> `otw` j.: maszynownia, prześwit);
//     szerokość przejść ciemnych do `otw` j. (mediana) — jak szeroka jest „przerwa” między płytami,
//   - udział ciemnego w kadłubie.
// Maska kadłuba: alfa sprite'a / pole poziomu 0 projektu. Obraz demo: światło gry + malowane; sprite: malowane.
//
//   node scripts/webgpu/kreator-bellator-pancerz.mjs [--etykieta przed|po] [--out .tmp/kreator/bellator-pancerz]
//        [--rev <commit>]  (preset Bellatora z historii gita — np. „przed” po zmianie presetu) [--tylko-plansza]
//        [--skorupa [wzor|pasy|zebra]]  (włączony pancerz z obrysu — jak przełącznik w demie)
//        [--tylko-pomiar]  (ponowny pomiar zrzutów z dysku, bez GPU)
//
// Wynik: <out>/<etykieta>-<kadr>.png, <out>/sprite-<kadr>.png, <out>/<etykieta>-pomiar.json, <out>/sprite-pomiar.json,
// plansze <out>/plansza-<kadr>.png (sprite / przed / po, podpisy i liczby) — kadry: caly (skala sprite'a), rufa, dziob.

import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';
import { readPng, writePng } from './png.mjs';
import { hullDesignPreset } from '../../src/game/hullDesign/hullDesignPresets.js';
import { buildHullField, sampleHullField } from '../../src/game/hullDesign/hullDesignGeometry.js';
import { expandHullDesign } from '../../src/game/hullDesign/hullDesignSchema.js';
import { tnSprite } from '../kreator-tn-ab.mjs';

const args = parseArgs();
const SW = 1600, SH = 900;
const out = resolve(repo, args.out || '.tmp/kreator/bellator-pancerz');
const label = String(args.etykieta || 'po');
const P = { ciemny: 0.62, szew: 0.85, waski: 3, otw: 12, plyta: 30 };
mkdirSync(out, { recursive: true });

const sp = tnSprite('bellator');
const cx = (sp.box[0] + sp.box[2]) / 2, cy = (sp.box[1] + sp.box[3]) / 2;
/** Kadry w j. świata: { x, y, zoom [px/j.] }; caly — natywna rozdzielczość sprite'a (pomiar). */
const FRAMES = {
  caly: { x: cx, y: cy, zoom: 1 / sp.s },
  rufa: { x: -165, y: -82, zoom: Math.min(SW / 290, SH / 170) },
  dziob: { x: 150, y: -80, zoom: Math.min(SW / 290, SH / 170) },
  krata: { x: 95, y: -10, zoom: 9 }                  // wrota ładowni (krata) w kanale osi, luk, rdzeń
};

/** Preset Bellatora z historii gita (plik presetów z importami przepiętymi na moduły repo). */
async function presetAt(rev) {
  const src = execFileSync('git', ['show', `${rev}:src/game/hullDesign/hullDesignPresets.js`], { cwd: repo, encoding: 'utf8' });
  const base = pathToFileURL(join(repo, 'src/game/hullDesign/')).href;
  const code = src.replace(/from '\.\/(.+?)'/g, (_, p) => `from '${base}${p}'`).replace(/from '\.\.\/(.+?)'/g, (_, p) => `from '${new URL('../' + p, base).href}'`);
  const file = join(out, `presety-${rev}.mjs`);
  writeFileSync(file, code);
  return (await import(pathToFileURL(file).href)).hullDesignPreset('bellator');
}
const design = args.rev ? await presetAt(String(args.rev)) : hullDesignPreset('bellator');
// --skorupa: projekt z włączonym pancerzem z obrysu (rytm A „obwódka”, siatka paneli wyłączona — jak przełącznik w demie)
if (args.skorupa) { design.shell = { rhythm: String(args.skorupa) === '1' ? 'wzor' : String(args.skorupa) }; design.panels = 0; }

// ── obraz → piksele kadru ──
const worldAt = (f, px, py) => [f.x + (px + 0.5 - SW / 2) / f.zoom, f.y + (py + 0.5 - SH / 2) / f.zoom];
function spriteFrame(f) {
  const data = new Uint8Array(SW * SH * 4);
  for (let py = 0; py < SH; py++) for (let px = 0; px < SW; px++) {
    const [x, y] = worldAt(f, px, py), c = sp.rgba(x, y), a = c[3] / 255, o = (py * SW + px) * 4;
    data[o] = c[0] * a; data[o + 1] = c[1] * a; data[o + 2] = c[2] * a; data[o + 3] = 255;   // na czarnym tle
  }
  return { width: SW, height: SH, data };
}
function maskOf(f, inside) {
  const m = new Uint8Array(SW * SH);
  for (let py = 0; py < SH; py++) for (let px = 0; px < SW; px++) { const [x, y] = worldAt(f, px, py); m[py * SW + px] = inside(x, y) ? 1 : 0; }
  return m;
}

// ── pomiar ──
/** Transformata odległości (chamfer 3-4, [px]) od pikseli spoza `m`. */
function distance(m, W, H) {
  const d = new Float32Array(W * H);
  const INF = 1e9;
  for (let i = 0; i < W * H; i++) d[i] = m[i] ? INF : 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!d[i]) continue;
    d[i] = Math.min(d[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; if (!d[i]) continue;
    d[i] = Math.min(d[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
  }
  for (let i = 0; i < W * H; i++) d[i] /= 3;
  return d;
}
/** Spójne składowe (4-sąsiedztwo) maski: Int32Array etykiet (0 — tło) i liczba składowych. */
function components(m, W, H) {
  const lab = new Int32Array(W * H), stack = new Int32Array(W * H);
  let n = 0;
  for (let s = 0; s < W * H; s++) {
    if (!m[s] || lab[s]) continue;
    n++; let top = 0; stack[top++] = s; lab[s] = n;
    while (top) {
      const i = stack[--top], x = i % W, y = (i - x) / W;
      if (x > 0 && m[i - 1] && !lab[i - 1]) { lab[i - 1] = n; stack[top++] = i - 1; }
      if (x < W - 1 && m[i + 1] && !lab[i + 1]) { lab[i + 1] = n; stack[top++] = i + 1; }
      if (y > 0 && m[i - W] && !lab[i - W]) { lab[i - W] = n; stack[top++] = i - W; }
      if (y < H - 1 && m[i + W] && !lab[i + W]) { lab[i + W] = n; stack[top++] = i + W; }
    }
  }
  return { lab, n };
}
const quant = (a, q) => { if (!a.length) return 0; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
/** Liczby modułowości obrazu `img` w masce kadłuba `hull` (kadr o skali `zoom` px/j.) + obraz klasyfikacji. */
function measure(img, hull, zoom) {
  const W = img.width, H = img.height, N = W * H, j = 1 / zoom;
  const Y = new Float32Array(N);
  const ys = [];
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    Y[i] = 0.2126 * img.data[o] + 0.7152 * img.data[o + 1] + 0.0722 * img.data[o + 2];
    if (hull[i]) ys.push(Y[i]);
  }
  const med = quant(ys, 0.5), thrD = P.ciemny * med, thrF = P.szew * med;
  // kadłub bez 2 px brzegu sylwetki (antyaliasing i kopuła przy sylwetce nie są szparami)
  const dh = distance(hull, W, H);
  const inner = new Uint8Array(N), dark = new Uint8Array(N);
  let hullN = 0, darkN = 0;
  for (let i = 0; i < N; i++) { if (dh[i] > 2) { inner[i] = 1; hullN++; if (Y[i] < thrD) { dark[i] = 1; darkN++; } } }
  // przejścia na liniach skanu: odcinki nie-jasne między dwoma jasnymi pikselami kadłuba
  const cnt = { szew: 0, szpara: 0, row: 0, otwarte: 0 };
  const widths = [];
  let path = 0;
  const cls = new Uint8Array(N);             // 1 szew, 2 szpara, 3 rów, 4 otwarte
  const scan = (n, len, idx) => {
    for (let a = 0; a < n; a++) {
      let start = -1, minY = 1e9, prevBright = false;
      for (let b = 0; b < len; b++) {
        const i = idx(a, b);
        if (!inner[i]) { start = -1; prevBright = false; continue; }
        path++;
        const br = Y[i] >= thrF;
        if (!br) { if (start < 0 && prevBright) { start = b; minY = 1e9; } if (start >= 0) minY = Math.min(minY, Y[i]); }
        else if (start >= 0) {
          const w = (b - start) * j;
          const k = minY >= thrD ? (w <= P.waski ? 'szew' : null) : (w <= P.waski ? 'szpara' : w <= P.otw ? 'row' : 'otwarte');
          if (k) {
            cnt[k]++;
            if (k === 'szpara' || k === 'row') widths.push(w);
            const c = { szew: 1, szpara: 2, row: 3, otwarte: 4 }[k];
            for (let q = start; q < b; q++) { const t = idx(a, q); if (!cls[t] || c < cls[t]) cls[t] = c; /* węższe przejście wygrywa: wzdłuż szpary skan idzie „otwartym” */ }
          }
          start = -1;
        }
        prevBright = br;
      }
    }
  };
  scan(H, W, (a, b) => a * W + b);
  scan(W, H, (a, b) => b * W + a);
  const per100 = (v) => Math.round(1000 * v / (path * j) * 100) / 1000;
  // płyty: jasne kawałki rozdzielone ciemnym
  const bright = new Uint8Array(N);
  for (let i = 0; i < N; i++) bright[i] = inner[i] && !dark[i] ? 1 : 0;
  const { lab, n } = components(bright, W, H);
  const area = new Float64Array(n + 1);
  for (let i = 0; i < N; i++) if (lab[i]) area[lab[i]]++;
  const minA = P.plyta * zoom * zoom;
  const plateAreas = [];
  for (let k = 1; k <= n; k++) if (area[k] >= minA) plateAreas.push(area[k] * j * j);
  plateAreas.sort((a, b) => b - a);
  const hullA = hullN * j * j;
  const top5 = plateAreas.slice(0, 5).reduce((s, a) => s + a, 0);
  // obraz klasyfikacji: płyty w odcieniach szarości (każda inna), szew żółty, szpara czerwona, rów pomarańczowy,
  // otwarte niebieskie, reszta ciemnego granatowa
  const out = new Uint8Array(N * 4);
  const COL = [null, [235, 205, 60], [230, 45, 40], [245, 130, 30], [50, 110, 230]];
  for (let i = 0; i < N; i++) {
    const o = i * 4; let c = [0, 0, 0];
    if (cls[i]) c = COL[cls[i]];
    else if (dark[i]) c = [40, 50, 110];
    else if (lab[i] && area[lab[i]] >= minA) { const g = 120 + (lab[i] * 47) % 110; c = [g, g + 8, g]; }
    else if (inner[i]) c = [70, 70, 70];
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
  }
  return {
    stats: {
      kadlubJ2: Math.round(hullA), medianaJasnosci: Math.round(med), ciemnePct: Math.round(1000 * darkN / hullN) / 10,
      plyty: plateAreas.length, piecNajwiekszychPct: Math.round(1000 * top5 / hullA) / 10,
      przejsciaNa100J: { szew: per100(cnt.szew), szpara: per100(cnt.szpara), row: per100(cnt.row), otwarte: per100(cnt.otwarte) },
      szerPrzerwyMedJ: Math.round(quant(widths, 0.5) * 10) / 10, szerPrzerwyP90J: Math.round(quant(widths, 0.9) * 10) / 10
    },
    cls: { width: W, height: H, data: out }
  };
}

/** Liczby z projektu: bryły płyt (pętle) po rozwinięciu klocków, klocki pancerza, rowki. */
function designCounts(d) {
  const ex = expandHullDesign(d);
  const plates = ex.shapes.filter((s) => s.blockSet === 'plate' || s.blockSet === 'shell');
  const byL = {};
  for (const s of plates) byL[s.level] = (byL[s.level] || 0) + 1;
  return {
    klockiPancerza: (d.shapes || []).filter((s) => s.kind === 'block' && (s.level ?? 1) >= 1 && s.op !== 'cut').length,
    klockiRamy: (d.shapes || []).filter((s) => s.kind === 'block' && s.level === 0).length,
    brylyPlytNaPoziom: byL, rowki: ex.grooves.length, panels: d.panels, skorupa: !!(d.shell && d.shell.on !== false)
  };
}

// ── zrzuty z demo ──
/** Pomiar kadru „caly” etykiety (zrzut już na dysku) i sprite'a; zapisuje obrazy klasyfikacji. */
function measureLabel(field) {
  const f = FRAMES.caly;
  const m = measure(readPng(join(out, `${label}-caly.png`)), maskOf(f, (x, y) => sampleHullField(field, 0, x, y) < 0), f.zoom);
  writePng(join(out, `${label}-caly-klasy.png`), m.cls);
  const s = measure(spriteFrame(f), maskOf(f, (x, y) => sp.rgba(x, y)[3] > 127.5), f.zoom);
  writeFileSync(join(out, 'sprite-pomiar.json'), JSON.stringify({ parametry: P, pomiar: s.stats }, null, 2) + '\n');
  writePng(join(out, 'sprite-caly-klasy.png'), s.cls);
  return m.stats;
}
const report = { etykieta: label, rev: args.rev || null, parametry: P, projekt: designCounts(design), zrzuty: {}, bledy: [] };
if (args['tylko-pomiar']) {
  // ponowny pomiar zrzutów z dysku (bez GPU): zmiana progów albo miary
  const f = join(out, `${label}-pomiar.json`);
  const prev = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : report;
  prev.parametry = P;
  prev.pomiar = measureLabel(buildHullField(design, { pipes: false, board: false }));
  writeFileSync(f, JSON.stringify(prev, null, 2) + '\n');
  console.log(JSON.stringify(prev.pomiar));
} else if (!args['tylko-plansza']) {
  const field = buildHullField(design, { pipes: false, board: false });
  const { server, base } = await startVite(Number(args.port || 5449));
  const chrome = await startChrome({ width: SW, height: SH, takt: true });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (e, t = 600000) => evaluate(cdp, e, t);
  try {
    await cdp.send('Page.navigate', { url: `${base}/dema/kreator-kadluba-webgpu.html?test=1&ui=warsztat&clean=1` });
    if (!await waitFor(cdp, '!!(window.__kreator && (window.__kreator.ready || window.__kreator.error))', 240000, 400)) throw new Error('demo nie wstało');
    const err = await ev('window.__kreator.error || null');
    if (err) throw new Error(`demo: ${err}`);
    await ev('document.body.classList.add("clean")');
    await ev(`window.__kreator.load(${JSON.stringify(design)}, 'bellator')`);
    await ev('window.__kreator.built()');
    await ev('window.__kreator.setAb(false); window.__kreator.setNetGraph(false)');
    report.siec = await ev(`(() => { const c = window.__kreator.S.netCheck; return c ? { wolne: c.freeEnds, poza: c.outside, ukryte: (c.fuelHidden || []).length } : null; })()`);
    for (const [name, f] of Object.entries(FRAMES)) {
      await ev(`window.__kreator.setCamera(${f.x}, ${f.y}, ${f.zoom})`);
      await ev('window.__kreator.runFrames(4, 60)');
      for (let q = 0; q < 40 && !(await ev('window.__kreator.stats().surfaceReady')); q++) await ev('window.__kreator.runFrames(4, 60)');
      await ev('window.__kreator.runFrames(3, 60)');
      const file = join(out, `${label}-${name}.png`);
      await screenshotPng(cdp, file);
      const st = await ev('window.__kreator.stats()');
      report.zrzuty[name] = { plik: file, sync: st.syncPipes };
      if (!existsSync(join(out, `sprite-${name}.png`))) writePng(join(out, `sprite-${name}.png`), spriteFrame(f));
      if (name === 'caly') report.pomiar = measureLabel(field);
      console.log('zrzut', name, 'sync', st.syncPipes);
    }
    report.bledy = logs.errors().filter((l) => !/favicon|DevTools|\[vite\]/.test(l)).slice(0, 40);
  } catch (e) {
    report.blad = String(e?.stack || e);
    console.error(e);
  } finally {
    await chrome.close();
    await server.close();
  }
  writeFileSync(join(out, `${label}-pomiar.json`), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ pomiar: report.pomiar, projekt: report.projekt, siec: report.siec, bledy: report.bledy.length }, null, 1));
}

// ── plansze (canvas w Chrome: podpisy) ──
const rows = ['sprite', 'przed', 'obwodka', 'po'].filter((k) => existsSync(join(out, `${k}-caly.png`)));
const caption = (k) => {
  const f = join(out, `${k}-pomiar.json`);
  const m = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).pomiar : null;
  const head = { sprite: 'SPRITE GRY', przed: 'KREATOR — PRZED', obwodka: 'KREATOR — PRZED + OBWÓDKA (skorupa włączona w demie)', po: 'KREATOR — PO' }[k] || k;
  return m ? `${head}   płyty ${m.plyty} (5 największych ${m.piecNajwiekszychPct}% kadłuba) · na 100 j.: szwy ${m.przejsciaNa100J.szew}, szpary ${m.przejsciaNa100J.szpara}, rowy ${m.przejsciaNa100J.row}, otwarte ${m.przejsciaNa100J.otwarte} · przerwa ${m.szerPrzerwyMedJ} j. · ciemne ${m.ciemnePct}%` : head;
};
const chrome = await startChrome({ width: 400, height: 300, takt: true });
try {
  for (const kadr of [...Object.keys(FRAMES), 'caly-klasy']) {
    const list = rows.filter((k) => existsSync(join(out, `${k}-${kadr}.png`)));
    if (list.length < 2) continue;
    const imgs = list.map((k) => 'data:image/png;base64,' + readFileSync(join(out, `${k}-${kadr}.png`)).toString('base64'));
    const caps = list.map(caption);
    const crop = kadr.startsWith('caly') ? [200, 80, 1200, 740] : [0, 0, SW, SH];
    const url = await evaluate(chrome.cdp, `(async () => {
      const imgs = ${JSON.stringify(imgs)}, caps = ${JSON.stringify(caps)}, [x0, y0, w, h] = ${JSON.stringify(crop)};
      const s = ${kadr.startsWith('caly') ? 1 : 0.6}, cw = Math.round(w * s), ch = Math.round(h * s), bar = 30;
      const c = new OffscreenCanvas(cw, (ch + bar) * imgs.length), g = c.getContext('2d');
      g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < imgs.length; i++) {
        const b = await createImageBitmap(await (await fetch(imgs[i])).blob());
        const y = i * (ch + bar);
        g.fillStyle = '#1b1d20'; g.fillRect(0, y, cw, bar);
        g.fillStyle = '#e8e2d0'; g.font = '15px Segoe UI, Arial'; g.fillText(caps[i], 10, y + 20);
        g.drawImage(b, x0, y0, w, h, 0, y + bar, cw, ch);
      }
      const blob = await c.convertToBlob({ type: 'image/png' });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return btoa(bin);
    })()`, 120000);
    writeFileSync(join(out, `plansza-${kadr}.png`), Buffer.from(url, 'base64'));
    console.log('plansza', kadr, list.join(' / '));
  }
} finally { await chrome.close(); }
process.exit(report.blad ? 1 : 0);
