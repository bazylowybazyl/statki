import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { DRAIN_CODE_STEP, drainFlowEncode } from '../src/data/formatTerenu.js';
import { naRzece } from '../dema/planeta-seamless/dorzecza.js';
import { lustroKoryta, przygotujPole, probka } from '../dema/planeta-seamless/pole.js';
import { cienPokrycia, LAS, rumosz, skalaRumoszu, zasiegRumoszu, zegarSiania } from '../dema/planeta-seamless/roslinnosc.js';

// Mała mapa, ale tyle samo metrów na komórkę co na Planecie 21.
const w = 64, h = 32, R = 5675000 / 32, krok = Math.PI * R / h;
const i = 16 * w + 9, data = new Uint8Array(4 * w * h), heightM = new Int16Array(w * h).fill(460);
data[4 * i] = 6 * DRAIN_CODE_STEP; // Spływ na wschód.
data[4 * i + 1] = drainFlowEncode(150);
heightM[i] = 820;
const p = przygotujPole({ width: w, height: h, data, heightM,
  temp: new Uint8Array(w * h).fill(205), moist: new Uint8Array(w * h).fill(166) }, R, 21);
const { lon, lat } = naRzece(p, i, 0.37);
// Pełna próbka uwzględnia nieregularności linii brzegu.
let dol = lat, gora = lat + 0.03 * krok / R;
for (let j = 0; j < 14; j++) {
  const y = (dol + gora) / 2;
  if (probka(p, lon, y).rzeka < 0) dol = y;
  else gora = y;
}

test('skrócona próbka rumoszu daje te same kotwice w nurcie i pomija ląd, lód i jeziora', () => {
  const s = { promienNurtu: 0 }, pelna = { promienNurtu: 0 };
  let ile = 0;
  for (let k = -160; k <= 60; k += 2) {
    const lat = dol + k / R;
    probka(p, lon, lat, pelna);
    if (!lustroKoryta(p, lon, lat, s)) continue;
    for (const pole of ['x', 'y', 'z', 'rzeka', 'spadek', 'h', 'teren', 'promienNurtu', 'nurtE', 'nurtN'])
      assert.equal(s[pole], pelna[pole], pole);
    ile++;
  }
  assert.ok(ile > 10);
  assert.ok(!lustroKoryta(p, lon, gora, s));
  assert.ok(!lustroKoryta(p, lon, 1, s));
  assert.ok(!lustroKoryta({ ...p, jeziora: new Float32Array(w * h).fill(1000) }, lon, dol, s));
});

function okno() {
  const wektor = () => uniform(new Vector3()), brzegi = uniform(1);
  const u = { E: wektor(), N: wektor(), Z: wektor(), sun: wektor(), wys: uniform(10), baza: uniform(0),
    ladowisko: { rzeka: { brzegi } }, sianie: zegarSiania(() => 0) };
  const podstawa = cienPokrycia(u, zasiegRumoszu(p), skalaRumoszu(p));
  const r = rumosz(p, u, {}, podstawa, cienPokrycia(u, LAS));
  function ustaw(y = dol, wys = 10) {
    const s = probka(p, lon, y);
    u.Z.value.set(s.x, s.y, s.z).divideScalar(R);
    u.E.value.set(Math.sin(lon), 0, Math.cos(lon));
    u.N.value.crossVectors(u.Z.value, u.E.value);
    u.baza.value = s.h;
    u.wys.value = wys;
    u.sianie.nowaKlatka();
    assert.equal(r.ustaw(lon, y, wys, s), true);
    u.sianie.koniecKlatki();
    return s;
  }
  return { ...r, ustaw, brzegi };
}

function instancje({ geometry: g }) {
  const kopia = a => a.array.slice(0, g.instanceCount * a.itemSize);
  return { korzenie: kopia(g.attributes.korzen), osie: g.attributes.osPnia && kopia(g.attributes.osPnia) };
}

test('brzeg rzeki: F2 działa w miejscu, a po odlocie wracają te same pnie i otoczaki', () => {
  const { ustaw, brzegi, mesh, pnie, zwir } = okno();
  brzegi.value = 0;
  ustaw();
  const glazy = instancje(mesh);
  assert.ok(glazy.korzenie.length > 0);
  assert.ok(!pnie.visible && !zwir.visible);
  brzegi.value = 1;
  ustaw();
  assert.deepEqual(instancje(mesh), glazy);
  const nadRzeka = [pnie, zwir].map(instancje);
  function sprawdzBrzeg() {
    for (const m of [pnie, zwir]) assert.ok(m.visible && m.geometry.instanceCount > 0, m.name);
    assert.deepEqual([pnie, zwir].map(instancje), nadRzeka);
  }
  sprawdzBrzeg();
  brzegi.value = 0;
  ustaw();
  assert.ok(!pnie.visible && !zwir.visible);
  brzegi.value = 1;
  ustaw();
  sprawdzBrzeg();
  ustaw(dol, 3 * zasiegRumoszu(p));
  assert.ok(!pnie.visible && !zwir.visible);
  const suchy = ustaw(dol + 4000 / R);
  assert.ok(suchy.rzeka * krok > 3 * zasiegRumoszu(p));
  for (const m of [pnie, zwir]) {
    assert.equal(m.visible, false);
    assert.equal(m.geometry.instanceCount, 0);
  }
  ustaw();
  sprawdzBrzeg();
});

test('brzeg rzeki: oś powalonego drzewa ma nachylenie gruntu pod oboma końcami', () => {
  const { ustaw, pnie } = okno(), s = ustaw();
  const { korzen: a, osPnia: os } = pnie.geometry.attributes;
  let najwiekszyStok = 0;
  for (let j = 0; j < pnie.geometry.instanceCount; j++) {
    // Odtworzenie pozycji na kuli z lokalnego bufora okna.
    const x = s.x + a.getX(j), y = s.y + a.getY(j), z = s.z + a.getZ(j);
    const r = Math.sqrt(x * x + y * y + z * z), lon = Math.atan2(z, -x), lat = Math.asin(y / r);
    const e = os.getX(j), n = os.getY(j), stok = os.getZ(j), skala = os.getW(j);
    assert.ok(skala > 0 && Math.abs(e * e + n * n - 1) < 1e-6);
    const grunt = probka(p, lon, lat);
    assert.ok(Math.abs(grunt.rzeka * krok) < 30, 'pień w pasie brzegu');
    assert.ok(Math.abs(r - R - grunt.h) < skala * 0.5, 'pień spoczywa na ziemi');
    const dx = 4 * skala * e / (R * Math.cos(lat)), dy = 4 * skala * n / R;
    const h1 = probka(p, lon - dx, lat - dy).h, h2 = probka(p, lon + dx, lat + dy).h;
    assert.ok(Math.abs(h2 - h1 - 8 * skala * stok) < 0.01, 'różnica wysokości końców');
    najwiekszyStok = Math.max(najwiekszyStok, Math.abs(stok));
  }
  assert.ok(najwiekszyStok > 0.001, 'próbka obejmuje pochyłe pnie');
});

test('model pnia: pień biegnie wzdłuż X, a zwijane konary mają oddzielne trójkąty', () => {
  const g = okno().pnie.geometry, { position, normal, uv, kolor, losGalezi } = g.attributes;
  assert.ok(g.isInstancedBufferGeometry);
  for (const a of [position, normal, uv, kolor, losGalezi]) {
    assert.equal(a.count, position.count);
    assert.ok(a.array.every(Number.isFinite));
  }
  const n = new Vector3();
  for (let j = 0; j < normal.count; j++) assert.ok(Math.abs(n.fromBufferAttribute(normal, j).lengthSq() - 1) < 1e-5);
  g.computeBoundingBox();
  const rozmiar = g.boundingBox.getSize(new Vector3());
  assert.ok(rozmiar.x > Math.max(rozmiar.y, rozmiar.z));
  const grupy = new Set(), idx = g.index.array;
  assert.ok(idx.length > 0 && idx.length % 3 === 0);
  for (let i = 0; i < idx.length; i += 3) {
    const grupa = losGalezi.getX(idx[i]);
    assert.ok(Number.isInteger(grupa));
    grupy.add(grupa);
    assert.equal(losGalezi.getX(idx[i + 1]), grupa);
    assert.equal(losGalezi.getX(idx[i + 2]), grupa);
  }
  assert.ok(grupy.has(0) && grupy.size > 1);
});
