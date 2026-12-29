// Zrzuty i czas karty dema światła odbitego (`dema/swiatlo-odbite.html`).
//   node scripts/webgpu/swiatlo-odbite-demo.mjs [--sceny dzien-ulica,noc-handel,…] [--out .tmp/swiatlo-odbite/zrzuty] [--width 1920] [--height 1080]
// Scena = pora-kadr. Na scenę: dawne, nowe, samo światło; dla pierwszej także promień przed odszumieniem, kostki i same sondy.
import { mkdirSync } from 'node:fs';
import { attachLogs, evaluate, parseArgs, repo, screenshotPng, startChrome, startVite, waitFor, writeJson } from './wspolne.mjs';

const args = parseArgs(), OUT = `${repo}/${args.out || '.tmp/swiatlo-odbite/zrzuty'}`;
const sceny = String(args.sceny || 'dzien-ulica,noc-ulica,dzien-podworko,noc-handel,zachod-gora').split(',').map((s) => s.split('-'));
mkdirSync(OUT, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5472)), chrome = await startChrome({ width: Number(args.width || 1920), height: Number(args.height || 1080) });
const logs = await attachLogs(chrome), ev = (e, t = 60000) => evaluate(chrome.cdp, e, t), wyn = {}, t0 = Date.now(), czas = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;
let padlo = false;
try {
  await chrome.cdp.send('Page.navigate', { url: `${base}/dema/swiatlo-odbite.html?czysto=1` });
  if (!await waitFor(chrome.cdp, 'window.__odbite && (window.__odbite.ready || window.__odbite.error)', 240000, 300)) throw Error('demo nie wstało');
  const blad = await ev('window.__odbite.error'); if (blad) throw Error(blad);
  console.log('start', czas());
  for (const [i, [pora, kadr]] of sceny.entries()) {
    const n = `${pora}-${kadr}`, u = (o) => ev(`(async () => { __odbite.ustaw(${JSON.stringify(o)}); await __odbite.klatki(3); return 1; })()`);
    await u({ pora, kadr, porownanie: 'nowe', widok: 0, tryb: 'piksel' });
    wyn[n] = await ev('__odbite.spokoj()');
    await screenshotPng(chrome.cdp, `${OUT}/${n}-nowe.png`);
    const inne = [['swiatlo', { widok: 1 }], ...(i ? [] : [['promien', { widok: 2 }], ['kostki', { widok: 3 }]])];
    for (const [nazwa, o] of inne) { await u(o); await screenshotPng(chrome.cdp, `${OUT}/${n}-${nazwa}.png`); }
    if (!i) { await u({ widok: 1, tryb: 'sondy' }); await ev('__odbite.klatki(60)'); await screenshotPng(chrome.cdp, `${OUT}/${n}-sondy.png`); }
    await u({ widok: 0, porownanie: 'dawne', tryb: 'piksel' });
    await screenshotPng(chrome.cdp, `${OUT}/${n}-dawne.png`);
    console.log(n, czas(), JSON.stringify(wyn[n]));
  }
  writeJson(`${OUT}/wyniki.json`, wyn);
} catch (e) { console.log(e.stack); padlo = true; }
finally {
  const bledy = logs.errors();
  for (const l of bledy.slice(0, 12)) console.log('BŁĄD', l.slice(0, 900));
  padlo ||= bledy.length > 0;
  await chrome.close(); await server.close();
}
process.exit(padlo ? 1 : 0);
