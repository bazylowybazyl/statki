// EFEKTY PRZEJŚĆ STREFY W PRAWDZIWEJ GRZE (etap 3, reguła `strefa-w-grze`): zrzuty faz każdego przejścia z gry.
// Jedna trasa na tryb renderu: Słońce (nowa gra) → P3 mapa układu ↔ mapa gwiezdna → P1 wylot rogiem NE → P4
// przechwycenie (strona układu → przeładowanie w stronę pustki, ekran ładowania „tunel zerwany”) → zwycięstwo → P5 skok
// z pola bitwy → P2 przylot do innego układu (przeładowanie, ekran ładowania „tunel”) → wyjście w rogu układu.
// Zrzut = chwila przejścia (rodzaj, faza, u ≥ próg) złapana krokami harnessu; po przeładowaniu strony — dwa zrzuty
// ekranu ładowania w czasie ściany i fazy `in` od chwili, gdy gra ruszyła.
// Wynik: <out>/<tryb>__NN-<nazwa>.png + wynik.json (stan przejścia każdego zrzutu, błędy konsoli strony i workera,
// pipeline'y synchroniczne — ma być 0, w trybie off tylko znana czwórka PMREM).
//
//   node scripts/webgpu/przejscia-gra.mjs [--tryby worker,off] [--out .tmp/przejscia/gra] [--cel alfa-centauri]
//        [--query przejscia=fade] [--limit 60] [--cisza 20] [--mimoBezczynnego 1] [--do p1] [--tylko granica]
//
// Strażniki jak `przejscia-demo.mjs`: mecz użytkownika (League of Legends.exe, rs2client.exe, forzahorizon6.exe) — przebieg nie rusza i
// przerywa się; Chrome w takcie monitora, `?limitKlatek=60`, najwyżej 1920 × 1080, jeden Chrome harnessu naraz.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, evaluate, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';

const args = parseArgs();
const modes = String(args.tryby || 'worker,off').split(',').map((s) => s.trim()).filter(Boolean);
const out = resolve(repo, args.out || '.tmp/przejscia/gra');
const TARGET = String(args.cel || 'alfa-centauri');
const LIMIT = Number(args.limit ?? 60);
const EXTRA = args.query ? `&${String(args.query)}` : '';
const CISZA = Number(args.cisza ?? 20);
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
const IGNORE = /favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/;
const ZNANE_SYNC_OFF = ['MeshBasicMaterial:PMREM.Background @ Mesh', 'MeshBasicNodeMaterial @ Mesh', 'NodeMaterial:PMREM_blur @ Mesh', 'NodeMaterial:PMREM_ggx @ Mesh'];
if (process.env.HULLFALL_HARNESS_TAKT === undefined) process.env.HULLFALL_HARNESS_TAKT = '1';

const ps = (cmd) => new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { maxBuffer: 64 << 20, windowsHide: true, timeout: 30000 }, (err, stdout) => ok(String(stdout || ''))));
const meczTrwa = async () => /League of Legends|rs2client|forzahorizon6/i.test(await ps(`Get-Process -Name 'League of Legends','rs2client','forzahorizon6' -ErrorAction SilentlyContinue | ForEach-Object { $_.ProcessName }`));
async function obcyChrome() {
  const o = await ps(`Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -match 'remote-debugging-port' -and $_.CommandLine -notmatch '--type=' } | ForEach-Object { "$($_.ProcessId)|$($_.ParentProcessId)" }`);
  return o.split(/\r?\n/).map((l) => l.trim().split('|').map(Number)).filter((p) => p[0] > 0 && p[1] !== process.pid);
}
const cpuChrome = async () => Number(String(await ps(`(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -match 'webgpu-cdp-|remote-debugging-port' } | ForEach-Object { (Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).CPU } | Measure-Object -Sum).Sum`)).trim().replace(',', '.')) || 0;
async function czekajNaCisze() {
  if (!(CISZA > 0)) return { pominieta: true };
  const t0 = Date.now();
  for (;;) {
    const busy = await obcyChrome();
    if (!busy.length) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: false };
    if (args.mimoBezczynnego === '1') {
      const a = await cpuChrome();
      await sleep(15000);
      if (await cpuChrome() - a < 0.3) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: false, obcyBezczynny: busy.length };
    }
    console.log(`cisza: cudzy Chrome harnessu (${busy.length}) — czekam`);
    if (Date.now() - t0 > 1800e3) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: true };
    await sleep(15000);
  }
}

if (await meczTrwa()) { console.error('trwa mecz użytkownika — koniec bez przebiegu'); process.exit(4); }
const cisza = await czekajNaCisze();
console.log('cisza:', JSON.stringify(cisza));
if (cisza.zajete) { console.error('maszyna zajęta przez inny harness — koniec bez przebiegu'); process.exit(3); }

const READY = '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene && window.PlayerSave && window.ZoneDev)';
const RUNNING = "document.getElementById('loading')?.classList.contains('hidden') && !!window.ZoneMode && ((window.__frameId || 0) > 30 || (window.ZoneDev.frames || 0) > 30)";
const SYNC_PAGE = '(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa))()';
const TR = `(() => { const t = window.ZoneMode && window.ZoneMode.transition; if (!t) return null;
  const c = window.camera, sh = window.ship;
  return { kind: t.kind, phase: t.phase, u: Math.round(t.u * 1000) / 1000, cover: Math.round(t.cover * 1000) / 1000, fx: t.fx,
    zoom: c ? Math.round(c.zoom * 1000) / 1000 : null, zoomCel: c ? Math.round(c.targetZoom * 1000) / 1000 : null,
    zoomStrefy: window.ZoneMode.cam ? Math.round(window.ZoneMode.cam.view) : null, zoomFxLog: Math.round((window.ZoneMode.zoomFxLog || 0) * 1000) / 1000,
    rozkaz: sh && sh.command ? sh.command.type : null, v: sh && sh.vel ? Math.round(Math.hypot(sh.vel.x, sh.vel.y)) : null }; })()`;
const ORDER = ['charge', 'out', 'hold', 'in', 'settle'];

const report = { args, cisza, tryby: [] };
let failed = false;
// STRAŻNIK GRY W TRAKCIE (co 15 s): gra użytkownika ruszyła → wynik częściowy, Chrome i serwer zamknięte, kod 4
let biezacy = null;
const straznikMeczu = setInterval(async () => {
  if (!(await meczTrwa())) return;
  clearInterval(straznikMeczu);
  console.error('ruszyła gra użytkownika — przerywam przebieg');
  report.przerwane = 'gra użytkownika';
  try { writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 2) + '\n'); } catch { /* bez wyniku */ }
  await Promise.race([biezacy?.chrome.close(), sleep(15000)]);
  await Promise.race([biezacy?.server.close(), sleep(5000)]);
  process.exit(4);
}, 15000);
straznikMeczu.unref?.();

for (const [mi, mode] of modes.entries()) {
  const r = { tryb: mode, zrzuty: [], strony: [], bledy: [] };
  report.tryby.push(r);
  const { server, base } = await startVite(Number(args.port || 5531) + mi);
  const chrome = await startChrome({ width: 1600, height: 900 });
  biezacy = { chrome, server };
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const workerLogs = [];
  let msgId = 900000;
  cdp.on((msg) => {
    if (msg.method === 'Target.attachedToTarget') {
      for (const method of ['Runtime.enable', 'Runtime.runIfWaitingForDebugger']) cdp.ws.send(JSON.stringify({ id: ++msgId, method, sessionId: msg.params.sessionId }));
    }
    if (msg.sessionId && msg.method === 'Runtime.consoleAPICalled') workerLogs.push(`[${msg.params.type}] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 2000));
    if (msg.sessionId && msg.method === 'Runtime.exceptionThrown') workerLogs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`.slice(0, 2000));
  });
  await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4243};\n${INJECT}` });
  const query = (mode === 'off' ? '&renderWorker=0' : '&renderWorker=1') + (LIMIT > 0 ? `&limitKlatek=${LIMIT}` : '') + EXTRA;
  const lim = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`limit ${Math.round(ms / 1000)} s: ${what}`)), ms))]);
  const ev = (e, t = 120000) => lim(evaluate(cdp, e, t), t + 5000, e.slice(0, 60));
  const waitFor = async (expr, timeoutMs = 240000, stepMs = 300) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      try { if (await lim(evaluate(cdp, expr, 30000), 35000, 'czekanie')) return true; } catch { /* strona się ładuje */ }
      await sleep(stepMs);
    }
    return false;
  };
  const step = (n) => ev(`window.__harness.step(${n | 0}).then(() => true)`);
  let shotNo = 0;
  const shot = async (name, opis) => {
    let tr = null;
    try { tr = await ev(TR, 15000); } catch { /* strona w ładowaniu */ }
    const { data } = await lim(cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }), 20000, `zrzut ${name}`);
    const file = `${mode}__${String(++shotNo).padStart(2, '0')}-${name}.png`;
    writeFileSync(join(out, file), Buffer.from(data, 'base64'));
    r.zrzuty.push({ plik: file, opis, przejscie: tr });
    console.log(`  zrzut ${file.padEnd(40)} ${JSON.stringify(tr)}`);
  };
  /** Kroki harnessu do chwili (rodzaj, faza, u ≥ próg) — false, gdy przejście przeszło dalej albo nie doszło. */
  const until = async (kind, phase, u = 0, maxFrames = 2400) => {
    for (let n = 0; n < maxFrames; n += 2) {
      const t = await ev(TR, 15000);
      if (t && t.kind === kind) {
        const a = ORDER.indexOf(t.phase);
        const b = ORDER.indexOf(phase);
        if (a > b || (a === b && t.u >= u)) return a === b;
      }
      await step(2);
    }
    return false;
  };
  const idle = async (maxFrames = 3000) => {
    for (let n = 0; n < maxFrames; n += 10) { if (!(await ev(TR, 15000))) return true; await step(10); }
    return false;
  };
  const collect = async (label) => {
    const rec = { strona: label, bledy: [], syncStrona: [], syncZnane: [], syncWorker: workerLogs.filter((l) => l.includes('pipeline sync')).map((l) => l.replace(/^.*pipeline sync #\d+ k=\d+: /, '')) };
    let names = [];
    try { names = await ev(SYNC_PAGE, 15000) || []; } catch { /* strona nie odpowiada */ }
    const known = mode === 'off' ? new Set(ZNANE_SYNC_OFF) : new Set();
    for (const n of names) { if (known.has(n)) { known.delete(n); rec.syncZnane.push(n); } else rec.syncStrona.push(n); }
    rec.bledy = [...logs.errors().filter((l) => !IGNORE.test(l)).slice(r.bledy.length), ...workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]'))].slice(0, 12);
    r.bledy.push(...logs.errors().filter((l) => !IGNORE.test(l)).slice(r.bledy.length));
    workerLogs.length = 0;
    r.strony.push(rec);
    if (rec.bledy.length || rec.syncStrona.length || rec.syncWorker.length) failed = true;
    console.log(`  [strona] ${label}: błędy ${rec.bledy.length}, sync strona ${rec.syncStrona.length}, sync worker ${rec.syncWorker.length}${rec.syncZnane.length ? ` (+${rec.syncZnane.length} znane PMREM)` : ''}`);
    for (const l of [...rec.bledy, ...rec.syncStrona, ...rec.syncWorker].slice(0, 6)) console.log(`      ${String(l).slice(0, 400)}`);
  };
  /** Po przeładowaniu przejścia: dwa zrzuty ekranu ładowania (czas ściany), potem gra pod zegarem harnessu. */
  const afterReload = async (name, what) => {
    await sleep(1200);
    await shot(`${name}-ladowanie-start`, `${what}: ekran ładowania tuż po przeładowaniu`);
    await waitFor(READY, 240000, 300);
    await shot(`${name}-ladowanie`, `${what}: ekran ładowania w wyglądzie przejścia (napisy, postęp)`);
    if (!await waitFor(RUNNING, 300000, 200)) throw new Error(`${what}: gra nie ruszyła po przeładowaniu`);
    await ev('window.__harness.hold(true)');
    await shot(`${name}-in-poczatek`, `${what}: pierwsze klatki gry po przeładowaniu`);
  };
  try {
    console.log(`── tryb ${mode} ──`);
    await lim(cdp.send('Page.navigate', { url: `${base}/index.html?dev=1&uklad=sol${query}` }), 30000, 'nawigacja');
    if (!await waitFor(READY)) throw new Error('strona nie wstała');
    await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
    await sleep(700);
    await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
    if (!await waitFor(RUNNING, 300000, 400)) throw new Error('nowa gra nie ruszyła');
    await ev('window.__harness.hold(true)');
    await step(30);
    r.trybRenderu = await ev('window.RenderWorkerHost ? "worker" : "off"');
    r.efekty = await ev('(() => { const t = window.ZoneDev.stats(); return { zoneGpu: t.zoneGpu, zoneReady: t.zoneReady }; })()');
    await ev('(() => { window.setFogOfWar?.(false); return true; })()');
    await ev('window.ZoneDev.toCorner(0)');
    await step(40);

    const granica = String(args.tylko || '') === 'granica';
    if (granica) {
      // bez kroku mapy (P3) wylot ruszałby, zanim worker pokaże pierwszą klatkę gry (na zrzutach zostawało tło menu)
      await step(120);
      await sleep(4000);
      await step(60);
      await sleep(1500);
      r.gotowoscStrefy = await ev('window.ZoneDev.stats().zoneReady');
    }
    // ── P3: mapa układu (CIC) ↔ mapa gwiezdna ──
    if (!granica) {
    await ev('(() => { window.CICDisplay.open(); return true; })()');
    await step(20);
    await ev('window.ZoneDev.map()');
    if (await until('mapOpen', 'out', 0.6)) await shot('p3-open-out', 'P3 otwarcie: ciemna kurtyna nad mapą układu');
    if (await until('mapOpen', 'in', 0.3)) await shot('p3-open-in', 'P3 otwarcie: mapa gwiezdna spod kurtyny, blask gwiazdy układu, odjazd');
    await idle();
    await step(20);
    await shot('p3-podglad', 'P3: podgląd mapy gwiezdnej z układu');
    await ev('window.ZoneDev.map()');
    if (await until('mapClose', 'out', 0.6)) await shot('p3-close-out', 'P3 zamknięcie: przybliżenie na gwiazdę, kurtyna');
    await idle();
    await ev('(() => { window.CICDisplay.close(); return true; })()');
    await step(20);
    }

    // ── P1: wylot (tryb `granica`: prawdziwe przekroczenie okręgu granicy lotem, bez klawisza) ──
    // AGENT: przekroczenie z prędkością 3000 j./s (jak wyjście z pędem po TRAVEL TO): przy 600 stabilizator wyhamowuje
    // Atlas ~960 j. przed okręgiem (1500 j. w głąb) — wylot nie rusza, narzędzie nie łapało faz (2026-11-27, także na 35c2bdb9).
    if (granica) {
      r.granica = await ev('window.ZoneDev.toBoundary(0.6, 1500)');
      await step(20);
      await ev('window.ZoneDev.crossBoundary(3000)');
    } else await ev('window.ZoneDev.depart()');
    if (await until('depart', 'out', 0.3)) await shot('p1-out-odjazd', 'P1 out: kamera układu odjeżdża');
    if (await until('depart', 'out', 0.65)) await shot('p1-out-blask', 'P1 out: blask gwiazdy nadchodzi od jej strony');
    if (await until('depart', 'out', 0.92)) await shot('p1-out-koniec', 'P1 out: blask prawie na całym kadrze');
    if (await until('depart', 'hold', 0)) await shot('p1-hold', 'P1 hold: kadr zakryty blaskiem');
    if (await until('depart', 'in', 0.12)) await shot('p1-in-odslona', 'P1 in: strefa z bliska — blask kurczy się do gwiazdy');
    if (await until('depart', 'in', 0.35)) await shot('p1-in-odjazd', 'P1 in: kamera strefy odjeżdża');
    if (await until('depart', 'in', 0.6)) await shot('p1-in-srodek', 'P1 in: odjazd w połowie');
    if (await until('depart', 'in', 0.9)) await shot('p1-in-koniec', 'P1 in: zoom lotu, gwiazda jako znak mapy');
    await idle();
    await step(60);
    await shot('p1-lot', 'P1: lot w strefie po settle');
    await collect('Słońce (P3, P1)');
    if (String(args.do || '') === 'p1') throw new Error('koniec na życzenie (--do p1)');
    if (granica) {
      // ── P2a: przylot do układu strony (bez przeładowania) ──
      // wlot do okręgu układu w strefie (bez klawisza) — pod tym samym kątem co wylot
      r.p2a = await ev('window.ZoneDev.toJumpPoint("sol", 0, true, 0.6)');
      if (await until('arrive', 'out', 0.3)) await shot('p2a-out-wjazd', 'P2a out: kamera strefy wjeżdża w gwiazdę');
      if (await until('arrive', 'out', 0.6)) await shot('p2a-out-blask', 'P2a out: blask gwiazdy rośnie');
      if (await until('arrive', 'out', 0.9)) await shot('p2a-out-koniec', 'P2a out: blask zalewa kadr');
      if (await until('arrive', 'hold', 0)) await shot('p2a-hold', 'P2a hold: kadr zakryty blaskiem');
      if (await until('arrive', 'in', 0.12)) await shot('p2a-in-odslona', 'P2a in: układ z daleka, blask schodzi ku gwieździe');
      if (await until('arrive', 'in', 0.4)) await shot('p2a-in-dojazd', 'P2a in: kamera układu dojeżdża');
      if (await until('arrive', 'in', 0.8)) await shot('p2a-in-koniec', 'P2a in: prawie zoom gracza');
      await idle();
      await step(40);
      await shot('p2a-uklad', 'P2a: układ po settle');
      await collect('Słońce (P2a)');
      // ── P2b: drugi wylot i przylot do INNEGO układu (przeładowanie — ekran ładowania z blaskiem gwiazdy) ──
      await ev('window.ZoneDev.toBoundary(0.6, 1500)');
      await step(20);
      await ev('window.ZoneDev.crossBoundary(3000)');
      await until('depart', 'in', 0.5);
      await idle();
      await step(30);
      r.p2b = await ev(`window.ZoneDev.toJumpPoint(${JSON.stringify(TARGET)}, 0, true, 0.6)`);
      if (await until('arrive', 'out', 0.7)) await shot('p2b-out-blask', 'P2b out: wjazd w gwiazdę celu, blask');
      await until('arrive', 'hold', 0);
      await collect('Słońce (P2b do przeładowania)');
      await ev('window.__harness.hold(false)');
      await afterReload('p2b', 'P2b przylot');
      if (await until('arrive', 'in', 0.15)) await shot('p2b-in-odslona', 'P2b in: układ celu z daleka, blask schodzi ku gwieździe');
      if (await until('arrive', 'in', 0.5)) await shot('p2b-in-dojazd', 'P2b in: kamera układu dojeżdża');
      await idle();
      await step(40);
      await shot('p2b-uklad', 'P2b: układ celu po settle');
      await collect(`${TARGET} (P2b po przeładowaniu)`);
      throw new Error('koniec na życzenie (--tylko granica)');
    }

    // ── P4: przechwycenie na stronie układu → przeładowanie w stronę pustki ──
    const fid = await ev('window.ZoneDev.encounter(null, "pirate")');
    if (!fid) throw new Error('P4: spotkanie nie ruszyło');
    if (await until('intercept', 'charge', 0.6)) await shot('p4-charge', 'P4 ładowanie: alarm');
    if (await until('intercept', 'out', 0.42)) await shot('p4-out-zerwanie', 'P4 out: zerwanie tunelu (refrakcja), smugi');
    if (await until('intercept', 'out', 0.82)) await shot('p4-out-blysk', 'P4 out: poszarpany błysk w barwie bandy');
    await until('intercept', 'hold', 0);
    await ev('window.__harness.hold(false)');
    await afterReload('p4', 'P4 przechwycenie');
    if (await until('intercept', 'in', 0.5)) await shot('p4-in', 'P4 in: pole bitwy — błysk zbiega do statku');
    if (await until('intercept', 'settle', 0.5, 600)) await shot('p4-settle', 'P4 settle: sterowanie wróciło, wróg wychodzi z warpa');
    await idle();
    await collect('pustka (P4 po przeładowaniu)');

    // ── P5: zwycięstwo i skok z pola bitwy ──
    for (let i = 0; i < 8; i++) {
      const b = await ev('window.ZoneDev.battle()');
      if (b && b.cleared) break;
      await ev('window.ZoneDev.killEnemies()');
      await step(240);
    }
    const dis = await ev('(() => { window.ZoneDev.disengage(); return window.ZoneDev.disengage(); })()');
    r.p5 = dis;
    if (await until('disengage', 'charge', 0.6, 1200)) await shot('p5-charge', 'P5 ładowanie: pole bitwy');
    if (await until('disengage', 'out', 0.86)) await shot('p5-out-blysk', 'P5 out: czoło błysku');
    if (await until('disengage', 'in', 0.2)) await shot('p5-in-odslona', 'P5 in: strefa — biel zbiega do statku');
    if (await until('disengage', 'in', 0.5)) await shot('p5-in-odjazd', 'P5 in: odjazd kamery nad miejsce bitwy');
    await idle();
    await step(40);
    await shot('p5-lot', 'P5: lot w strefie');

    // ── P2: przylot do innego układu (przeładowanie) ──
    await ev(`window.ZoneDev.toJumpPoint(${JSON.stringify(TARGET)}, 1)`);
    await step(30);
    r.p2 = await ev('window.ZoneDev.arrive()');
    if (await until('arrive', 'out', 0.4)) await shot('p2-out-wjazd', 'P2 out: kamera strefy wjeżdża w gwiazdę');
    if (await until('arrive', 'out', 0.86)) await shot('p2-out-blask', 'P2 out: blask gwiazdy zalewa kadr');
    await until('arrive', 'hold', 0);
    await collect('pustka (P5, P2 do przeładowania)');
    await ev('window.__harness.hold(false)');
    await afterReload('p2', 'P2 przylot');
    if (await until('arrive', 'in', 0.4)) await shot('p2-in', 'P2 in: układ z daleka — blask schodzi ku gwieździe, kamera dojeżdża');
    await idle();
    await step(40);
    await shot('p2-uklad', 'P2: układ celu po settle');
    await collect(`${TARGET} (P2 po przeładowaniu)`);
  } catch (e) {
    r.blad = String(e?.stack || e);
    failed = true;
    console.log('BŁĄD', r.blad);
    try { await shot('blad', 'stan przy błędzie'); } catch { /* strona nie odpowiada */ }
    try { await collect('strona przy błędzie'); } catch { /* bez wyniku strony */ }
  } finally {
    await Promise.race([chrome.close(), sleep(15000)]);
    await Promise.race([server.close(), sleep(5000)]);
  }
  writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 2) + '\n');   // wynik po każdym trybie (przerwany przebieg zostawia część)
  if (await meczTrwa()) { console.error('ruszył mecz użytkownika — koniec'); break; }
}
writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 2) + '\n');
console.log(failed ? 'WYNIK: BŁĘDY — patrz wynik.json' : 'WYNIK: OK', '→', out);
process.exit(failed ? 1 : 0);
