// Kadry etapu O1 „obudowa kotła — same bryły” (headless Chrome z GPU przez CDP, własny Vite 5458).
//
//   node scripts/webgpu/huta-obudowa.mjs [--out .tmp/huta/obudowa/o1/kadry] [--rozmiar 5120x1440] [--tylko bateria,kociol]
//        [--warianty 0,1,2]
//
//   bateria  `huta-bateria.html?obudowa=<w>` dla każdego wariantu, ta sama chwila (kocioł na wardze + 2 s): kadr 3 (kamera
//            gry, kotły i linia), zoomy gry nad blokiem (rząd kotłów 0,33; K-S 1,0), ukos jak `huta-ukos.jpg` (od strony
//            składów), widoki C i K, zbliżenie z góry-ukosa na kocioł K-P (jak zbliżenie wzoru), kadr 1; Atlas przy bloku
//   kociol   `huta.html?bateria=0&obudowa=<w>`: kamera gry nad kotłem i ukos
// PNG + JPEG (jakość 90) i raport.json (rysunki, pipeline'y synchroniczne po starcie, błędy).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '5120x1440').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/huta/obudowa/o1/kadry');
mkdirSync(out, { recursive: true });
const only = args.tylko ? String(args.tylko).split(',') : ['bateria', 'kociol'];
const warianty = args.warianty ? String(args.warianty).split(',').map(Number) : [0, 1, 2];

const { server, base } = await startVite(Number(args.port || 5458));
const chrome = await startChrome({ width: W, height: H, takt: true });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 1800000) => evaluate(cdp, e, t);
const report = { rozmiar: [W, H], kadry: {}, strony: {} };

async function jpeg(file) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, captureBeyondViewport: false });
  writeFileSync(file, Buffer.from(data, 'base64'));
}
async function shot(api, name, frames = 4) {
  const info = await ev(`window.${api}.renderFrames(${frames})`);
  await screenshotPng(cdp, join(out, `${name}.png`));
  await jpeg(join(out, `${name}.jpg`));
  const s = await ev(`window.${api}.stats()`);
  const sync = s.pipelines ? s.pipelines.syncAfterReady : s.syncPoStarcie;
  report.kadry[name] = { rysunki: info && info.calls, syncPoStarcie: sync, bledy: (s.errors || []).length };
  console.log(`  ${name}: rysunki ${info && info.calls}, sync po starcie ${sync}`);
}
async function open(page, query, api) {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/dema/${page}?${query}` });
  const ok = await waitFor(cdp, `window.${api} && (window.${api}.ready || window.${api}.errors.length > 0)`, 900000);
  if (!ok) throw new Error(`strona nie wstała (${page}?${query})`);
  const errs = await ev(`window.${api}.errors`);
  if (errs.length) throw new Error(`błąd strony (${page}?${query}): ${errs[0]}`);
  return Date.now() - t0;
}

// kotły baterii w układzie kompleksu (`ukladBaterii.js`: XL 6 090 − 250, ZL 9 050, rozstaw 1 800); płaszczyzna gry K-7 116
const KX = 5840; const KZ = [7250, 9050, 10850];

async function bateria() {
  for (const w of warianty) {
    const ms = await open('huta-bateria.html', `shot=1&obudowa=${w}`, '__bateria');
    const u = await ev('window.__bateria.until("warga", 300)');
    await ev('window.__bateria.simulate(2, 8)');
    const s = await ev('window.__bateria.stats()');
    report.strony[`bateria-o${w}`] = { ms, chwila: u.czas, kociol: u.zdarzenie && u.zdarzenie.kociol, pipelines: s.pipelines };
    console.log(`bateria obudowa=${w}: strona ${ms} ms, ${u.zdarzenie && u.zdarzenie.kociol} na wardze (t ${u.czas} s)`);
    const tag = `o${w}`;
    await ev('window.__bateria.view("3")'); await shot('__bateria', `b-${tag}-w3-gra`);
    await ev('window.__bateria.gameCam(3)'); await shot('__bateria', `b-${tag}-g033-blok`);
    await ev('window.__bateria.gameCam(1)'); await shot('__bateria', `b-${tag}-g1-KS`);
    // cały blok trzech kotłów w jednym kadrze kamery gry (plansza obok `huta-z-gory.jpg`)
    await ev(`window.__bateria.camera(${KX + 250}, ${KZ[1]}, 0.17)`); await shot('__bateria', `b-${tag}-g017-blok`);
    if (w === 2) continue;
    // ukos jak `huta-ukos.jpg`: od strony składów (+z), z góry-ukosa, blok trzech pieców z linią
    await ev(`window.__bateria.cine(${Math.PI / 2 + 0.12}, 0.72, 6400, ${KX + 900}, 116, ${KZ[1] + 300})`); await shot('__bateria', `b-${tag}-ukos-blok`);
    await ev('window.__bateria.view("C")'); await shot('__bateria', `b-${tag}-wC`);
    await ev('window.__bateria.view("K")'); await shot('__bateria', `b-${tag}-wK`);
    // zbliżenie z góry-ukosa na kocioł K-P (jak zbliżenie wzoru: kamera nad brzegiem, kocioł na wprost)
    await ev(`window.__bateria.cine(${Math.PI / 2 + 0.45}, 0.62, 3000, ${KX + 100}, 160, ${KZ[2] + 250})`); await shot('__bateria', `b-${tag}-zblizenie-KP`);
    await ev('window.__bateria.view("1")'); await shot('__bateria', `b-${tag}-w1`);
    if (w === 1) {
      // Atlas dla skali: przy bloku od strony przestrzeni (+z), kamera gry
      await ev(`window.__bateria.atlas(${KX + 200}, ${KZ[2] + 1500}, 0, false)`);
      await ev(`window.__bateria.camera(${KX + 400}, ${KZ[2] + 300}, 0.5)`); await shot('__bateria', `b-${tag}-atlas`);
    }
  }
}

async function kociol() {
  for (const w of warianty.filter((v) => v < 2)) {
    const ms = await open('huta.html', `bateria=0&shot=1&obudowa=${w}`, '__huta');
    await ev('window.__huta.simulate(40)');
    const s = await ev('window.__huta.stats()');
    report.strony[`kociol-o${w}`] = { ms, faza: s.phase, sync: s.syncPoStarcie, bledy: (s.errors || []).length };
    console.log(`jeden kocioł obudowa=${w}: strona ${ms} ms, faza ${s.phase}`);
    const tag = `o${w}`;
    await ev('window.__huta.camera(2400, 9000, 1, 0)'); await shot('__huta', `k-${tag}-gra`);
    await ev('window.__huta.camera(2400, 9000, 0.4, 0)'); await shot('__huta', `k-${tag}-gra04`);
    await ev(`window.__huta.cine(${Math.PI / 2 + 0.45}, 0.62, 3000, 2500, 160, 9250)`); await shot('__huta', `k-${tag}-ukos`);
  }
}

try {
  if (only.includes('bateria')) await bateria();
  if (only.includes('kociol')) await kociol();
} catch (e) {
  report.blad = String(e && e.stack || e);
  console.error(e);
} finally {
  report.bledy = logs.errors();
  writeFileSync(join(out, 'raport.json'), JSON.stringify(report, null, 1));
  await chrome.close();
  await server.close();
}
process.exit(report.bledy?.length || report.blad ? 1 : 0);
