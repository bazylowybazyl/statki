// WARP „KILWATER” — JEDNOSTKI W GRZE (etap B wdrożenia, 2026-12-08; docs/WARP-KILWATER-wdrozenie.md, reguła `warp-efekty`):
// zrzuty i koszt GPU kilwatera przylotów i odlotów NPC i flot.
//
//   node scripts/webgpu/warp-kilwater-jednostki-gra.mjs [--sceny para,mgla,piraci,wojna] [--rozmiar 1920x1080]
//     [--query renderWorker=1] [--koszt 1] [--out .tmp/warp-kilwater-jednostki/<tag>] [--tylko demo,gra]
//
// SCENY (jedna przeglądarka na scenę, po kolei — harness ściśle po jednym):
//   para   — DEMO (`dema/warp-kilwater-gemini.html?scena=przyloty`, nastawy gry: szerokość 0,5, narastanie, ładowanie
//            1 + 2 + 4, zakończenie „Osiadanie”, wir 3D): Bellator przylatuje, potem odlatuje; GRA (gra swobodna,
//            głęboka przestrzeń): wezwanie pancernika TN (`callInSupport` — przylot zaplanowany jak w grze), potem POWRÓT
//            (`CockpitSupport.returnToEarth` — odlot tunelem). Te same chwile osi rejestru ruchu warpa w obu:
//            j01-wlot (0,15 s przed hamowaniem — okręt już w kadrze), j02-hamowanie-01, j03-hamowanie-05 (osiadanie), j04-slizg (1,5 s po
//            hamowaniu), j05-ladowanie (70% ładowania odlotu), j06-kop-01, j07-kop-035, j08-odlot (0,1 s po zniknięciu).
//   mgla   — dwa przyloty pirackie naraz w kadrze: wzrok Atlasa zmniejszony do 2 km (`ship.sensors.visionRange` — ta sama
//            ścieżka mgły wojny co w grze; kamera gry nie oddala się na 18 km wzroku), pirat 1,3 km od Atlasa — widoczny,
//            4,8 km — poza wzrokiem: mgła chowa okręt i jego kilwater.
//   piraci — kampania `?story=counter` (odwet misji 2, fala piratów): zdjęcie, gdy w tunelu jest najwięcej jednostek.
//   wojna  — scena „Wojna” (DevScene.wojna — dwie floty z warpa naprzeciw siebie): zdjęcia w szczycie przylotów.
// W każdej chwili zdjęcia gra stoi (`__setGamePaused`), obraz rysuje się dalej: stan kilwatera jednostek (jednostki,
// sloty partii, LOD pełny / tani, pominięte, poza kadrem, ukryte, wiry 3D) i — z `--koszt 1` — mediana Core3D.gpuFrameMs
// zatrzymanej klatki (worker: RET). A/B z dawnym wyglądem: ten sam przebieg z `--query warp=stary`.
// Raport (`raport.json`): chwile, stan, koszt, pipeline'y synchroniczne po starcie (strona — off; worker — dziennik),
// błędy konsoli strony i workera.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo, writeJson } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = String(args.rozmiar || '1920x1080').split('x').map(Number);
const out = resolve(repo, args.out || `.tmp/warp-kilwater-jednostki/${W}x${H}`);
mkdirSync(out, { recursive: true });
const SCENY = String(args.sceny || 'para,mgla').split(',');
const tylko = new Set(String(args.tylko || 'demo,gra').split(','));
const query = args.query ? `&${args.query}` : '';
const koszt = String(args.koszt || '') === '1';
const report = { rozmiar: `${W}x${H}`, query: args.query || '', sceny: {}, bledy: {} };

const { server, base } = await startVite(Number(args.port || 5433));
console.log('vite:', base);

// chwile osi (te same w demie i w grze): [nazwa, rodzaj rekordu, wyrażenie chwili z osi `a` (pola fx)]
const MOMENTS_ARR = [
  ['j01-wlot', 'a.tBrake - 0.15'],
  ['j02-hamowanie-01', 'a.tBrake + 0.1'],
  ['j03-hamowanie-05', 'a.tBrake + 0.5'],
  ['j04-slizg', 'a.tBrake + 1.5']
];
const MOMENTS_DEP = [
  ['j05-ladowanie', 'a.t0 + 0.7 * (a.tDive - a.t0)'],
  ['j06-kop-01', 'a.tDive + 0.1'],
  ['j07-kop-035', 'a.tDive + 0.35'],
  ['j08-odlot', 'a.tGone + 0.1']
];

// ── DEMO ────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function runDemoPara(R) {
  const chrome = await startChrome({ width: W, height: H });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (e, t = 120000) => evaluate(cdp, e, t);
  R.demo = [];
  try {
    await cdp.send('Page.navigate', { url: `${base}/dema/warp-kilwater-gemini.html?test=1&scena=przyloty&szer=0.5&narastanie=1&ladowanie=1101000010&koniec=osiadanie&wir=3d` });
    if (!await waitFor(cdp, '!!(window.__demo && window.__demo.ready)', 240000, 500)) throw new Error('demo nie wstało');
    await sleep(1500);
    for (let k = 0; k < 40; k++) { const r = await ev('window.__demo.texReady()'); if (!r.queue) break; await ev('window.__demo.render()'); await sleep(250); }
    await ev(`window.__demo.unitAct('stopAuto')`);
    // poczekaj, aż jednostki z rozbiegu sceny staną (bez przylotów i odlotów w tunelu)
    await ev(`window.__demo.stepUntil("window.__demo.units().units.every((u) => u.state === 'standing')", 30)`);
    const shoot = async (name, tExpr, pick) => {
      const tt = await ev(`(() => { const I = window.__demo.units(); const u = I.units.filter((q) => q.ax && (${pick}))[0]; if (!u) return null; const a = u.ax; return ${tExpr}; })()`);
      if (!Number.isFinite(tt)) { console.log('[demo ' + name + '] brak rekordu'); return; }
      const r = await ev(`window.__demo.stepUntil("window.__demo.units().t >= ${tt}", 40)`);
      await ev('window.__demo.render()');
      await ev('window.__demo.render()');
      await screenshotPng(cdp, join(out, `demo-${name}.png`));
      const info = await ev(`(() => { const I = window.__demo.units(); return { t: I.t, jednostek: I.units.length, kilwater: I.kilwater,
        lod: window.__demo.setLod ? window.__demo.setLod(null) : null }; })()`);
      R.demo.push({ name, ok: r.ok, ...info });
      console.log('[demo ' + name + ']', JSON.stringify(R.demo[R.demo.length - 1]));
    };
    await ev(`window.__demo.unitAct('arrive', 1)`);
    for (const [n, e] of MOMENTS_ARR) await shoot(n, e, "q.kind === 'arrival' && q.cls === 'Bellator'");
    await ev(`window.__demo.stepUntil("window.__demo.units().units.every((u) => u.state === 'standing')", 30)`);
    // odlot: najdawniej stojący (demo — przyloty.js: depart)
    await ev(`window.__demo.unitAct('depart')`);
    for (const [n, e] of MOMENTS_DEP) await shoot(n, e, "q.kind === 'departure'");
  } finally {
    R.bledyDemo = logs.errors().slice(0, 20);
    await chrome.close();
  }
}

// ── GRA: start przeglądarki, logi workera, pipeline'y ──────────────────────────────────────────────────────────────
async function bootGame(url, campaign) {
  const chrome = await startChrome({ width: W, height: H });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (e, t = 120000) => evaluate(cdp, e, t);
  let renderSession = null;
  let msgId = 900000;
  const workerLogs = [];
  const workerPipes = [];
  const G = { chrome, logs, cdp, ev, workerLogs, workerPipes, started: false };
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
      if (line.includes('[render.worker] pipeline sync')) workerPipes.push({ poStarcie: G.started, linia: line.slice(0, 300) });
    }
  });
  await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  G.workerEval = (expression, timeout = 30000) => {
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
  G.renderEval = (expr) => (renderSession ? G.workerEval(expr) : ev(expr));
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    try { localStorage.setItem('sc_story_campaign', '${campaign ? 1 : 0}'); localStorage.setItem('sc_story_tutorial', '0'); } catch (e) {}
    // bez padów maszyny (kierownica podłączona do komputera daje „ręczny lot”)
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
  await cdp.send('Page.navigate', { url });
  if (!await waitFor(cdp, '!!(window.ship)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready)', 240000, 500);
  await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
  await sleep(900);
  await ev(`(() => { document.querySelector('[data-story-campaign="${campaign ? 1 : 0}"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && !!window.shipDriveState?.calib", 300000, 400)) throw new Error('gra nie ruszyła');
  await sleep(3000);
  await ev(`(() => { window.DevFlags && (window.DevFlags.unlimitedWarp = true); if (window.__pipeRec) window.__pipeRec.startIdx = window.__pipeRec.pipes.length;
    // Atlas nieśmiertelny (widz)
    window.__godTimer = setInterval(() => { const s = window.ship; if (!s || s.destroyed) return; if (s.hull) s.hull.val = s.hull.max; if (s.shield) s.shield.val = s.shield.max; }, 100);
    return true; })()`);
  G.started = true;
  G.tryb = await ev('window.RenderWorkerHost ? "worker" : "off"');
  console.log('tryb renderu:', G.tryb);
  return G;
}

async function closeGame(G, R) {
  const pipes = await G.ev('(() => { const R = window.__pipeRec; return R ? R.pipes.slice(Math.max(0, R.startIdx)).filter((p) => p.sync).map((p) => p.nazwa) : null; })()').catch(() => null);
  R.pipelineSyncStrony = pipes;
  R.pipelineSyncWorkera = { przedStartem: G.workerPipes.filter((p) => !p.poStarcie).length, poStarcie: G.workerPipes.filter((p) => p.poStarcie).map((p) => p.linia) };
  R.bledyGry = G.logs.errors().slice(0, 30);
  R.bledyWorkera = G.workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 30);
  console.log('pipeline sync po starcie — strona:', pipes ? pipes.length : '-', JSON.stringify((pipes || []).slice(0, 6)), '— worker:', R.pipelineSyncWorkera.poStarcie.length, JSON.stringify(R.pipelineSyncWorkera.poStarcie.slice(0, 6)));
  console.log('błędy strony:', R.bledyGry.length, JSON.stringify(R.bledyGry.slice(0, 4)), '— workera:', R.bledyWorkera.length, JSON.stringify(R.bledyWorkera.slice(0, 4)));
  await G.chrome.close();
}

// stan kilwatera jednostek (moduł renderu — worker albo strona)
const KW_STATE = `(async () => { const m = await import('/src/3d/warp/warpNurt.js'); const N = m.WarpNurt, K = N.kilwater;
  if (!K) return null; const U = K.units;
  return { on: K.on, jednostkiOn: K.unitsOn, jednostek: U.list.length, sloty: K.stats.unitSlots, lod: { ...U.lodStats }, pelneMax: U.fullMax,
    wirJednostek: K.stats.unitVortex, wir: K.stats.vortex, przylotyNurt: N.arrivals.length,
    pule: { drobiny: N.frame.sparks.count, smugi: N.frame.streaks.count, blyski: N.frame.flashes.count, blaski: N.frame.glares.count, fale: N.frame.waves.count, duszki: N.glow.count },
    wakeOn: U.list.filter((u) => u.wakeOn).length, ukryte: U.list.filter((u) => u.hasPose && !(u.vis > 0.001)).length }; })()`;

async function measureGpu(ev) {
  return ev(`new Promise((res) => {
    // tryb worker: kanał zwrotny RET_F64 (GPU_FRAME_MS 0, GPU_FRAME_SAMPLES 2); off: Core3D strony; ZATRZYMANA KLATKA (pauza)
    const host = window.RenderWorkerHost, C = window.Core3D;
    const read = () => host && host.stats ? { n: host.stats[2], ms: host.stats[0] } : { n: C.gpuFrameSamples, ms: C.gpuFrameMs };
    const outv = []; let last = read().n;
    const id = setInterval(() => { const r = read(); if (r.n !== last) { last = r.n; if (r.ms > 0) outv.push(r.ms); } }, 20);
    setTimeout(() => { clearInterval(id); outv.sort((a, b) => a - b);
      const q = (f) => outv.length ? +outv[Math.min(outv.length - 1, Math.floor(f * outv.length))].toFixed(3) : null;
      res({ probek: outv.length, gpuMsMediana: q(0.5), gpuMsP90: q(0.9) }); }, 3000);
  })`, 20000);
}

/** Pauza gry w chwili osi rejestru `tt` (rAF strony, czas WarpTraffic.time), zdjęcie, stan, koszt, wznowienie. */
async function shootAt(G, R, name, tt, extra = '') {
  await G.ev(`(() => { window.__kwStop = null; const tt = ${tt};
    const tick = () => { if (window.WarpTraffic.time >= tt) { window.__setGamePaused(true); window.__kwStop = ${JSON.stringify(name)}; return; } requestAnimationFrame(tick); };
    requestAnimationFrame(tick); return true; })()`);
  const t0 = Date.now();
  while (Date.now() - t0 < 120000 && !(await G.ev('window.__kwStop'))) await sleep(30);
  if (!(await G.ev('window.__kwStop'))) { console.log(`[${name}] nie doszło do chwili ${tt}`); return null; }
  await sleep(600);
  if (extra) await G.ev(extra);
  await sleep(200);
  await screenshotPng(G.cdp, join(out, `gra-${name}.png`));
  const kw = await G.renderEval(KW_STATE);
  const rec = { name, t: await G.ev('+window.WarpTraffic.time.toFixed(3)'), zoom: await G.ev('+window.camera.zoom.toFixed(5)'), kilwater: kw };
  if (koszt) rec.koszt = await measureGpu(G.ev);
  R.gra.push(rec);
  console.log(`[gra ${name}]`, JSON.stringify(rec));
  await G.ev('(() => { window.__kwStop = null; window.__setGamePaused(false); return true; })()');
  return rec;
}

// głęboka przestrzeń: punkt w połowie drogi Ziemia — Mars, 250 tys. j. w bok od linii (bez studni i pasa)
const DEEP = `(() => { const P = window.planets.filter(Boolean); const E = P.find((p) => p.id === 'earth'), M = P.find((p) => p.id === 'mars');
  const dx = M.x - E.x, dy = M.y - E.y, dl = Math.hypot(dx, dy) || 1; const nx = -dy / dl, ny = dx / dl;
  return { x: (E.x + M.x) * 0.5 + nx * 250000, y: (E.y + M.y) * 0.5 + ny * 250000 }; })()`;

async function teleportDeep(G, angle) {
  const p = await G.ev(DEEP);
  await G.ev(`(() => { window.devTeleportTo(${p.x}, ${p.y}, { angle: ${angle}, quiet: true }); const s = window.ship; s.vel.x = 0; s.vel.y = 0; s.angVel = 0; return true; })()`);
  await sleep(2500);
  return p;
}

// zoom kamery gry: kadr szerokości `span` j. (px CSS okna / span)
const setZoom = (G, span) => G.ev(`(() => { const z = window.innerWidth / ${span}; const c = window.camera; c.zoom = z; c.targetZoom = z; if ('baseZoom' in c) c.baseZoom = z; return +c.zoom.toFixed(5); })()`);

async function runGamePara(R) {
  const G = await bootGame(`${base}/index.html?dev=1&ziarno=1${query}`, false);
  R.gra = [];
  R.tryb = G.tryb;
  try {
    const p = await teleportDeep(G, 0);
    // kadr jak scena 2 dema: 48 j. wzoru Atlasa na szerokość (k = długość kadłuba / 5,035)
    // (długość kadłuba Atlasa w grze: sprite 1797 j. — skala wzoru tafli gracza, docs/WARP-KILWATER-wdrozenie.md § 10)
    const span = 48 * 1797 / 5.035;
    R.kadr = { span: Math.round(span), zoom: await setZoom(G, span) };
    // pancernik TN: punkt przylotu (koniec ślizgu) obok Atlasa, tunel z kierunku −135° (wlot ukośnie przez kadr)
    const at = { x: p.x + span * 0.12, y: p.y - span * 0.05 };
    const from = { x: at.x - Math.cos(0.6) * 400000, y: at.y - Math.sin(0.6) * 400000 };
    const call = await G.ev(`(() => { const r = window.callInSupport('battleship', { mode: 'friendly', spawnPos: ${JSON.stringify(at)}, origin: ${JSON.stringify(from)} });
      const W = window.WarpTraffic; const rec = W.records.filter((q) => q.kind === 'arrival').sort((a, b) => b.fx.tAppear - a.fx.tAppear)[0];
      window.__kwRec = rec; return { r, tAppear: rec && rec.fx.tAppear, tBrake: rec && rec.fx.tBrake, L: rec && rec.fx.hullLength, t: W.time }; })()`);
    console.log('wezwanie:', JSON.stringify(call));
    R.wezwanie = call;
    for (const [n, e] of MOMENTS_ARR) {
      const tt = await G.ev(`(() => { const a = window.__kwRec.fx; return ${e}; })()`);
      // kamera trzyma kadr (rig wraca do zoomu gracza — ustaw w każdej chwili)
      await setZoom(G, span);
      await shootAt(G, R, n, tt, `(() => { const z = window.innerWidth / ${span}; window.camera.zoom = z; window.camera.targetZoom = z; return true; })()`);
    }
    // POWRÓT: skrzydło odlatuje tunelem (odlot prowadzony przez rejestr — drive)
    await sleep(2500);
    R.powrot = await G.ev('window.CockpitSupport.returnToEarth()');
    // POWRÓT: okręt najpierw obraca się dziobem do Ziemi, odlot (rekord rejestru) zaczyna się po obrocie
    let dep = null;
    for (let k = 0; k < 60 && !dep; k++) {
      dep = await G.ev(`(() => { const W = window.WarpTraffic;
        const rec = W.records.filter((q) => q.kind === 'departure').sort((a, b) => b.fx.t0 - a.fx.t0)[0]; window.__kwRec = rec;
        return rec ? { t0: rec.fx.t0, tDive: rec.fx.tDive, tGone: rec.fx.tGone, t: W.time } : null; })()`);
      if (!dep) await sleep(250);
    }
    console.log('odlot:', JSON.stringify(dep));
    R.odlot = dep;
    if (dep) {
      for (const [n, e] of MOMENTS_DEP) {
        const tt = await G.ev(`(() => { const a = window.__kwRec.fx; return ${e}; })()`);
        await shootAt(G, R, n, tt, `(() => { const z = window.innerWidth / ${span}; window.camera.zoom = z; window.camera.targetZoom = z; return true; })()`);
      }
    }
  } finally {
    await closeGame(G, R);
  }
}

async function runGameMgla(R) {
  const G = await bootGame(`${base}/index.html?dev=1&ziarno=1${query}`, false);
  R.gra = [];
  R.tryb = G.tryb;
  try {
    const p = await teleportDeep(G, 0);
    // wzrok Atlasa 2 km (jawne sensors.visionRange wygrywa — fogOfWar.js: visionRangeOf)
    R.wzrok = await G.ev(`(() => { const s = window.ship; s.sensors = Object.assign({}, s.sensors || {}, { visionRange: 2000 }); return s.sensors.visionRange; })()`);
    await sleep(1500);
    // dwa przyloty pirackie: 1,3 km (w zasięgu wzroku) i 4,8 km (poza nim)
    const recs = await G.ev(`(() => { const out = []; for (const [dx, tag] of [[-1200, 'blisko'], [4800, 'daleko']]) {
        const at = { x: ${p.x} + dx, y: ${p.y} + 600 }; const from = { x: at.x, y: at.y - 300000 };
        window.callInSupport('pirate_battleship', { mode: 'pirate', spawnPos: at, origin: from });
        const W = window.WarpTraffic; const rec = W.records.filter((q) => q.kind === 'arrival').sort((a, b) => b.fx.tAppear - a.fx.tAppear)[0];
        out.push({ tag, tAppear: rec.fx.tAppear, tBrake: rec.fx.tBrake, pirate: rec.fx.pirate }); }
      window.__kwMgla = out; return out; })()`);
    console.log('przyloty:', JSON.stringify(recs));
    R.przyloty = recs;
    const extra = '';
    const tB = Math.max(...recs.map((r) => r.tBrake));
    const tA = Math.max(...recs.map((r) => r.tAppear));
    await shootAt(G, R, 'm01-wlot', tA + 0.3, extra);
    await shootAt(G, R, 'm02-hamowanie-05', tB + 0.5, extra);
    R.widocznosc = await G.ev(`(() => window.npcs.filter((n) => n && !n.dead && n.isPirate).map((n) => ({ x: Math.round(n.x - ${p.x}), y: Math.round(n.y - ${p.y}), ukryty: window.SensorSystem.hides(n) })))()`);
    console.log('piraci (mgła):', JSON.stringify(R.widocznosc));
  } finally {
    await closeGame(G, R);
  }
}

/** Fala / flota: zdjęcie, gdy w tunelu (od pojawienia się do 2,5 s po hamowaniu) jest najwięcej jednostek (rAF strony). */
async function shootPeak(G, R, name, minCount, timeoutS) {
  await G.ev(`(() => { window.__kwStop = null; let best = 0, since = 0;
    const tick = () => { const W = window.WarpTraffic, t = W.time; let n = 0, brake = 0;
      for (const r of W.records) { if (r.kind !== 'arrival') continue; const a = r.fx; if (t >= a.tAppear && t <= a.tBrake + 2.5) { n++; if (t >= a.tBrake) brake++; } }
      window.__kwPeak = { n, brake, best };
      if (n >= ${minCount} && brake > 0 && n >= best) { best = n; since = t; }
      if (best >= ${minCount} && (n < best || t - since > 0.6)) { window.__setGamePaused(true); window.__kwStop = ${JSON.stringify(name)}; return; }
      requestAnimationFrame(tick); };
    requestAnimationFrame(tick); return true; })()`);
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutS * 1000 && !(await G.ev('window.__kwStop'))) await sleep(50);
  if (!(await G.ev('window.__kwStop'))) { console.log(`[${name}] bez szczytu`, JSON.stringify(await G.ev('window.__kwPeak'))); return null; }
  await sleep(600);
  await screenshotPng(G.cdp, join(out, `gra-${name}.png`));
  const kw = await G.renderEval(KW_STATE);
  const rec = { name, t: await G.ev('+window.WarpTraffic.time.toFixed(3)'), szczyt: await G.ev('window.__kwPeak'), zoom: await G.ev('+window.camera.zoom.toFixed(5)'), kilwater: kw };
  if (koszt) rec.koszt = await measureGpu(G.ev);
  R.gra.push(rec);
  console.log(`[gra ${name}]`, JSON.stringify(rec));
  // druga chwila: 1,2 s później (hamowania i osiadania reszty)
  await G.ev('(() => { window.__kwStop = null; window.__setGamePaused(false); return true; })()');
  return rec;
}

async function runGamePiraci(R) {
  const G = await bootGame(`${base}/index.html?dev=1&story=counter${query}`, true);
  R.gra = [];
  R.tryb = G.tryb;
  try {
    if (!await waitFor(G.cdp, 'window.StoryGame && window.StoryGame.active && !!window.StoryGame.phase', 300000, 400)) throw new Error('fabuła nie ruszyła');
    await shootPeak(G, R, 'p01-fala', 4, 240);
    await sleep(1200);
    await shootPeak(G, R, 'p02-fala', 3, 60);
  } finally {
    await closeGame(G, R);
  }
}

async function runGameWojna(R) {
  const G = await bootGame(`${base}/index.html?dev=1&ziarno=1${query}`, false);
  R.gra = [];
  R.tryb = G.tryb;
  try {
    R.plan = await G.ev(`(() => { const p = window.DevScene.wojna({}); return p ? { A: p.fleets.A.count, B: p.fleets.B.count } : null; })()`);
    console.log('wojna:', JSON.stringify(R.plan));
    await shootPeak(G, R, 'w01-flota', 8, 240);
    await shootPeak(G, R, 'w02-flota', 8, 120);
  } finally {
    await closeGame(G, R);
  }
}

try {
  for (const s of SCENY) {
    const R = report.sceny[s] = {};
    try {
      if (s === 'para') {
        if (tylko.has('demo')) await runDemoPara(R);
        if (tylko.has('gra')) await runGamePara(R);
      } else if (s === 'mgla') await runGameMgla(R);
      else if (s === 'piraci') await runGamePiraci(R);
      else if (s === 'wojna') await runGameWojna(R);
    } catch (err) {
      R.blad = String(err?.stack || err);
      console.error(s, err);
    }
    writeJson(join(out, 'raport.json'), report);
  }
} finally {
  writeJson(join(out, 'raport.json'), report);
  await server.close();
  process.exit(0);
}
