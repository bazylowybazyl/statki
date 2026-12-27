import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { LIMIT, okno, zegarSiania } from '../dema/planeta-seamless/roslinnosc.js';
import { ZASIEG } from '../dema/planeta-seamless/ostance.js';
import { TAU, WYDMY, POPRZECZNE, fazaWiatru, przygotujPole, probka, wydma, wydmaPoprzeczna } from '../dema/planeta-seamless/pole.js';
import { ZMARSZCZKI_PIASKU } from '../dema/planeta-seamless/piasekTSL.js';
import { encodeClimate, PLACE_M, PLACE_T } from '../src/3d/planetGen/planetGenPlace.js';

const w = 256, h = 128, R = 712000;
const t = v => encodeClimate(v, PLACE_T);
const m = v => encodeClimate(v, PLACE_M);
const d = {
  width: w, height: h, heightM: new Int16Array(w * h).fill(430), data: new Uint8Array(w * h * 4),
  temp: new Uint8Array(w * h).fill(t(0.61)), moist: new Uint8Array(w * h).fill(m(0.43))
};
const x = k => (k + 0.5) * TAU / w, y = k => (k + 0.5 - h / 2) * TAU / w;
const p = przygotujPole(d, R, 21);

test('pasmo wysusza zawietrzną również przez szew, z pominięciem morza, mrozu i wilgotnych lasów', () => {
  const heightM = d.heightM.slice(), moist = d.moist.slice(), temp = d.temp.slice();
  for (let j = 0; j < h; j++) heightM[w * j + w - 3] = 4200;
  heightM[64 * w] = -150;
  temp[65 * w] = t(0.08);
  moist[66 * w] = m(0.8);
  const a = przygotujPole({ ...d, heightM, moist, temp }, R, 21);
  for (const j of [64, 65, 66]) assert.equal(a.suche[4 * w * j], 0);
  let roznica = 0;
  for (let j = 48; j < 80; j++) {
    const k = 4 * (j * w + 3);
    roznica += (a.suche[k] - p.suche[k]) / 255;
  }
  assert.ok(roznica / 32 > 0.48);
  assert.deepEqual(a.mapa.slice(0, 4), p.mapa.slice(0, 4));
});

function biom(piasek, sol = 0) {
  const suche = new Uint8Array(p.mapa.length);
  for (let i = 0; i < suche.length; i += 4) {
    suche[i] = 255; suche[i + 1] = piasek; suche[i + 2] = sol;
  }
  return { ...p, suche, rzeki: new Uint8Array(suche.length) };
}

test('pustynia Marsa ma ciągłe grzbiety, stromy zsyp i łagodny nawietrzny stok', () => {
  for (const w of POPRZECZNE.slice(1)) {
    const h = x => wydmaPoprzeczna(w, TAU * x - w.ugiecie * 0.4, 0.4, 0) * w.wysokosc;
    assert.ok(Math.abs(h(0) - h(1)) < 1e-8);
    assert.ok(Math.abs(h(w.zsyp)) < 1e-8);
    const nachylenie = x => (h(x + 1e-5) - h(x - 1e-5)) / (2e-5 * w.okres);
    const kat = Math.atan(-nachylenie(w.zsyp / 2)) * 180 / Math.PI;
    assert.ok(kat > 32 && kat < 34, String(kat));
    assert.ok(nachylenie((1 + w.zsyp) / 2) > 0 && nachylenie((1 + w.zsyp) / 2) < 0.2);
    assert.ok(Math.abs(nachylenie(0)) < 0.001);
  }
});

test('na wydmach faza jest związana z gruntem przy zoomie i przestawieniu początku kamery', () => {
  const a = biom(255), s = probka(a, 0, 0.29);
  assert.equal(s.piasek, 1);
  for (const wys of [2, 245, 95000, 12031000]) assert.equal(probka(a, 0, 0.29, {}, wys).h, s.h);
  for (const lon of [-1e-10, 1e-10, TAU]) assert.ok(Math.abs(probka(a, lon, 0.29).h - s.h) < 0.001);
  const kamera = probka(a, -0.003, 0.293);
  for (const w of [...WYDMY, ...POPRZECZNE.slice(1), ...ZMARSZCZKI_PIASKU]) {
    const v = w.os;
    const delta = (s.x - kamera.x) * v[0] + (s.y - kamera.y) * v[1] + (s.z - kamera.z) * v[2];
    const f = fazaWiatru(kamera, w) + TAU * delta / w.okres;
    if (w.zsyp) assert.ok(Math.abs(wydmaPoprzeczna(w, f, 0.31, 0.1) - wydmaPoprzeczna(w, fazaWiatru(s, w), 0.31, 0.1)) < 1e-8);
    else if (w.okres < 2) assert.ok(Math.abs(Math.cos(f) - Math.cos(fazaWiatru(s, w))) < 1e-6);
    else assert.ok(Math.abs(wydma(f, 0.31, 0.1) - wydma(fazaWiatru(s, w), 0.31, 0.1)) < 1e-9);
  }
});

test('piaszczysta niecka ma płaskie lustro wody, zielony brzeg i wydmy poza oazą', () => {
  const a = biom(255);
  a.suche[4 * (64 * w + 1) + 3] = 255;
  let brzeg = false;
  for (let k = 0; k < 150; k++) {
    const s = probka(a, x(1 + k / 1000), y(64));
    if (k === 0) assert.ok(s.jezioro < 0);
    if (s.jezioro < 0) assert.equal(s.h, 418);
    if (s.jezioro > 0 && s.oaza > 0.5) brzeg = true;
    if (k === 149) assert.equal(s.oaza, 0);
  }
  assert.ok(brzeg);
});

test('wysoki próg skalny nie przesuwa nurtu ani dna kanionu, a solnisko wygasza wydmy', () => {
  const a = biom(0), b = biom(255), c = biom(255, 255);
  const k = 4 * (64 * w + 7);
  for (const pole of [a, b]) pole.rzeki.set([2, 1, 15, 119], k);
  const nurt = probka(a, x(7.5), y(64));
  assert.equal(nurt.h, probka(b, x(7.5), y(64)).h);
  assert.equal(nurt.kanion, 0);
  assert.equal(nurt.stoliwo, 0);
  assert.equal(nurt.oaza, 1);
  assert.ok(probka(a, x(7.5), y(64.16)).h - nurt.h > 160);
  const sol = probka(c, x(7.5), y(64));
  assert.equal(sol.sol, 1);
  assert.equal(sol.piasek + sol.kanion, 0);
});

test('stoliwa wyrastają z piargu tylko na skale, a ich wysokość jest stała przy zoomie', () => {
  const skala = biom(0), piasek = biom(255), sol = biom(0, 255);
  let wierzch = 0, piarg = 0, urwisko = 0;
  for (let j = 0; j < 60; j++) for (let i = 0; i < 80; i++) {
    const l = (i - 40) * 62 / R, b = 0.3 + j * 62 / R;
    const s = probka(skala, l, b);
    if (s.stoliwo > 350) {
      wierzch++;
      for (const wys of [2, 200, 2000, 95000]) assert.equal(probka(skala, l, b, {}, wys).h, s.h);
      assert.equal(probka(sol, l, b).stoliwo, 0);
      assert.equal(probka(piasek, l, b).stoliwo, 0);
    }
    if (s.stoliwo > 12 && s.stoliwo < 95) piarg++;
    if (s.stoliwo > 140 && Math.abs(probka(skala, l + 5 / R, b).stoliwo - s.stoliwo) > 17) urwisko++;
  }
  assert.ok(wierzch && piarg && urwisko, JSON.stringify({ wierzch, piarg, urwisko }));
});

test('rzadkie pnie i głazy wracają w te same miejsca, również po przelocie przez południk', () => {
  const skala = biom(0), sol = biom(0, 255);
  const liczby = [];
  for (const rodzaj of ['glazy', 'suszki']) {
    const korzen = new THREE.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4);
    const mesh = { geometry: { attributes: { korzen } } };
    const zegar = zegarSiania(() => 0);
    zegar.nowaKlatka();
    const rozloz = pole => okno(pole, mesh, new THREE.Vector3(), rodzaj, ZASIEG, null, zegar);
    const ustaw = rozloz(skala);
    function widok(lon, h, aktualizuj = ustaw) {
      const tu = probka(skala, lon, 0.3);
      for (let n = 0; n < 30; n++) if (aktualizuj(lon, 0.3, h, tu)) return;
      assert.fail('niepełne okno');
    }
    widok(0, 3);
    assert.ok(mesh.visible);
    const ile = mesh.geometry.instanceCount;
    liczby.push(ile);
    const pozycje = korzen.array.slice(0, ile * 4);
    widok(0, 900);
    assert.ok(mesh.visible);
    assert.deepEqual(korzen.array.slice(0, mesh.geometry.instanceCount * 4), pozycje);
    widok(0, ZASIEG + 1);
    assert.ok(!mesh.visible);
    widok(-0.005, 3);
    widok(0, 3);
    assert.deepEqual(korzen.array.slice(0, mesh.geometry.instanceCount * 4), pozycje);
    widok(0, 3, rozloz(sol));
    assert.ok(!mesh.visible);
  }
  assert.ok(liczby[0] > 3 * liczby[1] && liczby[1] > 0);
});
