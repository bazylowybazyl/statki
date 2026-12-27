// Zrzuty dema wyładunku rudy Terra Novy (dema/huta-tn-ruda.html): symulacja do wybranej chwili, potem kadry.
//   node scripts/webgpu/huta-tn-ruda-demo.mjs [--out .tmp/huta-tn/zrzuty] [--rozm 1600x900] [--plan "26:0,1,2;31:3"] [--cien 1]
//     [--pomiar 6 (s na żywo: czas klatki, karta, krok symulacji, pipeline'y)] [--kadr '{"cel":[0,-60,-10],"d":80,"kat":60,"az":0}']
// Plan: chwila symulacji [s] : numery widoków. Kod 1 przy błędzie konsoli, niezerowym bilansie albo pipeline w klatce.
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { attachLogs, evaluate, parseArgs, screenshotPng, sleep, startChrome, startVite, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/huta-tn/zrzuty', [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5520 + Math.floor(Math.random() * 40)));
const chrome = await startChrome({ width: W, height: H, takt: true });
let kod = 0; const { cdp } = chrome, raport = { kadry: [], bledy: [] };
const koniec = async (k) => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } process.exit(k); };
setTimeout(() => { console.error('LIMIT CZASU'); koniec(3); }, (Number(args.limit) || 170) * 1000).unref();
try {
  const logi = await attachLogs(chrome), t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/dema/huta-tn-ruda.html?zrzut=1${args.cien ? '&cien=1' : ''}${args.query ? '&' + args.query : ''}` });
  if (!await waitFor(cdp, 'window.__hutaTn?.gotowe || window.__hutaTn?.bledy?.length', 90000)) throw Error('Demo nie wstało w 90 s');
  const b0 = await evaluate(cdp, 'window.__hutaTn.bledy');
  if (b0?.length) throw Error(b0.join('\n').slice(0, 3000));
  console.log('start', ((Date.now() - t0) / 1000).toFixed(1), 's');
  let t = 0;
  for (const q of String(args.plan || '21:0,2;24:1,3;30:0,6;32:4,5').split(';')) {
    const [chwila, w] = q.split(':'), r = await evaluate(cdp, `window.__hutaTn.naprzod(${Math.max(1 / 60, Number(chwila) - t)})`, 90000);
    t = Number(chwila);
    if (r.bilans.some((x) => x !== 0)) { raport.bledy.push(`bilans ${r.bilans}`); kod = 1; }
    for (const i of w.split(',')) {
      if (i === 'k') await evaluate(cdp, `window.__hutaTn.kadr(${args.kadr})`); else await evaluate(cdp, `window.__hutaTn.widok(${i})`);
      await evaluate(cdp, 'window.__hutaTn.klatki(6)', 60000);
      await screenshotPng(cdp, join(out, `t${chwila}-w${i}.png`));
    }
    console.log('t', chwila, r.faza);
  }
  // `--zywo "1.5:1,3"` — po planie: s sekund na żywo przed każdym kadrem (pył i ruch jak u gracza)
  if (args.zywo) {
    const [s, w] = String(args.zywo).split(':');
    await evaluate(cdp, 'window.__hutaTn.zywo(true)');
    for (const i of w.split(',')) { await evaluate(cdp, `window.__hutaTn.widok(${i})`); await sleep(Number(s) * 1000); await screenshotPng(cdp, join(out, `zywo-w${i}.png`)); }
  }
  if (args.pomiar) {
    await evaluate(cdp, 'window.__hutaTn.widok(0); window.__hutaTn.zywo(true)');
    const p = []; for (let k = 0; k < Number(args.pomiar) * 5; k++) { await sleep(200); p.push(await evaluate(cdp, '(() => { const s = window.__hutaTn.stats(); return [s.cpu, s.gpu, s.krokMs]; })()')); }
    const med = (i) => { const a = p.map((x) => x[i]).sort((x, y) => x - y); return +(a[a.length >> 1] ?? 0).toFixed(2); };
    raport.pomiar = { klatkaMs: med(0), kartaMs: med(1), krokMs: med(2) }; console.log('pomiar', raport.pomiar);
  }
  raport.stats = await evaluate(cdp, 'window.__hutaTn.stats()');
  raport.logi = logi.errors().slice(0, 20);
  if (raport.stats.bledy.length || raport.stats.sync.length) kod = 1;
  console.log(JSON.stringify({ ...raport.stats, licz: undefined }).slice(0, 900)); if (raport.logi.length) console.log('logi', raport.logi.join('\n').slice(0, 1500));
} catch (e) { console.error(String(e.message || e).slice(0, 3500)); kod = 1; }
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
await koniec(kod);
