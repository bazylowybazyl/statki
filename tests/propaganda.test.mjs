// Propaganda (ekrany i hologramy): dane frakcji, krój liter, układy plansz, ramówka z reakcjami i WGSL materiałów bez karty.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { FACTION } from '../src/data/factions.js';
import { FILMY, FRAKCJE_PROPAGANDY, HOLOGRAMY, SPOTY, znakiPropagandy } from '../src/data/propaganda.js';
import { STYLE_KROJU, ZNAKI_KROJU, atlasKroju, odlegloscOdZnaku, przygotujZnak, ulozNapis } from '../src/3d/propaganda/kroj.js';
import { LICZB, MAX_WARSTW, PROPORCJA, RODZAJ, ulozSpot } from '../src/3d/propaganda/uklady.js';
import { Nadawca } from '../src/3d/propaganda/nadawca.js';
import { Telebim } from '../src/3d/propaganda/telebim.js';
import { materialEkranu, materialHologramu, materialNosnika, materialObreczy, materialSnopa } from '../src/3d/propaganda/materialy.js';

const kroj = atlasKroju(znakiPropagandy());

test('dane: frakcje gry, spoty z ramówek i reakcji, pliki filmów', () => {
  for (const [id, f] of Object.entries(FRAKCJE_PROPAGANDY)) {
    assert.ok(Object.values(FACTION).includes(id), `frakcja ${id}`);
    for (const s of [...f.ramowka, ...Object.values(f.reakcje)]) assert.equal(SPOTY[s]?.frakcja, id, `spot ${s}`);
    for (const t of ['alarm', 'zwyciestwo', 'powitanie']) assert.ok(f.reakcje[t], `${id}: reakcja ${t}`);
    for (const h of Object.values(f.barwy)) assert.match(h, /^#[0-9a-f]{6}$/);
  }
  for (const f of Object.values(FILMY)) { assert.ok(existsSync(new URL(`../${f.plik}`, import.meta.url)), f.plik); assert.ok(statSync(new URL(`../${f.plik}`, import.meta.url)).size < 6e6); }
  for (const s of Object.values(SPOTY)) for (const w of s.haslo) assert.ok(w.replace('{okret}', '').length <= 12, `hasło „${w}” ma ponad 12 znaków`);
  for (const h of Object.values(HOLOGRAMY)) assert.ok(FRAKCJE_PROPAGANDY[h.frakcja]);
});

test('krój: polskie znaki, środek kreski w literze, kąt otwarty poza nią', () => {
  for (const c of 'ĄĆĘŁŃÓŚŹŻ') assert.ok(ZNAKI_KROJU[c], c);
  const s = STYLE_KROJU.dumny, d = (z, x, y) => odlegloscOdZnaku(przygotujZnak(z, s), x, y);
  assert.ok(d('I', .1, .5) < 0); assert.ok(d('O', .5, .5) > .2); assert.ok(d('L', .06, .9) < 0 && d('L', .6, .8) > .2);
  assert.ok(d('T', .43, .01) < 0, 'pionowa kreska dochodzi do linii bazowej'); assert.ok(d('T', .43, -.05) > 0);
  assert.throws(() => ulozNapis('CENA 5 €', s), /nie ma znaku/);
  assert.ok(ulozNapis('AVA', s).szer < ulozNapis('AHA', s).szer);
});

test('układy: każdy spot mieści się w planszy i w buforze', () => {
  for (const id of Object.keys(SPOTY)) {
    const u = ulozSpot(id, 2, kroj.miejsca, 'BELLATOR'); assert.ok(u.n > 5 && u.n <= MAX_WARSTW, `${id}: ${u.n}`); assert.equal(u.dane.length, u.n * LICZB);
    for (let i = 0; i < u.n; i++) {
      const w = u.dane.slice(i * LICZB, (i + 1) * LICZB); assert.ok(w.every(Number.isFinite)); assert.equal(w[17], 2);
      if (w[16] !== RODZAJ.litera) continue;
      const m = .22 * w[18]; assert.ok(w[0] - w[2] / 2 + m > -.001 && w[0] + w[2] / 2 - m < PROPORCJA + .001, `${id}: litera poza planszą`);
    }
  }
});

test('nadawca: ramówka z zegara, reakcja wygrywa i wraca, długa przerwa nie goni', () => {
  const n = new Nadawca([{ frakcja: 'terra_nova', ramowka: ['straz', 'flota', 'dom'] }, { frakcja: 'mars_yards', ramowka: ['mars-kleka'] }]), s = () => n.kanaly.map((k) => k.spot);
  n.krok(1); assert.deepEqual(s(), ['straz', 'mars-kleka']); n.krok(10.5); assert.equal(n.kanaly[0].spot, 'flota'); assert.ok(Math.abs(n.kanaly[0].czas - .5) < 1e-9);
  n.reakcja({ typ: 'alarm', czas: 0 }, 11); n.krok(300); assert.deepEqual(s(), ['alarm', 'mars-alarm']); n.reakcja(null, 300); n.krok(300.1); assert.deepEqual(s(), ['flota', 'mars-kleka']);
  n.reakcja({ typ: 'powitanie', okret: 'ATLAS', kanaly: [0] }, 301); n.krok(302); assert.deepEqual(s(), ['powitanie', 'mars-kleka']); assert.equal(n.kanaly[0].okret, 'ATLAS'); n.krok(309.5); assert.equal(n.kanaly[0].spot, 'flota');
  const w = n.kanaly[0].wersja; n.krok(1e6); assert.ok(n.kanaly[0].wersja - w < 70 && n.kanaly[0].czas < 14);
  n.ustawKanal(0, 'mars_yards', null, 1e6); n.krok(1e6 + 1); assert.equal(n.kanaly[0].spot, 'mars-kleka');
});

test('WGSL: telebim i materiały budują się, atrybutów najwyżej 8', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } }, r = new THREE.WebGPURenderer({ canvas }); r.hasFeature = () => false;
  const buduj = (m, g) => { const s = new THREE.Mesh(g, m), b = r.backend.createNodeBuilder(s, r); b.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = m; b.build(); return b; };
  const T = new Telebim({ kanalow: 2 }), at = (n) => new THREE.InstancedBufferAttribute(new Float32Array(n * 2), n), zw = (n, k = 3) => new THREE.BufferAttribute(new Float32Array(n * k), k);
  const g = new THREE.InstancedBufferGeometry(); for (const [n, a] of Object.entries({ position: zw(3), normal: zw(3), uv: zw(3, 2), color: zw(3, 4), pole: zw(3, 4), osadzenie: at(4), okno: at(4) })) g.setAttribute(n, a);
  const v = (...x) => uniform(new THREE[`Vector${x.length}`](...x)), U = { slonce: v(0, 0, 1), zegar: uniform(0), noc: uniform(1), dzien: uniform(1), holo: v(0, 1, 1), barwa: v(0, 1, 1), akcent: v(1, 1, 0), obrot: uniform(0), wejscie: uniform(1), zakres: v(-1, 1) };
  const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1), atlas = T.cel.texture;
  const lista = { telebim: [T.material, T.g], ekran: [materialEkranu({ atlas, U }), g], wieza: [materialNosnika({ atlas, blacha: tex, biura: tex, U, ekran: true }), g], projektor: [materialNosnika({ blacha: tex, biura: tex, U, soczewka: true }), g],
    hologram: [materialHologramu({ U }), g], glebia: [materialHologramu({ U, glebia: true }), g], snop: [materialSnopa({ U }), g], obrecz: [materialObreczy({ U, sdf: tex, zasieg: .2 }), g] };
  for (const [n, [m, geo]] of Object.entries(lista)) {
    const b = buduj(m, geo); assert.match(b.fragmentShader, /fn main/, n); assert.doesNotMatch(b.fragmentShader + b.vertexShader, /undefined|NaN/, n);
    const we = ((b.vertexShader.match(/fn main\s*\(([\s\S]*?)\)\s*->/) || ['', ''])[1].match(/@location\( ?\d+ ?\)/g) || []).length; assert.ok(we >= 1 && we <= 8, `${n}: ${we} atrybutów`);
  }
  T.dispose();
});
