// Grupy trójkątów: drabina nie gubi i nie dubluje trójkątów, a kernele (prawdziwy WGSL policzony w Node) wybierają z każdego domu dokładnie jeden poziom
// i nie wyrzucają niczego, co widać.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { MeshoptClusterizer as C, MeshoptSimplifier as S } from 'meshoptimizer';
import { drabinaModelu } from '../src/3d/odsiew/drabinaModelu.js';
import { czytajGrupy, zapiszGrupy } from '../src/3d/odsiew/plikGrup.js';
import { BLOK, KLASY, utworzGrupy } from '../src/3d/odsiew/grupy.js';
import { BRYLA_TN, zrodloTn } from '../dema/budowa-miasta/grupyTn.js';
import { wygnijPunkt } from '../src/game/cityPlan/giecieBudynkow.js';
import { tlumacz } from './helpers/wgslNaJs.mjs';

await S.ready; await C.ready;
/** Wieża z pięter: gęste walce i drobiazg na dachu, czyli osobne kawałki różnej wielkości. */
function model() {
  const cz = []; for (let i = 0; i < 9; i++) { const g = new THREE.CylinderGeometry(9, 9, 3, 96, 2); g.rotateX(Math.PI / 2); g.translate(0, 0, 1.5 + 3 * i); cz.push(g); }
  for (let i = 0; i < 60; i++) { const g = new THREE.BoxGeometry(0.2, 0.2, 0.6); g.translate(6 * Math.cos(i), 6 * Math.sin(i), 27.3); cz.push(g); }
  for (let i = 0; i < 4; i++) { const g = new THREE.PlaneGeometry(22, 24, 18, 18); g.rotateX(Math.PI / 2); g.translate(0, -11, 13); g.rotateZ(i * Math.PI / 2); cz.push(g); }      // płaskie ściany: grupa ma jedną normalną, więc działa stożek
  const pol = [], nor = [], indeks = []; for (const g of cz) { const o = pol.length / 3; pol.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const i of g.index.array) indeks.push(i + o); }
  return { pol: Float32Array.from(pol), nor: Float32Array.from(nor), indeks: Uint32Array.from(indeks) };
}
const M = model(), D = drabinaModelu({ S, C }, M);
const klucz = (I, t) => [I[3 * t], I[3 * t + 1], I[3 * t + 2]].sort((a, b) => a - b).join();

test('drabina: poziom 0 ma wszystkie trójkąty modelu, a odcinki błędu stykają się', () => {
  const p0 = D.grupy.filter((g) => g.blad === 0), T = new Set(); for (const g of p0) for (let t = g.od; t < g.od + g.ile; t++) T.add(klucz(D.indeks, t));
  assert.equal(p0.reduce((s, g) => s + g.ile, 0), M.indeks.length / 3); for (let t = 0; t < M.indeks.length / 3; t++) assert.ok(T.has(klucz(M.indeks, t)));
  assert.ok(D.poziomy.length >= 3, JSON.stringify(D.poziomy)); D.poziomy.forEach((q, i) => i && assert.equal(q.blad, D.poziomy[i - 1].rodzic));
  assert.ok(D.poziomy.at(-1).trojkaty < 0.4 * D.poziomy[0].trojkaty); assert.ok(D.grupy.every((g) => g.ile > 0 && g.ile <= 128));
  for (const g of D.grupy) for (let i = 3 * g.od; i < 3 * (g.od + g.ile); i++) { const v = 3 * D.indeks[i]; assert.ok(Math.hypot(M.pol[v] - g.kula[0], M.pol[v + 1] - g.kula[1], M.pol[v + 2] - g.kula[2]) <= g.kula[3] * 1.0001 + 1e-4, 'wierzchołek poza kulą grupy'); }
});

test('plik grup wraca bez zmian', () => {
  const [z] = czytajGrupy(zapiszGrupy([{ nazwa: 'lod0', wierzcholki: M.pol.length / 3, ...D }]).buffer);
  assert.deepEqual([...z.indeks], [...D.indeks]); assert.equal(z.grupy.length / 12, D.grupy.length); assert.equal(z.grupy[11], D.grupy[0].ile); assert.equal(z.wierzcholki, M.pol.length / 3);
});

// ── Kernele ──
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } }, renderer = new THREE.WebGPURenderer({ canvas }); renderer.hasFeature = () => false;
const [plik] = czytajGrupy(zapiszGrupy([{ nazwa: 'x', wierzcholki: M.pol.length / 3, ...D }]).buffer), ILE = 60;
const g = utworzGrupy({ nazwa: 'test', zrodla: [{ klucz: 'a', ...plik, slowa() {} }, { klucz: 'b', ...plik, slowa() {} }], bryla: BRYLA_TN, maxMiejsc: ILE }), W = g.widok('oko'), WS = g.widok('cień', { tylne: true });
const domy = Array.from({ length: ILE }, (_, i) => ({ x: 70 * (i % 10) - 300, y: 80 * Math.floor(i / 10) + 40, kat: i * 1.3, kappa: i % 3 === 0 ? 0.02 : 0, yF: -9, z: i % 4 }));
domy.forEach((d, i) => { g.rekordy.array.set([d.x, d.y, Math.cos(d.kat), Math.sin(d.kat), 0.5, 0, 1, d.z, d.kappa, d.yF, 0, 3], 12 * i); g.stoi.array.set([i, i % 2], 2 * i); }); g.ustawIle(ILE);

/** Liczy kernele na buforach puli. Zwraca wpisy [trójkąt, ile, miejsce]. */
function policz(g) {
  for (const k of g.kernele) {
    const b = renderer.backend.createNodeBuilder(k, renderer); b.build();
    // Bufory nie mają własnych nazw, więc łączy je kolejność: w kodzie i na liście wiązań jest ta sama.
    const O = { uniformy: {}, bufory: {}, tekstury: {} }, nazwy = [...b.computeShader.matchAll(/var<(?:storage[^>]*|uniform)> (NodeBuffer_\d+)/g)].map((m) => m[1]);
    for (const grupa of b.getBindings()) for (const w of grupa.bindings) {
      if (w.uniforms) for (const u of w.uniforms) Object.defineProperty(O.uniformy, u.name, { get: () => u.getValue(), enumerable: true });
      else { const v = w.nodeUniform.value; O.bufory[nazwy.shift()] = w.isUniformBuffer ? Float32Array.from(g.plany().flatMap((q) => [q.x, q.y, q.z, q.w])) : v.array; }
    }
    assert.equal(nazwy.length, 0);
    const biegnij = tlumacz(b.computeShader); if (/egzemplarze/.test(k.name)) for (let i = 0; i < 64 * k.count[0]; i++) biegnij(i, O); else if (/: grupy/.test(k.name)) for (let w = 0; w < g.rozkazBlokow.array[0]; w++) for (let i = 0; i < BLOK; i++) biegnij(w * BLOK + i, O, w, i); else biegnij(0, O);
  }
  const wy = []; let baza = 0; const para = g.geometriaPary(); KLASY.forEach(([, n], k) => { const ile = g.rozkaz.array[4 * k + 1]; for (let i = 0; i < ile; i++) { const a = para[2 * (baza + i)]; wy.push([a & 2 ** 25 - 1, (a >>> 25) + 1, para[2 * (baza + i) + 1]]); } baza += n; });
  return wy;
}
const naSwiat = (d, p) => { const [x, y] = d.kappa ? wygnijPunkt(p[0], p[1], d.kappa, d.yF) : p, c = Math.cos(d.kat), s = Math.sin(d.kat); return new THREE.Vector3(x * c - y * s + d.x, x * s + y * c + d.y, p[2] + d.z); };

test('wierzchołek bierze z puli najwyżej osiem buforów', () => {
  const m = new THREE.MeshBasicNodeMaterial(), w = zrodloTn(W); m.positionNode = w.wierzcholek('position').add(w.wierzcholek('iBmA').xyz); m.colorNode = w.piksel('color');
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(W.geometria, m), renderer); b.material = b.context.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.build();
  const ile = (b.vertexShader.match(/var<storage/g) || []).length; assert.ok(ile > 0 && ile <= 4, `buforów ${ile}`);
});

/** Sprawdza wpisy widoku: jeden poziom na dom, nic dwa razy i każdy widoczny trójkąt na liście. `tDomu(d)` — błąd dopuszczalny, `kuOku(A)` — kierunek od ściany do patrzącego. */
function sprawdz(wpisy, kam, tDomu, kuOku, strona) {
  const PV = new THREE.Matrix4().multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse), wgDomu = new Map(), ntr = plik.indeks.length / 3; let widocznych = 0; assert.ok(wpisy.length > 0);
  for (const [t, ile, dom] of wpisy) for (let i = 0; i < ile; i++) { const s = wgDomu.get(dom) ?? wgDomu.set(dom, new Set()).get(dom), tt = t + i - (dom % 2 ? ntr : 0); assert.ok(tt >= 0 && tt < ntr, 'trójkąt cudzego źródła'); assert.ok(!s.has(tt), 'trójkąt dwa razy'); s.add(tt); }
  domy.forEach((d, nr) => {
    const t = tDomu(d), mam = wgDomu.get(nr) ?? new Set(), poziomy = new Set();
    D.grupy.forEach((q) => { for (let i = q.od; i < q.od + q.ile; i++) if (mam.has(i)) poziomy.add(q.blad); }); assert.ok(poziomy.size <= 1, `dom ${nr}: poziomy ${[...poziomy]}`);
    const l = D.poziomy.find((q) => q.blad <= t && t < q.rodzic); if (poziomy.size && !poziomy.has(l.blad)) return;      // sam brzeg progu: kula po gięciu jest większa
    for (const q of D.grupy) if (q.blad === l.blad) for (let i = q.od; i < q.od + q.ile; i++) {
      const [A, B, E] = [0, 1, 2].map((k) => { const v = 3 * D.indeks[3 * i + k]; return naSwiat(d, [M.pol[v], M.pol[v + 1], M.pol[v + 2]]); }), n = B.clone().sub(A).cross(E.clone().sub(A));
      if (n.length() < 1e-9 || strona * n.dot(kuOku(A)) <= 1e-3 * n.length()) continue;
      if ([A, B, E].some((p) => { const w = p.clone().applyMatrix4(PV); return Math.abs(w.x) < 0.999 && Math.abs(w.y) < 0.999 && w.z > 0 && w.z < 1; })) { widocznych++; assert.ok(mam.has(i), `dom ${nr}, trójkąt ${i}, poziom ${q.blad}: widać go, a nie ma go na liście`); }
    }
  });
  return { widocznych, narysowanych: [...wgDomu.values()].reduce((s, q) => s + q.size, 0) };
}

test('oko: jeden poziom na dom, nic widocznego nie znika, a odsiew coś daje', () => {
  const kam = new THREE.PerspectiveCamera(45, 1.6, 0.5, 9000); kam.up.set(0, 0, 1); kam.coordinateSystem = THREE.WebGPUCoordinateSystem;
  for (const [oko, cel, prog] of [[[-40, -60, 12], [0, 200, 10], 1], [[-300, 300, 150], [0, 100, 0], 1], [[20, 100, 30], [60, 100, 28], 4], [[-40, -60, 12], [0, 200, 10], 0.02]]) {      // ostatni: wszędzie pełny model, więc całe grupy płaskich ścian
    kam.position.set(...oko); kam.lookAt(...cel); kam.updateProjectionMatrix(); kam.updateMatrixWorld(); W.prog = prog; W.kamera(kam, 1440);
    const naM = prog * 2 * Math.tan(45 * Math.PI / 360) / 1440, kula = g.opis.get('a').kula, w = sprawdz(policz(W), kam, (d) => naM * Math.max(kam.near, naSwiat(d, kula).distanceTo(kam.position) - kula[3]), (A) => kam.position.clone().sub(A), 1);
    assert.ok(w.widocznych > 200 && w.narysowanych < 0.75 * ILE * M.indeks.length / 3, JSON.stringify(w));
  }
});

test('cień: Słońce dostaje tył każdej ściany, która może rzucać cień', () => {
  const kam = new THREE.OrthographicCamera(-260, 260, 260, -260, 1, 3000); kam.up.set(0, 0, 1); kam.coordinateSystem = THREE.WebGPUCoordinateSystem; kam.position.set(-500, 300, 700); kam.lookAt(0, 200, 0); kam.updateProjectionMatrix(); kam.updateMatrixWorld();
  for (const prog of [0.02, 1, 3]) { WS.prog = prog; WS.kamera(kam, 2048); const ku = kam.getWorldDirection(new THREE.Vector3()).negate(), w = sprawdz(policz(WS), kam, () => prog * 520 / 2048, () => ku, -1); assert.ok(w.widocznych > 200, JSON.stringify(w)); }
});
