import { readFileSync } from 'node:fs';
// Światło miasta: uproszczony model, bloki, źródła i wzorzec promieni na procesorze. Kod karty sprawdza osobny test na dole pliku.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KLOSZE, ObiegSlonca, SIATKA, SwiatloMiasta, WYSOKOSCI, hasz31, jasnoscRoli, latarnieDrog, latarniePropow, modelSwiatla, pietro, warstwa, zasieg, zrodlaModelu } from '../src/game/cityBuilder/swiatloMiasta.js';
import { natezenie, przeszkoda, swiatloZrodel, wolnyPunkt } from '../src/game/cityBuilder/swiatloMiastaPromien.js';

/** Prostopadłościan z trójkątów, opcjonalnie z neonem (rola 19) na ścianie +x. */
function pudlo(x0, x1, y0, y1, h, neon = false) {
  const pos = [], idx = [], rola = [], quad = (a, b, c, d, r) => { const v = pos.length / 3; pos.push(...a, ...b, ...c, ...d); rola.push(r, r, r, r); idx.push(v, v + 1, v + 2, v, v + 2, v + 3); };
  quad([x0, y0, 0], [x1, y0, 0], [x1, y0, h], [x0, y0, h], 0); quad([x1, y0, 0], [x1, y1, 0], [x1, y1, h], [x1, y0, h], 0);
  quad([x1, y1, 0], [x0, y1, 0], [x0, y1, h], [x1, y1, h], 0); quad([x0, y1, 0], [x0, y0, 0], [x0, y0, h], [x0, y1, h], 0);
  quad([x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h], 6);
  if (neon) quad([x1 + 0.1, -4, 3], [x1 + 0.1, 4, 3], [x1 + 0.1, 4, 5], [x1 + 0.1, -4, 5], 19);
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx), rola: (v) => rola[v], wewn: () => false, kol: (v, o) => { o[0] = 0.25; o[1] = 0.2; o[2] = 0.15; }, par: (v, o) => { o[0] = 8; o[1] = 1; o[2] = 0; } };
}
const model = (...a) => { const q = pudlo(...a); return modelSwiatla({ bryla: q, swiatlo: q }); };
/** Ulica wzdłuż y między dwiema pierzejami: neon na zachodniej, zaułek za wschodnią. */
function ulica() {
  const S = new SwiatloMiasta();
  S.postaw('zachod', { x: -20, y: 0, obrot: 0, model: model(-10, 10, -30, 30, 20, true) });
  S.postaw('wschod', { x: 20, y: 0, obrot: 0, model: model(-10, 10, -30, 30, 20) });
  S.odswiezBryly();
  return S;
}
const wszystkie = (S) => [...S.rzeczy.values()].flatMap((q) => [...q.zrodla]);

test('model: rzut budynku, neon w jednym źródle ściany, rurka nie zasłania', () => {
  const m = model(-10, 10, -30, 30, 20, true);
  assert.deepEqual([m.w, m.h, Math.max(...m.wys), m.wys.filter((v) => v === 20).length], [21, 60, 20, 1200]);
  assert.ok(m.zrodla.length >= 12);
  for (let o = 0; o < m.zrodla.length; o += 12) { assert.ok(m.zrodla[o + 4] > 0.99, 'świeci od ściany'); assert.ok(m.zrodla[o + 8] > 5 * m.zrodla[o + 9], 'magenta'); }
});
test('model: daszek nad chodnikiem nie robi ściany do ziemi, a gruby przewieszony blok tak', () => {
  const plyta = (z0, z1) => { const pos = [], idx = []; for (const [z, gora] of [[z0, false], [z1, true]]) { const v = pos.length / 3; pos.push(0, 0, z, 6, 0, z, 6, 6, z, 0, 6, z); idx.push(...(gora ? [v, v + 1, v + 2, v, v + 2, v + 3] : [v, v + 2, v + 1, v, v + 3, v + 2])); } return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) }; };
  assert.equal(Math.max(...modelSwiatla({ bryla: plyta(5, 5.6) }).wys), 0);
  assert.equal(Math.max(...modelSwiatla({ bryla: plyta(5, 25) }).wys), 25);
});
test('model: lampy pasażu pod szklanym dachem nie zabierają miejsca szyldom od ulicy', () => {
  const q = pudlo(-30, 30, -30, 30, 20, true), pos = [...q.pos], idx = [...q.idx], ile = pos.length / 3;
  for (let x = -20; x < 20; x += 10) for (let y = -20; y < 20; y += 10) { const v = pos.length / 3; pos.push(x, y, 3, x + 8, y, 3, x + 8, y + 8, 3, x, y + 8, 3); idx.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  const s = { ...q, pos: Float32Array.from(pos), idx: Uint32Array.from(idx), rola: (v) => (v < ile ? q.rola(v) : 19) }, m = modelSwiatla({ bryla: s, swiatlo: s });
  assert.equal(Math.max(...m.wys), 20);
  assert.ok(m.zrodla.length > 0);
  for (let k = 0; k < m.zrodla.length; k += 12) assert.ok(m.zrodla[k] > 30 && m.zrodla[k + 4] > 0.9, 'świeci sam neon na ścianie od ulicy');
  // ta sama lampa metr pod powierzchnią lądowiska zostaje: świeci w górę
  const plytko = pudlo(-30, 30, -30, 30, 4), pp = [...plytko.pos], v = pp.length / 3; pp.push(0, 0, 2.4, 8, 0, 2.4, 8, 8, 2.4, 0, 8, 2.4);
  const l = { ...plytko, pos: Float32Array.from(pp), idx: Uint32Array.from([...plytko.idx, v, v + 1, v + 2, v, v + 2, v + 3]), rola: (k) => (k < v ? plytko.rola(k) : 19) };
  assert.equal(modelSwiatla({ bryla: l, swiatlo: l }).zrodla.length, 12);
});
test('neon świeci na ulicę i ścianę naprzeciwko swoją barwą, a za budynkiem jest ciemno', () => {
  const S = ulica(), Z = wszystkie(S), w = (P, n) => natezenie(swiatloZrodel(S, P, Z), n);
  const chodnik = w([4, 0, 0.2], [0, 0, 1]), sciana = w([9, 0, 4], [-1, 0, 0]), zaulek = w([34, 0, 0.2], [0, 0, 1]), plecy = w([9, 0, 4], [1, 0, 0]);
  assert.ok(chodnik[0] > 0.01 && chodnik[0] > 4 * chodnik[1], `chodnik ${chodnik}`);
  assert.ok(sciana[0] > chodnik[0], 'ściana naprzeciwko dostaje światło na wprost');
  assert.ok(plecy[0] < 0.02 * sciana[0], 'powierzchnia odwrócona od neonu jest ciemna');
  assert.equal(Math.max(...zaulek), 0);
});
test('marsz promienia trafia w ścianę, ziemię i niebo', () => {
  const S = ulica();
  assert.ok(Math.abs(przeszkoda(S, [0, 0, 5], [1, 0, 0], 100) - 10) < 0.01);
  assert.ok(Math.abs(przeszkoda(S, [0, 0, 5], [0, 0.6, -0.8], 100) - 6.25) < 1e-6);
  assert.equal(przeszkoda(S, [0, 0, 5], [0, 0, 1], 100), Infinity);
  assert.equal(przeszkoda(S, [0, 0, 25], [1, 0, 0], 100), Infinity, 'nad dachem jest wolno');
});
test('piętra maksimów zgadzają się z oczkami', () => {
  const S = ulica();
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(pietro), [0, 1024, 1280, 1344, 1360, 1364]);
  for (const b of S.bloki.values()) { const o = b.slot * SIATKA.PIETRA, m = Math.max(...S.wysokosci.subarray(o, o + 1024).map((v) => v & 65535)); assert.equal(S.wysokosci[o + 1364], m); }
  assert.equal(S.wysokosc(-20, 0), 20); assert.equal(S.wysokosc(0, 0), 0);
});
test('zmiana jednego domu liczy tylko bloki w zasięgu światła, a rozbiórka oddaje miejsce', () => {
  const S = ulica(); S.kolejka.clear();
  for (let k = 0; k < 40; k++) S.postaw('daleki' + k, { x: 1500 + k * 60, y: 900, obrot: 0, model: model(-10, 10, -10, 10, 15) });
  const blokow = S.bloki.size; S.kolejka.clear();
  S.postaw('nowy', { x: 0, y: 200, obrot: 0.4, model: model(-10, 10, -10, 10, 15, true) });
  assert.ok(S.kolejka.size <= 16, `brudnych ${S.kolejka.size}`);
  assert.ok([...S.kolejka.values()].every((v) => v === 2));
  S.zdejmij('nowy');
  assert.equal(S.bloki.size, blokow);
  assert.equal(S.wolne.length + S.bloki.size, SIATKA.SLOTOW);
  for (const k of [...S.rzeczy.keys()]) S.zdejmij(k);
  assert.equal(S.bloki.size, 0); assert.ok(S.tabela.every((v) => v === 0));
});
test('stojące miasto niczego nie liczy', () => {
  const S = ulica(); let n = 0;
  while (S.kolejka.size) { n += S.wez(4, 0, 0).length; assert.ok(n < 200); }
  assert.equal(S.wez(4, 0, 0).length, 0);
});
test('blok dostaje każde źródło, które do niego sięga', () => {
  const S = ulica(), Z = wszystkie(S);
  for (const b of S.bloki.values()) {
    const maja = S.zrodlaBloku(b).length / 12; let ma = 0;
    for (let o = 0; o < Z.length; o += 12) { const x = SIATKA.X0 + b.i * 64, y = SIATKA.X0 + b.j * 64, dx = Math.max(x - Z[o], 0, Z[o] - x - 64), dy = Math.max(y - Z[o + 1], 0, Z[o + 1] - y - 64); if (Math.sqrt(dx * dx + dy * dy) < Z[o + 7]) ma++; }
    assert.equal(maja, ma);
  }
});
test('punkt w bryle schodzi na wolne miejsce', () => {
  const S = ulica();
  const p = wolnyPunkt(S, 11, 0, 0.2); assert.ok(p && p[0] < 10 && S.wysokosc(p[0], p[1]) === 0);
  // w środku szerokiej bryły sonda staje nad dachem, a nie zostaje pusta: od tego były czarne plamy na dachach
  const h = S.wysokosc(-20, 0), q = wolnyPunkt(S, -20, 0, 0.2); assert.ok(h > 0 && q[0] === -20 && q[2] > h);
  assert.ok(wolnyPunkt(S, 14, 0, h - 1, 4, h + 5)[2] > h, 'niski dach wygrywa z dalekim oczkiem');
});
test('latarnie: po obu stronach, równy odstęp przez węzły, nic w tunelu', () => {
  const w = (x, z = 0) => ({ x, y: 0, ...(z ? { z } : {}) });
  const q = latarnieDrog({ wezly: [w(0), w(40), w(75), w(300)], krawedzie: [{ a: 0, b: 1, klasa: 'ulica' }, { a: 2, b: 1, klasa: 'ulica' }, { a: 2, b: 3, klasa: 'ulica' }] });
  assert.equal(q.length, 1);
  const xs = []; for (let o = 0; o < q[0].zrodla.length; o += 24) xs.push(q[0].zrodla[o]);
  assert.equal(xs.length, 10); for (let k = 1; k < xs.length; k++) assert.ok(Math.abs(Math.abs(xs[k] - xs[k - 1]) - 30) < 1e-3);
  assert.equal(latarnieDrog({ wezly: [w(0, -6), w(200, -6)], krawedzie: [{ a: 0, b: 1, klasa: 'ulica' }] }).length, 0);
  // droga schodzi pod ziemię: ten sam rytm w wykopie, koniec przy portalu (5,4 m gruntu nad jezdnią), lampa stale 8 m nad gruntem
  const zjazd = { wezly: [w(0), w(120), w(240, -6), w(400, -6)], krawedzie: [0, 1, 2].map((i) => ({ a: i, b: i + 1, klasa: 'ulica' })) };
  const lampy = (teren) => { const z = latarnieDrog(zjazd, teren)[0].zrodla, out = []; for (let o = 0; o < z.length; o += 24) { out.push(Math.round(z[o])); assert.equal(z[o + 2], 8); } return out.sort((a, b) => a - b); };
  assert.deepEqual(lampy(), [15, 45, 75, 105, 135, 165, 195, 225]);
  // na zboczu grunt rośnie szybciej, niż droga schodzi, więc portal i ostatnia latarnia są bliżej
  assert.deepEqual(lampy({ baza: () => 100, punkt: (x) => ({ z: 100 + Math.max(0, x - 150) * 0.1 }) }), [15, 45, 75, 105, 135, 165]);
});
test('warstwy sond odwracają wzór wysokości, zasięg nie wychodzi poza blok', () => {
  WYSOKOSCI.slice(1).forEach((h, k) => assert.ok(Math.abs(warstwa(h) - k - 1) < 1e-9));
  assert.ok(zasieg(1e6, 0, 0) <= SIATKA.ZASIEG && SIATKA.ZASIEG < SIATKA.BLOK); assert.equal(zasieg(0.01, 0, 0), 0);
  for (let k = 0; k < 50; k++) { const h = hasz31(k, 0.37 * k, 6.1); assert.ok(h >= 0 && h < 1); }
});

test('obieg Słońca: krok 3°, całe miasto porcjami od najbliższych, przewijanie nie robi zaległości', () => {
  const S = ulica(); for (const b of S.bloki.values()) b.gotowy = true;
  const kier = (st) => [Math.sin(st * Math.PI / 180), 0, Math.cos(st * Math.PI / 180)], bieg = (naS, sekund, fps = 60) => {
    const O = new ObiegSlonca(); O.odRazu(kier(0)); let maks = 0; const byly = [], kroki = []; let ost = 0;
    for (let i = 1; i <= sekund * fps; i++) { const k = naS * i / fps; if (O.krok(kier(k), 1 / fps, true, S.bloki.values(), 0, 0)) { kroki.push(k - ost); ost = k; byly.push([]); } const w = O.wez(1 / fps, 8, () => 1); maks = Math.max(maks, w.length); byly.at(-1)?.push(...w); }
    return { O, maks, byly, kroki };
  };
  const a = bieg(0.2, 40); assert.equal(a.O.obiegow, 2); a.kroki.forEach((k) => assert.ok(k >= 3 && k < 3.05, `krok ${k}`));
  assert.equal(new Set(a.byly[0]).size, S.bloki.size); assert.equal(a.byly[0].length, S.bloki.size); assert.ok(a.maks <= 2, `na klatkę ${a.maks}`);
  const od = (b) => (SIATKA.X0 + (b.i + 0.5) * 64) ** 2 + (SIATKA.X0 + (b.j + 0.5) * 64) ** 2; assert.ok(od(a.byly[0][0]) <= od(a.byly[0].at(-1)));
  const szybko = bieg(40, 2); assert.ok(szybko.O.obiegow <= 3 && szybko.maks <= 8);
  const O = new ObiegSlonca(); O.odRazu(kier(0));
  assert.equal(O.krok(kier(50), 0.016, false, S.bloki.values(), 0, 0), false, 'nocą nie liczy');
  for (let i = 0; i < 100; i++) assert.equal(O.krok(kier(0), 0.016, true, S.bloki.values(), 0, 0), false, 'Słońce stoi, nic się nie liczy');
  let r = 0; for (let i = 0; i < 100; i++) r += O.krok(kier(1), 0.016, true, S.bloki.values(), 0, 0); assert.equal(r, 1, 'Słońce stanęło między krokami');
});

test('karta: dziewięć kerneli w limitach, stojące miasto nic nie zleca, dom zleca tylko sąsiedztwo', async () => {
  const { atrapaGpu } = await import('./helpers/atrapaGpu.mjs'), A = atrapaGpu(), kod = [], sm = A.device.createShaderModule;
  A.device.createShaderModule = (d) => { kod.push(d.code); return sm(d); };
  Object.assign(A.device.limits, { maxStorageBuffersPerShaderStage: 10, maxComputeInvocationsPerWorkgroup: 256 });
  const byl = [globalThis.Worker, globalThis.fetch], teraz = performance.now; let zegar = 1000; performance.now = () => zegar;
  globalThis.Worker = class { postMessage() {} }; globalThis.fetch = async () => ({ json: async () => ({}) });
  try {
    const THREE = await import('three/webgpu'), T = await import('three/tsl');
    const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();
    const { utworzSwiatloMiasta } = await import('../dema/budowa-miasta/swiatloMiasta.js');
    const pole = { x0: -6144, N: 8, oczko: 8 }, S = utworzSwiatloMiasta({ pole, wysokosci: new THREE.DataTexture(new Float32Array(64), 8, 8, THREE.RedFormat, THREE.FloatType), doMiasta: T.uniform(new THREE.Matrix4()) });
    S.krok.warm({ renderer });
    assert.equal(kod.length, 9);
    for (const k of kod) {
      assert.ok(!/\bNaN\b|undefined|Infinity/.test(k));
      assert.ok((k.match(/var<storage/g) || []).length <= 8 && (k.match(/texture_storage/g) || []).length <= 4 && (k.match(/: sampler/g) || []).length <= 16);
    }
    let zlecen = 0; const compute = renderer.compute; renderer.compute = function (n) { zlecen++; return compute.call(this, n); };
    const klatki = async (ile) => { const od = zlecen; for (let i = 0; i < ile; i++) { zegar += 16; S.krok.update({ renderer }); } return zlecen - od; };
    assert.equal(await klatki(5), 0);
    S.bryla('dom', 40, 0, 12, 30);
    assert.ok(await klatki(20) > 0); assert.equal(S.stan.kolejka.size, 0);
    // Słońce odeszło o 5°: idą tylko dwa kernele Słońca, neony i niebo zostają. Nocą i w bezruchu nic.
    const st = (k) => new THREE.Vector3(Math.sin(k * Math.PI / 180), 0, Math.cos(k * Math.PI / 180)), niebo = (k, moc) => S.ustaw(0, 0, st(k), moc ? 0 : 1, { r: 1, g: 1, b: 1 }, moc);
    niebo(0, 1); await klatki(60); assert.equal(await klatki(10), 0);
    niebo(5, 0); assert.equal(await klatki(10), 0, 'nocą');
    const pelnych = S.stats().zlecen, blokow = [...S.stan.bloki.values()].length; niebo(5, 1); await klatki(260);
    assert.equal(S.stats().slonecznych, blokow, 'każdy blok raz'); assert.equal(S.stats().zlecen, pelnych, 'pełne liczenie nie rusza');
    assert.equal(await klatki(10), 0);
    assert.equal(kod.length, 9, 'zmiana miasta nie tworzy shadera'); assert.deepEqual(A.zle, []);
  } finally { [globalThis.Worker, globalThis.fetch] = byl; performance.now = teraz; }
});
test('rola ekranu: widownia stadionu nie świeci, bandy i żarówki kasyna tak', () => {
  const o = [0, 0, 0], pole = (n) => jasnoscRoli(16, false, [0.5, 0.5, 0.5], [10, 5, n], 5, o);
  assert.deepEqual([4, 5].map(pole), [0, 0]); assert.deepEqual([0, 1, 6, 7, 8, 9, 10, 11].map(pole), Array(8).fill(1));
  pole(10); assert.ok(o[0] > o[1] && o[1] > o[2], 'żarówki są ciepłe');
});
test('lampy z propów: klosz po stronie jezdni, pola 64 m, zmiana jednej strefy nie rusza reszty', () => {
  const a = { rodzina: 'latarnia', wariant: 1, x: 10, y: 10, z: 0.15, kat: Math.PI / 2, skala: 1 }, b = { ...a, x: 300 }, lawka = { rodzina: 'lawka', x: 12, y: 10, z: 0.15, kat: 0 };
  const L = latarniePropow([a, lawka, b]); assert.equal(L.length, 2, 'ławka nie świeci');
  const z = L[0].zrodla; assert.equal(z.length, 12); assert.ok(Math.abs(z[0] - 10) < 1e-4 && Math.abs(z[1] - 11.86) < 1e-4 && Math.abs(z[2] - 8.01) < 1e-4, `klosz ${[...z.slice(0, 3)]}`); assert.ok(z[6] < -0.99); assert.ok(z[7] > 20);
  const M = latarniePropow([a, { ...b, x: 301 }]); assert.equal(M[0].klucz, L[0].klucz); assert.notEqual(M[1].klucz, L[1].klucz);
  assert.ok(latarniePropow([{ ...a, rodzina: 'lampa_niska' }])[0].zrodla[8] < z[8] * 0.2);
  assert.equal(latarniePropow([a], { latarnia: [{ p: [0, 0, 5], kier: [0, 0, -1], moc: 1 }] })[0].zrodla[2], Math.fround(5.15), 'opis z modelu');
});
test('klosze lamp zgadzają się z modelami ulicy', () => {
  const O = JSON.parse(readFileSync('dema/budynki-miasta/tn2/tn-bo-ulica.json', 'utf8'));
  for (const m of O.modele.filter((q) => q.swiatla?.length)) {
    const K = KLOSZE[`${m.rodzina}-${m.wariant}`] ?? KLOSZE[m.rodzina]; if (!K) continue; assert.equal(K.length, m.swiatla.length, m.nazwa);
    m.swiatla.forEach((s, i) => { const [x, y, h] = s.p; assert.ok(Math.abs(K[i].p[0] + y) < 0.05 && Math.abs(K[i].p[1] - x) < 0.05 && Math.abs(K[i].p[2] - h) < 0.05, `${m.nazwa}: klosz ${s.p}`); assert.ok(Math.abs(K[i].moc - s.moc) < 0.02, m.nazwa); });
  }
});
test('kula latarni jest jedną lampą, a źródła przy ulicy wygrywają z dachem', () => {
  // osiem ścian kuli o promieniu 0,2 m na słupie 4,6 m i sto rurek neonu na 60 m
  const pos = [], idx = [], rola = []; const troj = (a, b, c, r) => { const o = pos.length / 3; pos.push(...a, ...b, ...c); idx.push(o, o + 1, o + 2); rola.push(r, r, r); };
  const kula = (x, y, z) => { for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) { const A = [x + 0.2 * sx, y, z], B = [x, y + 0.2 * sy, z], C = [x, y, z + 0.2 * sz]; if (sx * sy * sz > 0) troj(A, B, C, 11); else troj(A, C, B, 11); } };
  kula(5, 5, 4.6); for (let i = 0; i < 100; i++) { const x = 100 + i * 21; troj([x, 0, 60], [x + 8, 0, 60], [x + 8, 0, 61], 18); troj([x, 0, 60], [x + 8, 0, 61], [x, 0, 61], 18); }
  const L = zrodlaModelu({ pos, idx, rola: (v) => rola[v], wewn: () => false, kol: (v, o) => { o[0] = o[1] = o[2] = 0.7; }, par: (v, o) => { o[0] = 0.5; o[1] = 0; o[2] = 0; } }), z = Array.from({ length: L.length / 12 }, (_, i) => [...L.slice(i * 12, i * 12 + 12)]);
  assert.equal(z.length, 64); const k = z.filter((q) => q[2] < 6); assert.equal(k.length, 1, 'jedna lampa'); assert.ok(Math.abs(k[0][0] - 5) < 0.3 && k[0][6] < -0.9 && k[0][7] >= 7, `lampa ${k[0].map((v) => v.toFixed(2))}`);
});
test('latarnia drogi głównej: pole klasa daje barwę i moc klasy', () => {
  const q = { rodzina: 'latarnia', wariant: 1, x: 5, y: 5, z: 0.15, kat: 0, skala: 1 }, z = (o) => latarniePropow([{ ...q, ...o }])[0].zrodla;
  assert.ok(z({ klasa: 'arteria' })[8] > z({ klasa: 'ulica' })[8], 'arteria jaśniejsza niż ulica'); assert.ok(z({ klasa: 'arteria' })[10] / z({ klasa: 'arteria' })[8] > z({})[10] / z({})[8], 'i bielsza niż osiedle');
});
