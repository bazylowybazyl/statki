// STRAŻ GRANICZNA W PRAWDZIWEJ GRZE (2026-11-25; reguła `straz-graniczna`, docs/PLAN-mapa-gwiezdna.md § „Straż
// graniczna — blokada granicy zamiast ściany”). Na tryb renderu (domyślnie oba po kolei: worker, off) świeża
// przeglądarka i serwer Vite:
//   0. strony bez blokady: pustka (`?strefa=1`) i — z `--slonce 1` albo przy próbach na Słońcu — drugi układ; nowa gra,
//      0 błędów (`--strony 0` pomija);
//   1. układ prób `--uklad` (domyślnie Alfa Centauri; Słońce — kilka GB pamięci — tylko `--uklad sol`) z `?blokada=1` —
//      „Nowa gra” bez kampanii, blokada włączona, spokój;
//   2. podejście do granicy (teleport `ZoneDev.toBoundary` + ruch radialny `crossBoundary`): 420 km — spokój, 280 km —
//      OSTRZEŻENIE 1 (wykrycie boją);
//   3. 100 km — OSTRZEŻENIE 2, pościg patrolu;
//   4. za okręgiem — przechwycenie, bez ściany i bez wylotu (tryb układu, Atlas za granicą);
//   5. zawrócenie 200 km w głąb — odprowadzenie, po 25 s spokój;
//   6. wyłączone zasilanie — niższa sygnatura, 280 km bez ostrzeżenia;
//   4b. flota przechwytująca z warpa przy Atlasie (wroga graczowi), 4c. zestrzelona — kolejna, większa fala;
//   7. przejęcie: ponowne przechwycenie, wyłączone zasilanie przy flocie → zakrycie, port domowy, kara;
//   8. `ZoneDev.blockade(false)` — przekroczenie rusza wylot.
// Warunki: 0 błędów konsoli strony i workera, 0 pipeline'ów synchronicznych NA STRONĘ (jak `podroz-gra.mjs` — znane
// PMREM trybu off nie psują wyniku). Zrzuty: <out>/<tag>/<tryb>__<krok>.png, wynik: <out>/<tag>/wynik.json.
// Strażnik ciszy, mecz użytkownika, limity czasu i takt monitora — jak `podroz-gra.mjs` (kod skopiowany).
//
//   node scripts/webgpu/straz-gra.mjs [--tryby worker,off] [--tag nazwa] [--out .tmp/straz] [--port 5521]
//        [--cisza 20] [--limit 30] [--limitKroku 90] [--limitPrzebiegu 15] [--strony 1] [--uklad alfa-centauri] [--slonce 0]
// Obciążenie (2026-11-25, prośba użytkownika): headless z taktem, `?limitKlatek=30`, okno 1280×720, jeden harness naraz,
// ≥ 2 min przerwy między przebiegami; mecz LoL / rs2client — przebieg nie rusza albo przerywa się (Chrome zamknięty).
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';

const args = parseArgs();
const modes = String(args.tryby || 'worker,off').split(',').map((s) => s.trim()).filter(Boolean);
const tag = String(args.tag || 'straz');
const out = resolve(repo, args.out || '.tmp/straz', tag);

mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
const IGNORE = /favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/;
const CISZA = Number(args.cisza ?? 20);
const LIMIT = Number(args.limit ?? 30);
const STEP_LIMIT = Math.max(10, Number(args.limitKroku ?? 90)) * 1000;
const LOAD_LIMIT = Math.max(STEP_LIMIT, 240000);
const RUN_LIMIT = Math.max(1, Number(args.limitPrzebiegu ?? 15)) * 60000;
// Przejście, które włącza scenę strefy, trzyma `hold`, póki obraz strefy (1B) nie jest gotowy — w trybie off obrazy tła
// wgrywa kolejka „w wolnej chwili” (do ~14 s po starcie strony); limit kontrolera 20 s = 1200 kroków harnessu
const TR_FRAMES = 1500;
/** Kroki bitwy w strefie (etap 2): `--bitwa 0` — sam przebieg 1A. */
const STRONY = Number(args.strony ?? 1) !== 0;
/** Układ prób straży (`?uklad=<id>&blokada=1`): domyślnie Alfa Centauri — Słońce (kilka GB pamięci) tylko z `--uklad sol`. */
const UKLAD = String(args.uklad || 'alfa-centauri');
/** Strona Słońca bez blokady w kroku 0 (`--slonce 1`; domyślnie tylko gdy próby idą na Słońcu). */
const SLONCE = Number(args.slonce ?? 0) !== 0;
/** Kąt podejścia do granicy [rad] (osie gry). */
let TH = Number(args.kat ?? 2.2);
/**
 * Kroki „F5”: `reload` (domyślnie) — `Page.reload` jak klawisz F5 gracza, bez nowego wpisu historii; `navigate` — dawne
 * zachowanie (nawigacja do adresu: nowy wpis historii, stara strona może zostać w bfcache razem z workerem renderu
 * i urządzeniem GPU — wzór `przeladowania-gra.mjs`). Nawigacje, które w grze są zmianą adresu, zostają nawigacjami.
 */
const F5 = String(args.f5 || 'reload');
let abortCurrent = null;   // przerwanie bieżącego trybu (limit, mecz) — odrzuca czekające wołania CDP
if (process.env.HULLFALL_HARNESS_TAKT === undefined) process.env.HULLFALL_HARNESS_TAKT = '1';

// ── mecz użytkownika (League of Legends.exe, rs2client.exe, forzahorizon6.exe) — przebieg nie rusza albo przerywa się ─────────────
function meczTrwa() {
  return new Promise((ok) => execFile('tasklist', [], { windowsHide: true, timeout: 20000, maxBuffer: 16 << 20 }, (err, stdout) => {
    ok(/League of Legends\.exe|rs2client\.exe|forzahorizon6\.exe/i.test(String(stdout || '')));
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
  const chrome = await startChrome({ width: 1280, height: 720 });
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
const SYNC_PAGE = '(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa))()';
// pipeline'y synchroniczne trybu `off` znane sprzed strefy (PMREM modeli statków w `shipModels3DGame.js`) — każda
// nazwa najwyżej raz na stronę; reszta (i powtórki) psuje wynik
const ZNANE_SYNC_OFF = ['MeshBasicMaterial:PMREM.Background @ Mesh', 'MeshBasicNodeMaterial @ Mesh', 'NodeMaterial:PMREM_blur @ Mesh', 'NodeMaterial:PMREM_ggx @ Mesh'];

const report = { args, tryby: [], cisza: null };
let failed = false;
if (await meczTrwa()) { console.error('trwa mecz użytkownika (League of Legends.exe / rs2client.exe / forzahorizon6.exe) — koniec bez przebiegu'); process.exit(4); }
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
  const r = { tryb: mode, kroki: [], zrzuty: [], bledy: [], strony: [] };
  const t0 = Date.now();
  const page = await openPage(Number(args.port || 5521) + mi);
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
  const pageErrs = () => logs.errors().filter((l) => !IGNORE.test(l));
  const workerErrs = () => workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]'));
  // ── wynik NA STRONĘ (przegląd 1A, 7): pipeline'y strony giną z dokumentem, dziennik workera zerujemy na stronę —
  // przed każdą nawigacją i przeładowaniem przejścia wynik bieżącej strony idzie do `r.strony`
  const workerLogAll = [];
  let pageErrMark = 0;
  let pageLabel = null;
  const hardRace = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`limit ${Math.round(ms / 1000)} s`)), ms))]);
  const collectPage = async (why) => {
    if (!pageLabel) return;
    const pe = pageErrs();
    const rec = { strona: pageLabel, koniec: why, bledy: [...pe.slice(pageErrMark), ...workerErrs()].slice(0, 16), syncWorker: syncWorker(), syncStrona: [], syncZnane: [] };
    pageErrMark = pe.length;
    let names = [];
    // bez `race` (przerwanie trybu odrzuca je od razu) — własny limit, strona po błędzie mogła przestać odpowiadać
    try { names = await hardRace(evaluate(cdp, SYNC_PAGE, 15000), 20000) || []; } catch (e) { rec.syncStronaBlad = String(e?.message || e); }
    const known = mode === 'off' ? new Set(ZNANE_SYNC_OFF) : new Set();
    for (const n of names) {
      if (known.has(n)) { known.delete(n); rec.syncZnane.push(n); } else rec.syncStrona.push(n);
    }
    r.strony.push(rec);
    workerLogAll.push(`── ${pageLabel} (${why}) ──`, ...workerLogs);
    workerLogs.length = 0;
    pageLabel = null;
    console.log(`  [strona] ${rec.strona}: błędy ${rec.bledy.length}, sync worker ${rec.syncWorker.length}, strona ${rec.syncStrona.length}${rec.syncZnane.length ? ` (+${rec.syncZnane.length} znane PMREM)` : ''}`);
  };
  const navigate = async (q, label) => {
    await collectPage(`nawigacja → ${q || '(bez ?uklad=)'}`);
    // znacznik strony: przeżywa przejście bez przeładowania, ginie przy przeładowaniu
    await race(cdp.send('Page.navigate', { url: `${page.base}/index.html?dev=1${q}${query}` }), 30000, 'Page.navigate');
    pageLabel = label || q || '(bez ?uklad=)';
    if (!await waitFor(cdp, READY, 240000, 400)) throw new Error(`strona ${q} nie wstała`);
    await waitFor(cdp, MENU, 240000, 500);
  };
  /** F5 strony (`--f5 reload`: `Page.reload`; `navigate`: nawigacja do `navQ` jak dawniej) — wynik strony przed przeładowaniem. */
  const f5 = async (navQ, label) => {
    if (F5 === 'navigate') return navigate(navQ, label);
    await collectPage('F5 (Page.reload)');
    await ev('(() => { window.__przedF5 = true; return true; })()');
    await race(cdp.send('Page.reload', { ignoreCache: false }), 30000, 'Page.reload');
    pageLabel = label;
    if (!await waitFor(cdp, `!window.__przedF5 && ${READY}`, 240000, 400)) throw new Error(`F5 (${label}): strona nie wstała`);
    await waitFor(cdp, MENU, 240000, 500);
  };
  /** Strażnik `location.replace`: długość historii karty przed przeładowaniem z gry (porównanie po nowej stronie). */
  const historyLen = () => ev('history.length');
  /** Statek strefy staje (autopilot zdjęty) i przeskakuje o (dx, dy) ly — położenie, które musi przeżyć F5. */
  const zoneNudge = (dx, dy) => ev(`(() => { const sh = window.ZoneDev.state().ship; sh.vx = 0; sh.vy = 0; sh.speed = 0; sh.drive = 0;
    window.ZoneMode.state.autopilot = null; sh.x += ${dx}; sh.y += ${dy}; return true; })()`);
  const readSave = () => ev('(() => { const g = JSON.parse(localStorage.getItem("game") || "null"); return g && { systemId: g.systemId, kind: g.zone?.location?.kind, corner: g.zone?.location?.corner, zx: g.zone?.location?.x, zy: g.zone?.location?.y, fuel: g.zone?.fuel, clock: g.zone?.clock, x: g.player?.x, y: g.player?.y }; })()');
  const zoneDist = (a, b) => Math.hypot(a.ship.x - b.ship.x, a.ship.y - b.ship.y);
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
  // ── kroki straży ────────────────────────────────────────────────────────────────────────────────────────────
  const guard = () => ev('window.ZoneDev.guard()');
  /** Atlas `depth` j. przed granicą (ujemne — za nią) pod kątem TH, ruch radialny `v` [j/s] (dodatni — na zewnątrz). */
  const placeAt = (depth, v) => ev(`(() => { window.ZoneDev.toBoundary(${TH}, ${depth}); window.ZoneDev.crossBoundary(${v}); return true; })()`);
  /** `frames` kroków z utrzymaniem prędkości radialnej `v` (bez sterowania gracza statek tłumi ruch). */
  const hold = async (v, frames, chunk = 10) => {
    for (let n = 0; n < frames; n += chunk) {
      await ev(`(() => { window.ZoneDev.crossBoundary(${v}); return true; })()`);
      await step(Math.min(chunk, frames - n));
    }
  };
  const newGame = async () => {
    await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
    await sleep(700);
    await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
    await waitRunning('nowa gra');
    await ev('(() => { window.setFogOfWar?.(false); return true; })()');
  };
  try {
    // 0. strony bez blokady: układ bez domu i pustka — wczytanie i start gry z 0 błędów (kod modułu index.html)
    if (STRONY) {
      const plain = UKLAD === 'sol' ? 'alfa-centauri' : (SLONCE ? 'sol' : null);
      if (plain) {
        krok(`0a. ${plain}: wczytanie i nowa gra (bez blokady)`, LOAD_LIMIT);
        await navigate(`&uklad=${plain}`, `${plain} (bez blokady)`);
        await newGame();
        await step(60);
        const ga = await guard();
        check(`${plain}: gra ruszyła, granica otwarta (bez kampanii i ?blokada)`, !!ga && ga.blockade === false && ga.state === 'calm', ga);
      }
      krok('0b. strona pustki: wczytanie i nowa gra', LOAD_LIMIT);
      await navigate('&strefa=1', 'pustka (?strefa=1)');
      await newGame();
      await step(30);
      const sv = await stats();
      check('pustka: gra ruszyła (tryb strefy), straż nie działa', sv && sv.voidPage === true, { mode: sv?.mode, voidPage: sv?.voidPage, guard: await guard() });
    }

    // 1. Słońce z ?blokada=1 — blokada bez kampanii
    krok(`1. ${UKLAD} ?blokada=1: wczytanie i nowa gra`, LOAD_LIMIT);
    await navigate(`&uklad=${UKLAD}&blokada=1`, `${UKLAD} ?blokada=1 (straż graniczna)`);
    await newGame();
    r.trybRenderu = await ev('window.RenderWorkerHost ? "worker" : "off"');
    await step(30);
    const g0 = await guard();
    check('?blokada=1: blokada w nowej grze bez kampanii, spokój', !!g0 && g0.blockade === true && g0.state === 'calm' && /ROZKAZ/.test(g0.reason), g0);
    // kąt podejścia = kąt boi najbliższej `--kat` (radar sięga ≤ 60 km, boje co ~150 km — przy granicy boja w zasięgu)
    if (g0?.buoys > 0) { const st = (2 * Math.PI) / g0.buoys; TH = Math.round(TH / st) * st; }

    krok('2. podejście do granicy: spokój daleko, ostrzeżenie 1 w pasie 300 km');
    await placeAt(420000, 500);
    await hold(500, 60);
    const g1 = await guard();
    check('420 km przed granicą: spokój', g1.state === 'calm' && g1.depth > 300000, g1);
    await placeAt(280000, 500);
    await hold(500, 30);
    const g2 = await guard();
    check('280 km, kurs ku granicy: OSTRZEŻENIE 1 (wykrycie boją)', g2.state === 'warn1' && g2.detected, g2);
    await step(5);
    await shot('01-ostrzezenie-1');
    await ev(`(() => { const C = window.CICDisplay; C.open(); C.setView({ zoom: 0.00012, panX: 0, panY: 0 }); return true; })()`);
    await step(20);
    await shot('01b-cic-boje');
    await ev(`(() => { const C = window.CICDisplay; C.setView({ zoom: 0.00006, panX: window.SUN.x - window.ship.pos.x, panY: window.SUN.y - window.ship.pos.y }); return true; })()`);
    await step(20);
    await shot('01c-cic-patrole');
    await ev('(() => { window.CICDisplay.close(); return true; })()');
    await step(10);

    krok('3. pas 120 km: ostatnie ostrzeżenie, patrol rusza');
    await placeAt(100000, 500);
    await hold(500, 30);
    const g3 = await guard();
    check('100 km: OSTRZEŻENIE 2, pościg patrolu', g3.state === 'warn2' && !!g3.chase, g3);
    await shot('02-ostrzezenie-2');

    krok('4. przekroczenie okręgu: bez ściany i bez wylotu, przechwycenie');
    await placeAt(-2000, 500);
    await hold(500, 60);
    const g4 = await guard();
    const s4 = await stats();
    check('za okręgiem: przechwycenie, tryb układu (bez wylotu), Atlas za granicą (bez ściany)',
      g4.state === 'intercept' && s4.mode === 'system' && !s4.transition && s4.boundary.dist > s4.boundary.R, { guard: g4, boundary: s4.boundary, transition: s4.transition });
    await shot('03-przechwycenie');
    await step(20);
    const radar = await ev('window.ZoneDev.guardRadar()');
    const marks = await ev('window.ZoneDev.guardMarks()');
    check('radar: boja straży przy granicy jako rekord radaru (radarFeed.collect), wroga w przechwyceniu', Array.isArray(radar) && radar.some((x) => /BOJA.*hostile/.test(x)), { radar, marks });
    const okFleet = await runUntil('(() => { const g = window.ZoneDev.guard(); return g.fleet.ships >= 2 && g.fleet.pending === 0; })()', 1500, 20);
    const g4b = await guard();
    check('przechwycenie: flota z warpa przy Atlasie, wroga graczowi', okFleet && g4b.fleet.hostile >= 2 && g4b.fleet.nearest < 20000, g4b.fleet);
    await step(30);
    await shot('03b-flota-z-warpa');

    krok('4c. flota zniszczona: kolejna, większa fala');
    const w1 = g4b.waveSize;
    await ev('window.ZoneDev.guardKill()');
    const okWave = await runUntil('(() => { const g = window.ZoneDev.guard(); return g.wave >= 2 && g.fleet.ships >= 2 && g.fleet.pending === 0; })()', 2400, 30);
    const g4c = await guard();
    check('kolejna fala (2) większa od pierwszej, z warpa', okWave && g4c.wave === 2 && g4c.waveSize > w1, { wave: g4c.wave, size: g4c.waveSize, w1, fleet: g4c.fleet });
    await shot('03c-fala-2');

    krok('5. zawrócenie 150 km w głąb: odprowadzenie, potem spokój');
    await placeAt(200000, -500);
    await hold(-500, 300);
    const g5 = await guard();
    check('zawrócił 200 km w głąb: ODPROWADZENIE, flota bez wrogości', g5.state === 'standdown' && g5.fleet.hostile === 0, { state: g5.state, fleet: g5.fleet });
    await step(120);
    await shot('04-odprowadzenie');
    await hold(-500, 60 * 26, 30);
    const g6 = await guard();
    check('po odprowadzeniu: spokój', g6.state === 'calm', g6);
    const okGone = await runUntil('window.ZoneDev.guard().fleet.ships === 0', 2400, 30);
    check('flota odleciała warpem', okGone, (await guard()).fleet);

    krok('6. maskowanie wyłączonym zasilaniem: sygnatura niższa, ostrzeżenie dopiero bliżej');
    const sigOn = (await guard()).sig;
    await ev('(() => { window.PlayerPower.off(); return true; })()');
    await placeAt(420000, 0);
    await step(600);
    await placeAt(280000, 500);
    await hold(500, 30);
    const g7 = await guard();
    check('wyłączone zasilanie: sygnatura niższa, 280 km bez ostrzeżenia', g7.sig < sigOn * 0.5 && g7.state === 'calm', { sigOn, g7, power: await ev('window.PlayerPower.state()') });
    await ev('(() => { window.PlayerPower.on(); return true; })()');
    await step(600);

    krok('7. przejęcie: przechwycenie, wyłączone zasilanie przy flocie → port domowy i kara');
    await ev('(() => { window.PlayerSave.set({ credits: 100000 }); return true; })()');
    await placeAt(-2000, 500);
    await hold(500, 30);
    const g8 = await guard();
    check('ponownie za okręgiem: przechwycenie', g8.state === 'intercept', { state: g8.state, wave: g8.wave });
    await runUntil('(() => { const g = window.ZoneDev.guard(); return g.fleet.ships >= 2 && g.fleet.pending === 0; })()', 1500, 20);
    await ev('(() => { window.PlayerPower.off(); return true; })()');
    const okSeize = await runUntil('window.ZoneDev.guard().fleet.seize > 0', 1800, 20);
    await step(40);
    await shot('05-przejecie-zakrycie');
    await runUntil('window.ZoneDev.guard().fleet.seize === 0', 600, 10);
    const g9 = await guard();
    const s9 = await stats();
    const cr = await ev('window.PlayerSave.player().credits');
    check('przejęcie: Atlas w porcie domowym (Słońce) albo 150 km w głąb (układ bez domu), kara pobrana, spokój, flota zniknęła',
      okSeize && g9.state === 'calm' && g9.fleet.ships === 0 && s9.boundary.R - s9.boundary.dist >= 100000 && cr < 100000,
      { okSeize, state: g9.state, fleet: g9.fleet, boundary: s9.boundary, credits: cr });
    await step(30);
    await shot('06-port-domowy');
    await ev('(() => { window.PlayerPower.on(); return true; })()');
    await step(600);

    krok('8. blokada zdjęta: przekroczenie rusza wylot');
    await ev('window.ZoneDev.blockade(false)');
    await placeAt(-2000, 600);
    await hold(600, 40);
    const s7 = await stats();
    check('bez blokady: przekroczenie granicy rusza wylot (depart)', !!s7.transition && s7.transition.kind === 'depart' || s7.mode === 'zone', { transition: s7.transition, mode: s7.mode });

    krok('koniec: wynik ostatniej strony');
    await collectPage('koniec przebiegu');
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
    // strona bieżąca po błędzie (wynik zebrany, jeśli jeszcze odpowiada) i suma po stronach
    try { await collectPage(r.blad ? 'błąd przebiegu' : 'koniec przebiegu'); } catch { /* strona nie odpowiada */ }
    r.bledy = r.strony.flatMap((p) => p.bledy.map((l) => `${p.strona}: ${l}`)).slice(0, 24);
    r.syncWorker = r.strony.flatMap((p) => p.syncWorker.map((n) => `${p.strona}: ${n}`));
    r.syncStrona = r.strony.flatMap((p) => p.syncStrona.map((n) => `${p.strona}: ${n}`));
    r.syncZnane = r.strony.flatMap((p) => p.syncZnane.map((n) => `${p.strona}: ${n}`));
    if (r.bledy.length || r.syncWorker.length || r.syncStrona.length) failed = true;
    writeFileSync(join(out, `${mode}.worker.log`), [...workerLogAll, ...workerLogs].join('\n'));
    writeFileSync(join(out, `${mode}.strona.log`), page.logs.all().join('\n'));
    report.tryby.push(r);
    const ok = r.kroki.filter((k) => k.ok).length;
    console.log(`${mode} (${r.trybRenderu || '?'}, ${r.s} s): kroki ${ok}/${r.kroki.length} | sync worker ${r.syncWorker?.length ?? "-"} strona ${r.syncStrona?.length ?? "-"} (znane ${r.syncZnane?.length ?? 0}) | błędy ${r.bledy.length}${r.blad ? ` | BŁĄD ${r.blad.slice(0, 300)}` : ''}`);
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
