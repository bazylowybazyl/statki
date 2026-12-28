// Narzędzia node dla dema rdzenia: Vite (dev server) + headless Chrome przez
// DevTools Protocol (WebSocket z Node 22, bez zależności). Wzorzec:
// scripts/halo-ring-shots.mjs. Uruchamiają i sprzątają WŁASNE procesy.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, readdirSync, renameSync, readFileSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { tmpdir, freemem } from 'node:os';
import { fileURLToPath } from 'node:url';
import { KolejkaChrome, StraznikBezczynnosci, limitChrome, limitCiszyMs } from './kolejka-chrome.js';
import { argPortuChrome, czekajNaKarteChrome } from './port-chrome.js';

export const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// KOLEJKA CHROME NA CAŁY KOMPUTER (dema/kolejka-chrome.js): jeden proces narzędzi z Chrome naraz (HULLFALL_CHROME_MAX),
// drugi tylko demo obok dema przy 10 GB wolnego RAM (`rodzajPrzebiegu`).
// Miejsce bierze `czekajNaMiejsceChrome(profil)` przed spawn, oddaje `closeChrome` (albo wyjście procesu). Chrome-sieroty
// martwego wpisu (node ubity twardo, Chrome został) — ubijane i ich profil precz.
const _kolejka = new KolejkaChrome({
  rodzaj: () => rodzajPrzebiegu(),
  sieroty: (profile) => {
    for (const p of killOrphanChromes(profile.filter((p) => PROFIL_RE.test(basename(p)) && existsSync(p)))) {
      try { rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* usunie go sweepStaleProfiles */ }
    }
  }
});
/** Miejsca w kolejce żywych Chrome tego procesu: profil → uchwyt. */
const _miejsca = new Map();

/**
 * Czeka na miejsce w kolejce Chrome narzędzi (cały komputer) i wiąże je z profilem — `closeChrome(…, profil)` je odda.
 * Wołać PRZED spawn Chrome.
 */
export async function czekajNaMiejsceChrome(profile) {
  const m = await _kolejka.zajmij();
  m.profil(profile);
  _miejsca.set(profile, m);
  if (limitChrome() === 1) await _pamiec();
  return m;
}

const RE_GRA = /gra\.html|__gra\b/, RE_DEMO = /dema\/[\w-]+\.html|__(?:cytadela|budowa|podglad)\b/;
const RE_POMIAR = /pomiar|wydajno|gpuFrameMs|gpuComputeMs|\bp9[59]\b|\bfps\b/i;
const _tekst = (plik) => { try { return readFileSync(plik, 'utf8'); } catch { return null; } };
const _bezKomentarzy = (t) => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/\s.*$/gm, ' ');

/**
 * Czy przebieg może dzielić komputer z drugim demem: 'demo' albo 'sam'. 'demo' tylko dla skryptu strony dema, który ani w kodzie,
 * ani w argumentach, ani w plikach podanych w argumentach (plan, scenariusz) nie woła gry i niczego nie mierzy — drugi Chrome
 * zmienia liczby pomiaru. Niepewne = 'sam'. `HULLFALL_CHROME_RODZAJ` (demo / sam) rozstrzyga ręcznie.
 */
export function rodzajPrzebiegu(argv = process.argv.slice(1), env = process.env) {
  if (env.HULLFALL_CHROME_RODZAJ) return env.HULLFALL_CHROME_RODZAJ === 'demo' ? 'demo' : 'sam';
  const [skrypt, ...reszta] = argv, t = skrypt ? _tekst(skrypt) : null;
  if (t === null || /-gra\.mjs$/.test(skrypt) || !RE_DEMO.test(t) || RE_POMIAR.test(argv.join(' '))) return 'sam';
  const pliki = reszta.filter((a) => /\.(?:mjs|js|json|txt)$/.test(a)).map(_tekst).filter((x) => x !== null);
  return [t, ...pliki].some((x) => RE_GRA.test(x) || RE_POMIAR.test(_bezKomentarzy(x))) ? 'sam' : 'demo';
}

/** Wolna pamięć [GB], na którą czeka start Chrome: gra (szczyt ładowania ok. 9, w grze 7), demo (zmierzone 4–4,7). */
export const RAM_GRA_GB = 8, RAM_DEMO_GB = 5.5;
/**
 * Ile wolnej pamięci potrzebuje ten skrypt: `HULLFALL_CHROME_RAM` albo z tekstu skryptu — mniej tylko wtedy, gdy otwiera
 * stronę dema i nigdzie nie woła gry. Niepewne = jak gra.
 */
export function potrzebaGB(skrypt = process.argv[1], env = process.env) {
  const n = Number(env.HULLFALL_CHROME_RAM);
  if (n > 0) return n;
  const t = _tekst(skrypt);
  if (t === null || RE_GRA.test(t) || /-gra\.mjs$/.test(skrypt)) return RAM_GRA_GB;
  // adres bywa w pliku poleceń, nie w skrypcie — wtedy demo poznać po zaczepie strony miasta
  return RE_DEMO.test(t) ? RAM_DEMO_GB : RAM_GRA_GB;
}

/**
 * Tryb ostrożny (HULLFALL_CHROME_MAX=1): czeka jeszcze na wolną pamięć [GB]: gra brała 11 GB, po odchudzeniu mniej (cel 7). Miejsce już trzyma,
 * dzięki czemu sceny Blendera toru (`blokada.py`) nie startują obok. Po kwadransie rusza mimo to, żeby nie stanąć na dobre.
 */
async function _pamiec(potrzeba = potrzebaGB(), limitMs = 15 * 60_000) {
  const t0 = Date.now(), wolne = () => freemem() / 2 ** 30;
  if (wolne() >= potrzeba) return;
  process.stderr.write(`[kolejka Chrome] czekam na pamięć: wolne ${wolne().toFixed(1)} GB, potrzeba ${potrzeba}\n`);
  while (wolne() < potrzeba && Date.now() - t0 < limitMs) await new Promise((r) => setTimeout(r, 2000));
}

/** Oddaje miejsce bez zamykania Chrome (start się nie udał przed spawn); zwykle robi to `closeChrome`. */
export function oddajMiejsceChrome(profile) {
  const m = _miejsca.get(profile);
  if (!m) return;
  _miejsca.delete(profile);
  m.zwolnij();
}

// BEZCZYNNY CHROME ODDAJE MIEJSCE: minuta bez poleceń, a ktoś czeka w kolejce → Chrome się zamyka (sesje sterowane plikami
// trzymały miejsce po ostatnim zrzucie jeszcze 100–240 s). Praca = polecenie CDP w toku albo wysłane oraz `sleep` od
// `SEN_PRACY_MS` w górę (pomiar, który celowo stoi). Liczy się cały proces: przy dwóch Chrome drugi nie ginie, gdy pracuje
// pierwszy. HULLFALL_CHROME_CISZA — sekundy, 0 = wyłączone.
const SEN_PRACY_MS = 5000;
let _sny = 0, _snyNr = 0;
/** Połączenia i strażnicy żywych Chrome tego procesu: profil → { cdp, straznik }. */
const _polaczenia = new Map();

function _stanPracy() {
  let wToku = _sny > 0, licznik = _snyNr;
  for (const { cdp } of _polaczenia.values()) { if (cdp.pending.size) wToku = true; licznik += cdp.id; }
  return { wToku, licznik };
}

/** Wołane przez `startChrome` po połączeniu; `closeChrome` zdejmuje strażnika. */
export function pilnujBezczynnosci(chrome, ws, cdp, profile) {
  if (limitChrome() <= 0 || limitCiszyMs() <= 0) return;
  const straznik = new StraznikBezczynnosci({
    stan: _stanPracy,
    ktosCzeka: () => _kolejka.ktosCzeka(),
    zamknij: (ms) => {
      const powod = `Chrome zamknięte: ${Math.round(ms / 1000)} s bez poleceń, a inne sesje czekały w kolejce. Przygotuj polecenia i uruchom narzędzie jeszcze raz.`;
      process.stderr.write(`[kolejka Chrome] ${powod}\n`);
      cdp.zerwij(powod);
      closeChrome(chrome, ws, profile).catch(() => { /* profil usunie sweepStaleProfiles */ });
    }
  });
  _polaczenia.set(profile, { cdp, straznik });
  straznik.start();
}

// PROFILE CHROME NARZĘDZI W %TEMP% (2026-12-08: 60 porzuconych profili po 0,4–0,8 GB, ~22 GB na C:). Profil znika
// w `closeChrome`, ale nie, gdy przebieg nie dojdzie do zamknięcia (limit `timeout`, `taskkill`, wyjątek) albo gdy
// procesy potomne Chrome (GPU, renderer) trzymają jeszcze pliki. Stąd: zamknięcie zabija CAŁE drzewo procesów, wyjście
// procesu node sprząta żywe profile, a każdy start Chrome usuwa porzucone profile starsze niż `PROFIL_STARY_MS`.
// AGENT: nowe miejsce, które startuje Chrome z profilem w %TEMP%, nazywa go `webgpu-cdp-<Date.now()>-<los>` (albo
// `rdzen-cdp-…`), przed spawn czeka na `czekajNaMiejsceChrome(profile)` (kolejka na cały komputer), woła
// `trackChromeProfile(chrome, profile)` i `sweepStaleProfiles()`, port i kartę bierze z `port-chrome.js` (portu nie
// losuje), a zamyka przez `closeChrome`.
const PROFIL_RE = /^(?:webgpu-cdp|rdzen-cdp)-(\d{12,})-[a-z0-9]+(\.usuwany)?$/;
const PROFIL_STARY_MS = 3 * 3600 * 1000;
/** Żywe profile tego procesu: ścieżka → proces Chrome. */
const _zywe = new Map();

/** Zabija proces Chrome z potomkami (na Windows `chrome.kill()` kończy tylko proces główny). */
function killChromeTree(chrome) {
  if (!chrome?.pid || chrome.exitCode !== null || chrome.signalCode !== null) return;
  if (process.platform === 'win32') {
    try { spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true, timeout: 10000 }); } catch { /* */ }
  }
  try { chrome.kill(); } catch { /* */ }
}

/** Rejestruje profil żywego Chrome: wyjście procesu node (także po wyjątku i Ctrl+C) zabije Chrome i usunie profil. */
export function trackChromeProfile(chrome, profile) {
  if (profile) _zywe.set(profile, chrome);
}

process.once('exit', () => {
  for (const [profile, chrome] of _zywe) {
    killChromeTree(chrome);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* zostaje — usunie go sweepStaleProfiles */ }
  }
  _kolejka.zwolnijSync();   // miejsce w kolejce Chrome (także bilet procesu, który jeszcze czekał)
});
// Ctrl+C / zamknięcie konsoli: bez własnej obsługi sygnału w skrypcie node kończy proces BEZ zdarzenia 'exit'. Gdy
// skrypt ma własną obsługę, decyduje ona (tu nic nie robimy).
for (const [sig, kod] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
  try { process.on(sig, () => { if (process.listenerCount(sig) === 1) process.exit(kod); }); } catch { /* sygnał niedostępny */ }
}

/**
 * Usuwa porzucone profile narzędzi z %TEMP%: starsze niż `maxAgeMs` (wiek z nazwy) i NIEUŻYWANE — profil najpierw
 * zmienia nazwę na `….usuwany`; na Windows to się nie udaje, póki Chrome trzyma w nim otwarte pliki (działający
 * przebieg innej sesji zostaje nietknięty). Zwraca liczbę usuniętych.
 */
export function sweepStaleProfiles({ maxAgeMs = PROFIL_STARY_MS, dir = tmpdir(), sieroty = true } = {}) {
  let names;
  try { names = readdirSync(dir); } catch { return 0; }
  const now = Date.now();
  let n = 0;
  const zajete = [];
  const usun = (p) => { try { rmSync(p, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); n++; } catch { /* następnym razem */ } };
  for (const name of names) {
    const m = PROFIL_RE.exec(name);
    if (!m) continue;
    const p = join(dir, name);
    if (_zywe.has(p)) continue;
    if (m[2]) { usun(p); continue; }
    if (now - Number(m[1]) < maxAgeMs) continue;
    try { renameSync(p, `${p}.usuwany`); } catch { zajete.push(p); continue; }   // w użyciu albo brak praw — zostaje
    usun(`${p}.usuwany`);
  }
  // Stary profil w użyciu: Chrome, którego proces node padł twardo (`timeout`, `taskkill` — bez zdarzenia 'exit'),
  // działa dalej sam i trzyma pamięć (10–30 GB z WebGPU). Sierotę (rodzic nie żyje albo to już inny proces) zabijamy.
  if (sieroty && zajete.length && process.platform === 'win32') {
    for (const p of killOrphanChromes(zajete)) {
      try { renameSync(p, `${p}.usuwany`); usun(`${p}.usuwany`); } catch { /* następnym razem */ }
    }
  }
  return n;
}

/**
 * Windows: procesy główne Chrome z `--user-data-dir` z listy `profiles`, których rodzic nie żyje, nie jest node.exe
 * albo powstał PO Chrome (numer procesu użyty ponownie) — zabija ich drzewo. Zwraca profile zabitych.
 */
function killOrphanChromes(profiles) {
  const ps = "Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine, @{n='t';e={$_.CreationDate.ToFileTimeUtc()}} | ConvertTo-Json -Compress";
  let lista;
  try {
    const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true, timeout: 20000, maxBuffer: 64 * 1024 * 1024 });
    lista = JSON.parse(r.stdout || '[]');
  } catch { return []; }
  const byPid = new Map(lista.map((p) => [p.ProcessId, p]));
  const zabite = [];
  for (const prof of profiles) {
    const glowny = lista.find((p) => p.Name === 'chrome.exe' && p.CommandLine && !p.CommandLine.includes('--type=')
      && p.CommandLine.includes(`--user-data-dir=${prof}`));
    if (!glowny) continue;
    const rodzic = byPid.get(glowny.ParentProcessId);
    const sierota = !rodzic || rodzic.Name !== 'node.exe' || rodzic.t > glowny.t;
    if (!sierota) continue;
    try { spawnSync('taskkill', ['/PID', String(glowny.ProcessId), '/T', '/F'], { stdio: 'ignore', windowsHide: true, timeout: 10000 }); } catch { continue; }
    zabite.push(prof);
  }
  // chwila na zwolnienie plików przez zabite procesy (sprzątanie jest synchroniczne)
  if (zabite.length) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 800);
  return zabite;
}

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
].find((p) => existsSync(p));

export const sleep = (ms) => {
  if (!(ms >= SEN_PRACY_MS)) return new Promise((r) => setTimeout(r, ms));
  _sny++;
  return new Promise((r) => setTimeout(() => { _sny--; _snyNr++; r(); }, ms));
};

export class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = [];
    /** Powód zerwania (Chrome zamknięte przez strażnika) — kolejne polecenia od razu kończą się tym błędem. */
    this.zerwane = null;
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { ok, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else ok(msg.result);
      } else if (msg.method) {
        for (const h of this.handlers) h(msg);
      }
    });
  }
  send(method, params = {}) {
    if (this.zerwane) return Promise.reject(new Error(this.zerwane));
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((ok, reject) => this.pending.set(id, { ok, reject }));
  }
  on(fn) { this.handlers.push(fn); }
  zerwij(powod) {
    this.zerwane = powod;
    for (const { reject } of this.pending.values()) reject(new Error(powod));
    this.pending.clear();
  }
}

export async function evaluate(cdp, expression, timeout = 120000) {
  const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  return res.result.value;
}

export async function startVite(port = 5260) {
  const { createServer } = await import('vite');
  // Bez HMR i obserwowania plików: równoległe sesje edytują moduły gry, a pełny
  // reload strony w trakcie scenariusza gubił window.__rdzen.
  const server = await createServer({ root: repo, logLevel: 'error', server: { port, strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } });
  await server.listen();
  const base = `http://localhost:${server.httpServer.address().port}`;
  return { server, base };
}

/**
 * @param {object} o { width, height, gpu: 'd3d11' | 'swiftshader', webgpu: bool }
 */
export async function startChrome(o = {}) {
  if (!CHROME) throw new Error('Nie znaleziono chrome.exe');
  const W = o.width || 1920;
  const H = o.height || 1080;
  try { sweepStaleProfiles(); } catch { /* sprzątanie nie blokuje startu */ }
  const profile = join(tmpdir(), `rdzen-cdp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  await czekajNaMiejsceChrome(profile);   // kolejka na cały komputer — najwyżej 2 Chrome narzędzi naraz
  mkdirSync(profile, { recursive: true });
  const gpuFlags = o.gpu === 'swiftshader'
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
  const args = [
    '--headless=new', argPortuChrome(profile), `--user-data-dir=${profile}`,
    ...gpuFlags, '--enable-webgl', '--disable-gpu-vsync', '--disable-frame-rate-limit',
    '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', '--mute-audio',
    // Bez pamięci „wstecz / dalej”: przy przejściu na inny adres stara gra zostawała w pamięci (17 GB na każde wczytanie).
    '--disable-features=BackForwardCache',
    ...(o.webgpu !== false ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU'] : []),
    `--window-size=${W},${H}`, 'about:blank'
  ];
  let chrome;
  try { chrome = spawn(CHROME, args, { stdio: 'ignore' }); } catch (e) { oddajMiejsceChrome(profile); throw e; }
  trackChromeProfile(chrome, profile);
  let target;
  try { target = await czekajNaKarteChrome(profile, { proces: chrome }); } catch (e) { await closeChrome(chrome, null, profile); throw e; }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok) => ws.addEventListener('open', ok));
  const cdp = new Cdp(ws);
  const logs = [];
  cdp.on((msg) => {
    if (msg.method === 'Runtime.consoleAPICalled') {
      const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
      logs.push(`[${msg.params.type}] ${text}`.slice(0, 3000));
    }
    if (msg.method === 'Runtime.exceptionThrown') logs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`);
  });
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  pilnujBezczynnosci(chrome, ws, cdp, profile);
  return {
    cdp, logs,
    close: () => closeChrome(chrome, ws, profile)
  };
}

/**
 * Zamyka Chrome i USUWA jego profil z %TEMP% (~60 MB z pamięcią shaderów na przebieg). Bez tego profile zostawały:
 * 2026-09-28 w nocy ~1000 porzuconych profili zapełniło dysk C: (harness padł z ENOSPC).
 */
export async function closeChrome(chrome, ws, profile) {
  _polaczenia.get(profile)?.straznik.stop();
  _polaczenia.delete(profile);
  try { ws?.close(); } catch { /* */ }
  const exited = new Promise((ok) => { if (chrome.exitCode !== null || chrome.signalCode !== null) ok(); else chrome.once('exit', ok); });
  // całe drzewo: proces GPU i renderery trzymały pliki profilu po śmierci procesu głównego — rmSync się nie udawał
  killChromeTree(chrome);
  await Promise.race([exited, sleep(5000)]);
  if (profile) {
    oddajMiejsceChrome(profile);   // po ubiciu drzewa — pamięć Chrome już oddana
    _zywe.delete(profile);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* zostaje w %TEMP% — usunie go sweepStaleProfiles */ }
  }
}

export async function navigateAndWait(cdp, url, readyExpr, timeoutMs = 120000) {
  await cdp.send('Page.navigate', { url });
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    await sleep(200);
    try { if (await evaluate(cdp, readyExpr)) return true; } catch { /* ładuje się */ }
  }
  return false;
}
