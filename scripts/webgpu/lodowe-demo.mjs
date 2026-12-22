// Zrzuty lodowych olbrzymów na stronie map planet (dema/planety-webgpu.html, materiał gry): tarcza, plamy, chmury z bliska.
//   node scripts/webgpu/lodowe-demo.mjs [--cialo neptune] [--out .tmp/lodowe/a] [--tylko tarcza,wcp] [--width 1600 --height 900]
// Kadr: [szerokość, długość] środka, `odl` w promieniach planety od jej środka, `pora` kąt Słońca od kamery [°].
// Kod wyjścia 1 przy błędzie konsoli.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng } from './wspolne.mjs';

const a = parseArgs(), cialo = a.cialo || 'neptune', out = a.out || '.tmp/lodowe/a', tylko = a.tylko ? String(a.tylko).split(',') : null;
const KADRY = {
  neptune: {
    tarcza: { m: [-20, 28], odl: 3.4, pora: 25 }, tyl: { m: [10, -140], odl: 3.4, pora: 30 }, poludnie: { m: [-62, 90], odl: 3.0, pora: 40 },
    wcp: { m: [-23, 25], odl: 1.62, pora: 40 }, wcpBlisko: { m: [-29.5, 21], odl: 1.16, pora: 50 }, mcp: { m: [-54, 112], odl: 1.3, pora: 45 },
    skuter: { m: [-42, -62], odl: 1.25, pora: 50 }, smugi: { m: [27, 0], odl: 1.35, pora: 62 }, strefa: { m: [-31, 20], odl: 1.07, pora: 55 },
    pietro: { m: [-8, 60], odl: 1.07, pora: 45 }, poludnik: { m: [-30, 180], odl: 1.2, pora: 30 }, biegun: { m: [-88, 0], odl: 1.9, pora: 60 }
  }
}[cialo];
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(a.port || 5661));
const chrome = await startChrome({ width: Number(a.width || 1600), height: Number(a.height || 900) });
const { cdp } = chrome, logs = await attachLogs(chrome), js = (s) => evaluate(cdp, s, 120000);
let zle = 0;
try {
  await cdp.send('Page.navigate', { url: `${base}/dema/planety-webgpu.html?test=1&cialo=${cialo}` });
  if (!await waitFor(cdp, '!!(window.__planety && window.__planety.ready())', 180000, 300)) throw new Error('strona nie wstała');
  await js('new Promise((r) => setTimeout(r, 1500))');
  for (const [n, k] of Object.entries(KADRY)) {
    if (tylko && !tylko.includes(n)) continue;
    await js(`(async () => {
      const P = window.__planety, S = P.S, D = Math.PI / 180, [lat, lon] = ${JSON.stringify(k.m)}, f = (lon + 180) * D, c = Math.cos(lat * D);
      S.spin = 0; S.doba = false; S.target = null; S.labels = false; S.pora = ${k.pora}; S.sunEl = 8;
      if (S.current?.mesh) S.current.mesh.rotation.y = 0;
      S.az = Math.atan2(-Math.cos(f) * c, Math.sin(f) * c); S.el = lat * D; S.dist = ${k.odl};
      for (const e of document.body.children) if (e.tagName !== 'CANVAS') e.style.visibility = 'hidden';
      await new Promise((r) => setTimeout(r, 350));
    })()`);
    await screenshotPng(cdp, join(out, `${n}.png`));
  }
} catch (e) { zle = 1; console.log(String(e)); }
const bledy = logs.errors().filter((l) => !/favicon|DevTools|\[vite\]/.test(l));
for (const b of bledy.slice(0, 8)) { zle = 1; console.log(b.slice(0, 400)); }
await chrome.close?.(); await server.close?.();
process.exit(zle);
