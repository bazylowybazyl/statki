// Zrzuty dema warpa „Kilwater” (dema/warp-kilwater.html) w headless Chrome z GPU (CDP), klatki z zegarem ręcznym
// (?test=1 → __warpIso.until / runFrames): serie klatek każdej fazy skoku — ładowanie, kop, lot, przelot obok / nad
// planetą, wyjście (dogonienie, zatrzymanie, po) — dla wybranych kierunków kursu, tras i kamer; błędy konsoli.
//
//   node scripts/webgpu/warp-kilwater-demo.mjs [--out .tmp/warp-kilwater/<katalog>] [--rozmiar 1920x1080]
//     [--kursy gora,prawo,dol,skos] [--trasy jowisz,nad,proznia] [--kamery izo,gora] [--naped mk1|mk2|mk3]
//     [--fazy ladowanie,kop,lot,przelot,wyjscie,stop,po] [--soczewka 0] [--base http://localhost:5196] [--port 5433]
//     [--fps 60] [--js "WakeFx.layers.mist = false"] (wyrażenie przed zrzutami — warstwy, strojenie)
// --base — strona z już działającego serwera (bez własnego Vite); bez niego harness stawia Vite na --port.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, writeJson, repo } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1920x1080').split('x').map(Number);
const out = resolve(repo, args.out || `.tmp/warp-kilwater/${W}x${H}`);
const list = (v, d) => String(v || d).split(',').map((s) => s.trim()).filter(Boolean);
const kursy = list(args.kursy, 'gora,prawo,dol');
const trasy = list(args.trasy, 'jowisz');
const kamery = list(args.kamery, 'izo');
const fps = Number(args.fps || 60);
const only = args.fazy ? new Set(list(args.fazy)) : null;
mkdirSync(out, { recursive: true });

// Fazy: [nazwa, warunek (d = window.__warpIso), opis]; seria klatek w odstępach `krok` s gry.
const PHASES = [
  ['ladowanie', 'd.jump.mode === "charge" && d.jump.charge01 >= 0.25', 'ładowanie 25% (+ seria)', 3, 0.18],
  ['kop', 'd.jump.mode === "flight" && d.jump.kickAge >= 0.03', 'kop +0,03 s (+ seria)', 3, 0.12],
  ['lot', 'd.jump.mode === "flight" && d.jump.kickAge >= 1.6', 'lot +1,6 s (+ seria)', 2, 0.25],
  ['przelot', '(d.jump.mode === "flight" && d.warp.flybyFactor < 0.3) || d.jump.mode === "exit"', 'przelot przy ciele (zwolnienie)', 1, 0],
  ['trawers', 'd.jump.mode !== "flight" || d.frameRecord.bodies.some((b) => b.kind === "planet" && !b.isTarget && !b.isOrigin && b.along < 0 && b.along > -0.6 * b.r && Math.abs(b.lateral) < 200000)', 'trawers mijanego ciała (+ seria)', 3, 0.5],
  ['wyjscie', 'd.jump.mode === "exit" && d.jump.exitAge >= 0.35', 'wyjście +0,35 s (kilwater dogania)', 3, 0.25],
  ['stop', 'd.jump.mode === "exit" && d.jump.exitAge >= d.jump.tBrake + 0.02', 'zatrzymanie +0,02 s (błysk)', 2, 0.15],
  ['po', 'd.trip.phase === "po" || (d.jump.mode === "idle" && d.trip.exitT >= 0)', 'po przylocie', 1, 0]
];

let server = null;
let base = args.base;
if (!base) ({ server, base } = await startVite(Number(args.port || 5433)));
const chrome = await startChrome({ width: W, height: H });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 240000) => evaluate(cdp, e, t);
const report = { rozmiar: `${W}x${H}`, zrzuty: {} };

async function shot(file, opis, extra = {}) {
  // klatka sama w swoim zadaniu (pułapka 44: kilka renderów w jednym zadaniu JS)
  await ev(`new Promise((ok) => requestAnimationFrame(() => { window.__warpIso.runFrames(1, ${fps}).then(() => requestAnimationFrame(() => ok(true))); }))`);
  await screenshotPng(cdp, join(out, `${file}.png`));
  const st = await ev('window.__warpIso.stats()');
  delete st.bodies;
  report.zrzuty[file] = { opis, ...extra, ...st };
  console.log('zrzut', file.padEnd(40), JSON.stringify({ mode: st.mode, beta: st.beta, v: st.v, zoom: st.zoom, lens: st.lens }));
}

try {
  const q = ['test=1', args.naped ? `naped=${args.naped}` : '', args.soczewka === '0' ? 'soczewka=0' : '', 'clean=1'].filter(Boolean).join('&');
  await cdp.send('Page.navigate', { url: `${base}/dema/warp-kilwater.html?${q}` });
  if (!await waitFor(cdp, '!!(window.__warpIso && (window.__warpIso.ready || window.__warpIso.error))', 300000, 500)) throw new Error('demo nie wstało');
  const err = await ev('window.__warpIso.error || null');
  if (err) throw new Error(`demo: ${err}`);
  await ev(`window.__warpIso.runFrames(90, ${fps})`);
  if (args.js) await ev(`(() => { ${args.js}; return true; })()`);
  for (const kam of kamery) {
    for (const trasa of trasy) {
      for (const kurs of kursy) {
        await ev(`(() => { const a = window.__warpIso.api; a.tilt(${kam === 'izo'}); a.route('${trasa}'); a.dir('${kurs}'); a.loop(true); return true; })()`);
        await ev(`window.__warpIso.runFrames(20, ${fps})`);
        const tag = `${kam}-${trasa}-${kurs}`;
        for (let pi = 0; pi < PHASES.length; pi++) {
          const [name, cond, opis, n, krok] = PHASES[pi];
          const k = await ev(`window.__warpIso.until((d) => ${cond}, 6000, ${fps})`);
          if (only && !only.has(name)) continue;
          for (let i = 0; i < n; i++) {
            if (i > 0) await ev(`window.__warpIso.runFrames(${Math.max(1, Math.round(krok * fps))}, ${fps})`);
            await shot(`${tag}-${pi}-${name}${n > 1 ? `-${i}` : ''}`, opis, { klatek: k });
          }
        }
      }
    }
  }
  report.bledy = logs.errors().slice(0, 80);
  report.konsola = logs.all().slice(-60);
  writeJson(join(out, 'wyniki.json'), report);
  console.log(`błędy/ostrzeżenia konsoli: ${report.bledy.length}`);
} finally {
  await chrome.close?.();
  if (server) await server.close();
}
