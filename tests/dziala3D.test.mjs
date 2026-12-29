import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Core3D } from '../src/3d/core3d.js';
import { FxFrame } from '../src/3d/fx/fxFrame.js';
import { Dziala3D, profilDziala } from '../src/3d/weapons/dziala3D.js';
import { WeaponFx } from '../src/3d/weapons/weaponFx.js';
import { FX_LAYER_Z } from '../src/3d/weapons/gpuFx.js';
import { PROJECTILE_LAYER_Z } from '../src/3d/weapons/projectiles.js';
import { WEAPON_FX } from '../src/3d/weapons/weaponFxTable.js';
import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { RECIPES as DEMO } from '../dema/bronie-webgpu/recipes.js';
import * as PRZELACZNIKI_WALKI from '../src/gra/walka/przelaczniki.js';
import { readFileSync } from 'node:fs';

const nowaPartia = () => new Dziala3D(new THREE.Scene(), new THREE.Texture(), { point() {} });
const yamato = profilDziala('yamato'), tempest = profilDziala('tempest');
const X = 63123456, Y = -69912345;

test('Obie superbronie w partii dział w każdej fazie, także przy pionowym strzale daleko od początku', () => {
  const d = nowaPartia();
  for (const rodzaj of ['hexlance','gungnir']) for (const faza of ['ladowanie','strzal','zanik']) {
    d.poczatek(X,Y);
    d.superbron({ rodzaj, faza, u:0.6, ax:0.25,ay:-0.125,az:100,bx:0.25,by:-0.125,bz:12100,
      kontakt:0.1,ix:0.25,iy:-0.125,iz:3300 },X,Y);
    d.koniec(1);
    assert.ok(d.ile > 1 && d.dane.subarray(0,d.ile*16).every(Number.isFinite));
    assert.equal(d.dane[0], 0.25);
    assert.equal(d.dane[1], -0.125);
    assert.equal(d.dane[6], 1);
  }
});

test('Superlaser „Olimpa”: żar biegnie po cewkach od komory do wylotu, wiązka sięga celu, a trafienie gaśnie razem z nią', () => {
  const d = nowaPartia(), cewki = { x0: 238, x1: 2210, ile: 18, r: 84 }, O = { x: 0.6, y: -0.8, z: 0, wylot: 2560, cewki };
  const s = { faza: 'ladowanie', u: 0, ax: 10, ay: -20, az: 100, bx: 10 + 0.6 * 9000, by: -20 - 0.8 * 9000, bz: 100, ix: 3010, iy: -4020, iz: 100, kontakt: -1, pole: 0 };
  const klatka = (o) => { d.poczatek(X, Y); d.superlaser(Object.assign(s, o), O, X, Y); d.koniec(1); assert.ok(d.dane.subarray(0, d.ile * 16).every(Number.isFinite)); return d.ile; };
  /** Najdalsza od wylotu żarząca się bryła na osi lufy, w jednostkach okrętu. */
  const glab = () => { let n = 0; for (let i = 0; i < d.ile; i++) { const q = -((d.dane[i * 16] - s.ax) * O.x + (d.dane[i * 16 + 1] - s.ay) * O.y); if (d.dane[i * 16 + 7] > 100 && q > n) n = q; } return n; };
  const ile = [0.05, 0.4, 0.95].map((u) => klatka({ u }));
  assert.ok(ile[0] < ile[1] && ile[1] < ile[2], `cewki zapalają się po kolei: ${ile}`);
  assert.ok(Math.abs(glab() - (O.wylot - cewki.x0)) < 1, 'żar zaczyna się w głębi okrętu');
  const pusta = klatka({ faza: 'strzal', u: 0.5 }), trafia = klatka({ kontakt: 0 }), pole = klatka({ pole: 1 });
  assert.ok(trafia > pusta + 20 && pole === trafia, 'odpryski tam, gdzie wiązka się wierci');
  let zasieg = 0;
  for (let i = 0; i < d.ile; i++) zasieg = Math.max(zasieg, (d.dane[i * 16] - s.ax) * O.x + (d.dane[i * 16 + 1] - s.ay) * O.y + d.dane[i * 16 + 3]);
  assert.ok(zasieg > 9000 && zasieg < 9500, `wiązka kończy się na celu: ${zasieg}`);
  const jasnosc = () => d.dane.subarray(0, d.ile * 16).reduce((a, v, i) => a + (i % 16 === 8 ? v : 0), 0);
  klatka({ faza: 'zanik', u: 0.1, pole: 0 }); const przed = jasnosc(); klatka({ u: 0.9 }); assert.ok(jasnosc() < 0.05 * przed, 'gaśnie do zera');
});

test('Tempest i Yamato we wszystkich rozmiarach, bez zmiany CIWS i broni maszyn', () => {
  const ids = Object.keys(WEAPON_FX).filter(id => profilDziala(WEAPON_FX[id].fx));
  assert.deepEqual(ids.sort(), ['railgun_mk1', 'railgun_mk2', 'special_yamato_cannon', 'special_yamato_l', 'tempest_ion_l', 'tempest_ion_s']);
});

test('Yamato Capital — trzy strugi, wspólna fala i światło, większy pocisk oraz mocniejsze trafienie niż L', () => {
  const d = nowaPartia(), swiatla = [];
  d.swiatla.point = (...args) => swiatla.push(args);
  const strzal = (size, traf, lufa) => d.zdarzenie(yamato, size, traf, 1, X, Y, 20, 1, 0, 0, 0, 0, 0, true, lufa);
  d.poczatek(X, Y);
  for (let k = 0; k < 3; k++) strzal('Capital', false, k);
  d.koniec(1.055);
  const typy = Array.from({ length: d.ile }, (_, i) => d.dane[i * 16 + 11]);
  assert.deepEqual(typy.sort(), [1, 1, 1, 2, 3]);
  assert.equal(swiatla.length, 1);
  const wymiary = size => {
    d.reset(); d.poczatek(X, Y);
    d.pocisk(yamato, size, X, Y, 20, 9000, 0, 0, 0.15, 1);
    const r = d.dane[7], ogon = d.dane[19], biel = d.dane[15];
    d.poczatek(X, Y); strzal(size, true, -1); d.koniec(1.15);
    return [r, ogon, biel, d.dane[23], d.zdarzenia[0].zycie, swiatla.at(-1)[5]];
  };
  const l = wymiary('L'), cap = wymiary('Capital');
  assert.ok(cap.every((v, i) => v > l[i]), `${cap} vs ${l}`);
});

test('Terra Nova: rozmiary błysków Fulmena i wiązek Orbisa rosną z kalibrem broni', () => {
  const d = nowaPartia();
  const blyski = ['tn_fulmen_s', 'tn_fulmen', 'tn_fulmen_t'].map((id) => {
    const e = d.zdarzenia[d.glowa];
    d.fulmen(MASTER_WEAPONS[id].size, 1, X, Y, 20, 0, 0, 1, 0, 0, 0);
    return e.skala;
  });
  assert.ok(blyski[0] > 0 && blyski[0] < blyski[1] && blyski[1] < blyski[2]);
  const [m, l, duzy] = ['tn_orbis_m', 'tn_orbis_l', 'tn_orbis'].map((id) => profilDziala('beamP', id));
  assert.ok(m.wiazka < l.wiazka && l.wiazka < duzy.wiazka);
  assert.equal(l.okres, duzy.okres);
});

test('Kula laserowa Terra Novy — impulsy co 5 kroków składają się w wiązkę o stałej jasności, ładowanie zbiera światło przy soczewce', () => {
  const orbis = profilDziala('beamP', 'tn_orbis'), karta = MASTER_WEAPONS.tn_orbis, d = nowaPartia();
  assert.equal(profilDziala('beamP', 'beam_pulse'), null);
  // odstęp impulsów karty zaokrąglony w górę do kroku fizyki = okres obrazu
  const okres = Math.ceil(karta.burstDelay * 60) / 60;
  assert.ok(Math.abs(okres - orbis.okres) < 1e-9);
  for (let k = 0; k < karta.burstCount; k++) d.zdarzenie(orbis, 'Capital', false, 1 + k * okres, X, Y, 20, 4000, 0, 0, 0, 0, 0, true, -1);
  const jasnosc = (t) => {
    d.poczatek(X, Y); d.koniec(t);
    let s = 0;
    for (let i = 0; i < d.ile; i++) if (Math.abs(d.dane[i * 16] - d.dane[0]) < 1 && d.dane[i * 16 + 7] === d.dane[7]) s += d.dane[i * 16 + 10];
    return s;
  };
  const w = Array.from({ length: 40 }, (_, i) => jasnosc(1 + okres * 1.02 + i * 0.0173));
  assert.ok(Math.max(...w) / Math.min(...w) < 1.02, `wiązka miga: ${Math.min(...w).toFixed(2)}–${Math.max(...w).toFixed(2)}`);
  assert.ok(jasnosc(1 + 0.01) < 0.2 * w[0], 'narasta od zera');
  d.poczatek(X, Y); d.koniec(1 + (karta.burstCount + 1) * okres + 0.01);
  assert.equal(d.ile, 0);
  const L = { n: 8, dane: new Float64Array([X, Y, 30, 1, 0, 0, 0.8, -2]) };
  d.poczatek(X, Y); d.ladowanieMarsa(L);
  assert.ok(d.ile > 6 && d.dane.subarray(0, d.ile * 16).every((v) => Number.isFinite(v)));
  for (let i = 0; i < d.ile; i++) assert.ok(d.dane[i * 16 + 8] >= 0 && d.dane[i * 16 + 10] > d.dane[i * 16 + 8], 'niebieskie, bez ujemnego światła');
});

test('Kieł i Rozpruwacz — złote i czerwone pociski kinetyczne, bez niebieskiej otoczki Yamato', () => {
  const d = nowaPartia();
  for (const id of ['pirate_fang', 'pirate_ripper']) {
    const p = profilDziala(WEAPON_FX[id].fx, id);
    assert.equal(p.ciezki, id === 'pirate_ripper');
    d.poczatek(X, Y);
    d.pocisk(p, p.ciezki ? 'Capital' : 'M', X, Y, 20, 6000, 0, 0, 0.1, 1);
    assert.equal(d.ile, 2);
    assert.ok(d.dane[8] > d.dane[9] && d.dane[9] > d.dane[10]);
  }
  assert.equal(profilDziala('autocannon', 'heavy_autocannon'), null);
});

test('gra zawsze rysuje Tempest i Yamato partią 3D — bez przełącznika F2 „Efekty dział”', () => {
  assert.ok(!Object.values(PRZELACZNIKI_WALKI).some((w) => w && w.id === 'efektyDzial'));
  const src = readFileSync(new URL('../src/gra/walka/efekty.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /efektyDzial|PRZELACZNIK_EFEKTOW_DZIAL/);
  assert.match(src, /this\.dziala\.wlaczone = true/);
  assert.equal(nowaPartia().wlaczone, true);
});

test('oś 3D i rozmiar pocisku niezależne od mnożnika prędkości, ogon kończy się przed lufą', () => {
  const d = nowaPartia();
  for (const p of [tempest, yamato]) {
    const lot = (v, t) => {
      d.poczatek(X, Y);
      d.pocisk(p, 'M', X + 0.125, Y - 0.25, 30, 0, 0, -v, t, 0.2);
      d.koniec(t);
      return d.dane.slice(0, d.ile * 16);
    };
    const a = lot(8000, 0.1);
    assert.deepEqual(a, lot(32000, 0.1));
    assert.deepEqual([...a.slice(0, 3)], [0.125, -0.25, 30 + p.dlugosc / 2]);
    assert.deepEqual([...a.slice(4, 7)], [0, 0, -1]);
    assert.ok(a[7] <= (p.ciezki ? 11 : 6));
    assert.ok(a[19] * 2 <= (p.ciezki ? 160 : 90));
    const b = lot(8000, 0.001);
    for (let i = 0; i < b.length; i += 16) assert.ok(b[i + 2] + b[i + 3] <= 38);
    assert.equal(lot(8000, 0).length, 0);
    assert.ok(!d.mesh.visible);
  }
});

test('wyrzut za normalną, ruch celu XYZ, pauza, koniec i reset puli', () => {
  const d = nowaPartia();
  for (const [nx, ny, nz] of [[0, 0, 1], [0, 0, -1], [0.6, -0.8, 0], [0, 0, 0]]) {
    d.reset();
    d.zdarzenie(yamato, 'L', true, 10, X, Y, 10, nx, ny, nz, 100, -200, 300, true);
    const klatka = (t) => {
      d.poczatek(X, Y); d.koniec(t);
      return d.dane.slice(0, d.ile * 16);
    };
    const a = klatka(10.1);
    assert.ok(a.length > 10 * 16 && a.every(Number.isFinite));
    assert.deepEqual(klatka(10.1), a);
    for (let i = 0; i < a.length; i += 16) {
      const z = nx || ny || nz ? nz : 1;
      assert.ok((a[i] - 10) * nx + (a[i + 1] + 20) * ny + (a[i + 2] - 40) * z > 0);
    }
    assert.equal(klatka(11).length, 0);
    assert.equal(d.aktywne, 0);
  }
});

test('salwa ma osobne błyski i jedną falę w miejscu trafienia na ruchomej płycie', () => {
  const d = nowaPartia();
  const traf = (t, z, nz) => d.zdarzenie(yamato, 'L', true, t, X, Y, z, 0, 0, nz, 0, 0, 4000, true);
  traf(0, 0, 1);
  traf(0.04, 160, 1);   // tu jest już pierwsza fala
  traf(0.04, 160, -1);  // przeciwna strona
  traf(0.04, 340, 1);   // inne miejsce
  traf(0.11, 440, 1);   // osobna salwa
  assert.deepEqual(d.zdarzenia.slice(0, 5).map(e => e.pelne), [true, false, true, true, true]);
  d.poczatek(X, Y);
  d.koniec(0.12);
  const rodzaje = d.dane.slice(0, d.ile * 16).filter((_, i) => i % 16 === 11);
  assert.equal(rodzaje.filter(k => k === 0).length, 5);
  assert.equal(rodzaje.filter(k => k === 2).length, 4);
});

test('przepełnienie pierścienia, tani błysk bez świateł, interpolacja nośnika i stabilny wariant instancji', () => {
  const d = nowaPartia(), pula = d.zdarzenia.length;
  d.swiatla.point = () => assert.fail('tani błysk nie pobiera światła');
  for (let i = 0; i < pula + 15; i++) d.zdarzenie(tempest, 'M', false, 1, X + i, Y, 20, 1, 0, 0, 0, 0, 500, false);
  d.poczatek(X, Y); d.koniec(0.99);
  assert.equal(d.ile, pula);
  assert.equal(d.dane[0], pula + 14);
  assert.equal(d.dane[2], 15);
  assert.equal(d.dane[(pula - 1) * 16], 15);
  d.reset();
  d.zdarzenie(yamato, 'L', true, 1, X, Y, 0, 0, 1, 0, 0, 0, 0, false);
  d.poczatek(X, Y); d.koniec(1.05);
  assert.equal(d.mesh.count, 2);
  assert.deepEqual([...d.dane.slice(24, 27)], [0, 0, 0]);
  d.poczatek(X, Y); d.koniec(2);
  assert.ok(!d.mesh.visible);
});

test('WeaponFx rysuje wylot, lot i trafienie w skali świata tylko raz, z prędkością względną', () => {
  Core3D.isInitialized = true;
  Core3D.scene = new THREE.Scene();
  Core3D.fx = new FxFrame();
  assert.ok(WeaponFx.ensure());
  const d = WeaponFx.przygotujDziala3D();
  const id = 'railgun_mk2';
  const b = { vfxKey: id, weaponSize: 'M', type: 'bullet', life: 1, age: 0.1, x: 10, y: 25, z: 90 - PROJECTILE_LAYER_Z,
    vx: 15, vy: -28, vz: 8007, ivx: 15, ivy: -28, ivz: 7, z3: true };
  WeaponFx._onShot({ weaponId: id, x: 10, y: 25, dirX: 0, dirY: 0, dirZ: 1 },
    { entity: { vx: 15, vy: -28, vz: 7, z: 70 - FX_LAYER_Z } });
  assert.equal(d.zdarzenia[0].z, 70);
  assert.equal(d.zdarzenia[0].dz, 1);
  WeaponFx.sync([b]);
  assert.equal(WeaponFx.projectiles.count, 0);
  assert.ok(d.dane[4] === 0 && d.dane[5] === 0 && d.dane[6] === 1);
  assert.equal(d.dane[2] + d.dane[3], 90);
  WeaponFx.impact(b, 10, 25, 1, { nx: 0, ny: 0, nz: -1 });
  const e = d.zdarzenia[1];
  assert.deepEqual([e.x, e.y, e.z, e.dz, e.vx, e.vy, e.vz], [10, -25, 90, -1, 15, 28, 7]);
  assert.deepEqual([WeaponFx.gpu.add.total, WeaponFx.gpu.spark.total], [0, 0]);
  d.wlaczone = false; d.reset();
  WeaponFx.sync([b]);
  assert.equal(WeaponFx.projectiles.count, 1);
  assert.equal(d.mesh.visible, false);
  WeaponFx.reset();
});

test('demo korzysta z tej samej partii i zachowuje odginanie płyt oraz nacięcie Yamato', () => {
  const dziala = nowaPartia();
  let plyty = 0, stempel;
  const hull = { yamatoArmor: { sound: { play() {} }, mesh: { visible: true }, hit() { plyty++; } } };
  const ctx = { dziala, time: 1, stamp(...a) { stempel = a; }, shake() {} };
  const p = { weapon: { def: { size: 'L' } }, power: 1 };
  const hit = { x: 100, y: 20, nx: 1, ny: 0 };
  DEMO.yamato.impact(ctx, p, hull, hit);
  assert.equal(plyty, 1);
  assert.deepEqual(stempel.slice(1, 4), [92, 20, 18]);
  DEMO.tempest.impact(ctx, p, hull, hit);
  assert.deepEqual(dziala.zdarzenia.slice(0, 2).map(e => e.profil), [yamato, tempest]);
});

test('WGSL z głębią, promieniem w osiach bryły i wygaszonym brzegiem dla obu kamer', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const { mesh } = nowaPartia();
  assert.equal(mesh.material.depthTest, true);
  assert.equal(mesh.material.depthWrite, false);
  for (const camera of [new THREE.OrthographicCamera(), new THREE.PerspectiveCamera()]) {
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = b.context.material = mesh.material;
    b.scene = mesh.parent; b.camera = camera; b.build();
    assert.match(b.vertexShader, /modelViewMatrix/);
    assert.match(b.vertexShader, /dziala3D\.value/);
    assert.match(b.fragmentShader, /normalize\( vDzRay/);
    assert.match(b.fragmentShader, /smoothstep\( 0.8, 1.0/);
  }
});
