// PODRÓŻ MIĘDZY UKŁADAMI W PRAWDZIWEJ GRZE (etap 1A strefy międzygwiezdnej, 2026-11-24; reguła `strefa-w-grze`,
// docs/PLAN-mapa-gwiezdna.md § „SPEC wdrożenia w grze”, „Sprawdzenie całości”). Na tryb renderu (domyślnie oba po
// kolei: worker, off) świeża przeglądarka i serwer Vite:
//   1. Słońce (`?uklad=sol`), „Nowa gra” (bez kampanii), Atlas w punkcie skoku NE (róg świata) — znaczniki w HUD-zie,
//      CIC i na radarze, podgląd mapy gwiezdnej (P3, klawisz mapy), „WYZNACZ KURS” do Alfa Centauri;
//   2. wylot rogiem (P1, bez przeładowania — znacznik strony przeżywa) → tryb strefy, lot autopilotem do celu trasy;
//   3. F5 w strefie: zapis → strona bez `?uklad=` (układ z zapisu) → „Wczytaj” → tryb strefy od startu w tym samym
//      miejscu (położenie, paliwo, zegar, floty);
//   4. przylot do innego układu (P2b): punkt skoku Alfa Centauri → skok → przeładowanie `?uklad=alfa-centauri&
//      wczytaj=1&przejscie=arrive` → Atlas w rogu wejścia, kurs na gwiazdę, pełny bak, układ odwiedzony;
//   5. F5 w układzie: zapis → strona bez `?uklad=` → „Wczytaj” → ten sam układ i miejsce;
//   6. powrót do strefy (P1) i do układu strony bez przeładowania (P2a);
//   7. strona pustki (`?strefa=1`) z zapisem w strefie — „Wczytaj”, tryb strefy.
// Warunki: 0 błędów konsoli strony i workera, 0 pipeline'ów synchronicznych (dziennik workera `[render.worker]
// pipeline sync`, `__harness.pipes` strony). Zrzuty: <out>/<tag>/<tryb>__<krok>.png, wynik: <out>/<tag>/wynik.json.
// Kroki gry tylko przez `__harness.step()` (zegar harnessu). Strażnik ciszy: start, gdy żaden inny harness
// (`node scripts/….mjs`, Chrome z portem debugowania) nie działa przez `--cisza` s (domyślnie 20; 0 — bez czekania).
//
// GRA UŻYTKOWNIKA (decyzja 2026-11-24): mecz LoL (`League of Legends.exe`) albo `rs2client.exe` — przebieg nie rusza,
// a w trakcie (sprawdzenie co 15 s) jest przerywany (kod 4); sam klient LoL nie blokuje. Domyślnie limit klatek gry 60
// (`?limitKlatek=60`, `--limit 0` — bez) i Chrome z taktem monitora (`HULLFALL_HARNESS_TAKT=1`); zegar harnessu
// (`__harness.step`) omija limit.
//
// LIMITY CZASU (2026-11-24 — przebieg wisiał godzinę na stronie, która przestała odpowiadać na CDP przy zerowym
// procesorze): każde wołanie CDP ma limit po stronie node (`Runtime.evaluate` z `timeout` pilnuje tylko renderer —
// zawieszony renderer nie odpowiada wcale), każdy krok — `--limitKroku` s (domyślnie 90; wczytanie strony 240), cały
// przebieg jednego trybu — `--limitPrzebiegu` min (domyślnie 12). Po limicie: zrzut (jeśli strona odpowie), stan
// `ZoneDev.stats()`, raport częściowy z nazwą kroku, zamknięcie Chrome i kod wyjścia 1 — maszyna wolna dla innych.
//
//   node scripts/webgpu/podroz-gra.mjs [--tryby worker,off] [--tag nazwa] [--out .tmp/podroz] [--port 5491]
//        [--cel alfa-centauri] [--cisza 20] [--limit 60] [--limitKroku 90] [--limitPrzebiegu 12]
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';

const args = parseArgs();
const modes = String(args.tryby || 'worker,off').split(',').map((s) => s.trim()).filter(Boolean);
const tag = String(args.tag || 'podroz');
const out = resolve(repo, args.out || '.tmp/podroz', tag);
const TARGET = String(args.cel || 'alfa-centauri');
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
const IGNORE = /favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/;
const CISZA = Number(args.cisza ?? 20);
const LIMIT = Number(args.limit ?? 60);
const STEP_LIMIT = Math.max(10, Number(args.limitKroku ?? 90)) * 1000;
const LOAD_LIMIT = Math.max(STEP_LIMIT, 240000);
const RUN_LIMIT = Math.max(1, Number(args.limitPrzebiegu ?? 12)) * 60000;
let abortCurrent = null;   // przerwanie bieżącego trybu (limit, mecz) — odrzuca czekające wołania CDP
if (process.env.HULLFALL_HARNESS_TAKT === undefined) process.env.HULLFALL_HARNESS_TAKT = '1';

// ── mecz użytkownika (League of Legends.exe, rs2client.exe) — przebieg nie rusza albo przerywa się ─────────────
function meczTrwa() {
  return new Promise((ok) => execFile('tasklist', [], { windowsHide: true, timeout: 20000, maxBuffer: 16 << 20 }, (err, stdout) => {
    ok(/League of Legends\.exe|rs2client\.exe/i.test(String(stdout || '')));
  }));
}
let meczPrzerwal = false;
/** Zawieszony Chrome (zamknięcie nie wraca): zabicie drzewa Chrome — potomków tego procesu. */
function killMyChrome() {
  const cmd = `Get-CimInstance Win32_Process -Filter "ParentProcessId=${process.pid} AND Name='chrome.exe'" | ForEach-Object { $_.ProcessId }`;
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, timeout: 20000 }, (err, stdout) => {
    const pids = String(stdout || '').split(/\s+/).map((x) => Number(x)).filter((x) => x > 0);
    if (!pids.length) { ok(0); return; }
    execFile('taskkill', ['/T', '/F', ...pids.flatMap((pid) => ['/PID', String(pid)])], { windowsHide: true, timeout: 20000 }, () => ok(pids.length));
  }));
}
let biezacaStrona = null;

// ── strażnik ciszy (reguła wspólna sesji strefy, 2026-11-24) ───────────────────────────────────────────────────
// (1) maszyna ZAJĘTA tylko wtedy, gdy działa cudzy Chrome / Electron z `--remote-debugging-port` (nie potomek tego
// procesu) — czekamy do jego końca; (2) cudzy harness, który tylko czeka (`node scripts/webgpu/….mjs` bez własnego
// Chrome), ma pierwszeństwo wyłącznie, gdy jest STARSZY od tego procesu (czas startu), i najwyżej przez 60 s;
// (3) mecz użytkownika — osobny strażnik (wyżej), przed wszystkim.
function procesy() {
  const cmd = `Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='chrome.exe' OR Name='electron.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.ParentProcessId)|$($_.Name)|$(if ($_.CreationDate) { $_.CreationDate.ToUniversalTime().ToString('o') } else { '' })|$($_.CommandLine)" }`;
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { maxBuffer: 64 << 20, windowsHide: true, timeout: 30000 }, (err, stdout) => {
    const all = [];
    for (const line of String(stdout || '').split(/\r?\n/)) {
      const p = line.split('|');
      if (p.length < 5) continue;
      all.push({ pid: Number(p[0]), ppid: Number(p[1]), name: p[2].toLowerCase(), start: Date.parse(p[3]) || 0, c: p.slice(4).join('|') });
    }
    ok(all);
  }));
}
async function obceProcesy() {
  const all = await procesy();
  const parent = new Map(all.map((p) => [p.pid, p.ppid]));
  const ancestorOf = (pid, anc) => { for (let i = 0; i < 6 && pid; i++) { if (pid === anc) return true; pid = parent.get(pid); } return false; };
  const me = all.find((p) => p.pid === process.pid);
  const myStart = me?.start || Date.now();
  const chromes = all.filter((p) => p.name !== 'node.exe' && /--remote-debugging-port=\d+/.test(p.c) && !ancestorOf(p.pid, process.pid));
  const harnesses = all.filter((p) => p.name === 'node.exe' && p.pid !== process.pid && !ancestorOf(p.pid, process.pid)
    && /scripts[\\/]webgpu[\\/][^"'\s]*\.mjs/i.test(p.c));
  // harness z własnym Chrome to „zajęte” (Chrome wyżej); czekający bez Chrome — pierwszeństwo tylko starszy
  const waitingOlder = harnesses.filter((h) => !chromes.some((c) => ancestorOf(c.pid, h.pid)) && h.start > 0 && h.start < myStart);
  return {
    busy: chromes.map((p) => ({ pid: p.pid, cmd: p.c.slice(0, 160) })),
    older: waitingOlder.map((p) => ({ pid: p.pid, cmd: p.c.slice(0, 160) }))
  };
}
async function czekajNaCisze() {
  if (!(CISZA > 0)) return { pominieta: true };
  const t0 = Date.now();
  let quietFrom = Date.now();
  let olderSince = 0;
  for (;;) {
    const { busy, older } = await obceProcesy();
    if (busy.length) {
      console.log(`cisza: zajęte — cudzy Chrome (${busy.length}): ${busy.slice(0, 2).map((o) => o.cmd.slice(0, 100)).join(' | ')}`);
      if (Date.now() - t0 > 1800 * 1000) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: true };
      await sleep(15000);
      quietFrom = Date.now();
      continue;
    }
    if (older.length) {
      if (!olderSince) olderSince = Date.now();
      if (Date.now() - olderSince < 60000) {
        console.log(`cisza: starszy czekający harness ma pierwszeństwo (do 60 s): ${older[0].cmd.slice(0, 100)}`);
        await sleep(5000);
        quietFrom = Date.now();
        continue;
      }
    }
    if (Date.now() - quietFrom >= CISZA * 1000 || (olderSince && Date.now() - olderSince >= 60000)) {
      return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: false, pierwszenstwo_s: olderSince ? Math.round((Date.now() - olderSince) / 1000) : 0 };
    }
    await sleep(5000);
  }
}

async function openPage(port) {
  const { server, base } = await startVite(port);
  const chrome = await startChrome({ width: 1600, height: 900 });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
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
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4243};\n${INJECT}` });
  return { server, base, chrome, cdp, logs, workerLogs };
}

const READY = '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene && window.PlayerSave && window.ZoneDev)';
const MENU = 'document.readyState === "complete" && (!window.__menuBackdrop || !!window.__menuBackdrop.ready || !!window.RenderWorkerHost)';
// gra ruszyła: kurtyna zjechała i harness liczy klatki pętli gry (w trybie strefy `__frameId` stoi — świat zamrożony)
// (klatki menu się nie liczą: `__frameId` rośnie w klatkach świata, `ZoneDev.frames` — w klatkach pętli gry w strefie)
const RUNNING = "document.getElementById('loading')?.classList.contains('hidden') && !!window.ZoneMode && ((window.__frameId || 0) > 30 || (window.ZoneDev.frames || 0) > 30)";

const report = { args, cel: TARGET, tryby: [], cisza: null };
let failed = false;
if (await meczTrwa()) { console.error('trwa mecz użytkownika (League of Legends.exe / rs2client.exe) — koniec bez przebiegu'); process.exit(4); }
const straznikMeczu = setInterval(async () => {
  if (meczPrzerwal || !(await meczTrwa())) return;
  meczPrzerwal = true;
  console.error('ruszył mecz użytkownika — przerywam przebieg');
  abortCurrent?.(new Error('mecz użytkownika'));
}, 15000);
straznikMeczu.unref?.();
report.cisza = await czekajNaCisze();
console.log('cisza:', JSON.stringify(report.cisza));
if (report.cisza.zajete) { console.error('maszyna zajęta przez inne harnessy — koniec bez przebiegu'); process.exit(3); }

for (const [mi, mode] of modes.entries()) {
  if (meczPrzerwal) break;
  const query = (mode === 'off' ? '&renderWorker=0' : '&renderWorker=1') + (LIMIT > 0 ? `&limitKlatek=${LIMIT}` : '');
  const r = { tryb: mode, kroki: [], zrzuty: [], bledy: [] };
  const t0 = Date.now();
  const page = await openPage(Number(args.port || 5491) + mi);
  biezacaStrona = page;
  const { cdp, logs, workerLogs } = page;
  // limity: przerwanie trybu (limit kroku / przebiegu, mecz) odrzuca każde czekające wołanie
  let abortRej = null;
  const abortP = new Promise((_, rej) => { abortRej = rej; });
  abortP.catch(() => {});
  abortCurrent = (err) => abortRej(err);
  const race = (p, ms, what) => {
    let t = null;
    const lim = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`limit ${Math.round(ms / 1000)} s: ${what}`)), ms); });
    return Promise.race([p, lim, abortP]).finally(() => clearTimeout(t));
  };
  let stepName = 'start';
  let stepTimer = null;
  const krok = (name, ms = STEP_LIMIT) => {
    stepName = name;
    clearTimeout(stepTimer);
    stepTimer = setTimeout(() => abortRej(new Error(`limit kroku ${Math.round(ms / 1000)} s: ${name}`)), ms);
    console.log(`  … ${name}`);
  };
  const runTimer = setTimeout(() => abortRej(new Error(`limit przebiegu ${Math.round(RUN_LIMIT / 60000)} min (krok: ${stepName})`)), RUN_LIMIT);
  const ev = (e, t = 120000) => race(evaluate(cdp, e, t), t + 5000, e.slice(0, 70));
  const waitFor = async (_cdp, expr, timeoutMs = 120000, stepMs = 250) => {
    const tw = Date.now();
    while (Date.now() - tw < timeoutMs) {
      try { if (await race(evaluate(cdp, expr, 30000), 35000, expr.slice(0, 60))) return true; } catch (e) { if (/limit|mecz/.test(String(e?.message))) throw e; }
      await race(sleep(stepMs), stepMs + 5000, 'sen');
    }
    return false;
  };
  const shot = async (name) => {
    const { data } = await race(cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }), 15000, `zrzut ${name}`);
    const f = join(out, `${mode}__${name}.png`);
    writeFileSync(f, Buffer.from(data, 'base64'));
    r.zrzuty.push(f);
  };
  const step = (n) => ev(`window.__harness.step(${n | 0}).then(() => true)`);
  const stats = () => ev('window.ZoneDev.stats()');
  const check = (name, ok, info = null) => {
    r.kroki.push({ krok: name, ok: !!ok, info });
    console.log(`  ${ok ? 'OK ' : 'ŹLE'} ${name}${info ? ` — ${JSON.stringify(info).slice(0, 400)}` : ''}`);
    if (!ok) failed = true;
  };
  const syncWorker = () => workerLogs.filter((l) => l.includes('pipeline sync')).map((l) => l.replace(/^.*pipeline sync #\d+ k=\d+: /, ''));
  const syncPage = () => ev(`(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa))()`);
  const errors = () => [
    ...logs.errors().filter((l) => !IGNORE.test(l)),
    ...workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]'))
  ];
  const navigate = async (q) => {
    // znacznik strony: przeżywa przejście bez przeładowania, ginie przy przeładowaniu
    await race(cdp.send('Page.navigate', { url: `${page.base}/index.html?dev=1${q}${query}` }), 30000, 'Page.navigate');
    if (!await waitFor(cdp, READY, 240000, 400)) throw new Error(`strona ${q} nie wstała`);
    await waitFor(cdp, MENU, 240000, 500);
  };
  const waitRunning = async (what) => {
    if (!await waitFor(cdp, RUNNING, 300000, 400)) throw new Error(`${what}: gra nie ruszyła`);
    await ev('window.__harness.hold(true)');
    await step(30);
  };
  const loadFromMenu = async () => {
    await ev('(() => { document.getElementById("btn-load-game").click(); return true; })()');
    await waitRunning('Wczytaj');
  };
  const runUntil = async (expr, maxFrames, chunk = 30) => {
    for (let n = 0; n < maxFrames; n += chunk) {
      if (await ev(expr)) return true;
      await step(chunk);
    }
    return !!(await ev(expr));
  };
  try {
    // 1. Słońce, nowa gra
    krok('1. Słońce: wczytanie strony i nowa gra', LOAD_LIMIT);
    await navigate('&uklad=sol');
    await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
    await sleep(700);
    await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
    await waitRunning('nowa gra');
    r.trybRenderu = await ev('window.RenderWorkerHost ? "worker" : "off"');
    await ev('(() => { window.setFogOfWar?.(false); window.__podrozStrona = "sol-1"; return true; })()');
    const s0 = await stats();
    check('start w Słońcu: tryb układu, stan strefy z rozbiegiem flot', s0 && s0.mode === 'system' && s0.page === 'sol' && s0.fleetsT >= 89, s0);
    // Atlas w punkcie skoku NE
    krok('1. punkt skoku NE, CIC, mapa gwiezdna i kurs');
    const corner = await ev('window.ZoneDev.toCorner(0)');
    await step(40);
    await ev('window.__harness.scene.uploadsIdle && 1');
    await shot('01-punkt-skoku-NE');
    const marks = await ev(`(() => ({
      corner: window.ZoneDev.stats().worldCorner,
      radar: (window.radarFeed?.targets || []).slice(0, window.radarFeed?.count || 0).filter((t) => t.cls === 'JP').map((t) => t.name),
      travel: (window.travelSnapAt?.(${'window.ZoneDev.jumpPoints[0].x'}, ${'window.ZoneDev.jumpPoints[0].y'}, 1000) || null)
    }))()`);
    check('punkt skoku NE: Atlas w strefie punktu, cel TRAVEL TO', marks.corner === 0 && marks.travel?.kind === 'jumpPoint', { corner, marks });
    // CIC z punktami skoku
    await ev(`(() => { const C = window.CICDisplay; C.open(); C.setView({ zoom: 0.00006, panX: window.SUN.x - window.ship.pos.x, panY: window.SUN.y - window.ship.pos.y }); return true; })()`);
    await step(20);
    await shot('02-cic-punkty-skoku');
    await ev('(() => { window.CICDisplay.close(); return true; })()');
    // P3: podgląd mapy gwiezdnej, wybór celu, WYZNACZ KURS
    await ev('window.ZoneDev.map()');
    await step(60);
    const sMap = await stats();
    check('P3: mapa gwiezdna z układu (świat liczy się dalej)', sMap.map === true && sMap.mode === 'system', sMap);
    await ev(`(() => { window.ZoneDev.select(${JSON.stringify(TARGET)}); return window.ZoneMode.plotRoute(); })()`);
    await step(20);
    await shot('03-mapa-gwiezdna-kurs');
    await ev('window.ZoneDev.map()');
    await step(60);
    const sRoute = await stats();
    check('P3: mapa zamknięta, kurs wyznaczony', sRoute.map === false && sRoute.route === TARGET, sRoute);
    await step(10);
    await shot('04-uklad-kurs-na-rog');

    // 2. Wylot P1 (bez przeładowania)
    krok('2. wylot P1 i lot w strefie');
    const dep = await ev('window.ZoneDev.depart(0)');
    const okDep = await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', 240);
    const sZone = await stats();
    check('P1: wylot rogiem NE bez przeładowania → tryb strefy', dep === null && okDep && await ev('window.__podrozStrona === "sol-1"'), { dep, sZone });
    await shot('05-strefa-po-wylocie');
    // lot: autopilot do punktu skoku celu trasy
    const before = await stats();
    await ev('window.ZoneMode.autopilotToRoute()');
    await step(600);
    const after = await stats();
    const flown = Math.hypot(after.ship.x - before.ship.x, after.ship.y - before.ship.y);
    check('lot w strefie: autopilot, paliwo, zegar', flown > 0.5 && after.ship.fuel < before.ship.fuel && after.clock > before.clock + 9, { flown, fuel: [before.ship.fuel, after.ship.fuel] });
    await shot('06-strefa-lot');
    await ev('window.ZoneDev.map()');
    await step(30);
    await shot('07-strefa-mapa');
    await ev('window.ZoneDev.map()');
    await step(10);

    // 3. F5 w strefie
    krok('3. F5 w strefie', LOAD_LIMIT);
    // statek staje przed zapisem (inaczej po wczytaniu leci dalej i porównanie miejsca zależy od liczby klatek)
    await ev('(() => { const sh = window.ZoneDev.state().ship; sh.vx = 0; sh.vy = 0; sh.speed = 0; sh.drive = 0; window.ZoneMode.state.autopilot = null; return true; })()');
    await step(2);
    const savedZ = await ev('(() => { window.PlayerSave.write(); const g = JSON.parse(localStorage.getItem("game")); return { systemId: g.systemId, kind: g.zone?.location?.kind, x: g.zone?.location?.x, y: g.zone?.location?.y, fuel: g.zone?.fuel, clock: g.zone?.clock }; })()');
    workerLogs.length = 0;
    await navigate('');
    const pageZ = await ev('({ uklad: window.CURRENT_SYSTEM_ID, wczytaj: !document.getElementById("btn-load-game").disabled })');
    await loadFromMenu();
    const sZ = await stats();
    check('F5 w strefie: strona układu z zapisu, tryb strefy od startu, to samo miejsce',
      savedZ.kind === 'zone' && pageZ.uklad === savedZ.systemId && pageZ.wczytaj && sZ.mode === 'zone'
      && Math.abs(sZ.ship.x - savedZ.x) < 0.05 && Math.abs(sZ.ship.y - savedZ.y) < 0.05 && Math.abs(sZ.ship.fuel - savedZ.fuel) < 0.5,
      { savedZ, pageZ, ship: sZ.ship });
    await shot('08-strefa-po-F5');

    // 4. Przylot P2b do innego układu (przeładowanie)
    krok('4. przylot P2b z przeładowaniem', LOAD_LIMIT);
    await ev(`window.ZoneDev.toJumpPoint(${JSON.stringify(TARGET)}, 1)`);
    await step(20);
    const sJ = await stats();
    check(`punkt skoku ${TARGET} NW w zasięgu`, sJ.jump && sJ.jump.id === TARGET, sJ.jump);
    workerLogs.length = 0;
    const arr = await ev('window.ZoneDev.arrive()');
    // kroki harnessu bez czekania na wynik — w `hold` przejścia strona się przeładowuje
    await ev('(() => { window.__harness.step(240); return true; })()');
    // przejście fade → hold → zapis i przeładowanie strony
    if (!await waitFor(cdp, `window.CURRENT_SYSTEM_ID === ${JSON.stringify(TARGET)} && ${READY}`, 240000, 400)) throw new Error('przylot: strona celu nie wstała');
    await waitRunning('przylot P2b');
    await step(60);
    const sA = await stats();
    const posA = await ev(`(() => { const s = window.ship, S = window.SUN; const toSun = Math.atan2(S.y - s.pos.y, S.x - s.pos.x);
      return { x: Math.round(s.pos.x - S.x), y: Math.round(s.pos.y - S.y), kurs: +Math.atan2(Math.sin(s.angle - toSun), Math.cos(s.angle - toSun)).toFixed(3),
        lvl: window.ZoneMode.state.exploration.level[window.ZoneMode.sector.indexOf.get(${JSON.stringify(TARGET)})], url: location.search }; })()`);
    check(`P2b: przylot do ${TARGET} z przeładowaniem — róg NW, kurs na gwiazdę, pełny bak, odwiedzony`,
      arr === null && sA.mode === 'system' && sA.page === TARGET && posA.x < 0 && posA.y < 0 && Math.abs(posA.kurs) < 0.6 && sA.ship.fuel >= 99.9 && posA.lvl === 3 && !sA.transition,
      { sA, posA });
    await shot('09-przylot-nowy-uklad');

    // 5. F5 w układzie
    krok('5. F5 w układzie', LOAD_LIMIT);
    await ev('(() => { const s = window.ship; s.pos.x += 4000; s.vel.x = 0; s.vel.y = 0; window.PlayerSave.write(); return true; })()');
    const savedS = await ev('(() => { const g = JSON.parse(localStorage.getItem("game")); return { systemId: g.systemId, kind: g.zone?.location?.kind, corner: g.zone?.location?.corner, x: g.player.x, y: g.player.y }; })()');
    workerLogs.length = 0;
    await navigate('');
    await loadFromMenu();
    const posS = await ev('({ uklad: window.CURRENT_SYSTEM_ID, x: window.ship.pos.x, y: window.ship.pos.y, mode: window.ZoneDev.mode })');
    check('F5 w układzie: ten sam układ i miejsce', savedS.kind === 'system' && posS.uklad === TARGET && posS.mode === 'system' && Math.abs(posS.x - savedS.x) < 60 && Math.abs(posS.y - savedS.y) < 60, { savedS, posS });

    // 6. Powrót do strefy i do układu strony bez przeładowania (P2a)
    krok('6. wylot P1 i powrót P2a');
    await ev('window.__podrozStrona = "cel-1"');
    await ev('window.ZoneDev.toCorner(2)');
    await step(30);
    const dep2 = await ev('window.ZoneDev.depart(2)');
    const ok2 = await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', 240);
    check('P1: wylot z celu rogiem SW', dep2 === null && ok2, await stats());
    await ev(`window.ZoneDev.toJumpPoint(${JSON.stringify(TARGET)}, 2)`);
    await step(20);
    const arr2 = await ev('window.ZoneDev.arrive()');
    const ok3 = await runUntil('window.ZoneDev.mode === "system" && !window.ZoneDev.stats().transition', 240);
    const s3 = await stats();
    check('P2a: powrót do układu strony bez przeładowania (róg SW)', arr2 === null && ok3 && await ev('window.__podrozStrona === "cel-1"') && s3.worldCorner === 2, s3);
    await step(30);
    await shot('10-powrot-do-ukladu-strony');

    // 7. Strona pustki z zapisem w strefie
    krok('7. strona pustki z zapisem w strefie', LOAD_LIMIT);
    await ev('window.ZoneDev.toCorner(2)');
    await step(10);
    await ev('window.ZoneDev.depart(2)');
    await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', 240);
    await ev('(() => { window.PlayerSave.write(); return true; })()');
    workerLogs.length = 0;
    await navigate('&strefa=1');
    const pageV = await ev('({ uklad: window.CURRENT_SYSTEM_ID, voidPage: window.VOID_PAGE, wczytaj: !document.getElementById("btn-load-game").disabled })');
    await loadFromMenu();
    const sV = await stats();
    check('strona pustki: zapis w strefie wczytany, tryb strefy', pageV.voidPage && pageV.wczytaj && sV.mode === 'zone' && sV.voidPage, { pageV, sV });
    await shot('11-strona-pustki');

    krok('koniec: pipeline\'y synchroniczne');
    r.syncWorker = syncWorker();
    r.syncStrona = await syncPage();
  } catch (e) {
    r.blad = String(e?.stack || e);
    r.krok = stepName;
    failed = true;
    // stan i zrzut, jeśli strona jeszcze odpowiada (osobne limity — zawieszony renderer nie odpowie)
    try { r.stanPrzyBledzie = await race(evaluate(cdp, 'window.ZoneDev?.stats?.() || null', 8000), 10000, 'stan'); } catch (e2) { r.stanPrzyBledzie = `brak odpowiedzi strony (${e2?.message || e2})`; }
    try { await race(cdp.send('Page.captureScreenshot', { format: 'png' }).then(({ data }) => { const f = join(out, `${mode}__blad.png`); writeFileSync(f, Buffer.from(data, 'base64')); r.zrzuty.push(f); }), 12000, 'zrzut błędu'); } catch { /* bez zrzutu */ }
  } finally {
    clearTimeout(stepTimer);
    clearTimeout(runTimer);
    abortCurrent = null;
    r.s = Math.round((Date.now() - t0) / 1000);
    r.bledy = errors().slice(0, 16);
    if (r.bledy.length || (r.syncWorker || []).length || (r.syncStrona || []).length) failed = true;
    writeFileSync(join(out, `${mode}.worker.log`), workerLogs.join('\n'));
    writeFileSync(join(out, `${mode}.strona.log`), page.logs.all().join('\n'));
    report.tryby.push(r);
    const ok = r.kroki.filter((k) => k.ok).length;
    console.log(`${mode} (${r.trybRenderu || '?'}, ${r.s} s): kroki ${ok}/${r.kroki.length} | sync worker ${r.syncWorker?.length ?? '-'} strona ${r.syncStrona?.length ?? '-'} | błędy ${r.bledy.length}${r.blad ? ` | BŁĄD ${r.blad.slice(0, 300)}` : ''}`);
    for (const l of r.bledy.slice(0, 8)) console.log('   !', l.slice(0, 300));
    for (const l of (r.syncWorker || []).slice(0, 6)) console.log('   sync:', l.slice(0, 200));
    writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 1));
    const hard = (ms) => new Promise((ok) => setTimeout(ok, ms));
    let closed = false;
    try { closed = await Promise.race([page.chrome.close().then(() => true), hard(15000).then(() => false)]); } catch { /* zamknięta */ }
    if (!closed) await killMyChrome();
    try { await Promise.race([page.server.close(), hard(10000)]); } catch { /* serwer zamknięty */ }
  }
}
clearInterval(straznikMeczu);
if (meczPrzerwal) { report.przerwane = 'mecz użytkownika'; writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 1)); console.error('PRZERWANE — mecz użytkownika'); process.exit(4); }
console.log(`${failed ? 'SĄ PROBLEMY' : 'OK'} — ${join(out, 'wynik.json')}`);
// zawieszony Chrome mógł zostawić otwarte gniazda — wyjście bez czekania na pętlę zdarzeń
process.exit(failed ? 1 : 0);
