// Kadry i pomiary WZORCA WYGLĄDU KOTŁA huty (`dema/ring-dzielnice/huta/kociol/`) na stronie kompleksu `dema/huta.html`
// (headless Chrome z GPU przez CDP, własny Vite 5458).
//
//   node scripts/webgpu/huta-kociol.mjs [--rozmiar 2560x1440|5120x1440] [--out .tmp/huta/wyglad/<katalog>]
//        [--query kociol=stary] [--kadry g1,g2,c1] [--faza dokarmianie] [--prefiks nazwa] [--koszt 1] [--port 5458]
//
// Kadry (`--kadry`, domyślnie wszystkie):
//   g1  kamera gry nad kotłem, zoom 1            g2  kamera gry: kocioł z pomostem, zoom 0,74
//   g3  kamera gry: statek tuż przy kotle, zoom 1 (płaszcz w perspektywie)
//   g4  kamera gry: pomost z numerem, zoom 2     g5  kamera gry: korona z bliska, zoom 3,2
//   g6  kamera gry: daleko, zoom 0,3             c1…c4  z ukosa z czterech stron, c5 — od dołu z hali
// `--koszt N`: po kadrach pomiar GPU na kadrach g1, g2, g3, g5, c1 (mediana, min i max z N ≥ 6 odczytów `stats().gpuMs`
// co 12 klatek; rozrzut robi głównie gaz komory — porównanie wariantów z `--query gaz=0`).
// Strona kroczy tylko przez API (`__huta.simulate`, `seek`, `renderFrames`). Raport: `<prefiks>raport.json`.
// (etap 4b-b baterii) `dema/huta.html` domyślnie otwiera baterię trzech pieców — harness mierzy JEDEN KOCIOŁ: adres z `bateria=0`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';
import { KOMPLEKS } from '../../dema/ring-dzielnice/huta/kompleks/uklad.js';

const args = parseArgs();
const [W, H] = (args.rozmiar || '2560x1440').split('x').map(Number);
if (W > 5120 || H > 1440) throw new Error('kadr najwyżej 5120 × 1440');
const out = resolve(repo, args.out || '.tmp/huta/wyglad/kadry');
mkdirSync(out, { recursive: true });
const pre = args.prefiks ? `${args.prefiks}-` : '';
const q = args.query ? `&${args.query}` : '';
const phase = args.faza || 'dokarmianie';
const XC = KOMPLEKS.XC;
const ZC = KOMPLEKS.ZC;
// wysokość K-7 korony kotła w rysunku (płaszczyzna gry 116 + 319)
const YK = 116 + 200;

/** Kadry: `top` — [x, z, zoom] w układzie kompleksu; `cine` — [az, el, odległość, x, y K-7, z]. */
const KADRY = {
  g1: { top: [XC, ZC, 1] },
  g2: { top: [XC - 470, ZC, 0.74] },
  g3: { top: [XC, ZC - 1100, 1] },
  g4: { top: [XC - 900, ZC + 560, 2] },
  g5: { top: [XC + 420, ZC - 400, 3.2] },
  g6: { top: [XC - 300, ZC, 0.3] },
  g7: { top: [XC - 560, ZC - 620, 2] },
  c1: { cine: [2.2, 0.5, 2700, XC - 200, YK, ZC] },
  c2: { cine: [-2.3, 0.42, 2500, XC - 100, YK, ZC] },
  c3: { cine: [-0.75, 0.5, 2600, XC, YK, ZC] },
  c4: { cine: [0.8, 0.36, 2400, XC, YK - 200, ZC] },
  c5: { cine: [-0.6, -0.12, 2300, XC + 100, -500, ZC] }
};
const names = args.kadry ? String(args.kadry).split(',') : Object.keys(KADRY);

const { server, base } = await startVite(Number(args.port || 5458));
const chrome = await startChrome({ width: W, height: H, takt: true });
await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 900000) => evaluate(cdp, e, t);
const r2 = (v) => +(+v).toFixed(2);
const report = { rozmiar: [W, H], query: args.query || '', faza: phase, kadry: {}, koszt: {} };
const setCam = (k) => {
  const c = KADRY[k];
  if (!c) throw new Error(`nie ma kadru ${k}`);
  return c.top ? ev(`window.__huta.camera(${c.top[0]}, ${c.top[1]}, ${c.top[2]}, 0)`) : ev(`window.__huta.cine(${c.cine.join(', ')})`);
};

try {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/dema/huta.html?bateria=0&shot=1${q}` });
  const ok = await waitFor(cdp, 'window.__huta && (window.__huta.ready || window.__huta.errors.length > 0)', 900000);
  if (!ok) throw new Error('demo nie wstało');
  const errs = await ev('window.__huta.errors');
  if (errs.length) throw new Error(`błąd strony: ${errs[0]}`);
  report.startMs = Date.now() - t0;
  await ev('window.__huta.simulate(2)');
  if (phase !== 'start') await ev(`window.__huta.seek(${JSON.stringify(phase)}, 6)`);
  for (const k of names) {
    await setCam(k);
    await ev('window.__huta.renderFrames(4)');
    const file = `${pre}${k}.png`;
    await screenshotPng(cdp, join(out, file));
    const s = await ev('window.__huta.stats()');
    report.kadry[k] = { plik: file, rysunki: s.calls, gpuMs: r2(s.gpuMs), sync: s.pipelines.syncAfterReady, faza: s.phase };
    console.log(file, 'rys.', s.calls, 'gpu', r2(s.gpuMs), 'sync po starcie', s.pipelines.syncAfterReady, s.phase);
  }
  if (args.koszt) {
    const nK = Math.max(6, Number(args.koszt) || 6);
    for (const k of ['g1', 'g2', 'g3', 'g5', 'c1']) {
      await setCam(k);
      await ev('window.__huta.renderFrames(24)');
      const xs = [];
      for (let i = 0; i < nK; i++) { await ev('window.__huta.renderFrames(12)'); xs.push((await ev('window.__huta.stats()')).gpuMs); }
      xs.sort((a, b) => a - b);
      const s = await ev('window.__huta.stats()');
      report.koszt[k] = { gpuMsMediana: r2(xs[nK >> 1]), gpuMsMin: r2(xs[0]), gpuMsMax: r2(xs[nK - 1]), odczytow: nK, rysunki: s.calls };
      console.log('koszt', k, JSON.stringify(report.koszt[k]));
    }
  }
  const s1 = await ev('window.__huta.stats()');
  report.syncPoStarcie = s1.pipelines.syncAfterReady;
  report.syncLista = s1.pipelines.syncAfterReadyList;
  report.bledy = await ev('window.__huta.errors');
  console.log('start', report.startMs, 'ms; sync po starcie', report.syncPoStarcie, JSON.stringify(report.syncLista || []), 'błędy', report.bledy.length, report.bledy[0] || '');
} finally {
  writeFileSync(join(out, `${pre}raport.json`), JSON.stringify(report, null, 1));
  await chrome.close();
  await server.close();
}
