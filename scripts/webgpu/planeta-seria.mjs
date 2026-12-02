// Seria zrzutów JEDNEGO miejsca planety w kilku zbliżeniach (spójność i ostrość między poziomami) — demo planety
// z bliska (dema/planeta-zblizenie.html), Chrome bez okna przez CDP.
//   node scripts/webgpu/planeta-seria.mjs --out .tmp/planeta-zblizenie/<tag>
//        [--cel bohater|gory|gory2|ujscie|tajga|pustynia|chmury|chmury2|burza|burza2|dir:x,y,z]
//        [--widok orbita|gora] [--odl "2.4,1.6,1.3,1.15"] [--zoomy "0.2,0.45,1,2"] [--slonce 34]
//        [--q "pogoda=on&okno=stare"] [--chmury 0] [--szer 1600 --wys 900] [--gpu 1] [--js "kod w stronie"]
//        [--blysk 1|brak]  (burza: zatrzymuje zegar błysków na chwili najjaśniejszej w kadrze / bez błysku)
//        [--wypiek 1]  (z --gpu 1: czas GPU wypieku całego okna na wierzchu — pole, dzień, rzeźba, maski)
// Dla każdego zrzutu wypisuje: poziom okna, rozmiar okna, teksel okna w pikselach ekranu (ostrość: ≤ 1 = ostro),
// czas wypieku okna i — z --gpu 1 — czas GPU klatki.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';

const args = parseArgs();
const out = resolve(repo, args.out || '.tmp/planeta-zblizenie/seria');
mkdirSync(out, { recursive: true });
const W = Number(args.szer || 1600);
const H = Number(args.wys || 900);
const { server, base } = await startVite(Number(args.port || 5453));
const chrome = await startChrome({ width: W, height: H });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 300000) => evaluate(cdp, e, t);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const q = new URLSearchParams({ test: '1', erupcja: '0', styl: 'terran', pogoda: 'off' });
  if (args.q) for (const [k, v] of new URLSearchParams(String(args.q))) q.set(k, v);
  if (args.gpu) q.set('gpu', '1');
  await cdp.send('Page.navigate', { url: `${base}/dema/planeta-zblizenie.html?${q}` });
  if (!await waitFor(cdp, '!!(window.__zbl && window.__zbl.ready())', 600000, 500)) throw new Error('demo nie wstało');
  const cel = JSON.stringify(String(args.cel || 'bohater'));
  const info = await ev(`(async () => {
    const Z = window.__zbl; const S = Z.S; const R = Z.renderer; const cel = ${cel};
    ${String(args.chmury) === '0' ? 'S.cloudsOn = false;' : ''}
    const dirOf = (u, v) => { const ph = 2 * Math.PI * u, th = Math.PI * (1 - v); return [-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)]; };
    const apart = (pick, d, deg) => pick.every((q) => q.d[0] * d[0] + q.d[1] * d[1] + q.d[2] * d[2] < Math.cos(deg * Math.PI / 180));
    let dir = null; const out = { cel };
    if (cel.startsWith('gory')) {
      // szczyty: maksima wysokości w pasie ±55°, rozdzielone o ≥ 12°
      const rt = S.baked.rt.relief; const w = rt.width, h = rt.height;
      const px = await R.readRenderTargetPixelsAsync(rt, 0, 0, w, h);
      const h2f = (x) => { const s = (x & 0x8000) ? -1 : 1, e = (x & 0x7C00) >> 10, f = x & 0x3FF; return e === 0 ? s * Math.pow(2, -14) * (f / 1024) : (e === 31 ? 0 : s * Math.pow(2, e - 15) * (1 + f / 1024)); };
      const get = (i) => (px instanceof Float32Array ? px[i * 4] : h2f(px[i * 4]));
      const peaks = [];
      for (let y = Math.floor(h * 0.19); y < h * 0.81; y += 2) for (let x = 0; x < w; x += 2) { const v = get(y * w + x); if (v > 1.5) peaks.push([v, x, y]); }
      peaks.sort((a, b) => b[0] - a[0]);
      const pick = [];
      for (const p of peaks) { const d = dirOf((p[1] + 0.5) / w, (p[2] + 0.5) / h); if (apart(pick, d, 12)) pick.push({ h: p[0], d }); if (pick.length >= 6) break; }
      out.szczyty = pick.map((p) => +p.h.toFixed(2));
      dir = pick[Math.min(Number(cel.slice(4) || 1) - 1, pick.length - 1)]?.d || null;
    } else if (cel === 'ujscie' || cel === 'tajga' || cel === 'pustynia') {
      const d = S.baked.drainage; let best = -1, bg = cel === 'pustynia' ? 1e9 : -1;
      for (let y = Math.floor(d.height * 0.15); y < d.height * 0.85; y++) for (let x = 0; x < d.width; x++) {
        const i = y * d.width + x; const o = i * 4; if (!d.data[o] && !d.data[o + 1]) continue;
        const T = -1 + d.temp[i] / 255 * 3, M = -0.5 + d.moist[i] / 255 * 2.5;
        if (cel === 'ujscie') {
          // ujście największej rzeki: komórka z odbiornikiem bez własnego odbiornika (morze)
          const c = Math.round(d.data[o] / 25); if (!c || d.data[o + 1] <= bg) continue;
          const k = c - 1; const rx = (x + (k % 3) - 1 + d.width) % d.width, ry = y + Math.floor(k / 3) - 1; const ro = (ry * d.width + rx) * 4;
          if (d.data[ro] || d.data[ro + 1]) continue; bg = d.data[o + 1]; best = i;
        } else if (cel === 'tajga') {
          if (T < 0.27 || T > 0.4 || M < 0.6 || d.data[o + 2] < 6 * 32 || d.heightM[i] > 700) continue;
          if (d.data[o + 1] > bg) { bg = d.data[o + 1]; best = i; }
        } else {
          // najsuchsze ciepłe miejsce w głębi lądu, nisko
          if (T < 0.45 || d.data[o + 2] < 7 * 32 || d.heightM[i] > 900) continue;
          if (M < bg) { bg = M; best = i; }
        }
      }
      if (best >= 0) { const y = Math.floor(best / d.width), x = best - y * d.width; dir = dirOf((x + 0.5) / d.width, (y + 0.5) / d.height); }
    } else if (cel.startsWith('chmury')) {
      // brzeg układu chmur: okno mapy chmur o średnim pokryciu ~0,45 i największej zmienności
      const rt = S.baked.rt.clouds; const w = rt.width, h = rt.height;
      const px = await R.readRenderTargetPixelsAsync(rt, 0, 0, w, h);
      const st = 8; const gw = Math.floor(w / st), gh = Math.floor(h / st); const g = new Float32Array(gw * gh);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) g[y * gw + x] = px[((y * st) * w + x * st) * 4] / 255;
      const cand = []; const r = 4;
      for (let y = Math.floor(gh * 0.2); y < gh * 0.8; y++) for (let x = r; x < gw - r; x++) { let m = 0, m2 = 0, n = 0;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const v = g[(y + dy) * gw + x + dx]; m += v; m2 += v * v; n++; }
        m /= n; if (m > 0.3 && m < 0.6) cand.push([m2 / n - m * m, x, y]); }
      cand.sort((a, b) => b[0] - a[0]);
      const pick = [];
      for (const c of cand) { const d = dirOf((c[1] * st + 0.5) / w, (c[2] * st + 0.5) / h); if (apart(pick, d, 25)) pick.push({ d }); if (pick.length >= 6) break; }
      dir = pick[Math.min(Number(cel.slice(6) || 1) - 1, pick.length - 1)]?.d || null;
    } else if (cel.startsWith('burza')) {
      // układ burzowy nr k (kierunek w układzie kuli chmur → gruntu)
      const st = S.body.storms; const k = Math.min(Number(cel.slice(5) || 1) - 1, st.length - 1);
      if (st.length) { const d = st[k].dir; const a = S.body.clouds ? S.body.clouds.rotation.y : 0; const c = Math.cos(a), s = Math.sin(a); dir = [d[0] * c + d[2] * s, d[1], d[2] * c - d[0] * s]; out.burze = st.length; }
    } else if (cel.startsWith('dir:')) dir = cel.slice(4).split(',').map(Number);
    if (dir) { const v0 = S.vents[0]; const nv = { ...v0, dir: v0.dir.clone().set(dir[0], dir[1], dir[2]).normalize() }; S.vents.push(nv); S.ventIdx = S.vents.length - 1; out.dir = dir.map((v) => +v.toFixed(4)); }
    return out; })()`);
  console.log(JSON.stringify(info));
  if (args.js) console.log('js:', await ev(`(() => { const Z = window.__zbl; const S = Z.S; ${String(args.js)}; return 'ok'; })()`));
  console.log('wypiek', await ev('(() => { const b = window.__zbl.S.baked; const P = window.__zbl.S.body.patches; return JSON.stringify({ mapa: b.size, rzeki: b.drainage && b.drainage.width, okno: P.width + "x" + P.height, oknoMB: Math.round(P.bytes / 1048576) }); })()'));
  const orbit = String(args.widok || 'orbita') !== 'gora';
  const list = orbit ? String(args.odl || '2.4,1.6,1.3,1.15').split(',').map(Number) : String(args.zoomy || '0.2,0.45,1,2').split(',').map(Number);
  const sun = args.slonce ? `, ${Number(args.slonce)}` : '';
  for (const v of list) {
    const code = orbit
      ? `Z.setViewMode('orbit'); Z.S.patchOn = true; Z.goVent(Z.S.ventIdx, 0.45${sun}); Z.orbitAt(0, 0, ${v}, 0, 0);`
      : `Z.setViewMode('top'); Z.S.patchOn = true; Z.goVent(Z.S.ventIdx, ${v}${sun});`;
    await ev(`(() => { const Z = window.__zbl; ${code} Z.advance(1.0); return 1; })()`);
    for (let i = 0; i < 4; i++) { await sleep(450); await ev('(() => { window.__zbl.advance(0.3); return 1; })()'); }
    // okna głębszych poziomów pieką się kaskadą (w pasach, z przenikaniem) — czekaj, aż poziom i region się ustalą
    { let prev = ''; let same = 0;
      for (let i = 0; i < 500 && same < 16; i++) {
        const st = await ev('(() => { const P = window.__zbl.S.body.patches; window.__zbl.advance(0.2); const a = P.active >= 0 ? P.slots[P.active].win : null; const R = window.__zbl.S.body.region; return (a ? a.key : 0) + ":" + (R ? R.stats.builds : 0) + (P.job || (R && R.pending) || P.slots.some((s, k) => k !== P.active && s.mix > 0) ? "+" : ""); })()');
        if (st === prev && !st.endsWith('+')) same++; else same = 0;
        prev = st; await sleep(40);
      } }
    await ev('(() => { window.__zbl.advance(0.6); return 1; })()');
    if (args.blysk) {
      console.log('  błysk:', await ev(`(() => { const b = window.__zbl.S.body; const U = b.cloudVol.material.uniforms; const v = window.__zbl.S.vents[window.__zbl.S.ventIdx].dir; const a = b.clouds ? b.clouds.rotation.y : 0; const c = Math.cos(-a), s = Math.sin(-a); const d = [v.x * c + v.z * s, v.y, v.z * c - v.x * s]; b.stormPace = 0; let best = 0, bt = 0; for (let t = 0; t < 40; t += 0.01) { b.stormTime = t; let sum = 0; for (let k = 0; k < 6; k++) { const f = U['uCvFl' + k].value; const l = Math.hypot(f.x, f.y, f.z) || 1; if ((f.x * d[0] + f.y * d[1] + f.z * d[2]) / l > Math.cos(0.2)) sum += f.w; } if (sum > best) { best = sum; bt = t; } } b.stormTime = ${args.blysk === 'brak' ? '0.0001' : 'bt'}; return bt.toFixed(2) + ' s, suma jasności w kadrze ' + best.toFixed(2); })()`));
    }
    await sleep(500);
    const name = `${orbit ? 'odl' : 'zoom'}-${String(v).replace('.', '_')}.png`;
    await screenshotPng(cdp, join(out, name));
    const st = await ev('(() => { const Z = window.__zbl; const P = Z.S.body.patches; const a = P.active >= 0 ? P.slots[P.active].win : null; const f = Z.viewFocus ? Z.viewFocus() : null; const g = 2 * Math.PI / Z.S.baked.size; return (a ? Number(a.level.toFixed(2)) : 0) + ", teksel " + (f ? ((a ? a.st : g) / f.pixel).toFixed(2) : "-") + " px, wypiek okna " + Z.S.stats.bakeMs.toFixed(1) + " ms"; })()');
    console.log(name, 'poziom', st, args.gpu ? 'GPU ' + (await ev('window.__zbl.measureGpu(24).then((v) => v == null ? "-" : v.toFixed(2))')) + ' ms' : '');
    if (args.wypiek) console.log('  wypiek okna (GPU, całe okno):', await ev('window.__zbl.measureBake(5).then((r) => r ? ["pole", r.field.toFixed(1), "dzień", r.day.toFixed(1), "rzeźba", r.relief.toFixed(1), "maski", r.mask.toFixed(1), "razem", r.total.toFixed(1), "ms"].join(" ") : "-")'));
  }
  const errs = logs.errors().filter((l) => !/TimestampQueryPool/.test(l));
  if (errs.length) console.log('Dziennik:\n' + errs.slice(0, 12).join('\n'));
} finally { await chrome.close(); await server.close(); }
process.exit(0);
