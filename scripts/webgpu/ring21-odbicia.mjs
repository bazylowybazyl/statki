// Światło odbite ringu 21 (etap 2) na karcie: jedno uruchomienie gry. Zrzuty „dawne” / „nowe” z tej samej kamery, czas karty na
// zmianę, praca okna przy stojącej kamerze i w locie, czas wypieku, teksele karty wobec tych samych kerneli w Node, mapy z góry.
//   node scripts/webgpu/ring21-odbicia.mjs [--podejscia CENTRUM,ALEJA,ULICE,DZIELNICA,PANORAMA,NOC] [--rozm 2560x1440]
//     [--szeroki 5120x1440 | 0] [--pary 40] [--film 0] [--lod ULICE,CENTRUM] [--teksele 500] [--ring ziemia] [--out …] [--limit 900]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kerneleWNode, miasto } from '../../tests/helpers/giRinguCpu.mjs';
import { rozwiniecie21 } from '../../src/game/ringStocznia/dzielnice21.js';
import { G, kolumnaSlonca } from '../../src/game/ringStocznia/odbiciaPlanu21.js';
import { readPng, writePng } from './png.mjs';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), out = join(repo, args.out || '.tmp/ring21-odbicia');
const rozmiar = (t) => String(t).split('x').map(Number), [W, H] = rozmiar(args.rozm || '2560x1440');
const PODEJSCIA = String(args.podejscia || 'CENTRUM,ALEJA,ULICE,DZIELNICA,PANORAMA,NOC').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(5820 + Math.floor(Math.random() * 30));
// Bez kwantyzacji: domyślnie Chrome zaokrągla znaczniki czasu karty do 0,1 ms na pass, czyli do wielkości mierzonej różnicy.
const chrome = await startChrome({ width: W, height: H, takt: true, extraArgs: ['--enable-webgpu-developer-features', '--disable-dawn-features=timestamp_quantization'] });
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const { cdp } = chrome, HAK = 'window.__gra', STRONA = "import('/scripts/webgpu/ring21-odbicia-strona.js')";
const logi = await attachLogs(chrome);
const json = async (w, t = 90000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const strona = (w) => json(`${STRONA}.then((m) => m.${w})`);
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(4); };
const zrzut = (n) => screenshotPng(cdp, join(out, `${n}.png`));
const swiatlo = async (v) => { await json(`${HAK}.przelaczniki.ustaw('odbiciaRingu', '${v}')`); await klatki(6); };
const podejscie = async (p) => { await json(`${HAK}.przelaczniki.ustaw('podejscieC', '${p}')`); await czekaj(4800); };

// Krzywa sRGB, nie potęga 2,2: przy ciemnych jezdniach nocą potęga zawyżała iloraz kilka razy.
const LINIOWO = Float64Array.from({ length: 256 }, (_, k) => k <= 10 ? k / 255 / 12.92 : ((k / 255 + .055) / 1.055) ** 2.4);
/** Obraz w liczbach: średnia jasność (liniowa), jasność ciemnej ćwiartki, odsetek prawie białych (NaN rozlewa się bloomem). */
function obraz(nazwa) {
  const { data, width, height } = readPng(join(out, `${nazwa}.png`)), n = width * height, lum = new Float32Array(n);
  let suma = 0, biel = 0;
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [data[4 * i], data[4 * i + 1], data[4 * i + 2]];
    lum[i] = .2126 * LINIOWO[r] + .7152 * LINIOWO[g] + .0722 * LINIOWO[b]; suma += lum[i];
    if (r > 246 && g > 246 && b > 246) biel++;
  }
  const s = Float32Array.from(lum).sort();
  return { srednia: suma / n, ciemne: s[n >> 2], biel: 100 * biel / n, lum, width, height };
}
/** Średnia jasność w czterech pasach kadru od góry. */
const pasy = (o) => [0, 1, 2, 3].map((k) => { const a = (k * o.height >> 2) * o.width, b = ((k + 1) * o.height >> 2) * o.width; let s = 0; for (let i = a; i < b; i++) s += o.lum[i]; return s / (b - a); });
// Jezdnie w kadrach 2560 × 1440: w cieniu wieżowca (ULICE) i wiadukty nocą (CENTRUM). Kwadrat 13 × 13, mediana, żeby auto nie psuło.
const DROGI = { ULICE: [[2410, 1330], [2413, 1290], [1628, 860]], CENTRUM: [[1175, 990], [1010, 810], [1120, 920], [1212, 1050]] };
const droga = (o, [x, y]) => { const t = []; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) t.push(o.lum[(y + j) * o.width + x + i]); return t.sort((a, b) => a - b)[84]; };
const roznica = (a, b) => { let d = 0, s = 0; for (let i = 0; i < a.lum.length; i++) { d += Math.abs(a.lum[i] - b.lum[i]); s += a.lum[i]; } return 100 * d / s; };

const raport = { rozm: [W, H], widoki: {}, uwagi: [] };
let kod = 0, dane = null;
const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
/** Czas karty [ms na klatkę] w parach dawne / nowe co kilkanaście klatek: `przyrost` to mediana różnic w parze. Takt karty i cudza
 *  praca zmieniają się wolniej niż pary, więc różnica jest wiarygodna, póki `rozrzut` (kwartyle różnic) jest wąski. */
async function naZmiane() {
  const p = await strona(`pary(${Number(args.pary) || 40})`), { rozkazy, procesorUs, fps, compute } = await strona('pomiar(1.4)');
  return { ...p, compute, rozkazy, procesorUs, fps };
}
const zaDrogo = (gdzie, k, prog) => { if (Math.min(k.przyrost, k.dolnyPrzyrost) > prog) zle(`${gdzie}: +${k.przyrost} ms karty, w dolnym kwantylu +${k.dolnyPrzyrost} (próg ${prog}, kwartyle ${k.rozrzut})`); };
try {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?${args.ring === 'ziemia' ? 'ukladPlanet=duzy' : 'ukladPlanet=dzisiejszy&planeta21=ring'}&podejscieC=${PODEJSCIA[0]}` });
  for (;;) {
    const s = await json(`(() => { const h = ${HAK}; return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null; })()`).catch(() => null);
    if (s?.error) throw new Error('strona: ' + s.error);
    if (s?.ready) break;
    if (Date.now() - t0 > 240000) throw new Error('strona nie wstała');
    await sleep(500);
  }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await json("(document.body.classList.add('bez-hud'), 1)");
  const start = await strona('stanOkna()'), { czasy } = start, wypiek = czasy.stala + czasy.grunt + (czasy.okno ?? 0);
  // Wypiek idzie w tle budowy materiałów: ładowanie wydłuża praca strony i to, co karta kończy już po kolejce rozgrzewki.
  // Gdy kurtyna czeka potem na coś innego (teren planet przy ringu Ziemi), odbicia niczego nie wydłużają.
  // `pracaOdbic` nie zna dłuższej budowy samych materiałów miasta: całe ładowanie porównuje się osobno, z kodem bez odbić.
  const gra = await json(`(() => { const s = ${HAK}.stats(); return { ...s.warmup.flush, calaGra: s.czasy.ladowanieMs }; })()`), poKolejce = czasy.koniec < gra.t + gra.ms - 100 ? 0 : Math.max(0, czasy.koniec - gra.t - gra.kolejkaMs);
  raport.start = { ...start, wypiek, rozgrzewkaGry: gra, poKolejce, pracaOdbic: czasy.budowa + czasy.rozgrzewka + czasy.js + poKolejce };
  console.log('praca odbić przy ładowaniu [ms]:', JSON.stringify(raport.start, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v));
  if (raport.start.pracaOdbic > 3000) zle(`praca odbić przy ładowaniu: ${raport.start.pracaOdbic.toFixed(0)} ms`);
  if (!(start.moc === 1 && start.B - start.A === G.OKNO)) zle('okno niepełne po kurtynie');

  for (const [i, pod] of PODEJSCIA.entries()) {
    if (i) await podejscie(pod); else await czekaj(3000);
    await swiatlo('dawne'); await zrzut(`${pod}-dawne`);
    await swiatlo('nowe'); await zrzut(`${pod}-nowe`); await czekaj(2000); await zrzut(`${pod}-nowe-2s`);
    const karta = await naZmiane();
    const [a, b, c] = ['dawne', 'nowe', 'nowe-2s'].map((n) => obraz(`${pod}-${n}`));
    const w = raport.widoki[pod] = { karta, jasnosc: +(b.srednia / a.srednia).toFixed(3), ciemne: +(b.ciemne / a.ciemne).toFixed(3), biel: [a.biel, b.biel].map((x) => +x.toFixed(3)), zmianaPrzelacznika: +roznica(a, b).toFixed(2), szumPo2s: +roznica(b, c).toFixed(2) };
    if (b.biel > a.biel + .15) zle(`${pod}: biel ${w.biel}`);
    if (!(w.jasnosc >= (pod === 'NOC' ? .85 : .9) && w.jasnosc <= 1.15)) zle(`${pod}: jasność kadru × ${w.jasnosc}`);
    if (!(w.ciemne >= .45)) zle(`${pod}: ciemna ćwiartka kadru × ${w.ciemne}`);
    if (pod === 'CENTRUM' || pod === 'ALEJA') zaDrogo(pod, karta, .25);
    if (karta.rozkazy) zle(`${pod}: okno pracuje przy stojącej kamerze (${karta.rozkazy} rozkazów)`);
    if (DROGI[pod] && W === 2560 && H === 1440) {
      w.jezdnie = DROGI[pod].map((p) => +(droga(b, p) / droga(a, p)).toFixed(2));
      const s = [...w.jezdnie].sort((x, y) => x - y)[w.jezdnie.length >> 1];
      if (pod === 'CENTRUM' && !(s >= .45)) zle(`${pod}: jezdnie wiaduktów × ${w.jezdnie}`);
    }
    if (String(args.lod ?? 'ULICE,CENTRUM').split(',').includes(pod)) {
      const lod = async (v, n) => { await json(`(${HAK}.stocznia.miasto().lod.wymus(${v}), 1)`); await czekaj(1500); await zrzut(`${pod}-${n}`); return obraz(`${pod}-${n}`); };
      const x = await lod(0, 'lod0'), y = await lod("'s'", 'lodS'); await json(`(${HAK}.stocznia.miasto().lod.wymus(null), 1)`);
      // Próg na górnej połowie kadru: tam (od ok. 4 km) gra podmienia domy na bryły. Bliżej bryła stoi tylko w tej próbie i z góry
      // widać jej jaśniejszy dach. Nocą sam pomiar: bryła nie ma okien modelu i zawsze jest ciemniejsza.
      const px = pasy(x), py = pasy(y);
      w.bryla = { wDali: +((py[0] + py[1]) / (px[0] + px[1])).toFixed(3), pasy: py.map((v, k) => +(v / px[k]).toFixed(3)) };
      if (pod !== 'CENTRUM' && pod !== 'NOC' && Math.abs(w.bryla.wDali - 1) > .06) zle(`${pod}: bryły domów × ${w.bryla.wDali} wobec modeli`);
    }
    console.log(pod.padEnd(10), JSON.stringify(w));
  }

  // Lot wzdłuż ringu nad ulicami: praca okna wobec stojącej kamery.
  await podejscie(PODEJSCIA.includes('ULICE') ? 'ULICE' : PODEJSCIA[0]);
  await swiatlo('nowe'); await czekaj(4500);
  raport.lot = { postoj: await strona('pomiar(3)') };
  const powrot = await strona('przesuniecie()'), wroc = async () => { await json(`${HAK}.kamera({ przes: ${JSON.stringify(powrot)} })`); await czekaj(5000); };
  for (const v of [1000, 3000]) { raport.lot[`${v} m/s`] = await strona(`lot(${v}, 5)`); await wroc(); }
  // Cały compute gry w tym samym locie z oknem i bez, na zmianę: tam i z powrotem.
  const wLocie = { dawne: [], nowe: [] };
  for (let r = 0; r < 4; r++) for (const v of r % 2 ? ['nowe', 'dawne'] : ['dawne', 'nowe']) { await swiatlo(v); for (const x of [1, -1]) wLocie[v].push(...(await strona(`lot(${1000 * x}, 2.4)`)).probkiCompute); }
  await swiatlo('nowe'); await wroc();
  raport.lot.calyCompute = Object.fromEntries(Object.entries(wLocie).map(([k, v]) => { const s = v.sort((a, b) => a - b); return [k, [.25, .5, .75].map((q) => s[Math.floor(q * (s.length - 1))])]; }));
  console.log('compute gry w locie 1 km/s [ćwiartka, mediana, ćwiartka]:', JSON.stringify(raport.lot.calyCompute));
  for (const [k, v] of Object.entries(raport.lot)) { delete v.probki; delete v.probkiCompute; if (k !== 'calyCompute') console.log('lot'.padEnd(5), k.padEnd(9), JSON.stringify(v)); }
  if (raport.lot['1000 m/s'].oknoNaKlatke > .2) zle(`compute w locie 1 km/s: +${raport.lot['1000 m/s'].oknoNaKlatke} ms`);
  if (raport.lot['1000 m/s'].rozkaz[1] / Math.max(1, raport.lot['1000 m/s'].kolumny / raport.lot['1000 m/s'].rozkazy) > .8) zle('kolumna okna kosztuje ponad .8 ms: zmniejsz G.PROMIENI_SLONCA');
  if (Number(args.film)) for (let k = 0; k < Number(args.film); k++) {   // powolny lot krok po kroku: pasy na brzegach okna widać między klatkami
    await json(`${HAK}.kamera({ przes: [${powrot[0]}, ${powrot[1]}, ${powrot[2]}].map((x, q) => x + ${k * 60} * [Math.sin, (a) => -Math.cos(a), () => 0][q](Math.atan2(${HAK}.wnetrze.kam.cam.position.y - ${HAK}.stocznia.stan().srodekRingu.y, ${HAK}.wnetrze.kam.cam.position.x - ${HAK}.stocznia.stan().srodekRingu.x))) })`);
    await klatki(6); await zrzut(`film-${String(k).padStart(2, '0')}`);
  }
  // Skok w inne miejsce ringu: okno zbiera się od zera.
  const cel = PODEJSCIA.find((p) => p !== 'ULICE') ?? 'CENTRUM', przed = await strona('stanOkna()');
  await json(`${HAK}.przelaczniki.ustaw('podejscieC', '${cel}')`);
  raport.skok = [];
  for (let k = 0, t = Date.now(); k < 6; k++) { await zrzut(`skok-${k}`); const s = await strona('stanOkna()'); raport.skok.push({ ms: Date.now() - t, kolumn: s.B - s.A, moc: s.moc, resety: s.resety - przed.resety }); await sleep(k < 2 ? 100 : 900); }
  console.log('skok', cel, JSON.stringify(raport.skok));
  await czekaj(2500);

  // Wypiek w tle czeka na budowę materiałów, więc jego czas z zegara nic nie mówi o koszcie. Okno — z lotu, kolumna po kolumnie.
  raport.wypiekKarty = await strona('wypiekKarty()');
  raport.wypiekKarty.okno = Math.round(G.OKNO * raport.lot['1000 m/s'].rozkaz[1] * raport.lot['1000 m/s'].rozkazy / raport.lot['1000 m/s'].kolumny);
  const razem = raport.wypiekKarty.stala + raport.wypiekKarty.grunt + raport.wypiekKarty.okno;
  console.log('wypiek na karcie [ms]:', JSON.stringify(raport.wypiekKarty), 'razem', razem);
  if (!(razem <= 3000)) zle(`wypiek: ${razem} ms czasu karty`);

  if (args.szeroki !== '0') {
    const [w, h] = rozmiar(args.szeroki || '5120x1440');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    raport.szeroki = {};
    for (const pod of PODEJSCIA.filter((p) => p === 'CENTRUM' || p === 'ALEJA')) { await podejscie(pod); raport.szeroki[pod] = await naZmiane(); zaDrogo(`${w} × ${h} ${pod}`, raport.szeroki[pod], .5); console.log(`${w} × ${h}`, pod, JSON.stringify(raport.szeroki[pod])); }
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  }
  const s = await json(`(() => { const s = ${HAK}.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }; })()`);
  raport.pipeline = { rysunek: s.sync, nazwy: s.nazwy, compute: (await strona('licznik')).potoki };
  raport.bledy = s.bledy;
  console.log('pipeline’y w klatce', JSON.stringify(raport.pipeline), 'błędy', JSON.stringify(s.bledy).slice(0, 600));
  if (s.sync || raport.pipeline.compute) zle('pipeline w klatce gry');
  if (s.bledy.length) zle('błędy strony');

  // Na końcu, bo odczyt tworzy własne kernele.
  dane = await strona(`proba(${Math.ceil((Number(args.teksele) || 500) / 3) * 3})`);
  dane.orbita = await json(`${HAK}.stocznia.stan().orbita`);
  const m = await strona('mapy()'), buf = Buffer.from(m.dane, 'base64'), P = { width: 2 * m.X + 4, height: 2 * m.Y + 4, data: new Uint8Array(4 * (2 * m.X + 4) * (2 * m.Y + 4)) };
  for (let p = 0; p < 4; p++) for (let y = 0; y < m.Y; y++) for (let x = 0; x < m.X; x++) { const v = buf[4 * (y * m.X + x) + p]; P.data.set([v, v, v, 255], 4 * (((p >> 1) * (m.Y + 4) + y) * P.width + (p & 1) * (m.X + 4) + x)); }
  writePng(join(out, 'mapy.png'), P);
} catch (e) { console.error(e); zle(String(e)); } finally {
  raport.logi = logi.errors().slice(0, 20);
  if (raport.logi.length) { console.log('logi:', raport.logi.join('\n').slice(0, 2500)); kod = 1; }
  await zamknij();
}
if (dane) {   // te same teksele: WGSL kerneli przetłumaczony na JS, z ringiem i Słońcem gry
  const u = rozwiniecie21(dane.orbita), K = await kerneleWNode({ ...await miasto(), orbita: dane.orbita, u }), k = new Float64Array(8), nazwy = ['stala', 'okno', 'grunt'], zb = nazwy.map(() => ({ liczb: 0, suma: 0, roznica: 0, najwieksza: [0] }));
  for (let q = 0; q < dane.id.length / 4; q++) {
    const [typ, x, y, z] = dane.id.slice(4 * q, 4 * q + 4), karta = dane.teksele.slice(4 * q, 4 * q + 4), b = zb[typ];
    let node;
    if (typ === 0) node = K.stala(x, y, z % G.WARSTW).surowy[z < G.WARSTW ? 0 : 1];
    else if (typ === 1) { kolumnaSlonca(dane.orbita, u, x, dane.slonce, k); node = K.okno(k, y, z); } else node = K.gruntSurowy(x, y);
    for (let e = 0; e < 4; e++) { const d = Math.abs(karta[e] - node[e]); b.liczb++; b.suma += Math.abs(node[e]); b.roznica += d; if (d > b.najwieksza[0]) b.najwieksza = [d, x, y, z, e, karta[e], node[e]].map((v) => +v.toFixed(4)); }
  }
  raport.teksele = Object.fromEntries(zb.map((b, i) => [nazwy[i], { teksli: b.liczb / 4, srednia: +(b.suma / b.liczb).toFixed(4), roznicaProcent: +(100 * b.roznica / b.suma).toFixed(3), najwieksza: b.najwieksza }]));
  console.log('teksele karty wobec Node:', JSON.stringify(raport.teksele));
  for (const [n, t] of Object.entries(raport.teksele)) if (!(t.roznicaProcent <= 3)) zle(`teksele „${n}”: ${t.roznicaProcent}%`);
}
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
process.exit(kod);
