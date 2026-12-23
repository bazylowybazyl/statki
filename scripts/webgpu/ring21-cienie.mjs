// Cienie Słońca na ringu 21 na karcie, jedno uruchomienie gry: zrzuty „dawne” / „nowe” z tej samej kamery, czas karty na zmianę, lot
// w kilku kierunkach, skok kamery klatka po klatce, przełącznik „Światło Słońca” i pipeline'y w klatce.
//   node scripts/webgpu/ring21-cienie.mjs [--podejscia ULICE,ALEJA,CENTRUM,DZIELNICA,PANORAMA] [--ring ziemia] [--rozm 2560x1440]
//     [--pary 40] [--lot 1000,3000] [--film 0] [--out .tmp/ring21-cienie] [--limit 900] [--latka plik.mjs]
// `--latka` — moduł z `wtyczka()` (wtyczka Vite): próba zmian w plikach gry w pamięci, bez ruszania katalogu roboczego.
// Wymaga wpięcia: `__gra.stocznia.cienie()` oddaje obiekt `cienSlonca21`, a F2 ma „Cienie Słońca na ringu”.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readPng } from './png.mjs';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), ziemia = args.ring === 'ziemia', out = join(repo, args.out || `.tmp/ring21-cienie${ziemia ? '-ziemia' : ''}`), [W, H] = String(args.rozm || '2560x1440').split('x').map(Number);
const PODEJSCIA = String(args.podejscia || 'ULICE,ALEJA,CENTRUM,DZIELNICA,PANORAMA').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
async function serwerZLatka(plik) {
  const { createServer } = await import('vite'), { wtyczka } = await import(pathToFileURL(join(repo, plik)).href);
  const server = await createServer({ root: repo, logLevel: 'error', plugins: [wtyczka()], server: { port: 5860 + Math.floor(Math.random() * 30), strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } });
  await server.listen();
  return { server, base: `http://localhost:${server.httpServer.address().port}` };
}
const { server, base } = args.latka ? await serwerZLatka(args.latka) : await startVite(5860 + Math.floor(Math.random() * 30));
// Bez kwantyzacji: domyślnie Chrome zaokrągla znaczniki czasu karty do 0,1 ms na pass, czyli powyżej mierzonej różnicy.
const chrome = await startChrome({ width: W, height: H, takt: true, extraArgs: ['--enable-webgpu-developer-features', '--disable-dawn-features=timestamp_quantization'] });
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const { cdp } = chrome, HAK = 'window.__gra', STRONA = "import('/scripts/webgpu/ring21-cienie-strona.js')", logi = await attachLogs(chrome);
const json = async (w, t = 90000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const strona = (w) => json(`${STRONA}.then((m) => m.${w})`), klatki = (n) => json(`${HAK}.runFrames(${n})`);
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(4); };
const zrzut = (n) => screenshotPng(cdp, join(out, `${n}.png`)), przelacz = (id, v) => json(`${HAK}.przelaczniki.ustaw('${id}', '${v}')`);
const podejscie = async (p) => { await przelacz('podejscieC', p); await czekaj(4800); };

const LINIOWO = Float64Array.from({ length: 256 }, (_, k) => k <= 10 ? k / 255 / 12.92 : ((k / 255 + .055) / 1.055) ** 2.4);
function obraz(nazwa) {
  const { data, width, height } = readPng(join(out, `${nazwa}.png`)), n = width * height, lum = new Float32Array(n);
  let suma = 0, biel = 0;
  for (let i = 0; i < n; i++) { const [r, g, b] = [data[4 * i], data[4 * i + 1], data[4 * i + 2]]; lum[i] = .2126 * LINIOWO[r] + .7152 * LINIOWO[g] + .0722 * LINIOWO[b]; suma += lum[i]; if (r > 246 && g > 246 && b > 246) biel++; }
  return { srednia: suma / n, biel: 100 * biel / n, lum };
}
const roznica = (a, b) => { let d = 0, s = 0; for (let i = 0; i < a.lum.length; i++) { d += Math.abs(a.lum[i] - b.lum[i]); s += a.lum[i]; } return +(100 * d / s).toFixed(2); };

const raport = { ring: ziemia ? 'Ziemia' : 'Planeta 21', rozm: [W, H], widoki: {}, lot: {}, uwagi: [] };
let kod = 0;
const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
try {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?${ziemia ? 'ukladPlanet=duzy' : 'ukladPlanet=dzisiejszy&planeta21=ring'}&podejscieC=${PODEJSCIA[0]}` });
  for (;;) {
    const s = await json(`(() => { const h = ${HAK}; return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null; })()`).catch(() => null);
    if (s?.error) throw new Error('strona: ' + s.error);
    if (s?.ready) break;
    if (Date.now() - t0 > 240000) throw new Error('strona nie wstała');
    await sleep(500);
  }
  if (!(await json(`typeof ${HAK}.stocznia.cienie === 'function' && !!${HAK}.stocznia.cienie()`))) throw new Error('cienie Słońca nie są wpięte: brak __gra.stocznia.cienie()');
  await json("(document.body.classList.add('bez-hud'), 1)");
  raport.start = await strona('stan()');
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`, JSON.stringify(raport.start));
  if (!raport.start.gotowe) zle('po kurtynie mapa niegotowa, miasto ma dawny cień');

  for (const [i, pod] of PODEJSCIA.entries()) {
    if (i) await podejscie(pod); else await czekaj(3000);
    await przelacz('cienieSlonca', 'dawne'); await klatki(6); await zrzut(`${pod}-dawne`);
    await przelacz('cienieSlonca', 'nowe'); await klatki(6); await zrzut(`${pod}-nowe`); await czekaj(1500); await zrzut(`${pod}-nowe-2s`);
    const karta = await strona(`pary(${Number(args.pary) || 40})`), postoj = await strona('pomiar(2)'), [a, b, c] = ['dawne', 'nowe', 'nowe-2s'].map((n) => obraz(`${pod}-${n}`));
    delete postoj.probki;
    const w = raport.widoki[pod] = { karta, postoj, jasnosc: +(b.srednia / a.srednia).toFixed(3), zmiana: roznica(a, b), szumPo2s: roznica(b, c), biel: [a.biel, b.biel].map((x) => +x.toFixed(3)), stan: (await strona('stan()')).poziomy };
    if (Math.min(karta.przyrost, karta.dolnyPrzyrost) > .03) zle(`${pod}: na postoju +${karta.przyrost} ms karty (kwartyle ${karta.rozrzut})`);
    if (postoj.kawalkowNaKlatke) zle(`${pod}: mapa pracuje przy stojącej kamerze (${postoj.kawalkowNaKlatke} kawałka na klatkę)`);
    if (b.biel > a.biel + .15) zle(`${pod}: biel ${w.biel}`);
    console.log(pod.padEnd(10), JSON.stringify(w));
  }

  // Lot: nowe i dawne na zmianę po tej samej drodze tam i z powrotem, więc cudza praca na karcie trafia w oba stany.
  await podejscie(PODEJSCIA.includes('ULICE') ? 'ULICE' : PODEJSCIA[0]);
  for (const v of String(args.lot || '1000,3000').split(',').map(Number)) for (const kat of [0, 45]) {
    const p = { nowe: [], dawne: [] }, opis = {};
    await strona('zerujPrzebiegi()');
    for (let r = 0; r < 4; r++) for (const stan of r % 2 ? ['nowe', 'dawne'] : ['dawne', 'nowe']) {
      await strona(`nowe(${stan === 'nowe'})`);
      for (const zwrot of [1, -1]) { const w = await strona(`lot(${v * zwrot}, 2.4, ${kat})`); p[stan].push(...w.probki); opis[stan] = w; }
    }
    const s = Object.fromEntries(Object.entries(p).map(([k, t]) => { const q = t.sort((a, b) => a - b); return [k, { srednia: q.reduce((a, b) => a + b, 0) / q.length, p5: q[Math.floor(.05 * q.length)], mediana: q[q.length >> 1], p95: q[Math.floor(.95 * q.length)] }]; }));
    const kaw = await strona('kawalek()'), naKlatke = +(kaw.razem * opis.nowe.kawalkowNaKlatke).toFixed(4);
    const w = raport.lot[`${v} m/s, ${kat}°`] = { mapaNaKlatke: naKlatke, kawalek: kaw, srednioDrozej: +(s.nowe.srednia - s.dawne.srednia).toFixed(4), p95Drozej: +(s.nowe.p95 - s.dawne.p95).toFixed(4), ...s, kawalkowNaKlatke: opis.nowe.kawalkowNaKlatke, procesorUs: opis.nowe.procesorUs, fps: [opis.dawne.fps, opis.nowe.fps] };
    console.log('lot', v, 'm/s,', kat + '°', JSON.stringify(w, (k, x) => typeof x === 'number' ? +x.toFixed(4) : x));
    if (v === 1000 && naKlatke > .05) zle(`lot 1 km/s, ${kat}°: mapa średnio ${naKlatke} ms karty na klatkę`);
    if (kaw.razem > .25) zle(`lot ${v} m/s, ${kat}°: kawałek mapy ${kaw.razem} ms`);
  }
  await strona('nowe(true)');
  if (Number(args.film)) {   // powolny lot krok po kroku: szwy poziomów i brzeg okna widać między klatkami
    const p = await strona('przesuniecie()');
    for (let k = 0; k < Number(args.film); k++) { await json(`${HAK}.kamera({ przes: [${p[0] + 40 * k}, ${p[1] + 25 * k}, ${p[2]}] })`); await klatki(5); await zrzut(`film-${String(k).padStart(2, '0')}`); }
  }

  // Skok w inne miejsce ringu: od dawnego cienia do pełnej mapy.
  const cel = PODEJSCIA.find((p) => p !== 'ULICE') ?? 'CENTRUM';
  await przelacz('podejscieC', cel);
  raport.skok = [];
  for (let k = 0, t = Date.now(); k < 8; k++) { await zrzut(`skok-${k}`); raport.skok.push({ ms: Date.now() - t, moc: (await strona('stan()')).poziomy.map((q) => q.moc) }); await sleep(k < 4 ? 100 : 700); }
  console.log('skok', cel, JSON.stringify(raport.skok));
  if (!raport.skok.at(-1).moc.some((m) => m === 1)) zle('po skoku mapa się nie zebrała');

  const s = await json(`(() => { const s = ${HAK}.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }; })()`);
  raport.pipeline = { gra: s.sync, nazwy: s.nazwy, odImportu: (await strona('licznik')).potoki }; raport.bledy = s.bledy;
  console.log('pipeline’y w klatce', JSON.stringify(raport.pipeline), 'błędy', JSON.stringify(s.bledy).slice(0, 600));
  if (s.sync || raport.pipeline.odImportu) zle('pipeline w klatce gry');
  if (s.bledy.length) zle('błędy strony');
} catch (e) { console.error(e); zle(String(e)); } finally {
  raport.logi = logi.errors().slice(0, 20);
  if (raport.logi.length) { console.log('logi:', raport.logi.join('\n').slice(0, 2500)); kod = 1; }
  await zamknij();
}
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
process.exit(kod);
