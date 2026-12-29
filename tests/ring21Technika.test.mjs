// Budowle techniczne ringu (doki, krawędzie kanału, wnęki, bramy, port R01): bez okien mieszkań, z jednym pasem sterowni,
// w odmianach, które się nie powtarzają obok siebie. Bez karty.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { vec3, float } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ARKUSZ_TECHNIKI, KOD_STEROWNI, KOD_TECHNIKI, KOD_WITRYNY, malujTechnike, mapaTechnikiTN, poleTechniki, technikaTN, sterowniaTN, witrynaTN } from '../src/3d/ringStocznia/technikaTN.js';
import { odmiana21 } from '../src/game/ringStocznia/coStoi21.js';

const MIESZKANIA = .35, SWIECI = .55;
async function modele(plik) {
  const b = readFileSync(new URL('../assets/' + plik, import.meta.url)), w = new Map();
  const { scene } = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  scene.traverse((m) => { if (m.isMesh) w.set(m.name, m.geometry); });
  return w;
}
const orbita = await modele('terra-nova/orbita-21.glb'), porty = await modele('porty-c.glb');
/** Miasto: domy, pałace i pojazdy zachowują okna. Reszta zestawu to budowle techniczne, przystanki i sklepy. */
const MIASTO = /^(Arkadia|Wieza|Pierzeja|Bulwar|Loggia|Korona|Skwer|Kurier|Omnibus|Taksowka)/;
/** Pole ścian [m²] na kod powierzchni; `f(kod, [x, y, z])` na każdy trójkąt. Dachy i podłogi pomijamy. */
function sciany(g, f = null) {
  const p = g.attributes.position, c = g.attributes.color, ix = g.index, A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), n = new T.Vector3(), pola = {};
  for (let i = 0; i < ix.count; i += 3) {
    A.fromBufferAttribute(p, ix.getX(i)); B.fromBufferAttribute(p, ix.getX(i + 1)); C.fromBufferAttribute(p, ix.getX(i + 2));
    n.crossVectors(B.clone().sub(A), C.clone().sub(A)); const l = n.length(); if (!l) continue;
    const kod = c.getW(ix.getX(i)); f?.(kod, A);
    if (Math.abs(n.z) / l < .7) { const k = kod.toFixed(2); pola[k] = (pola[k] || 0) + l / 2 * 1e6; }
  }
  return pola;
}
const suma = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('Budowle techniczne, przystanki i sklepy nie mają okien mieszkań, ani z bliska, ani z daleka', () => {
  let techniczne = 0;
  for (const [n, g] of orbita) {
    if (MIASTO.test(n)) continue;
    const s = sciany(g, (kod) => assert.ok(Math.abs(kod - MIESZKANIA) > .02, `${n}: okna mieszkań`));
    if (s[KOD_TECHNIKI.toFixed(2)]) techniczne++;
  }
  assert.ok(techniczne > 30, `modeli ze ścianą techniczną ${techniczne}`);
  // Port R01: okna zostają po stronie miasta i w zabudowie na dachu dworca. Promień łuku jak w r01-kanal.py, oś kanału 2060 m od początku.
  sciany(porty.get('R01'), (kod) => assert.ok(Math.abs(kod - MIESZKANIA) > .02, 'R01: okna mieszkań w stoczni'));
  const R = Math.hypot(43752 + 5300, (8 * 1698 + 620) / 2) / 1000;
  for (const n of ['R01-Arc', 'R01-Tunel']) sciany(porty.get(n), (kod, v) => {
    if (Math.abs(kod - MIESZKANIA) > .02 || v.z > 1.7) return;
    const odOsi = Math.hypot(v.x, v.y + R + 2.06) - R;
    assert.ok(odOsi < 0, `${n}: okna mieszkań od strony doków, ${Math.round(odOsi * 1000)} m od osi kanału`);
  });
});

test('Okna sterowni to najwyżej kilka procent ścian budowli, a daleki model ma je tam gdzie bliski', () => {
  const udzial = (n) => { const s = sciany(orbita.get(n)); return (s[KOD_STEROWNI.toFixed(2)] || 0) / suma(s); };
  for (const n of orbita.keys()) if (!MIASTO.test(n)) assert.ok(udzial(n) < .03, `${n}: sterownia ${(100 * udzial(n)).toFixed(1)}% ścian`);
  for (const n of ['Chlodnia', 'Chlodnia-B', 'Pochylnia', 'Odprawa', 'Portal', 'Brama']) assert.ok(udzial(n) > 0, `${n}: brak sterowni`);
  // Ściana techniczna zajmuje w obu poziomach podobną powierzchnię, więc przejście nie zmienia barwy budowli.
  for (const n of ['Kil', 'Zasilanie', 'Nabrzeze-0', 'Nabrzeze-3', 'Nabrzeze-4', 'Nabrzeze-5', 'Taras-3', 'Chlodnia', 'Chlodnia-B', 'Chlodnia-C']) {
    const a = sciany(orbita.get(n)), b = sciany(orbita.get(n + '-LOD')), k = KOD_TECHNIKI.toFixed(2);
    assert.ok(b[k] / a[k] > .35 && b[k] / a[k] < 1.6, `${n}: ściana techniczna blisko ${Math.round(a[k])}, daleko ${Math.round(b[k])} m²`);
  }
});

test('Witryny niosą w barwie wymiary pola i kondygnacji: wielkie tafle, nie siatka mieszkań', () => {
  for (const [n, pole, pietro] of [['Pasaz', 52.5, 56], ['Pasaz-LOD', 52.5, 56], ['Taras-0', 31, 41], ['Taras-2-LOD', 31, 41], ['Taras-3', 31, 41], ['Przystanek', 6.2, 8.5], ['Peron', 11.3, 11.3], ['Pawilon-0', 7.2, 7.4]]) {
    const g = orbita.get(n), c = g.attributes.color; let ile = 0;
    for (let i = 0; i < c.count; i++) if (Math.abs(c.getW(i) - KOD_WITRYNY) < .005 && Math.abs(c.getX(i) * 200 - pole) < .1) { ile++; assert.ok(Math.abs(c.getY(i) * 200 - pietro) < .1 && c.getZ(i) >= 0 && c.getZ(i) <= 1); }
    assert.ok(ile > 20, `${n}: witryn ${ile}`);
  }
});

test('Sąsiednie miejsca mają różne odmiany, a rytm nie powtarza się co kilka przęseł', () => {
  for (const [n, skok] of [[6, 6], [4, 6], [3, 4], [3, 6]]) {
    const ciag = Array.from({ length: 400 }, (_, i) => odmiana21(i, n, skok)); let powtorki = 0;
    for (let i = 1; i < ciag.length; i++) if (ciag[i] === ciag[i - 1]) powtorki++;
    assert.equal(powtorki, 0, `${n} odmian, skok ${skok}`);
    assert.equal(new Set(ciag).size, n);
    const okres = ciag.findIndex((_, i) => i > 0 && ciag.slice(i, i + 24).every((v, j) => v === ciag[j]));
    assert.ok(okres < 0 || okres >= 2 * skok, `rytm ${n} / ${skok} wraca po ${okres}`);
  }
  // Elektrownie ORC stykają się stacjami przy kanale: przy żadnej kolejności odmian dwie takie same nie stoją obok siebie.
  const py = readFileSync(new URL('../scripts/blender/r01-chlodnia.py', import.meta.url), 'utf8');
  const stacje = [...py.matchAll(/\('(-[BC])?', \((orc21_\w+),-?\d+\), \((orc21_\w+),-?\d+\)\)/g)].map((m) => [m[2], m[3]]);
  assert.equal(stacje.length, 3);
  for (const a of stacje) for (const b of stacje) if (a !== b) assert.ok(a[1] !== b[0] && a[0] !== b[1], `${a} obok ${b}`);
  // Pola arkusza: budowle obok siebie dostają inny układ, spokojnych płyt jest ok. 58%.
  const uklad = (nr) => Array.from({ length: 40 }, (_, i) => poleTechniki(i % 8, Math.floor(i / 8), nr));
  let plyty = 0;
  for (let nr = 0; nr < 200; nr++) {
    const a = uklad(nr), b = uklad(nr + 1); plyty += a.filter((k) => k < 16).length;
    assert.ok(a.every((k) => k >= 0 && k < 32));
    assert.ok(a.filter((k, i) => k === b[i]).length < 14, `budowle ${nr} i ${nr + 1} są prawie takie same`);
  }
  assert.ok(Math.abs(plyty / 8000 - .58) < .04, `płyty ${plyty / 8000}`);
});

test('Arkusz elewacji: światło skupione w oprawach, ściana jasna, a średnia zgadza się z daleką barwą', () => {
  const { dane, W, H, srednia } = malujTechnike(), A = ARKUSZ_TECHNIKI;
  assert.equal(W * A.texel, A.szer); assert.equal(H * A.texel, A.wys);
  let jasne = 0, ciemne = 0, swiatlo = 0;
  for (let q = 0; q < W * H; q++) { const e = dane[4 * q + 3]; if (e > 200) jasne++; if (e > 8) swiatlo++; if (!e) ciemne++; }
  assert.ok(jasne / (W * H) < .006, `oprawy ${(100 * jasne / W / H).toFixed(2)}% ściany`);
  assert.ok(swiatlo / (W * H) < .06 && ciemne / (W * H) > .9);
  assert.ok(srednia.slice(0, 3).every((v) => v > .75 && v < .95) && srednia[3] > .004 && srednia[3] < .03, srednia.map((v) => v.toFixed(3)).join(' '));
});

test('Materiał ściany czyta jedną teksturę z gotowymi pochodnymi, a sterownia i witryna żadnej', () => {
  const renderer = new T.WebGPURenderer({ canvas: { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } } });
  renderer.hasFeature = () => false;
  const p = vec3(1, 2, 3), n = vec3(0, -1, 0), v = vec3(0, -.8, .6), E = vec3(.4), dx = vec3(1, 0, 0), dy = vec3(0, 0, 1);
  const wgsl = (wezel) => { const m = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicNodeMaterial()); m.material.colorNode = wezel; const b = renderer.backend.createNodeBuilder(m, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build(); return b.fragmentShader; };
  const s = wgsl(technikaTN(p, n, float(7), mapaTechnikiTN(), dx, dy));
  assert.equal((s.match(/: texture_2d/g) || []).length, 1); assert.match(s, /textureSampleGrad/); assert.doesNotMatch(s, /textureSample\(/);
  for (const w of [sterowniaTN(p, n, v, float(.2), E, dx, dy), witrynaTN(p, n, v, float(.2), E, vec3(.26, .28, .1), float(7), dx, dy)]) assert.equal((wgsl(w).match(/: texture_2d/g) || []).length, 0);
});
