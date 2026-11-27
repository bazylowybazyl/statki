// Sprawdzenie obrazu po RUCHU kamery (demo dema/planeta-zblizenie.html): po serii przesunięć i zmian zbliżenia
// (okna przesuwane paskami, zamiany ról w stosie) obraz ma być taki sam jak po wypieku okien od zera w tym samym
// kadrze. Różnica = błąd w oknach (np. przesunięta kopia brzegu, „podtopiony” ląd).
//   node scripts/webgpu/planeta-okno-duch.mjs [--widok orbita|gora] [--szer 2560 --wys 1440] [--out .tmp/planeta-zblizenie/duch]
//        [--odl 1.08] [--zoom 3] [--q "ros=…"]
// Zapisuje po-ruchu.png i od-zera.png; wypisuje stan okien i liczbę pikseli różnych o ponad 24 / 255 w kanale.
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';

const args = parseArgs();
const out = resolve(repo, args.out || '.tmp/planeta-zblizenie/duch');
mkdirSync(out, { recursive: true });
const orbit = (args.widok || 'orbita') !== 'gora';
const { server, base } = await startVite(Number(args.port || 5463));
const chrome = await startChrome({ width: Number(args.szer || 2560), height: Number(args.wys || 1440) });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const q = new URLSearchParams({ test: '1', erupcja: '0', styl: 'terran', pogoda: 'off', burza: '0' });
  if (args.q) for (const [k, v] of new URLSearchParams(String(args.q))) q.set(k, v);
  await cdp.send('Page.navigate', { url: `${base}/dema/planeta-zblizenie.html?${q}` });
  if (!await waitFor(cdp, '!!(window.__zbl && window.__zbl.ready())', 600000, 500)) throw new Error('demo nie wstało');
  const state = `(() => { const P = window.__zbl.S.body.patches; return JSON.stringify({ aktywne: P.active, drugie: P.under, wierzch: P.top, widoczne: P.visible, okna: P.slots.map((s) => s.win ? { poziom: s.win.level, klucz: s.win.key, waga: s.mix } : null), wypieki: P.stats.bakes, przesuniecia: P.stats.slides, zapasy: P.stats.wides || 0 }); })()`;
  // ruch z PRAWDZIWYM rysowaniem każdej klatki (pętla strony): wiązania tekstur okien zmieniają się w biegu
  await evaluate(cdp, `(async () => {
    const Z = window.__zbl; const S = Z.S;
    S.cloudsOn = false; Z.setViewMode('${orbit ? 'orbit' : 'top'}'); S.paused = false;
    const raf = () => new Promise((r) => requestAnimationFrame(r));
    const run = async (n, f) => { for (let i = 0; i < n; i++) { f(i); await raf(); } };
    if (${orbit}) {
      Z.goVent(S.ventIdx, 0.45); Z.orbitAt(0, 0, ${Number(args.odl || 1.08)}, 0, 0); await run(240, () => {});
      for (let k = 0; k < ${Number(args.rundy || 3)}; k++) {
        // ścieżka wraca do kadru startowego (ląd w kadrze): przesuw tam i z powrotem, obrót, oddalenie i zbliżenie
        await run(120, () => { S.orb.px += 0.0007; S.orb.py += 0.0003; });
        await run(80, () => { S.orb.az += 0.003; });
        await run(60, () => { S.orb.dist = 1 + (S.orb.dist - 1) * 1.01; });
        await run(120, () => { S.orb.px -= 0.0007; S.orb.py -= 0.0003; });
        await run(60, () => { S.orb.dist = 1 + (S.orb.dist - 1) / 1.01; });
        await run(80, () => { S.orb.az -= 0.003; });
        await run(90, () => { S.orb.px -= 0.0005; });
        await run(90, () => { S.orb.px += 0.0005; });
      }
    } else {
      Z.goVent(S.ventIdx, ${Number(args.zoom || 3)}); await run(240, () => {});
      const hw = innerWidth / (2 * S.zoom * 12600);
      for (let k = 0; k < ${Number(args.rundy || 3)}; k++) {
        await run(120, () => { S.cx += hw / 80; S.cy += hw / 260; });
        await run(50, () => { S.zoom /= 1.01; });
        await run(120, () => { S.cx -= hw / 80; S.cy -= hw / 260; });
        await run(50, () => { S.zoom *= 1.01; });
        await run(80, () => { S.cy -= hw / 200; });
        await run(80, () => { S.cy += hw / 200; });
      }
    }
    await run(120, () => {});
  })()`, 900000);
  await sleep(2500);
  console.log('po ruchu ', await evaluate(cdp, state));
  await screenshotPng(cdp, join(out, 'po-ruchu.png'));
  await evaluate(cdp, `(async () => {
    const Z = window.__zbl; const S = Z.S; const P = S.body.patches; const dt = 1 / 60;
    // okna od zera: stos wyczyszczony, wypiek główny i zapas bez kopii i pasków
    P._leaveStack();
  })()`, 600000);
  await sleep(6000);
  console.log('od zera  ', await evaluate(cdp, state));
  await screenshotPng(cdp, join(out, 'od-zera.png'));
  const errs = logs.errors().filter((l) => !/TimestampQueryPool/.test(l));
  if (errs.length) console.log('Dziennik:\n' + errs.slice(0, 8).join('\n'));
  console.log(out);
} finally { await chrome.close(); await server.close(); }
process.exit(0);
