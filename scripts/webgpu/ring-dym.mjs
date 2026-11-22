// Dym zakładów ringu Ziemi (dema/ring-dzielnica.html, kit/dym.js + kit/dym3d.js): kadry z kamery gry w parach
// DYM / BEZ DYMU i koszt klatki (headless Chrome z GPU przez CDP, w takcie monitora — pętla strony na rAF, bo krok
// gazu przestrzeni idzie raz na klatkę Core3D; własny Vite — domyślnie 5459).
//
//   node scripts/webgpu/ring-dym.mjs [--out .tmp/ring-dym/<katalog>] [--rozmiar 1600x900] [--tylko kadry,koszt,atlas]
//        [--sekundy 7] [--kadry fabryki-kominy,fabryki-droga,…] [--query "dymKleby=0"] [--port 5459]
//
//   kadry   każdy kadr: kamera na miejscu, `--sekundy` pracy strony, zrzut z dymem, dym wył., zrzut bez dymu
//   atlas   Atlas na drodze przy fabrykach leci pełnym ciągiem z wiatrem przez dym (kamera za statkiem), zrzut
//   koszt   przy drodze fabryk: kl/s, GPU ms (Core3D.gpuFrameMs), compute ms, rysunki — z dymem i bez (ABAB, po 4 s)
// Wynik: <out>/raport.json (+ pipeline'y synchroniczne po starcie — ma być 0, błędy strony).
// UWAGA: obciąża GPU — nie puszczać, gdy na komputerze trwa gra (reguła pomiarów: pamięć sesji).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startChrome, attachLogs, waitFor, evaluate, sleep, screenshotPng, repo } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/ring-dym/zrzuty');
mkdirSync(out, { recursive: true });
const only = args.tylko ? String(args.tylko).split(',') : ['kadry', 'atlas', 'koszt'];
const want = (k) => only.includes(k);
const SEK = Number(args.sekundy || 7);
const Q = args.query ? `?${args.query}` : '';

const { createServer } = await import('vite');
const server = await createServer({
  root: repo, logLevel: 'error',
  server: { port: Number(args.port || 5459), strictPort: false, hmr: false, watch: { ignored: ['**/*'] } }
});
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}`;
const chrome = await startChrome({ width: W, height: H, takt: true });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 900000) => evaluate(cdp, e, t);
const report = { rozmiar: [W, H], kadry: {}, koszt: null, atlas: null, start: null };
const r2 = (v) => +(+v).toFixed(2);

// kadry: [nazwa, wyrażenie ustawiające kamerę (D = window.__dzielnica, C = kominy po id)]
const KADRY = [
  ['fabryki-kominy', 'D.centerXZ(C["F-A1"].x + 900, C["F-A1"].z, 0.16)'],
  ['fabryki-droga', 'D.center(-37500, 2300, 0.11)'],
  ['fabryki-z-bliska', 'D.centerXZ(C["F-B1"].land.x, C["F-B1"].land.z, 0.32)'],
  ['zbrojownia-droga', 'D.centerXZ(C["Z-1"].land.x + 800, C["Z-1"].land.z, 0.2)'],
  ['stocznia', 'D.centerXZ(C["S-1"].x, C["S-1"].z, 0.12)'],
  ['huta-komin', 'D.centerXZ(C["H-1"].x, C["H-1"].z - 1500, 0.09)'],
  ['huta-komin-blisko', 'D.centerXZ(C["H-1"].x + C["H-1"].wind[0] * 350, C["H-1"].z + C["H-1"].wind[1] * 350, 0.5)'],
  ['fabryki-komin-blisko', 'D.centerXZ(C["F-A1"].x + C["F-A1"].wind[0] * 450, C["F-A1"].z + C["F-A1"].wind[1] * 450, 0.4)'],
  ['huta-fabryki', 'D.center(-42000, 6000, 0.045)'],
  ['calosc', 'D.view(1)']
];
const pick = args.kadry ? new Set(String(args.kadry).split(',')) : null;

try {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/dema/ring-dzielnica.html${Q}` });
  const ok = await waitFor(cdp, 'window.__dzielnica && (window.__dzielnica.ready || window.__dzielnica.errors.length > 0)', 900000);
  if (!ok) throw new Error('strona nie wstała');
  report.start = { s: r2((Date.now() - t0) / 1000), bledy: await ev('window.__dzielnica.errors') };
  await ev(`(() => { const p = document.querySelector('#panel'); if (p) p.style.display = 'none'; window.D = window.__dzielnica;
    window.C = Object.fromEntries(window.D.dym.chimneys.map((c) => [c.id, c])); return 1; })()`);
  console.log('start', JSON.stringify(report.start));

  if (want('kadry')) {
    for (const [name, setup] of KADRY) {
      if (pick && !pick.has(name)) continue;
      await ev(`(() => { D.dym.setVisible(true); ${setup}; return 1; })()`);
      await sleep(SEK * 1000);
      await screenshotPng(cdp, join(out, `${name}-dym.png`));
      const s = await ev('(() => { const s = D.stats(); return { fps: s.fps, calls: s.calls, gpuMs: s.gpuMs, dym: s.dym, sync: s.pipelines.syncAfterReady }; })()');
      await ev('(() => { D.dym.setVisible(false); return 1; })()');
      await sleep(600);
      await screenshotPng(cdp, join(out, `${name}-bez.png`));
      report.kadry[name] = {
        fps: r2(s.fps), rysunki: s.calls, gpuMs: r2(s.gpuMs), sync: s.sync,
        strugi: s.dym.vents, zrodla: s.dym.sources, kleby: s.dym.puffs, aktywny: s.dym.active
      };
      console.log(name, JSON.stringify(report.kadry[name]));
    }
    await ev('(() => { D.dym.setVisible(true); return 1; })()');
  }

  if (want('atlas')) {
    // Atlas na osi drogi przy walcowni (najgęstszy dym), dziobem z wiatrem (ku +s), kamera za statkiem; pełny ciąg przez dym
    const S0 = -39500;
    await ev(`(() => { D.dym.setVisible(true); D.teleport(${S0}, 2300 + 650, ${-S0 / 43752}, 0.22); return 1; })()`);
    await sleep(SEK * 1000);
    await screenshotPng(cdp, join(out, 'atlas-postoj.png'));
    await ev('(() => { D.key("KeyW", true); return 1; })()');
    await sleep(2500);
    const ciag = await ev('(() => { const s = D.stats(); return { dysze: s.dym.engines, zrodla: s.dym.sources, predkosc: s.player.speed }; })()');
    await screenshotPng(cdp, join(out, 'atlas-ciag.png'));
    await ev('(() => { D.key("KeyW", false); D.key("Space", true); return 1; })()');
    await sleep(2500);
    await ev('(() => { D.key("Space", false); return 1; })()');
    await screenshotPng(cdp, join(out, 'atlas-slad.png'));
    report.atlas = { ciag, koniec: await ev('(() => { const s = D.stats(); return { gracz: s.player, zrodla: s.dym.sources }; })()') };
    console.log('atlas', JSON.stringify(report.atlas));
  }

  if (want('koszt')) {
    // --kosztKadr <nazwa kadru> — pomiar w innym miejscu (np. fabryki-komin-blisko: kłęby z bliska, największe wypełnienie)
    const kk = args.kosztKadr ? KADRY.find(([n]) => n === args.kosztKadr) : null;
    await ev(kk ? `(() => { ${kk[1]}; return 1; })()` : '(() => { D.center(-37500, 2300, 0.11); return 1; })()');
    const sample = async (on) => {
      await ev(`(() => { D.dym.setVisible(${on}); return 1; })()`);
      await sleep(1500);
      const xs = [];
      for (let i = 0; i < 8; i++) { await sleep(500); xs.push(await ev('(() => { const s = D.stats(); return { fps: s.fps, gpuMs: s.gpuMs, comp: s.gpuComputeMs, calls: s.calls, cpu: s.dym.gasCpuMs }; })()')); }
      const avg = (f) => r2(xs.reduce((a, x) => a + (f(x) || 0), 0) / xs.length);
      return { fps: avg((x) => x.fps), gpuMs: avg((x) => x.gpuMs), computeMs: avg((x) => x.comp), rysunki: avg((x) => x.calls), gazCpuMs: avg((x) => x.cpu) };
    };
    const A1 = await sample(true), B1 = await sample(false), A2 = await sample(true), B2 = await sample(false);
    report.koszt = { dym: [A1, A2], bez: [B1, B2] };
    console.log('koszt', JSON.stringify(report.koszt));
  }
  report.koniec = await ev('(() => { const s = D.stats(); return { sync: s.pipelines.syncAfterReady, syncLista: s.pipelines.syncAfterReadyList, bledy: s.errors }; })()');
  report.konsola = logs.errors().slice(0, 40);
  console.log('koniec', JSON.stringify(report.koniec));
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(report, null, 2));
  await chrome.close();
  await server.close();
}
