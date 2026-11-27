// Sprawdzenie na GPU: okno pod kamerą PRZESUNIĘTE (kopia wspólnej części + wypiek pasków — `patchSlideSteps`) ma
// te same teksele co to samo okno upieczone w całości. Demo dema/planeta-zblizenie.html, widok z góry.
//   node scripts/webgpu/planeta-okno-pasek.mjs [--szer 1600 --wys 900] [--zoom 2]
// Wynik: dla dnia, rzeźby i masek — największa różnica i liczba różnych tekseli (ma być 0 poza brzegiem okna).
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate } from './wspolne.mjs';

const args = parseArgs();
const { server, base } = await startVite(Number(args.port || 5461));
const chrome = await startChrome({ width: Number(args.szer || 1600), height: Number(args.wys || 900) });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
try {
  await cdp.send('Page.navigate', { url: `${base}/dema/planeta-zblizenie.html?test=1&erupcja=0&styl=terran&pogoda=off&burza=0&strumienie=0` });
  if (!await waitFor(cdp, '!!(window.__zbl && window.__zbl.ready())', 600000, 500)) throw new Error('demo nie wstało');
  console.log(await evaluate(cdp, `(async () => {
    const Z = window.__zbl; const S = Z.S; const P = S.body.patches; const R = Z.renderer;
    S.cloudsOn = false; Z.setViewMode('top'); S.paused = true;
    const dt = 1 / 60;
    const settle = () => { for (let i = 0; i < 300; i++) Z.advance(dt, dt); };
    Z.goVent(S.ventIdx, ${Number(args.zoom || 2)}); settle();
    const hw = innerWidth / (2 * S.zoom * 12600);
    const hh = innerHeight / (2 * S.zoom * 12600);
    const out = [];
    for (const [mx, my, name] of [[0.3, 0, 'w prawo'], [-0.25, 0.2, 'w lewo i w górę'], [0.1, -0.3, 'w dół']]) {
      const s0 = P.stats.slides;
      // przesuw w kilkunastu klatkach (okno przesuwa się paskami)
      for (let i = 0; i < 20; i++) { S.cx += hw * mx / 20; S.cy += hh * my / 20; Z.advance(dt, dt); }
      settle();
      const slides = P.stats.slides - s0;
      const A = P.slots[P.active]; const key = A.win.key;
      const read = async (set) => { const o = {}; for (const k of ['day', 'relief', 'mask']) o[k] = await R.readRenderTargetPixelsAsync(set[k], 0, 0, set.width, set.height); return o; };
      const slid = await read(A.set);
      // to samo okno od zera: pełny wypiek do osobnych celów
      const chk = P.baker.createPatchTargets(A.set.width, A.set.height, 'spr');
      P.baker.bakePatch(P.base, { frame: A.win.axes, a0: A.win.a0, b0: A.win.b0, st: A.win.st }, chk, null);
      const full = await read(chk);
      chk.dispose();
      const W = A.set.width; const H = A.set.height;
      const row = { ruch: name, przesuniec: slides, okno: W + 'x' + H };
      // rzeźba to połówki (uint16) — dekodowane; próg: dzień i maski 3 / 255, rzeźba 0,02 (km albo nachylenie)
      const h2f = (x) => { const sg = (x & 0x8000) ? -1 : 1, e = (x & 0x7C00) >> 10, f = x & 0x3FF; return e === 0 ? sg * Math.pow(2, -14) * (f / 1024) : (e === 31 ? 0 : sg * Math.pow(2, e - 15) * (1 + f / 1024)); };
      for (const k of ['day', 'relief', 'mask']) {
        const a = slid[k]; const b = full[k]; const half = !(a instanceof Uint8Array) && !(a instanceof Float32Array);
        const tol = k === 'relief' ? 0.02 : 3; let max = 0; let n = 0; let sum = 0; let inner = 0;
        for (let i = 0; i < a.length; i++) {
          const d = Math.abs(half ? h2f(a[i]) - h2f(b[i]) : a[i] - b[i]);
          sum += d;
          if (d > max) max = d;
          if (d > tol) {
            n++;
            const t = Math.floor(i / 4); const x = t % W; const y = Math.floor(t / W);
            if (x > 8 && x < W - 9 && y > 8 && y < H - 9) inner++;
          }
        }
        row[k] = { max: +max.toFixed(4), sredni: +(sum / a.length).toExponential(2), ponadProg: +(n / a.length * 100).toFixed(4) + '%', ponadProgPozaBrzegiem: inner };
      }
      out.push(row);
      settle();
    }
    S.paused = false;
    return JSON.stringify(out, null, 1);
  })()`, 900000));
  const errs = logs.errors().filter((l) => !/TimestampQueryPool/.test(l));
  if (errs.length) console.log('Dziennik:\n' + errs.slice(0, 8).join('\n'));
} finally { await chrome.close(); await server.close(); }
process.exit(0);
