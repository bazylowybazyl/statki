// Zrzuty próby „Mars na silniku Planety 21” (dema/mars-proba.html): te same kadry z silnika i z dzisiejszej mapy.
//
//   node scripts/webgpu/mars-proba-demo.mjs [--out .tmp/mars-proba] [--width 1600 --height 900]
//     [--wariant dopasowane|surowe] [--kadry glob,olympus,…] [--bezMapy] [--chmury 0]
//
// Kadr: nazwa → { miejsce (indeks MIEJSCA w dema/mars-proba/dane.js) albo lonE / latN, wysM, pochylenieS, poraDnia }.
// Wynik: `<out>/<wariant>-<kadr>-silnik.png`, `…-mapa.png`, `raport.json` (stan dema, błędy konsoli). Kod 1 przy błędzie.
// Wymaga siatki: `node scripts/planety/mars-siatka21.mjs`.
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { attachLogs, evaluate, parseArgs, screenshotPng, startChrome, startVite, waitFor } from './wspolne.mjs';

const KADRY = {
  glob: { miejsce: 0 },
  globWschod: { lonE: 75, latN: 5 },
  tharsis: { lonE: -110, latN: 2, wysM: 2600000 },
  olympus: { miejsce: 1 },
  olympusNisko: { lonE: -133.8, latN: 14.6, wysM: 60000, pochylenieS: 62 },
  valles: { miejsce: 2 },
  vallesNisko: { lonE: -71.5, latN: -9.6, wysM: 12000, pochylenieS: 0, kursS: 90 },
  brzeg: { miejsce: 3 },
  brzegNisko: { lonE: -18, latN: 14, wysM: 30000 },
  las: { lonE: -18, latN: 14, wysM: 1500 },
  wyzyny: { lonE: 20, latN: -25, wysM: 400000 },
  wyzynyNisko: { lonE: 20, latN: -25, wysM: 9000 },
  wyzynyGrunt: { lonE: 20, latN: -25, wysM: 60 },
  hellas: { miejsce: 4 },
  biegun: { miejsce: 5 }
};

const args = parseArgs();
const out = args.out || '.tmp/mars-proba';
const width = Number(args.width || 1600), height = Number(args.height || 900);
const wariant = args.wariant === 'surowe' ? 'surowe' : 'dopasowane';
const nazwy = (typeof args.kadry === 'string' ? args.kadry.split(',') : ['glob', 'globWschod', 'olympus', 'valles', 'brzeg', 'hellas']);
for (const n of nazwy) if (!KADRY[n]) throw Error(`Nieznany kadr „${n}”. Dostępne: ${Object.keys(KADRY).join(', ')}`);
mkdirSync(out, { recursive: true });

const { server, base } = await startVite(Number(args.port || 5497));
let chrome, kod = 0;
const raport = { wariant, width, height, kadry: {}, bledy: [] };
try {
  chrome = await startChrome({ width, height, takt: true });
  const { cdp } = chrome, logs = await attachLogs(chrome);
  const zapytanie = `czas=0&wariant=${wariant}${args.chmury === '0' ? '&chmury=0' : ''}`;
  await cdp.send('Page.navigate', { url: `${base}/dema/mars-proba.html?${zapytanie}` });
  if (!await waitFor(cdp, 'window.__mars?.ready || window.__mars?.error', 240000)) throw Error('Demo nie wystartowało w 240 s.');
  const blad = await evaluate(cdp, 'window.__mars.error || null');
  if (blad) throw Error(`Demo zgłosiło błąd: ${blad}`);
  raport.start = await evaluate(cdp, 'window.__mars.stats()');
  for (const nazwa of nazwy) {
    await evaluate(cdp, `window.__mars.tryb('silnik'); window.__mars.view(${JSON.stringify(KADRY[nazwa])});`);
    // Roślinność dochodzi porcjami; z orbity flaga jest gotowa od razu.
    await waitFor(cdp, 'window.__mars.stats().roslinnoscGotowa === true', 30000);
    await evaluate(cdp, 'window.__mars.frames(8)');
    await screenshotPng(cdp, join(out, `${wariant}-${nazwa}-silnik.png`));
    raport.kadry[nazwa] = await evaluate(cdp, 'window.__mars.stats()');
    if (!args.bezMapy) {
      await evaluate(cdp, `window.__mars.tryb('mapa')`);
      if (!await waitFor(cdp, `window.__mars.stats().mapa === 'gotowa'`, 120000)) throw Error('Dzisiejsza mapa się nie wczytała.');
      await evaluate(cdp, 'window.__mars.frames(8)');
      await screenshotPng(cdp, join(out, `${wariant}-${nazwa}-mapa.png`));
    }
  }
  raport.bledy = logs.errors();
  if (raport.bledy.length) kod = 1;
} catch (e) {
  raport.bledy.push(String(e.stack || e));
  kod = 1;
} finally {
  writeFileSync(join(out, `raport-${wariant}.json`), JSON.stringify(raport, null, 2));
  await chrome?.close();
  await server.close();
}
console.log(`${kod ? 'BŁĄD' : 'OK'} · ${Object.keys(raport.kadry).length} kadrów → ${out}` + (raport.bledy.length ? `\n${raport.bledy.slice(0, 12).join('\n')}` : ''));
process.exit(kod);
