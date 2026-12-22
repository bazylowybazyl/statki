// Pomiar sposobów odtwarzania na ekranach propagandy: film wprost, film z mipmapami, atlas klatek, plansza rysowana na żywo.
//   node scripts/webgpu/propaganda-pomiar.mjs [--film /assets/propaganda/x.webm] [--electron 1] [--out .tmp/propaganda/pomiar/wynik.json]
// Ten sam plik i ta sama strona w Chrome (domyślnie) i w Electronie z paczki gry (--electron 1). Trwa ok. 20–40 s.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { startVite, startChrome, evaluate, parseArgs, repo, attachLogs, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = join(repo, args.out || `.tmp/propaganda/pomiar/wynik-${args.electron ? 'electron' : 'chrome'}.json`);
const { server, base } = await startVite(5700 + Math.floor(Math.random() * 60));
const adres = `${base}/scripts/webgpu/propaganda-pomiar.html${args.film ? `?film=${encodeURIComponent(args.film)}` : ''}`;
let wynik = null, zamknij = null;
try {
  if (args.electron) {
    const exe = createRequire(import.meta.url)('electron'), glowny = join(repo, '.tmp/propaganda/pomiar/electron-main.cjs');
    mkdirSync(dirname(glowny), { recursive: true });
    writeFileSync(glowny, `const { app, BrowserWindow } = require('electron');
app.setPath('userData', ${JSON.stringify(join(tmpdir(), `propaganda-electron-${process.pid}`))});
app.commandLine.appendSwitch('mute-audio'); app.commandLine.appendSwitch('enable-unsafe-webgpu'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.whenReady().then(() => { const w = new BrowserWindow({ width: 1600, height: 900, show: false, webPreferences: { backgroundThrottling: false } });
  w.webContents.on('console-message', (...a) => { const t = a[0]?.message ?? a[2]; if (String(t).startsWith('WYNIK ')) { process.stdout.write(t + '\\n'); app.quit(); } });
  w.loadURL(${JSON.stringify(adres)}); setTimeout(() => app.quit(), 90000); });`);
    const p = spawn(exe, [glowny], { stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined } });
    let t = ''; p.stdout.on('data', (d) => { t += d; }); await new Promise((ok) => p.on('exit', ok));
    const l = t.split('\n').find((x) => x.startsWith('WYNIK ')); wynik = l ? JSON.parse(l.slice(6)) : { blad: 'Electron nie oddał wyniku: ' + t.slice(0, 400) };
  } else {
    const chrome = await startChrome({ width: 1600, height: 900 }); zamknij = () => chrome.close();
    const L = await attachLogs(chrome);
    await chrome.cdp.send('Page.navigate', { url: adres });
    await waitFor(chrome.cdp, '!!window.__wynik', 90000);
    wynik = JSON.parse(await evaluate(chrome.cdp, 'JSON.stringify(window.__wynik ?? null)')); if (L.errors().length) wynik.bledy = L.errors().slice(0, 5);
  }
} finally { await zamknij?.(); await server.close(); }
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(wynik, null, 1));
console.log(JSON.stringify(wynik, null, 1)); process.exit(wynik?.blad ? 1 : 0);
