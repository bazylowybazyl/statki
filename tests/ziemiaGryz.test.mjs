// Ziemia w prawdziwej skali (reguła `ziemia-proba`): kształt gryzu na CPU, dziura w `probkaZiemi`, dane lotu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { EARTH_BITE } from '../src/data/earthBite.js';
import { earthBiteRimAngle, earthBiteRadius } from '../src/3d/earthBiteShape.js';
import { probka } from '../src/game/planeta21/pole.js';
import { poleZiemi } from '../src/game/planeta21/ziemia.js';
import { lonSiatki, warstwyZiemi, SZER, WYS } from '../src/game/planeta21/ziemiaDane.js';
import { AMPLITUDY_SCIANY, RAMA_GRYZU, ROZMIARY_GRYZU, R_ZIEMI as R, probkaZiemi, wGryzie, wymiaryGryzu, wysuniecie, zasiegGryzu }
  from '../src/game/planeta21/ziemiaGryz.js';

const D = Math.PI / 180;
const plik = gunzipSync(readFileSync(new URL('../public/assets/planety/solar/earth/earth_lot.bin', import.meta.url)));
const bufor = plik.buffer.slice(plik.byteOffset, plik.byteOffset + plik.length);
const pole = poleZiemi(bufor);
/** Kierunek i współrzędne punktu w azymucie phi, w odległości kątowej `kat` od środka otworu. */
function odSrodka(phi, kat) {
  const { C, E, N } = RAMA_GRYZU, s = Math.sin(kat), c = Math.cos(kat);
  const v = [0, 1, 2].map(i => c * C[i] + s * (Math.cos(phi) * E[i] + Math.sin(phi) * N[i]));
  return { v, lon: Math.atan2(v[2], -v[0]) , lat: Math.asin(v[1]) };
}

test('trzy gryzy są mniejsze od dzisiejszego i wyraźnie różne, wymiary ze wzorów kuli', () => {
  assert.equal(ROZMIARY_GRYZU.length, 3);
  for (const [i, r] of ROZMIARY_GRYZU.entries()) {
    assert.ok(r.b < EARTH_BITE.radiusR / 2, r.id);
    if (i) assert.ok(r.b / ROZMIARY_GRYZU[i - 1].b > 1.3);
    const w = wymiaryGryzu(r.b);
    assert.ok(Math.abs(w.glebokosc - r.b * 6371) < 1e-6 && Math.abs(w.otwor - 2 * r.b * 6371) < 1e-6);
    assert.ok(Math.abs(w.sciana - r.b ** 2 * 6371) < 1e-6 && Math.abs(w.wciecie - w.sciana / 2) < 1e-6);
  }
});

test('długość siatki: kierunek z lonSiatki trafia w ramę gryzu (10° N, 15° E)', () => {
  const lon = lonSiatki(EARTH_BITE.lon ?? 15), lat = (EARTH_BITE.lat ?? 10) * D;
  const v = [-Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(v[i] - RAMA_GRYZU.C[i]) < 1e-9, `oś ${i}: ${v[i]} ≠ ${RAMA_GRYZU.C[i]}`);
});

test('dziura w probkaZiemi: wewnątrz dno, na zewnątrz ten sam grunt co probka, brzeg w zasięgu rzeźby', () => {
  const maks = AMPLITUDY_SCIANY.reduce((a, b) => a + b, 0) * 1.6;
  for (const { b } of ROZMIARY_GRYZU) {
    pole.gryz = b;
    const a = {}, c = {};
    for (let i = 0; i < 24; i++) {
      const phi = i / 24 * 2 * Math.PI, brzeg = earthBiteRimAngle(phi, EARTH_BITE, b);
      let q = odSrodka(phi, brzeg * 0.8);
      probkaZiemi(pole, q.lon, q.lat, a, 0);
      assert.equal(a.gryz, 1);
      assert.ok(a.teren < -b * b * R * 0.5 && a.teren > -b * R * 1.12, `dno ${a.teren}`);
      // punkt dna leży na ścianie: r = beta
      const g = wGryzie(pole.noise, b, ...q.v.map(x => x * (R + a.teren)), {});
      assert.ok(Math.abs(g.r - g.beta) < 25, `${g.r - g.beta} m od ściany`);
      q = odSrodka(phi, brzeg + (maks + 9000) / R);
      probkaZiemi(pole, q.lon, q.lat, a, 0); probka(pole, q.lon, q.lat, c, 0);
      assert.equal(a.gryz, 0);
      assert.equal(a.h, c.h);
      assert.ok(a.odBrzegu > 0);
    }
    assert.ok(zasiegGryzu(b) > b * R);
  }
  pole.gryz = 0;
});

test('rzeźba ściany: gradientowo ciągła, średnio około zera, gaśnie dla dużego odstępu próbek', () => {
  let suma = 0, n = 0;
  for (let i = 0; i < 400; i++) {
    const phi = i * 2.39996, psi = 0.3 + 1.2 * ((i * 0.618) % 1), r = earthBiteRadius(phi, psi, EARTH_BITE, 0.16) * R;
    const { C, E, N } = RAMA_GRYZU, s = Math.sin(psi);
    const p = [0, 1, 2].map(k => r * (s * Math.cos(phi) * E[k] + s * Math.sin(phi) * N[k] - Math.cos(psi) * C[k]));
    const w = wysuniecie(pole.noise, ...p);
    assert.ok(Number.isFinite(w));
    assert.ok(Math.abs(wysuniecie(pole.noise, p[0] + 1, p[1], p[2]) - w) < 6, 'skok na metrze');
    assert.equal(wysuniecie(pole.noise, ...p, 60000), 0);
    suma += w; n++;
  }
  assert.ok(Math.abs(suma / n) < 4000, `średnio ${suma / n}`);
});

test('dane lotu: rozpoznawalne wysokości, morza szczątkowe, sól i szorstkość w zakresie', () => {
  const s = {};
  const h = (lon, lat) => { probka(pole, lonSiatki(lon), lat * D, s, 20000); return s.gladka; };
  assert.ok(h(86.9, 28) > 9000, 'Himalaje');
  assert.ok(Math.abs(h(2.3, 48.8) - 4900) < 500, 'Paryż: dawny poziom morza + 4800');
  assert.ok(h(-60, 25) < 100, 'Atlantyk: szczątkowe morze');
  assert.ok(h(-29, 38) > 1500, 'grzbiet śródatlantycki stoi nad lustrem');
  const d = warstwyZiemi(bufor);
  let morze = 0, waga = 0;
  for (let y = 0; y < WYS; y++) {
    const c = Math.cos(Math.PI * ((y + 0.5) / WYS - 0.5));
    for (let x = 0; x < SZER; x += 4) { waga += c; if (d.wysokosc[y * SZER + x] <= 0) morze += c; }
  }
  assert.ok(morze / waga > 0.15 && morze / waga < 0.25, `morze ${morze / waga}`);
  for (let j = 0; j < pole.mapa.length; j += 4 * 97) {
    // Równina 0,04, najwyższe łańcuchy 0,04 + 0,66 + 2 + 1,5 (`dopasujZiemie`).
    assert.ok(pole.mapa[j + 3] >= 0.039 && pole.mapa[j + 3] <= 4.21);
    for (let k = 0; k < 4; k++) assert.ok(Number.isFinite(pole.mapa[j + k]));
  }
});

test('okno wysokości krawędzi: powstaje porcjami, do końca widać poprzednie, wartości z gruntu', async () => {
  const { utworzGryz } = await import('../src/3d/ziemiaLot/gryz3D.js');
  const { BRZEG_PROBEK } = await import('../src/3d/ziemiaLot/ksztaltTSL.js');
  const b = 0.16, gryz = utworzGryz(pole), okno = gryz.uniformy.okno.value, dane = gryz.uniformy.brzeg.image.data;
  gryz.ustawRozmiar(b);
  const klatka = (phi, wys) => {
    const { v } = odSrodka(phi, earthBiteRimAngle(phi, EARTH_BITE, b) + 0.0002);
    gryz.ustaw(...v.map(x => x * (R + wys)), { x: 0, y: 0, z: 1 }, 1);
  };
  /** Klatki do nowego okna. Po drodze ani okno, ani jego wysokości na karcie się nie zmieniają. */
  const doZmiany = (phi, wys) => {
    const [x, y] = [okno.x, okno.y], przed = dane.slice(BRZEG_PROBEK);
    for (let n = 1; n < 100; n++) {
      klatka(phi, wys);
      if (okno.x !== x || okno.y !== y) return n;
      assert.deepEqual(dane.slice(BRZEG_PROBEK), przed);
    }
    return Infinity;
  };
  const zgodne = () => {
    const skala = Math.max(2, 2 * okno.y * earthBiteRimAngle(okno.x, EARTH_BITE, b) * R / BRZEG_PROBEK);
    for (let i = 5; i < BRZEG_PROBEK; i += 511) {
      const phi = okno.x + (2 * (i + 0.5) / BRZEG_PROBEK - 1) * okno.y;
      assert.ok(Math.abs(dane[BRZEG_PROBEK + i] - gryz.brzegGruntu(phi, skala)) < 5, `próbka ${i}`);
    }
  };
  assert.equal(okno.y, 0);
  const klatek = doZmiany(1, 13000);
  assert.ok(klatek >= 8 && klatek <= 32, `${klatek} klatek na okno`);
  zgodne();
  const pol = okno.y;
  assert.equal(doZmiany(1 + pol / 4, 13000), Infinity, 'w środkowej jednej trzeciej okno stoi');
  assert.equal(doZmiany(1 + pol / 2, 13000), klatek);
  zgodne();
  // Lot wzdłuż krawędzi szybszy niż liczenie: zaczęte okno i tak dochodzi do końca.
  let zmian = 0;
  for (let i = 0, x = okno.x; i < 200; i++) { klatka(1 + pol / 2 + i * pol / 40, 13000); if (okno.x !== x) { x = okno.x; zmian++; } }
  assert.ok(zmian >= 4, `${zmian} okien w szybkim locie`);
  gryz.ustawRozmiar(0.22);
  assert.equal(okno.y, 0, 'zmiana wielkości gryzu unieważnia okno');
  pole.gryz = 0;
});
