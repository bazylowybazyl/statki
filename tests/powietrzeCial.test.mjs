// Powietrze ciał Sol: tabela Wenus trafia w model VIRA, a planety bez wpisu liczą się co do bitu jak dawniej.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAZ, fala, powietrze } from '../src/game/planeta21/atmosfera.js';
import { CIALA_LOTU, gestoscPowietrza } from '../src/game/planeta21/uklad.js';
import { POWIETRZE_CIAL, falaCiala, powietrzeCiala } from '../src/game/planeta21/powietrzeCial.js';

const poziom = id => CIALA_LOTU[id]?.poziom ?? 0;

test('ciało bez wpisu ma dawne powietrze i dawną falę co do bitu', () => {
  for (const id of ['planeta21', 'mars', 'earth', 'luna', 'mercury', undefined]) for (let i = 0; i <= 700; i++) {
    const h = -1000 + i * 211.7, a = powietrze(Math.max(0, h), {}), b = powietrzeCiala({ id }, h, {});
    const rho = a.rho * gestoscPowietrza({ id }), v = i * 13.7;
    assert.ok(b.temp === a.temp && b.rho === rho && b.cis === rho * GAZ * a.temp && b.dzwiek === Math.sqrt(1.4 * GAZ * a.temp));
    fala(a, a.temp, rho, v, 60); falaCiala({ id }, b, v, 60);
    for (const n of ['tempFali', 'sprezenie', 'cisnienieFali', 'odstepFali', 'elektrony', 'jonizacja']) assert.equal(b[n], a[n]);
  }
});

test('Wenus: 92 bary, 735 K i ok. 65 kg/m³ przy gruncie, 1 bar na ok. 50 km', () => {
  const k = { id: 'venus' }, o = {}, z = m => powietrzeCiala(k, m + poziom('venus'), o);
  z(0);
  assert.ok(Math.abs(o.cis - 9.21e6) < 1 && Math.abs(o.temp - 735.3) < 1e-9 && Math.abs(o.rho - 64.8) < 1, `${o.rho}`);
  assert.ok(o.dzwiek > 395 && o.dzwiek < 425, `dźwięk ${o.dzwiek}`);
  assert.ok(z(49000).cis > 1e5 && z(51500).cis < 1e5);
  // Wiersze VIRA, których nie ma w tabeli (między jej wierszami): do 3%.
  for (const [km, T, bar] of [[12, 643.2, 41.12], [22, 564.3, 19.17], [28, 513.8, 11.49]]) {
    z(km * 1000);
    assert.ok(Math.abs(o.temp / T - 1) < 0.01 && Math.abs(o.cis / bar / 1e5 - 1) < 0.03, `${km} km: ${o.temp} K, ${o.cis / 1e5} bar`);
  }
});

test('każdy wiersz tabeli: powietrze trafia w warstwy, maleje bez skoków i kończy się na kresie', () => {
  for (const [id, w] of Object.entries(POWIETRZE_CIAL)) {
    const k = { id }, o = {}, p0 = poziom(id), [pierwsza] = w.warstwy, ostatnia = w.warstwy.at(-1);
    for (const [z, T, p] of w.warstwy) if (z < w.kres - 20000) {
      powietrzeCiala(k, z + p0, o);
      assert.ok(Math.abs(o.temp / T - 1) < 1e-9 && Math.abs(o.cis / p - 1) < 1e-9, `${id} ${z}`);
    }
    let cis = Infinity;
    for (let z = pierwsza[0] - 5000; z <= w.kres; z += 50) {
      powietrzeCiala(k, z + p0, o);
      assert.ok(o.temp > 0 && o.cis < cis && (cis === Infinity || z > ostatnia[0] || o.cis > cis * 0.97), `${id}: skok na ${z} m`);
      cis = o.cis;
    }
    assert.equal(powietrzeCiala(k, w.kres + p0, o).rho, 0);
    assert.equal(powietrzeCiala(k, w.kres + p0 + 50000, o).rho, 0);
  }
});

test('fala na Wenus rośnie z prędkością bez skoku przy barierze dźwięku', () => {
  const k = { id: 'venus' }, o = {};
  let T = 0;
  for (let v = 0; v < 9000; v += 5) {
    powietrzeCiala(k, 80000, o);
    falaCiala(k, o, v, 60);
    assert.ok(Object.values(o).every(Number.isFinite) && o.tempFali >= T - 1e-9 && (!T || o.tempFali < T + 60), `${v} m/s: ${o.tempFali} K`);
    T = o.tempFali;
  }
  assert.ok(T > 5000 && T < 16000, `${T}`);
});
