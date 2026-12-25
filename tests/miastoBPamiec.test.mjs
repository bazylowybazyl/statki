// Pamięć strony: kopie danych, które leżą na karcie, i dane obrazu okrętów po wczytaniu gry. Każde zwolnienie ma tu dowód, że nikt nie czyta
// oddanych danych w biegu: przy uszkodzeniach, zmianie poziomu, resecie i okręcie dodanym w bitwie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { PartiePlyt, ZasobyPlyt } from '../src/3d/okretySzkielet/partia.js';
import { wartosciDrgan } from '../src/3d/okretySzkielet/drganiaTSL.js';
import { DyszeOkretu, wylotyModelu } from '../src/3d/okretySzkielet/dysze3D.js';
import { LUK, POZA_FLOAT } from '../src/okrety-szkielet/plyty/mocowania.js';
import { oddajPartie } from '../src/okrety-szkielet/obraz/glb.js';
import { przygotujLuk } from '../src/okrety-szkielet/plyty/geometriaTrafien.js';
import { ScenaSzkieletu, wariantRzadki } from '../src/okrety-szkielet/scena.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { oddajDanePoWyslaniu, wyslijGeometrie, zwolnijGeometrie, zwolnijSiatke, zwolnijTeksture } from '../src/3d/tsl/kopiaCpu.js';
import { daneModelu } from './helpers/aiScena.mjs';

/** Karta na niby: trzyma kopię tego, co dostała, i pamięta każdą późniejszą wysyłkę. */
function karta() {
  const D = new WeakMap(), get = (o) => { let d = D.get(o); if (!d) D.set(o, d = {}); return d; }, bufor = (a) => (a.isInterleavedBufferAttribute ? a.data : a);
  const R = { wyslane: 0, bajty: 0, backend: { get }, _attributes: { update(a, typ) { assert.ok(typ === 1 || typ === 2); const b = bufor(a), d = get(b); if (d.buffer) return; assert.ok(b.array.length, 'na kartę poszła pusta tablica'); d.buffer = b.array.slice(); R.wyslane++; R.bajty += b.array.byteLength; } } };
  return R;
}
const kopia = (d) => ({ ...d, glb: { ...d.glb, partie: d.glb.partie.map((p) => ({ ...p })) } });

test('Atrybuty i tekstury: kopia odchodzi dopiero po wysłaniu, a three ma dalej typ, liczbę elementów i wymiary', () => {
  const r = karta(), g = new THREE.BufferGeometry(), I = new THREE.InterleavedBuffer(new Float32Array(40), 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(30), 3)); g.setAttribute('barwa', new THREE.BufferAttribute(new Uint8Array(40), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(12), 1));
  g.setAttribute('a', new THREE.InterleavedBufferAttribute(I, 2, 0)); g.setAttribute('b', new THREE.InterleavedBufferAttribute(I, 2, 2));
  assert.equal(zwolnijGeometrie(r, g), 0, 'nic nie jest na karcie'); assert.equal(g.attributes.position.array.length, 30);
  assert.ok(wyslijGeometrie(r, g)); assert.equal(r.wyslane, 4, 'przeplot idzie raz'); assert.equal(zwolnijGeometrie(r, g, ['barwa', 'index']), 120 + 160);
  assert.ok(g.attributes.position.array instanceof Float32Array && g.attributes.position.array.length === 0 && g.attributes.position.count === 10 && g.attributes.a.count === 10); assert.equal(g.index.array.length, 12); assert.equal(g.attributes.barwa.array.length, 40);
  assert.equal(zwolnijSiatke(r, { geometry: g }), 40 + 48); assert.equal(zwolnijSiatke(r, { geometry: g }), 0); assert.equal(g.index.count, 12); assert.equal(zwolnijSiatke(r, null), 0);
  assert.equal(wyslijGeometrie({}, g), false);
  const t = new THREE.DataTexture(new Uint8Array(64), 4, 4); assert.equal(zwolnijTeksture(r, t), 0); r.backend.get(t).texture = {}; assert.equal(zwolnijTeksture(r, t), 64); assert.ok(t.image.data === null && t.image.width === 4);
  // tekstura oddaje dane sama, w chwili wysłania (three woła `onUpdate`), także przy następnej porcji danych
  const s = oddajDanePoWyslaniu(new THREE.DataTexture(new Uint8Array(16), 2, 2)); assert.equal(s.image.data.length, 16); s.onUpdate(s); assert.equal(s.image.data, null); s.image.data = new Uint8Array(16); s.onUpdate(s); assert.equal(s.image.data, null);
  const src = readFileSync(new URL('../node_modules/three/build/three.webgpu.js', import.meta.url), 'utf8'); assert.match(src, /backend\.generateMipmaps\( texture \);\s*\}\s*if \( texture\.onUpdate \) texture\.onUpdate\( texture \);/, 'three woła onUpdate po wysłaniu i po mipmapach');
});

test('Wiązanie storage w three nie trzyma drugiej referencji do tablicy (Core3D._lekkieWiazaniaStorage)', async () => {
  // te same klasy co w three r183: strażnik pilnuje, że nadal wyglądają tak, jak je łatamy
  const src = readFileSync(new URL('../node_modules/three/build/three.webgpu.js', import.meta.url), 'utf8');
  assert.match(src, /class StorageBuffer extends Buffer \{[\s\S]{0,400}super\( name, attribute \? attribute\.array : null \)/); assert.match(src, /class NodeStorageBuffer extends StorageBuffer \{[\s\S]{0,1600}return this\.nodeUniform\.value\.array;/);
  class Bufor { constructor(b) { this._buffer = b; } get byteLength() { return this._buffer.byteLength; } get buffer() { return this._buffer; } }
  class Storage extends Bufor { constructor(a) { super(a ? a.array : null); this._attribute = a; this.isStorageBuffer = true; } get attribute() { return this._attribute; } }
  class Wezel extends Storage { constructor(n) { super(n.value); this.nodeUniform = n; } get attribute() { return this.nodeUniform.value; } get buffer() { return this.nodeUniform.value.array; } }
  const { Core3D } = await import('../src/3d/core3d.js'), wywolania = [], utils = { createBindGroup(g, l) { wywolania.push([g, l]); return 'grupa'; } };
  Core3D._lekkieWiazaniaStorage({ backend: { bindingUtils: utils } }); const uni = new Bufor(new Float32Array(4)), a = { array: new Float32Array(1000) }, b = new Wezel({ value: a });
  assert.equal(utils.createBindGroup({ bindings: [uni, b] }, 7), 'grupa'); assert.equal(wywolania[0][1], 7); assert.equal(b._buffer, null, 'wiązanie sprzed łaty też oddaje tablicę'); assert.equal(b.buffer, a.array); assert.equal(uni._buffer.length, 4, 'uniformy bez zmian');
  const c = new Wezel({ value: a }); assert.ok(!Object.hasOwn(c, '_buffer'), 'następne wiązania od razu bez kopii'); a.array = new Float32Array(1); assert.equal(c._buffer.length, 1, 'pole jest widokiem na bieżącą tablicę'); assert.equal(c.byteLength, 4);
  Core3D._lekkieWiazaniaStorage({ backend: { bindingUtils: utils } }); assert.doesNotThrow(() => utils.createBindGroup({ bindings: [c] }));
});

test('Pozycje partii to wycinki tablicy trafień, a pamięć zgięć powstaje dopiero przy zgiętej płycie', async () => {
  const d = await daneModelu('custos'), T = d.glb.trafienia, Z = T.zagiete; let w0 = 0;
  for (const p of d.glb.partie) { assert.equal(p.pos.buffer, T.pos.buffer); assert.equal(p.pos.length, p.wierzcholki * 3); assert.equal(p.pos.byteOffset, w0 * 12); w0 += p.wierzcholki; }
  assert.equal(w0 * 3, T.pos.length); assert.equal(Z.pos, T.pos);
  const lustro = new ScenaSzkieletu({ custos: d }, { gracz: 'custos', kukly: [], szkielet: 'rzadki', masy: 'gra', lustro: true }); assert.ok(lustro.gracz); if (Z.wygiete) return;   // inny test w tym procesie mógł już zgiąć ten model
  assert.ok(Z.bloki === null && Z.policzone === null && Z.ksztalt === null && Z.aabb === null, 'lustro strony nie rezerwuje nic');
  const o = d.M.nazwa.findIndex((_, i) => Z.triStart[i + 1] - Z.triStart[i] > 60), P = new Float32Array((o + 1) * POZA_FLOAT), b = o * POZA_FLOAT; P[b] = P[b + 5] = P[b + 10] = 1; P[b + LUK + 3] = 5; P[b + LUK + 8] = 1;
  const pola = Object.keys(Z).join(); przygotujLuk(Z, P, o, b); assert.equal(Object.keys(Z).join(), pola, 'obiekt nie zmienia kształtu w biegu'); assert.equal(Z.wygiete.length, T.pos.length); assert.equal(Z.aabb.length, 6 * d.M.n); assert.ok(Z.aabb[o * 6 + 3] > Z.aabb[o * 6]);
});

for (const [k, szklo] of [['custos', false], ['jacht-tn', true]]) test(`${k}: po oddaniu kopii okręt dostaje uszkodzenia, zmienia poziom, a drugi dochodzi w biegu`, async () => {
  const d = kopia(wariantRzadki(await daneModelu(k))), ukryte = new Set(wiezeModelu(d).filter((w) => w.ukryjCzesc).map((w) => w.o)), r = karta();
  const z = new ZasobyPlyt({ obiekty: 3 * d.M.n, wektoryPbr: 512, nowyWyglad: true }), wzor = new ZasobyPlyt({ obiekty: 3 * d.M.n, wektoryPbr: 512, nowyWyglad: true });
  const plik = (l) => { const b = readFileSync(`assets/lod3d/${k}-lod${l}.bin`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  for (const q of [z, wzor]) { q.geometria(d, ukryte, { fazaWorker: false }); for (const l of [.5, 1, 2]) q.dodajLod(d, l, plik(l)); }
  const g0 = z.geometrie.get(d.klucz), w0 = wzor.geometrie.get(d.klucz); assert.ok(g0.faza.gotowa); assert.equal(!!g0.szyby, szklo);
  // model czekający na fazę z workera zostaje nietknięty
  g0.faza.gotowa = false; assert.deepEqual(z.oddajKopie(r), { bajty: 0, czeka: 1 }); assert.equal(r.wyslane, 0); g0.faza.gotowa = true; assert.deepEqual(z.oddajKopie(r, 0), { bajty: 0, czeka: 1 });
  wylotyModelu(d); const oddane = oddajPartie(d), w = z.oddajKopie(r); assert.equal(w.czeka, 0); assert.ok(oddane > 1e6 && w.bajty > 1e6, `oddane ${oddane} i ${w.bajty}`); assert.equal(oddajPartie(d), 0); assert.deepEqual(z.oddajKopie(r), { bajty: 0, czeka: 0 });
  assert.throws(() => d.glb.partie[0].nor, new RegExp(`modelu ${k}: pole „nor” oddane po wczytaniu`)); assert.throws(() => d.glb.partie[0].idx, /oddane/); assert.ok(d.glb.partie[0].pos.length && d.glb.partie[0].material.name);
  // na karcie leży dokładnie to, co miała strona
  for (const l of [null, .5, 1, 2]) { const g = l === null ? g0.geo : g0.lod[l], q = l === null ? w0.geo : w0.lod[l]; for (const n of Object.keys(q.attributes)) { assert.equal(g.attributes[n].array.length, 0, n); assert.equal(g.attributes[n].count, q.attributes[n].count); assert.deepEqual(r.backend.get(g.attributes[n]).buffer, q.attributes[n].array, n); } assert.deepEqual(r.backend.get(g.index).buffer, q.index.array); assert.equal(g.index.array.length, l === null ? q.index.array.length : 0); }
  // okręt dodany w biegu (panel flot): nic nie czyta oddanych pól i nic nie idzie drugi raz na kartę
  const ile = r.wyslane, A = new PartiePlyt(z, d, wartosciDrgan(), ukryte), B = new PartiePlyt(wzor, d, wartosciDrgan(), ukryte); assert.ok(A.siatki.length >= 2); assert.equal(A.szyby !== null, szklo);
  const pelne = wariantRzadki(await daneModelu(k)), D = new DyszeOkretu({ d, stan: { M: d.M } }, {}, A.zasilanie); assert.deepEqual(D.glowne.map((n) => n.p), wylotyModelu({ ...pelne, glb: { ...pelne.glb } }).map((n) => n.p), 'wyloty dysz policzone przed oddaniem');
  // uszkodzenie: zgięta płyta przestawia indeks na stronie i wysyła zakres, tak samo jak bez oddawania
  const o = [...g0.podzial.podzielone].findIndex((v) => v), zegnij = (P) => { P.poza.fill(0); P.poza[o * POZA_FLOAT + LUK + 3] = 3; P.wyslij(0, d.M.n); }; assert.ok(o >= 0); zegnij(A); zegnij(B);
  assert.deepEqual(g0.geo.index.array, w0.geo.index.array); assert.equal(g0.geo.drawRange.count, w0.geo.drawRange.count); assert.ok(g0.geo.index.updateRanges.length > 0);
  // zmiana poziomu i powrót; oderwana płyta: złom bierze indeksy strony i wspólne atrybuty z karty
  for (const px of [10, 80, 200, 900]) { A.ustawLod(px); assert.ok(A.siatki[0].geometry.attributes.position.count > 0); } assert.equal(A.siatki[0].geometry, g0.geo);
  A.zlom.wybor[0] = 4 * o + 1; A.zlom._wypelnij(1, g0.zlom, g0.podzial); const zg = A.zlom.siatka.geometry; assert.ok(zg.drawRange.count > 0 && zg.index.array[0] < g0.geo.attributes.position.count); assert.equal(zg.attributes.position, g0.geo.attributes.position);
  A.zwolnij(); const C = new PartiePlyt(z, d, wartosciDrgan(), ukryte); assert.equal(C.siatki[0].geometry, g0.geo); assert.equal(r.wyslane, ile, 'geometria modelu nie wraca na kartę');
});
