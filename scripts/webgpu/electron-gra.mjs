// NOWA GRA W PACZCE ELECTRONA (reguła `electron-wydanie`): build jak `npm run package` (`vite build` → `dist/`), start
// gry z `dist/` w Electronie z repo (kopia `electron/main.js` z podmianami: osobny profil w %TEMP% — zapisy gracza
// w `Dokumenty\HULLFALL` nietknięte, okno bez fokusu, bez dźwięku), czas do gotowej gry, brakujące pliki (404 / brak
// pliku w `app://`), błędy konsoli, pipeline'y synchroniczne po starcie, zrzut. Porównanie z przeglądarką: `--tryb build`
// (Chrome headless, ten sam `dist/` z serwera statycznego) i `--tryb dev` (Chrome headless, serwer Vite jak w pracy).
//
//   node scripts/webgpu/electron-gra.mjs [--tryb electron|build|dev] [--bez-buildu] [--razy 2] [--rozm 1600x900]
//                                        [--out .tmp/electron-gra] [--query a=b]
//
// --razy N (Electron): N startów z TYM SAMYM profilem, zamykanych zwyczajnie (okno → koniec aplikacji) — drugi i dalsze
// z pamięcią shaderów Chromium na dysku, jak u gracza przy kolejnym uruchomieniu.
// Kod wyjścia 1: gra nie wstała, brakujące pliki, błędy konsoli albo pipeline'y synchroniczne.
// Electron to Chromium z GPU jak Chrome narzędzi — idzie przez kolejkę Chrome na cały komputer (`dema/kolejka-chrome.js`).
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { startChrome, startStaticServer, attachLogs, evaluate, sleep, parseArgs, repo, screenshotPng, startVite, writeJson } from './wspolne.mjs';
import { Cdp, closeChrome, trackChromeProfile, sweepStaleProfiles, czekajNaMiejsceChrome, oddajMiejsceChrome } from '../../dema/rdzen-cdp.js';
import { argPortuChrome, czekajNaKarteChrome } from '../../dema/port-chrome.js';

const args = parseArgs();
const TRYB = args.tryb || 'electron';
if (!['electron', 'build', 'dev'].includes(TRYB)) throw new Error(`--tryb: electron | build | dev (jest: ${TRYB})`);
const RAZY = Math.max(1, Number(args.razy) || 1);
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/electron-gra');
const DIST = resolve(repo, 'dist');
const QUERY = args.query ? `?${args.query}` : '';
const LIMIT_MS = 240000;
mkdirSync(out, { recursive: true });

const raport = { czas: new Date().toISOString(), tryb: TRYB, rozm: [W, H], przebiegi: [] };
let kod = 0;

function rozmiarKatalogu(dir) {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    n += e.isDirectory() ? rozmiarKatalogu(p) : statSync(p).size;
  }
  return n;
}

// ── Build (jak `npm run package`: vite build z vite.config.js → dist/) ──────────────────────────────────────────
if (TRYB !== 'dev' && args['bez-buildu'] !== '1') {
  const { build } = await import('vite');
  const t0 = Date.now();
  console.log('vite build → dist/ …');
  await build({ root: repo, configFile: join(repo, 'vite.config.js'), logLevel: 'warn' });
  raport.buildMs = Date.now() - t0;
  console.log(`build ${(raport.buildMs / 1000).toFixed(1)} s`);
}
if (TRYB !== 'dev') {
  if (!existsSync(join(DIST, 'gra.html'))) throw new Error('dist/gra.html nie istnieje — build bez strony gry (vite.config.js, `build.rollupOptions.input`)');
  raport.distMB = Math.round(rozmiarKatalogu(DIST) / 1048576);
  console.log(`dist/: ${raport.distMB} MB`);
}

// ── Wspólny przebieg: nawigacja na grę, gotowość, liczby startu, chwila gry, zrzut ──────────────────────────────
async function gotowosc(cdp) {
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await evaluate(cdp, `(() => { const h = window.__gra; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) return Date.now() - t0;
    if (Date.now() - t0 > LIMIT_MS) throw new Error(`gra nie wstała w ${LIMIT_MS / 1000} s`);
    await sleep(250);
  }
}

async function przebieg(nazwa, cdp, L, url, extra = {}) {
  const p = { nazwa, url, ...extra };
  console.log(`[${nazwa}] ${url}`);
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url });
  try {
    p.gotowoscMs = await gotowosc(cdp);
    p.odNawigacjiMs = Date.now() - t0;
    const s = JSON.parse(await evaluate(cdp, 'JSON.stringify(window.__gra.stats())', 60000));
    p.czasy = s.czasy; p.pipelineSyncStart = s.pipelineSync; p.bledyGry = s.bledy; p.uwagi = s.uwagi;
    await sleep(4000);   // chwila gry w prawdziwych klatkach (Electron: okno na ekranie, rAF w takcie monitora)
    const s2 = JSON.parse(await evaluate(cdp, 'JSON.stringify(window.__gra.stats())', 60000));
    p.pipelineSync = s2.pipelineSync; p.pipelineSyncNazwy = s2.pipelineSyncNazwy; p.klatka = s2.klatka;
    const plik = join(out, `${nazwa}.png`);
    await screenshotPng(cdp, plik);
    p.zrzut = relative(repo, plik).replace(/\\/g, '/');
  } catch (e) {
    p.blad = String(e?.message || e);
  }
  p.konsola = L.errors();
  p.braki = p.konsola.filter((l) => /^\[(http 404|net)\]/.test(l) || /\[app:\/\/\] brak pliku/.test(l));
  const zle = !!p.blad || p.braki.length > 0 || p.konsola.length > 0 || (p.bledyGry || []).length > 0 || p.pipelineSync > 0;
  if (zle) kod = 1;
  console.log(`[${nazwa}] ${p.blad ? `BŁĄD: ${p.blad}` : `gotowa w ${(p.gotowoscMs / 1000).toFixed(1)} s (ładowanie w grze ${((p.czasy?.ladowanieMs || 0) / 1000).toFixed(1)} s)`}`
    + `; braki ${p.braki.length}; błędy konsoli ${p.konsola.length}; błędy gry ${(p.bledyGry || []).length}; pipeline'y sync ${p.pipelineSync ?? '?'}`);
  for (const l of p.konsola.slice(0, 25)) console.log(`   ${l.slice(0, 300)}`);
  raport.przebiegi.push(p);
  return p;
}

// ── Electron: kopia main.js z podmianami (ten sam schemat app://, nagłówki, preload) ──────────────────────────────
function mainElectrona(dist, profil) {
  let src = readFileSync(join(repo, 'electron/main.js'), 'utf8');
  const sub = (from, to) => {
    if (!src.includes(from)) throw new Error(`electron/main.js: brak fragmentu „${from.slice(0, 60)}” — narzędzie do poprawy`);
    src = src.replace(from, to);
  };
  sub("const DIST_ROOT = path.resolve(__dirname, '../dist');", `const DIST_ROOT = ${JSON.stringify(dist)};`);
  sub("const USER_DATA_DIR = path.join(app.getPath('documents'), 'HULLFALL');", `const USER_DATA_DIR = ${JSON.stringify(profil)};`);
  sub('migrateLegacySaves();\n', '// narzędzie electron-gra: bez migracji zapisów\n');
  sub("const { app, BrowserWindow, ipcMain, net, protocol, session } = require('electron');",
    "const { app, BrowserWindow, ipcMain, net, protocol, session } = require('electron');\n"
    + "// narzędzie electron-gra: zasłonięte okno nie traci klatek, bez dźwięku z głośników\n"
    + "app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');\napp.commandLine.appendSwitch('mute-audio');");
  sub('    width: 1280,\n    height: 800,', `    width: ${W},\n    height: ${H},\n    useContentSize: true,\n    show: false,`);
  sub('      webSecurity: true,', '      webSecurity: true,\n      backgroundThrottling: false,');
  // pusta strona na start: narzędzie podpina CDP (sieć, konsola), potem samo prowadzi okno na grę
  sub('win.loadURL(`${APP_SCHEME}://${APP_HOST}/gra.html`);', "win.loadURL('about:blank');\n  win.showInactive();");
  return src;
}

async function uruchomElectron(profil, appDir, nr) {
  const exe = join(repo, 'node_modules/electron/dist/electron.exe');
  if (!existsSync(exe)) throw new Error('brak node_modules/electron/dist/electron.exe — `node node_modules/electron/install.js`');
  const dane = join(profil, 'dane');   // userData z mainElectrona — tu Electron zapisuje swój port
  const t0 = Date.now();
  const proc = spawn(exe, [argPortuChrome(dane), appDir], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: false });
  trackChromeProfile(proc, profil);
  const glowny = [];
  const czytaj = (b) => { for (const l of String(b).split(/\r?\n/)) if (l.trim()) glowny.push(l.slice(0, 400)); };
  proc.stdout.on('data', czytaj); proc.stderr.on('data', czytaj);
  let target;
  try { target = await czekajNaKarteChrome(dane, { nazwa: `Electron (start ${nr})`, proces: proc, proby: 160 }); }
  catch (e) { await closeChrome(proc, null, null); throw e; }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok) => ws.addEventListener('open', ok));
  const cdp = new Cdp(ws);
  const logs = [];
  cdp.on((msg) => {
    if (msg.method === 'Runtime.consoleAPICalled') logs.push(`[${msg.params.type}] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 3000));
    if (msg.method === 'Runtime.exceptionThrown') logs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`);
  });
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  const L = await attachLogs({ cdp, logs });
  // brak pliku w protokole app:// loguje proces główny (`[app://] brak pliku: …`) — do listy błędów
  const errors0 = L.errors;
  L.errors = () => [...errors0(), ...glowny.filter((l) => /\[app:\/\/\] brak pliku/.test(l))];
  return { proc, ws, cdp, L, startMs: Date.now() - t0, glowny };
}

/** Zamknięcie zwyczajne (okno → `window-all-closed` → `app.quit`): Chromium dopisuje pamięć shaderów na dysk. */
async function zamknijZwyczajnie(e) {
  const koniec = new Promise((ok) => { if (e.proc.exitCode !== null) ok(); else e.proc.once('exit', ok); });
  try { await evaluate(e.cdp, 'window.close(), 1', 5000); } catch { /* okno już się zamyka */ }
  const t = await Promise.race([koniec.then(() => 'ok'), sleep(20000).then(() => 'limit')]);
  if (t === 'limit') console.log('   Electron nie zamknął się w 20 s — ubijam');
  try { e.ws.close(); } catch { /* */ }
}

try {
  if (TRYB === 'electron') {
    try { sweepStaleProfiles(); } catch { /* sprzątanie nie blokuje startu */ }
    // profil = katalog danych Electrona (pamięć shaderów, localStorage); nazwa jak profile Chrome narzędzi — porzucony
    // usunie `sweepStaleProfiles`; aplikacja (kopia main.js) w podkatalogu profilu, znika razem z nim
    const profil = join(tmpdir(), `webgpu-cdp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    await czekajNaMiejsceChrome(profil);
    try {
      const appDir = join(profil, 'aplikacja');
      mkdirSync(appDir, { recursive: true });
      writeFileSync(join(appDir, 'main.js'), mainElectrona(DIST, join(profil, 'dane')));
      writeFileSync(join(appDir, 'preload.js'), readFileSync(join(repo, 'electron/preload.js'), 'utf8'));
      writeFileSync(join(appDir, 'package.json'), JSON.stringify({ name: 'hullfall-electron-gra', main: 'main.js' }));
      for (let i = 1; i <= RAZY; i++) {
        const e = await uruchomElectron(profil, appDir, i);
        try {
          await przebieg(`electron-${i}`, e.cdp, e.L, `app://bundle/gra.html${QUERY}`, { startElectronaMs: e.startMs, profil: i === 1 ? 'nowy' : 'ten sam (pamięć shaderów z poprzedniego startu)' });
        } finally {
          if (i < RAZY) await zamknijZwyczajnie(e);
          else { await zamknijZwyczajnie(e); await closeChrome(e.proc, null, profil); }
        }
      }
    } catch (err) {
      oddajMiejsceChrome(profil);
      throw err;
    }
  } else {
    const serwer = TRYB === 'build'
      ? await startStaticServer(5700 + Math.floor(Math.random() * 200), DIST)
      : await startVite(5620 + Math.floor(Math.random() * 60));
    const chrome = await startChrome({ width: W, height: H });
    try {
      const L = await attachLogs(chrome);
      for (let i = 1; i <= RAZY; i++) {
        L.clear();
        await przebieg(`${TRYB}-${i}`, chrome.cdp, L, `${serwer.base}/gra.html${QUERY}`, { przegladarka: 'Chrome headless' });
      }
    } finally {
      await chrome.close();
      if (serwer.close) await serwer.close(); else await serwer.server.close();
    }
  }
} catch (e) {
  console.log(`BŁĄD: ${e?.stack || e}`);
  raport.blad = String(e?.message || e);
  kod = 1;
}

const plik = writeJson(join(out, `raport-${TRYB}.json`), raport);
console.log(`raport: ${relative(repo, plik)}; kod ${kod}`);
process.exit(kod);
