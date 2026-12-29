import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, attribute, float, floor, lights, uniform, varying, vec3, vec4 } from 'three/tsl';
import { tlumaczRysunek } from './helpers/wgslPiksel.mjs';
import { KROK_PROGU, LOSOW, NAJKROCEJ, PROB, PROBA, goniPostep, ileZajetych, kodOkien, losLokalu, progZajetych, stanProby } from '../src/game/cityBuilder/oknaDomu.js';
import { SwiatloMiasta, swiatloOkien } from '../src/game/cityBuilder/swiatloMiasta.js';

const lokale = Uint32Array.from({ length: 44 }, (_, k) => 1 + 64 * (k % 8) + 4096 * (k >> 3));
const swieca = (udzial, ziarno, L = lokale) => { const p = progZajetych(L, ziarno, udzial); return [...L].filter((id) => losLokalu(id, ziarno) < p); };

test('świeci tyle mieszkań, ile jest zajętych, a nowe dochodzą po jednym', () => {
  for (const ziarno of [0.137, 0.52, 0.901, 0.33333]) {
    let przed = [];
    for (let n = 0; n <= 44; n++) {
      const teraz = swieca(n / 44, ziarno);
      assert.equal(teraz.length, n, `ziarno ${ziarno}, ${n} mieszkań`);
      assert.ok(przed.every((id) => teraz.includes(id)), 'nikt nie gaśnie, gdy ktoś się wprowadza');
      przed = teraz;
    }
  }
  assert.equal(ileZajetych(0.001, 44), 1, 'jeden człowiek to jedno okno');
  assert.notDeepEqual(swieca(0.3, 0.2), swieca(0.3, 0.7), 'każdy dom zapala inne okna');
  assert.equal(progZajetych([], 0.4, 0), 0); assert.equal(progZajetych([], 0.4, 0.1), LOSOW);
});

test('kod okien mieści się w liczbie float32 razem z flagami rysunku i cienia', () => {
  for (const nr of [0, 1, PROB]) for (const prog of [0, 1, 77777, LOSOW - 1, LOSOW]) for (const flagi of [0, 1, 2, 3]) {
    const w = Math.fround(flagi + 4 * kodOkien(prog, nr)), kod = Math.floor(w / 4), p = Math.floor(kod / KROK_PROGU);
    assert.deepEqual([w - 4 * kod, p, kod - p * KROK_PROGU - 1], [flagi, prog, nr]);
  }
});

test('próba prądu: od dołu do góry, trzy miękkie mrugnięcia, na końcu ciemno; nigdy ponad 3 razy na sekundę', () => {
  assert.deepEqual(stanProby(0), { czolo: 0, moc: 0 }); assert.ok(stanProby(1).moc === 0);
  assert.ok(stanProby(0.2).czolo > 0.4 && stanProby(0.2).czolo < 0.7 && stanProby(0.45).czolo > 1);
  // dolinki mocy między końcem wzrostu a gaśnięciem i największy skok w klatce 1/60 s
  const kroki = Math.round(PROBA.czas * 60), moc = Array.from({ length: kroki + 1 }, (_, k) => stanProby(k / kroki).moc);
  const dolki = moc.filter((v, k) => k && k / kroki < PROBA.do && v < moc[k - 1] && v <= moc[k + 1]).length;
  assert.equal(dolki, PROBA.mrugniec);
  assert.ok(Math.max(...moc.slice(2).map((v, k) => Math.abs(v - moc[k + 1]))) < 0.12, 'bez ostrego błysku');
  // gra 3×: obraz goni postęp, ale nie szybciej niż w `NAJKROCEJ` sekund
  let p = 0, t = 0; while (p < 1) { t += 1 / 60; p = goniPostep(p, Math.min(1, 3 * t / PROBA.czas), 1 / 60); }
  assert.ok(t > NAJKROCEJ - 0.05); assert.ok(PROBA.mrugniec / ((PROBA.do - PROBA.od) * NAJKROCEJ) < 3);
  assert.equal(goniPostep(0.5, 0.5, 9), 0.5, 'pauza zatrzymuje próbę');
});

test('materiał budowli: los lokalu liczy karta, bez nowego próbnika i bufora', async () => {
  const { materialTn } = await import('../dema/budowa-miasta/materialTn.js'), { brylaSzybyTn } = await import('../dema/budowa-miasta/budowleTn.js');
  const U = { uNoc: uniform(0), uZasilanie: uniform(1), uOkna: uniform(0) }, g = new THREE.InstancedBufferGeometry(), w = brylaSzybyTn();
  for (const [k, a] of Object.entries(w.geo.attributes)) g.setAttribute(k, a);
  g.setIndex(w.geo.index);
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(24), 12, 1);
  for (const [n, o] of [['iBmA', 0], ['iBmB', 4], ['iBmC', 8]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, o));
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas }), L = new THREE.DirectionalLight(); renderer.hasFeature = () => false;
  for (const druk of [false, true]) {
    const material = materialTn(U, { giecie: true, druk }), scena = new THREE.Scene(), b = renderer.backend.createNodeBuilder(new THREE.Mesh(g, material), renderer); scena.add(L);
    b.material = b.context.material = material; b.scene = scena; b.camera = new THREE.PerspectiveCamera(); b.lightsNode = lights([L]); b.build();
    const f = b.fragmentShader;
    assert.match(f, /probyPradu/); assert.ok(!/\bNaN\b|Infinity|undefined/.test(f + b.vertexShader));
    // te same liczby co w `losLokalu`: karta i procesor muszą wybrać te same okna
    for (const k of ['2654435761u', '2246822519u', '3266489917u', '>> 15u', '>> 13u', '65536.0']) assert.ok(f.includes(k), k);
    assert.equal([...f.matchAll(/var \w+ : sampler/g)].length, 2);
    const przejscia = [...b.vertexShader.slice(0, b.vertexShader.indexOf('fn main')).matchAll(/@location\( \d+ \)(?=[^\n]*(v\w+|nodeVarying\d+))/g)].length;
    assert.ok(przejscia <= 16, `zmiennych między wierzchołkiem a pikselem: ${przejscia}`);
  }
});

test('każda tafla jednego mieszkania ma ten sam stan, o każdej porze wieczoru', async () => {
  const { losZapalania, mocOkien, oknaDomu, zapalone } = await import('../dema/budowa-miasta/zapalanie.tsl.js'), { hasz31 } = await import('../dema/budynki-miasta/material.js');
  const U = { uNoc: uniform(1), uOkna: uniform(1) }, g = new THREE.BufferGeometry(), ziarno = 0.137, noc = [0.2, 0.5, 0.8, 1];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('dane', new THREE.BufferAttribute(new Float32Array(12), 4));
  // (kod okien, numer lokalu, miejsce na ścianie): ta sama droga, którą w `materialTn` idzie moc okna
  const d = varying(attribute('dane', 'vec4'), 'vDane'), material = new THREE.NodeMaterial();
  material.fragmentNode = Fn(() => {
    const O = oknaDomu(d.x, float(ziarno)), kratka = hasz31(vec3(floor(d.z.div(3)), floor(d.w.div(3)), 11.4));
    return vec4(...noc.map((o) => mocOkien(O, zapalone({ uOkna: float(o) }, losZapalania(O, kratka, d.y, float(ziarno), float(1))), O.zajety(d.y), d.w, U.uNoc)));
  })();
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } }, renderer = new THREE.WebGPURenderer({ canvas }); renderer.hasFeature = () => false;
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(g, material), renderer); b.material = b.context.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.lightsNode = lights([]); b.build();
  const R = tlumaczRysunek(b.fragmentShader), we = R.wejscia.find((q) => q.n === 4 && !q.wbudowane), I = new Float32Array(R.rozmiarWe), W = new Float32Array(R.rozmiarWy);
  const O = { g: new Float32Array(4), bufory: {}, tekstury: {}, uniformy: Object.fromEntries(R.uniformy.map((n) => [n, 1])) };
  const moc = (w, id, x, z) => { I.set([w, id, x, z], we.od); R.f(I, O, W, null); return [...W.slice(0, 4)]; };
  for (const udzial of [0, 0.2, 0.45, 1]) {
    const w = 3 + 4 * kodOkien(progZajetych(lokale, ziarno, udzial)); let jasnych = 0;
    for (const id of lokale) {
      const wzor = moc(w, id, 0.1, 3.4);
      for (let x = 0.1; x < 14; x += 1.3) for (const z of [3.4, 4.6, 5.9, 6.3]) assert.deepEqual(moc(w, id, x, z), wzor, `udział ${udzial}, lokal ${id}: okno w kawałkach`);
      assert.equal(wzor[3], losLokalu(id, ziarno) < progZajetych(lokale, ziarno, udzial) ? 1 : 0); jasnych += wzor[3];
    }
    assert.equal(jasnych, Math.round(udzial * 44));
  }
  // dom bez podanych mieszkańców zostaje przy kratce
  assert.ok(new Set([0, 3, 6, 9, 12, 15].map((x) => moc(3, 1, x + 0.1, 3.4)[1])).size > 1);
});

test('partia: kod trafia do rekordu, null oddaje dawny, a próba nie przepisuje rekordów co klatkę', async (t) => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { utworzBudynki } = await import('../dema/budowa-miasta/budynki3D.js');
  const lod = (nazwa) => {      // 6 okien po jednym na lokal
    const n = 24, poz = new Float32Array(n * 3), rola = new Float32Array(n * 2), idx = [];
    for (let k = 0; k < 6; k++) { for (let v = 0; v < 4; v++) { poz.set([k * 2 + (v & 1), (k >> 1) * 3 + (v >> 1) * 2, 0], (k * 4 + v) * 3); rola.set([4, 1 + 64 * k], (k * 4 + v) * 2); } idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 1, k * 4 + 3, k * 4 + 2); }
    const g = new THREE.BufferGeometry(), a = (nz, d, s) => g.setAttribute(nz, new THREE.BufferAttribute(d, s));
    a('position', poz, 3); a('normal', new Float32Array(n * 3).fill(0.577), 3); a('uv', new Float32Array(n * 2), 2); a('uv1', new Float32Array(n * 2), 2); a('color', new Float32Array(n * 4).fill(0.5), 4); a('_rola', rola, 2); a('_par', new Float32Array(n * 3).fill(1), 3);
    g.setIndex(idx); return Object.assign(new THREE.Mesh(g), { name: nazwa });
  };
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => { const scene = new THREE.Group(); scene.add(lod('lod0'), lod('lod1')); return { scene }; });
  t.mock.method(globalThis, 'fetch', async (adres) => ({ ok: true, json: async () => (/spis\.json/.test(adres) ? { umowa: 'tn-1', modele: ['tn-pz-proba'] } : { umowa: 'tn-1', modele: [] }) }));
  const U = { uNoc: uniform(0), uZasilanie: uniform(1) }, widzi = [];
  const B = await utworzBudynki({ mat: { U }, katalog: { pierzeje: [], wieze: [], dzialki: [] }, tn1: true, druk: true, uwaga: () => {}, poZapisie: (P, d, z, okna) => widzi.push(okna?.('d0')) });
  await B.dolozBudowleTn(['tn-pz-proba']);
  const P = B.partie.get('tn-pz-proba'), W = (k) => P.pa.dane[k * P.pa.rek + 11], dom = (k) => ({ id: 'd' + k, klocek: 'x', model: 'tn-pz-proba', x: 40 * k, y: 0, obrot: 0 });
  B.zmien([dom(0), dom(1)]);
  assert.deepEqual([W(0), W(1)], [3, 3], 'bez mieszkańców rekord jak dawniej');
  B.ustawMieszkancow('d0', 0.5);
  const ile = () => { const kod = Math.floor(W(0) / 4), p = Math.floor(kod / KROK_PROGU), z = P.pa.dane[4]; return [1, 65, 129, 193, 257, 321].filter((id) => losLokalu(id, z) < p).length; };
  assert.equal(ile(), 3); assert.equal(W(0) % 4, 3); assert.equal(W(1), 3); assert.equal(widzi.at(-1), 0.5);
  B.ustawMieszkancow('d0', 0); assert.equal(ile(), 0); assert.ok(W(0) > 3);
  B.ustawMieszkancow('d0', null); assert.equal(W(0), 3); assert.equal(widzi.at(-1), undefined);
  // próba prądu
  assert.equal(B.ustawProbePradu('d0', 0, 0), true);
  const zapisow = widzi.length, w0 = W(0); assert.equal(Math.floor(w0 / 4) % KROK_PROGU, 2, 'pierwsze miejsce próby');
  for (let k = 1; k < 60; k++) B.ustawProbePradu('d0', k / 60, k * 80);
  assert.equal(widzi.length, zapisow); assert.equal(W(0), w0);
  B.ustawProbePradu('d0', null); assert.equal(W(0), 3);
  for (let k = 0; k < 3 * PROB; k++) { assert.ok(B.ustawProbePradu('d1', 0.1, k)); B.zmien([], [dom(1)]); B.zmien([dom(1)]); }      // zburzony w trakcie próby oddaje miejsce
  assert.equal(B.ustawProbePradu('nie-ma', 0.1, 0), false);
});

test('światło na ulicy: okna słabną z mieszkańcami, pusty dom nie świeci, bez danych zostaje jak było', () => {
  const okno = [0, -6, 5, 1, 0, -1, 0, 30, 5, 4, 3, 2], lampa = [3, -6, 3, 1, 0, 0, -1, 20, 2, 2, 1, 0], model = { x0: -5, y0: -5, w: 10, h: 10, wys: new Float32Array(100).fill(12), barwa: [0.5, 0.5, 0.5], zrodla: Float32Array.from([...okno, ...lampa]) };
  const dom = (okna) => { const S = new SwiatloMiasta(); S.postaw('d', { x: 0, y: 0, obrot: 0, model, ...(okna === undefined ? {} : { okna }) }); return S.rzeczy.get('d').zrodla; };
  dom().forEach((v, k) => assert.ok(Math.abs(v - model.zrodla[k]) < 1e-3, `liczba ${k}`));
  const pusty = dom(swiatloOkien(0)); assert.ok(pusty[7] === 0 && pusty[8] === 0 && pusty[19] === 0);
  const pol = dom(swiatloOkien(0.25)); assert.ok(pol[8] < 5 && pol[7] < 30 && pol[7] > 0); assert.equal(pol[20], 2, 'lampa przy wejściu świeci, gdy ktoś tu mieszka');
  assert.equal(swiatloOkien(undefined), undefined); assert.equal(swiatloOkien(0.01), swiatloOkien(0.1));
});
