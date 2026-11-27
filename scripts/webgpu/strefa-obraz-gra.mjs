// OBRAZ STREFY MIĘDZYGWIEZDNEJ W PRAWDZIWEJ GRZE (etap 1B mapy gwiezdnej, reguła `strefa-w-grze`): gra swobodna
// w Słońcu → sterownik dev `src/3d/sector/zoneViewDev.js` (import przez CDP; lot po strefie wyłącznie przez API
// ZoneView) → sceny jak w `scripts/webgpu/mapa-gwiezdna-demo.mjs` (start, cały sektor, rdzeń, mgławica, burza, floty
// z bliska) → zrzuty w obu trybach renderu (`off` — Core3D strony, `worker` — lekka strona i obraz z bloku `zone`) →
// powrót do układu (scena układu rysuje się dalej) → pipeline'y synchroniczne (strona: __harness.pipes, worker:
// dziennik `[render.worker] pipeline sync`) i błędy konsoli — ma być 0 → czas klatki sceny strefy (CPU strony,
// GPU Core3D / workera). `--demo 1`: te same sceny w demie (nakładka 2D i HUD dema ukryte) do porównania
// (średnia różnica pikseli i jasność). `--pomiar 1`: koszt strefy na stronie z układem (SPEC § „Pomiar kosztu”) —
// czas ładowania strony, pamięć procesu GPU (Get-Counter „GPU Process Memory”) i sterty strony i workerów (CDP
// Runtime.getHeapUsage) przed i po włączeniu strefy, dla `--uklady` (domyślnie sol, tau-ceti, hf-0081), tryb worker.
//
//   node scripts/webgpu/strefa-obraz-gra.mjs [--tryby off,worker] [--tag nazwa] [--out .tmp/strefa-obraz]
//        [--tylko start,sektor,rdzen,mglawica,burza,floty] [--demo 1] [--pomiar 1] [--uklady sol,tau-ceti,hf-0081]
//        [--rozmiar 1600x900] [--port 5491] [--cisza 30]
//
// Harnessy tylko headless i po kolei (strażnik ciszy jak w limit-klatek-gra.mjs: --cisza 0 wyłącza). `--query` — dodatkowe
// parametry adresu gry (przy otwartym kliencie gry użytkownika: `--query limitKlatek=60` i HULLFALL_HARNESS_TAKT=1);
// STRAŻNIK MECZU: przed przebiegiem i co scenę — proces meczu użytkownika (`League of Legends.exe`, `rs2client.exe`)
// przerywa przebieg (kod wyjścia 4).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';
import { readPng } from './png.mjs';

const args = parseArgs();
const [W, H] = String(args.rozmiar || '1600x900').split('x').map(Number);
const tryby = String(args.tryby || 'off,worker').split(',').filter((t) => t && t !== '0');
const tag = String(args.tag || 'strefa');
const out = resolve(repo, args.out || '.tmp/strefa-obraz', tag);
const only = args.tylko ? new Set(String(args.tylko).split(',')) : null;
const want = (k) => !only || only.has(k);
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
const IGNORE = /favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/;
const report = { args, rozmiar: [W, H], tryby: {}, demo: null, porownanie: {}, pomiar: null };
const QUERY = args.query ? `&${args.query}` : '';
function meczTrwa() {
  return new Promise((ok) => execFile('tasklist', [], { windowsHide: true, timeout: 20000, maxBuffer: 16 << 20 }, (err, stdout) => {
    ok(/League of Legends\.exe|rs2client\.exe|forzahorizon6\.exe/i.test(String(stdout || '')));
  }));
}
let _meczT = 0;
async function strazMeczu(force = false) {
  if (!force && Date.now() - _meczT < 15000) return;
  _meczT = Date.now();
  if (await meczTrwa()) throw Object.assign(new Error('mecz użytkownika w toku — przebieg przerwany'), { mecz: true });
}

// ── strażnik ciszy (reguła wspólna sesji strefy, 2026-11-24): (1) ZAJĘTE tylko przy cudzym Chrome / Electronie z
// --remote-debugging-port (nie potomku tego procesu) — czekamy do jego końca; (2) cudzy harness, który tylko czeka
// (`node scripts/….mjs` bez własnej przeglądarki), ma pierwszeństwo wyłącznie, gdy jest STARSZY od tego procesu, i najwyżej
// 60 s — potem ruszamy; (3) mecz użytkownika (strażnik meczu) — przed wszystkim. --cisza N — sekundy bez cudzej
// przeglądarki przed startem (0 — bez strażnika).
const CISZA = Number(args.cisza ?? 10);
const PIERWSZENSTWO_MS = 60000;
function obceProcesy() {
  const cmd = `Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='chrome.exe' OR Name='electron.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.ParentProcessId)|$($_.Name)|$(if ($_.CreationDate) { $_.CreationDate.ToFileTimeUtc() } else { 0 })|$($_.CommandLine)" }`;
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { maxBuffer: 64 << 20, windowsHide: true, timeout: 30000 }, (err, stdout) => {
    const all = [];
    const parent = new Map();
    const born = new Map();
    for (const line of String(stdout || '').split(/\r?\n/)) {
      const p = line.split('|');
      if (p.length < 5) continue;
      const pid = Number(p[0]), ppid = Number(p[1]);
      parent.set(pid, ppid);
      born.set(pid, Number(p[3]) || 0);
      all.push({ pid, ppid, name: p[2].toLowerCase(), born: Number(p[3]) || 0, c: p.slice(4).join('|') });
    }
    const under = (pid, root) => { for (let i = 0; i < 6 && pid; i++) { if (pid === root) return true; pid = parent.get(pid); } return false; };
    const browsers = all.filter((r) => r.name !== 'node.exe' && /--remote-debugging-port=\d+/.test(r.c) && !under(r.pid, process.pid));
    const me = born.get(process.pid) || 0;
    // czekający: cudzy harness node bez żadnej przeglądarki z portem pod sobą
    const waiting = all.filter((r) => r.name === 'node.exe' && r.pid !== process.pid && /scripts[\\/][^"'\s]*\.mjs/i.test(r.c)
      && !all.some((b) => b.name !== 'node.exe' && /--remote-debugging-port=\d+/.test(b.c) && under(b.pid, r.pid)));
    const older = waiting.filter((r) => me && r.born && r.born < me);
    ok({ browsers: browsers.map((r) => r.c.slice(0, 140)), older: older.map((r) => r.c.slice(0, 140)) });
  }));
}
async function czekajNaCisze() {
  if (!(CISZA > 0)) return { pominieta: true };
  const t0 = Date.now();
  let quietFrom = Date.now();
  let olderFrom = 0;
  for (;;) {
    if (await meczTrwa()) {
      console.log('cisza: mecz użytkownika — czekam');
      await sleep(30000);
      quietFrom = Date.now();
      continue;
    }
    const { browsers, older } = await obceProcesy();
    if (browsers.length) {
      console.log(`cisza: zajęte — cudza przeglądarka harnessu (${browsers.length}): ${browsers[0]}`);
      if (Date.now() - t0 > 3600 * 1000) return { zajete: true, obce: browsers };
      await sleep(15000);
      quietFrom = Date.now();
      continue;
    }
    if (older.length) {
      if (!olderFrom) olderFrom = Date.now();
      if (Date.now() - olderFrom < PIERWSZENSTWO_MS) {
        console.log(`cisza: starszy czekający harness ma pierwszeństwo (${Math.round((Date.now() - olderFrom) / 1000)} s z 60): ${older[0]}`);
        await sleep(5000);
        continue;
      }
    }
    if (Date.now() - quietFrom >= CISZA * 1000) return { czekano_s: Math.round((Date.now() - t0) / 1000) };
    await sleep(3000);
  }
}

// ── strona gry ─────────────────────────────────────────────────────────────────────────────────────────────
async function openPage(port, size = [W, H]) {
  const { server, base } = await startVite(port);
  const chrome = await startChrome({ width: size[0], height: size[1] });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const workerLogs = [];
  const workerLogT = [];   // { t: Date.now() przy odbiorze, l: wpis } — czasy wpisów workera (pomiar startu)
  const sessions = [];
  let msgId = 900000;
  const pendingS = new Map();
  cdp.on((msg) => {
    if (msg.method === 'Target.attachedToTarget') {
      const sessionId = msg.params.sessionId;
      sessions.push({ sessionId, type: msg.params.targetInfo?.type, url: msg.params.targetInfo?.url });
      for (const method of ['Runtime.enable', 'Runtime.runIfWaitingForDebugger']) cdp.ws.send(JSON.stringify({ id: ++msgId, method, sessionId }));
    }
    if (msg.sessionId && msg.method === 'Runtime.consoleAPICalled') {
      const line = `[${msg.params.type}] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 6000);
      workerLogs.push(line);
      workerLogT.push({ t: Date.now(), l: line });
    }
    if (msg.sessionId && msg.method === 'Runtime.exceptionThrown') {
      workerLogs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`.slice(0, 4000));
    }
  });
  cdp.ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pendingS.has(m.id)) { pendingS.get(m.id)(m.result || null); pendingS.delete(m.id); }
  });
  const sendS = (method, params, sessionId) => new Promise((ok) => {
    const id = ++msgId;
    pendingS.set(id, ok);
    cdp.ws.send(JSON.stringify({ id, method, params, sessionId }));
    setTimeout(() => { if (pendingS.delete(id)) ok(null); }, 10000);
  });
  await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4243};\n${INJECT}` });
  return { server, base, chrome, cdp, logs, workerLogs, workerLogT, sessions, sendS };
}

const READY = '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene)';
const MENU = 'document.readyState === "complete" && (!window.__menuBackdrop || !!window.__menuBackdrop.ready || !!window.RenderWorkerHost)';
const RUNNING = "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30";

async function newGame(cdp, ev) {
  await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
  await sleep(700);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, RUNNING, 300000, 400)) throw new Error('gra nie ruszyła');
}

async function shotPng(cdp, file) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(file, Buffer.from(data, 'base64'));
  return file;
}

// ── sceny (jak mapa-gwiezdna-demo.mjs; API __strefa ≡ __mapa dema) ────────────────────────────────────────────
// `api` — nazwa obiektu w oknie; `shot(nazwa, klatki)` — klatki symulacji z rysunkiem ostatniej, zrzut
async function scenes(ev, api, shot) {
  const A = `window.${api}`;
  const rec = {};
  if (want('start')) {
    await ev(`${A}.keys(["KeyW"])`);
    rec.start = await shot('00-start-sol', 120);
    await ev(`${A}.keys([])`);
  }
  if (want('sektor')) {
    await ev(`${A}.setZoom("fit")`);
    rec.sektor = await shot('01-caly-sektor', 4);
  }
  if (want('rdzen')) {
    await ev(`${A}.setZoom(34)`);
    await ev(`${A}.teleport(0, 0)`);
    rec.rdzen = await shot('02-rdzen', 4);
  }
  if (want('mglawica') || want('burza')) {
    const st = await ev(`(() => { const s = ${A}.sector; const st = s.storms[0]; const n = s.nebulaById.get(st.nebula); return { storm: st.id, nebula: n.id, kind: n.kind, x: n.x, y: n.y }; })()`);
    rec.burzaDane = st;
    await ev(`${A}.teleport(${st.x}, ${st.y})`);
    if (want('mglawica')) {
      await ev(`${A}.setZoom(16)`);
      rec.mglawica = await shot('03-mglawica-calosc', 40);
    }
    if (want('burza')) {
      await ev(`${A}.setZoom(70)`);
      rec.burza = await shot('04-mglawica-burza', 60);
      const sp = await ev(`(() => { const M = ${A}; const s = M.sector; const st = s.storms[0];
        return import('/src/game/sector/sectorZone.js').then((m) => { const p = { x: 0, y: 0 }; m.stormPosition(s, st, M.S.t + 1, p); return { x: p.x + st.r * 0.5, y: p.y }; }); })()`);
      await ev(`${A}.teleport(${sp.x}, ${sp.y})`);
      await ev(`${A}.setZoom(55)`);
      rec.wBurzy = await shot('04b-w-burzy', 60);
    }
  }
  if (want('floty')) {
    const f = await ev(`(() => { const M = ${A}; const S = M.sector.systems;
      const far = (q) => q.hop >= 0 && (S[q.hop].x - q.x) ** 2 + (S[q.hop].y - q.y) ** 2 > 4;
      const f = M.fleets.fleets.find((q) => q.kind === 'patrol' && q.mode === 1 && far(q)) || M.fleets.fleets.find((q) => q.mode === 1 && far(q));
      return { id: f.id, name: f.name, x: f.x, y: f.y, vx: f.vx, vy: f.vy }; })()`);
    rec.flotyDane = f;
    await ev(`${A}.teleport(${f.x + f.vx * 4 - f.vy * 1.6}, ${f.y + f.vy * 4 + f.vx * 1.6})`);
    await ev(`${A}.setZoom(300)`);
    rec.floty = await shot('11-floty-z-bliska', 240);
  }
  return rec;
}

// ── tryb gry ───────────────────────────────────────────────────────────────────────────────────────────────
async function runMode(mode, idx) {
  const r = { tryb: mode, zrzuty: {}, bledy: [], bledyWorkera: [], syncStrona: [], syncWorker: [], czasKlatki: {} };
  const dir = join(out, mode);
  mkdirSync(dir, { recursive: true });
  const page = await openPage(Number(args.port || 5491) + idx);
  const { cdp, logs, workerLogs } = page;
  const ev = (e, t = 600000) => evaluate(cdp, e, t);
  const syncWorker = () => workerLogs.filter((l) => l.includes('pipeline sync')).map((l) => l.replace(/^.*pipeline sync #\d+ k=\d+: /, ''));
  const syncPage = () => ev(`(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa))()`);
  const pipeN = () => ev('(window.__harness?.pipes?.list || []).length');
  try {
    await cdp.send('Page.navigate', { url: `${page.base}/index.html?dev=1&renderWorker=${mode === 'worker' ? 1 : 0}${QUERY}` });
    if (!await waitFor(cdp, READY, 240000, 400)) throw new Error('gra nie wstała');
    await waitFor(cdp, MENU, 240000, 500);
    const tStart = Date.now();
    await newGame(cdp, ev);
    r.startGryMs = Date.now() - tStart;
    r.trybStrony = await ev('window.RenderWorkerHost ? "worker" : "off"');
    await ev('window.__harness.frames(30)');
    await ev('window.__harness.hold(true)');
    await ev('window.__harness.scene.hideHud(true)');
    r.syncPrzed = { strona: (await syncPage()).length, worker: syncWorker().length };
    const pipe0 = await pipeN();
    const wl0 = workerLogs.length;
    const err0 = logs.errors().length;
    // WYPIEK NARAZ (tylko off — Core3D strony): czas planu zapasu 'later' na świeżym wypiekaczu (czas ściany, GPU zajęte)
    // i porównanie wypieku z plikami gry (średnia różnica bajtów po eksporcie). Obraz gry jest z plików.
    if (mode === 'off' && want('wypiek')) {
      await strazMeczu(true);
      r.wypiekNaraz = await ev(`(async () => {
        const H = window.__harness, C = window.Core3D;
        const [{ ZoneBakes }, S, St] = await Promise.all([import('/src/3d/sector/zoneBakes.js'), import('/src/game/sector/index.js'), import('/src/3d/sector/zoneBakeStamp.js')]);
        const sector = S.generateSector({ seed: 1 });
        const nz = new ZoneBakes(C.renderer, sector);
        nz.clock = () => H.realNow();
        const tn = H.realNow();
        await nz.finishNow();
        const naraz = { ms: Math.round(H.realNow() - tn), kroki: nz.stats.steps, kompilacje: nz.stats.compiles };
        // wypiek w grze ↔ plik: piksele eksportu tej samej jednostki (dither tym samym ziarnem — ma wyjść bajt w bajt)
        const units = St.zoneBakeUnits(1);
        naraz.zgodnoscZPlikami = [];
        for (let i = 0; i < units.length; i++) {
          const { width, height, pixels } = await nz.exportPixels(i, 1);
          const blob = await (await fetch('assets/strefa/' + units[i].file)).blob();
          const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
          const cv = new OffscreenCanvas(width, height); const c2 = cv.getContext('2d', { willReadFrequently: true }); c2.drawImage(bmp, 0, 0);
          const f = c2.getImageData(0, 0, width, height).data;
          let d = 0, mx = 0; for (let k = 0; k < pixels.length; k += 4) for (let q = 0; q < 3; q++) { const e = Math.abs(f[k + q] - pixels[k + q]); d += e; if (e > mx) mx = e; }
          naraz.zgodnoscZPlikami.push({ plik: units[i].file, sredniaRoznica: +(d / (pixels.length * 0.75)).toFixed(4), maks: mx });
        }
        nz.dispose();
        return naraz;
      })()`);
      console.log('wypiek naraz', JSON.stringify(r.wypiekNaraz));
    }
    // sterownik dev → strefa
    r.start = await ev(`import('/src/3d/sector/zoneViewDev.js').then((m) => m.default.start())`);
    if (mode === 'worker') {
      // kanwy nakładek gry (pierścień) nad obrazem workera — ukryte (HUD gry nie należy do sceny strefy)
      await ev(`(() => { const st = document.createElement('style'); st.id = 'strefa-hud'; st.textContent = '#game-root canvas:not(#rw-3d) { visibility: hidden !important; }'; document.head.appendChild(st); return true; })()`);
    }
    await ev('window.__strefa.runFrames(2, 60)');
    // wypieki: off — stan obrazu strony; worker — wpis workera w dzienniku
    if (mode === 'off') {
      r.wypieki = await ev('window.__strefa.waitBakes()');
    } else {
      let st = null;
      for (let i = 0; i < 240 && !(st && st.texturesReady && st.warmDone); i++) {
        await ev('window.__strefa.waitBakes()');
        await ev('window.__strefa.runFrames(1, 60)');
        await sleep(250);
        const line = [...workerLogs].reverse().find((l) => l.includes('[strefa-stats]'));
        if (line) { try { st = JSON.parse(line.slice(line.indexOf('{'))); } catch { /* */ } }
      }
      r.wypieki = st;
    }
    r.sylwetki = await ev('window.__strefa.waitShips()');
    await ev('window.__strefa.runFrames(4, 60)');
    const shot = async (name, frames) => {
      await strazMeczu();
      const st = await ev(`window.__strefa.runFrames(${frames}, 60)`);
      const f = await shotPng(cdp, join(dir, `${name}.png`));
      r.zrzuty[name] = { plik: f, zoom: st.zoom, ship: st.ship, zone: st.zone, flot: st.fleetsVisible };
      console.log(mode, 'zrzut', name.padEnd(20), JSON.stringify({ zoom: st.zoom, zone: st.zone, flot: st.fleetsVisible }));
      return st;
    };
    r.sceny = await scenes(ev, '__strefa', shot);
    // czas klatki sceny strefy (zegar rzeczywisty harnessu; 60 klatek po jednej, każda z rysunkiem)
    r.czasKlatki = await ev(`(async () => {
      const H = window.__harness, D = window.__strefa;
      const ms = [];
      for (let i = 0; i < 60; i++) { const t0 = H.realNow(); await D.runFrames(1, 60); ms.push(H.realNow() - t0); }
      ms.sort((a, b) => a - b);
      const host = window.RenderWorkerHost;
      let ret = null;
      if (host) {
        host.readStats();
        const { RET_F64 } = await import('/src/render/returnLayout.js');
        ret = {}; for (const k of ['CPU_FRAME_MS', 'CPU_RENDER_MS', 'GPU_FRAME_MS', 'GPU_COMPUTE_MS', 'GPU_QUEUE_MS']) if (k in RET_F64) ret[k] = +Number(host.stats[RET_F64[k]]).toFixed(3);
      }
      return { klatkaStronyMs: { p50: +ms[30].toFixed(2), p90: +ms[54].toFixed(2), maks: +ms[59].toFixed(2) },
        core3dStrony: window.RenderWorkerHost ? null : { gpuFrameMs: +Number(window.Core3D.gpuFrameMs || 0).toFixed(3), strefaMs: window.Core3D.lastFramePerf?.renderTotalMs },
        worker: ret, widok: D.stats().view };
    })()`);
    r.syncStrefa = { strona: (await syncPage()).slice(r.syncPrzed.strona), worker: syncWorker().slice(r.syncPrzed.worker) };
    r.budowyStrefa = await ev(`(window.__harness?.pipes?.list || []).slice(${pipe0}).filter((p) => p.budowa).map((p) => p.nazwa + ' ' + p.ms + ' ms').slice(0, 40)`);
    r.dziennikWorkeraStrefa = workerLogs.slice(wl0).filter((l) => /strefa|Strefa|zone/i.test(l)).slice(0, 20);
    // powrót do układu: strefa wyłączona, gra rysuje Słońce dalej
    await ev('(() => { window.__strefa.stop(); document.getElementById("strefa-hud")?.remove(); return true; })()');
    await ev('window.__harness.hold(false)');
    await ev('window.__harness.frames(40)');
    await ev('window.__harness.hold(true)');
    await shotPng(cdp, join(dir, '20-powrot-uklad.png'));
    r.zrzuty['20-powrot-uklad'] = { plik: join(dir, '20-powrot-uklad.png') };
    await ev('window.__harness.frames(4)');
    await sleep(1000);
    r.syncStrona = await syncPage();
    r.syncWorker = syncWorker();
    r.bledy = logs.errors().slice(err0).filter((l) => !IGNORE.test(l)).slice(0, 20);
    r.bledyWorkera = workerLogs.filter((l) => /^\[(error|exception)\]/.test(l) && !IGNORE.test(l)).slice(0, 20);
    r.warmupCiezkie = await ev('(window.Core3D?.warmup?.stats?.ciezkie || []).filter((c) => /strefa/.test(c.nazwa)).slice(0, 8)');
  } catch (e) {
    r.blad = String(e?.stack || e);
    if (e && e.mecz) r.mecz = true;
    console.log(mode, 'BŁĄD', r.blad);
  } finally {
    writeFileSync(join(dir, 'worker.log'), workerLogs.join('\n'));
    await page.chrome.close();
    await page.server.close();
  }
  return r;
}

// ── demo (te same sceny; nakładka 2D i HUD ukryte) ────────────────────────────────────────────────────────────
async function runDemo(idx) {
  const r = { zrzuty: {} };
  const dir = join(out, 'demo');
  mkdirSync(dir, { recursive: true });
  const { server, base } = await startVite(Number(args.port || 5491) + idx);
  const chrome = await startChrome({ width: W, height: H });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (e, t = 240000) => evaluate(cdp, e, t);
  try {
    await cdp.send('Page.navigate', { url: `${base}/dema/mapa-gwiezdna.html?test=1&seed=1` });
    if (!await waitFor(cdp, '!!(window.__mapa && (window.__mapa.ready || window.__mapa.error))', 240000, 400)) throw new Error('demo nie wstało');
    await ev(`(() => { const st = document.createElement('style'); st.textContent = '#hud, body > *:not(#root) { visibility: hidden !important; }'; document.head.appendChild(st); return true; })()`);
    r.wypieki = await ev('window.__mapa.waitBakes()');
    await ev('window.__mapa.waitShips()');
    const shot = async (name, frames) => {
      const st = await ev(`window.__mapa.runFrames(${frames}, 60)`);
      r.zrzuty[name] = { plik: await shotPng(cdp, join(dir, `${name}.png`)), zoom: st.zoom };
      return st;
    };
    await scenes(ev, '__mapa', shot);
    r.bledy = logs.errors().filter((l) => !IGNORE.test(l)).slice(0, 10);
  } catch (e) {
    r.blad = String(e?.stack || e);
  } finally {
    await chrome.close();
    await server.close();
  }
  return r;
}

function compare(fa, fb) {
  if (!existsSync(fa) || !existsSync(fb)) return null;
  const a = readPng(fa);
  const b = readPng(fb);
  if (a.width !== b.width || a.height !== b.height) return { rozmiar: [a.width, a.height, b.width, b.height] };
  const n = a.width * a.height;
  let sum = 0; let la = 0; let lb = 0; let d32 = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const dr = Math.abs(a.data[o] - b.data[o]), dg = Math.abs(a.data[o + 1] - b.data[o + 1]), db = Math.abs(a.data[o + 2] - b.data[o + 2]);
    sum += (dr + dg + db) / 3;
    if (Math.max(dr, dg, db) > 32) d32++;
    la += (a.data[o] + a.data[o + 1] + a.data[o + 2]) / 3;
    lb += (b.data[o] + b.data[o + 1] + b.data[o + 2]) / 3;
  }
  return { srednia: +(sum / n).toFixed(3), roznePct32: +(100 * d32 / n).toFixed(3), jasnoscA: +(la / n).toFixed(2), jasnoscB: +(lb / n).toFixed(2) };
}

// ── pomiar kosztu (SPEC § „Pomiar kosztu”) ─────────────────────────────────────────────────────────────────────
function gpuDedicatedMB(pid) {
  const cmd = `(Get-Counter '\\GPU Process Memory(pid_${pid}*)\\Dedicated Usage' -ErrorAction SilentlyContinue).CounterSamples | Measure-Object -Property CookedValue -Sum | ForEach-Object { $_.Sum }`;
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, timeout: 60000 }, (err, stdout) => {
    const v = Number(String(stdout || '').trim());
    ok(Number.isFinite(v) ? +(v / 1048576).toFixed(1) : null);
  }));
}
async function heaps(page) {
  const outH = {};
  const main = await page.cdp.send('Runtime.getHeapUsage').catch(() => null);
  if (main) outH.strona = +(main.usedSize / 1048576).toFixed(1);
  for (const s of page.sessions) {
    const h = await page.sendS('Runtime.getHeapUsage', {}, s.sessionId);
    if (h) outH[`${s.type}:${String(s.url || '').split('/').pop().slice(0, 40)}`] = +(h.usedSize / 1048576).toFixed(1);
  }
  return outH;
}
// proces GPU NASZEJ przeglądarki: chrome.exe z --type=gpu-process, którego rodzic to Chrome uruchomiony przez ten proces
function gpuPid() {
  const cmd = `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.ParentProcessId)|$($_.CommandLine)" }`;
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { maxBuffer: 64 << 20, windowsHide: true, timeout: 30000 }, (err, stdout) => {
    const rows = String(stdout || '').split(/\r?\n/).map((l) => l.split('|')).filter((p) => p.length >= 3).map((p) => ({ pid: Number(p[0]), ppid: Number(p[1]), c: p.slice(2).join('|') }));
    const mine = new Set(rows.filter((r) => r.ppid === process.pid).map((r) => r.pid));
    const gpu = rows.find((r) => mine.has(r.ppid) && /--type=gpu-process/.test(r.c));
    ok(gpu ? gpu.pid : null);
  }));
}
// POMIAR A/B (SPEC § „Pomiar kosztu”, wypiek naraz na ekranie ładowania): na układ i powtórzenie dwa przebiegi —
// „bez” (`?strefaObraz=0` — bez obrazu strefy) i „z” (domyślny: obraz strefy z rozgrzewką i wypiekiem pod kurtyną
// ładowania) — tryb worker, każdy w świeżej przeglądarce: czas od kliknięcia „Start” do pierwszej klatki gry (kurtyna
// zeszła), gotowość obrazu strefy przy starcie (RET_FLAG.ZONE_READY), wypiek planet generatora (wpis workera i jego
// chwila względem startu), w pierwszym powtórzeniu pamięć procesu GPU i sterty po starcie; w „z” — także po
// włączeniu strefy sterownikiem dev. Mediana startu z `--start` powtórzeń (domyślnie 3).
// PAMIĘĆ SERIAMI (`--pamiec N` — N przebiegów na wariant): tryb worker, świeża przeglądarka na przebieg, „bez”
// (`?strefaObraz=0`) i „z”; po starcie gry 6 s ciszy, potem 5 próbek pamięci procesu GPU co 3 s (mediana, rozrzut);
// w „z” — po włączeniu strefy sterownikiem dev i 30 klatkach strefy drugie 5 próbek; sterty strony i workerów raz.
async function runPamiec(idx) {
  const res = { przebiegi: [], podsumowanie: {} };
  const systems = String(args.uklady || 'sol,tau-ceti').split(',').filter(Boolean);
  const reps = Math.max(1, Number(args.pamiec || 2));
  const RUN = "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 0";
  const series = async (pid, n = 5) => {
    const v = [];
    for (let i = 0; i < n; i++) { const mb = await gpuDedicatedMB(pid); if (mb != null) v.push(mb); await sleep(3000); }
    v.sort((a, b) => a - b);
    return { mediana: v.length ? v[v.length >> 1] : null, min: v[0] ?? null, maks: v[v.length - 1] ?? null, probki: v };
  };
  let port = Number(args.port || 5491) + idx;
  for (const sys of systems) {
    for (let k = 0; k < reps; k++) {
      for (const wariant of (k % 2 ? ['z', 'bez'] : ['bez', 'z'])) {
        const r = { uklad: sys, wariant, powtorzenie: k };
        const page = await openPage(port++);
        const ev = (e, t = 600000) => evaluate(page.cdp, e, t);
        try {
          await strazMeczu(true);
          await page.cdp.send('Page.navigate', { url: `${page.base}/index.html?dev=1&renderWorker=1&uklad=${encodeURIComponent(sys)}${wariant === 'bez' ? '&strefaObraz=0' : ''}${QUERY}` });
          if (!await waitFor(page.cdp, READY, 240000, 400)) throw new Error('gra nie wstała');
          await waitFor(page.cdp, MENU, 240000, 500);
          await sleep(1500);
          await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
          await sleep(700);
          await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
          if (!await waitFor(page.cdp, RUN, 300000, 100)) throw new Error('gra nie ruszyła');
          await sleep(6000);
          const pid = await gpuPid();
          r.gpuPid = pid;
          r.poStarcie = await series(pid);
          r.sterty = await heaps(page);
          if (wariant === 'z') {
            await ev('window.__harness.hold(true)');
            await ev(`import('/src/3d/sector/zoneViewDev.js').then((m) => m.default.start())`);
            for (let q = 0; q < 30; q++) { await ev('window.__strefa.runFrames(1, 60)'); await sleep(50); }
            await sleep(3000);
            r.wStrefie = await series(pid);
            r.stertyStrefa = await heaps(page);
            await ev('(() => { window.__strefa.stop(); return true; })()');
            await ev('window.__harness.hold(false)');
          }
          r.bledy = page.logs.errors().filter((l) => !IGNORE.test(l)).slice(0, 5);
          console.log('pamiec', sys, wariant, k, JSON.stringify({ poStarcie: r.poStarcie, wStrefie: r.wStrefie }));
        } catch (e) {
          r.blad = String(e?.stack || e);
          console.log('pamiec', sys, wariant, 'BŁĄD', r.blad);
          if (e && e.mecz) { res.przebiegi.push(r); return res; }
        } finally {
          await page.chrome.close();
          await page.server.close();
        }
        res.przebiegi.push(r);
      }
    }
    const med = (arr) => { const v = arr.filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };
    const pick = (w, key) => res.przebiegi.filter((x) => x.uklad === sys && x.wariant === w && x[key]).map((x) => x[key].mediana);
    const bez = med(pick('bez', 'poStarcie'));
    const z = med(pick('z', 'poStarcie'));
    const strefa = med(pick('z', 'wStrefie'));
    res.podsumowanie[sys] = { bez, z, wStrefie: strefa, narzutStartMB: z != null && bez != null ? +(z - bez).toFixed(1) : null, narzutStrefaMB: strefa != null && bez != null ? +(strefa - bez).toFixed(1) : null,
      przebiegiBez: pick('bez', 'poStarcie'), przebiegiZ: pick('z', 'poStarcie'), przebiegiStrefa: pick('z', 'wStrefie') };
    console.log('pamiec podsumowanie', sys, JSON.stringify(res.podsumowanie[sys]));
  }
  return res;
}

// GOTOWOŚĆ OBRAZU STREFY (`--gotowosc 1`, zgłoszenie 1A 2026-11-25): na układ i tryb renderu dwa przebiegi w świeżej
// przeglądarce — (a) czas od pierwszej klatki gry do `ZoneView.ready` (off) / `RenderWorkerHost.zoneReady()` (worker),
// ma być 0; (b) włączenie strefy sterownikiem dev 1 s po pierwszej klatce i czekanie na gotowość (jak faza `hold` wylotu).
async function runGotowosc(idx) {
  const res = [];
  const systems = String(args.uklady || 'sol,alfa-centauri').split(',').filter(Boolean);
  const modes = String(args.trybyGotowosci || 'off,worker').split(',').filter(Boolean);
  const RUN = "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 0";
  const READY_EXPR = `(() => { const Z = window.__zoneViewMod && window.__zoneViewMod.ZoneView; const h = window.RenderWorkerHost;
    return h ? !!(h.zoneReady && h.zoneReady()) : !!(Z && Z.ready); })()`;
  let port = Number(args.port || 5491) + idx;
  for (const sys of systems) {
    for (const mode of modes) {
      for (const proba of ['start', 'wylot1s']) {
        const r = { uklad: sys, tryb: mode, proba };
        const page = await openPage(port++);
        const ev = (e, t = 600000) => evaluate(page.cdp, e, t);
        try {
          await strazMeczu(true);
          await page.cdp.send('Page.navigate', { url: `${page.base}/index.html?dev=1&renderWorker=${mode === 'worker' ? 1 : 0}&uklad=${encodeURIComponent(sys)}${QUERY}` });
          if (!await waitFor(page.cdp, READY, 240000, 400)) throw new Error('gra nie wstała');
          await waitFor(page.cdp, MENU, 240000, 500);
          // moduł ZoneView strony (ten sam, który wczytał klej przez import.meta.glob)
          await ev(`import('/src/3d/sector/zoneView.js').then((m) => { window.__zoneViewMod = m; return true; })`);
          await sleep(1000);
          await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
          await sleep(700);
          await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
          if (!await waitFor(page.cdp, RUN, 300000, 25)) throw new Error('gra nie ruszyła');
          const t0 = Date.now();
          r.gotowaPrzyPierwszejKlatce = await ev(READY_EXPR);
          if (proba === 'start') {
            let ms = 0;
            while (!(await ev(READY_EXPR)) && Date.now() - t0 < 20000) await sleep(25);
            ms = Date.now() - t0;
            r.msDoGotowosci = r.gotowaPrzyPierwszejKlatce ? 0 : ms;
          } else {
            while (Date.now() - t0 < 1000) await sleep(25);
            const t1 = Date.now();
            await ev('window.__harness.hold(true)');
            await ev(`import('/src/3d/sector/zoneViewDev.js').then((m) => m.default.start())`);
            // tryb worker: gotowość przychodzi kanałem zwrotnym po stronach — klatki strefy w pętli
            let ok = false;
            for (let i = 0; i < 400 && !ok; i++) { await ev('window.__strefa.runFrames(1, 60)'); ok = await ev(READY_EXPR); }
            r.wylot1sCzekanieMs = Date.now() - t1;
            r.wylot1sGotowa = ok;
            await ev('(() => { window.__strefa.stop(); return true; })()');
          }
          r.bledy = page.logs.errors().filter((l) => !IGNORE.test(l)).slice(0, 5);
          console.log('gotowosc', sys, mode, proba, JSON.stringify({ przyPierwszej: r.gotowaPrzyPierwszejKlatce, ms: r.msDoGotowosci, wylot: r.wylot1sCzekanieMs, bledy: r.bledy.length }));
        } catch (e) {
          r.blad = String(e?.stack || e);
          console.log('gotowosc', sys, mode, proba, 'BŁĄD', r.blad);
          if (e && e.mecz) { res.push(r); return res; }
        } finally {
          await page.chrome.close();
          await page.server.close();
        }
        res.push(r);
      }
    }
  }
  return res;
}

async function runPomiar(idx) {
  const res = { przebiegi: [], mediany: {} };
  const systems = String(args.uklady || 'sol,tau-ceti').split(',').filter(Boolean);
  const reps = Math.max(1, Number(args.start || 3));
  const RUN = "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 0";
  let port = Number(args.port || 5491) + idx;
  for (const sys of systems) {
    for (let k = 0; k < reps; k++) {
      for (const wariant of (k % 2 ? ['z', 'bez'] : ['bez', 'z'])) {
        const r = { uklad: sys, wariant, powtorzenie: k };
        const page = await openPage(port++);
        const ev = (e, t = 600000) => evaluate(page.cdp, e, t);
        try {
          await strazMeczu(true);
          const t0 = Date.now();
          await page.cdp.send('Page.navigate', { url: `${page.base}/index.html?dev=1&renderWorker=1&uklad=${encodeURIComponent(sys)}${wariant === 'bez' ? '&strefaObraz=0' : ''}${QUERY}` });
          if (!await waitFor(page.cdp, READY, 240000, 400)) throw new Error('gra nie wstała');
          await waitFor(page.cdp, MENU, 240000, 500);
          await sleep(1500);
          r.menuMs = Date.now() - t0;
          await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
          await sleep(700);
          const tClick = Date.now();
          await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
          if (!await waitFor(page.cdp, RUN, 300000, 40)) throw new Error('gra nie ruszyła');
          r.startMs = Date.now() - tClick;
          r.strefaGotowaPrzyStarcie = await ev('!!(window.RenderWorkerHost && window.RenderWorkerHost.zoneReady && window.RenderWorkerHost.zoneReady())');
          await sleep(2500);
          r.strefaGotowaPo25s = await ev('!!(window.RenderWorkerHost && window.RenderWorkerHost.zoneReady && window.RenderWorkerHost.zoneReady())');
          const pl = page.workerLogT.find((x) => x.l.includes('[planety generatora]'));
          if (pl) {
            const m = /razem (\d+) ms/.exec(pl.l);
            r.planety = { razemMs: m ? Number(m[1]) : null, poKliknieciuMs: pl.t - tClick, przedStartem: pl.t - tClick <= r.startMs };
          }
          r.przygotowanie = page.workerLogT.filter((x) => /przygotowanie|flush/.test(x.l) && x.t >= tClick).map((x) => `${x.t - tClick} ms: ${x.l.slice(0, 160)}`).slice(0, 6);
          if (k === 0) {
            await ev('window.__harness.frames(60)');
            await sleep(3000);
            const pid = await gpuPid();
            r.pamiec = { gpuMB: pid ? await gpuDedicatedMB(pid) : null, sterty: await heaps(page) };
            if (wariant === 'z') {
              await ev('window.__harness.hold(true)');
              await ev(`import('/src/3d/sector/zoneViewDev.js').then((m) => m.default.start())`);
              for (let q = 0; q < 30; q++) { await ev('window.__strefa.runFrames(1, 60)'); await sleep(100); }
              await sleep(2000);
              r.pamiecStrefa = { gpuMB: pid ? await gpuDedicatedMB(pid) : null, sterty: await heaps(page) };
              const f = join(out, `pomiar-${sys}-strefa.png`);
              await shotPng(page.cdp, f);
              r.zrzut = f;
              await ev('(() => { window.__strefa.stop(); return true; })()');
              await ev('window.__harness.hold(false)');
            }
          }
          r.bledy = page.logs.errors().filter((l) => !IGNORE.test(l)).slice(0, 10);
          r.bledyWorkera = page.workerLogs.filter((l) => /^\[(error|exception)\]/.test(l) && !IGNORE.test(l)).slice(0, 10);
          r.syncWorker = page.workerLogs.filter((l) => l.includes('pipeline sync')).map((l) => l.replace(/^.*pipeline sync #\d+ k=\d+: /, '')).slice(0, 10);
          console.log('pomiar', sys, wariant, k, JSON.stringify({ start: r.startMs, gotowa: r.strefaGotowaPrzyStarcie, planety: r.planety, gpuMB: r.pamiec?.gpuMB, strefaMB: r.pamiecStrefa?.gpuMB, sync: r.syncWorker.length }));
        } catch (e) {
          r.blad = String(e?.stack || e);
          console.log('pomiar', sys, wariant, 'BŁĄD', r.blad);
          if (e && e.mecz) { res.przebiegi.push(r); return res; }
        } finally {
          await page.chrome.close();
          await page.server.close();
        }
        res.przebiegi.push(r);
      }
    }
    const med = (w) => {
      const v = res.przebiegi.filter((x) => x.uklad === sys && x.wariant === w && Number.isFinite(x.startMs)).map((x) => x.startMs).sort((a, b) => a - b);
      return v.length ? v[v.length >> 1] : null;
    };
    res.mediany[sys] = { bez: med('bez'), z: med('z'), narzutMs: med('z') != null && med('bez') != null ? med('z') - med('bez') : null };
    console.log('mediana startu', sys, JSON.stringify(res.mediany[sys]));
  }
  return res;
}

// ── przebieg ───────────────────────────────────────────────────────────────────────────────────────────────
report.cisza = await czekajNaCisze();
console.log('cisza:', JSON.stringify(report.cisza));
if (report.cisza.zajete) { console.error('maszyna zajęta przez inne harnessy — koniec bez przebiegu'); process.exit(3); }
let failed = false;
let idx = 0;
for (const mode of tryby) {
  if (await meczTrwa()) { console.error('mecz użytkownika w toku — koniec'); process.exit(4); }
  const r = await runMode(mode, idx++);
  if (r.mecz) { report.tryby[mode] = r; writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 2)); process.exit(4); }
  report.tryby[mode] = r;
  if (r.blad || r.bledy.length || r.bledyWorkera.length || (r.syncStrona || []).length || (r.syncWorker || []).length) failed = true;
  writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 2) + '\n');
}
if (args.demo === '1') {
  report.demo = await runDemo(idx++);
  for (const mode of tryby) {
    const z = report.tryby[mode]?.zrzuty || {};
    const cmp = {};
    for (const name of Object.keys(report.demo.zrzuty)) if (z[name]) cmp[name] = compare(report.demo.zrzuty[name].plik, z[name].plik);
    report.porownanie[`demo-${mode}`] = cmp;
  }
  if (report.tryby.off && report.tryby.worker) {
    const cmp = {};
    for (const name of Object.keys(report.tryby.off.zrzuty)) if (report.tryby.worker.zrzuty[name]) cmp[name] = compare(report.tryby.off.zrzuty[name].plik, report.tryby.worker.zrzuty[name].plik);
    report.porownanie['off-worker'] = cmp;
  }
}
if (args.pomiar === '1') report.pomiar = await runPomiar(idx + 2);
if (Number(args.pamiec) > 0) report.pamiec = await runPamiec(idx + 40);
if (args.gotowosc === '1') report.gotowosc = await runGotowosc(idx + 80);
writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 2) + '\n');
for (const [mode, r] of Object.entries(report.tryby)) {
  console.log(`${mode}: zrzuty ${Object.keys(r.zrzuty).length}, błędy ${r.bledy.length}/${r.bledyWorkera.length}, sync strona ${(r.syncStrona || []).length} worker ${(r.syncWorker || []).length}, czas ${JSON.stringify(r.czasKlatki?.klatkaStronyMs)}${r.blad ? ' BŁĄD' : ''}`);
}
console.log('wynik:', join(out, 'wynik.json'));
process.exit(failed ? 1 : 0);
