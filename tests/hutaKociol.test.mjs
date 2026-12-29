// HUTA — KOCIOŁ, wzorzec wyglądu (`dema/ring-dzielnice/huta/kociol/`): bryła zewnętrzna, materiał strefy huty, napisy,
// egzemplarze (jeden graf — różne kotły), hak wysokości przy największym zbliżeniu.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { KOMORA } from '../dema/ring-dzielnice/huta/wytop/geometria.js';
import { NACZYNIE } from '../dema/ring-dzielnice/huta/formowanie/geometria.js';
import { Budowniczy } from '../dema/ring-dzielnice/huta/wytop/wyposazenie.js';
import { buildFormingStatic } from '../dema/ring-dzielnice/huta/formowanie/otoczenie.js';
import { KORONA, PRZYPORY, RODZ, U_OBW, buildVesselExterior, przyporaR, przyporyAz } from '../dema/ring-dzielnice/huta/kociol/bryla.js';
import { METAL_NAMES, NAPISY, cellUV } from '../dema/ring-dzielnice/huta/kociol/napisy.js';
import { KOMPLEKS } from '../dema/ring-dzielnice/huta/kompleks/uklad.js';
import { complexSolids, inConvex } from '../dema/ring-dzielnice/huta/kompleks/kolizje.js';

const DEG = Math.PI / 180;

test('kocioł/bryła: buduje się bez NaN, stałe punkty naczynia zostają, wszystko w obrysie kolizji „kocioł z pomostem”', () => {
  const B = buildVesselExterior({ bayInlet: true });
  assert.ok(B.n > 60000 && B.n < B.cap, `wierzchołków ${B.n}`);
  assert.equal(B.n % 3, 0);
  for (let i = 0; i < B.n * 3; i++) assert.ok(Number.isFinite(B.pos[i]) && Number.isFinite(B.nor[i]) && Number.isFinite(B.uv[i]), `NaN w wierzchołku ${Math.floor(i / 3)}`);
  // normalne jednostkowe, rodzaje ze słownika
  const kinds = new Set(Object.values(RODZ));
  for (let i = 0; i < B.n; i++) {
    const l = Math.hypot(B.nor[i * 3], B.nor[i * 3 + 1], B.nor[i * 3 + 2]);
    assert.ok(Math.abs(l - 1) < 1e-3, `normalna ${i}: ${l}`);
    assert.ok(kinds.has(B.kk[i * 2]), `rodzaj ${B.kk[i * 2]}`);
  }
  // obrys kolizji (układ kompleksu = komora + XC, ZC): wszystko od pasa lotu w górę leży w wielokącie kotła z pomostem;
  // pas lotu K-7 40…250 ↔ komora y −436…−226 (płaszczyzna gry K-7 116 = pierścień podpór y −360)
  const solid = complexSolids().find((s) => s.part === 'kociol');
  let far = 0;
  let top = -Infinity;
  for (let i = 0; i < B.n; i++) {
    const x = B.pos[i * 3]; const y = B.pos[i * 3 + 1]; const z = B.pos[i * 3 + 2];
    if (y > top) top = y;
    if (y < -436) continue;
    if (!inConvex(solid.points, x + KOMPLEKS.XC, z + KOMPLEKS.ZC, 0.5)) far++;
  }
  assert.equal(far, 0, 'wierzchołki poza bryłą kolizji');
  // wierzch korony zostaje na płaszczyźnie wierzchu naczynia (nakładki, lampy i maszty wystają najwyżej o wysokość masztu)
  assert.ok(top <= NACZYNIE.flange.y1 + 110, `najwyższy punkt ${top}`);
  // płaszcz na promieniu naczynia: są wierzchołki dokładnie na r 575 w pasie walca i żaden element płaszcza poniżej leja
  let onShell = 0;
  for (let i = 0; i < B.n; i++) {
    const y = B.pos[i * 3 + 1];
    if (y > -300 && y < 300 && Math.abs(Math.hypot(B.pos[i * 3], B.pos[i * 3 + 2]) - NACZYNIE.profile[2][0]) < 1e-3) onShell++;
  }
  assert.ok(onShell > 2000, `wierzchołków na płaszczu ${onShell}`);
  // pudła cienia: nad pomostem, w jego obrysie
  const D = KOMORA.deck;
  assert.ok(B.shadowBoxes.length >= 3 && B.shadowBoxes.length <= 8);
  for (const b of B.shadowBoxes) assert.ok(b[0] >= D.x0 && b[2] <= D.x1 && b[1] >= D.z0 && b[3] <= D.z1 && b[4] > 400, JSON.stringify(b));
});

test('kocioł/bryła: przypory nad nogami, bez pola zatoki; korona — 16 płyt, nakładki poza zatoką; obwód u dzieli się bez reszty', () => {
  const az = przyporyAz();
  for (const leg of NACZYNIE.legs.az) assert.ok(az.includes(leg), `przypora nad nogą ${leg}°`);
  assert.equal(az.length, PRZYPORY.n - PRZYPORY.skip.length);
  // zatoka taśmy na płaszczu: żadna przypora w jej oknie
  const R = NACZYNIE.profile[2][0];
  for (const a of az) {
    const x = Math.cos(a * DEG) * R; const z = Math.sin(a * DEG) * R;
    const inBay = x < 0 && z > KOMORA.bay.z0 - 30 && z < KOMORA.bay.z1 + 30;
    assert.ok(!inBay, `przypora ${a}° w zatoce`);
  }
  // krawędź przypory: między płaszczem a obrysem kolizji, ciągła
  for (let y = -320; y <= 354; y += 2) {
    const r = przyporaR(y);
    assert.ok(r > R + 20 && r <= NACZYNIE.ring.r1, `r(${y}) = ${r}`);
    assert.ok(Math.abs(przyporaR(y + 2 > 354 ? y : y + 2) - r) < 3);
  }
  for (const n of [16, 18, 36]) assert.equal(U_OBW % n, 0);
  assert.equal(KORONA.plates, 16);
  // nakładki pominięte tam, gdzie wchodzi wykop zatoki
  for (let k = 0; k < KORONA.plates; k++) {
    const a = k * 22.5;
    const z0 = Math.sin((a - KORONA.capHalf) * DEG) * KORONA.cap0;
    const z1 = Math.sin((a + KORONA.capHalf) * DEG) * KORONA.cap0;
    const left = Math.cos(a * DEG) < 0;
    const hits = left && Math.max(z0, z1) > KOMORA.bay.z0 + 1 && Math.min(z0, z1) < KOMORA.bay.z1 - 1;
    if (hits && a !== 180) assert.ok(KORONA.capSkip.includes(a), `nakładka ${a}° wchodzi w zatokę`);
  }
});

test('kocioł/napisy: komórki w atlasie bez nakładania, cyfry w rzędzie o równym kroku, metale w kolumnie', () => {
  const cells = Object.values(NAPISY.cells);
  for (const c of cells) assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= NAPISY.W && c.y + c.h <= NAPISY.H, c.id);
  for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) {
    const a = cells[i]; const b = cells[j];
    const sep = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    assert.ok(sep, `komórki ${a.id} i ${b.id} nachodzą`);
  }
  for (let d = 0; d < 10; d++) {
    const u = cellUV(`d${d}`);
    assert.ok(Math.abs(u[0] - cellUV('d0')[0] - d * NAPISY.digitStep) < 1e-9);
    assert.equal(u[1], cellUV('d0')[1]);
  }
  METAL_NAMES.forEach((name, i) => {
    const u = cellUV(`metal${i}`);
    assert.ok(Math.abs(u[1] - cellUV('metal0')[1] - i * NAPISY.metalStep) < 1e-9);
    assert.equal(NAPISY.cells[`metal${i}`].text, name);
  });
  assert.deepEqual(METAL_NAMES, ['STAL', 'MIEDŹ', 'GLIN']);
});

test('kocioł/materiał: buduje się w Node (WGSL bez NaN), dwa egzemplarze = ten sam materiał i ten sam kod, wartości w uniformach obiektu', async () => {
  const THREE = await import('three/webgpu');
  const { KociolObraz } = await import('../dema/ring-dzielnice/huta/kociol/obraz.js');
  const { vesselStateOf } = await import('../dema/ring-dzielnice/huta/kociol/materialTSL.js');
  const { createLineLightUniforms } = await import('../dema/ring-dzielnice/huta/formowanie/swiatloLinii.js');
  const { createWytopUniforms } = await import('../dema/ring-dzielnice/huta/wytop/wspolneTSL.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const build = (mesh) => {
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = mesh.material;
    b.scene = new THREE.Scene();
    b.camera = new THREE.PerspectiveCamera();
    b.context.material = mesh.material;
    b.build();
    return { vertex: b.vertexShader, fragment: b.fragmentShader };
  };
  const root = new THREE.Group();
  const line = { U: createWytopUniforms(), LU: createLineLightUniforms() };
  const a = new KociolObraz({ root, numer: 1, metal: 0, line });
  const b = new KociolObraz({ root, numer: 2, metal: 1, line, offset: [0, 0, 1450] });
  const c = new KociolObraz({ root, numer: 3, metal: 2, line, offset: [0, 0, -1450] });
  assert.equal(a.material, b.material);
  assert.equal(a.mesh.geometry, c.mesh.geometry);
  const w = build(a.mesh);
  assert.ok(w.vertex.length > 500 && w.fragment.length > 5000);
  assert.ok(!/NaN|undefined/.test(w.vertex + w.fragment));
  assert.ok(!/dpdx|dpdy|fwidth/.test(w.fragment), 'bez jawnych pochodnych ekranu');
  assert.equal(build(b.mesh).fragment, w.fragment, 'drugi egzemplarz — ten sam kod');
  assert.equal(build(c.mesh).vertex, w.vertex);
  // egzemplarze różnią się tylko stanem w userData (uniformy obiektu)
  assert.notEqual(vesselStateOf(a.mesh), vesselStateOf(b.mesh));
  assert.equal(vesselStateOf(a.mesh).egz.x, 1);
  assert.equal(vesselStateOf(b.mesh).egz.y, 1);
  assert.equal(vesselStateOf(c.mesh).egz.x, 3);
  assert.equal(vesselStateOf(c.mesh).przes.z, -1450);
  b.frame({ cam: [10, 2000, -30], pxK: 2283, time: 3, belt: 1, heat: 0.5, grav: 0, zeroG: 1, light: [1, 0.3, 0.06, 0.8], ballY: -40, ballR: 240, wallHeat: 0.3, throatHeat: 0.1 });
  assert.equal(vesselStateOf(b.mesh).stan.w, 1);
  assert.equal(vesselStateOf(a.mesh).stan.w, 0, 'stan drugiego kotła nie zmienia pierwszego');
  // siatka dziecka bez własnego stanu bierze stan przodka; obiekt spoza kotła — stan domyślny (zera)
  const child = new THREE.Object3D();
  a.mesh.add(child);
  assert.equal(vesselStateOf(child), vesselStateOf(a.mesh));
  assert.equal(vesselStateOf(new THREE.Object3D()).egz.x, 0);
  // inny obraz linii (nowy montaż) = nowy graf na tej samej geometrii
  const d = new KociolObraz({ root, numer: 1, line: { U: createWytopUniforms(), LU: createLineLightUniforms() } });
  assert.notEqual(d.material, a.material);
  assert.equal(d.mesh.geometry, a.mesh.geometry);
});

test('kocioł/pomost baterii (K2-W): na szwach pomostów jedna linia bez podwójnej barierki; atrybuty i materiał wspólne, 1 rysunek na kocioł; pojedynczy kocioł bez zmian', async () => {
  const THREE = await import('three/webgpu');
  const { KociolObraz } = await import('../dema/ring-dzielnice/huta/kociol/obraz.js');
  const { createLineLightUniforms } = await import('../dema/ring-dzielnice/huta/formowanie/swiatloLinii.js');
  const { createWytopUniforms } = await import('../dema/ring-dzielnice/huta/wytop/wspolneTSL.js');
  const { KOTLY } = await import('../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js');
  const root = new THREE.Group();
  // pojedynczy kocioł (strony z jednym kotłem): geometria wspólna, wszystkie barierki, pełny przedział
  const solo = new KociolObraz({ root, numer: 1 });
  const G0 = solo.mesh.geometry;
  const n = G0.getAttribute('position').count;
  assert.deepEqual(solo.szew, { z0: false, z1: false });
  assert.ok(G0.drawRange.start === 0 && G0.drawRange.count === Infinity, 'pojedynczy kocioł: geometria jak dotąd (pełny przedział)');
  assert.equal(solo.drawnRails().length, 6);
  // bateria: trzy kotły jednej linii, rozstaw = szerokość pomostu
  const line = { U: createWytopUniforms(), LU: createLineLightUniforms() };
  const K = KOTLY.map((k) => new KociolObraz({ root, numer: k.numer, metal: k.metalIdx, line, offset: [k.dx, 0, k.dz] }));
  assert.deepEqual(K.map((k) => k.szew), [{ z0: false, z1: true }, { z0: true, z1: true }, { z0: true, z1: false }], 'szwy: K-N z1, K-S obie, K-P z0');
  for (const k of K) {
    assert.equal(k.material, K[0].material, 'jeden materiał');
    assert.equal(k.meshes.length, 1, '1 rysunek na kocioł');
    assert.equal(k.mesh.geometry.groups.length, 0, 'bez grup (jeden rysunek)');
    for (const name of ['position', 'aN', 'aC', 'aK', 'aU', 'aD']) assert.equal(k.mesh.geometry.getAttribute(name), K[0].mesh.geometry.getAttribute(name), `${name}: atrybut wspólny`);
    // przedział rysunku = wszystkie wierzchołki bez barierek szwu
    const drop = (k.szew.z0 ? k.drawnRails.call({ ...k, szew: { z0: false, z1: false } }).find((r) => r.edge === 'z0').verts : 0)
      + (k.szew.z1 ? k.drawnRails.call({ ...k, szew: { z0: false, z1: false } }).find((r) => r.edge === 'z1').verts : 0);
    assert.equal(k.mesh.geometry.drawRange.count, n - drop, 'przedział bez barierek szwu');
  }
  // wierzchołki rysowane: ten sam zbiór co geometria wspólna bez barierek szwu (kolejność inna, dane te same)
  {
    const key = (P, i) => `${P[i * 3].toFixed(2)},${P[i * 3 + 1].toFixed(2)},${P[i * 3 + 2].toFixed(2)}`;
    const Ps = K[1].mesh.geometry.getAttribute('position').array;
    const P0 = G0.getAttribute('position').array;
    const cnt = new Map();
    for (let i = 0; i < n; i++) cnt.set(key(P0, i), (cnt.get(key(P0, i)) || 0) + 1);
    for (let i = 0; i < n; i++) cnt.set(key(Ps, i), (cnt.get(key(Ps, i)) || 0) - 1);
    assert.ok([...cnt.values()].every((v) => v === 0), 'geometria ze szwem = permutacja geometrii wspólnej');
  }
  // NA SZWACH: żadne dwie barierki (z kotłów sąsiednich) bliżej niż grubość barierki + luz
  const GRUB = 2 * 2.6;
  const LUZ = 20;
  const world = K.flatMap((k, i) => k.drawnRails().map((r) => ({ i, edge: r.edge, x0: Math.min(r.a[0], r.b[0]) + KOTLY[i].x, x1: Math.max(r.a[0], r.b[0]) + KOTLY[i].x, z0: Math.min(r.a[1], r.b[1]) + KOTLY[i].z, z1: Math.max(r.a[1], r.b[1]) + KOTLY[i].z })));
  let pairs = 0;
  for (const a of world) for (const b of world) {
    if (a.i >= b.i) continue;
    const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
    const oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
    // barierki równoległe nachodzące w x (wzdłuż szwu) — odstęp w z
    if (a.z0 === a.z1 && b.z0 === b.z1 && ox > 0) { pairs++; assert.ok(Math.abs(a.z0 - b.z0) >= GRUB + LUZ, `barierki ${a.edge} kotła ${a.i} i ${b.edge} kotła ${b.i} ${Math.abs(a.z0 - b.z0).toFixed(1)} j. od siebie`); }
    void oz;
  }
  assert.ok(pairs > 0, 'para barierek wzdłuż osi (krawędzie z0 / z1 kotłów) sprawdzona');
  // szew przejezdny: między pomostami K-N | K-S | K-P nie ma barierki w poprzek (krawędzie x biegną przez szew)
  for (const zs of [KOTLY[0].z + 900, KOTLY[1].z + 900]) assert.ok(!world.some((r) => r.z0 === r.z1 && Math.abs(r.z0 - zs) < 50), `szew v ${zs}: bez barierki`);
  // `szew: false` — kocioł baterii z barierkami jak dotąd
  const off = new KociolObraz({ root, numer: 2, line, offset: [KOTLY[1].dx, 0, KOTLY[1].dz + 2 * 1800], szew: false });
  assert.equal(off.mesh.geometry, G0);
});

test('kocioł/makieta: `vessel: false` zdejmuje z siatki otoczenia naczynie, nośną, skrzynię zatoki i pomost; domyślnie zostają', () => {
  const full = new Budowniczy(340000);
  buildFormingStatic(full, { bayInlet: true });
  const bare = new Budowniczy(340000);
  buildFormingStatic(bare, { bayInlet: true, vessel: false });
  assert.ok(full.n - bare.n > 20000, `różnica ${full.n - bare.n}`);
  // bez makiety nie ma wierzchołków płaszcza naczynia (r 575 w pasie walca)
  let shell = 0;
  for (let i = 0; i < bare.n; i++) {
    const y = bare.pos[i * 3 + 1];
    if (y > -200 && y < 300 && Math.abs(Math.hypot(bare.pos[i * 3], bare.pos[i * 3 + 2]) - NACZYNIE.profile[2][0]) < 1e-3) shell++;
  }
  assert.equal(shell, 0);
});

test('kocioł/wysokości: hak ściska także wierzchołki, które w 1:1 leżą za kamerą (zoom 3,2 — wierzch kotła 760 j., kamera 714 j.)', async () => {
  const THREE = await import('three/webgpu');
  const { installHeightHook, gameCamHeight, GAME_CAM } = await import('../dema/ring-dzielnice/huta/kompleks/wysokosci.js');
  const { KociolObraz } = await import('../dema/ring-dzielnice/huta/kociol/obraz.js');
  assert.ok(gameCamHeight(1440, GAME_CAM.zoomMax) < KOMPLEKS.LIFT, 'przy największym zbliżeniu kamera stoi niżej niż wierzch kotła w 1:1');
  installHeightHook();
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const k = new KociolObraz({ root: new THREE.Group(), numer: 1 });
  const b = renderer.backend.createNodeBuilder(k.mesh, renderer);
  b.material = k.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = k.material;
  b.build();
  const v = b.vertexShader;
  assert.ok(v.includes('hutaClip'), 'hak wysokości w etapie wierzchołków');
  assert.ok(/abs\(\s*hutaClip\.w\s*\)/.test(v), 'warunek na |w| — wierzchołek za kamerą też jest ściskany');
  assert.ok(!/\(\s*hutaClip\.w\s*>/.test(v), 'bez warunku w > 0');
});
