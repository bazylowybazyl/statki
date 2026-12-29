import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BackSide, Group, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
import { ZasilanieObrazu, kanalSwiatla } from '../src/3d/okretySzkielet/zasilanie.js';
import { DyszeObraz, DyszeOkretu } from '../src/3d/okretySzkielet/dysze3D.js';
import { ObrazRakiet } from '../src/gra/walka/smugiRakiet.js';
import { DYSZE_MODELI } from '../src/okrety-szkielet/modele.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { createShipPower, POWER_OFF, POWER_ON, POWER_STARTUP, POWER_SHUTDOWN } from '../src/game/shipPower.js';
import { createEngineIgnition, ENGINE_OFF, ENGINE_IGNITION, ENGINE_RUNNING, ENGINE_SHUTDOWN } from '../src/game/engineIgnition.js';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';

test('fala światła od reaktora, grupy okien, świetlówki, nawigacja, awaryjne i ciemny wrak', () => {
  const ok = { shipPower: createShipPower(false), engineIgn: createEngineIgnition(false) };
  const z = new ZasilanieObrazu({ klucz: 'atlas', com: [0], obrys: { x0: -800, x1: 810 } });
  const l = { nazwa: 'lampaBiala', obj: 0, x: -690 }, koniec = { ...l, x: 810 };
  const w = { nazwa: 'okno', obj: 0 }, nav = { nazwa: 'lampaZielona', obj: 1 };
  function faza(state, t) { Object.assign(ok.shipPower, { state, t }); z.ustaw(ok); }
  faza(POWER_OFF, 0);
  assert.equal(z.mocLampy(l) + z.mocLampy(w) + z.mocLampy(nav), 0);
  assert.ok(z.kadlub.z > 0);
  faza(POWER_STARTUP, 1.7);
  assert.ok(z.mocLampy(l) > 0);
  assert.equal(z.mocLampy(koniec) + z.mocLampy(w), 0);
  faza(POWER_STARTUP, 2.7);
  assert.ok(z.mocLampy(w) > 0);
  assert.equal(z.mocLampy({ ...w, obj: 7 }), 0);
  const zmiany = new Set();
  for (let t = 2.5; t < 4; t += 0.05) {
    faza(POWER_STARTUP, t);
    assert.equal(z.mocLampy(nav), 0);
    zmiany.add(z.lampy.x === z.lampy.y);
  }
  assert.equal(zmiany.size, 2);
  faza(POWER_ON, 0);
  assert.deepEqual([l, koniec, w, nav].map(a => z.mocLampy(a)), [1, 1, 1, 1]);
  assert.equal(z.faza.w, 0, 'ręczne wyłączenie MAIN gasi żar niezależnie od świateł');
  faza(POWER_SHUTDOWN, 1);
  assert.equal(z.mocLampy(koniec) + z.mocLampy(nav), 0);
  assert.equal(z.mocLampy(w), 1);
  ok.zniszczony = true;
  faza(POWER_OFF, 0);
  assert.equal(z.kadlub.z + z.dym + z.struga, 0);
});

test('Mars — ramka i wnętrze szczeliny gasną z silnikiem, światła mniejszych okrętów są niezależne', () => {
  for (const nazwa of ['Mars • lod', 'Mars • dysza']) {
    assert.equal(kanalSwiatla(nazwa, 'supercapital-mars'), kanalSwiatla('atlasZar'));
    assert.equal(kanalSwiatla(nazwa, 'fregata-mars'), 0);
  }
});

test('strugi dysz mają objętość wzdłuż każdej osi i próbkują gaz w perspektywie', () => {
  const obraz = new DyszeObraz(4);
  obraz.doRozgrzewki();
  const mesh = obraz.siatka;
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox;
  for (const os of ['x', 'y', 'z']) assert.ok(min[os] < 0 && max[os] > 0);
  assert.equal(mesh.material.side, BackSide, 'jeden fragment na promień także z wnętrza strugi');
  assert.ok(mesh.material.depthTest && !mesh.material.depthWrite);
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  renderer.highPrecision = true;
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = b.context.material = mesh.material;
  b.scene = new Scene();
  b.camera = new PerspectiveCamera();
  b.build();
  assert.match(b.vertexShader, /modelViewMatrix/);
  assert.match(b.fragmentShader, /texture_3d/);
  assert.match(b.fragmentShader, /for\s*\([^}]+textureSampleLevel/);
  assert.match(b.fragmentShader, /@builtin\(\s*frag_depth\s*\)/, 'głębia wejścia w gaz');
});

test('Atlas w locie: pięć wylotów, dym bez rakiet, pauza, błysk, ciąg, gaszenie i oderwanie', { skip: !saDaneOkretow }, async () => {
  const d = await daneModelu('atlas'), M = d.M, poza = new Float32Array(M.n * POZA_FLOAT);
  for (let b = 0; b < poza.length; b += POZA_FLOAT) poza[b] = poza[b + 5] = poza[b + 10] = 1;
  const ok = { d, stan: { M, poza, stan: new Uint8Array(M.n) }, model: { bodies: [{ vel: { x: 2000, y: 0, z: 0 } }] },
    shipPower: createShipPower(), engineIgn: createEngineIgnition() };
  const z = new ZasilanieObrazu(d), dy = new DyszeOkretu(ok, DYSZE_MODELI.atlas, z), obraz = new DyszeObraz(64);
  const X = 6e6, Y = -6e6;
  const rama = { pos: [0, 0, 120], R: [0, -1, 0, 1, 0, 0, 0, 0, 1] };
  const cam = { cel: [X, Y, 0], position: { x: X, y: Y, z: 5000 }, przod: [0, 0, -1], prawo: [1, 0, 0], gora: [0, 1, 0] };
  const r = new ObrazRakiet({ u: { X, Y }, okr3d: { grupa: new Group(), dysze: obraz }, fiz: { walka: { n: 0 } } });
  const K = r.efekty.siatki[1].geometry, B = K.getAttribute('iKlA').data;
  function klatka(state, t, czas) {
    Object.assign(ok.engineIgn, { state, t });
    z.ustaw(ok, dy.ciag);
    rama.pos[0] = czas * 2000;
    obraz.poczatek(...rama.pos);
    obraz.dodaj(dy, rama, czas);
    obraz.koniec();
    r.przedRenderem(czas, 0, cam);
  }
  klatka(ENGINE_OFF, 0, 0);
  assert.equal(dy.glowne.length, 5);
  assert.equal(obraz.n, 0);
  assert.equal(obraz.nT, dy.lista.length, 'tuleje zostają widoczne');
  for (let i = 1; i <= 10; i++) klatka(ENGINE_IGNITION, i / 10, i / 10);
  assert.equal(obraz.n, 0);
  assert.ok(K.instanceCount > 40);
  const dym = B.array.slice(0, B.stride * K.instanceCount);
  for (let b = 0; b < dym.length; b += B.stride) {
    assert.ok(Math.abs(dym[b] - 2000) < 225, 'prędkość nośnika w osi X');
    assert.ok(dym[b + 1] < -630 && dym[b + 2] > 45, 'wylot ku −Y w ramie obróconej, nad płaszczyzną');
  }
  klatka(ENGINE_IGNITION, 1, 1);
  assert.deepEqual(dym, B.array.slice(0, B.stride * K.instanceCount), 'pauza');
  klatka(ENGINE_IGNITION, 1.6, 1.6);
  const zaplon = z.faza.w;
  assert.equal(obraz.nDym, 0);
  assert.ok(z.blysk > 0.3 && obraz.n === 5);
  for (let i = 0; i < obraz.n; i++) assert.equal(obraz.geo.getAttribute('iJetG').getW(i), 1, 'okrągłe wyloty Atlasa');
  klatka(ENGINE_RUNNING, 0, 2.2);
  const dl = obraz.dane[3], jalowy = z.faza.w;
  for (let i = 0; i < 30; i++) dy.steruj({ pion: 0, bok: 0, obrot: 0, glowny: 1 }, 1 / 60);
  klatka(ENGINE_RUNNING, 0, 2.7);
  assert.ok(jalowy * 40 > 1 && jalowy < z.faza.w && z.faza.w < zaplon, 'żar ponad progiem bloomu, pełny ciąg, rozbłysk');
  assert.ok(z.faza.w * 40 < 5, 'żar pięciu wylotów Atlasa nie zalewa rufy przy pełnym ciągu');
  assert.ok(obraz.dane[3] > 4 * dl);
  ok.stan.stan[dy.glowne[0].plyta] = 1;
  klatka(ENGINE_SHUTDOWN, 0.4, 3.1);
  assert.ok(z.dym > 0 && obraz.n === 4 && !dy.glowne[0].dym);
  klatka(ENGINE_OFF, 0, 3.8);
  dy.steruj({ pion: 1, bok: 0, obrot: 0 }, 1 / 60, { gora: true });
  klatka(ENGINE_OFF, 0, 3.9);
  assert.ok(obraz.n > 0, 'pion działa bez MAIN');
  ok.shipPower.state = POWER_OFF;
  for (let i = 40; i < 70; i++) klatka(ENGINE_OFF, 0, i / 10);
  assert.equal(obraz.n + obraz.nDym + K.instanceCount, 0);
  ok.shipPower.state = POWER_ON;
  ok.engineIgn.hot = true;
  klatka(ENGINE_IGNITION, 0.1, 7);
  assert.ok(z.blysk > 0 && z.dym === 0, 'gorący restart bez fazy zimnego dymu');
  ok.zniszczony = true;
  klatka(ENGINE_RUNNING, 0, 7.1);
  assert.equal(z.struga + z.dym + obraz.n, 0);
});
