// Wypiek NOCNEGO NIEBA miasta na Planecie 21: trzy sfery equirect (Droga Mleczna, z mgławicą, wielka mgławica) z wypiekacza
// `src/3d/skybake/` przez `dema/niebo-webgpu.html` (__demo.sfera). Miejsca mgławic i ustawienie pasa: `src/game/cityBuilder/nieboNocy.js`.
//
//   node scripts/webgpu/niebo-miasta.mjs [--ktore droga,mglawica,basn] [--podglad 1]
//        → public/assets/niebo-miasta-<klucz>.webp (WebP bezstratny 6144 × 3072), z --podglad także .tmp/niebo-miasta/s-<klucz>.png
//
// Bez gwiazd: rysuje je materiał sfery w rozdzielczości ekranu. Mgławice mają kilkanaście stopni, bo pochylona kamera budowy widzi
// tylko tyle nieba nad horyzontem, a większe kształty zlewają się w niej w plamę.
import { mkdirSync, writeFileSync } from 'node:fs';
import { attachLogs, evaluate, parseArgs, repo, startChrome, startVite, waitFor } from './wspolne.mjs';
import { NIEBA, miejsceMglawicy } from '../../src/game/cityBuilder/nieboNocy.js';

const GAZ = {
  lampyPaleta: 1, masyBarwy: 0.9, paleta1: [0.2, 0.85, 1], paleta2: [1, 0.32, 0.62], paleta3: [0.72, 0.32, 1], paleta4: [0.35, 0.42, 1],
  barwaZewn: [0.35, 0.28, 1], barwaHa: [1, 0.25, 0.5], barwaOiii: [0.2, 0.9, 1], srodekX: 0, srodekY: 0, gwiazdLiczba: 8, mgielka: 0.04,
  barwaMgielki: [0.25, 0.14, 0.45], otoczenie: 0.02, blask: 0.25, kolce: 0, uniesienie: [0, 0, 0]
};
/** Niska, rozciągnięta wzdłuż horyzontu i wielka, z wieloma warstwami. */
const NISKA = { ...GAZ, rozmiar: 0.3, wydluzenie: 2.8, kat: 6, masyLiczba: 5, masyRozmiar: 0.6, prog: 0.54, miekkosc: 0.18, ekspozycja: 0.03, nasycenie: 1.75, erozja: 0.6, pylUdzial: 0.9, pylGestosc: 22, jasnosc: 0.12 };
const WIELKA = { ...GAZ, rozmiar: 0.42, wydluzenie: 1.9, kat: -8, masyLiczba: 6, masyRozmiar: 0.9, prog: 0.48, miekkosc: 0.24, ekspozycja: 0.028, nasycenie: 1.7, skala: 7.5, klebyCz: 6.5, erozja: 0.55, pylUdzial: 1, pylGestosc: 26, pylProg: 0.78 };
const PAS = { gwiazdy: 0, srodekX: 0, srodekY: 0, uniesienie: [0.0003, 0.0005, 0.0012], halo: 0.05, ogon: 0.16, ogonAmp: 0.05, szerokosc: 0.02, zgrubienieGr: 0.042, zgrubienieDl: 0.1, pylSzer: 0.02, cirrus: 0.1, pylCz: 13, odnogi: 1.8, hii: 2.4, hiiLiczba: 8, czern: 0.004 };
/** Mgławica: ziarno, kierunek o północy (azymut od wschodu ku północy, wysokość) [stopnie], połowa szerokości obrazu [stopnie], siła. */
const mglawica = (values, seed, az, el, spanDeg, gain) => ({ preset: 'kolorowa', seed, values, spanDeg, gain, ...miejsceMglawicy(az, el) });
const ZESTAWY = {
  droga: { preset: 'nasycona', seed: 3, values: { ...PAS, ekspozycja: 0.17, haloAmp: 0.35, zgrubienieAmp: 2.4, nasycenie: 1.35 }, patches: [] },
  mglawica: { preset: 'jasna', seed: 1, values: { ...PAS, ekspozycja: 0.14, haloAmp: 0.4, nasycenie: 1.6 },
    patches: [mglawica(NISKA, 7, 76, 13, 42, 1.15), mglawica(NISKA, 14, -40, 13, 34, 1), mglawica(NISKA, 10, -100, 12, 28, 0.9)] },
  basn: { preset: 'fioletowa', seed: 1, values: { ...PAS, ekspozycja: 0.13, haloAmp: 0.4, nasycenie: 1.5, zgrubienieAmp: 2 },
    patches: [mglawica(WIELKA, 7, 72, 27, 70, 1.35), mglawica(WIELKA, 3, -38, 24, 66, 1.3), mglawica(NISKA, 2, 228, 15, 40, 1.1)] }
};

const args = parseArgs(), ktore = String(args.ktore || Object.keys(ZESTAWY).join(',')).split(',');
for (const k of ktore) if (!ZESTAWY[k] || !NIEBA[k]) throw Error(`Nieznane niebo: ${k}`);
const { server, base } = await startVite(Number(args.port || 5422)), chrome = await startChrome({ width: 1280, height: 800 });
const logs = await attachLogs(chrome), ev = (e, t = 300000) => evaluate(chrome.cdp, e, t);
let padlo = false;
try {
  await chrome.cdp.send('Page.navigate', { url: `${base}/dema/niebo-webgpu.html?test=1&res=0.25` });
  if (!await waitFor(chrome.cdp, 'window.__demo && (window.__demo.ready === true || window.__demo.error)', 240000, 300)) throw Error('demo wypiekacza nie wstało');
  for (const k of ktore) {
    const r = await ev(`window.__demo.sfera.bake(${JSON.stringify({ res: 1, patchRes: 0.5, ...ZESTAWY[k] })})`);
    if (args.podglad) {
      const url = await ev(`window.__demo.sfera.snapshot('calosc', 3072, 1536)`);
      mkdirSync(`${repo}/.tmp/niebo-miasta`, { recursive: true });
      writeFileSync(`${repo}/.tmp/niebo-miasta/s-${k}.png`, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    }
    const info = await ev(`window.__demo.sfera.exportPrepare(1, 'image/webp', 1)`), czesci = [];
    for (let i = 0; i < info.chunks; i++) czesci.push(await ev(`window.__demo.exportChunk(${i})`));
    writeFileSync(`${repo}/public/${NIEBA[k].url}`, Buffer.from(czesci.join(''), 'base64'));
    console.log(`${k}: ${info.width} × ${info.height}, ${(info.bytes / 1048576).toFixed(1)} MB, wypiek ${Math.round(r.ms)} ms`);
  }
} catch (e) { console.log(e.stack); padlo = true; }
finally {
  const bledy = logs.errors().filter(l => !/TimestampQueryPool/.test(l));
  for (const b of bledy.slice(0, 10)) console.log('BŁĄD', b.slice(0, 600));
  padlo ||= bledy.length > 0;
  await chrome.close(); await server.close();
}
process.exit(padlo ? 1 : 0);
