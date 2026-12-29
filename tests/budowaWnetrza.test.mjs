// Wnętrza budynków w druku: przekroje z modeli (`tn2/wnetrza.json`), układ pięter (`wnetrzaDruku.js`) i obraz (`wnetrza3D.js`).
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { ELEMENT, LICZB_ELEMENTU, utworzWnetrze } from '../src/game/cityBuilder/wnetrzaDruku.js';
import { opisGlowicy, planDruku } from '../src/game/cityBuilder/glowicaDruku.js';
import { utworzWnetrza } from '../dema/budowa-miasta/wnetrza3D.js';

const KAT = 'dema/budynki-miasta/tn2', modele = JSON.parse(readFileSync(`${KAT}/wnetrza.json`, 'utf8')).modele;
const bufor = new Float32Array(LICZB_ELEMENTU * 6000);
/** Wszystkie piętra modelu: lista elementów. */
function dom(M, ziarno = 5, luk = false) {
  const H = M.h / 10, pieter = Math.max(1, Math.round(H / 3.1)), W = utworzWnetrze(M, { poziomy: Array.from({ length: pieter + 1 }, (_, i) => H * i / pieter), ziarno, luk }), e = [];
  for (let i = 0; i < pieter; i++) { const o = W.pietro(i, bufor, 0, 3); assert.ok(!W.pelne); for (let k = 0; k < o; k += LICZB_ELEMENTU) e.push(Array.from(bufor.subarray(k, k + LICZB_ELEMENTU))); }
  return { e, H, pieter };
}

test('każdy model stref ma przekroje: po zmianie modeli uruchom `node scripts/budowa-wnetrza.mjs`', () => {
  const brak = [];
  for (const f of readdirSync(KAT)) {
    if (!f.endsWith('.glb') || /^tn-(hg|bo)-/.test(f)) continue;
    const n = f.slice(0, -4);
    if (!modele[n] && existsSync(`${KAT}/${n}.json`) && !JSON.parse(readFileSync(`${KAT}/${n}.json`, 'utf8')).wnetrze) brak.push(n);
  }
  assert.deepEqual(brak, []);
  for (const [n, M] of Object.entries(modele)) assert.ok(M.pietra.length && M.pietra.every((p) => p.obrys.length && p.obrys.every((t) => t[1] > t[0] && t[3] >= t[2] && t[5] >= t[4])), n);
});

test('piętra mieszczą się w obrysie modelu i nie są puste', () => {
  for (const [n, M] of Object.entries(modele)) {
    const { e, H } = dom(M), xs = M.pietra.flatMap((p) => [...p.obrys.flatMap((t) => t.slice(2)), ...p.skrzydla.flatMap((t) => t.slice(0, 2))]), ys = M.pietra.flatMap((p) => [...p.obrys.flatMap((t) => t.slice(0, 2)), ...p.skrzydla.flatMap((t) => t.slice(2))]);
    const x0 = Math.min(...xs) / 10 - 0.2, x1 = Math.max(...xs) / 10 + 0.2, y0 = Math.min(...ys) / 10 - 0.2, y1 = Math.max(...ys) / 10 + 0.2;
    for (const q of e) {
      assert.ok(q.every(Number.isFinite) && q[1] > q[0] && q[3] > q[2], n);
      assert.ok(q[0] >= y0 && q[1] <= y1 && Math.min(q[4], q[6]) >= x0 && Math.max(q[5], q[7]) <= x1 && q[2] >= -1e-6 && q[3] <= H + 1e-3, `${n}: element wystaje ${q.slice(0, 8).map((v) => v.toFixed(1))}`);
    }
    // żadna ściana nie przebija dachu nad sobą (najwyższy dach skrzydeł, w których rzucie stoi)
    const skrzydla = M.pietra.flatMap((p) => p.skrzydla);
    for (const q of e) {
      if (q[9] === ELEMENT.strop) continue;
      const nad = skrzydla.filter(([a, b, c, d]) => q[4] >= a / 10 - 0.05 && q[5] <= b / 10 + 0.05 && q[0] >= c / 10 - 0.05 && q[1] <= d / 10 + 0.05).map((t) => t[4] / 10);
      assert.ok(nad.length && q[3] <= Math.max(...nad) - 0.3, `${n}: ściana do ${q[3].toFixed(1)}, dach na ${Math.max(...nad)}`);
    }
    const jest = (r) => e.some((q) => q[9] === ELEMENT[r]);
    assert.ok(jest('strop') && (M.hala ? jest('slup') : jest('dzialowa') || jest('korytarz') || Math.min(x1 - x0, y1 - y0) < 9), n);
  }
});

test('układ z ziarna: ten sam dom wychodzi tak samo, sąsiad inaczej; dziedziniec kwartału zostaje pusty', () => {
  const M = modele['tn-pz-24-n-brama-z1'], a = dom(M, 5).e, b = dom(M, 5).e, c = dom(M, 6).e;
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  const kw = dom(modele['tn-kw-104x104-n-z1']).e.filter((q) => q[2] > 6);
  assert.ok(kw.length > 1000 && !kw.some((q) => q[0] < 0 && q[1] > 0 && Math.min(q[4], q[6]) < 0 && Math.max(q[5], q[7]) > 0), 'nic nie leży na środku dziedzińca');
  for (const q of dom(M, 5, true).e) assert.ok(Math.max(q[5] - q[4], q[7] - q[6]) <= 6.001, 'na łuku krótkie kawałki');
});

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;

test('obraz: jeden rysunek, shader się buduje, piętra tylko przy bieżącej warstwie, po druku nic', async () => {
  const f = globalThis.fetch;
  globalThis.fetch = async (u) => new Response(readFileSync('.' + u));
  const w = utworzWnetrza({ U: { uNoc: uniform(0) } });
  try { await w.wczytaj(); } finally { globalThis.fetch = f; }
  const scena = new THREE.Scene();
  scena.add(w.siatka, new THREE.DirectionalLight());
  const b = renderer.backend.createNodeBuilder(w.siatka, renderer);
  b.material = b.context.material = w.siatka.material; b.camera = new THREE.PerspectiveCamera(); b.scene = scena; b.lightsNode = renderer.lighting.getNode(scena, b.camera);
  b.build();
  assert.doesNotMatch(b.vertexShader + b.fragmentShader, /\bNaN\b|undefined/);
  const D = Object.assign(opisGlowicy(planDruku({ L: 29, W: 23, H: 33, T: 11 })), { t0: 0, tempo: 1 / 11 }), dane = { model: 'tn-pz-24-n-brama-z1', D, b: { x: 10, y: 20, obrot: 0.3 }, ziarno: 4 };
  assert.ok(w.dodaj(2, dane) && !w.dodaj(3, { ...dane, model: 'nie-ma' }));
  let naj = 0;
  for (let t = 0; t <= 11; t += 0.5) { w.klatka(t); naj = Math.max(naj, w.stats().elementy); if (t < 8) assert.ok(w.siatka.visible); }
  const pieter = D.P.pietra.length - 1;
  assert.ok(naj < dom(modele['tn-pz-24-n-brama-z1']).e.length * (2.5 * D.pieter) / pieter + 60, 'nie cały dom naraz');
  const wersja = w.siatka.geometry.getAttribute('iWnA').data.version;
  w.klatka(11); w.klatka(11);
  assert.equal(w.siatka.geometry.getAttribute('iWnA').data.version, wersja, 'bez wysyłki, gdy nic się nie zmienia');
  w.usun(2); w.klatka(11);
  assert.ok(!w.siatka.visible && w.stats().elementy === 0);
});
