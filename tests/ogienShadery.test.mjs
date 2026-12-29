// Kod karty dla ognia, dymu, wody (`dema/budowa-miasta/ogien*.js`) i płonącego lasu (`dema/ladowanie-cytadeli/pozarLasu.js`): buduje się bez GPU,
// nie czyta zmiennych przed przypisaniem i nie ma typu `void`.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { utworzOgienMiasta } from '../dema/budowa-miasta/ogienMiasta.js';
import { bledyPrzypisan } from './helpers/wgslPrzypisania.mjs';

globalThis.window ??= globalThis;
const renderer = new THREE.WebGPURenderer({ canvas: { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null } });
renderer.hasFeature = () => false;

test('skaner widzi zmienną przypisaną tylko w jednej gałęzi, a dwie gałęzie przepuszcza', () => {
  const kod = (srodek) => `fn main() {\n var a : f32;\n var b : f32;\n if ( x > 1.0 ) {\n  a = 1.0;\n }${srodek}\n b = a;\n}\n`;
  assert.equal(bledyPrzypisan(kod('')).length, 1);
  assert.deepEqual(bledyPrzypisan(kod(' else {\n  a = 2.0;\n }')), []);
  const petla = (koniec) => `fn main() {\n var a : f32;\n var b : f32;\n for ( var k : i32 = 0; k < ${koniec}; k ++ ) {\n  a = 1.0;\n  if ( x > 1.0 ) {\n   break;\n  }\n  b = 2.0;\n }\n`;
  assert.deepEqual(bledyPrzypisan(petla('4') + ' c = a;\n}\n'), [], 'pętla o stałych granicach wykona się choć raz');
  assert.equal(bledyPrzypisan(petla('4') + ' c = b;\n}\n').length, 1, 'po `break` już niekoniecznie');
  assert.equal(bledyPrzypisan(petla('n') + ' c = a;\n}\n').length, 1, 'granica z danych może być zerem');
  assert.equal(bledyPrzypisan('fn f() {\n let q = smoothstep( 0.9, 0.2, x );\n}').length, 1);
});

test('płomienie, iskry, dym i woda: poprawny kod w granicach karty', () => {
  const { atlasy } = JSON.parse(readFileSync(new URL('../assets/ogien/ogien.json', import.meta.url), 'utf8')), atlas = (opis) => ({ tekstura: Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), opis });
  const O = utworzOgienMiasta({ atlasy: { plomien: atlas(atlasy.plomien), dym: atlas(atlasy.dym) }, partie: new Map(), podloga: () => 0 });
  assert.equal(O.grupa.children.length, 4);
  for (const siatka of O.grupa.children) {
    const b = renderer.backend.createNodeBuilder(siatka, renderer);
    b.material = b.context.material = siatka.material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.build();
    for (const kod of [b.vertexShader, b.fragmentShader]) { assert.doesNotMatch(kod, /\b(NaN|undefined|Infinity)\b/, siatka.name); assert.deepEqual(bledyPrzypisan(kod), [], siatka.name); }
    assert.ok([...b.fragmentShader.matchAll(/@location\( \d+ \) \w+ :/g)].length <= 15, `${siatka.name}: za dużo zmiennych między etapami`);
  }
});

test('płonący las: kernele, kora, liście i obrazki mają poprawny kod', { skip: !existsSync('assets/las/buk.bin') }, async () => {
  // `If` ze strzałką bez klamer zwraca węzeł, a TSL robi z niego zmienną typu `void`. Cały shader pada wtedy dopiero w przeglądarce i znikają wszystkie drzewa.
  const { float, texture3D, uniform, vec3 } = await import('three/tsl'), { gestyLas, rozpakujGestyLas } = await import('../dema/planeta-seamless/gestyLas.js'), { DALEKI_LAS, cienPokrycia, zegarSiania } = await import('../dema/planeta-seamless/roslinnosc.js');
  const { parametryLasu } = await import('../dema/planeta-seamless/dalekiLas.js'), { oddzialywanie } = await import('../dema/ladowanie-cytadeli/oddzialywanie.js'), { utworzTerenMiasta } = await import('../dema/budowa-miasta/terenMiasta.tsl.js'), { PoleZabudowy } = await import('../src/game/cityBuilder/terenBudowy.js');
  const { PLACE_M, PLACE_T } = await import('../src/data/formatTerenu.js'), { przygotujPole } = await import('../src/game/planeta21/pole.js'), R = 5675000, w = 32, h = 16;
  const p = przygotujPole({ width: w, height: h, data: new Uint8Array(w * h * 4), heightM: new Int16Array(w * h).fill(700), temp: new Uint8Array(w * h).fill(150), moist: new Uint8Array(w * h).fill(130) }, R, 21); assert.ok(PLACE_M && PLACE_T);
  const bin = readFileSync('assets/las/buk.bin'), las = rozpakujGestyLas(JSON.parse(readFileSync('assets/las/buk.json', 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length), {}), obraz = () => new THREE.DataTexture(new Uint8Array(4), 1, 1);
  const kamera = new THREE.PerspectiveCamera(50, 1.8, 1, 9000), gaz = new THREE.Storage3DTexture(4, 4, 4), efekty = oddzialywanie({ oslona: { r: 104 }, hamulce: [] }, R, { gaz: q => texture3D(gaz, q.div(576).add(0.5), 0) });
  utworzTerenMiasta(new PoleZabudowy(), null).haki(efekty.ladowisko);
  const u = { E: uniform(new THREE.Vector3(1, 0, 0)), N: uniform(new THREE.Vector3(0, 1, 0)), Z: uniform(new THREE.Vector3(0, 0, 1)), baza: uniform(700), wys: uniform(300), sun: uniform(new THREE.Vector3(0.3, 0, 0.95)), czas: uniform(0), kamera, sianie: zegarSiania(() => 0), dalekiLas: parametryLasu(true, true), ladowisko: efekty.ladowisko };
  const L = gestyLas(p, u, { ...las, tekstury: { liscie: obraz(), obrazki: obraz(), obrazkiN: obraz() } }, obraz(), { cien: () => float(1), widok: (lok, barwa) => barwa }, cienPokrycia(u, 920), cienPokrycia(u, DALEKI_LAS, null, 0.31), { odstepSiatki: d => d.mul(0.01), wagaSiatki: () => float(1), atmosfera: () => vec3(0.5) });
  const kernele = [], kody = []; L.krok.warm({ renderer: { compute: k => kernele.push(...[k].flat()) } });
  for (const k of kernele) { const b = renderer.backend.createNodeBuilder(k, renderer); b.build(); kody.push([k.name, b.computeShader]); }
  for (const o of L.obiekty) { const b = renderer.backend.createNodeBuilder(o, renderer); b.material = b.context.material = o.material; b.scene = new THREE.Scene(); b.camera = kamera; b.build(); kody.push([o.material.name, b.vertexShader], [o.material.name, b.fragmentShader]); }
  assert.ok(kody.length >= 8 && kody.some(([, kod]) => /ozarKory/i.test(kod)), 'to naprawdę las z pożarem');
  for (const [nazwa, kod] of kody) { assert.doesNotMatch(kod, /:\s*void\b/, nazwa); assert.doesNotMatch(kod, /\b(NaN|undefined|Infinity)\b/, nazwa); assert.deepEqual(bledyPrzypisan(kod), [], nazwa); }
});
