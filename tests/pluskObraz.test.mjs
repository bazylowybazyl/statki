// Obraz wzbitej wody (`src/3d/plusk/`): grafy budują się bez karty, pula nie alokuje i w spoczynku nic nie rysuje.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, float, positionLocal, varyingProperty, vec3, vec4 } from 'three/tsl';
import { DUZE, MAKS, Plusk, PROG_DUZEGO } from '../src/3d/plusk/plusk.js';
import { MAKS_SLADOW, zPluskiem } from '../src/3d/plusk/tafla.js';
import { Zmarszczki } from '../src/3d/plusk/zmarszczki.js';
import { BOK, POLA, HZ } from '../src/3d/plusk/zmarszczkiTSL.js';
import { pluski, wymiaryBroni, zeSkosu } from '../src/gra/planeta21/pluski.js';
import { RODZAJ } from '../src/okrety-szkielet/walka/bronie.js';
import { ID_BRONI } from '../src/okrety-szkielet/walka/walka.js';
import { ZD_WODA } from '../src/okrety-szkielet/walka/wodaPlanety.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';

const R = 5675000;
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
const kamera = new THREE.PerspectiveCamera(50, 1.6, 1, 1e6), slonce = new THREE.Vector3(0.6, 0.3, 0.2).normalize();
kamera.position.set(R + 1500, 0, 0);
const teren = { position: new THREE.Vector3(R + 300, 0, 0), quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)) };
function utworz(profil = null) {
  const scene = new THREE.Scene(), wpisy = [];
  const p = new Plusk({ renderer, scene, warmup: { add: w => wpisy.push(w) } }, { x: 0, y: 0, R, g: 9.8 }, profil);
  return { p, scene, wpisy };
}
const punkt = (y, z, r, reszta = {}) => ({ x: R, y, z, nx: 1, ny: 0, nz: 0, r, ...reszta });
function wgsl(o, scene) {
  const b = renderer.backend.createNodeBuilder(o, renderer);
  b.material = b.context.material = o.material; b.scene = scene; b.camera = kamera; b.build();
  return { v: b.vertexShader, f: b.fragmentShader };
}

test('siatki pluska budują się na bezpiecznym WGSL i są w rozgrzewce', () => {
  const { p, scene, wpisy } = utworz();
  assert.equal(wpisy.length, 1);
  assert.deepEqual(wpisy[0].objects(), p.siatki);
  for (const s of p.siatki) {
    const { v, f } = wgsl(s, scene);
    assert.ok(v.length > 1000 && f.length > 1000);
    assert.ok(!/NaN|undefined/.test(v + f), s.name);
    assert.equal(s.visible, false);
  }
});

test('hak terenu składa się z dotychczasowym i mieści się w limitach', () => {
  const { p, scene } = utworz();
  const wolane = [], baza = { grunt: lok => { wolane.push('grunt'); return lok; }, barwa: (lok, b) => { wolane.push('barwa'); return b; }, rosliny() {} };
  const hak = zPluskiem(baza, p.tafla.kod);
  assert.equal(hak.rosliny, baza.rosliny);
  const m = new THREE.MeshBasicNodeMaterial(), lok = varyingProperty('vec3', 'vLok'), u = { E: vec3(1, 0, 0), N: vec3(0, 1, 0) };
  m.positionNode = Fn(() => { const q = hak.grunt(positionLocal, { warunki: vec4(-50, 0.4, 0.4, 0.1).toVar() }); lok.assign(q); return q; })();
  m.colorNode = Fn(() => hak.barwa(lok, vec3(0.1).add(hak.fale(lok, float(1), u)), vec3(0.3, 0.2, 0.9), float(1), float(0), float(1)))();
  const { v, f } = wgsl(new THREE.Mesh(new THREE.PlaneGeometry(), m), scene);
  assert.deepEqual(wolane, ['grunt', 'barwa']);
  // jeden bufor uniformów na ślady
  assert.equal((f.match(/array<\s*vec4<f32>, 48\s*>/g) || []).length, 1);
  assert.ok(v.includes('48'));
});

test('GPU: oba podkroki w rozgrzewce, odczyt wysokości i stoku w materiale, zachowany stok z fizyki', () => {
  let krok, rozgrzane;
  const f = new Zmarszczki({ addFxStep: k => { krok = k; } });
  krok.warm({ renderer: { compute: k => { rozgrzane = k; } } });
  assert.equal(rozgrzane, f.gpu.kroki);
  assert.equal(rozgrzane.length, 2);
  for (const k of rozgrzane) {
    const b = renderer.backend.createNodeBuilder(k, renderer);
    b.build();
    assert.match(b.computeShader, /textureStore/);
    assert.equal(b.computeShader.match(/textureLoad\(/g).length, 5);
    assert.doesNotMatch(b.computeShader, /NaN|undefined/);
  }
  const { p, scene } = utworz();
  let wywolania = 0;
  const hak = zPluskiem({ grunt: lok => lok, barwa: (l, b) => b, fale() { wywolania++; return vec3(0); } }, p.tafla.kod, f.kod);
  const m = new THREE.MeshBasicNodeMaterial(), lok = varyingProperty('vec3', 'vLok');
  m.positionNode = Fn(() => { const q = hak.grunt(positionLocal, { warunki: vec4(-20, 0, 0, 1).toVar() }); lok.assign(q); return q; })();
  m.colorNode = Fn(() => {
    const s = hak.fale(lok, float(1), { E: vec3(1, 0, 0), N: vec3(0, 1, 0) });
    return hak.barwa(lok, s, vec3(0, 0, 1), float(1), float(0), float(1));
  })();
  const g = wgsl(new THREE.Mesh(new THREE.PlaneGeometry(), m), scene);
  assert.equal(wywolania, 1);
  for (const kod of [g.v, g.f]) {
    assert.match(kod, /textureSampleLevel/);
    assert.doesNotMatch(kod, /NaN|undefined/);
  }
});

test('GPU: trafienia raz, strugi tylko na wodzie i w czasie gry, przesunięcie kamery nie przesuwa fali', () => {
  let krok;
  const f = new Zmarszczki({ addFxStep: k => { krok = k; } });
  const k = { x: 1e9, y: -4e9, R, g: 9.81 }, podOkiem = { position: new THREE.Vector3(k.x + R, -k.y, 0), quaternion: new THREE.Quaternion() };
  const W = pluski(utworz().p, k, morze(), f), zd = { odlamkiWody: new Float64Array([R, 45, 0, 7, 95]) };
  const u = { X: k.x, Y: -k.y }, fiz = { walka: { zd } };
  W.zKroku(fiz, u, 1); W.zKroku(fiz, u, 1);
  fiz.walka.zd = { woda: new Float64Array([R, 0, 0, -1, 0, 0, 300, ID_BRONI.indexOf('railgun_mk2'), RODZAJ.POCISK, 1, 1, 0]), nWody: 1 };
  W.zKroku(fiz, u, 1); W.zKroku(fiz, u, 1);
  const strugi = { cele: [new THREE.Vector4(R, 500, 0, 0.6), new THREE.Vector4(R, 900, 0, 0.6)], rodzaj: [new THREE.Vector4(1, 0, 0, 7), new THREE.Vector4(0, 0, 0, 7)] };
  const historia = [], ctx = { renderer: { compute(para, n) {
    historia.push([n / BOK ** 2, f.gpu.praca[0].y, f.gpu.praca[0].z, f.gpu.praca[1].y]);
  } } };
  function rysuj(t, s) { f.klatka(t, podOkiem, k, s); krok.update(ctx); }
  rysuj(1, strugi);
  assert.deepEqual(historia, [[2, 2, 1, 1]]);
  assert.deepEqual([f.stat.strzaly, f.stat.odlamki, f.stat.dysze], [1, 1, 1]);
  assert.equal(f.gpu.zrodla[0].x, 0, 'odłamek w środku pola');
  assert.ok(Math.abs(f.gpu.zrodla[1].x + 45) < 1e-6, 'pocisk 45 m dalej');
  podOkiem.position.y += 15;
  rysuj(1, strugi);
  assert.equal(historia.length, 1, 'pauza');
  assert.equal(f.kod.ramy[0].y, 30);
  rysuj(1 + 2 / HZ, strugi);
  assert.deepEqual(historia.slice(1), [[2, 0, 0, 1], [2, 0, 0, 1]]);
  rysuj(14, null);
  assert.equal(historia.length, 3, 'wygaszone pola nie zajmują GPU');
  assert.equal(f.kod.ile.value, 0);
  for (let i = 0; i < POLA + 2; i++) f.strzal(R, 500 * i, 0, 10, 1, 14);
  rysuj(14 + 1 / HZ, null);
  assert.equal(f.stat.pola, POLA);
  assert.equal(f.stat.pominiete, 2);
  assert.equal(historia.at(-1)[2], 1, 'stare pole wyzerowane przy ponownym użyciu');
  W.reset();
  rysuj(0, null);
  assert.equal(f.kod.ile.value, 0);
  for (let i = 0; i < POLA; i++) f.impuls(R, 500 * i, 0, 12, 0.01, 1, true);
  assert.ok(f.impuls(R, -900, 0, 15, 0.25, 1), 'ciąg wszystkich dysz nie blokuje ostrzału');
});

test('duże i drobne miejsca idą do swoich siatek, po wygaśnięciu nic nie zostaje', () => {
  const { p } = utworz();
  p.klatka(1, teren, kamera, slonce, 900);
  assert.ok(p.siatki.every(s => !s.visible) && p.tafla.ile.value === 0);
  p.dodaj(punkt(300, 40, 50), 1); p.dodaj(punkt(900, 40, 12), 1);
  p.klatka(1.5, teren, kamera, slonce, 900);
  assert.deepEqual([p.stat.duze, p.stat.drobne, p.stat.slady], [1, 1, 2]);
  assert.ok(p.siatki.every(s => s.visible && s.geometry.instanceCount > 0));
  // położenie w osiach terenu: 300 m niżej niż baza, odległości zachowane
  assert.ok(Math.abs(p.dane[2] + 300) < 0.01 && Math.abs(Math.hypot(p.dane[0], p.dane[1]) - Math.hypot(300, 40)) < 0.01);
  const wersja = p.bufor.value.version;
  for (let t = 2; t < 60; t += 0.5) p.klatka(t, teren, kamera, slonce, 900);
  assert.equal(p.czynne, 0);
  assert.ok(p.siatki.every(s => !s.visible) && p.tafla.ile.value === 0);
  const po = p.bufor.value.version;
  p.klatka(61, teren, kamera, slonce, 900);
  assert.ok(po > wersja && p.bufor.value.version === po, 'w spoczynku bufor nie idzie na kartę');
});

test('trafienia obok siebie w tej samej chwili łączą się, pełna pula oddaje najsłabsze', () => {
  const { p } = utworz();
  for (let i = 0; i < 8; i++) p.dodaj(punkt(i * 3, 0, 40), 2);
  assert.equal(p.stat.dodane, 1); assert.equal(p.stat.scalone, 7);
  assert.ok(p.lista[0].r > 45 && p.lista[0].r <= 62 + 1e-9);
  for (let i = 0; i < DUZE + 30; i++) p.dodaj(punkt(i * 400, 0, PROG_DUZEGO + i), 2.5);
  assert.equal(p.lista.length, MAKS);
  assert.ok(p.lista.slice(0, DUZE).every(m => m.r >= PROG_DUZEGO + 25), 'zostają największe');
  assert.equal(p.slady.length, MAKS_SLADOW);
  p.klatka(2.6, teren, kamera, slonce, 900);
  assert.ok(p.czynne > 0);
  p.klatka(1, teren, kamera, slonce, 900);     // cofnięty zegar (reset sceny)
  assert.equal(p.czynne, 0);
});

test('wymiary rosną z bronią: lekka < ciężka < rakieta, wiązka to para', () => {
  const l = wymiaryBroni('railgun_mk2', RODZAJ.POCISK), c = wymiaryBroni('special_yamato_cannon', RODZAJ.POCISK), r = wymiaryBroni('missile_rack', RODZAJ.RAKIETA), w = wymiaryBroni('mars_phobos', RODZAJ.WIAZKA);
  assert.ok(l.r < PROG_DUZEGO && c.r > 2 * l.r && r.r > l.r);
  assert.ok(c.Hs / c.r > 1.5 * r.Hs / r.r, 'pocisk stawia słup, rakieta szeroką kopułę');
  assert.ok(w.para === 1 && l.para === 0);
});

const szer = 32, wys = 16;
const morze = () => przygotujPole({ width: szer, height: wys, data: new Uint8Array(szer * wys * 4), heightM: new Int16Array(szer * wys).fill(-1400),
    temp: new Uint8Array(szer * wys).fill(150), moist: new Uint8Array(szer * wys) }, R, 21);
/** Ciężki pocisk w morze na osi x planety, kierunek lotu (dół, bok y). */
function strzal(dol, bok) {
  const { p } = utworz(), k = { x: 100, y: 200, R }, W = pluski(p, k, morze());
  const zd = { woda: new Float64Array(ZD_WODA), nWody: 1 };
  zd.woda.set([100 - 40 + R, -200 - 7, 0, -dol, bok, 0, 9000, ID_BRONI.indexOf('special_yamato_cannon'), RODZAJ.POCISK, 1, 1, 0]);
  const fiz = { walka: { zd } }, u = { X: 40, Y: 7 };
  W.zKroku(fiz, u, 3); W.zKroku(fiz, u, 3);
  return { p, m: p.lista[0] };
}

test('klej: zdarzenie nad wodą daje plusk na lustrze, pakiet czytany raz', () => {
  const { p, m } = strzal(1, 0);
  assert.equal(p.stat.dodane, 1);
  assert.ok(Math.abs(m.x - R) < 1e-6 && Math.abs(m.y) < 1e-6 && m.dno === 0 && m.slodka === 0);
  for (const v of [m.kx, m.ky, m.kz, m.px, m.py, m.pz, m.ox, m.oy, m.oz]) assert.equal(v, 0, 'strzał prosto w dół daje prosty słup i okrągły lej');
});

test('strzał ze skosa przechyla słup, koronę i bruzdę z biegiem pocisku, tym mocniej, im bardziej płasko', () => {
  const kat = d => strzal(Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180));
  const a = kat(20).m, b = kat(45).m, c = kat(80).m;
  for (const m of [a, b, c]) {
    assert.ok(m.py > 0 && m.ky > 0 && m.oy > 0, 'do przodu');
    assert.ok(Math.abs(m.px) + Math.abs(m.kx) + Math.abs(m.ox) + Math.abs(m.pz) < 1e-9, 'wektory leżą na wodzie');
    assert.ok(Math.abs(m.y - 0.5 * m.oy) < 1e-6, 'bruzda zaczyna się przy miejscu wejścia');
  }
  assert.ok(a.py < b.py && b.py < c.py && a.Hs > b.Hs && b.Hs > c.Hs, 'płaski strzał: niższy, bardziej przechylony słup');
  assert.ok(a.py < 0.07 && b.py > 0.2 && b.py < 0.3 && c.py > 0.42 && c.py <= 0.5);
  const max = zeSkosu(1);
  assert.ok(max.korona <= 1 && max.slup <= 0.5, 'tył korony nigdy nie dostaje ujemnego wyrzutu');
});

test('przechył trafia do bufora w osiach terenu, a miejsce bez przechyłu ma zero po poprzednim', () => {
  const { p } = utworz();
  p.dodaj(punkt(0, 0, 50, { py: 0.3, pz: -0.4 }), 1);
  p.klatka(1.2, teren, kamera, slonce, 900);
  assert.ok(Math.abs(Math.hypot(p.dane[26], p.dane[27]) - 0.5) < 1e-6);
  p.czysc();
  p.dodaj(punkt(0, 0, 50), 2);
  p.klatka(2.2, teren, kamera, slonce, 900);
  assert.deepEqual([p.dane[26], p.dane[27]], [0, 0]);
});
