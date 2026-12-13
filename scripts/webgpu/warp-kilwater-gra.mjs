// WARP „KILWATER” — PARY ZRZUTÓW DEMO / GRA (wdrożenie etapu A, 2026-12-08; docs/WARP-KILWATER-wdrozenie.md).
//
//   node scripts/webgpu/warp-kilwater-gra.mjs [--out .tmp/warp-kilwater-gra/<tag>] [--rozmiar 1920x1080]
//     [--tylko demo] [--query renderWorker=1] [--cel mars] [--przelot auto|<id>|brak] [--bok 90000]
//     [--dystans 400000] [--koszt 1] [--kurs <stopnie dema>]
//
// DEMO (`dema/warp-kilwater-gemini.html?test=1&scena=skok` — nastawy gry: szerokość 0,5, narastanie, ładowanie 1 + 2 + 4,
// kop „refrakcja do wewnątrz”, zakończenie „Osiadanie”, wir 3D): kroki symulacji `__demo.stepUntil` do chwil faz, jedna
// rysowana klatka, zdjęcie. GRA (gra swobodna, Vite tego drzewa): TRAVEL TO z przelotem obok planety (jak warp-ped-gra.mjs),
// strona pauzuje grę w chwili fazy (rAF, `__setGamePaused`), CDP robi zdjęcie i wznawia. Chwile (te same w obu):
//   01-ladowanie (60% ładowania), 02-kop-01 / 03-kop-035 (0,1 / 0,35 s po kopie), 04-lot (1,5 s po kopie),
//   05-przelot (gra: najbliżej mijanej planety), 06-hamowanie-01 / 07-hamowanie-05 (0,1 / 0,5 s po początku hamowania
//   rampy — osiadanie), 08-slizg (1,2 s po hamowaniu), 09-po (2,5 s po hamowaniu).
// Raport (`raport.json`): stan skoku w zdjęciach, błędy konsoli strony i workera, pipeline'y synchroniczne po starcie
// (strona — tryb off; worker — dziennik `[render.worker] pipeline sync`), stan kilwatera z klatki efektu (próbnik
// w workerze / na stronie), obrót kadru i zoom w skoku; `--koszt 1` — mediana Core3D.gpuFrameMs w locie (tryb off: Core3D
// strony; worker: RenderWorkerHost — zegar GPU z RET).
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo, writeJson } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = String(args.rozmiar || '1920x1080').split('x').map(Number);
const out = resolve(repo, args.out || `.tmp/warp-kilwater-gra/${W}x${H}`);
mkdirSync(out, { recursive: true });
const tylko = new Set(String(args.tylko || 'demo').split(','));
const query = args.query ? `&${args.query}` : '';
const cel = String(args.cel || 'mars');
const przelot = String(args.przelot || 'auto');
const bok = Number(args.bok || 90000);
const dystans = Number(args.dystans || 400000);
const koszt = String(args.koszt || '') === '1';
const report = { rozmiar: `${W}x${H}`, query: args.query || '', demo: [], gra: [], bledy: {} };

const { server, base } = await startVite(Number(args.port || 5431));
console.log('vite:', base);

const STOPS = [
  ['01-ladowanie', { demo: 'G.phase === 1 && G.pNorm >= 0.6', gra: "w.state === 'charging' && w.charge / w.chargeTime >= 0.6" }],
  ['02-kop-01', { demo: 'G.phase === 2 && G.phaseTime >= 0.1', gra: "w.state === 'active' && L.sinceKick >= 0.1" }],
  ['03-kop-035', { demo: 'G.phase === 2 && G.phaseTime >= 0.35', gra: "w.state === 'active' && L.sinceKick >= 0.35" }],
  ['04-lot', { demo: 'G.phase === 3 && G.phaseTime >= 0.65', gra: "w.state === 'active' && L.sinceKick >= 1.5" }],
  ['05-przelot', { demo: null, gra: "w.state === 'active' && L.przelotNajblizej" }],
  ['06-hamowanie-01', { demo: 'G.phase === 4 && G.phaseTime >= 0.1', gra: 'L.sinceBrake >= 0.1' }],
  ['07-hamowanie-05', { demo: 'G.phase === 4 && G.phaseTime >= 0.5', gra: 'L.sinceBrake >= 0.5' }],
  ['08-slizg', { demo: 'G.phase === 4 && G.phaseTime >= 1.2', gra: 'L.sinceBrake >= 1.2' }],
  ['09-po', { demo: 'G.phase === 4 && G.phaseTime >= 2.5', gra: 'L.sinceBrake >= 2.5' }]
];

async function runDemo() {
  const chrome = await startChrome({ width: W, height: H });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (e, t = 120000) => evaluate(cdp, e, t);
  try {
    await cdp.send('Page.navigate', { url: `${base}/dema/warp-kilwater-gemini.html?test=1&scena=skok&szer=0.5&narastanie=1&ladowanie=1101000010&koniec=osiadanie&wir=3d` });
    if (!await waitFor(cdp, '!!(window.__demo && window.__demo.ready)', 240000, 500)) throw new Error('demo nie wstało');
    await sleep(1500);
    // --kurs <stopnie> — kurs dema (0 = północ ekranu, 180 = w dół) — skok bez celu w tym kierunku (gra: kurs z trasy)
    if (args.kurs !== undefined) await ev(`window.__demo.setHeading(${Number(args.kurs)})`);
    for (let k = 0; k < 40; k++) { const r = await ev('window.__demo.texReady()'); if (!r.queue) break; await ev('window.__demo.render()'); await sleep(250); }
    for (const [name, c] of STOPS) {
      if (!c.demo) continue;
      const r = await ev(`window.__demo.stepUntil(${JSON.stringify(c.demo)}, 40)`);
      await ev('window.__demo.render()');
      await ev('window.__demo.render()');
      await screenshotPng(cdp, join(out, `demo-${name}.png`));
      const info = await ev('({ i: window.__demo.info(), g: window.__demo.gameInfo(), s: window.__demo.stats() })');
      report.demo.push({ name, ok: r.ok, t: r.t, phase: info.i.phase, phaseTime: info.i.phaseTime, warp: info.g && info.g.warp, zoom: info.s.zoom, k: info.s.k, sync: info.s.syncPipes });
      console.log('[demo ' + name + ']', JSON.stringify(report.demo[report.demo.length - 1]));
    }
  } finally {
    report.bledy.demo = logs.errors().slice(0, 20);
    await chrome.close();
  }
}

// Połowa „GRA” (TRAVEL TO w starym index.html) usunięta z pętlą starej gry 2D (krok 0 nowej gry 3D, 2026-12-13) — pary
// demo / gra wrócą z harnessem nowej gry (scripts/webgpu/gra-zrzuty.mjs), gdy krok 2 planu przeniesie skok do gry.


try {
  if (tylko.has('demo')) await runDemo();
} catch (err) {
  report.blad = String(err?.stack || err);
  console.error(err);
} finally {
  writeJson(join(out, 'raport.json'), report);
  await server.close();
  process.exit(0);
}
