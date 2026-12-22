// Szybkie zrzuty modułu propagandy bez gry: node scripts/webgpu/propaganda-studio.mjs [--tylko plansze,wieza,holo,koszt] [--out .tmp/propaganda/studio]
import { mkdirSync } from 'node:fs'; import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
const args = parseArgs(), out = join(repo, args.out || '.tmp/propaganda/studio'), co = String(args.tylko || 'plansze,wieza,holo').split(','); mkdirSync(out, { recursive: true });
const U = []; const pl = (n, nr, t) => U.push([n, `window.__studio.plansza(${nr}, ${t})`]), wi = (n, o) => U.push([n, `window.__studio.widok(${JSON.stringify(o)})`]);
if (co.includes('plansze')) { pl('p-straz-2', 0, 2.2); pl('p-straz-8', 0, 8); pl('p-dom-8', 1, 8); pl('p-flota-2', 2, 2.2); pl('p-flota-7', 2, 7.4); pl('p-flota-12', 2, 12.4); pl('p-mars-6', 3, 6); }
if (co.includes('wieza')) { wi('w-dzien', { oko: [900, 1900, 420], cel: [0, 0, 480] }); wi('w-noc', { oko: [900, 1900, 420], cel: [0, 0, 480], noc: true }); wi('w-dom-blisko', { oko: [330, 520, 330], cel: [-20, 0, 480], kanal: 1, noc: true }); wi('w-dol', { oko: [260, 420, 70], cel: [-60, -40, 170], noc: true }); wi('w-tyl', { oko: [-900, -1300, 700], cel: [0, 0, 480] }); wi('w-daleko', { oko: [2200, 4600, 700], cel: [0, 0, 400] }); }
if (co.includes('holo')) { wi('h-dzien', { oko: [2600, 1900, 700], cel: [2600, 0, 420] }); wi('h-noc', { oko: [2600, 1900, 700], cel: [2600, 0, 420], noc: true }); wi('h-blisko', { oko: [2900, 700, 420], cel: [2550, 0, 520], noc: true }); wi('h-plac', { oko: [2990, 420, 190], cel: [2600, 0, 60], noc: true }); wi('h-wejscie', { oko: [2600, 1900, 700], cel: [2600, 0, 420], noc: true, holo: .45 }); }
const { server, base } = await startVite(5830 + Math.floor(Math.random() * 60)), chrome = await startChrome({ width: 1600, height: 900 }), L = await attachLogs(chrome); let kod = 0;
const straznik = setTimeout(() => process.exit(1), 150000); straznik.unref();
try {
  const t0 = Date.now(); await chrome.cdp.send('Page.navigate', { url: `${base}/scripts/webgpu/propaganda-studio.html` });
  for (;;) { let s = null; try { s = JSON.parse(await evaluate(chrome.cdp, 'JSON.stringify({ ok: !!window.__studio?.gotowe, blad: window.__studio?.blad || null })', 15000)); } catch { /* ładuje się */ } if (s?.blad) throw new Error(s.blad); if (s?.ok) break; if (Date.now() - t0 > 90000) throw new Error('studio nie wstało'); await sleep(250); }
  console.log(`start ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const [n, js] of U) { await evaluate(chrome.cdp, `(async () => { await ${js}; return 1; })()`, 30000); await screenshotPng(chrome.cdp, join(out, `${n}.png`)); }
  if (co.includes('koszt')) console.log('koszt [mediana, minimum] ms', await evaluate(chrome.cdp, 'window.__studio.koszt()', 60000));
  console.log('zrzuty', U.length, await evaluate(chrome.cdp, 'JSON.stringify(window.__studio.p.stan)'));
} catch (e) { kod = 1; console.error(String(e?.stack || e).slice(0, 3000)); }
const b = L.errors().filter((l) => !/favicon/.test(l)); if (b.length) { kod = 1; console.log('BŁĘDY', b.length, b.slice(0, 5).join('\n').slice(0, 5000)); }
await chrome.close(); await server.close(); process.exit(kod);
