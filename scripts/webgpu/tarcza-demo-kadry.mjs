// Kadry porównawcze dawnego dema tarczy (dema/tarcza-webgpu.html, ?test=1, krokowane): trafienie, seria, pęknięcie, rozruch.
// Runda 3 tarcz nowej gry (reguła `tarcze`): te same chwile co scena `tarczeDawne` narzędzia `gra-zrzuty.mjs` — porównanie
// wyglądu dawnej tarczy z jej portem na polu 3D.  node scripts/webgpu/tarcza-demo-kadry.mjs [--out .tmp/tarcza-demo]
import { join, resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo } from './wspolne.mjs';
const args = parseArgs();
const out = resolve(repo, args.out || '.tmp/tarcza-demo');
mkdirSync(out, { recursive: true });
const { createServer } = await import('vite');
const server = await createServer({ root: repo, configFile: resolve(repo, 'vite.config.js'), logLevel: 'error',
  server: { port: 5460, strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } });
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}`;
const chrome = await startChrome({ width: 1600, height: 900 });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const kroki = async (n) => { await evaluate(cdp, `window.__demo.step(${n})`, 240000); await sleep(120); };
const zrzut = async (n) => { await screenshotPng(cdp, join(out, n + '.png')); console.log(n); };
try {
  await cdp.send('Page.navigate', { url: `${base}/dema/tarcza-webgpu.html?test=1` });
  if (!await waitFor(cdp, 'window.__demo && (window.__demo.ready === true || !!window.__demo.error)', 180000)) throw new Error('demo nie wstało');
  await evaluate(cdp, `document.getElementById('panel').classList.add('hidden'); window.__demo.lookAt(300, 0, 2600); window.__demo.step(30)`);
  await sleep(150);
  await zrzut('d0-spoczynek');
  // 1) pojedyncze trafienie main (100)
  await evaluate(cdp, `window.__demo.hit(900, -250, 100, 'main')`);
  await kroki(3); await zrzut('d1-trafienie-0.05');
  await kroki(9); await zrzut('d1-trafienie-0.2');
  await kroki(18); await zrzut('d1-trafienie-0.5');
  await kroki(240);
  // 2) seria w jeden punkt: 20 trafień main co 0,1 s
  for (let i = 0; i < 20; i++) { await evaluate(cdp, `window.__demo.hit(${-600 + (i % 3) * 8}, 300, 120, 'main')`); await kroki(6); }
  await zrzut('d2-seria');
  await kroki(30); await zrzut('d2-seria-po');
  await kroki(300);
  // 3) ciężkie trafienie special
  await evaluate(cdp, `window.__demo.hit(900, -250, 450, 'special')`);
  await kroki(4); await zrzut('d3-ciezkie-0.07');
  await kroki(14); await zrzut('d3-ciezkie-0.3');
  await kroki(300);
  // 4) pęknięcie
  await evaluate(cdp, `(() => { const d = window.__demo; d.setHP(0.01); return d.hit(900, -250, 400, 'special'); })()`);
  await kroki(9); await zrzut('d4-pekniecie-0.15');
  await kroki(9); await zrzut('d4-pekniecie-0.3');
  await kroki(15); await zrzut('d4-pekniecie-0.55');
  await kroki(30); await zrzut('d4-pekniecie-1.05');
  // 5) rozruch: pełne HP po pęknięciu
  await kroki(60);
  await evaluate(cdp, `window.__demo.fullCharge()`);
  await kroki(12); await zrzut('d5-rozruch-0.2');
  await kroki(12); await zrzut('d5-rozruch-0.4');
  await kroki(20); await zrzut('d5-rozruch-0.75');
} catch (e) { console.log(String(e.stack || e)); }
finally {
  const errs = logs.errors().filter((l) => !/TimestampQueryPool|timestamp/i.test(l));
  console.log('błędy', errs.length, errs.slice(0, 5));
  await chrome.close(); await server.close();
}
