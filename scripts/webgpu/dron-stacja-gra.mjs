// DRON ZWIADU i STACJA GRACZA w PRAWDZIWEJ grze (plan czyszczenia po 2D § B): korpus drona w 3D (src/3d/spotterDrone/)
// zamiast trójkąta kanwy i bryła 3D stacji gracza (stations3D.js — klon rozgrzanego szablonu) zamiast zielonych okręgów.
// Vite + headless Chrome z WebGPU (CDP), gra swobodna, zegar krokowy harnessu, kamera pochylona (domyślna).
//
//   node scripts/webgpu/dron-stacja-gra.mjs [--query renderWorker=1] [--out .tmp/webgpu/dron-stacja] [--port 5471]
//        [--etapy dron,stacja,szablon] [--zoom 0.3]   (szablon — stacja gracza z modelem bez rozgrzewki przy starcie)
//
// Wynik: <out>/raport.json, zrzuty <out>/*.png; pipeline'y kompilowane w klatce (SYNCHRONICZNIE) w każdym etapie —
// strony (tryb off: strona rysuje) i workera (dziennik „[render.worker] pipeline sync”) — ma być 0; budowy NodeBuildera
// w klatkach strony; błędy konsoli.
import { readFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo, writeJson } from './wspolne.mjs';

const args = parseArgs();
const out = resolve(repo, args.out || '.tmp/webgpu/dron-stacja');
mkdirSync(out, { recursive: true });
const query = args.query ? `&${args.query}` : '';
const STAGES = new Set(String(args.etapy || 'dron,stacja').split(','));
const Z = Number(args.zoom || 0.3);
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');

const { server, base } = await startVite(Number(args.port || 5471));
const chrome = await startChrome({ width: 1600, height: 900 });
const guard = setTimeout(async () => { console.error('LIMIT CZASU PRZEBIEGU'); try { await chrome.close(); } catch {} process.exit(2); },
  Number(args.limit || 12) * 60000);
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 120000) => evaluate(cdp, e, t);
const report = { query, etapy: {} };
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
// Strona: pipeline'y render SYNC i budowy NodeBuildera w klatkach od indeksu `from` dziennika harnessu.
const pagePipes = (from) => ev(`(() => { const p = window.__harness && window.__harness.pipes; if (!p) return null;
  const l = p.list.slice(${from});
  return { n: p.list.length, sync: l.filter((e) => e.sync && !e.compute && !e.budowa).map((e) => e.nazwa),
    budowyWKlatce: l.filter((e) => e.budowa && !e.poza).map((e) => e.nazwa) }; })()`);
// Zrzut z limitem: Page.captureScreenshot potrafi zawisnąć (proces GPU zajęty innym harnessem) — wtedy kilka klatek
// harnessu i druga próba, a przy drugiej porażce zrzut pominięty (raport: `zrzutyPominiete`).
async function shot(file) {
  for (let k = 0; k < 2; k++) {
    let timer = 0;
    const ok = await Promise.race([screenshotPng(cdp, file).then(() => true),
      new Promise((res) => { timer = setTimeout(() => res(false), 20000); })]);
    clearTimeout(timer);
    if (ok) return true;
    await ev('window.__harness.step(4).then(() => true)', 60000);
  }
  (report.zrzutyPominiete || (report.zrzutyPominiete = [])).push(file);
  return false;
}
const pipeMark = () => ev('(window.__harness && window.__harness.pipes) ? window.__harness.pipes.list.length : 0');

async function waitGame(seconds) {
  let left = Math.max(1, Math.round(seconds * 60));
  while (left > 0) {
    const n = Math.min(120, left);
    await ev(`window.__harness.step(${n}).then(() => true)`, 600000);
    left -= n;
  }
}
const ZOOM = (z) => `(() => { const c = window.camera; c.minZoom = 0.003; c.manualZoom = true;
  c.zoom = c.targetZoom = c.zoomBase = ${z}; window.DevScene?.syncCamera?.(); return true; })()`;
const DRONES = `(() => { const S = window.SpotterDroneSystem; const a = S.getActivePip();
  return S.getDrones().filter((d) => !d.dead).map((d) => ({ id: d.id, stan: d.state, x: Math.round(d.x), y: Math.round(d.y),
    kat: +d.angle.toFixed(3), v: Math.round(d.speed), aktywny: d === a })); })()`;

async function stage(name, fn) {
  const st = {};
  const w0 = syncWorker().length;
  const p0 = await pipeMark();
  try { await fn(st); } catch (e) { st.blad = String(e && e.stack || e); console.error(name, e); }
  st.syncWorker = syncWorker().slice(w0);
  st.strona = await pagePipes(p0);
  report.etapy[name] = st;
  console.log(name, JSON.stringify({ syncWorker: st.syncWorker.length, syncStrona: st.strona?.sync?.length, budowyStrona: st.strona?.budowyWKlatce?.length, blad: st.blad || null }));
}

try {
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4271};\n${INJECT}` });
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1&trafficSeed=7${query}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.DevScene)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30", 300000, 400)) throw new Error('gra nie ruszyła');
  report.tryb = await ev('window.RenderWorkerHost ? "worker" : "off"');
  report.syncStart = syncWorker();
  await ev('window.__harness.hold(true)');
  // rozgrzewka 'after' (drony, szablony stacji w workerze) — w tle po pierwszym flush; kilka sekund gry
  await waitGame(4);
  report.syncPoStarcie = syncWorker();
  console.log('tryb', report.tryb);
  // Miejsce: 40 tys. j. od startu w bok (wolna przestrzeń), dziobem w prawo kadru.
  report.miejsce = await ev(`(() => { const s = window.ship; const x = s.pos.x, y = s.pos.y + 40000;
    window.DevScene.teleport(x, y, 0); return { x, y }; })()`);
  await ev(ZOOM(Z));
  await waitGame(1.5);
  await shot(join(out, '00-start.png'));

  if (STAGES.has('dron')) {
    await stage('dron', async (st) => {
      // Dron 1 — 2,2 tys. j. przed statkiem (kadr przy zoomie 0,3: ~±2,6 tys. j.), w locie i na stanowisku.
      st.start1 = await ev('(() => { const s = window.ship; return window.launchSpotterDrone(s.pos.x + 2200, s.pos.y - 600); })()');
      await waitGame(0.12);
      st.lot = await ev(DRONES);
      await shot(join(out, '01-dron-lot.png'));
      await waitGame(2);
      st.stanowisko = await ev(DRONES);
      await shot(join(out, '02-dron-stanowisko.png'));
      // Dron 2 (po odnowieniu 5 s) — drugi, nieaktywny (PiP zostaje przy pierwszym).
      await waitGame(4);
      st.start2 = await ev('(() => { const s = window.ship; return window.launchSpotterDrone(s.pos.x + 1400, s.pos.y + 900); })()');
      await waitGame(2.5);
      st.dwa = await ev(DRONES);
      await shot(join(out, '03-dwa-drony.png'));
      // Zbliżenie: kamera fabularna (PortCargo.look, ?dev; kadr najmniej 1000 j.) nad pierwszym dronem, statek 3 tys. j.
      // obok (bryła flagowca nie zasłania drona na 40 j.).
      const d = st.dwa && st.dwa[0];
      if (d) {
        await ev(`window.DevScene.teleport(${d.x} - 3000, ${d.y} + 1500, 0)`);
        await ev(`window.PortCargo.look(${d.x}, ${d.y}, 1000)`);
        await waitGame(1.2);
        st.zblizenie = await ev(DRONES);
        await shot(join(out, '04-dron-zblizenie.png'));
        await ev(`window.PortCargo.look(${d.x}, ${d.y}, 2600)`);
        await waitGame(1.0);
        await shot(join(out, '05-dron-kadr2600.png'));
        await ev('window.PortCargo.lookEnd()');
        await waitGame(0.3);
      }
      // Z daleka (zoom 0,05): korpus najmniej 16 px.
      await ev(ZOOM(0.05));
      await waitGame(0.4);
      await shot(join(out, '06-dron-daleko.png'));
      await ev(ZOOM(Z));
      await waitGame(0.4);
    });
  }

  if (STAGES.has('stacja')) {
    await stage('stacja', async (st) => {
      st.przed = await ev('window.DevEconomy.playerStations().length');
      st.zalozona = await ev(`(() => { const s = window.ship; const st = window.DevEconomy.foundStation({ buildings: ['foundry'], x: s.pos.x + 2400, y: s.pos.y });
        return st ? { id: st.id, name: st.name, x: st.x, y: st.y, r: st.r, style: st.style } : null; })()`);
      await waitGame(0.1);
      await shot(join(out, '10-stacja-0.png'));
      await waitGame(1.5);
      st.bryla = await ev(`(() => { const st = window.stations.find((x) => x.playerStation); const m = st && st._mesh3d;
        return m ? { jest: true, widoczna: !!m.visible, rodzic: !!m.parent } : { jest: false, tryb: window.RenderWorkerHost ? 'worker' : 'off' }; })()`);
      await shot(join(out, '11-stacja.png'));
      // Wymiary bryły (tylko tryb off — bryła na stronie): pudło w osiach sceny i skala grupy; dla porównania stacja
      // planety z tym samym modelem (Wenus — model domyślny Ziemi).
      st.wymiary = await ev(`(async () => {
        const T = await import('three');
        const box = (m) => { if (!m) return null; m.updateMatrixWorld(true); const b = new T.Box3().setFromObject(m);
          const s = b.getSize(new T.Vector3()); return { sx: Math.round(s.x), sy: Math.round(s.y), sz: Math.round(s.z),
            zMin: Math.round(b.min.z), zMax: Math.round(b.max.z), skala: +m.scale.x.toFixed(3) }; };
        const pl = window.stations.find((x) => x.playerStation);
        const ve = window.stations.find((x) => x.id === 'venus');
        return { gracza: box(pl && pl._mesh3d), r: pl && pl.r, wenus: box(ve && ve._mesh3d), rWenus: ve && ve.r };
      })()`);
      await ev(ZOOM(0.12));
      await waitGame(0.5);
      await shot(join(out, '11b-stacja-daleko.png'));
      await ev(ZOOM(0.6));
      await waitGame(0.6);
      await shot(join(out, '12-stacja-zoom06.png'));
      // Z góry (K — kamera pochylona ↔ z góry): to samo z góry.
      st.kamera = await ev('({ tilt: window.camera.tilt, roll: window.camera.roll })');
      await ev(ZOOM(Z));
      await waitGame(0.4);
    });
  }
  if (STAGES.has('szablon')) {
    // Stacja gracza z modelem, którego szablonu żadna stacja nie rozgrzała przy starcie (nazwa → model Jowisza; Jowisz
    // ma port ringu): bryła dopiero po wczytaniu i rozgrzewce szablonu w tle — bez kompilacji w klatce.
    await stage('szablon', async (st) => {
      st.zalozona = await ev(`(() => { const s = window.ship; const st = window.DevEconomy.foundStation({ name: 'Placówka Jupiter', buildings: ['foundry'], x: s.pos.x - 2600, y: s.pos.y + 600 });
        return st ? { id: st.id, name: st.name } : null; })()`);
      await waitGame(0.2);
      await shot(join(out, '20-szablon-0.png'));
      for (let k = 0; k < 6; k++) await waitGame(2);
      st.bryla = await ev(`(() => { const st = window.stations.find((x) => x.name === 'Placówka Jupiter'); const m = st && st._mesh3d;
        return m ? { jest: true, widoczna: !!m.visible } : { jest: false, tryb: window.RenderWorkerHost ? 'worker' : 'off' }; })()`);
      await ev(ZOOM(0.12));
      await waitGame(0.5);
      await shot(join(out, '21-szablon.png'));
      await ev(ZOOM(Z));
      await waitGame(0.3);
    });
  }
  report.syncKoniec = syncWorker();
  report.rozgrzewka = await ev(`(() => { const w = window.Core3D?.warmup; return w?.stats ? { ciezkie: (w.stats.ciezkie || []).slice(0, 8) } : null; })()`);
} catch (e) {
  report.blad = String(e && e.stack || e);
  console.error(report.blad);
} finally {
  report.bledyStrony = logs.errors().filter((l) => !/favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/.test(l)).slice(0, 20);
  report.bledyWorkera = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 20);
  report.workerDrony = workerLogs.filter((l) => /dron|stacj|modFail/i.test(l)).slice(0, 10);
  console.log('pipeline sync workera: start', report.syncStart?.length ?? '-', '| koniec', report.syncKoniec?.length ?? '-');
  console.log('błędy strony', report.bledyStrony.length, '| workera', report.bledyWorkera.length);
  for (const l of [...report.bledyStrony, ...report.bledyWorkera].slice(0, 8)) console.log('  ', l.slice(0, 300));
  writeJson(join(out, 'raport.json'), report);
  await chrome.close();
  await server.close();
}
clearTimeout(guard);
process.exit(0);
