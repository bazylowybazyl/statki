// Huta na ringu (runda 3, etap 2): pomiary i kadry dzielnicy huty w gospodarzu dzielnic oraz strony kompleksu z Atlasem
// (headless Chrome z GPU przez CDP, własny Vite — domyślnie 5458).
//
//   node scripts/webgpu/huta-ring.mjs [--out .tmp/huta/kompleks/runda3/etap2/zrzuty] [--rozmiar 5120x1440]
//        [--tylko huta,dzielnica,ring,kadry,atlas] [--sekundy 6] [--przed <katalog kopii>] [--prefiks nazwa] [--port 5458]
//
//   huta       /dema/huta.html na żywo: kl/s, krok strony, GPU, rysunki, pipeline'y synchroniczne po starcie
//   atlas      /dema/huta.html: Atlas leci pełnym ciągiem w kocioł i w skład K — tor, trafienia brył (ma być pusto)
//   dzielnica  /dema/ring-dzielnica.html?d=huta na żywo: to samo co `huta` (kompleks we wtyczce)
//   ring       /dema/ring-dzielnica.html (całe złożenie) na żywo: kl/s, GPU, rysunki
//   kadry      zrzuty (shot=1): dzielnica z kamery gry przy drodze, z ukosa od drogi i od kosmosu, zatoki przy składzie K
//              z bliska, całe złożenie ringu z hutą
//   --przed    katalog z kopiami plików sprzed etapu (`ring-dzielnica.js.przed`, `index.js.przed`, `huta.js.przed`):
//              Vite podaje je zamiast bieżących (pomiar „przed” bez zmiany drzewa roboczego)
// Wynik: <out>/<prefiks>raport.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startChrome, attachLogs, waitFor, evaluate, sleep, screenshotPng, repo } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
if (W > 5120 || H > 1440) throw new Error('kadr najwyżej 5120 × 1440');
const out = resolve(repo, args.out || '.tmp/huta/kompleks/runda3/etap2/zrzuty');
mkdirSync(out, { recursive: true });
const only = args.tylko ? String(args.tylko).split(',') : null;
const want = (k) => !only || only.includes(k);
const pre = args.prefiks ? `${args.prefiks}-` : '';
const SEK = Number(args.sekundy || 6);
// --query a=1&b=2 — dopisane do adresu gospodarza dzielnic (np. ring=0: bez ringu z gry — koszt samych dzielnic)
const Q = args.query ? `&${args.query}` : '';

// Vite z hakiem „przed”: wybrane pliki z kopii
const przed = args.przed ? resolve(repo, String(args.przed)) : null;
const SWAP = przed ? {
  'dema/ring-dzielnica.js': join(przed, 'ring-dzielnica.js.przed'),
  'dema/ring-dzielnice/huta/index.js': join(przed, 'index.js.przed'),
  'dema/huta.js': join(przed, 'huta.js.przed')
} : {};
const { createServer } = await import('vite');
const server = await createServer({
  root: repo, logLevel: 'error',
  server: { port: Number(args.port || 5458), strictPort: false, hmr: false, watch: { ignored: ['**/*'] } },
  plugins: przed ? [{
    name: 'huta-przed', enforce: 'pre',
    load(id) {
      const p = id.split('?')[0].replace(/\\/g, '/');
      for (const [k, f] of Object.entries(SWAP)) if (p.endsWith(k)) return readFileSync(f, 'utf8');
      return null;
    }
  }] : []
});
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}`;
const chrome = await startChrome({ width: W, height: H, takt: true });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 900000) => evaluate(cdp, e, t);
const report = { rozmiar: [W, H], przed: !!przed, pomiary: {}, zrzuty: {}, atlas: null };

async function open(path, flag) {
  await cdp.send('Page.navigate', { url: `${base}${path}` });
  const ok = await waitFor(cdp, `window.${flag} && (window.${flag}.ready || window.${flag}.errors.length > 0)`, 900000);
  if (!ok) throw new Error(`strona nie wstała: ${path}`);
  const errs = await ev(`window.${flag}.errors`);
  if (errs.length) throw new Error(`błąd strony ${path}: ${errs[0]}`);
}
const r2 = (v) => +(+v).toFixed(2);

/** Pomiar na żywo: `SEK` s pętli strony (takt monitora), średnie z próbek co 0,5 s. */
async function live(name, path, flag, statsExpr) {
  const t0 = Date.now();
  await open(path, flag);
  const startMs = Date.now() - t0;
  await sleep(1500);
  const samples = [];
  for (let i = 0; i < SEK * 2; i++) { await sleep(500); samples.push(await ev(statsExpr)); }
  const avg = (f) => r2(samples.reduce((a, s) => a + (f(s) || 0), 0) / samples.length);
  const max = (f) => r2(Math.max(...samples.map((s) => f(s) || 0)));
  const last = samples[samples.length - 1];
  const r = {
    startS: r2(startMs / 1000), fps: avg((s) => s.fps), rysunki: avg((s) => s.calls), gpuMs: avg((s) => s.gpuMs), gpuMsMax: max((s) => s.gpuMs),
    gpuComputeMs: avg((s) => s.gpuComputeMs), krokMs: avg((s) => s.krokMs), krokMsMax: max((s) => s.krokMs),
    rudaMs: avg((s) => s.rudaMs), syncPoStarcie: last.sync, syncLista: last.syncList, bilans: last.bilans, extra: last.extra
  };
  report.pomiary[name] = r;
  console.log(name, JSON.stringify(r));
  return r;
}

try {
  if (want('huta')) {
    await live('huta.html', '/dema/huta.html', '__huta', `(() => { const s = window.__huta.stats(); return { fps: s.fps, calls: s.calls, gpuMs: s.gpuMs, gpuComputeMs: s.gpuComputeMs, krokMs: s.sim.stepMs, rudaMs: s.ruda.msKroku, sync: s.pipelines.syncAfterReady, syncList: s.pipelines.syncAfterReadyList, bilans: s.ksiega.ok ? 0 : s.ksiega.bilans, extra: { faza: s.phase, czas: s.time } }; })()`);
  }
  if (want('atlas')) {
    await open('/dema/huta.html?shot=1', '__huta');
    const L = await ev('window.__huta.layout()');
    const res = {};
    // 1) od drogi w oś kotła (kurs +z), pełny ciąg z dopalaczem 8 s
    await ev(`window.__huta.atlas(${L.XC}, 6900, Math.PI / 2, true)`);
    res.kociol = await ev(`window.__huta.atlasFly(8, ['KeyW', 'ShiftLeft'], 0.5)`);
    await ev('window.__huta.renderFrames(3)');
    await ev(`window.__huta.camera(${L.XC}, ${L.ZC - 900}, 0.5)`);
    await ev('window.__huta.renderFrames(3)');
    await screenshotPng(cdp, join(out, `${pre}atlas-kociol.png`));
    // 2) od drogi w skład K (kurs +z)
    await ev(`window.__huta.atlas(9500, 6600, Math.PI / 2, true)`);
    res.magazynK = await ev(`window.__huta.atlasFly(8, ['KeyW', 'ShiftLeft'], 0.5)`);
    // 3) od kosmosu w kocioł po skosie (kurs −z, z przesunięciem — ma się zsunąć po ścianie bryły albo stanąć)
    await ev(`window.__huta.atlas(${L.XC + 300}, 12400, -Math.PI / 2, true)`);
    res.odKosmosu = await ev(`window.__huta.atlasFly(10, ['KeyW'], 0.5)`);
    await ev('window.__huta.renderFrames(3)');
    const s = await ev('window.__huta.stats()');
    res.koniec = s.atlas;
    report.atlas = res;
    for (const [k, v] of Object.entries(res)) if (v && v.tor) console.log('atlas', k, 'trafienia', JSON.stringify(v.hits), 'koniec', JSON.stringify(v.tor[v.tor.length - 1]));
  }
  if (want('dzielnica')) {
    await live('dzielnica ?d=huta', `/dema/ring-dzielnica.html?d=huta${Q}`, '__dzielnica', `(async () => { const C = (await import('/src/3d/core3d.js')).Core3D; const s = window.__dzielnica.stats(); const h = s.district.huta || {}; return { fps: s.fps ?? window.__dzielnica.state.fps, calls: s.calls, gpuMs: s.gpuMs ?? C.gpuFrameMs, gpuComputeMs: s.gpuComputeMs ?? C.gpuComputeMs, krokMs: h.sim ? h.sim.stepMs : 0, rudaMs: h.ruda ? h.ruda.msKroku : 0, sync: s.pipelines ? s.pipelines.syncAfterReady : -1, syncList: s.pipelines ? s.pipelines.syncAfterReadyList : [], bilans: h.ksiega ? (h.ksiega.ok ? 0 : h.ksiega.bilans) : null, extra: { faza: h.phase, czas: h.time, budowle: s.buildings.length, budowaHuty: window.__dzielnica.part && window.__dzielnica.part('huta').mount ? (window.__dzielnica.part('huta').mount() || {}).buildMs : null, rozbiegMs: h.sim ? h.sim.runUpMs : null } }; })()`);
  }
  if (want('ring')) {
    await live('ring (całość)', `/dema/ring-dzielnica.html?${Q.slice(1)}`, '__dzielnica', `(async () => { const C = (await import('/src/3d/core3d.js')).Core3D; const s = window.__dzielnica.stats(); const h = s.district.huta || {}; return { fps: s.fps ?? window.__dzielnica.state.fps, calls: s.calls, gpuMs: s.gpuMs ?? C.gpuFrameMs, gpuComputeMs: s.gpuComputeMs ?? C.gpuComputeMs, krokMs: h.sim ? h.sim.stepMs : 0, rudaMs: 0, sync: s.pipelines ? s.pipelines.syncAfterReady : -1, syncList: s.pipelines ? s.pipelines.syncAfterReadyList : [], bilans: null, extra: { huta: h.live === undefined ? 'stara' : h.live ? 'na żywo' : 'bryły', budowle: s.buildings.length, budowaHuty: window.__dzielnica.part && window.__dzielnica.part('huta').mount ? (window.__dzielnica.part('huta').mount() || {}).buildMs : null } }; })()`);
  }
  if (want('kadry')) {
    const shot = async (name, setup, frames = 3) => {
      await ev(setup);
      await ev(`window.__dzielnica.renderFramesAsync ? window.__dzielnica.renderFramesAsync(${frames}) : window.__dzielnica.renderFrames(${frames})`);
      await sleep(400);
      await ev('window.__dzielnica.renderFrames(1)');
      await screenshotPng(cdp, join(out, `${pre}${name}.png`));
      const s = await ev('window.__dzielnica.stats()');
      report.zrzuty[`${pre}${name}.png`] = { rysunki: s.calls, sync: s.pipelines ? s.pipelines.syncAfterReady : -1, syncLista: s.pipelines ? s.pipelines.syncAfterReadyList : [] };
      console.log(name, 'rys.', s.calls, 'sync', s.pipelines ? s.pipelines.syncAfterReady : '?');
    };
    await open('/dema/ring-dzielnica.html?d=huta&shot=1', '__dzielnica');
    // kompleks pracuje 4 s (kroki bez zegara ściany), potem kadry
    await ev('window.__dzielnica.stepAsync ? window.__dzielnica.stepAsync(4) : window.__dzielnica.simulate(4)');
    const L = await ev('(() => { const l = window.__dzielnica.layout; return { DX: l.huta.DX ?? -2400, box: l.huta.complexBox, bays: l.truckBays.map((b) => ({ id: b.id, s: b.s, v: b.v, x: b.x, z: b.z })) }; })()');
    // kamera gry (z góry): cała dzielnica od drogi po statek rudy (v ~900…13 700), przy bramie (droga, rząd, ulica, skład K)
    // i nad kotłem
    await shot('dz-gra-calosc', `window.__dzielnica.centerXZ(0, 7300, ${Math.min(W / 14000, H / 12800).toFixed(4)})`);
    const gIn = await ev('window.__dzielnica.layout.huta.gates ? window.__dzielnica.layout.huta.gates[0].x : 0');
    await shot('dz-gra-droga', `window.__dzielnica.centerXZ(${(gIn + 1600).toFixed(0)}, 5200, ${Math.min(W / 9000, H / 6400).toFixed(4)})`);
    await shot('dz-gra-kociol', `window.__dzielnica.centerXZ(${(2400 + L.DX).toFixed(0)}, 8600, ${(H / 3600).toFixed(4)})`);
    // z ukosa od drogi (kamera po stronie ringu, patrzy w przestrzeń) i od kosmosu
    await shot('dz-ukos-droga', `window.__dzielnica.cine(Math.PI / 2 + 0.35, 0.42, 16000, 0, 9500)`);
    await shot('dz-ukos-kosmos', `window.__dzielnica.cine(-Math.PI / 2 - 0.4, 0.38, 16000, 0, 9500)`);
    // zatoka K-E z bliska: z góry nad składem K i z ukosa nisko od wschodu (pod posadzką)
    const be = L.bays.find((b) => b.id.endsWith('T1')) || L.bays[0];
    await shot('dz-zatoka-K-gora', `window.__dzielnica.centerXZ(${be.x.toFixed(0)}, ${be.z.toFixed(0)}, ${(H / 1500).toFixed(4)})`);
    await shot('dz-zatoka-K-ukos', `window.__dzielnica.cine(0.25, 0.22, 2600, ${be.s.toFixed(0)}, ${be.v.toFixed(0)})`);
    // pod posadzką składu K (kamera między posadzką a pokładem, wzdłuż pasa zatoki od wschodu): stoły wydawania w dole
    await shot('dz-zatoka-K-spod', `window.__dzielnica.cine(0.12, -0.16, 1700, ${(be.s - 200).toFixed(0)}, ${be.v.toFixed(0)})`);
    // całe złożenie ringu z hutą: kadr całości i kadr dzielnicy huty
    await open('/dema/ring-dzielnica.html?shot=1', '__dzielnica');
    await shot('ring-calosc', 'window.__dzielnica.view(1)');
    const views = await ev('window.__dzielnica.views()');
    const hk = views.find((v) => /Huta/.test(v));
    if (hk) await shot('ring-huta', `window.__dzielnica.view(${Number(hk.split(' ')[0])})`);
  }
} catch (err) {
  console.error('BŁĄD', err.stack || err);
  report.blad = String(err.stack || err);
} finally {
  report.bledy = logs.errors().slice(0, 30);
  writeFileSync(join(out, `${pre}raport.json`), JSON.stringify(report, null, 1));
  await chrome.close();
  await server.close();
}
