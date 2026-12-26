// Merkury i Luna bez map (`src/3d/regolitLot/`, reguła `planety-z-regul`): reguły liczone na procesorze tym samym plikiem co na karcie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../scripts/planety/reguly/tslCpu.mjs';
import { CIALA, daneRegolituCpu, poleCiala, tabliceRegolitu } from '../scripts/planety/reguly/daneRegolitu.mjs';
import { probkaRegolitu, udzialFali } from '../src/game/planeta21/regolit.js';
import { SKALE } from '../src/game/planeta21/pole.js';
import { polaczTrasy, kierunekMiejsca } from '../src/3d/planetaReguly/siecObiektow.js';

test('Dawna preferencja map pozostawia dostęp do generatorów lotu wybranych w F2', async () => {
  const { RenderWorld } = await import('../src/render/renderWorld.js');
  RenderWorld.setSource({ storage: { sc_planet_maps: 'stare' } });
  try {
    const { PLANET_MAPS } = await import('../src/3d/planetMaps.js?stare');
    assert.equal(PLANET_MAPS.earth.pit, false);
    assert.equal(PLANET_MAPS.mercuryReguly.reguly, 'merkury');
    assert.equal(PLANET_MAPS.lunaReguly.reguly, 'luna');
    assert.equal(PLANET_MAPS.earthReguly.reguly, 'ziemia');
  } finally { RenderWorld.setSource(null); }
});

const D2R = Math.PI / 180, tablica = (n, f) => Float32Array.from({ length: n }, (_, i) => f(i));
const kierunki = miejsca => { const p = miejsca.map(([lon, lat]) => kierunekMiejsca(lon, lat)); T.paczka(p.length); return new T.V([0, 1, 2].map(k => Float32Array.from(p.map(v => v[k])))); };
const gotowe = {};
async function zestaw(nazwa) {
  if (gotowe[nazwa]) return gotowe[nazwa];
  const dane = Object.assign(await daneRegolituCpu(nazwa, await tabliceRegolitu(nazwa)), { slonce: T.vec3(0, 1, 0) });
  return gotowe[nazwa] = { dane, reguly: (await CIALA[nazwa].reguly())(T, dane) };
}
/** Średnia jasność barwy w kwadracie `bok` [km] wokół miejsca, przy pikselu `piksel` [m]. */
function jasnosc({ dane, reguly }, lon, lat, bok, piksel, n = 24) {
  const krok = bok * 1000 / n / dane.R / D2R, m = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) m.push([lon + (i - n / 2 + 0.5) * krok / Math.cos(lat * D2R), lat + (j - n / 2 + 0.5) * krok]);
  const dir = kierunki(m), w = reguly.grunt(dir, T.float(piksel)), c = w.barwa.c; let s = 0; for (let i = 0; i < m.length; i++) s += 0.2126 * c[0][i] + 0.7152 * c[1][i] + 0.0722 * c[2][i];
  return s / m.length;
}

for (const nazwa of ['merkury', 'luna']) {
  test(`${nazwa}: kratery i fale z reguł leżą tam, gdzie w terenie pod okrętem`, async () => {
    const { reguly } = await zestaw(nazwa), pole = poleCiala(nazwa), profil = structuredClone(pole.profil), NAJ = 7;
    // Reguły kończą się na oktawie 65 m, więc teren liczymy z tymi samymi oktawami.
    profil.regolit.kratery = profil.regolit.kratery.filter(([i]) => i <= NAJ); profil.regolit.fale = { ...profil.regolit.fale, do: NAJ };
    const p = { ...pole, profil, fale: SKALE.map((_, i) => udzialFali(profil.regolit.fale, i)) }, miejsca = Array.from({ length: 400 }, (_, i) => [((i * 47.3) % 360) - 180, ((i * 13.7) % 130) - 65]);
    const h = reguly.ksztalt.ksztalt(reguly.teren.miejsce(kierunki(miejsca)), T.float(3)).h.c[0], blad = miejsca.map(([lon, lat], i) => Math.abs(h[i] - probkaRegolitu(p, (lon + 180) * D2R, lat * D2R).h)).sort((a, b) => a - b);
    assert.ok(blad[Math.floor(blad.length * 0.95)] < 1.5, `95. centyl różnicy ${blad[Math.floor(blad.length * 0.95)].toFixed(2)} m`);
    assert.ok(blad.at(-1) < 12, `największa różnica ${blad.at(-1).toFixed(2)} m`);
  });
}

test('ta sama jasność miejsca przy pikselu 90 m, 700 m i 5 km', async () => {
  const miejsca = { merkury: [[-60, 10], [120, -40], [168, 31], [12, -20]], luna: [[28, 8], [-20, 36], [5, -25], [-120, 20], [-13, -46]] };
  for (const [nazwa, lista] of Object.entries(miejsca)) { const z = await zestaw(nazwa); for (const [lon, lat] of lista) {
    const [a, b, c] = [90, 700, 5000].map(px => jasnosc(z, lon, lat, 60, px)), rozrzut = Math.max(a, b, c) / Math.min(a, b, c) - 1;
    assert.ok(rozrzut < 0.12, `${nazwa} ${lon}:${lat}: ${[a, b, c].map(x => x.toFixed(3)).join(' / ')}`);
  } }
});

test('krainy są rozpoznawalne: morza ciemne, wyżyny jasne, Kuiper i Tycho najjaśniejsze', async () => {
  const L = await zestaw('luna'), M = await zestaw('merkury'), l = (lon, lat) => jasnosc(L, lon, lat, 120, 1500, 12), m = (lon, lat) => jasnosc(M, lon, lat, 120, 1500, 12);
  for (const [lon, lat] of [[28, 8], [-16, 36], [59, 17], [-57, 14], [51, -2], [-15, -21]]) assert.ok(l(lon, lat) < 0.17, `morze ${lon}:${lat} ${l(lon, lat)}`);
  for (const [lon, lat] of [[5, -22], [-120, 25], [140, -8], [100, 40]]) assert.ok(l(lon, lat) > 0.25, `wyżyna ${lon}:${lat} ${l(lon, lat)}`);
  assert.ok(l(-11.3, -43.3) > 1.15 * l(5, -22)); assert.ok(m(-31.3, -11.3) > 1.5 * m(144, -46));
});

test('trasy łączą się na skrzyżowaniach w jedną linię, a tablice „kto w pobliżu” są kompletne', async () => {
  const p = (x, y) => kierunekMiejsca(x, y), wynik = polaczTrasy([[3, [p(0, 0), p(1, 0)]], [3, [p(1, 0), p(2, 0.1)]], [1, [p(1, 0), p(1, 1)]]]);
  assert.equal(wynik.length, 2); assert.equal(wynik[0][1].length, 3);
  const { P } = await tabliceRegolitu('merkury'); assert.ok(P.luki.ile < 65535 && P.obiekty.ile > 900);
});

test('reguły nie czytają żadnego obrazka', () => {
  for (const f of ['planetaReguly/bezPowietrza.js', 'planetaReguly/siecObiektow.js', 'regolitLot/budowle.js', 'regolitLot/daneMerkurego.js', 'regolitLot/daneLuny.js', 'regolitLot/regulyMerkurego.js', 'regolitLot/regulyLuny.js']) assert.doesNotMatch(readFileSync(new URL('../src/3d/' + f, import.meta.url), 'utf8'), /\.(jpe?g|png|webp)|TextureLoader|loadTex/i, f);
});
