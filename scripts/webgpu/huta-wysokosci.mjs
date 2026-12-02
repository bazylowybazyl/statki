// Kadry wysokości kompleksu huty z KAMERY GRY (runda 3 — warianty; runda 4 — konwencja gry domyślnie:
// `dema/huta.html` bez parametru = `gra`, `?wysokosc=1` — porównanie 1:1).
//
//   node scripts/webgpu/huta-wysokosci.mjs [--rozmiar 5120x1440|1600x900] [--warianty gra,1] [--widoki C,1,X]
//        [--out .tmp/huta/kompleks/runda4/wysokosci] [--port 5458]
//
// Na wariant: start strony (`?shot=1&wysokosc=…`), dokarmianie 6 s, potem ustawienia trybu „kamera gry”
// (`__huta.gameCams()`: nad kotłem, statek przy kotle, statek rudy przy pirsie × zoom gry 3,2 / 1 i całość przy 0,035)
// i widoki `--widoki` (domyślnie C z ukosa, 1 — całość, X — magazyn). Zapis: `<wariant>-<cel>-z<zoom>.png`, `<wariant>-C.png`, `wysokosci.json` (spis wysokości, kamera,
// rysunki, GPU, pipeline'y synchroniczne po starcie, krok strony z 5 s symulacji). Strona kroczy tylko przez API.
// (etap 4b-b baterii) `dema/huta.html` domyślnie otwiera baterię trzech pieców — harness mierzy JEDEN KOCIOŁ: adres z `bateria=0`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
if (W > 5120 || H > 1440) throw new Error('kadr najwyżej 5120 × 1440');
const out = resolve(repo, args.out || '.tmp/huta/kompleks/runda4/wysokosci');
mkdirSync(out, { recursive: true });
const variants = String(args.warianty || 'gra').split(',');
const views = String(args.widoki || 'C,1,X').split(',');
const tag = `${W}x${H}`;

const { server, base } = await startVite(Number(args.port || 5458));
const chrome = await startChrome({ width: W, height: H, takt: true });
await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 900000) => evaluate(cdp, e, t);
const report = { rozmiar: [W, H], warianty: {} };
const r2 = (v) => +(+v).toFixed(2);

try {
  for (const v of variants) {
    await cdp.send('Page.navigate', { url: `${base}/dema/huta.html?bateria=0&shot=1&wysokosc=${v}` });
    const ok = await waitFor(cdp, 'window.__huta && (window.__huta.ready || window.__huta.errors.length > 0)', 900000);
    if (!ok) throw new Error(`demo nie wstało (${v})`);
    const errs = await ev('window.__huta.errors');
    if (errs.length) throw new Error(`błąd strony (${v}): ${errs[0]}`);
    const sim = await ev('window.__huta.simulate(5)');
    await ev('window.__huta.seek("dokarmianie", 6)');
    // statek rudy przy pirsie (kadry „statek”): czekamy na postój pod ssawą (najwyżej 150 s)
    await ev('window.__huta.until((s) => s.ruda.statek === "dock", 150, 0.25)');
    const st0 = await ev('window.__huta.stats()');
    const rec = { heights: await ev('window.__huta.heights()'), krokStronyMs: r2(sim.stepMs), statek: st0.ruda.statek, faza: st0.phase, kadry: {} };
    const cams = await ev('window.__huta.gameCams()');
    for (let i = 0; i < cams.length; i++) {
      const g = await ev(`window.__huta.gameCam(${i})`);
      await ev('window.__huta.renderFrames(4)');
      const file = `${tag}-${v}-${g.target}-z${g.zoom}.png`;
      await screenshotPng(cdp, join(out, file));
      const s = await ev('window.__huta.stats()');
      rec.kadry[file] = { cel: g.target, zoom: g.zoom, kameraJ: r2(g.camH), rysunki: s.calls, gpuMs: r2(s.gpuMs), sync: s.pipelines.syncAfterReady, bilans: s.ksiega.ok };
      console.log(file, `kamera ${g.camH.toFixed(0)} j.`, 'rys.', s.calls, 'gpu', r2(s.gpuMs), 'sync', s.pipelines.syncAfterReady, 'bilans', s.ksiega.ok ? 0 : '≠0');
    }
    for (const w of views) {
      await ev(`window.__huta.view(${JSON.stringify(w)})`);
      await ev('window.__huta.renderFrames(4)');
      const fc = `${tag}-${v}-w${w}.png`;
      await screenshotPng(cdp, join(out, fc));
      const s = await ev('window.__huta.stats()');
      rec.kadry[fc] = { widok: w, rysunki: s.calls, gpuMs: r2(s.gpuMs), sync: s.pipelines.syncAfterReady, bilans: s.ksiega.ok };
      console.log(fc, 'rys.', s.calls, 'gpu', r2(s.gpuMs), 'sync', s.pipelines.syncAfterReady);
    }
    rec.bledy = await ev('window.__huta.errors');
    console.log('spis:', JSON.stringify(rec.heights.spis.map((q) => [q.id, Math.round(q.drawn)])), 'zmierzone:', JSON.stringify(rec.heights.zmierzone), 'krok strony', rec.krokStronyMs, 'ms', 'błędy', rec.bledy.length);
    report.warianty[v] = rec;
  }
} finally {
  writeFileSync(join(out, `wysokosci-${tag}-${variants.join('_')}.json`), JSON.stringify(report, null, 1));
  await chrome.close();
  await server.close();
}
