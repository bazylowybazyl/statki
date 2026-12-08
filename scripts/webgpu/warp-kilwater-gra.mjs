// WARP „KILWATER” — PARY ZRZUTÓW DEMO / GRA (wdrożenie etapu A, 2026-12-08; docs/WARP-KILWATER-wdrozenie.md).
//
//   node scripts/webgpu/warp-kilwater-gra.mjs [--out .tmp/warp-kilwater-gra/<tag>] [--rozmiar 1920x1080]
//     [--tylko demo,gra] [--query renderWorker=1] [--cel mars] [--przelot auto|<id>|brak] [--bok 90000]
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
const tylko = new Set(String(args.tylko || 'demo,gra').split(','));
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

async function runGame() {
  const chrome = await startChrome({ width: W, height: H });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (e, t = 120000) => evaluate(cdp, e, t);
  // sesja workera renderu: błędy i pipeline'y synchroniczne w klatkach workera (wzór: warp-ped-gra.mjs)
  let renderSession = null;
  let msgId = 900000;
  const workerLogs = [];
  const workerPipes = [];
  let started = false;
  cdp.on((msg) => {
    if (msg.method === 'Target.attachedToTarget') {
      const sessionId = msg.params.sessionId;
      for (const method of ['Runtime.enable', 'Runtime.runIfWaitingForDebugger']) cdp.ws.send(JSON.stringify({ id: ++msgId, method, sessionId }));
      if (/render\.worker/.test(msg.params.targetInfo?.url || '')) renderSession = sessionId;
    }
    if (msg.sessionId && msg.method === 'Runtime.exceptionThrown') workerLogs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`.slice(0, 1500));
    if (msg.sessionId && msg.method === 'Runtime.consoleAPICalled') {
      const line = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
      if (msg.params.type === 'error' || msg.params.type === 'warning') workerLogs.push(`[${msg.params.type}] ${line}`.slice(0, 1500));
      if (line.includes('[render.worker] pipeline sync')) workerPipes.push({ poStarcie: started, linia: line.slice(0, 300) });
    }
  });
  await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  const workerEval = (expression, timeout = 30000) => {
    if (!renderSession) return Promise.resolve(null);
    const id = ++msgId;
    return new Promise((ok) => {
      const timer = setTimeout(() => { cdp.pending.delete(id); ok({ blad: 'limit czasu' }); }, timeout);
      cdp.pending.set(id, {
        ok: (r) => { clearTimeout(timer); ok(r && r.exceptionDetails ? { blad: r.exceptionDetails.exception?.description || r.exceptionDetails.text } : r?.result?.value ?? null); },
        reject: (e) => { clearTimeout(timer); ok({ blad: String(e) }); }
      });
      cdp.ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', sessionId: renderSession, params: { expression, awaitPromise: true, returnByValue: true } }));
    });
  };
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    try { localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0'); } catch (e) {}
    // bez padów maszyny (kierownica / pedały podłączone do komputera dają „ręczny lot” — gra przerywa TRAVEL TO)
    try { Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true }); } catch (e) {}
    const R = { pipes: [], startIdx: -1 };
    const name = (m, o) => ((m && m.name) || (m && m.type) || '?') + ' @ ' + ((o && o.name) || (o && o.type) || '?');
    const hook = setInterval(() => {
      const r = window.Core3D && window.Core3D.renderer;
      const pu = r && r.backend && r.backend.pipelineUtils;
      if (!pu) return;
      clearInterval(hook);
      const render = pu.createRenderPipeline;
      pu.createRenderPipeline = function (ro, promises) {
        if (R.pipes.length < 8192) R.pipes.push({ sync: !promises, nazwa: name(ro && ro.material, ro && ro.object) });
        return render.call(this, ro, promises);
      };
    }, 10);
    window.__pipeRec = R;
  })();` });
  const state = () => ev(`(() => { const s = window.ship, w = window.warp, r = w.exitRamp, sl = w.exitSlide;
    return { warp: w.state, rampa: r ? (r.active ? 'aktywna' : 'koniec') + ':' + r.age.toFixed(2) : '-', slizg: !!(sl && sl.active),
      v: Math.round(Math.hypot(s.vel.x, s.vel.y)), zoom: +window.camera.zoom.toFixed(5), roll: +(Number(window.camera.roll) || 0).toFixed(4),
      tryb: window.RenderWorkerHost ? 'worker' : 'off' }; })()`);
  const kwState = async () => {
    const expr = `(async () => { const m = await import('/src/3d/warp/warpNurt.js'); const K = m.WarpNurt.kilwater;
      return K ? { on: K.on, vis: K.visible, faza: K.stats.phase, k: +K.k.toFixed(1), wir: K.stats.vortex, lod: K.lod,
        przes: +K.settle.shift.toFixed(2), D: +K.GW.D.toFixed(1) } : null; })()`;
    return renderSession ? workerEval(expr) : ev(expr);
  };
  try {
    await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1&ziarno=1${query}` });
    if (!await waitFor(cdp, '!!(window.ship)', 240000, 400)) throw new Error('gra nie wstała');
    await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready)', 240000, 500);
    await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
    await sleep(900);
    await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
    if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && !!window.shipDriveState?.calib", 300000, 400)) throw new Error('gra nie ruszyła');
    await sleep(3000);
    await ev(`(() => { window.DevFlags && (window.DevFlags.unlimitedWarp = true); if (window.__pipeRec) window.__pipeRec.startIdx = window.__pipeRec.pipes.length; return true; })()`);
    started = true;
    report.tryb = await ev('window.RenderWorkerHost ? "worker" : "off"');
    console.log('tryb renderu:', report.tryb);
    report.trasa = await ev(`(() => {
      const P = window.planets.filter(Boolean);
      const R = window.planetOrbitRadii;
      const well = (p) => { const r = R(p); return Number(Number.isFinite(r.gravityWell) ? r.gravityWell : r.outer) || 0; };
      const T = P.find((p) => p.id === ${JSON.stringify(cel)} || p.name === ${JSON.stringify(cel)});
      if (!T) return { blad: 'brak celu' };
      let F = null;
      if (${JSON.stringify(przelot)} === 'auto') { let bd = Infinity; for (const p of P) { if (p === T) continue; const d = Math.hypot(p.x - T.x, p.y - T.y); if (d < bd) { bd = d; F = p; } } }
      else if (${JSON.stringify(przelot)} !== 'brak') F = P.find((p) => p.id === ${JSON.stringify(przelot)} || p.name === ${JSON.stringify(przelot)}) || null;
      const wT = well(T);
      let sx, sy, px, py, lat = 0;
      if (F) {
        const dx = T.x - F.x, dy = T.y - F.y, dl = Math.hypot(dx, dy) || 1;
        const nx = -dy / dl, ny = dx / dl;
        lat = ${bok};
        const ax = F.x + nx * lat, ay = F.y + ny * lat;
        const ux = ax - T.x, uy = ay - T.y, ul = Math.hypot(ux, uy) || 1;
        px = T.x + ux / ul * (wT - 9000); py = T.y + uy / ul * (wT - 9000);
        const bx = ax - px, by = ay - py, bl = Math.hypot(bx, by) || 1;
        sx = ax + bx / bl * ${dystans}; sy = ay + by / bl * ${dystans};
      } else {
        const a = Math.atan2(T.y, T.x) + 0.6;
        px = T.x + Math.cos(a) * (wT - 9000); py = T.y + Math.sin(a) * (wT - 9000);
        sx = px + Math.cos(a) * ${dystans}; sy = py + Math.sin(a) * ${dystans};
      }
      const ang = Math.atan2(py - sy, px - sx);
      window.devTeleportTo(sx, sy, { angle: ang, quiet: true });
      const s = window.ship; s.vel.x = 0; s.vel.y = 0; s.angVel = 0;
      window.__kwRoute = { T, F, px, py };
      return { cel: T.id || T.name, przelot: F ? (F.id || F.name) : null, bok: Math.round(lat), droga: Math.round(Math.hypot(px - sx, py - sy)) };
    })()`);
    console.log('trasa:', JSON.stringify(report.trasa));
    if (report.trasa?.blad) throw new Error(report.trasa.blad);
    await sleep(3000);
    await screenshotPng(cdp, join(out, 'gra-00-start.png'));
    await ev(`window.setTravelTarget(window.__kwRoute.px, window.__kwRoute.py, 'TEST KILWATER')`);
    await ev(`(() => {
      const stops = ${JSON.stringify(STOPS.map(([n, c]) => [n, c.gra]))}.map(([n, c]) => [n, new Function('w', 'L', 'return ' + c)]);
      const route = window.__kwRoute;
      const L = { sinceKick: -1, sinceBrake: -1, przelotNajblizej: false, done: false, rolls: [], zooms: [] };
      window.__kwL = L; window.__kwStop = null;
      let i = 0, kickSim = NaN, brakeSim = NaN;
      const tick = () => {
        const w = window.warp, s = window.ship, sim = window.SimClock.sim;
        if (w.state === 'active') {
          if (!Number.isFinite(kickSim)) kickSim = Number.isFinite(w.kickSim) ? w.kickSim : sim;
          L.sinceKick = sim - kickSim;
          L.rolls.push(Number(window.camera.roll) || 0); L.zooms.push(window.camera.zoom);
        }
        const r = w.exitRamp;
        if (r && r.age >= r.tBrake && !Number.isFinite(brakeSim)) brakeSim = sim - (r.age - r.tBrake);
        L.sinceBrake = Number.isFinite(brakeSim) ? sim - brakeSim : -1;
        if (route.F && w.state === 'active') { const along = (route.F.x - s.pos.x) * w.dir.x + (route.F.y - s.pos.y) * w.dir.y; L.przelotNajblizej = along < 0 && along > -80000; }
        else L.przelotNajblizej = false;
        if (!window.__kwStop) {
          for (let j = i; j < stops.length; j++) {
            if (!stops[j][1](w, L)) continue;
            window.__kwStop = stops[j][0]; i = j + 1; window.__setGamePaused(true); break;
          }
        }
        if (i < stops.length) requestAnimationFrame(tick); else L.done = true;
      };
      requestAnimationFrame(tick);
      return true;
    })()`);
    await sleep(300);
    // TRAVEL TO przerwany od razu (ręczny lot przejął stery — cancelTravel z kursem; zdarza się na starcie): ponów do 3 razy
    for (let k = 0; k < 3; k++) {
      const ph = await ev('(() => { const n = window.travelNav; return n ? (n.active ? n.phase : "idle") : null; })()');
      if (ph && ph !== 'idle') break;
      console.log('TRAVEL TO bez skutku (faza ' + ph + ') — ponawiam');
      await ev(`(() => { const s = window.ship; s.vel.x = 0; s.vel.y = 0; s.angVel = 0; window.setTravelTarget(window.__kwRoute.px, window.__kwRoute.py, 'TEST KILWATER'); return true; })()`);
      await sleep(1000);
    }
    report.travelDebug = await ev('(() => { try { return window.__travelDebug(); } catch (e) { return String(e); } })()');
    console.log('travel:', JSON.stringify(report.travelDebug).slice(0, 600));
    const t0 = Date.now();
    let lastLog = 0;
    const seen = new Set();
    while (Date.now() - t0 < 240000 && !(await ev('!!(window.__kwL && window.__kwL.done) && !window.__kwStop'))) {
      const at = await ev('window.__kwStop');
      if (at && !seen.has(at)) {
        seen.add(at);
        await sleep(500);
        await screenshotPng(cdp, join(out, `gra-${at}.png`));
        const s = await state();
        const kw = await kwState();
        report.gra.push({ name: at, ...s, kilwater: kw });
        console.log('[gra ' + at + ']', JSON.stringify(s), JSON.stringify(kw));
        if (koszt && (at === '01-ladowanie' || at === '04-lot' || at === '05-przelot' || at === '06-hamowanie-01' || at === '07-hamowanie-05')) {
          report.koszt = report.koszt || {};
          report.koszt[at] = await measureGpu(ev);
          console.log('  koszt', at, JSON.stringify(report.koszt[at]));
        }
        await ev('(() => { window.__kwStop = null; window.__setGamePaused(false); return true; })()');
      }
      if (Date.now() - lastLog > 5000) { lastLog = Date.now(); console.log('  …', JSON.stringify(await state()), JSON.stringify(await ev('(() => { const n = window.travelNav; return n ? { a: n.active, ph: n.phase, leg: n.leg && n.leg.kind } : null; })()'))); }
      await sleep(40);
    }
    const L = await ev('(() => { const L = window.__kwL; return { rollMax: Math.max(0, ...L.rolls.map(Math.abs)), zoom: [Math.min(...L.zooms), Math.max(...L.zooms)] }; })()');
    report.obrotKadruWSkoku = L.rollMax;
    report.zoomWSkoku = L.zoom;
    console.log('obrót kadru w skoku (max |roll|):', L.rollMax, 'zoom:', JSON.stringify(L.zoom));
    const pipes = await ev('(() => { const R = window.__pipeRec; return R ? R.pipes.slice(Math.max(0, R.startIdx)).filter((p) => p.sync).map((p) => p.nazwa) : null; })()');
    report.pipelineSyncStrony = pipes;
    report.pipelineSyncWorkera = { przedStartem: workerPipes.filter((p) => !p.poStarcie).length, poStarcie: workerPipes.filter((p) => p.poStarcie).map((p) => p.linia) };
    console.log('pipeline sync po starcie — strona:', pipes ? pipes.length : '-', JSON.stringify((pipes || []).slice(0, 8)), '— worker:', report.pipelineSyncWorkera.poStarcie.length, JSON.stringify(report.pipelineSyncWorkera.poStarcie.slice(0, 8)));
  } finally {
    report.bledy.gra = logs.errors().slice(0, 30);
    report.bledy.worker = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 30);
    console.log('błędy strony:', report.bledy.gra.length, JSON.stringify(report.bledy.gra.slice(0, 4)));
    console.log('błędy workera:', report.bledy.worker.length, JSON.stringify(report.bledy.worker.slice(0, 4)));
    await chrome.close();
  }
}

async function measureGpu(ev) {
  return ev(`new Promise((res) => {
    // tryb worker: kanał zwrotny RET_F64 (GPU_FRAME_MS 0, GPU_FRAME_SAMPLES 2 — wzór czujniki-koszt-gra.mjs); off: Core3D strony
    const host = window.RenderWorkerHost, C = window.Core3D;
    const read = () => host && host.stats ? { n: host.stats[2], ms: host.stats[0] } : { n: C.gpuFrameSamples, ms: C.gpuFrameMs };
    // ZATRZYMANA KLATKA: gra w pauzie (stan skoku stoi), obraz rysuje się dalej — ten sam kadr skoku przez całe okno
    // (A/B nowy / stary warp w tej samej chwili skoku; zegar GPU co 4. klatkę — w oknie biegnącej gry było za mało próbek)
    const outv = []; let last = read().n;
    const id = setInterval(() => { const r = read(); if (r.n !== last) { last = r.n; if (r.ms > 0) outv.push(r.ms); } }, 20);
    setTimeout(() => { clearInterval(id); outv.sort((a, b) => a - b);
      const q = (f) => outv.length ? +outv[Math.min(outv.length - 1, Math.floor(f * outv.length))].toFixed(3) : null;
      res({ probek: outv.length, gpuMsMediana: q(0.5), gpuMsP90: q(0.9) }); }, 3000);
  })`, 20000);
}

try {
  if (tylko.has('demo')) await runDemo();
  if (tylko.has('gra')) await runGame();
} catch (err) {
  report.blad = String(err?.stack || err);
  console.error(err);
} finally {
  writeJson(join(out, 'raport.json'), report);
  await server.close();
  process.exit(0);
}
