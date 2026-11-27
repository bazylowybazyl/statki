// Pamięć przy wielu wczytaniach strony gry w JEDNEJ karcie (zgłoszenie 2026-11-25: w trybie worker czwarte wczytanie w
// tej samej karcie kończyło się `InvalidStateError: The ImageBitmap could not be allocated` przy teksturach nieba i
// ekran ładowania nie schodził; przylot do innego układu to przeładowanie strony, więc gracz lecący przez kilka układów
// trafi na to samo).
//
// Po każdym wczytaniu (gra ruszyła) i tuż przed następną nawigacją: pamięć procesu GPU (`GPU Process Memory`, Dedicated
// i Shared), procesy Chrome tej przeglądarki (prywatne bajty i zestaw roboczy — renderery, GPU, reszta), pamięć karty
// wszystkich procesów (`GPU Adapter Memory`), wolna pamięć systemu (fizyczna i zatwierdzalna), sterta JS strony, żywe
// cele CDP (strony, workery — czy worker starej strony żyje dalej). Błędy alokacji obrazów zatrzymują przebieg z próbką
// pamięci w chwili błędu.
//
// Trasy:
//   --trasa przejscia (domyślna): Słońce, nowa gra → [wylot rogiem, punkt skoku drugiego układu, przylot
//     z przeładowaniem (ZoneDev.arrive) → F5 + „Wczytaj”] na zmianę między układami `--uklady` — jak podroz-gra
//     kroki 1–5; wymaga strefy w grze (gałąź strefy);
//   --trasa strony: nawigacja `?uklad=` na zmianę między układami, za każdym razem „Nowa gra” — działa też na `main`
//     (`--root <eksport main>`), gdzie strefy nie ma.
// A/B: `--query "&przejscia=fade"`, `--query "&strefaObraz=0"`, `--root` (inne drzewo gry — eksport `main`).
//
//   node scripts/webgpu/przeladowania-gra.mjs [--wczytania 6] [--trasa przejscia|strony] [--uklady sol,alfa-centauri]
//     [--f5 reload|navigate] [--tryb worker|off] [--query "&…"] [--root <drzewo>] [--chrome "<flagi>"] [--tag x] [--cisza 20] [--odstep 3000]
// Wynik: `.tmp/przeladowania/<tag>/wynik.json` + tabela w konsoli. Harness: headless z taktem, `?limitKlatek=60`,
// strażnik meczu użytkownika i ciszy (jak podroz-gra).
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { parseArgs, startChrome, attachLogs, waitFor, evaluate, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';

const args = parseArgs();
const N = Math.max(2, Number(args.wczytania ?? 6));
const TRASA = String(args.trasa || 'przejscia');
const UKLADY = String(args.uklady || 'sol,alfa-centauri').split(',').filter(Boolean);
const TRYB = String(args.tryb || 'worker');
const EXTRA = String(args.query || '');
const tag = String(args.tag || `przeladowania-${TRASA}`);
const out = resolve(repo, '.tmp/przeladowania', tag);
const ROOT = args.root ? resolve(args.root) : repo;
const CISZA = Number(args.cisza ?? 20);
const ODSTEP = Number(args.odstep ?? 3000);
const LIMIT = Number(args.limit ?? 60);
const F5 = String(args.f5 || 'reload');
mkdirSync(out, { recursive: true });
if (process.env.HULLFALL_HARNESS_TAKT === undefined) process.env.HULLFALL_HARNESS_TAKT = '1';
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
const IGNORE = /favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/;
const ALLOC = /could not be allocated|could not be decoded|out of memory|Array buffer allocation failed|RangeError: .*memory/i;

const ps = (cmd, timeout = 60000) => new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd],
  { maxBuffer: 64 << 20, windowsHide: true, timeout }, (err, stdout) => ok(String(stdout || ''))));
const meczTrwa = () => new Promise((ok) => execFile('tasklist', [], { windowsHide: true, timeout: 20000, maxBuffer: 16 << 20 },
  (err, stdout) => ok(/League of Legends\.exe|rs2client\.exe|forzahorizon6\.exe/i.test(String(stdout || '')))));

/** Cudzy Chrome / Electron z portem debugowania = maszyna zajęta (reguła ciszy sesji strefy). */
async function czekajNaCisze() {
  if (!(CISZA > 0)) return { pominieta: true };
  const t0 = Date.now();
  let quietFrom = Date.now();
  for (;;) {
    const txt = await ps(`Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='electron.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.ParentProcessId)|$($_.CommandLine)" }`);
    const rows = txt.split(/\r?\n/).map((l) => l.split('|')).filter((p) => p.length >= 3);
    const busy = rows.filter((p) => /--remote-debugging-port=\d+/.test(p.slice(2).join('|')) && Number(p[1]) !== process.pid);
    if (busy.length) {
      if (Date.now() - t0 > 1800 * 1000) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: true };
      console.log(`cisza: zajęte — cudzy Chrome (${busy.length})`);
      await sleep(15000);
      quietFrom = Date.now();
      continue;
    }
    if (Date.now() - quietFrom >= CISZA * 1000) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: false };
    await sleep(5000);
  }
}

const MB = (b) => +(b / 1048576).toFixed(1);
/** Próbka pamięci: procesy tej przeglądarki (potomkowie node), proces GPU, karta, system. */
async function probka() {
  const txt = await ps(`
$p = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; ppid = $_.ParentProcessId; priv = $_.PrivatePageCount; ws = $_.WorkingSetSize; typ = if ($_.CommandLine -match '--type=([a-z-]+)') { $matches[1] } else { 'browser' }; util = if ($_.CommandLine -match '--utility-sub-type=([A-Za-z.]+)') { $matches[1] } else { '' } } }
$os = Get-CimInstance Win32_OperatingSystem
$c = (Get-Counter '\\GPU Process Memory(*)\\Dedicated Usage','\\GPU Process Memory(*)\\Shared Usage','\\GPU Adapter Memory(*)\\Dedicated Usage','\\GPU Adapter Memory(*)\\Shared Usage' -ErrorAction SilentlyContinue).CounterSamples | ForEach-Object { [pscustomobject]@{ p = $_.Path; v = $_.CookedValue } }
[pscustomobject]@{ procs = @($p); os = @{ freePhysKB = $os.FreePhysicalMemory; totalKB = $os.TotalVisibleMemorySize; freeVirtKB = $os.FreeVirtualMemory; totalVirtKB = $os.TotalVirtualMemorySize }; cnt = @($c) } | ConvertTo-Json -Depth 4 -Compress`);
  let j = null;
  try { j = JSON.parse(txt); } catch { return { blad: txt.slice(0, 300) }; }
  const procs = j.procs || [];
  const kids = new Map();
  for (const p of procs) { if (!kids.has(p.ppid)) kids.set(p.ppid, []); kids.get(p.ppid).push(p); }
  const mine = [];
  const walk = (pid, d) => { for (const k of kids.get(pid) || []) { mine.push(k); if (d < 4) walk(k.pid, d + 1); } };
  walk(process.pid, 0);
  const byTyp = {};
  for (const p of mine) {
    const key = p.typ === 'utility' && p.util ? `utility:${p.util}` : p.typ;
    const t = byTyp[key] || (byTyp[key] = { n: 0, privMB: 0, wsMB: 0 });
    t.n++; t.privMB = +(t.privMB + MB(p.priv)).toFixed(1); t.wsMB = +(t.wsMB + MB(p.ws)).toFixed(1);
  }
  const gpu = mine.find((p) => p.typ === 'gpu-process');
  const sumCnt = (re) => MB((j.cnt || []).filter((c) => re.test(c.p)).reduce((s, c) => s + (c.v || 0), 0));
  const gpuPid = gpu ? gpu.pid : -1;
  return {
    t: new Date().toISOString(),
    gpuPid,
    gpuDedMB: sumCnt(new RegExp(`pid_${gpuPid}_.*dedicated usage$`, 'i')),
    gpuShrMB: sumCnt(new RegExp(`pid_${gpuPid}_.*shared usage$`, 'i')),
    kartaDedMB: sumCnt(/gpu adapter memory\(.*\)\\dedicated usage$/i),
    kartaShrMB: sumCnt(/gpu adapter memory\(.*\)\\shared usage$/i),
    chrome: byTyp,
    rendererPrivMB: byTyp.renderer ? byTyp.renderer.privMB : 0,
    gpuPrivMB: gpu ? MB(gpu.priv) : 0,
    sysWolnaMB: Math.round(j.os.freePhysKB / 1024),
    sysWolnaZatwMB: Math.round(j.os.freeVirtKB / 1024),
    sysRazemMB: Math.round(j.os.totalKB / 1024)
  };
}

const report = { args, trasa: TRASA, tryb: TRYB, root: ROOT, wczytania: [], bladAlokacji: null, cisza: null };
if (await meczTrwa()) { console.error('trwa mecz użytkownika — koniec bez przebiegu'); process.exit(4); }
report.cisza = await czekajNaCisze();
if (report.cisza.zajete) { console.error('maszyna zajęta — koniec bez przebiegu'); process.exit(3); }

const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: Number(args.port || 5611), strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } });
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}`;
// `--chrome "--disable-features=BackForwardCache"` — próba kontrolna bez pamięci podręcznej wstecz / dalej
const chrome = await startChrome({ width: 1600, height: 900, extraArgs: args.chrome ? String(args.chrome).split(' ').filter(Boolean) : [] });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const workerLogs = [];
let msgId = 700000;
const targets = new Map();
cdp.on((msg) => {
  if (msg.method === 'Target.attachedToTarget') {
    targets.set(msg.params.sessionId, msg.params.targetInfo);
    for (const method of ['Runtime.enable', 'Runtime.runIfWaitingForDebugger']) cdp.ws.send(JSON.stringify({ id: ++msgId, method, sessionId: msg.params.sessionId }));
  }
  if (msg.method === 'Target.detachedFromTarget') targets.delete(msg.params.sessionId);
  if (msg.sessionId && msg.method === 'Runtime.consoleAPICalled') workerLogs.push(`[${msg.params.type}] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 2000));
  if (msg.sessionId && msg.method === 'Runtime.exceptionThrown') workerLogs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`.slice(0, 2000));
});
let meczPrzerwal = false;
const straz = setInterval(async () => { if (!meczPrzerwal && await meczTrwa()) { meczPrzerwal = true; console.error('ruszył mecz użytkownika — przerywam'); } }, 15000);
straz.unref?.();

const ev = (e, t = 120000) => evaluate(cdp, e, t);
const READY = '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene && window.PlayerSave)';
const MENU = 'document.readyState === "complete" && (!window.__menuBackdrop || !!window.__menuBackdrop.ready || !!window.RenderWorkerHost)';
const RUNNING = "document.getElementById('loading')?.classList.contains('hidden') && ((window.__frameId || 0) > 30 || ((window.ZoneDev && window.ZoneDev.frames) || 0) > 30)";
const query = `&renderWorker=${TRYB === 'worker' ? 1 : 0}${LIMIT > 0 ? `&limitKlatek=${LIMIT}` : ''}${EXTRA}`;
const allocErr = () => [...logs.all(), ...workerLogs].find((l) => ALLOC.test(l)) || null;
const step = (n) => ev(`window.__harness.step(${n | 0}).then(() => true)`);
const runUntil = async (expr, maxFrames, chunk = 10) => {
  for (let n = 0; n < maxFrames; n += chunk) { if (await ev(expr)) return true; await step(chunk); }
  return !!(await ev(expr));
};
/** Czekanie na stan z przerwaniem przy błędzie alokacji (ekran ładowania wtedy nie schodzi). */
const waitOrAlloc = async (expr, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (meczPrzerwal) throw new Error('mecz użytkownika');
    const a = allocErr();
    if (a) return { alloc: a };
    try { if (await evaluate(cdp, expr, 20000)) return { ok: true }; } catch { /* strona w trakcie nawigacji */ }
    await sleep(400);
  }
  return { timeout: true };
};
const celeCdp = async () => {
  const { targetInfos } = await cdp.send('Target.getTargets');
  const n = {};
  for (const t of targetInfos) n[t.type] = (n[t.type] || 0) + 1;
  return n;
};
const sterta = async () => { try { const h = await cdp.send('Runtime.getHeapUsage'); return MB(h.usedSize); } catch { return null; } };

let nr = 0;
/** Gra ruszyła na nowej stronie: rekord wczytania z próbkami. */
const wczytane = async (jak, t0) => {
  nr++;
  const rec = { nr, jak, uklad: await ev('window.CURRENT_SYSTEM_ID || null'), msDoGry: Date.now() - t0 };
  await ev('window.__harness.hold(true)');
  await step(30);
  await sleep(ODSTEP);
  rec.poStarcie = await probka();
  rec.poStarcie.stertaStronyMB = await sterta();
  rec.poStarcie.cele = await celeCdp();
  report.wczytania.push(rec);
  const p = rec.poStarcie;
  console.log(`#${nr} ${jak} ${rec.uklad}: ${Math.round(rec.msDoGry / 100) / 10} s do gry | GPU ded ${p.gpuDedMB} shr ${p.gpuShrMB} | karta ${p.kartaDedMB} | renderery ${p.rendererPrivMB} MB (${p.chrome.renderer?.n ?? 0}) | GPU prv ${p.gpuPrivMB} | wolna ${p.sysWolnaMB} / zatw ${p.sysWolnaZatwMB} | cele ${JSON.stringify(p.cele)}`);
  return rec;
};
const przedNawigacja = async () => {
  const rec = report.wczytania[report.wczytania.length - 1];
  if (!rec) return;
  rec.przedNawigacja = await probka();
  rec.przedNawigacja.stertaStronyMB = await sterta();
};
const blad = async (gdzie, w) => {
  report.bladAlokacji = { gdzie, nr: nr + 1, komunikat: w.alloc || (w.timeout ? 'limit czekania' : String(w)), probka: await probka(),
    bledyStrony: logs.errors().filter((l) => !IGNORE.test(l)).slice(-12), workerLogi: workerLogs.filter((l) => /error|exception/i.test(l)).slice(-12), cele: await celeCdp() };
  console.log(`BŁĄD przy wczytaniu #${nr + 1} (${gdzie}): ${report.bladAlokacji.komunikat} | wolna ${report.bladAlokacji.probka.sysWolnaMB} MB`);
};
const navigate = async (q) => {
  await przedNawigacja();
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1${q}${query}` });
  const w = await waitOrAlloc(READY, 240000);
  if (!w.ok) { await blad(`strona ${q}`, w); return null; }
  await waitFor(cdp, MENU, 240000, 500);
  return t0;
};
const reload = async () => {
  await przedNawigacja();
  const t0 = Date.now();
  await ev('(() => { window.__przedF5 = true; return true; })()');
  await cdp.send('Page.reload', { ignoreCache: false });
  const w = await waitOrAlloc(`!window.__przedF5 && ${READY}`, 240000);
  if (!w.ok) { await blad('F5 (reload)', w); return null; }
  await waitFor(cdp, MENU, 240000, 500);
  return t0;
};
const startGry = async (jak, t0, how) => {
  if (how === 'nowa') {
    await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
    await sleep(700);
    await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  } else {
    await ev('(() => { document.getElementById("btn-load-game").click(); return true; })()');
  }
  const w = await waitOrAlloc(RUNNING, 300000);
  if (!w.ok) { await blad(`start gry (${jak})`, w); return null; }
  return wczytane(jak, t0);
};

try {
  await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0'); } catch {}\nwindow.__HARNESS_SEED__ = ${0x5eed4243};\n${INJECT}` });
  report.przedStartem = await probka();
  const p0 = report.przedStartem;
  console.log(`przed startem: GPU ded ${p0.gpuDedMB} | karta ${p0.kartaDedMB} | wolna ${p0.sysWolnaMB} / zatw ${p0.sysWolnaZatwMB} MB`);
  // 1. pierwsze wczytanie
  let t0 = await navigate(`&uklad=${UKLADY[0]}`);
  let ok = t0 != null && await startGry('nowa gra', t0, 'nowa');
  let k = 0;
  while (ok && nr < N && !meczPrzerwal) {
    if (TRASA === 'strony') {
      k++;
      t0 = await navigate(`&uklad=${UKLADY[k % UKLADY.length]}`);
      ok = t0 != null && await startGry('strona, nowa gra', t0, 'nowa');
      continue;
    }
    // przylot do drugiego układu z przeładowaniem (przejście `arrive`, przeładowanie w `hold`)
    k++;
    const cel = UKLADY[k % UKLADY.length];
    const rog = k % 4;
    await ev(`window.ZoneDev.toCorner(${rog})`);
    await step(30);
    const dep = await ev(`window.ZoneDev.depart(${rog})`);
    if (dep !== null) { report.bladTrasy = { krok: 'wylot', dep }; console.log('wylot odmówiony:', dep); break; }
    if (!await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', 1500)) { report.bladTrasy = { krok: 'wylot — strefa nie weszła' }; break; }
    await ev(`window.ZoneDev.toJumpPoint(${JSON.stringify(cel)}, ${(rog + 1) % 4})`);
    await step(20);
    await przedNawigacja();
    const arr = await ev('window.ZoneDev.arrive()');
    if (arr !== null) { report.bladTrasy = { krok: 'przylot', arr }; console.log('przylot odmówiony:', arr); break; }
    t0 = Date.now();
    await ev('(() => { window.__harness.step(240); return true; })()');
    let w = await waitOrAlloc(`window.CURRENT_SYSTEM_ID === ${JSON.stringify(cel)} && ${READY}`, 240000);
    if (!w.ok) { await blad(`przylot do ${cel}`, w); break; }
    w = await waitOrAlloc(RUNNING, 300000);
    if (!w.ok) { await blad(`przylot do ${cel}: start gry`, w); break; }
    await wczytane(`przylot (przeładowanie przejścia)`, t0);
    await runUntil('!window.ZoneDev.stats().transition', 600);
    if (nr >= N) break;
    // F5 w układzie: zapis z `beforeunload`, „Wczytaj”. `--f5 reload` (domyślnie) — przeładowanie jak klawisz F5 gracza
    // (bez nowego wpisu historii); `--f5 navigate` — nawigacja do adresu bez `?uklad=` jak podroz-gra (nowy wpis
    // historii: stara strona może zostać w bfcache — jak przy wpisaniu adresu w pasek)
    t0 = F5 === 'navigate' ? await navigate('') : await reload();
    ok = t0 != null && await startGry('F5 + Wczytaj', t0, 'wczytaj');
  }
  if (meczPrzerwal) report.przerwane = 'mecz użytkownika';
} catch (e) {
  report.wyjatek = String(e?.stack || e);
  console.log('wyjątek:', report.wyjatek.slice(0, 400));
  try { report.probkaPrzyWyjatku = await probka(); } catch { /* bez */ }
} finally {
  clearInterval(straz);
  report.bledyStrony = logs.errors().filter((l) => !IGNORE.test(l)).slice(0, 30);
  report.bledyWorkera = workerLogs.filter((l) => /^\[(error|exception)\]/.test(l)).slice(0, 30);
  writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`wynik: ${join(out, 'wynik.json')}`);
  await chrome.close();
  await server.close();
}
