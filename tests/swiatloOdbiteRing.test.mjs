// Światło odbite na ringu (`dema/swiatlo-odbite/ring.js`): droga wyniku do materiału przez światło wybuchów i normalna z głębi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { polozenie, kaskada } from '../dema/swiatlo-odbite/siatka.js';

const A = atrapaGpu();
Object.assign(A.device.limits, { maxStorageBufferBindingSize: 2 ** 31, maxBufferSize: 2 ** 31 });
const THREE = await import('three/webgpu'), T = await import('three/tsl');
const { utworzSwiatlo } = await import('../dema/swiatlo-odbite/swiatlo.js'), { UDZIAL, utworzSiatkeRingu } = await import('../dema/swiatlo-odbite/siatkaRingu.js');
const { natezenieWalki, obejmijSwiatla, scisnijWalke } = await import('../src/3d/swiatloWalki.js'), { utworzRameB } = await import('../src/3d/miastoB/ramaB.js');
const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
await renderer.init();
const S = utworzSwiatlo({ gotowe: true, maksPikseli: 256 }), { U, B } = S, W = utworzRameB({ orbita: { r: 7e6 }, kurs0: 0.4 });

test('ring: światło odbite dochodzi do materiału w prawie tej samej jasności, choć idzie drogą wybuchów', () => {
  // ten sam rachunek co w materiale: siatka oddaje barwę, wzór walki ją waży i ściska
  const wejscie = T.uniform(new THREE.Vector3()), wyjscie = T.storage(new THREE.StorageBufferAttribute(new Float32Array(4), 4), 'vec4', 1).setName('wyj');
  const udawane = { ...S, waga: T.float(1), odczytPolozenia: () => T.vec3(wejscie) }, grid = utworzSiatkeRingu(udawane, W);
  const k = T.Fn(() => { wyjscie.element(T.uint(0)).assign(T.vec4(natezenieWalki(grid, { N: T.vec3(0, 0, 1), rel: T.vec3(10, 20, 30), moc: T.uniform(1) }), 1)); })().compute(1);
  renderer.compute(k);
  const q = srodowisko(renderer, k, new Map()), f = tlumacz(q.kod);
  for (const v of [0.02, 0.1, 0.3, 0.8, 2]) {
    wejscie.value.set(v, v, v); f(0, q.O);
    const w = wyjscie.value.array[0];
    assert.ok(w > v * 0.9 && w < v * 1.3, `${v} → ${w}`);
  }
  const od = new THREE.Vector3(), po = new THREE.Vector3(); obejmijSwiatla(grid, od, po);
  assert.ok(od.x < -1e8 && po.z > 1e8, 'światło obejmuje całą scenę'); assert.ok(UDZIAL > 0.03 && UDZIAL < 0.05); assert.equal(typeof scisnijWalke, 'function');
});

test('ring: normalna z głębi to normalna płaszczyzny, a krawędź domu nie dostaje skosu', () => {
  const kam = new THREE.PerspectiveCamera(50, 1, 5, 4e6); kam.coordinateSystem = THREE.WebGPUCoordinateSystem; kam.updateProjectionMatrix();
  kam.position.set(0, 0, 300); kam.up.set(0, 0, 1); kam.lookAt(400, 0, 0); kam.updateMatrixWorld(true);
  const VP = new THREE.Matrix4().multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse), od = VP.clone().invert(), N = 16;
  U.szer.value = U.wys.value = N; U.strona.value = 0; U.odVPkadru.value.copy(od);
  // ziemia z = 0 i ściana x = 500 (od y = 0 w bok)
  const punkt = (x, y) => { const p0 = new THREE.Vector3((x + 0.5) / N * 2 - 1, 1 - (y + 0.5) / N * 2, 0.5).applyMatrix4(od), o = kam.position, d = p0.sub(o).normalize(); const tz = d.z < 0 ? -o.z / d.z : 1e9, tx = (500 - o.x) / d.x, naScianie = tx < tz && o.y + d.y * tx > 0; const t = naScianie ? tx : tz; return { p: o.clone().addScaledVector(d, t), sciana: naScianie, jest: t < 1e8 }; };
  const glebia = (x, y) => { const q = punkt(x, y); return q.jest ? q.p.applyMatrix4(VP).z : 1; };
  S.licz(renderer, S.Q.prowadnica, 64);
  const q = srodowisko(renderer, S.Q.prowadnica, new Map([[S.rtKadr.depthTexture, { load: (x, y) => [Math.fround(glebia(x, y)), 0, 0, 0] }], [S.rtKadr.texture, { load: () => [0, 0, 0, 1] }]])), f = tlumacz(q.kod);
  let scian = 0, ziemi = 0, krawedzi = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    f(y * N + x, q.O);
    const g = B.prow.value.array.subarray(4 * (y * N + x), 4 * (y * N + x) + 4), w = punkt(x, y); if (!w.jest) { assert.equal(g[3], 0); continue; }
    const e = [(g[3] & 65535) / 65535 * 2 - 1, (g[3] >>> 16) / 65535 * 2 - 1], z = 1 - Math.abs(e[0]) - Math.abs(e[1]), n = new THREE.Vector3(z < 0 ? (1 - Math.abs(e[1])) * Math.sign(e[0] || 1) : e[0], z < 0 ? (1 - Math.abs(e[0])) * Math.sign(e[1] || 1) : e[1], z).normalize();
    const cel = w.sciana ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, 1); w.sciana ? scian++ : ziemi++;
    // także obok krawędzi, jeśli w obu osiach obrazu jest sąsiad na tej samej powierzchni
    const ta = (a, c) => a >= 0 && c >= 0 && a < N && c < N && punkt(a, c).jest && punkt(a, c).sciana === w.sciana;
    if (!(ta(x - 1, y) || ta(x + 1, y)) || !(ta(x, y - 1) || ta(x, y + 1))) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => x + a >= 0 && y + c >= 0 && x + a < N && y + c < N && !ta(x + a, y + c))) krawedzi++;
    assert.ok(n.dot(cel) > 0.98, `piksel ${x}, ${y}: ${n.toArray().map((v) => v.toFixed(2))}, miało być ${cel.toArray()}`);
  }
  assert.ok(scian > 10 && ziemi > 40 && krawedzi > 5, `${scian} ścian, ${ziemi} ziemi, ${krawedzi} przy krawędzi`);
});

test('ring: siatka i sondy stoją wokół podanej wysokości', () => {
  for (const [i, p] of polozenie(-10790, -6469, 4, -330).entries()) { assert.ok(p[2] < -405 && p[2] + [96, 64, 48][i] * p[3] > -100, `poziom ${i}: ${p}`); assert.ok(Math.abs(p[2] / p[3] % 1) < 1e-9); }
  for (let k = 0; k < 6; k++) { const [, , z, c] = kaskada(k, 0, 0, 4, -330); assert.ok(z * c < -405 && (z + 15) * c > -330, `kaskada ${k}`); }
});

test('ring: każdy oświetlany materiał Palma Nova buduje się ze światłem odbitym i mieści się w ośmiu buforach', DLUGI, async () => {
  globalThis.self ??= globalThis; globalThis.window ??= globalThis;
  globalThis.fetch = async (u) => { try { const s = String(u); return new Response(readFileSync(s.startsWith('file:') ? new URL(s) : s.replace(/^\//, ''))); } catch { return new Response('', { status: 404 }); } };
  const { daneMiasta } = await import('./helpers/miastoB.mjs'), { utworzUkladB } = await import('../src/game/miastoB/uklad.js'), { planOrbity21 } = await import('../src/game/ringStocznia/orbita21.js'), { ustawSiatkeRingu } = await import('../src/3d/ringStocznia/swiatloRingu.js');
  const plan = planOrbity21({ x: 0, y: 0, R: 6371000 }, { x: 6.2e7, y: 2.6e7 }, { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }), dane = daneMiasta(), M = utworzUkladB({ orbita: plan.orbita, dane: dane.dane, mapy: dane.mapy, srodekRingu: plan.srodek, poczatek: plan.srodek }), Wm = utworzRameB(M);
  ustawSiatkeRingu(utworzSiatkeRingu(S, Wm)); renderer.highPrecision = true;
  const ctx = { Core3D: { renderer, getMaxAnisotropy: () => 4, addFxStep() {} }, okno: { W: 1600, H: 900 }, zglos() {}, miastoB: { ekrany: [], czesci: [] } };
  let ze = 0;
  for (const [plik, f] of [['zestaw', 'wczytajZestaw'], ['laguna', 'wczytajLagune'], ['podlogi', 'wczytajPodlogi'], ['kolejka', 'wczytajKolejke'], ['zielen', 'wczytajZielen']]) {
    const O = await (await import(`../src/3d/miastoB/${plik}.js`))[f]({ uklad: M, slonce: T.uniform(new THREE.Vector3(0, 0, 1)), ctx, W: Wm });
    for (const s of O.siatki) {
      const b = renderer.backend.createNodeBuilder(s, renderer); b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.material = b.context.material = s.material; b.build();
      const kod = b.fragmentShader; if (/goWynik/.test(kod)) { ze++; assert.match(kod, /goProw/); }
      assert.ok((kod.match(/var<storage/g) || []).length <= 8, s.name);
    }
  }
  ustawSiatkeRingu(null);
  assert.ok(ze >= 15, `materiałów ze światłem: ${ze}`);
});
