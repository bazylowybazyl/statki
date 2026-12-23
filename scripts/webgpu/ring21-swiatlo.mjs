// Światło ringu 21 (etap 1): zrzuty „dawne” / „nowe” tej samej klatki, błyski przy mieście i czas karty na zmianę — jedno
// uruchomienie gry.   node scripts/webgpu/ring21-swiatlo.mjs [--podejscia CENTRUM,ULICE,NOC] [--rozm 2560x1440] [--rundy 3] [--out …]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPng } from './png.mjs';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), out = join(repo, args.out || '.tmp/ring21-swiatlo');
const [W, H] = String(args.rozm || '2560x1440').split('x').map(Number);
const PODEJSCIA = String(args.podejscia || 'CENTRUM,ULICE,NOC').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(5790 + Math.floor(Math.random() * 30));
const chrome = await startChrome({ width: W, height: H, takt: true });
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 240) * 1000).unref();
const { cdp } = chrome, HAK = 'window.__gra';
await attachLogs(chrome);
const json = async (w, t = 60000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(4); };
const zrzut = (n) => screenshotPng(cdp, join(out, `${n}.png`));
const swiatlo = (v) => json(`${HAK}.przelaczniki.ustaw('swiatloRingu', '${v}')`);
// Człony osobno (ten sam moduł co w grze): [walka, latarnie].
// WYBUCHY Z GRY (moc i zasięg ze szczytu błysku, tak jak dostaje je siatka świateł): [ułamek drogi oko → cel kamery, wysokość
// nad celem, w bok, barwa, moc, zasięg]. Rakieta: `rockets/effects.js` (BLAST_LIGHT), Yamato i Gungnir: `weapons/recipes.js`,
// działo okrętu: `weapons/dzialaCiezkie.js`, bomba atomowa: `src/gra/bomby/obraz.js`.
const RAKIETA = [[1, .72, .45], 6, 2200], YAMATO = [[.55, .85, 1], 18, 1100], DZIALO = [[1, .5, .2], 11, 760], GUNGNIR = [[1, .8, .55], 26, 2600], ATOM = [[1, .85, .6], 90, 4500];
const WYBUCHY = { salwa: [[.4, 140, 0, ...RAKIETA], [.85, 60, .16, ...YAMATO], [1.1, 100, -.16, ...DZIALO]], gungnir: [[.7, 70, 0, ...GUNGNIR]], atom: [[1, 700, 0, ...ATOM]] };
const TRYBY = { dawne: [0, 0], walka: [1, 0], latarnie: [0, 1], nowe: [1, 1] };
const tryb = (v) => json(`import('/src/3d/ringStocznia/swiatloRingu.js').then((m) => { m.SWIATLO_RINGU.moc.value = ${TRYBY[v][0]}; m.SWIATLO_RINGU.lampy.value = ${TRYBY[v][1]}; return 1; })`);
const zaslona = (v) => json(`import('/src/3d/ringStocznia/swiatloRingu.js').then((m) => { m.SWIATLO_RINGU.zaslona.value = ${v}; return 1; })`);
// Odsetek prawie białych pikseli: NaN albo nieskończoność w materiale rozlewa się bloomem na kadr.
const biel = (n) => { const a = readPng(join(out, `${n}.png`)), N = a.width * a.height; let k = 0; for (let i = 0; i < N; i++) if (a.data[4 * i] > 246 && a.data[4 * i + 1] > 246 && a.data[4 * i + 2] > 246) k++; return +(100 * k / N).toFixed(3); };
// Średnie nasycenie barw jasnej części kadru: wybuch, który bieleje, zbija je ku zeru.
const nasycenie = (n) => { const a = readPng(join(out, `${n}.png`)), N = a.width * a.height; let s = 0, k = 0; for (let i = 0; i < N; i++) { const p = [a.data[4 * i], a.data[4 * i + 1], a.data[4 * i + 2]], m = Math.max(...p); if (m < 150) continue; s += (m - Math.min(...p)) / m; k++; } return +(s / Math.max(1, k)).toFixed(3); };
const med = (t) => { const q = [...t].sort((a, b) => a - b); return +(q[q.length >> 1] ?? NaN).toFixed(3); };
const raport = { rozm: [W, H], widoki: {}, bledy: [] };
let kod = 0;
try {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&planeta21=ring&podejscieC=${PODEJSCIA[0]}` });
  for (;;) {
    const s = await json(`(() => { const h = ${HAK}; return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null; })()`).catch(() => null);
    if (s?.error) throw new Error('strona: ' + s.error);
    if (s?.ready) break;
    if (Date.now() - t0 > 170000) throw new Error('strona nie wstała');
    await sleep(500);
  }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await json("(document.body.classList.add('bez-hud'), 1)");
  for (const [i, pod] of PODEJSCIA.entries()) {
    if (i) await json(`${HAK}.przelaczniki.ustaw('podejscieC', '${pod}')`);
    await czekaj(2500);
    await swiatlo('dawne'); await klatki(6); await zrzut(`${pod}-dawne`);
    await swiatlo('nowe'); await klatki(6); await zrzut(`${pod}-nowe`);
    const nazwy = Object.keys(TRYBY), proby = Object.fromEntries(nazwy.map((v) => [v, []]));
    for (let r = 0; r < (Number(args.rundy) || 3); r++) for (const v of r % 2 ? [...nazwy].reverse() : nazwy) {
      await tryb(v); await sleep(450);
      for (let k = 0; k < 8; k++) { await sleep(90); proby[v].push(await json(`${HAK}.stats().klatka.gpuMs`)); }
    }
    // Same światła gry na szczycie błysku, bez rysunku kuli ognia.
    await tryb('nowe');
    const blyski = {}, wBlysku = [], cien = [[], []];
    for (const [nazwa, lista] of Object.entries(WYBUCHY)) {
      await json(`(() => { const k = ${HAK}.stats().kamera, L = ${HAK}.wnetrze.Core3D.fx.lights, c = k.cel, p = k.pozycja, dx = c[0] - p[0], dy = c[1] - p[1]; L.clear();
        return ${JSON.stringify(lista)}.map(([f, w, b, m, moc, zasieg]) => L.flash(p[0] + dx * f - dy * b, -(p[1] + dy * f + dx * b), m[0], m[1], m[2], moc, zasieg, 20, .01, 0, c[2] + w)); })()`);
      await klatki(5); await zrzut(`${pod}-${nazwa}`);
      blyski[nazwa] = { biel: biel(`${pod}-${nazwa}`), nasycenie: nasycenie(`${pod}-${nazwa}`) };
      if (nazwa !== 'atom' && blyski[nazwa].biel > 1.5) { raport.bledy.push(`${pod}: wybuch „${nazwa}” wybiela ${blyski[nazwa].biel}% kadru`); kod = 1; }
      if (nazwa !== 'salwa') continue;
      for (let k = 0; k < 10; k++) { await sleep(90); wBlysku.push(await json(`${HAK}.stats().klatka.gpuMs`)); }
      // Sam cień zabudowy (`zaslona`), na zmianę w tej samej klatce, i zrzut bez niego.
      for (let r = 0; r < 6; r++) for (const v of r % 2 ? [0, 1] : [1, 0]) { await zaslona(v); await sleep(300); for (let k = 0; k < 5; k++) { await sleep(60); cien[v].push(await json(`${HAK}.stats().klatka.gpuMs`)); } }
      await zaslona(0); await klatki(4); await zrzut(`${pod}-salwa-bez-cienia`); await zaslona(1); await klatki(2);
    }
    await json(`(${HAK}.wnetrze.Core3D.fx.lights.clear(), 1)`);
    const s = await json(`(() => { const s = ${HAK}.stats(), f = ${HAK}.wnetrze.Core3D.fx.stats; return { bledy: s.bledy, sync: s.pipelineSync, swiatla: f.lights, wpisy: f.gridItems }; })()`);
    const karta = Object.fromEntries(nazwy.map((v) => [v, med(proby[v])])), b = [biel(`${pod}-dawne`), biel(`${pod}-nowe`)];
    karta.blyski = med(wBlysku); karta.cienWybuchow = +(med(cien[1]) - med(cien[0])).toFixed(3);
    if (karta.cienWybuchow > .3) { raport.bledy.push(`${pod}: cień wybuchów kosztuje ${karta.cienWybuchow} ms`); kod = 1; }
    raport.widoki[pod] = { karta, biel: b, blyski, ...s };
    if (b[1] > b[0] + .15) { raport.bledy.push(`${pod}: biel ${b[0]}% → ${b[1]}%`); kod = 1; }
    console.log(pod.padEnd(10), `karta ${JSON.stringify(karta)} ms, biel ${b}%; światła ${s.swiatla}, wpisy ${s.wpisy}, wybuchy ${JSON.stringify(blyski)}, pipeline sync ${s.sync}, błędy ${JSON.stringify(s.bledy).slice(0, 200)}`);
    if (s.bledy?.length) kod = 1;
  }
} catch (e) { console.error(e); raport.bledy.push(String(e)); kod = 1; } finally {
  raport.logi = (chrome.logs || []).filter((l) => /error|exception|invalid/i.test(l)).slice(0, 20);
  if (raport.logi.length) console.log('logi:', raport.logi.join('\n').slice(0, 2500));
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await zamknij();
}
process.exit(kod);
