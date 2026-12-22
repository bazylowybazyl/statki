// Szybkie zrzuty ciągów ekranów na bryłach ringu: node scripts/webgpu/propaganda-ciagi.mjs [--tylko port,kanal,okna,korona,palace,bramy,alarm,koszt,mars,studio] [--out .tmp/propaganda/ciagi-gra]
import { mkdirSync } from 'node:fs'; import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
const args = parseArgs(), out = join(repo, args.out || '.tmp/propaganda/ciagi-gra'), co = String(args.tylko || 'kanal,okna,korona,palace,bramy,alarm').split(','), [W, H] = String(args.rozm || '1600x900').split('x').map(Number); mkdirSync(out, { recursive: true });
const U = [], d = (g, n, o) => { if (co.includes(g)) U.push([n, o]); };
for (const [x, noc] of [['dzien', false], ['noc', true]]) {
  d('kanal', `kanal-gra-${x}`, { gdzie: 'kanal', oko: [-2600, 0, 1150], cel: [1700, 0, -350], noc }); d('kanal', `kanal-sciana-${x}`, { gdzie: 'kanal', oko: [-700, 300, -250], cel: [1500, -1300, -800], noc });
  d('okna', `okna-${x}`, { gdzie: 'kanal', oko: [-300, 650, -700], cel: [1900, -1260, -1250], noc }); d('korona', `korona-${x}`, { gdzie: 'wysoki', oko: [-2500, -3500, 4200], cel: [1200, -10300, 8450], noc });
  for (const n of ['helios', 'forum', 'selene']) d('palace', `${n}-${x}`, { gdzie: n, oko: [-1500, 0, 700], cel: [200, -2750, -260], noc });
}
d('okna', 'okna-przemysl', { gdzie: 'kanal', oko: [-300, -650, -700], cel: [1900, 1260, -1250], noc: true }); d('korona', 'korona-kanal', { gdzie: 'wysoki', oko: [-6000, 0, 900], cel: [3000, -9000, 6200], noc: true }); d('korona', 'korona-blisko', { gdzie: 'wysoki', oko: [-600, -9300, 8100], cel: [600, -10300, 8450], noc: true });
d('korona', 'niebo', { gdzie: 'wysoki', oko: [-2600, -8200, 5700], cel: [700, -11600, 8200], noc: true });
for (const noc of [false, true]) { d('bramy', `brama-kosmos-${noc ? 'noc' : 'dzien'}`, { gdzie: 'brama', oko: [-1700, 21500, 1500], cel: [0, 12900, 700], noc, t: 42 }); d('bramy', `brama-kanal-${noc ? 'noc' : 'dzien'}`, { gdzie: 'brama', oko: [900, -1500, 700], cel: [0, 2000, 900], noc, t: 42 }); }
// port R01: metry od R01 (wlot tunelu 9700, wylot 14200)
for (const [x, noc] of [['dzien', false], ['noc', true]]) for (const [n, oko, cel] of [['start', [600, 0, 700], [5200, 0, 100]], ['sciana', [2300, 300, -200], [4600, -1300, -850]], ['przemysl', [2300, -300, -200], [4600, 1300, -850]], ['portal', [6900, 0, 500], [9700, 0, 560]], ['tunel', [10050, -250, 150], [12400, 700, 850]], ['wylot', [17300, 0, 500], [14200, 0, 500]]]) d('port', `port-${n}-${x}`, { gdzie: 'port', oko, cel, noc, t: 31 });
d('port', 'port-koniec', { gdzie: 'port', oko: [-11200, 500, -200], cel: [-9200, -1300, -760], noc: false }); d('port', 'port-alarm', { gdzie: 'port', oko: [6300, 0, 600], cel: [9700, 0, 420], noc: true, alarm: 2.2 });
d('alarm', 'alarm-kanal', { gdzie: 'kanal', oko: [-2600, 0, 1150], cel: [1700, 0, -350], noc: true, alarm: 1.1 }); d('alarm', 'alarm-okna', { gdzie: 'kanal', oko: [-300, 650, -700], cel: [1900, -1260, -1250], noc: true, alarm: 9 });
if (co.includes('mars')) for (const [n, o] of [['mars-kanal', { gdzie: 'kanal', oko: [-2600, 0, 1150], cel: [1700, 0, -350] }], ['mars-okna', { gdzie: 'kanal', oko: [-300, 650, -700], cel: [1900, -1260, -1250] }], ['mars-palac', { gdzie: 'forum', oko: [-1200, -1000, 520], cel: [150, -2750, -260] }]]) U.push([n, { ...o, noc: true, frakcja: 'mars_yards' }]);
const { server, base } = await startVite(5890 + Math.floor(Math.random() * 60)), chrome = await startChrome({ width: W, height: H }), L = await attachLogs(chrome); let kod = 0;
const straznik = setTimeout(async () => { console.log('LIMIT'); try { await chrome.close(); } finally { process.exit(1); } }, 120000); straznik.unref();
try {
  const t0 = Date.now(); await chrome.cdp.send('Page.navigate', { url: `${base}/scripts/webgpu/propaganda-ciagi.html` });
  for (;;) { let s = null; try { s = JSON.parse(await evaluate(chrome.cdp, 'JSON.stringify({ ok: !!window.__studio?.gotowe, blad: window.__studio?.blad || null })', 15000)); } catch { /* ładuje się */ } if (s?.blad) throw new Error(s.blad); if (s?.ok) break; if (Date.now() - t0 > 90000) throw new Error('studio nie wstało'); await sleep(250); }
  console.log(`start ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const [n, o] of U) { const s = await evaluate(chrome.cdp, `(async () => { try { return JSON.stringify(await window.__studio.widok(${JSON.stringify(o)})); } catch (e) { return 'BŁĄD ' + (e?.stack || e); } })()`, 30000); if (!s || String(s).startsWith('BŁĄD')) { kod = 1; console.log(n, String(s).slice(0, 700)); } await screenshotPng(chrome.cdp, join(out, `${n}.png`)); if (n === U[0][0]) console.log(s); if (co.includes('koszt') && /gra-noc|forum-noc/.test(n)) console.log('koszt', n, await evaluate(chrome.cdp, 'window.__studio.koszt()', 60000)); }
  if (co.includes('studio')) {
    // w tym samym Chrome: plansze telebimu, wieża i hologramy (propaganda-studio.html)
    await chrome.cdp.send('Page.navigate', { url: `${base}/scripts/webgpu/propaganda-studio.html` }); const t1 = Date.now();
    for (;;) { let s = null; try { s = JSON.parse(await evaluate(chrome.cdp, 'JSON.stringify({ ok: !!window.__studio?.gotowe && !!window.__studio.plansza, blad: window.__studio?.blad || null })', 15000)); } catch { /* ładuje się */ } if (s?.blad) throw new Error(s.blad); if (s?.ok) break; if (Date.now() - t1 > 60000) throw new Error('studio plansz nie wstało'); await sleep(250); }
    const h = { oko: [2600, 1500, 640], cel: [2600, 0, 600], noc: true };
    for (const [n, js] of [['p-razem', 'plansza(0, 8)'], ['p-pamiec', 'plansza(1, 8)'], ['s-strazniczka', `widok(${JSON.stringify(h)})`], ['s-strazniczka-dzien', `widok(${JSON.stringify({ ...h, noc: false })})`], ['s-strazniczka-blisko', `widok(${JSON.stringify({ oko: [2850, 560, 760], cel: [2590, 0, 770], noc: true })})`], ['s-wieza', `widok(${JSON.stringify({ oko: [900, 1900, 420], cel: [0, 0, 480], noc: true })})`], ['s-mars', `widok(${JSON.stringify({ oko: [500, 1500, 900], cel: [0, 0, 760], kanal: 3, noc: true })})`]]) { const w = await evaluate(chrome.cdp, `(async () => { try { await window.__studio.${js}; return 1; } catch (e) { return 'BŁĄD ' + (e?.stack || e); } })()`, 30000); if (w !== 1) { kod = 1; console.log(n, String(w).slice(0, 500)); } await screenshotPng(chrome.cdp, join(out, `${n}.png`)); }
  }
  console.log('zrzuty', U.length, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
} catch (e) { kod = 1; console.error(String(e?.stack || e).slice(0, 3000)); }
const b = L.errors().filter((l) => !/favicon/.test(l)); if (b.length) { kod = 1; console.log('BŁĘDY', b.length, b.slice(0, 5).join('\n').slice(0, 5000)); }
await chrome.close(); await server.close(); process.exit(kod);
