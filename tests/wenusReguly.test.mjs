// Wenus od orbity po grunt. Reguły TSL liczymy na CPU z rzeczywistego pomiaru Magellana i tabel przemysłu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../scripts/planety/reguly/tslCpu.mjs';
import { CIALA, daneRegolituCpu, tabliceRegolitu } from '../scripts/planety/reguly/daneRegolitu.mjs';
import { kierunekMiejsca, TABLICA } from '../src/3d/planetaReguly/siecObiektow.js';
import { PLIKI } from '../src/3d/regolitLot/daneRegolitu.js';
import { R_WENUS } from '../src/3d/wenusLot/daneWenus.js';
import { AMUNICJA, HUTY, ODKRYWKI, OSIEDLA, TRASY, WYRZUTNIE, ZUZEL } from '../src/data/wenusPrzemysl.js';
import { PLANETY_LOTU, ustawWyglad, ustawZrodlo } from '../src/gra/planeta21/planetyLotu.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { utworzUklad } from '../src/gra/uklad.js';
import { zbudujMape } from '../src/gra/mapa/dane.js';
import { Rozstaw } from '../src/gra/mapa/rozstaw.js';

const W = PLANETY_LOTU.venus, RAD = Math.PI / 180;
let tablice;
const dane = () => tablice ??= tabliceRegolitu('wenus');

async function probnik() {
  const D = await daneRegolituCpu('wenus', await dane());
  const reguly = (await CIALA.wenus.reguly())(T, D);
  return (miejsca, piksel) => {
    const kierunki = miejsca.map(([lon, lat]) => kierunekMiejsca(lon, lat));
    T.paczka(kierunki.length);
    const dir = new T.V([0, 1, 2].map(j => Float32Array.from(kierunki, v => v[j])));
    const g = reguly.grunt(dir, T.float(piksel)), noc = reguly.noc(g);
    const kanaly = v => v.c.map(c => typeof c === 'number' ? new Float32Array(miejsca.length).fill(c) : c);
    for (const v of [g.h, g.barwa, g.nachylenie, g.woda, noc]) {
      for (const c of kanaly(v)) assert.ok(c.every(Number.isFinite), `nieprawidłowa próbka przy ${piksel} m/px`);
    }
    assert.ok(kanaly(g.cien)[0].every(c => c === 0), 'pod pokrywą nie ma cieni od Słońca');
    return { dzien: kanaly(g.barwa), noc: kanaly(noc), h: kanaly(g.h)[0] };
  };
}

function okolica(lon, lat, km, n = 20) {
  const krok = km * 1000 / n / R_WENUS / RAD;
  return Array.from({ length: n * n }, (_, i) => [
    lon + (i % n + 0.5 - n / 2) * krok / Math.cos(lat * RAD),
    lat + (Math.floor(i / n) + 0.5 - n / 2) * krok
  ]);
}
const srednia = c => c.reduce((a, b) => a + b, 0) / c.length;

test('Wenus — barwa tego samego miejsca i światła fabryk nie przeskakują przy zmianie skali', async () => {
  const probka = await probnik();
  for (const [lon, lat, km] of [[...W.start, 20], [-70, 6, 40], [121, -14, 40]]) {
    const punkty = okolica(lon, lat, km);
    const skale = [4, 100, 400, 2000, 8000].map(px => probka(punkty, px));
    for (const k of ['dzien', 'noc']) for (const j of [0, 1, 2]) {
      const wartosci = skale.map(s => srednia(s[k][j]));
      assert.ok(Math.max(...wartosci) - Math.min(...wartosci) < 0.12, `${lon}° ${lat}°, ${k} kanał ${j}: ${wartosci}`);
    }
    const [r, g, b] = skale[0].dzien.map(srednia);
    assert.ok(r > g && g > b, 'ciepła barwa skał');
    if (lon === W.start[0]) {
      assert.ok(srednia(skale[0].h) > 5000, 'fabryki Ishtar Terra na wyżynie');
      assert.ok(b > 0.15 && srednia(skale[0].noc[2]) > 0.4, 'jasne dachy i światło elektroniki przy starcie');
    }
  }
});

test('Wenus — centra elektroniki świecą chłodno, huty czerwono, większość powierzchni pozostaje ciemna', async () => {
  const probka = await probnik();
  const { noc } = probka(HUTY, 400);
  for (const el of [0, 1]) {
    const [r, , b] = noc.map(k => srednia(k.filter((_, i) => HUTY[i][2] === el)));
    if (el) assert.ok(b > 0.75 && b >= r, `elektronika R=${r} B=${b}`);
    else assert.ok(r > 0.4 && b < r * 0.5, `piece R=${r} B=${b}`);
  }
  const miejsca = Array.from({ length: 512 }, (_, i) => [(i * 137.508 % 360) - 180, Math.asin((i + 0.5) / 256 - 1) / RAD]);
  const tarcza = probka(miejsca, 8000);
  assert.ok(tarcza.noc[0].filter(x => x > 0.01).length < 0.15 * miejsca.length, 'poza zakładami i drogami panuje noc');
  const [r, g, b] = tarcza.dzien.map(srednia);
  assert.ok(r > 0.43 && r < 0.69 && g > 0.10 && g < 0.27 && b < 0.07, `równiny bazaltu i jasne wyżyny: ${[r, g, b]}`);
});

test('Wenus — sieć zawiera wszystkie zakłady, a tory zaczynają się 110 km od fabryk', async () => {
  const { P } = await dane(), { obiekty, luki } = P;
  assert.deepEqual([HUTY.length, ODKRYWKI.length, AMUNICJA.length, ZUZEL.length, OSIEDLA.length, TRASY.length, WYRZUTNIE.length],
    [24, 510, 34, 52, 225, 1013, 4]);
  assert.equal(obiekty.ile, HUTY.length + ODKRYWKI.length + AMUNICJA.length + ZUZEL.length + OSIEDLA.length);
  assert.deepEqual([luki.rzedow, obiekty.rzedow], [4, 1], 'rozmiar tablic przyjęty w zestawie karty');
  const skok = 4 * TABLICA.w * luki.rzedow, tory = [];
  for (let i = 0; i < luki.ile; i++) {
    const k = 4 * i;
    if (luki.dane[k + 3] === 4 && luki.dane[k + skok + 3] === 0) tory.push(luki.dane.slice(k, k + 3));
  }
  assert.equal(tory.length, WYRZUTNIE.length);
  for (const [n] of WYRZUTNIE) {
    const [lon, lat] = HUTY[n], c = kierunekMiejsca(lon, lat);
    const d = Math.min(...tory.map(v => 2 * R_WENUS * Math.asin(Math.hypot(...v.map((x, i) => x - c[i])) / 2)));
    assert.ok(Math.abs(d - 110000) < 2, `tor przy ${lon}° ${lat}° zaczyna się ${d} m od fabryki`);
  }
});

test('Wenus — generator korzysta wyłącznie z pomiaru i reguł, nawet przy pełnej pokrywie', async () => {
  const { PerspectiveCamera } = await import('three/webgpu');
  const { scenaRegolitu } = await import('../dema/planeta-seamless/scenaRegolitu.js');
  const { kaflePlanety, zestawPlanety } = await import('../src/3d/planetaReguly/globZRegul.js');
  const { chmuryWenus } = await import('../src/3d/wenusLot/chmuryWenus.js');
  assert.deepEqual(PLIKI.wenus, { lot: 'venus/venus_lot.bin' });
  for (const plik of ['daneWenus', 'regulyWenus', 'chmuryWenus']) {
    const tekst = readFileSync(new URL(`../src/3d/wenusLot/${plik}.js`, import.meta.url), 'utf8');
    assert.doesNotMatch(tekst, /\.(jpe?g|png|webp|avif)|TextureLoader|loadImageBitmap|loadTex/i);
  }
  const zestaw = zestawPlanety('wenus'), kafle = kaflePlanety('wenus');
  assert.equal(zestaw.dane.R, R_WENUS);
  assert.equal(typeof kafle.luna, 'function');
  const [poczatek, koniec] = W.globus, p = await W.opis({ wyglad: 'pelna' });
  // Opis dostaje wspólny szum tak jak w zbudujObraz, zanim powstaną materiały i lista kandydatów.
  p.noise = (await import('../src/game/planeta21/pole.js')).szum3D(21);
  const globus = { poczatek, koniec, dzien: chmuryWenus(false).tekstura, noc: null };
  // Nawet jeśli opis ciała zachował adresy z wariantu porównawczego, żadnego nie wolno odczytać.
  const mapyGruntu = new Proxy(W.cialo.mapyGruntu, { get() { assert.fail('odczyt dawnej mapy Wenus'); } });
  const s = scenaRegolitu(p, new PerspectiveCamera(51, 1.8, 1, p.R), null, globus, { zestaw, mapyGruntu, poziom: 3800 });
  await s.wczytajMapy();
  assert.equal(s.tekstury[0], zestaw.pelna, 'kula i teren współdzielą pomiar');
  assert.equal(s.tekstury.length, 2, 'pomiar i nachylenie');
});

test('Wenus — F2 wybiera źródło niezależnie od chmur, mapa M pokazuje pokrywę albo wspólne kafle gruntu', async () => {
  const { PLANET_MAPS } = await import('../src/3d/planetMaps.js');
  const { RenderWorld } = await import('../src/render/renderWorld.js');
  RenderWorld.setSource({ storage: { sc_planet_maps: 'stare' } });
  try {
    const stare = await import('../src/3d/planetMaps.js?stare-wenus');
    for (const nazwa of ['venusPelna', 'venusPrzerwy', 'venusReguly']) assert.deepEqual(stare.PLANET_MAPS[nazwa], PLANET_MAPS[nazwa]);
  } finally { RenderWorld.setSource(null); }
  const { ScenaMapy } = await import('../src/gra/mapa/scena.js');
  const { kaflePlanety } = await import('../src/3d/planetaReguly/globZRegul.js');
  const { chmuryWenus } = await import('../src/3d/wenusLot/chmuryWenus.js');
  assert.equal(W.zrodlo.id, 'wenusObraz');
  assert.equal(W.zrodlo.domyslna, 'generator');
  assert.deepEqual(W.zrodlo.opcje.map(o => o.wartosc), ['generator', 'mapa']);
  const uklad = zbudujDuzyUklad(20261213, 'wenus'), k = uklad.ladowanie;
  for (const przerwy of [false, true]) {
    ustawWyglad(k, przerwy ? 'przerwy' : 'pelna');
    ustawZrodlo(k, 'mapa');
    assert.equal(k.mapy, przerwy ? 'venusPrzerwy' : 'venusPelna');
    ustawZrodlo(k, W.zrodlo.domyslna);
    assert.equal(k.zrodlo, 'generator');
    const wpis = PLANET_MAPS[k.mapy];
    assert.equal(wpis.reguly, 'wenus');
    for (const klucz of ['day', 'night', 'spec', 'normal', 'clouds']) assert.equal(wpis[klucz], undefined);
    const M = zbudujMape(uklad, utworzUklad(0, 0)), chmury = chmuryWenus(przerwy).tekstura;
    assert.equal(M.poId.venus.pelnaPokrywa, !przerwy);
    const Z = new ScenaMapy(M, new Rozstaw(M), id => id === 'venus' ? { chmury } : null);
    Z.odswiez([0, 0, 0]);
    const { u, reguly } = Z.ciala.find(o => o.c.id === 'venus');
    assert.equal(u.tChmury.value, przerwy ? chmury : null);
    assert.equal(u.uWagi.value.z, Number(przerwy), 'pokrywa pojawia się na kuli tylko raz');
    assert.equal(u.tDzien.value, przerwy ? null : chmury);
    assert.equal(u.uWagi.value.x, Number(przerwy), 'światła widoczne tylko przez przerwy');
    if (przerwy) assert.equal(reguly.kafle, kaflePlanety('wenus'));
    else assert.equal(reguly, null);
  }
});

test('Wenus — przesiew zachowuje wszystkie kratery i kopuły także na szwach szumu', async () => {
  const { kandydaciKraterow } = await import('../dema/planeta-seamless/krateryTSL.js');
  const { N, szum3D } = await import('../src/game/planeta21/pole.js');
  const szum = szum3D(21), M = N - 1;
  const adres = (x, y, z, o) => ((13 * x + o) & M) + N * (((19 * y + o) & M) + N * ((23 * z + o) & M));
  // Nieparzyste kroki przechodzą przez wszystkie adresy kostki. Próg 0 sprawdza też równość.
  for (const [prog, o] of [[0.035, 0], [0.10, 61], [0.14, 53], [0, 0]]) {
    const maski = kandydaciKraterow(szum, prog);
    assert.ok(maski instanceof Uint8Array);
    assert.equal(maski.length, N ** 3);
    for (let z = -N; z < 0; z++) for (let y = -N / 2; y < N / 2; y++) for (let x = 0; x < N; x++) {
      const maska = maski[adres(x, y, z, o)];
      for (let k = 0; k < 8; k++) {
        const i = 4 * adres(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2), o);
        const los = (5 * szum[i] + 11 * szum[i + 1] + 17 * szum[i + 2] + 29 * szum[i + 3]) & 255;
        const granica = los * 0.9 / 255, jest = maska & (1 << k);
        // Od góry dopuszczamy zapas jednego kroku bajtu. Ostateczny wybór nadal sprawdza shader.
        if (jest ? granica > prog + 0.9 / 255 + 1e-7 : granica <= prog) {
          assert.fail(`próg ${prog}, odmiana ${o}, komórka ${x},${y},${z}, bit ${k}: granica ${granica}, maska ${maska}`);
        }
      }
    }
  }
});
