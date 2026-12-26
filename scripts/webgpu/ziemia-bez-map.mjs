// Ziemia z reguł obok dawnej z mapą (dema/ziemia-proba.html): te same kadry w jednym Chrome, mediana czasu karty, błędy i pipeline'y w klatce.
//
//   node scripts/webgpu/ziemia-bez-map.mjs [--out .tmp/bez-map/demo] [--kadry ring,limb,noc] [--zrodla generator,mapa] [--silnik] [--width 2560 --height 1440]
//
// Kadr: nazwa albo „lon:lat:wys_m:kurs:odchylenie:godzina”. `--silnik` mierzy dodatkowo teren silnika Planety 21 z wysokości ringu.
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { attachLogs, evaluate, parseArgs, screenshotPng, startChrome, startVite, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/bez-map/demo', zrodla = String(args.zrodla || 'generator,mapa').split(',');
const KADRY = { ring: '-92.27:10.8:368000:17.5:0:8.7', limb: '-75:0:368000:20:62:9', noc: '-78:38:368000:0:0:20', zmierzch: '-84:36:368000:0:0:17.6', zmierzchLimb: '-88:30:368000:60:62:17.4', himalaje: '86:28.5:368000:0:0:9.5', tarcza20: '-60:5:20000000:0:0:10', tarcza100: '-60:5:31000000:0:0:10', andy: '-68:-20:368000:0:0:9' };
const kadry = String(args.kadry || 'ring,limb,himalaje').split(',').map(k => [k.replaceAll(':', '_'), (KADRY[k] ?? k).split(':').map(Number)]);
mkdirSync(out, { recursive: true });
const raport = { kadry: {}, bledy: [] };
const chrome = await startChrome({ width: Number(args.width || 2560), height: Number(args.height || 1440), takt: true });
// Serwer dopiero po dostaniu miejsca w kolejce: uruchomiony wcześniej podaje pliki sprzed czekania.
const { server, base } = await startVite(Number(args.port || 5517));
const { cdp } = chrome, logi = await attachLogs(chrome);
let kod = 0;
const karta = () => evaluate(cdp, `(async () => { const C = Core3D, od = C.gpuFrameId; await __ziemia.frames(80); const g = [];
  for (let i = od + 10; i < C.gpuFrameId; i++) { const t = C.gpuFrameMsOf(i); if (t >= 0) g.push(t); } g.sort((a, b) => a - b); return { mediana: g[g.length >> 1], p10: g[Math.floor(g.length * 0.1)], ile: g.length }; })()`, 60000);
try {
  for (const zrodlo of zrodla) {
    const t0 = Date.now();
    await cdp.send('Page.navigate', { url: `${base}/dema/ziemia-proba.html?zrzut=1&czas=40&zrodlo=${zrodlo}${args.query ? '&' + args.query : ''}` });
    if (!await waitFor(cdp, `location.search.includes('zrodlo=${zrodlo}') && (window.__ziemia?.ready || window.__ziemia?.error || window.__ziemia?.bledy.length)`, 90000)) throw Error('Demo nie wystartowało: ' + logi.errors().join('\n'));
    const blad = await evaluate(cdp, 'window.__ziemia.error || window.__ziemia.bledy[0] || null');
    if (blad) throw Error(blad);
    raport[zrodlo] = { start: (Date.now() - t0) / 1000 };
    await evaluate(cdp, "document.body.classList.add('bez-panelu')");
    for (const [nazwa, [lon, lat, wys, kurs = 0, odchylenie = 0, godzina = 10]] of kadry) {
      await evaluate(cdp, `__ziemia.view(${JSON.stringify({ lon, lat, wys, kurs, odchylenie, godzina })}); __ziemia.frames(20)`);
      const t = raport.kadry[`${nazwa}-${zrodlo}`] = await karta();
      await screenshotPng(cdp, join(out, `${nazwa}-${zrodlo}.png`));
      console.log(`${nazwa} ${zrodlo}: ${t.mediana?.toFixed(2)} ms (p10 ${t.p10?.toFixed(2)}, ${t.ile} klatek)`);
    }
    if (args.silnik && zrodlo === zrodla.at(-1)) {
      const [, [lon, lat, wys, kurs, , godzina]] = kadry[0];
      for (const chmury of [1, 0]) {
        await evaluate(cdp, `__ziemia.obraz.globus.poczatek = 5e5; __ziemia.obraz.globus.koniec = 7e5; __ziemia.ustaw({ chmury: ${chmury} }); __ziemia.view(${JSON.stringify({ lon, lat, wys, kurs, odchylenie: 0, godzina })}); __ziemia.frames(30)`);
        const t = raport.kadry['silnik-chmury' + chmury] = await karta();
        await screenshotPng(cdp, join(out, `silnik-chmury${chmury}.png`));
        console.log(`teren silnika z ringu, chmury ${chmury}: ${t.mediana?.toFixed(2)} ms`);
      }
    }
    raport[zrodlo].sync = await evaluate(cdp, '__ziemia.sync');
    raport.bledy.push(...await evaluate(cdp, '__ziemia.bledy'));
  }
  raport.bledy.push(...logi.errors());
} catch (e) { raport.bledy.push(String(e.stack || e)); }
kod = raport.bledy.length ? 1 : 0;
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 2));
console.log(JSON.stringify(Object.fromEntries(zrodla.map(z => [z, raport[z]]))), raport.bledy.slice(0, 6).map(b => String(b).slice(0, 1800)).join('\n'));
await chrome.close(); await server.close();
process.exit(kod);
