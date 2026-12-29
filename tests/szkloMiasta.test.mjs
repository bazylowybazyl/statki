// Szkło w mieście (`dema/budowa-miasta/szkloMiasta.js`): klucz tafli z modelu, odblask łamany na szybach, WGSL okien i szyb z wnętrzem.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { float, lights, uniform, varying, attribute, vec3, fwidth, reflect, normalWorld, positionLocal } from 'three/tsl';
import { ROLA_SZYBY, SZKLO_MIASTA, MA_PASAZ, kluczTafli, oznaczTafle, szybaZWnetrzem, ustawNoweOkna, ustawSlonceSzkla, normalnaTafli, odbicieOkna, materialSzybMiasta } from '../dema/budowa-miasta/szkloMiasta.js';
import { utworzNiebo } from '../dema/budowa-miasta/kamera3D.js';

const KROK = 13, UKLAD = { krok: KROK, uv: 2, rola: 8 };
/** Dane wierzchołków jak w `budowleTn.js`: czworokąty [rola, W, H, rogi…] z UV tafli. */
function siatka(tafle) {
  const pos = [], st = [], idx = [];
  for (const { rola, W, H, rogi, lustro = false, uv = true } of tafle) {
    const v = pos.length / 3;
    rogi.forEach((p, k) => { pos.push(...p); const u = [0, 1, 1, 0][k], w = [0, 0, 1, 1][k]; st.push(0, 0, uv ? (lustro ? 1 - u : u) : 0, uv ? w : 0, 1, 1, 1, 1, rola, 7, W, H, 2); });
    idx.push(v, v + 1, v + 2, v + 2, v + 3, v);
  }
  return { pos: new Float32Array(pos), st: new Float32Array(st), idx };
}
const okno = (x, z, rola = 4, inne = {}) => ({ rola, W: 1.2, H: 1.8, rogi: [[x, 0, z], [x + 1.2, 0, z], [x + 1.2, 0, z + 1.8], [x, 0, z + 1.8]], ...inne });

test('klucz tafli: wspólny dla całej tafli, inny u sąsiada, a numer roli zostaje czytelny', () => {
  const G = siatka([okno(0, 0), okno(3, 0), okno(0, 4, 36), okno(0, 8, 0), okno(0, 12, 12, { uv: false })]);
  assert.equal(oznaczTafle(G.pos, G.st, G.idx, UKLAD), 3, 'tafle: dwa okna i okno loggii; ściana i szkło bez UV zostają');
  const role = Array.from({ length: 20 }, (_, k) => G.st[k * KROK + 8]);
  for (const t of [0, 1, 2]) assert.equal(new Set(role.slice(4 * t, 4 * t + 4)).size, 1, 'cztery rogi z jednym kluczem');
  assert.notEqual(role[0], role[4]);
  assert.deepEqual(role.slice(12), [0, 0, 0, 0, 12, 12, 12, 12]);
  // materiał porównuje rolę z tolerancją pół, a flagę loggii od 31,5
  for (const r of role) assert.ok(r - Math.floor(r) <= 0.41 && Math.abs(r - Math.round(r)) < 0.5);
  assert.ok(ROLA_SZYBY + 0.4 < 31.5);
});

test('klucz tafli nie zależy od poziomu szczegółu ani od odbicia lustrzanego', () => {
  const a = siatka([okno(5, 3)]), b = siatka([okno(5, 3, 4, { lustro: true })]);
  oznaczTafle(a.pos, a.st, a.idx, UKLAD); oznaczTafle(b.pos, b.st, b.idx, UKLAD);
  assert.equal(a.st[8], b.st[8]);
  const ile = new Set(); for (let k = 0; k < 400; k++) { const q = kluczTafli(k * 1.7, 2, k % 9); assert.ok(q > 0 && q <= 0.4); ile.add(q); }
  assert.ok(ile.size > 300, `różnych kluczy: ${ile.size}`);
});

test('prawdziwa szyba: rola „szyba” zawsze, świetlik tylko w sklepieniu galerii z pasażem', () => {
  assert.ok(szybaZWnetrzem(ROLA_SZYBY, 1, 1, false));
  assert.ok(szybaZWnetrzem(14, 4.9, 5.8, true));
  assert.ok(!szybaZWnetrzem(14, 2.2, 3.8, true), 'świetlik na dachu galerii: pod nim jest strop');
  assert.ok(!szybaZWnetrzem(14, 4.9, 5.8, false));
  assert.ok(!szybaZWnetrzem(4, 9, 9, true), 'zwykłe okno zostaje malowane');
  assert.ok(MA_PASAZ.test('tn-hg-104x78-n-z1') && !MA_PASAZ.test('tn-hc-104x104-w-z1'));
});

test('odblask Słońca zapala mniej niż połowę szyb ściany naraz (zgłoszenie 2026-12-08: całe miasto w jednym kącie)', () => {
  const fr = (x) => x - Math.floor(x);
  const hasz = (x, y, z) => { const a = [x, y, z].map((v) => fr(v * 0.1031)), d = a[0] * (a[2] + 31.32) + a[1] * (a[1] + 31.32) + a[2] * (a[0] + 31.32), q = a.map((v) => v + d); return fr((q[0] + q[1]) * q[2]); };
  // GGX szyby przy szorstkości, do której three podnosi gładkie okno, i mocy Słońca strony; próg — kolano sufitu odblasku
  const alfa = 0.0525 ** 2, jasnosc = (c) => 3.18 * 0.045 * alfa ** 2 / (Math.PI * (c * c * (alfa ** 2 - 1) + 1) ** 2) / 2.8;
  const udzial = (kat, przechyl) => {
    let n = 0; const ile = 3000;
    for (let k = 0; k < ile; k++) {
      const q = [kluczTafli(k % 40 * 3.1, 0, Math.floor(k / 40) * 3.4) / 0.4 * 911, 1.9 + 7.3 * (k % 2), Math.floor(k / 200) * 11.3], a = hasz(...q), b = hasz(q[1] + 4.7, q[2] + 4.7, q[0] + 4.7);
      const [x, y, z] = [a, b, fr(a * 57 + b * 31)].map((v) => (v - 0.5) * 2 * przechyl), c = (x * Math.sin(kat) + (1 + z) * Math.cos(kat)) / Math.sqrt(x * x + y * y + (1 + z) ** 2);
      if (jasnosc(Math.min(1, c)) > 0.2) n++;
    }
    return n / ile;
  };
  assert.equal(udzial(0, 0), 1, 'bez pochylenia błyska każda szyba');
  for (const kat of [0, 0.01, 0.02, 0.03, 0.04]) assert.ok(udzial(kat, SZKLO_MIASTA.przechyl) < 0.5, `kąt ${kat}: ${udzial(kat, SZKLO_MIASTA.przechyl)}`);
});

// ------------------------------------------------------------------------------------------------ WGSL w Node
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function zbuduj(material, geometria, swiatlo = null) {
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(geometria, material), renderer), scena = new THREE.Scene();
  if (swiatlo) scena.add(swiatlo);
  b.material = b.context.material = material; b.scene = scena; b.camera = new THREE.PerspectiveCamera(); b.lightsNode = lights(swiatlo ? [swiatlo] : []); b.build();
  const kod = b.fragmentShader;
  assert.ok(!/\bNaN\b|Infinity|undefined/.test(kod + b.vertexShader));
  assert.deepEqual([...kod.matchAll(/smoothstep\(\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*,/g)].filter((x) => +x[1] >= +x[2]).map((x) => x[0]), [], 'odwrócone stałe krawędzie');
  // pochodna w gałęzi jest nieokreślona (pułapka 15): licz głębokość bloków `if`
  let glebokosc = 0, wGalezi = 0;
  for (const w of kod.slice(kod.indexOf('fn main')).split('\n')) { if (glebokosc > 1 && /dpdx|dpdy|fwidth/.test(w)) wGalezi++; glebokosc += (w.match(/\{/g) || []).length - (w.match(/\}/g) || []).length; }
  assert.equal(wGalezi, 0, 'pochodne w gałęzi');
  return { f: kod, v: b.vertexShader, b };
}
const niebo = utworzNiebo({ uTlo: uniform(new THREE.Color()), kierunekSlonca: new THREE.Vector3(0, 0, 1), zPogoda: false });
const U = { uNoc: uniform(0), uZasilanie: uniform(1), szkloMiasta: { niebo: niebo.U } };
const plyta = () => { const g = new THREE.PlaneGeometry(), n = g.attributes.position.count; g.setAttribute('_rola', new THREE.BufferAttribute(new Float32Array(2 * n), 2)); g.setAttribute('_par', new THREE.BufferAttribute(new Float32Array(3 * n), 3)); return g; };
const dane = () => ({ rola: varying(attribute('_rola', 'vec2')).setInterpolation('flat').x, par: varying(attribute('_par', 'vec3')).setInterpolation('flat'), uv: attribute('uv', 'vec2'), z: varying(positionLocal.z), ziarno: float(0.3) });

test('szyby z wnętrzem: przepis gry z niebem miasta, bez kosmosu, bez tekstur i bez ruszania alfy celu', () => {
  const d = dane(), linia = (x, w) => x.sub(w).negate().clamp(0, 1), mat = materialSzybMiasta(U, { ...d, stan: float(0), linia, druk: { wBud: float(0), pod: float(1) } });
  const { f } = zbuduj(mat, plyta());
  assert.doesNotMatch(f, /asin/, 'cień planet i niebo kosmosu zostają w grze');
  assert.doesNotMatch(f, /textureSample|textureLoad/);
  assert.equal(mat.blendSrc, THREE.OneFactor); assert.equal(mat.blendDst, THREE.OneMinusSrcAlphaFactor);
  assert.equal(mat.blendSrcAlpha, THREE.ZeroFactor); assert.equal(mat.blendDstAlpha, THREE.OneFactor);
  assert.ok(!mat.depthWrite && mat.forceSinglePass && mat.fog === false);
});

test('haki planety wchodzą do szyb: niebo, cień budynków i powietrze', () => {
  const byly = [], S = { niebo: niebo.U, nieboKu: (r) => { byly.push('niebo'); return r.abs(); }, wSloncu: () => { byly.push('cień'); return float(0.5); }, powietrze: (k) => { byly.push('powietrze'); return k; }, pozycja: vec3(1, 2, 3) };
  zbuduj(materialSzybMiasta({ ...U, szkloMiasta: S }, { ...dane(), stan: float(0), linia: (x) => x.clamp(0, 1) }), plyta());
  assert.deepEqual([...new Set(byly)].sort(), ['cień', 'niebo', 'powietrze']);
});

test('zwykłe okno: pochylenie i odbicie bez nowych tekstur', () => {
  const d = dane(), m = new THREE.MeshStandardNodeMaterial();
  m.normalNode = normalnaTafli({ ...d, N: d.par.z });
  const wOczy = reflect(vec3(0, 0.6, -0.8), normalWorld);
  m.emissiveNode = odbicieOkna(U, { dawne: vec3(0.1), R: wOczy, rola: d.rola, uv: fwidth(d.uv), N: d.par.z, z: d.z, fresnel: float(0.05), maks: float(0.25), gladkie: float(1) });
  const { f } = zbuduj(m, plyta(), new THREE.DirectionalLight());
  assert.equal([...f.matchAll(/var \w+ : texture_/g)].length, 1, 'tylko tablica odbić three');
  assert.equal(ustawNoweOkna(true), true); assert.equal(ustawNoweOkna(false), false);
});

test('Słońce szyb idzie ze światła sceny, także gdy cel nie leży w zerze', () => {
  const s = new THREE.DirectionalLight(0xffffff, 1.5);
  s.position.set(110, 0, 100); s.target.position.set(10, 0, 100);
  assert.doesNotThrow(() => ustawSlonceSzkla(s));
});

// ------------------------------------------------------------------------------------------------ wpięcie w budowle tn-1
const { materialTn, PALETA_TN } = await import('../dema/budowa-miasta/materialTn.js');
const { geometria, brylaSzybyTn, ROLA_PARY } = await import('../dema/budowa-miasta/budowleTn.js');

/** Siatka jak z pliku glTF (Y w górę) z atrybutami umowy tn-1. */
function siatkaGltf(tafle) {
  const { pos, st, idx } = siatka(tafle), n = pos.length / 3, g = new THREE.BufferGeometry(), kol = (o, s) => { const a = new Float32Array(n * s); for (let k = 0; k < n; k++) for (let c = 0; c < s; c++) a[k * s + c] = st[k * KROK + o + c]; return new THREE.BufferAttribute(a, s); };
  const y = new Float32Array(n * 3), nor = new Float32Array(n * 3); for (let k = 0; k < n; k++) { y.set([pos[3 * k], pos[3 * k + 2], -pos[3 * k + 1]], 3 * k); nor[3 * k + 1] = 1; }
  g.setAttribute('position', new THREE.BufferAttribute(y, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  for (const [k, [o, s]] of Object.entries({ uv: [0, 2], uv1: [2, 2], color: [4, 4], _rola: [8, 2], _par: [10, 3] })) g.setAttribute(k, kol(o, s));
  g.setIndex(idx);
  return new THREE.Mesh(g);
}
const GALERIA = () => siatkaGltf([okno(0, 30, 14, { W: 4.9, H: 5.8 }), okno(0, 0, 0), okno(9, 0, ROLA_PARY), okno(3, 0), okno(5, 48, 14, { W: 2.2, H: 3.8 }), okno(0, 40, ROLA_SZYBY)]);

test('podział modelu: ściany, potem szyby na końcu tego samego indeksu; para dalej osobno', () => {
  assert.equal(PALETA_TN[ROLA_SZYBY], 'szyba');
  const w = geometria(GALERIA(), null, null, true), g = w.geo, r = g.getAttribute('_rola'), role = (od, ile) => { const s = new Set(); for (let k = od; k < od + ile; k++) s.add(Math.round(r.getX(g.index.array[k]))); return [...s].sort((a, b) => a - b); };
  assert.deepEqual(g.userData.szyby, { od: 18, ile: 12 });
  assert.deepEqual(role(0, 18), [0, 4, 14], 'świetlik na dachu zostaje przy ścianach');
  assert.deepEqual(role(18, 12), [14, ROLA_SZYBY]);
  assert.equal(w.para.trojkaty, 2);
  assert.equal(geometria(siatkaGltf([okno(0, 30, 14, { W: 4.9, H: 5.8 })]), null, null, false).geo.userData.szyby, undefined, 'poza galerią sklepienie zostaje malowane');
});

test('materiał szyb: rekordy i pozycja budowli, najwyżej 8 buforów, budowany raz; ściany bez nowych próbników', () => {
  const g = new THREE.InstancedBufferGeometry(), w = brylaSzybyTn();
  for (const [k, a] of Object.entries(w.geo.attributes)) g.setAttribute(k, a);
  g.setIndex(w.geo.index);
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(24), 12, 1);
  for (const [n, o] of [['iBmA', 0], ['iBmB', 4], ['iBmC', 8]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, o));
  const s = materialTn(U, { giecie: true, druk: true, szyby: true });
  assert.equal(materialTn(U, { giecie: true, druk: true, szyby: true }), s);
  assert.ok(s.transparent && !s.depthWrite);
  const { f, v, b } = zbuduj(s, g);
  assert.match(v, /iBmC/); assert.doesNotMatch(f, /textureSample/);
  assert.ok(new Set(b.getAttributesArray().map((a) => { const q = g.getAttribute(a.name); return q.isInterleavedBufferAttribute ? q.data : q; })).size <= 8);
  const sciany = zbuduj(materialTn(U, { giecie: true }), g, new THREE.DirectionalLight());
  assert.equal([...sciany.f.matchAll(/var \w+ : sampler/g)].length, 2);      // tablica połysku three i faktura (`fakturaTn.js`)
});

test('partie: szyby chodzą za budynkami, przełącznik zmienia sam zakres rysowania, także po powiększeniu partii', async (t) => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { utworzBudynki } = await import('../dema/budowa-miasta/budynki3D.js');
  const lod = (n) => Object.assign(GALERIA(), { name: n });
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => { const scene = new THREE.Group(); scene.add(lod('lod0'), lod('lod1')); return { scene }; });
  t.mock.method(globalThis, 'fetch', async (adres) => ({ ok: true, json: async () => (/spis\.json/.test(adres) ? { umowa: 'tn-1', modele: ['tn-hg-proba'] } : { umowa: 'tn-1', modele: [] }) }));
  const uwagi = [], B = await utworzBudynki({ mat: { U }, katalog: { pierzeje: [], wieze: [], dzialki: [] }, tn1: true, druk: true, szklo: true, uwaga: (u) => uwagi.push(u) });
  assert.deepEqual(await B.dolozBudowleTn(['tn-hg-proba']), ['tn-hg-proba'], uwagi.join());
  const P = B.partie.get('tn-hg-proba'), dom = (k) => ({ id: 'd' + k, klocek: 'x', model: 'tn-hg-proba', x: 40 * k, y: 0, obrot: 0 });
  B.zmien([dom(0), dom(1)]);
  const sprawdz = (ile, nowe) => {
    const { pa } = P, S = pa.szyby;
    assert.equal(S.ig.instanceCount, ile); assert.equal(S.mesh.visible, nowe && pa.mesh.visible);
    assert.equal(S.ig.getAttribute('iBmA'), pa.ig.getAttribute('iBmA'), 'wspólne rekordy');
    assert.equal(S.ig.index, P.geo.index); assert.deepEqual({ ...S.ig.drawRange }, { start: 18, count: 12 });
    assert.equal(pa.ig.drawRange.count, nowe ? 18 : Infinity); assert.equal(pa.mesh.geometry, pa.ig);
  };
  sprawdz(2, true);
  assert.ok(!P.pa.szyby.mesh.castShadow, 'szkło nie rzuca cienia');
  assert.equal(B.ustawSzklo(false), false); sprawdz(2, false);
  B.zmien(Array.from({ length: 100 }, (_, k) => dom(k + 2))); sprawdz(102, false);
  assert.equal(B.ustawSzklo(true), true); sprawdz(102, true);
  assert.ok(B.partie.has('tn-szyby (rozgrzewka)'), 'pipeline szyb gotowy przed pierwszą galerią');
  // strona bez opcji `szklo` (miasto złożone): ani jednego rysunku więcej
  const C = await utworzBudynki({ mat: { U }, katalog: { pierzeje: [], wieze: [], dzialki: [] }, tn1: true });
  await C.dolozBudowleTn(['tn-hg-proba']);
  assert.equal(C.partie.get('tn-hg-proba').pa.szyby, undefined); assert.equal(C.partie.get('tn-hg-proba').pa.ig.drawRange.count, Infinity);
});
