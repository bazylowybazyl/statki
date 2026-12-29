// Grupy trójkątów: drabina nie gubi i nie dubluje trójkątów, a kernele (prawdziwy WGSL policzony w Node) wybierają z każdego domu dokładnie jeden poziom
// i nie wyrzucają niczego, co widać.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { MeshoptClusterizer as C, MeshoptDecoder as DE, MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer';
import { drabinaModelu, widokDrobnych } from '../src/3d/odsiew/drabinaModelu.js';
import { czytajGrupy, odciskModelu, zapiszGrupy } from '../src/3d/odsiew/plikGrup.js';
import { BLOK, KLASY, utworzGrupy, zlozPule } from '../src/3d/odsiew/grupy.js';
import { BRYLA_TN, slowaDalekiej, zrodloTn } from '../dema/budowa-miasta/grupyTn.js';
import { materialTn } from '../dema/budowa-miasta/materialTn.js';
import { wygnijPunkt } from '../src/game/cityPlan/giecieBudynkow.js';
import './helpers/bezKarty.mjs';
import { tlumacz } from './helpers/wgslNaJs.mjs';

await S.ready; await C.ready; await E.ready; await DE.ready;
/** Wieża z pięter: gęste walce i drobiazg na dachu, czyli osobne kawałki różnej wielkości. */
function model() {
  const cz = []; for (let i = 0; i < 9; i++) { const g = new THREE.CylinderGeometry(9, 9, 3, 96, 2); g.rotateX(Math.PI / 2); g.translate(0, 0, 1.5 + 3 * i); cz.push(g); }
  for (let i = 0; i < 60; i++) { const g = new THREE.BoxGeometry(0.2, 0.2, 0.6); g.translate(6 * Math.cos(i), 6 * Math.sin(i), 27.3); cz.push(g); }
  for (let i = 0; i < 4; i++) { const g = new THREE.PlaneGeometry(22, 24, 18, 18); g.rotateX(Math.PI / 2); g.translate(0, -11, 13); g.rotateZ(i * Math.PI / 2); cz.push(g); }      // płaskie ściany: grupa ma jedną normalną, więc działa stożek
  const pol = [], nor = [], indeks = []; for (const g of cz) { const o = pol.length / 3; pol.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const i of g.index.array) indeks.push(i + o); }
  return { pol: Float32Array.from(pol), nor: Float32Array.from(nor), indeks: Uint32Array.from(indeks) };
}
const M = model(), D = drabinaModelu({ S, C }, M);
const klucz = (I, t) => [I[3 * t], I[3 * t + 1], I[3 * t + 2]].join();      // także kolejność rogów

test('drabina: poziom 0 ma wszystkie trójkąty modelu, a odcinki błędu stykają się', () => {
  const p0 = D.grupy.filter((g) => g.blad === 0), T = new Set(); for (const g of p0) for (let t = g.od; t < g.od + g.ile; t++) T.add(klucz(D.indeks, t));
  assert.equal(p0.reduce((s, g) => s + g.ile, 0), M.indeks.length / 3); for (let t = 0; t < M.indeks.length / 3; t++) assert.ok(T.has(klucz(M.indeks, t)));
  assert.ok(D.poziomy.length >= 3, JSON.stringify(D.poziomy)); D.poziomy.forEach((q, i) => i && assert.equal(q.blad, D.poziomy[i - 1].rodzic));
  assert.ok(D.poziomy.at(-1).trojkaty < 0.4 * D.poziomy[0].trojkaty); assert.ok(D.grupy.every((g) => g.ile > 0 && g.ile <= 128));
  for (const g of D.grupy) for (let i = 3 * g.od; i < 3 * (g.od + g.ile); i++) { const v = 3 * D.indeks[i]; assert.ok(Math.hypot(M.pol[v] - g.kula[0], M.pol[v + 1] - g.kula[1], M.pol[v + 2] - g.kula[2]) <= g.kula[3] * 1.0001 + 1e-4, 'wierzchołek poza kulą grupy'); }
});

test('bryła daleka: prosta, tej samej wielkości i w średniej barwie ścian', () => {
  // Ściany w czerwone i niebieskie pasy, dach biały: średnia ścian ma zostać taka jak w modelu, a biel dachu nie może na nie spłynąć.
  const n = M.pol.length / 3, sr = new Float32Array(3 * n); for (let i = 0; i < n; i++) sr.set(M.nor[3 * i + 2] > 0.7 ? [1, 1, 1] : M.pol[3 * i + 2] % 2 < 1 ? [1, 0, 0] : [0, 0, 1], 3 * i);
  const d = drabinaModelu({ S, C }, { ...M, srednia: sr, srednich: 3 }, { daleka: 0.8 }), dal = d.poziomy.filter((q) => q.blad >= 0.8); assert.ok(dal.length >= 2 && dal.at(-1).trojkaty <= 12, `ostatni poziom to jedno pudło: ${JSON.stringify(d.poziomy)}`);
  let czerwone = 0, scian = 0; for (let t = 0; t < M.indeks.length; t += 3) { const v = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(M.pol, 3 * M.indeks[t + k])), P = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).length() / 2; if (Math.abs(M.nor[3 * M.indeks[t] + 2]) > 0.6) continue; scian += P; czerwone += P * (sr[3 * M.indeks[t]] + sr[3 * M.indeks[t + 1]] + sr[3 * M.indeks[t + 2]]) / 3; }
  const wzor = czerwone / scian; assert.equal(d.dodatki.sr.length, d.dodatki.pol.length); for (const q of d.dodatki.sr) assert.ok(q >= 0 && q <= 1.0001);
  for (const q of dal) {
    const I = []; for (const g of d.grupy) if (g.blad === q.blad) for (let i = 3 * g.od; i < 3 * (g.od + g.ile); i++) I.push(d.indeks[i] - n); assert.ok(I.every((i) => i >= 0 && i < d.dodatki.pol.length / 3), 'poziom daleki ma tylko własne wierzchołki');
    const p = d.dodatki.pol, zak = (k) => { const w = I.map((i) => p[3 * i + k]); return [Math.min(...w), Math.max(...w)]; }; for (const k of [0, 1]) { const [a, b] = zak(k); assert.ok(Math.abs(b - 11) < 2 * q.blad + 0.1 && Math.abs(a + 11) < 2 * q.blad + 0.1, `obrys ${a} ${b} przy błędzie ${q.blad}`); } assert.ok(Math.abs(zak(2)[1] - 27) < 2 * q.blad + 0.7);
    let pole = 0; const s = [0, 0, 0]; for (let t = 0; t < I.length; t += 3) { const v = (i, k) => p[3 * I[t + i] + k], a = [0, 1, 2].map((k) => v(1, k) - v(0, k)), b = [0, 1, 2].map((k) => v(2, k) - v(0, k)), N = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], P = Math.hypot(...N) / 2, c = 3 * I[t], z = N.reduce((x, w, k) => x + w * d.dodatki.nor[c + k], 0); assert.ok(z >= 0, 'ściana odwrócona względem swojej normalnej'); if (Math.abs(d.dodatki.nor[c + 2]) < 0.6) { pole += P; for (let k = 0; k < 3; k++) s[k] += P * d.dodatki.sr[c + k]; } }
    assert.ok(Math.abs(s[0] / pole - wzor) < 0.12 && Math.abs(s[2] / pole - 1 + wzor) < 0.12 && s[1] / pole < 0.05, `średnia ścian ${s.map((x) => (x / pole).toFixed(2))} przy ${q.blad}, w modelu ${wzor.toFixed(2)}`);
  }
});

test('plik grup wraca bez zmian', () => {
  const [z] = czytajGrupy(zapiszGrupy([{ nazwa: 'lod0', wierzcholki: M.pol.length / 3, ...D }], E).buffer, DE);
  assert.deepEqual([...z.indeks], [...D.indeks], 'rogi trójkątów w tej samej kolejności: z pierwszego karta bierze dane bez interpolacji');
});

// ── Kernele ──
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } }, renderer = new THREE.WebGPURenderer({ canvas }); renderer.hasFeature = () => false;
const [plik] = czytajGrupy(zapiszGrupy([{ nazwa: 'x', wierzcholki: M.pol.length / 3, ...D }], E).buffer, DE), ILE = 60;
const g = utworzGrupy({ nazwa: 'test', zrodla: [{ klucz: 'a', ...plik, slowa() {} }, { klucz: 'b', ...plik, slowa() {} }], bryla: BRYLA_TN, maxMiejsc: ILE }), W = g.widok('oko'), WS = g.widok('cień', { tylne: true });
const domy = Array.from({ length: ILE }, (_, i) => ({ x: 70 * (i % 10) - 300, y: 80 * Math.floor(i / 10) + 40, kat: i * 1.3, kappa: i % 3 === 0 ? 0.02 : 0, yF: -9, z: i % 4 }));
domy.forEach((d, i) => { g.rekordy.array.set([d.x, d.y, Math.cos(d.kat), Math.sin(d.kat), 0.5, 0, 1, d.z, d.kappa, d.yF, 0, 3], 12 * i); g.stoi.array.set([i, i % 2], 2 * i); }); g.ustawIle(ILE);

/** Liczy kernele na buforach puli. Zwraca wpisy [trójkąt, ile, miejsce]. */
function policz(g) {
  for (const k of g.kernele) {
    const b = renderer.backend.createNodeBuilder(k, renderer); b.build();
    // Bufory nie mają własnych nazw, więc łączy je kolejność: w kodzie i na liście wiązań jest ta sama.
    const O = { uniformy: {}, bufory: {}, tekstury: {} }, nazwy = [...b.computeShader.matchAll(/var<(?:storage[^>]*|uniform)> ((?:NodeBuffer_|nodeUniform)\d+) ?:/g)].map((m) => m[1]);      // nazwa z r183 albo z r188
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

test('druga pula dostaje własny materiał, a nie ten z buforami pierwszej', () => {
  const U = { uNoc: uniform(0), uZasilanie: uniform(1) }, a = materialTn(U, { zrodlo: zrodloTn(W) }), b = materialTn(U, { zrodlo: zrodloTn(W) }), c = materialTn(U, { zrodlo: zrodloTn(WS) });
  a.dispose(); assert.notEqual(materialTn(U, { zrodlo: zrodloTn(W) }), a);
  assert.notEqual(a, b); assert.notEqual(a, c); assert.equal(materialTn(U), materialTn(U), 'zwykły materiał dalej jest jeden');
});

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

test('miasto w przesuniętej i obróconej grupie (planeta) wybiera to samo, co na środku świata', () => {
  const miejsce = new THREE.Matrix4().compose(new THREE.Vector3(5300, -210, 880), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, -1.1, 0.4)), new THREE.Vector3(1, 1, 1));
  const kam = new THREE.PerspectiveCamera(45, 1.6, 0.5, 9000), slonce = new THREE.OrthographicCamera(-260, 260, 260, -260, 1, 3000); for (const k of [kam, slonce]) { k.up.set(0, 0, 1); k.coordinateSystem = THREE.WebGPUCoordinateSystem; k.updateProjectionMatrix(); }
  kam.position.set(-40, -60, 12); kam.lookAt(0, 200, 10); slonce.position.set(-500, 300, 700); slonce.lookAt(0, 200, 0); W.prog = 1; WS.prog = 1;
  for (const [w, k, wys] of [[W, kam, 1440], [WS, slonce, 2048]]) {
    k.updateMatrixWorld(); w.kamera(k, wys); const tu = policz(w).map(String).sort(); const daleko = k.clone(); daleko.coordinateSystem = k.coordinateSystem; daleko.applyMatrix4(miejsce); daleko.updateProjectionMatrix(); daleko.updateMatrixWorld(); w.kamera(daleko, wys, miejsce); const tam = policz(w).map(String).sort();
    assert.ok(tu.length > 50); const T = new Set(tu), rozne = tam.filter((q) => !T.has(q)).length + Math.abs(tam.length - tu.length); assert.ok(rozne <= 2, `${w.jaki}: różnych wpisów ${rozne} z ${tu.length}`);      // brzeg progu: zaokrąglenie float32
  }
});

test('cień: Słońce dostaje tył każdej ściany, która może rzucać cień', () => {
  const kam = new THREE.OrthographicCamera(-260, 260, 260, -260, 1, 3000); kam.up.set(0, 0, 1); kam.coordinateSystem = THREE.WebGPUCoordinateSystem; kam.position.set(-500, 300, 700); kam.lookAt(0, 200, 0); kam.updateProjectionMatrix(); kam.updateMatrixWorld();
  for (const prog of [0.02, 1, 3]) { WS.prog = prog; WS.kamera(kam, 2048); const ku = kam.getWorldDirection(new THREE.Vector3()).negate(), w = sprawdz(policz(WS), kam, () => prog * 520 / 2048, () => ku, -1); assert.ok(w.widocznych > 200, JSON.stringify(w)); }
});

test('początek grupy dalej niż 2^24 trójkątów zostaje dokładny', () => {
  // float32 gubi liczby nieparzyste od 2^24: jedno wielkie źródło z przodu przesuwa drugie za tę granicę. Indeks pierwszego jest tylko długością, bez pamięci.
  const ile = 2 ** 24 + 1, wielki = { klucz: 'w', wierzcholki: 0, grupy: new Float32Array(0), indeks: { length: 3 * ile }, slowa() {} };
  const g = (od, n) => [0, 0, 0, 1, 0, 0, 1, 1, 0, 1e9, od, n], maly = { klucz: 'm', wierzcholki: 3, grupy: Float32Array.from([...g(0, 5), ...g(5, 128 + 256)]), indeks: new Uint32Array(3 * 133), slowa() {} };
  const T = zlozPule([wielki, maly], 1), czytaj = (i) => { const w = T.grupy[12 * i + 11]; return { od: T.grupy[12 * i + 10] + Math.floor(w / 512) * 2 ** 20, ile: w & 255, ruch: (w >> 8) & 1 }; };
  assert.deepEqual([czytaj(0), czytaj(1)], [{ od: ile, ile: 5, ruch: 0 }, { od: ile + 5, ile: 128, ruch: 1 }]);
});

test('część ruchoma zostaje na liście, gdy jej kula ze spoczynku jest poza kadrem', () => {
  const n = M.pol.length / 3, ruchome = new Uint8Array(n); for (let i = 0; i < n; i++) ruchome[i] = M.pol[3 * i + 2] > 27 ? 1 : 0;      // drobiazg na dachu
  const R = drabinaModelu({ S, C }, { ...M, ruchome }), [p] = czytajGrupy(zapiszGrupy([{ nazwa: 'x', wierzcholki: n, ...R }], E).buffer, DE), h = utworzGrupy({ nazwa: 'ruch', zrodla: [{ klucz: 'a', ...p, slowa() {} }], bryla: BRYLA_TN, maxMiejsc: 1 }), V = h.widok('oko');
  h.rekordy.array.set([0, 0, 1, 0, 0.5, 0, 1, 0, 0, -9, 0, 3]); h.stoi.array.set([0, 0]); h.ustawIle(1);
  const kam = new THREE.PerspectiveCamera(45, 1.6, 0.5, 9000); kam.up.set(0, 0, 1); kam.coordinateSystem = THREE.WebGPUCoordinateSystem; kam.position.set(0, -100, 10); kam.lookAt(0, -900, 10); kam.updateProjectionMatrix(); kam.updateMatrixWorld(); V.kamera(kam, 1440);
  const oczekiwane = R.grupy.filter((q) => q.ruch).reduce((s, q) => s + q.ile, 0); assert.ok(oczekiwane > 100); assert.equal(policz(V).reduce((s, [, ile]) => s + ile, 0), oczekiwane, 'dom za plecami: same części ruchome');
});

test('uproszczenie nie zostawia samych listew, a plik pozna inny model', () => {
  // Ściany z drobnych kostek znikają przy małym błędzie, listwa ma mniejszy: bez ściany nie może zostać sama.
  const pol = [], nor = [], indeks = [], delikatne = []; const dodaj = (g, d) => { const o = pol.length / 3; pol.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const i of g.index.array) indeks.push(o + i); for (let i = 0; i < g.attributes.position.count; i++) delikatne.push(d); };
  for (let i = 0; i < 60; i++) dodaj(new THREE.BoxGeometry(0.3, 0.3, 0.3).translate(i, 0, 1), 0); for (let i = 0; i < 4; i++) dodaj(new THREE.BoxGeometry(60, 2, 2).translate(30, 0, 3 + 4 * i), 1);
  const m = { pol: Float32Array.from(pol), nor: Float32Array.from(nor), indeks: Uint32Array.from(indeks), delikatne: Uint8Array.from(delikatne) }, d = drabinaModelu({ S, C }, m);
  for (const q of d.poziomy) assert.ok(d.grupy.some((g) => g.blad === q.blad && Array.from({ length: 3 * g.ile }, (_, i) => d.indeks[3 * g.od + i]).some((v) => !m.delikatne[v])), `poziom ${q.blad}: same listwy`);
  const a = odciskModelu(M.pol), inny = M.pol.slice(); inny.copyWithin(0, 3, 6); assert.equal(a, odciskModelu(M.pol.slice())); assert.notEqual(a, odciskModelu(inny));
  assert.equal(czytajGrupy(zapiszGrupy([{ nazwa: 'x', wierzcholki: 1, odcisk: a, ...D }], E).buffer, DE)[0].odcisk, a);
});

test('dom wygięty po łuku: uproszczona ściana nie zakrywa listew ani ich nie odsłania', () => {
  // Prosta ściana w 40 pasach, a na niej wąskie listwy. Bez miary na wygiętym modelu ściana gubi pasy za darmo i po wygięciu tnie łuk cięciwą.
  const pol = [], nor = [], indeks = [], delikatne = [], dodaj = (g, d) => { const o = pol.length / 3; pol.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const i of g.index.array) indeks.push(o + i); for (let i = 0; i < g.attributes.position.count; i++) delikatne.push(d); };
  dodaj(new THREE.BoxGeometry(60, 16, 30, 40, 1, 1).translate(0, 0, 15), 0); for (let i = 1; i < 9; i++) dodaj(new THREE.BoxGeometry(60, 16.2, 0.4, 40, 1, 1).translate(0, 0, 3.3 * i), 1);
  const m = { pol: Float32Array.from(pol), nor: Float32Array.from(nor), indeks: Uint32Array.from(indeks), delikatne: Uint8Array.from(delikatne) }, krzywizna = 0.026, miara = m.pol.slice();
  for (let i = 0; i < miara.length; i += 3) miara.set(wygnijPunkt(m.pol[i], m.pol[i + 1], -krzywizna, -8), i);
  const najgorzej = (d) => { const b = widokDrobnych(miara, m.indeks, m.delikatne); return Math.max(...d.poziomy.slice(1).map((q) => { const I = []; for (const g of d.grupy) if (g.blad === q.blad) for (let i = 3 * g.od; i < 3 * (g.od + g.ile); i++) I.push(d.indeks[i]); return Math.abs(widokDrobnych(miara, I, m.delikatne) - b) / b; })); };
  const N = { delikatne: 0.05 }, dobra = drabinaModelu({ S, C }, { ...m, miara, krzywizna }, N), plaska = drabinaModelu({ S, C }, m, N);
  assert.ok(dobra.poziomy.length > 1 && dobra.poziomy.at(-1).trojkaty < 0.7 * dobra.poziomy[0].trojkaty, JSON.stringify(dobra.poziomy)); assert.ok(najgorzej(dobra) < 0.25, `zmiana widoku listew ${najgorzej(dobra)}`); assert.ok(najgorzej(plaska) > 0.4, `bez miary test nic nie sprawdza: ${najgorzej(plaska)}`);
});

test('szeroka blacha bez grubości nie znika, choć dla upraszczacza ma objętość zero', () => {
  // Zadaszenie 3 × 9 m wygięte w łuk: przód i tył w tym samym miejscu, jak w domach rozrywkowych. Błąd 0,2 m to pół piksela, więc ma jeszcze kilka pikseli szerokości.
  const pol = [], nor = [], indeks = [], dodaj = (g, tyl = false) => { const o = pol.length / 3, J = g.index.array; pol.push(...g.attributes.position.array); nor.push(...Array.from(g.attributes.normal.array, (x) => (tyl ? -x : x))); for (let t = 0; t < J.length; t += 3) indeks.push(o + J[t], o + J[t + (tyl ? 2 : 1)], o + J[t + (tyl ? 1 : 2)]); };
  dodaj(new THREE.BoxGeometry(60, 60, 20, 12, 12, 4).translate(0, 0, 10));
  for (let i = 0; i < 9; i++) { const g = new THREE.PlaneGeometry(3, 9.2, 9, 1), q = g.attributes.position; for (let v = 0; v < q.count; v++) q.setZ(v, 0.9 * (1 - (q.getX(v) / 1.5) ** 2)); g.computeVertexNormals(); g.translate(16 * (i % 3) - 16, 16 * Math.floor(i / 3) - 16, 23); dodaj(g); dodaj(g, true); }
  const m = { pol: Float32Array.from(pol), nor: Float32Array.from(nor), indeks: Uint32Array.from(indeks) }, gora = (d, q) => { let pole = 0; for (const g of d.grupy) if (g.blad === q.blad) for (let t = g.od; t < g.od + g.ile; t++) { const v = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(m.pol, 3 * d.indeks[3 * t + k])); if (v.every((p) => p.z > 22)) pole += Math.max(0, v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).z / 2); } return pole; };
  const razem = 9 * 3 * 9.2, blisko = (d) => d.poziomy.filter((x) => x.blad > 0 && x.blad <= 0.3); const d = drabinaModelu({ S, C }, m), bez = drabinaModelu({ S, C }, m, { szeroki: 1e9 });
  assert.ok(blisko(d).length > 0, JSON.stringify(d.poziomy)); for (const x of blisko(d)) assert.ok(gora(d, x) > 0.7 * razem, `błąd ${x.blad}: zostało ${gora(d, x)} z ${razem} m² blachy`);
  assert.ok(blisko(bez).some((x) => gora(bez, x) < 0.7 * razem), `bez zabezpieczenia blacha ma zniknąć, inaczej test nic nie sprawdza: ${blisko(bez).map((x) => gora(bez, x))}`);
});

test('pula oddaje pamięć strony dopiero po wysłaniu na kartę, a rekordów nie rusza', () => {
  const h = utworzGrupy({ nazwa: 'pamięć', zrodla: [{ klucz: 'a', ...plik, slowa() {} }], bryla: BRYLA_TN, maxMiejsc: 8 }), V = h.widok('oko'), naKarcie = new Set(), atrapa = { backend: { get: (a) => ({ buffer: naKarcie.has(a.name) ? {} : undefined }) } };
  const kod = (w) => { const b = renderer.backend.createNodeBuilder(w.kernele[3], renderer); b.build(); return b.computeShader.replace(/^.*flow -> .*$/gm, '').replace(/\d+/g, '#'); }, przed = kod(V), bajty = () => { const L = new Set(); for (const k of V.kernele) { const b = renderer.backend.createNodeBuilder(k, renderer); b.build(); for (const q of b.getBindings()) for (const w of q.bindings) if (!w.uniforms && !w.isUniformBuffer) L.add(w.nodeUniform.value); } return Object.fromEntries([...L].map((a) => [a.name, a])); }, B = bajty();
  assert.equal(h.oddajKopie(atrapa), 5, 'nic nie jest jeszcze na karcie'); assert.ok(B['pamięć: grupy'].array.length > 12); const ile = B['pamięć: grupy'].count;
  naKarcie.add('pamięć: grupy').add('pamięć: bloki').add('pamięć: egzemplarze').add('pamięć: co stoi'); assert.equal(h.oddajKopie(atrapa), 3); assert.ok(B['pamięć: grupy'].array.length <= 4 && B['pamięć: grupy'].count === ile);
  for (const n of ['wierzchołki', 'indeksy', 'źródła']) naKarcie.add(`pamięć: ${n}`); assert.equal(h.oddajKopie(atrapa), 0); assert.equal(h.oddajKopie(atrapa), 0);
  assert.equal(h.rekordy.array.length, 8 * 12); assert.equal(h.stoi.array.length, 16); assert.equal(kod(h.widok('później')), przed, 'widok zbudowany po oddaniu pamięci ma ten sam kernel');
});

test('osobny próg bryły dalekiej przesuwa tylko jej początek, a bez niego pula jest bez zmian', () => {
  const n = M.pol.length / 3, ruchome = new Uint8Array(n); for (let i = 0; i < n; i++) ruchome[i] = M.pol[3 * i + 2] > 27.2 ? 1 : 0; const d = drabinaModelu({ S, C }, { ...M, ruchome, srednia: new Float32Array(3 * n).fill(0.5), srednich: 3 }, { daleka: 0.8 });
  const [z] = czytajGrupy(zapiszGrupy([{ nazwa: 'x', wierzcholki: n, ...d }], E).buffer, DE), zr = [{ klucz: 'a', ...z, slowa() {} }], odcinki = (T) => { const o = new Map(); for (let b = 0; b < T.ileBlokow; b++) { if (T.bloki[8 * b + 7]) continue; const q = [T.bloki[8 * b + 4], T.bloki[8 * b + 5]]; for (let i = 0; i < T.bloki[8 * b + 6]; i++) assert.deepEqual([T.grupy[12 * (64 * b + i) + 8], T.grupy[12 * (64 * b + i) + 9]], q); o.set(q.join(), q); } return [...o.values()].sort((a, b) => a[0] - b[0]); };
  const zwykla = zlozPule(zr, 1), T = zlozPule(zr, 1, 0.3), A = odcinki(zwykla), B = odcinki(T), F = Math.fround(d.poziomy.find((q) => q.blad >= 0.8).blad), nr = A.findIndex((q) => q[0] === F); assert.ok(nr > 1 && nr < A.length - 1, JSON.stringify(A));
  assert.deepEqual(A.map((q) => q[0]), d.poziomy.map((q) => Math.fround(q.blad))); for (const L of [A, B]) { assert.equal(L[0][0], 0); L.forEach((q, i) => i && assert.equal(q[0], L[i - 1][1], 'odcinki błędu stykają się')); assert.ok(L.at(-1)[1] >= 1e8); }
  const g = Math.fround(F * 0.3), k = B.findIndex((q) => q[0] === g); assert.ok(k > 0); assert.equal(B[k][1], A[nr][1], 'pierwsza daleka kończy się tam, gdzie dotąd'); assert.deepEqual(B.slice(k + 1), A.slice(nr + 1), 'dalsze pudła bez zmian');
  const rusza = (T) => { let s = 0; for (let b = 0; b < T.ileBlokow; b++) if (T.bloki[8 * b + 7]) for (let i = 0; i < 64; i++) { const w = T.grupy[12 * (64 * b + i) + 11]; if (w & 256) s += w & 255; } return s; }; assert.ok(rusza(T) > 0); assert.equal(rusza(T), rusza(zwykla), 'ruchome części zostają');
});

test('szyby rysowane osobno: bryła daleka zna ich udział, a barwa ściany zostaje', () => {
  // Biurowiec 30 × 30 × 40 m, a tuż przed ścianami pasy szkła na połowie wysokości. Szkło nie wchodzi do poziomów.
  const pol = [], nor = [], dodaj = (g) => { const o = pol.length / 3; pol.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); return Array.from(g.index.array, (i) => o + i); };
  const mur = dodaj(new THREE.BoxGeometry(30, 30, 40, 6, 6, 8).translate(0, 0, 20)), szklo = []; for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) szklo.push(...dodaj(new THREE.PlaneGeometry(30, 2.5).rotateX(Math.PI / 2).translate(0, -15.1, 2.5 + 5 * i).rotateZ(k * Math.PI / 2)));
  const n = pol.length / 3, sr = new Float32Array(6 * n); for (let i = 0; i < n; i++) sr.set([0.8, 0.7, 0.6, 1, 0, 0], 6 * i);
  const m = { pol: Float32Array.from(pol), nor: Float32Array.from(nor), indeks: Uint32Array.from(mur), srednia: sr, srednich: 6, opisDalekiej: { pietro: 5, z0: 1.2, okno: 0.5, szyba: [0.1, 0.1, 0.1] } };
  const z = drabinaModelu({ S, C }, { ...m, osobno: Uint32Array.from(szklo) }).dodatki, bez = drabinaModelu({ S, C }, m).dodatki; assert.equal(z.sr.length, bez.sr.length); let scian = 0;
  for (let i = 0; i < z.sr.length / 6; i++) { for (let k = 0; k < 5; k++) assert.ok(Math.abs(z.sr[6 * i + k] - bez.sr[6 * i + k]) < 1e-6); assert.equal(bez.sr[6 * i + 5], 0); if (Math.abs(z.nor[3 * i + 2]) < 0.3) { scian++; assert.ok(Math.abs(z.sr[6 * i + 5] - 0.5) < 0.17, `udział szyb ${z.sr[6 * i + 5]}`); } }
  assert.ok(scian > 0); const okien = (dod) => { const D2 = { ile: dod.pol.length / 3, pol: dod.pol, nor: dod.nor, sr: dod.sr, srednich: 6, opis: m.opisDalekiej }, cel = new Uint32Array(16 * D2.ile), f = new Float32Array(cel.buffer); slowaDalekiej(D2)(cel, 0); let naj = 0; for (let i = 0; i < D2.ile; i++) naj = Math.max(naj, -1 - f[16 * i + 12]); return naj; };
  assert.equal(okien(bez), 0); assert.ok(okien(z) > 0.33, 'biurowiec z samych szyb świeci nocą także z daleka');
});

test('bryła daleka: numer lokalu niesie wysokość okna, udział biur i udział reklam', () => {
  const pakuj = (sr, biuro) => { const cel = new Uint32Array(16), f = new Float32Array(cel.buffer); slowaDalekiej({ ile: 1, pol: new Float32Array(3), nor: Float32Array.from([1, 0, 0]), sr: Float32Array.from(sr), srednich: 7, opis: { pietro: 3.4, z0: 0.9, okno: 0.55, szyba: [0.2, 0.3, 0.4], biuro } })(cel, 0); const id = f[7], n = Math.floor(id), rek = Math.floor(n / 16); return { okno: id - n, biuro: (n - 16 * rek) / 15, reklam: rek / 30, okien: -1 - f[12], tafla: [cel[10] >>> 8 & 255, cel[10] & 255, cel[10] >>> 24].map((x) => x / 255) }; };
  const a = pakuj([0.6, 0.5, 0.4, 1, 0.3, 0.2, 0], 1); assert.ok(Math.abs(a.okno - 0.55) < 1e-4 && a.biuro === 1 && Math.abs(a.reklam - 0.2) < 0.02 && Math.abs(a.okien - 0.3) < 1e-6); a.tafla.forEach((x, k) => assert.ok(Math.abs(x - [0.2, 0.3, 0.4][k]) < 0.003));
  const b = pakuj([0.6, 0.5, 0.4, 1, 0, 1, 0], 0); assert.ok(b.biuro === 0 && b.reklam === 0.5, 'udział reklam ma górną granicę i nie wchodzi w udział biur'); const c = pakuj([0.6, 0.5, 0.4, 1, 0, 0, 0.7], 1); assert.ok(Math.abs(c.okien - 0.7) < 1e-6 && c.tafla[2] > 0.95, 'szyby z wnętrzem liczą się do okien i odbijają niebo');
});
