#!/usr/bin/env node
// ZRZUTY PALMA NOVA BEZ GRY: strona `dema/miasto-b.html` w Chrome przez kolejkę komputera, jeden start na wszystkie kadry.
//   node scripts/webgpu/miasto-b-podglad.mjs                                   — miejsca przelotu i widoki projektu, dzień i noc
//   node scripts/webgpu/miasto-b-podglad.mjs --kadry "x:1500;punkt:5500,2500,260:6100,3350,250:50" --pory dzien --bez laguna --out .tmp/x
// Raport: czas karty i procesora, trójkąty części, błędy konsoli, pipeline'y w biegu (kod wyjścia 1 przy błędzie). Bez Chrome: `scripts/miastoB-podglad.mjs`.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { attachLogs, evaluate, parseArgs, repo, screenshotPng, startChrome, startVite, writeJson } from './wspolne.mjs';

const args = parseArgs(), out = resolve(repo, args.out || '.tmp/miasto-b/podglad'), [width, height] = String(args.rozmiar || '1920x1080').split('x').map(Number); mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5437)), chrome = await startChrome({ width, height }), logs = await attachLogs(chrome), { cdp } = chrome, raport = { kadry: [] }; let zle = false;
try {
  const t0 = Date.now(); await cdp.send('Page.navigate', { url: `${base}/dema/miasto-b.html?zrzut=1${args.bez ? `&bez=${args.bez}` : ''}` });
  // Strona, która nie wstała, mówi dlaczego i czeka na poprawkę pliku (Vite przeładowuje ją sam), najwyżej `--czekaj` sekund razem.
  const doKiedy = Date.now() + 1000 * Number(args.czekaj ?? 240); let opis = '', pusta = 0;
  while (!await evaluate(cdp, '!!window.__miastoB?.gotowe').catch(() => false)) {
    const q = await evaluate(cdp, "JSON.stringify({ hak: !!window.__miastoB, bledy: window.__miastoB?.bledy ?? [], start: document.querySelector('#start')?.textContent?.slice(0, 200) })").catch((e) => String(e)); if (q !== opis) console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', opis = q);
    if (q.includes('"hak":false') && ++pusta === 25) { console.log('ponowne wczytanie strony'); await cdp.send('Page.reload', { ignoreCache: true }); }
    if (Date.now() > doKiedy) throw new Error('strona nie wstała: ' + opis + '\n' + JSON.stringify(logs.errors().slice(0, 8))); await new Promise((ok) => setTimeout(ok, 1500));
  }
  raport.start = (Date.now() - t0) / 1000; const kadry = args.kadry ? String(args.kadry).split(';').map((k) => [k.replace(/[^\w.,-]+/g, '_').slice(0, 60), k]) : Object.entries(await evaluate(cdp, 'window.__miastoB.kadry'));
  for (const pora of String(args.pory || 'dzien,noc').split(',')) for (const [nazwa, k] of kadry) {
    const stan = await evaluate(cdp, `(async () => { const m = window.__miastoB; m.noc(${pora === 'noc'}); m.czas(${Number(args.czas ?? 12)}); m.kadr(${JSON.stringify(k)}); await m.czekaj(${Number(args.klatki ?? 40)}); return m.stan(); })()`, 120000), plik = join(out, `${nazwa.replace(/[^\p{L}\d_-]+/gu, '_')}${pora === 'noc' ? '-noc' : ''}.png`);
    await screenshotPng(cdp, plik); raport.kadry.push({ nazwa, pora, plik, ...stan }); console.log(`${plik}  karta ${stan.gpu?.toFixed(2)} ms  ${stan.czesci.map((c) => `${c.id} ${(c.stan.trojkaty / 1e3).toFixed(0)}k/${c.stan.rysunki}`).join('  ')}`);
  }
  const st = await evaluate(cdp, 'window.__miastoB.stan()'); const braki = st.czesci.flatMap((c) => c.stan.braki ?? []); if (braki.length) { zle = true; console.log('BRAKI', braki.slice(0, 8)); }
  if (st.bledy.length || st.sync.length) { zle = true; console.log('BŁĘDY', st.bledy.slice(0, 6), 'pipeline’y w biegu', st.sync); }
} catch (e) { zle = true; raport.blad = String(e.stack || e); console.error(raport.blad); } finally { raport.konsola = logs.errors(); if (raport.konsola.length) { zle = true; console.log('konsola:', raport.konsola.slice(0, 8)); } writeJson(join(out, 'raport.json'), raport); await chrome.close(); await server.close(); }
process.exit(zle ? 1 : 0);
