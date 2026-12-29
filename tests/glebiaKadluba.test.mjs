// Przebieg głębi kadłuba (`src/3d/okretySzkielet/glebiaKadluba.js`): kolejność i stan rysunków na atrapie karty, kiedy się
// włącza, geometria i wygląd w parze z kadłubem, brak dodatkowych budów grafu.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { PartiePlyt, ZasobyPlyt } from '../src/3d/okretySzkielet/partia.js';
import { GLEBIA_OD_PX } from '../src/3d/okretySzkielet/glebiaKadluba.js';
import { wartosciDrgan } from '../src/3d/okretySzkielet/drganiaTSL.js';

const KADLUB = 'płyty (wszystkie materiały)', GLEBIA = 'płyty (sama głębia)';
const bryla = new THREE.BoxGeometry(8, 6, 1), n = bryla.attributes.position.count, b4 = () => new Uint8Array(4 * n);
const dane = () => ({ klucz: 'test', M: { n: 1, rozmiar: [10], srodek: new Float32Array(3) }, glb: { partie: [{ material: { name: 'stal' },
  pos: bryla.attributes.position.array, nor: bryla.attributes.normal.array, idx: bryla.index.array, obj: new Float32Array(n), col: b4(), skinA: b4(), skinB: b4() }] } });
const zasoby = (o = {}) => new ZasobyPlyt({ obiekty: 16, wektoryPbr: 16, nowyWyglad: true, ...o });
const okret = (z, d = dane()) => new PartiePlyt(z, d, wartosciDrgan(), null, { faza: false, naprawa: false });

test('włącza się dopiero po rozgrzewce i od progu wielkości na ekranie, z histerezą; mały okręt rysuje się jak dotąd', () => {
  const z = zasoby(), P = okret(z), k = P.siatki[0], g = P.glebia;
  P.ustawLod(4 * GLEBIA_OD_PX);
  assert.ok(!g.siatka.visible && k.material === P.mNowy, 'przed końcem rozgrzewki bez zmian');
  z.glebiaGotowa = true;
  P.ustawLod(GLEBIA_OD_PX - 1);
  assert.ok(!g.siatka.visible);
  P.ustawLod(GLEBIA_OD_PX + 1);
  assert.ok(g.siatka.visible && k.material.depthWrite === false);
  P.ustawLod(GLEBIA_OD_PX * 0.95);
  assert.ok(g.siatka.visible, 'tuż pod progiem zostaje');
  P.ustawLod(GLEBIA_OD_PX * 0.8);
  assert.ok(!g.siatka.visible && k.material === P.mNowy && P.mNowy.depthWrite === true);
  assert.equal(new ZasobyPlyt({ obiekty: 4, wektoryPbr: 16 }).materialGlebi, null, 'dema rysują się jak dawniej');
});

test('przebieg idzie za kadłubem: geometria poziomu i po fazowaniu, kula, wygląd, wartości okrętu; złom i cień bez zmian', () => {
  const z = zasoby(), d = dane(), P = okret(z, d), k = P.siatki[0], s = P.glebia.siatka, G = P.G;
  z.glebiaGotowa = true;
  P.ustawLod(900);
  assert.equal(s.geometry, k.geometry);
  assert.equal(s.boundingSphere, k.boundingSphere);
  assert.equal(s.material.uniforms, P.u);
  assert.equal(s.userData.bezOdlamkow, k.userData.bezOdlamkow, 'płyty w locie zwinięte tak samo');
  assert.ok(!s.castShadow && k.castShadow);
  for (const nowy of [false, true]) {
    P.ustawWyglad(nowy);
    const m = nowy ? P.mNowy : P.mDawny;
    assert.equal(k.material.depthWrite, false);
    assert.equal(k.material.envMapIntensity, m.envMapIntensity);
    assert.equal(k.material.positionNode, s.material.positionNode, 'ten sam graf pozycji');
    assert.ok(!k.material.vertexNode, 'nic nie omija wspólnej pozycji');
    assert.equal(P.zlom.siatka.material, m, 'złom nie ma przebiegu, więc zapisuje głębię');
    assert.equal(m.depthWrite, true);
    assert.ok(P.materialy.includes(k.material), 'obrót mapy otoczenia obejmuje i tę kopię');
  }
  G.lod[1] = new THREE.BufferGeometry();
  P.ustawLod(900, 1);
  assert.equal(k.geometry, G.lod[1]); assert.equal(s.geometry, G.lod[1]);
  P.ustawLod(900, 0);
  const U = { pos: bryla.attributes.position.array.slice(), nor: bryla.attributes.normal.array.slice(), col: b4(), skA: b4(), skB: b4(),
    obj: new Float32Array(n), idx: Uint32Array.from(bryla.index.array), faza: new Uint16Array(4 * n) };
  G.faza ??= {};
  z._podmienGeometrie(G, U, {});
  assert.equal(k.geometry, G.geo); assert.equal(s.geometry, G.geo, 'fazowanie z workera podmienia obie siatki');
  let zwolnione = 0;
  for (const m of [...P.materialy, s.material]) m.addEventListener('dispose', () => zwolnione++);
  P.zwolnij();
  assert.equal(zwolnione, 5); assert.ok(!G.siatki.has(s) && !G.siatki.has(k));
});

test('na karcie: głębia wszystkich okrętów pierwsza i bez barwy, kadłuby bez zapisu głębi, bez drugiej budowy grafu', async () => {
  const A = atrapaGpu(), potoki = [];
  const pipeline = A.device.createRenderPipeline;
  A.device.createRenderPipeline = (d) => { const opis = { ...d, depthStencil: { ...d.depthStencil } }; potoki.push(opis); return Object.assign(pipeline(d), { opis }); };
  const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  await renderer.init();
  const B = renderer.backend, buduj = B.createNodeBuilder, rysuj = B.draw;
  let budowy = [], rysunki = [];
  B.createNodeBuilder = function (o, r) { budowy.push(o.name); return buduj.call(this, o, r); };
  B.draw = function (ro, info) { rysunki.push(ro); return rysuj.call(this, ro, info); };
  const z = zasoby(), d = dane(), okrety = [okret(z, d), okret(z, d)];
  const scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(60, 1.6, 1, 500);
  kamera.position.z = 60; scena.add(new THREE.DirectionalLight(), ...okrety.map((P) => P.grupa));
  okrety[0].grupa.matrix.makeTranslation(0, 0, 20);      // bliższy: bez przebiegu three rysowałby go pierwszy w całości
  const klatka = () => { budowy = []; rysunki = []; renderer.render(scena, kamera); return rysunki.filter((r) => [KADLUB, GLEBIA].includes(r.object.name)); };
  const stan = (r) => { const q = B.get(renderer._pipelines.getForRender(r)).pipeline.opis; return { zapis: q.depthStencil.depthWriteEnabled, test: q.depthStencil.depthCompare, barwa: q.fragment.targets[0].writeMask }; };
  try {
    assert.deepEqual(klatka().map((r) => r.object.name), [KADLUB, KADLUB]);
    z.glebiaGotowa = true;
    for (const P of okrety) P.ustawLod(900);
    const r = klatka();
    assert.deepEqual(r.map((x) => x.object.name), [GLEBIA, GLEBIA, KADLUB, KADLUB]);
    assert.deepEqual(stan(r[0]), { zapis: true, test: 'less-equal', barwa: 0 });
    assert.deepEqual(stan(r[2]), { zapis: false, test: 'less-equal', barwa: 15 });
    assert.deepEqual(budowy, [GLEBIA], 'jeden lekki graf głębi, kadłub z gotowego');
    for (const x of [r[0], r[2]]) assert.match(x.getNodeBuilderState().vertexShader, /@invariant @builtin\( position \) builtinClipSpace/);
    assert.doesNotMatch(r[2].getNodeBuilderState().fragmentShader, /@invariant/);
    const ile = potoki.length, wBiegu = [];
    for (const px of [10, 900, 10, 900]) { for (const P of okrety) P.ustawLod(px); klatka(); wBiegu.push(...budowy); }
    okrety.push(okret(z, d)); okrety[2].ustawLod(900); scena.add(okrety[2].grupa);
    assert.equal(klatka().length, 6);
    assert.deepEqual([wBiegu.concat(budowy), potoki.length - ile], [[], 0], 'przełączanie i okręt w biegu bez budowy i bez nowego pipeline’u');
    assert.deepEqual(A.zle, []);
  } finally { for (const P of okrety) P.zwolnij(); renderer.dispose(); }
});

test('okręt dochodzący w biegu bierze shader mapy cienia z gotowego: zero budów grafu', async () => {
  const { Core3D } = await import('../src/3d/core3d.js');
  const { SwiatOkretow3D } = await import('../src/3d/okretySzkielet/obrazOkretow.js');
  const A = atrapaGpu(), renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  renderer.shadowMap.enabled = true;
  await renderer.init();
  const B = renderer.backend, buduj = B.createNodeBuilder, dawny = Core3D.renderer;
  let budowy = 0;
  B.createNodeBuilder = function (o, r) { budowy++; return buduj.call(this, o, r); };
  const z = zasoby(), d = dane(), okrety = [], scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(60, 1.6, 1, 500);
  const slonce = new THREE.DirectionalLight(); slonce.castShadow = true; slonce.position.set(5, 5, 30);
  kamera.position.z = 60; scena.add(slonce);
  const dodaj = () => {
    const P = okret(z, d); okrety.push(P); P.wyslij(0, 1); P.ustawKule([], 0); scena.add(P.grupa);
    SwiatOkretow3D.prototype._wspolnyCien.call({ zasoby: z }, P.materialy);
  };
  const klatka = () => { budowy = 0; renderer._nodes.nodeFrame.update(); renderer.render(scena, kamera); return budowy; };
  Core3D.renderer = renderer;
  try {
    dodaj();
    assert.ok(klatka() >= 2, 'pierwszy okręt: kadłub i cień');
    dodaj();
    assert.equal(klatka(), 0);
  } finally { Core3D.renderer = dawny; for (const P of okrety) P.zwolnij(); renderer.dispose(); }
});
