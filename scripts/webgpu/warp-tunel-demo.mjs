// Zrzuty dema warpa „Tunel” (dema/warp-tunel.html) w headless Chrome z GPU (CDP), klatki z zegarem ręcznym
// (?test=1 → __warpIso.until / runFrames): serie klatek każdej fazy skoku — ładowanie, kop, lot w zakręcie, okno przy
// planecie, wyjście (pęknięcie), po — dla kierunków kursu, tras i kamer; błędy konsoli. --pomiar 1: czas planety
// w kadrze dla napędów Mk I / II / III (cały skok, bez zrzutów).
//
//   node scripts/webgpu/warp-tunel-demo.mjs [--out .tmp/warp-tunel/<katalog>] [--rozmiar 1920x1080]
//     [--kursy gora,prawo,dol,skos] [--trasy nad,jowisz,proznia] [--kamery izo,gora] [--naped mk1|mk2|mk3]
//     [--fazy ladowanie,kop,lot,okno,wyjscie,po] [--sciana okna|pelna|pol] [--zakrety plynie|przypiety|prosty]
//     [--pomiar 1] [--plynnosc 1 — przyrosty faz i obrazu statku przy 240 Hz] [--panele 1 — z panelem i HUD-em] [--base http://localhost:5207] [--port 5207] [--fps 60]
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, writeJson, repo } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1920x1080').split('x').map(Number);
const out = resolve(repo, args.out || `.tmp/warp-tunel/${W}x${H}`);
const list = (v, d) => String(v || d).split(',').map((s) => s.trim()).filter(Boolean);
const kursy = list(args.kursy, 'gora,prawo,dol');
const trasy = list(args.trasy, 'nad');
const kamery = list(args.kamery, 'izo');
const fps = Number(args.fps || 60);
const only = args.fazy ? new Set(list(args.fazy)) : null;
mkdirSync(out, { recursive: true });

// Fazy: [nazwa, warunek (d = window.__warpIso, t = TunnelFx.stats), opis, liczba klatek serii, krok serii s]
const PHASES = [
  ['ladowanie', 'd.jump.mode === "charge" && d.jump.charge01 >= 0.3', 'ładowanie 30% (+ seria)', 3, 0.2],
  ['kop', 'd.jump.mode === "flight" && d.jump.kickAge >= 0.05', 'kop +0,05 s (+ seria)', 3, 0.12],
  ['lot', 'd.jump.mode === "flight" && d.jump.kickAge >= 2.2 && (t.wind > 0.9 || window.TunnelFx.opts.wind === "prosty")', 'lot w zakręcie (+ seria)', 3, 0.3],
  ['okno', '(d.jump.mode === "flight" && t.window > 0.85) || d.jump.mode === "exit"', 'okno przy planecie (+ seria)', 3, 0.4],
  ['wyjscie', 'd.jump.mode === "exit" && d.jump.exitAge >= d.jump.tBrake + 0.03', 'pęknięcie +0,03 s (+ seria)', 3, 0.1],
  ['po', 'd.trip.phase === "po" || (d.jump.mode === "idle" && d.trip.exitT >= 0)', 'po przylocie', 1, 0]
];

let server = null;
let base = args.base;
if (!base) ({ server, base } = await startVite(Number(args.port || 5207)));
const chrome = await startChrome({ width: W, height: H });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 240000) => evaluate(cdp, e, t);
const report = { rozmiar: `${W}x${H}`, zrzuty: {}, pomiar: {} };

async function shot(file, opis, extra = {}) {
  // klatka sama w swoim zadaniu (pułapka 44: kilka renderów w jednym zadaniu JS)
  await ev(`new Promise((ok) => requestAnimationFrame(() => { window.__warpIso.runFrames(1, ${fps}).then(() => requestAnimationFrame(() => ok(true))); }))`);
  await screenshotPng(cdp, join(out, `${file}.png`));
  const st = await ev('({ ...window.__warpIso.stats(), tunel: { ...window.TunnelFx.stats }, obraz: { ...window.TunnelFx.shipImage } })');
  delete st.bodies;
  report.zrzuty[file] = { opis, ...extra, ...st };
  const tn = st.tunel;
  console.log('zrzut', file.padEnd(36), JSON.stringify({ mode: st.mode, v: st.v, okno: +tn.window.toFixed(2), zakr: +tn.wind.toFixed(2), bank: +(st.obraz.bank * 57.3).toFixed(1) }));
}

try {
  const q = ['test=1', args.naped ? `naped=${args.naped}` : '', args.sciana ? `sciana=${args.sciana}` : '',
    args.zakrety ? `zakrety=${args.zakrety}` : '', args.panele === '1' ? '' : 'clean=1'].filter(Boolean).join('&');
  await cdp.send('Page.navigate', { url: `${base}/dema/warp-tunel.html?${q}` });
  if (!await waitFor(cdp, '!!(window.__warpIso && (window.__warpIso.ready || window.__warpIso.error))', 300000, 500)) throw new Error('demo nie wstało');
  const err = await ev('window.__warpIso.error || null');
  if (err) throw new Error(`demo: ${err}`);
  await waitFor(cdp, '!!(window.__warpIso && window.__warpIso.tunnel)', 30000, 200);
  await ev(`window.__warpIso.runFrames(60, ${fps})`);
  if (args.plynnosc === '1') {
    // płynność przy 240 Hz: przyrosty faz wzoru i zakrętów oraz obrazu statku klatka po klatce (zegar sceny = zegar
    // efektu); szarpnięcie = przyrost dużo większy od sąsiednich
    for (const kurs of kursy) {
      await ev(`(() => { const a = window.__warpIso.api; a.route('nad'); a.dir('${kurs}'); a.loop(true); return true; })()`);
      await ev(`window.__warpIso.until((d) => d.jump.mode === "flight" && d.jump.kickAge > 2.5, 9000, 60)`);
      const rows = await ev(`(async () => {
        const T = window.TunnelFx, out = [];
        for (let i = 0; i < 720; i++) {
          await window.__warpIso.runFrames(1, 240);
          const im = T.shipImage, ph = T._ph;
          out.push([ph.phPat, ph.ph1, im.dl, im.yaw, im.bank, T.stats.window, T.stats.ref, window.__warpIso.jump.mode]);
        }
        return out;
      })()`, 600000);
      const st = { klatek: rows.length, faza: {}, dl: {}, bank: {}, ref: {} };
      const series = (k, wrap) => {
        const d = [];
        for (let i = 1; i < rows.length; i++) {
          let x = rows[i][k] - rows[i - 1][k];
          if (wrap) x -= Math.round(x / wrap) * wrap;
          d.push(Math.abs(x));
        }
        const mean = d.reduce((a, b) => a + b, 0) / Math.max(1, d.length);
        let jump = 0;
        for (let i = 1; i < d.length - 1; i++) {
          const nb = Math.max(1e-12, (d[i - 1] + d[i + 1]) * 0.5);
          jump = Math.max(jump, d[i] / nb);
        }
        return { sredni: +mean.toExponential(3), max: +Math.max(...d).toExponential(3), skokWzgledemSasiadow: +jump.toFixed(2) };
      };
      st.faza = series(0, 64); st.zakret = series(1, 1); st.dl = series(2); st.bank = series(4); st.ref = series(6);
      st.okno = Math.max(...rows.map((r) => r[5]));
      report.plynnosc = report.plynnosc || {};
      report.plynnosc[kurs] = st;
      console.log('płynność', kurs, JSON.stringify(st));
    }
  } else if (args.pomiar === '1') {
    // czas planety w kadrze: cały skok na trasie z przelotem, każdy napęd i kurs
    for (const trasa of trasy) {
      for (const naped of ['mk1', 'mk2', 'mk3']) {
        for (const kurs of kursy) {
          await ev(`(() => { const a = window.__warpIso.api; a.tilt(${kamery[0] === 'izo'}); a.route('${trasa}'); a.dir('${kurs}'); a.drive('${naped}'); a.loop(true); return true; })()`);
          await ev(`window.__warpIso.until((d) => d.jump.mode === "charge", 3000, ${fps})`);
          await ev(`window.__warpIso.until((d) => d.trip.phase === "po", 9000, ${fps})`);
          const m = await ev('window.__warpIso.tunnel.meter()');
          const key = `${trasa}-${naped}-${kurs}`;
          report.pomiar[key] = m;
          console.log('pomiar', key.padEnd(22), JSON.stringify(m));
        }
      }
    }
  } else {
    for (const kam of kamery) {
      for (const trasa of trasy) {
        for (const kurs of kursy) {
          await ev(`(() => { const a = window.__warpIso.api; a.tilt(${kam === 'izo'}); a.route('${trasa}'); a.dir('${kurs}'); a.loop(true); return true; })()`);
          await ev(`window.__warpIso.runFrames(20, ${fps})`);
          const tag = `${kam}-${trasa}-${kurs}`;
          for (let pi = 0; pi < PHASES.length; pi++) {
            const [name, cond, opis, n, krok] = PHASES[pi];
            const k = await ev(`window.__warpIso.until((d) => { const t = window.TunnelFx.stats; return ${cond}; }, 9000, ${fps})`);
            if (only && !only.has(name)) continue;
            for (let i = 0; i < n; i++) {
              if (i > 0) await ev(`window.__warpIso.runFrames(${Math.max(1, Math.round(krok * fps))}, ${fps})`);
              await shot(`${tag}-${pi}-${name}${n > 1 ? `-${i}` : ''}`, opis, { klatek: k });
            }
          }
        }
      }
    }
  }
  report.bledy = logs.errors().slice(0, 80);
  report.konsola = logs.all().slice(-60);
  writeJson(join(out, 'wyniki.json'), report);
  console.log(`błędy/ostrzeżenia konsoli: ${report.bledy.length}`);
  for (const e of report.bledy.slice(0, 10)) console.log('  ', String(e.text || e).slice(0, 300));
} finally {
  await chrome.close?.();
  if (server) await server.close();
}
