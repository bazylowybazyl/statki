// Podgląd radaru 3D bez gry (kilka sekund): te same sztuczne sceny co w testach, prawdziwa droga danych
// (feed → tracker → `RadarKokpitu`), szyba wieżyczki w rozmiarze gry powiększona bez wygładzania.
//   node scripts/webgpu/radar3d-podglad.mjs [--sceny bitwa,tlok] [--skala 1.333] [--lupa 2] [--kolumn 2]
//     [--mysz BELLATOR] [--kamera 0.7] [--zasieg 60000] [--orientacja head] [--out .tmp/radar-3d/podglad.png] [--koszt 1]
// `--koszt 1` — czas rysunku na scenach przy obracającej się kamerze (CPU strony i z rastrem) → konsola i <out>-koszt.json.
// Błąd strony albo konsoli → kod wyjścia 1.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { startChrome, attachLogs, waitFor, evaluate, repo, parseArgs, screenshotPng, writeJson } from './wspolne.mjs';

const args = parseArgs();
const out = resolve(repo, args.out || '.tmp/radar-3d/podglad.png');
mkdirSync(dirname(out), { recursive: true });
const { createServer } = await import('vite');
const server = await createServer({
  root: repo, logLevel: 'error', cacheDir: resolve(repo, '.tmp/vite-radar3d'),
  server: { port: Number(args.port) || 5391, strictPort: false, hmr: false, watch: { ignored: ['**/*'] } }, optimizeDeps: { noDiscovery: true, include: [] }
});
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}`;
const chrome = await startChrome({ width: 1500, height: 1000 });
const logs = await attachLogs(chrome);
let kod = 0;
try {
  await chrome.cdp.send('Page.navigate', { url: `${base}/scripts/webgpu/radar3d-strona.html` });
  if (!(await waitFor(chrome.cdp, '!!window.__podglad?.gotowe', 60000, 100))) throw new Error('strona nie wstała');
  const sceny = args.sceny ? String(args.sceny).split(',') : await evaluate(chrome.cdp, 'window.__podglad.sceny');
  const skala = Number(args.skala) || 4 / 3;
  if (args.koszt) {
    const wynik = {};
    for (const scena of sceny) {
      for (const raster of [false, true]) {
        const r = await evaluate(chrome.cdp, `window.__podglad.koszt(${JSON.stringify(scena)}, ${JSON.stringify({ skala, raster })})`);
        (wynik[scena] ||= {})[raster ? 'zRastrem' : 'cpuStrony'] = r;
        console.log(`${scena.padEnd(10)} ${raster ? 'z rastrem ' : 'CPU strony'} średnia ${r.srednia.toFixed(3)} ms, mediana ${r.mediana.toFixed(3)} ms, p95 ${r.p95.toFixed(3)} ms (${r.slady} śladów)`);
      }
    }
    writeJson(out.replace(/\.png$/, '-koszt.json'), wynik);
  } else {
    const liczba = (v) => (v !== undefined ? Number(v) : undefined);
    const lista = sceny.map((scena) => ({ scena, mysz: args.mysz, kamera: liczba(args.kamera), zasieg: liczba(args.zasieg), orientacja: args.orientacja }));
    const opcje = { skala, lupa: Number(args.lupa) || 2, kolumn: Number(args.kolumn) || 2 };
    const [w, h] = await evaluate(chrome.cdp, `window.__podglad.pokaz(${JSON.stringify(lista)}, ${JSON.stringify(opcje)})`);
    await chrome.cdp.send('Emulation.setDeviceMetricsOverride', { width: Math.ceil(w), height: Math.ceil(h), deviceScaleFactor: 1, mobile: false });
    await screenshotPng(chrome.cdp, out);
    console.log(`${lista.length} kafli → ${out}`);
  }
} catch (e) {
  kod = 1;
  console.error(e?.stack || e);
} finally {
  const bledy = logs.all().filter((l) => /\[error\]|\[exception\]|Uncaught|404/.test(l) && !/favicon/.test(l));
  if (bledy.length) { kod = 1; console.error('BŁĘDY STRONY:\n' + bledy.join('\n')); }
  await chrome.close();
  await server.close();
}
process.exit(kod);
