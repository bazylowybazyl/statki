// WYPIEK OBRAZÓW TŁA STREFY DO PLIKÓW (decyzja SPEC 2026-11-24, reguła `strefa-w-grze`): tło galaktyki 2560 × 1600 i
// sześć wariantów mgławic 1280 × 800 — te same nastawy co gra i demo (`src/3d/sector/zoneBakeStamp.js`, wypiekacz
// `ZoneBakes`), sektor ze stałego ziarna `SECTOR_SEED` → `public/assets/strefa/<jednostka>.webp` (WebP bezstratny, sRGB
// 8 bit z ditheringiem — wartość tekstury wypieku po odwróceniu ACES gry, jak `nebula.webp`) + `stempel.json` (ziarno i
// wersja sektora, wersja wypieku, hasz nastaw, rozmiary). Kontrola: każdy plik dekodowany z powrotem i porównany bajt
// w bajt z pikselami wypieku (WebP przeglądarki przy jakości 1 ma być bezstratny).
// Renderer: demo mapy gwiezdnej (`dema/mapa-gwiezdna.html?test=1` — WebGPURenderer bez gry), headless.
//
//   node scripts/webgpu/strefa-wypiek.mjs [--zapisz 1] [--out .tmp/strefa-wypiek]
// Bez --zapisz pliki idą do --out (podgląd); z --zapisz 1 — do public/assets/strefa/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, waitFor, evaluate, repo } from './wspolne.mjs';

const args = parseArgs();
const dir = args.zapisz === '1' ? resolve(repo, 'public/assets/strefa') : resolve(repo, args.out || '.tmp/strefa-wypiek');
mkdirSync(dir, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5521));
const chrome = await startChrome({ width: 1280, height: 720 });
const { cdp } = chrome;
const ev = (e) => evaluate(cdp, e, 900000);
let failed = false;
try {
  await cdp.send('Page.navigate', { url: `${base}/dema/mapa-gwiezdna.html?test=1&seed=1` });
  if (!await waitFor(cdp, '!!(window.__mapa && (window.__mapa.ready || window.__mapa.error))', 240000, 400)) throw new Error('demo nie wstało');
  await ev('window.__mapa.waitBakes()');
  const info = await ev(`(async () => {
    const [{ ZoneBakes }, St, S, { SECTOR_SEED }] = await Promise.all([
      import('/src/3d/sector/zoneBakes.js'), import('/src/3d/sector/zoneBakeStamp.js'), import('/src/game/sector/index.js'), import('/src/data/starSystems.js')]);
    const sector = S.generateSector({ seed: SECTOR_SEED });
    const b = new ZoneBakes(window.__mapa.renderer, sector);
    const t0 = performance.now();
    await b.finishNow();
    const bakeMs = Math.round(performance.now() - t0);
    const units = St.zoneBakeUnits(SECTOR_SEED);
    const out = [];
    window.__wypiek = [];
    const b64 = (blob) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    for (let i = 0; i < units.length; i++) {
      const { width, height, pixels } = await b.exportPixels(i, 1);
      const cv = new OffscreenCanvas(width, height);
      cv.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
      const blob = await cv.convertToBlob({ type: 'image/webp', quality: 1 });
      // kontrola bezstratności: dekodowanie pliku i porównanie bajtów
      const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const cv2 = new OffscreenCanvas(width, height);
      const c2 = cv2.getContext('2d', { willReadFrequently: true });
      c2.drawImage(bmp, 0, 0);
      const back = c2.getImageData(0, 0, width, height).data;
      let diff = 0, maxd = 0;
      for (let k = 0; k < pixels.length; k++) { const d = Math.abs(back[k] - pixels[k]); if (d) { diff++; if (d > maxd) maxd = d; } }
      let sum = 0; for (let k = 0; k < pixels.length; k += 4) sum += pixels[k] + pixels[k + 1] + pixels[k + 2];
      window.__wypiek.push(await b64(blob));
      out.push({ name: units[i].name, file: units[i].file, width, height, bytes: blob.size, rozne: diff, maksRoznica: maxd, srednia: +(sum / (pixels.length / 4) / 3).toFixed(2) });
    }
    const stamp = St.zoneBakeStamp(SECTOR_SEED, sector.version);
    b.dispose();
    return { bakeMs, units: out, stamp };
  })()`);
  console.log('wypiek', info.bakeMs, 'ms');
  for (let i = 0; i < info.units.length; i++) {
    const u = info.units[i];
    const data = await ev(`window.__wypiek[${i}]`);
    writeFileSync(join(dir, u.file), Buffer.from(data, 'base64'));
    console.log(u.file.padEnd(24), `${u.width}×${u.height}`, `${(u.bytes / 1048576).toFixed(2)} MB`, `różne bajty po dekodowaniu ${u.rozne} (maks ${u.maksRoznica})`, `średnia ${u.srednia}`);
    if (u.rozne) failed = true;
  }
  const stamp = { ...info.stamp, narzedzie: 'scripts/webgpu/strefa-wypiek.mjs', wypieczono: new Date().toISOString().slice(0, 10) };
  writeFileSync(join(dir, 'stempel.json'), JSON.stringify(stamp, null, 2) + '\n');
  console.log('stempel', JSON.stringify(info.stamp));
  console.log('katalog', dir);
} catch (e) {
  failed = true;
  console.log('BŁĄD', e?.stack || e);
} finally {
  await chrome.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
