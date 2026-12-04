// Dysze MAIN w PRAWDZIWEJ grze (2026-12-03, prośba użytkownika: „dysze main wciąż są płaskie — przykład flagowiec”):
// Vite + headless Chrome z GPU (CDP), gra swobodna, flagowiec gracza z WYMUSZONYM ciągiem MAIN (getter `__throttle` = 1
// na dyszach — model dysz gry pisze w nie co krok), zatrzymana klatka harnessu, kilka kursów okrętu, cały okręt
// i zbliżenie na rufę. Kamera gry pochylona (40°, domyślna) albo z góry: --query izo=0.
//
//   node scripts/webgpu/dysze-main-gra.mjs [--query renderWorker=1] [--query izo=0] [--out .tmp/dysze-main/<k>]
//        [--rozmiar 1600x900] [--port 5471] [--czekaj 900] [--kursy 0,90,180,270,225] [--zoom 0.42] [--blisko 1.5]
//        [--dopalacz 1] [--flota 1] [--side 1] [--limit 60]
// --side 1 — wymuszony ciąg dysz SIDE gracza i kadr `bok-<deg>` na dyszy SIDE przy środku burty.
//
// Wynik: <out>/kurs-<deg>.png (cały okręt), <out>/rufa-<deg>.png (zbliżenie na dysze), <out>/raport.json (pipeline'y
// synchroniczne strony i workera — ma być 0, błędy konsoli, strugi MAIN).
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/dysze-main/kadr');
const waitMs = Number(args.czekaj || 900);
const kursy = String(args.kursy || '0,90,180,270,225').split(',').filter(Boolean).map(Number);
const zoomAll = Number(args.zoom || 0.42);
const zoomNear = Number(args.blisko || 1.5);
const limit = Number(args.limit || 60);
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');

const { server, base } = await startVite(Number(args.port || 5471));
const chrome = await startChrome({ width: W, height: H, takt: true });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 180000) => evaluate(cdp, e, t);
const report = { kadry: {}, bledy: [] };
const workerLogs = [];
let msgId = 900000;
cdp.on((msg) => {
  if (msg.method === 'Target.attachedToTarget') {
    const sessionId = msg.params.sessionId;
    for (const method of ['Runtime.enable', 'Runtime.runIfWaitingForDebugger']) cdp.ws.send(JSON.stringify({ id: ++msgId, method, sessionId }));
  }
  if (msg.sessionId && msg.method === 'Runtime.consoleAPICalled') {
    workerLogs.push(`[${msg.params.type}] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 4000));
  }
  if (msg.sessionId && msg.method === 'Runtime.exceptionThrown') {
    workerLogs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`.slice(0, 4000));
  }
});
await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
const syncWorker = () => workerLogs.filter((l) => l.includes('pipeline sync')).map((l) => l.replace(/^.*pipeline sync #\d+ k=\d+: /, ''));
const syncPage = () => ev(`(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa))()`);

// Okręt gracza na kursie `deg` (kąt gry w stopniach), bez prędkości; kamera RTS na okręcie albo na jego rufie.
const pose = (deg) => ev(`(() => {
  const s = window.ship, a = ${deg} * Math.PI / 180;
  s.angle = a; s.angVel = 0; s.angularVelocity = 0;
  s.vx = 0; s.vy = 0; if (s.vel) { s.vel.x = 0; s.vel.y = 0; }
  return true;
})()`);
const cam = (where, z) => ev(`(() => {
  const s = window.ship, c = window.camera;
  let x = s.pos ? s.pos.x : s.x, y = s.pos ? s.pos.y : s.y;
  if (${JSON.stringify(where)} === 'rufa') {
    // środek wylotów dysz MAIN gracza: markery w układzie sprite'a (x wzdłuż okrętu) obrócone kątem okrętu
    const list = s.visual?.mainThrusters || [];
    let mx = 0, my = 0, n = 0;
    for (const t of list) { if (!t?.offset) continue; mx += t.offset.x; my += t.offset.y; n++; }
    if (n) {
      // jak engineVfxSystem.js: wylot = pozycja okrętu + obrót (offset × skala sprite'a) kątem okrętu (układ gry, y w dół)
      mx /= n; my /= n;
      const sc = Number(s.visual?.spriteScale) || 1;
      const a = s.angle || 0, c0 = Math.cos(a), s0 = Math.sin(a);
      // strugi sięgają za rufę — kadr przesunięty o ~250 j. w stronę wydechu
      const back = Math.hypot(mx, my) > 1 ? 250 / (Math.hypot(mx, my) * sc) : 0;
      const lx = mx * sc * (1 + back), ly = my * sc * (1 + back);
      x += lx * c0 - ly * s0; y += lx * s0 + ly * c0;
    }
  }
  if (${JSON.stringify(where)} === 'bok') {
    // dysza SIDE najbliżej środka burty (najmniejsze |x| markera), kadr przesunięty o ~200 j. na zewnątrz burty
    let best = null;
    for (const t of (s.visual?.torqueThrusters || [])) if (t?.offset && (!best || Math.abs(t.offset.x) < Math.abs(best.offset.x))) best = t;
    if (best) {
      const sc = Number(s.visual?.spriteScale) || 1;
      const a = s.angle || 0, c0 = Math.cos(a), s0 = Math.sin(a);
      const oy = best.offset.y + Math.sign(best.offset.y || 1) * 200 / sc;
      const lx = best.offset.x * sc, ly = oy * sc;
      x += lx * c0 - ly * s0; y += lx * s0 + ly * c0;
    }
  }
  if (c.mode !== 'rts' && typeof c.enterRtsMode === 'function') c.enterRtsMode();
  c.x = c.targetX = x; c.y = c.targetY = y; c.manualZoom = true; c.zoom = c.targetZoom = ${z};
  window.DevScene?.syncCamera?.();
  return true;
})()`);

async function shot(name, info = null) {
  await ev('window.__harness.step(24).then(() => true)');
  await sleep(waitMs);
  const stan = await ev(`(async () => {
    if (window.RenderWorkerHost) return { tryb: 'worker' };
    const s = window.ship;
    return { tryb: 'off', strugi: window.MainExhaust3D?.jetCount ?? null, kat: +(s.angle || 0).toFixed(3), zoom: +(window.camera.zoom || 0).toFixed(3) };
  })()`);
  await screenshotPng(cdp, join(out, `${name}.png`));
  report.kadry[name] = { info, ...stan };
  console.log(name.padEnd(12), JSON.stringify({ info, ...stan }));
}

try {
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4242};\n${INJECT}` });
  const q = ['dev=1', limit > 0 ? `limitKlatek=${limit}` : '', args.query || ''].filter(Boolean).join('&');
  await cdp.send('Page.navigate', { url: `${base}/index.html?${q}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30", 300000, 400)) throw new Error('gra nie ruszyła');
  report.tryb = await ev('window.RenderWorkerHost ? "worker" : "off"');
  report.gracz = await ev(`(() => ({ kadlub: window.ship.activeHullId, rama: window.ship.shipFrame, model: window.ship.model3DProfileId,
    dysze: (window.ship.visual?.mainThrusters || []).map((t) => t.offset && [+t.offset.x.toFixed(1), +t.offset.y.toFixed(1)]),
    silniki: window.ship.engineIgn?.state ?? null }))()`);
  console.log('gracz:', JSON.stringify(report.gracz));
  report.syncStart = { strona: await syncPage(), worker: syncWorker() };
  await ev('window.__harness.hold(true)');
  // Ciąg MAIN wymuszony: getter 1 na każdej dyszy MAIN gracza (model dysz pisze __throttle co krok — zapis połknięty).
  report.ciag = await ev(`(() => {
    const s = window.ship; let n = 0;
    if (s.engineIgn && window.PlayerEngines?.start) window.PlayerEngines.start();
    for (const t of (s.visual?.mainThrusters || [])) {
      Object.defineProperty(t, '__throttle', { configurable: true, get: () => 1, set: () => {} });
      n++;
    }
    ${args.dopalacz === '1' ? "window.GameState && (window.GameState.boost = true);" : ''}
    ${args.side === '1' ? "for (const t of (s.visual?.torqueThrusters || [])) Object.defineProperty(t, '__throttle', { configurable: true, get: () => 1, set: () => {} });" : ''}
    return n;
  })()`);
  await ev('window.__harness.step(60).then(() => true)');
  // Flota TN obok gracza (--flota 1): pancernik, niszczyciel, fregata z wymuszonym ciągiem MAIN, rufy ku kamerze na skos.
  if (args.flota === '1') {
    report.flota = await ev(`(() => {
      const s = window.ship, out = {}, errs = [];
      const put = (key, k, dx, dy) => {
        try {
          const r = window.spawnCallInShip(k, { mode: 'friendly', spawnPos: { x: s.pos.x + dx, y: s.pos.y + dy }, spawnAngle: 0 });
          const e = Array.isArray(r) ? r[0] : r;
          if (e) { e.combatDisabled = true; out[key] = e; }
        } catch (err) { errs.push(k + ': ' + String(err?.message || err)); }
      };
      put('pancernik', 'battleship', 0, 2600);
      put('niszczyciel', 'destroyer', -700, 2300);
      put('fregata', 'frigate_pd', 600, 2250);
      window.__dyszeFlota = out;
      return { n: Object.keys(out).length, errs };
    })()`);
    await ev('window.__harness.step(90).then(() => true)');
    for (const deg of [225, 90]) {
      await ev(`(() => {
        const s = window.ship, out = window.__dyszeFlota || {};
        const at = { pancernik: [0, 2600], niszczyciel: [-700, 2250], fregata: [600, 2250] };
        let mx = 0, my = 0, n = 0;
        for (const [k, [dx, dy]] of Object.entries(at)) {
          const e = out[k]; if (!e) continue;
          const x = s.pos.x + dx, y = s.pos.y + dy;
          e.x = x; e.y = y; if (e.pos) { e.pos.x = x; e.pos.y = y; }
          e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; }
          e.angle = ${deg} * Math.PI / 180; e.angVel = 0; e.angularVelocity = 0;
          for (const t of (e.visual?.mainThrusters || [])) Object.defineProperty(t, '__throttle', { configurable: true, get: () => 1, set: () => {} });
          mx += x; my += y; n++;
        }
        const c = window.camera;
        if (c.mode !== 'rts' && typeof c.enterRtsMode === 'function') c.enterRtsMode();
        c.x = c.targetX = mx / Math.max(1, n); c.y = c.targetY = my / Math.max(1, n); c.manualZoom = true; c.zoom = c.targetZoom = 0.75;
        window.DevScene?.syncCamera?.();
        return n;
      })()`);
      await shot(`flota-${deg}`, { deg, zoom: 0.75 });
    }
  }
  for (const deg of kursy) {
    await pose(deg);
    await cam('statek', zoomAll);
    await shot(`kurs-${deg}`, { deg, zoom: zoomAll });
    await pose(deg);
    await cam('rufa', zoomNear);
    await shot(`rufa-${deg}`, { deg, zoom: zoomNear });
    if (args.side === '1') {
      await pose(deg);
      await cam('bok', zoomNear * 1.4);
      await shot(`bok-${deg}`, { deg, zoom: zoomNear * 1.4 });
    }
  }
  await ev('window.__harness.step(30).then(() => true)');
  await sleep(800);
  report.syncKoniec = { strona: await syncPage(), worker: syncWorker() };
  console.log('sync start strona', report.syncStart.strona.length, 'worker', report.syncStart.worker.length, '| koniec strona', report.syncKoniec.strona.length, 'worker', report.syncKoniec.worker.length);
  for (const l of [...report.syncKoniec.strona, ...report.syncKoniec.worker]) console.log('   sync:', l);
  report.bledy = logs.errors().filter((l) => !/favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/.test(l)).slice(0, 40);
  report.bledyWorkera = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 20);
  if (report.bledy.length || report.bledyWorkera.length) console.log('BŁĘDY:\n' + [...report.bledy, ...report.bledyWorkera].join('\n'));
} catch (err) {
  report.wyjatek = String(err?.stack || err);
  report.logi = logs.all().slice(-80);
  console.error(err);
  console.log(report.logi.join('\n'));
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(out, 'worker.log'), workerLogs.join('\n'));
  await chrome.close();
  await server.close();
  process.exit(0);
}
