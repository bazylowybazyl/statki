// Koszt kafli planet z reguł na karcie (dema/reguly-lawka.html): wczytanie, kompilacja kernela, pełny kadr od zera i jeden kafel.
//
//   node scripts/webgpu/reguly-lawka.mjs [--planety ziemia,merkury,luna] [--width 2560 --height 1440] [--razy 3]
import { attachLogs, evaluate, parseArgs, startChrome, startVite, waitFor } from './wspolne.mjs';

const args = parseArgs(), planety = String(args.planety || 'ziemia,merkury,luna').split(','), razy = Number(args.razy || 3), szer = Number(args.width || 2560), wysPx = Number(args.height || 1440);
const KADRY = { ziemia: { pampa: [-62, -35], himalaje: [86, 28.5] }, merkury: { huta: [-91.5, 32], wyzyna: [12, -20], kopalnia: [-30.6, -16.9] }, luna: { stocznia: [-16, 29], wyzyna: [5, -22], tycho: [-11.3, -43] } }, WYS = [5000, 30000, 140000, 400000, 4e6];
const chrome = await startChrome({ width: 800, height: 600, takt: true });
const { server, base } = await startVite(Number(args.port || 5523));
const { cdp } = chrome, logi = await attachLogs(chrome); let kod = 0;
try {
  await cdp.send('Page.navigate', { url: `${base}/dema/reguly-lawka.html` });
  if (!await waitFor(cdp, 'window.__lawka?.gotowe || window.__lawka?.blad', 60000)) throw Error('Ławka nie wstała: ' + logi.errors().join('\n'));
  const blad = await evaluate(cdp, 'window.__lawka.blad'); if (blad) throw Error(blad);
  for (const p of planety) {
    const s = await evaluate(cdp, `__lawka.przygotuj('${p}')`, 90000); console.log(`${p}: dane ${(s.dane / 1000).toFixed(1)} s, kompilacja kernela ${(s.kompilacja / 1000).toFixed(1)} s, liczby na karcie ${s.liczbyMB.toFixed(0)} MB`);
    for (const [nazwa, [lon, lat]] of Object.entries(KADRY[p])) {
      const w = []; for (const wys of WYS) { const m = []; for (let i = 0; i < razy; i++) m.push(await evaluate(cdp, `__lawka.kadr('${p}', ${JSON.stringify({ lon, lat, wys, szer, wysPx })})`, 60000)); m.sort((a, b) => a.ms - b.ms); const x = m[m.length >> 1]; w.push(`${wys / 1000} km: ${x.kafli} kafli ${x.ms.toFixed(1)} ms (${(x.naKafel * 1000).toFixed(0)} µs)`); }
      console.log(`  ${nazwa.padEnd(9)} ${w.join(' | ')}`);
    }
  }
  const b = [...await evaluate(cdp, '__lawka.bledy'), ...logi.errors()]; if (b.length) { kod = 1; console.log('BŁĘDY\n' + b.slice(0, 5).map(x => String(x).slice(0, 1500)).join('\n')); }
} catch (e) { kod = 1; console.log(String(e.stack || e).slice(0, 3000), logi.errors().slice(0, 3)); }
await chrome.close(); await server.close(); process.exit(kod);
