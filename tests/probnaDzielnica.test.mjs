// Próbna dzielnica z city buildera na lądzie ringu: miejsce w mieście wojskowym, materiały buildera w osiach ringu, rysunek pośredni i pole zderzeń. Wyłączona próba nie zmienia miasta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import './helpers/ladRingu.mjs';
import './helpers/bezKarty.mjs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { zbuduj } from './helpers/swiatlaProbne.mjs';
import { bledyPrzypisan } from './helpers/wgslPrzypisania.mjs';
import { ustawTrybCieniCial3D } from '../src/3d/sunShadowMask.js';
import { S_WOJSKA } from '../src/game/ringSzeroki/doki.js';
import { POW, miastoNaLadzie, siatkaStala } from '../src/game/ringSzeroki/miastoStale.js';
import { utworzMiastoWojskowe } from '../src/game/ringSzeroki/miastoZderzenia.js';
import { doPracy } from '../src/game/ringSzeroki/miastoPraca.js';
import { miejscaKwartalu } from '../src/game/ringSzeroki/miastoDomy.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { KWARTAL, OBRYS, SRODEK, doDzielnicy, ustawProbe, wWylocie } from '../src/game/dzielnicaProbna/miejsce.js';
import { RODZAJE } from '../src/game/cityPlan/grunt/przekroje.js';
import { uniformyMiasta } from '../src/3d/ringSzeroki/miasto/swiatlo.js';
import { POKOJE, mapaWnetrz, oznaczWnetrza } from '../src/gra/dzielnicaProbna/wnetrza.js';
import { slowaTn } from '../dema/budowa-miasta/grupyTn.js';
import { miastoDzielnicy, mniejRodzajow, modelDomu } from '../src/game/dzielnicaProbna/uklad.js';
import { spakujGrunt } from '../src/gra/dzielnicaProbna/pakowanie.js';
import { scalModele, utworzRysunek } from '../src/gra/dzielnicaProbna/modele.js';
import { materialyDzielnicy } from '../src/gra/dzielnicaProbna/material.js';
import { utworzSwiatloMiasta } from '../dema/budowa-miasta/swiatloMiasta.js';
import { brylaSzybyTn, brylaZastepczaTn, wczytajBudowleTn } from '../dema/budowa-miasta/budowleTn.js';
import { DOMY, czescZrodla, utworzDomy, wczytajGrupy } from '../src/gra/dzielnicaProbna/domy.js';
import { utworzDrzewa } from '../src/gra/dzielnicaProbna/drzewa.js';
import { utworzObraz } from '../src/gra/dzielnicaProbna/obraz.js';
import { KROK_PROGU, losLokalu } from '../src/game/cityBuilder/oknaDomu.js';
import { DLUGI } from './helpers/dlugie.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { GLEBOKIE_BIUR_TN, GLEBOKIE_TN } from '../src/game/cityBuilder/katalogBudowy.js';

ustawTrybCieniCial3D(true);
const o = { r: 6721000, kat: 1.0044487790733476, obwod: 2 * Math.PI * 6721000 }; o.ladRingu = { r: o.r, kat: o.kat, seed: 20261213 };
const lad = utworzLad(o), bez = miastoNaLadzie(lad, S_WOJSKA); ustawProbe({}); const M = miastoNaLadzie(lad, S_WOJSKA); ustawProbe(null);

test('kwartał oddaje miejsce, a ulice dookoła schodzą się z poziomem dzielnicy', () => {
  const k = M.kwartaly[KWARTAL]; assert.equal(k.wieza, undefined); assert.equal(miejscaKwartalu(doPracy(k), [], 0).length, 0, 'żadnego domu miasta wojskowego');
  for (const [x, y] of k.p) assert.ok(doDzielnicy(x, y) < 16, `narożnik ${x} ${y}`);
  const S = siatkaStala(M), ile = (q, id) => { let n = 0; for (let v = 0; v < q.n; v++) if (q.d[2 * v] >>> 21 === id && (q.d[2 * v] >>> 16 & 31) !== POW.posadzka) n++; return n; }; assert.equal(ile(S, KWARTAL), 0); assert.ok(ile(siatkaStala(bez), KWARTAL) > 100);
  for (let i = 0; i < 40; i++) { const x = OBRYS.x0 + (OBRYS.x1 - OBRYS.x0) * i / 39; assert.ok(Math.abs(M.posadzka(x, OBRYS.y1 + 200) - M.poziomDzielnicy + .5) < 1e-6); }
  assert.equal(M.posadzka(-20000, -40000), bez.posadzka(-20000, -40000)); let naj = 0; for (let y = -70000; y < -58000; y += 150) for (let x = -1500; x < 7000; x += 150) if (doDzielnicy(x, y) > 0) naj = Math.max(naj, Math.abs(M.posadzka(x + 50, y) - M.posadzka(x, y)) / 50); assert.ok(naj < .12, `najbardziej stromo ${naj}`);
  // sąsiednie niskie kwartały nie toną w podniesionej ulicy
  for (const q of M.kwartaly) if (q.id !== KWARTAL && q.p.some(([x, y]) => doDzielnicy(x, y) < 1400)) for (const [x, y] of q.p) assert.ok(M.posadzka(x, y) < q.baza + (q.tarasy ? 60 : 13), `kwartał ${q.id}`);
  assert.ok(wWylocie(1330, -63094) && !wWylocie(1330, -63500) && !wWylocie(-1330, -63094));
});

const D3 = new Map([['a', brylaZastepczaTn(GLEBOKIE_TN['tn-kw-78-n'])], ['b', brylaSzybyTn()], ['c', brylaZastepczaTn(GLEBOKIE_BIUR_TN['tn-bs-52'])]].map(([n, w]) => [n, w.geo])); D3.get('b').userData.szyby = { od: 3, ile: 3 };
const zero = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType), swiatlo = utworzSwiatloMiasta({ pole: { x0: 0, oczko: 1, N: 1 }, wysokosci: zero, doMiasta: uniform(new THREE.Matrix4()), slotow: 2112 });
const os = new THREE.Matrix4().makeBasis(new THREE.Vector3(.8, -.6, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-.6, -.8, 0)), W = materialyDzielnicy({ os, poziom: 209, Umiasta: uniformyMiasta(), swiatlo, rodzaje: RODZAJE, ulica: null });

test('scalone modele: każdy model ma swój rozkaz, a szyby osobny rysunek', () => {
  const S = scalModele([...D3].map(([nazwa, geo]) => ({ nazwa, geo }))), R = utworzRysunek(S, 8, W.mebel, W.szyby, 'próba'); assert.equal(R.siatki.length, 2); const m = S.modele.get('c'), g = D3.get('c'); assert.equal(m.ile, g.index.count); assert.equal(S.indeks.array[m.od], g.index.array[0]);
  R.zacznij(); R.licznik[0] = 2; R.licznik[2] = 3; assert.ok(R.rozloz()); const gdzie = [0, 2, 2, 0, 2].map((q) => R.miejsce(q) / 12); assert.deepEqual(gdzie, [0, 2, 3, 1, 4]); R.koniec(true); const r = R.siatki[0].geometry.indirect.array; assert.deepEqual([...r.slice(0, 5)], [S.modele.get('a').ile, 2, 0, 0, 0]); assert.deepEqual([...r.slice(10, 15)], [m.ile, 3, m.od, m.baza, 2]);
  assert.deepEqual(R.siatki[0].geometry.indirectOffset, [0, 40]); assert.equal(R.siatki[1].visible, false, 'model z szybami nie stoi');
});

test('materiały buildera budują się w osiach ringu: położenie i kierunki z dzielnicy, bez świateł sceny', () => {
  const S = scalModele([...D3].map(([nazwa, geo]) => ({ nazwa, geo }))), R = utworzRysunek(S, 8, W.mebel, W.szyby, 'próba'), g = new THREE.BufferGeometry(); for (const [n, t, k] of [['position', Float32Array, 3], ['normal', Int8Array, 4], ['pow', Float32Array, 4], ['noc', Int8Array, 4]]) g.setAttribute(n, new THREE.BufferAttribute(new t(3 * k), k, t === Int8Array)); g.setIndex([0, 1, 2]);
  for (const s of [...R.siatki, new THREE.Mesh(g, W.grunt)]) {
    const b = zbuduj(s), f = b.fragmentShader; assert.match(b.vertexShader, /vDzielnica/, s.material.name); assert.ok(f.length > 8000, `${s.material.name}: ${f.length}`);
    assert.doesNotMatch(f, /v_positionWorld/, `${s.material.name}: położenie w scenie`); assert.deepEqual(bledyPrzypisan(f), [], s.material.name); assert.ok((f.match(/var<uniform>/g) ?? []).length <= 12); const probnikow = new Set(f.match(/: sampler\b/g) ? f.match(/var (\w+)\s*: sampler/g) : []); assert.ok(probnikow.size <= 16, `${s.material.name}: ${probnikow.size} próbników`);
  }
});

test('pakowanie gruntu trzyma liczby buildera i skleja jednakowe wierzchołki', () => {
  const k = { warstwa: 'grunt', ox: 1000, oy: -500, pozycje: Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3]), normalne: Float32Array.from([0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1]), pow: new Float32Array(16), noc: Float32Array.from([.5, 0, 0, 32, 0, 0, 0, -28, 2, 0, 0, 0, .5, 0, 0, 32]), indeksy: Uint16Array.from([0, 1, 2, 3, 2, 1]) }, [g, ...reszta] = spakujGrunt(k);
  assert.equal(reszta.length, 0); assert.deepEqual([...g.p.slice(0, 3)], [1001, -498, 3]); assert.equal(g.p.length, 9, 'czwarty wierzchołek jest pierwszym'); assert.deepEqual([...g.idx], [0, 1, 2, 0, 2, 1]); assert.equal(g.n[2], 127); assert.deepEqual([g.noc[3], g.noc[7], g.noc[8]], [127, -127, 127]);
});

const TN = 'dema/budynki-miasta/', plik = (u) => new URL('..' + u, import.meta.url), saModele = existsSync(plik('/' + TN + 'tn2/grupy/tn-bs-52x52-h-z1.grp'));
test('prawdziwe modele wchodzą do wspólnej puli, drzewa stoją, a klatka nie tworzy obiektów', saModele ? {} : { skip: 'modele leżą poza gitem' }, async () => {
  const dawne = globalThis.fetch; globalThis.ProgressEvent ??= class { constructor(t, o) { Object.assign(this, o); } }; globalThis.self ??= globalThis; globalThis.fetch = async (u) => new Response(readFileSync(plik(new URL(u.url ?? u, 'http://dom').pathname))); THREE.DefaultLoadingManager.setURLModifier((u) => (u.startsWith('/') ? 'http://dom' + u : u));
  try {
    const nazwy = ['tn-bs-52x52-h-z1', 'tn-pz-24-w-z1', 'tn-bg-26x26-h-z1'], modele = new Map(); for (const n of nazwy) modele.set(n, await wczytajBudowleTn(n)); const grupy = await wczytajGrupy(nazwy, (t) => assert.fail(t)), domy = Array.from({ length: 66 }, (_, i) => ({ id: 'd/' + i, model: nazwy[i % 3], x: i * 60 - 1800, y: (i % 7) * 70, obrot: i, dl: 26, gl: 26, z: .06, kappa: 0, yF: 0 })), wymiary = new Map(nazwy.map((n) => [n, { h: 100, z: 50, promien: 60 }]));
    // Biurowiec: sale pod dachem mają numer piętra, ogród na dachu i osiedle nie.
    assert.equal(mapaWnetrz(modele.get('tn-pz-24-w-z1').lod1.geo), null); for (const co of ['lod0', 'lod1']) {
      const w = modele.get('tn-bg-26x26-h-z1'), geo = w[co].geo, M = mapaWnetrz(w.lod1.geo), p = geo.attributes.position.array, cel = new Uint32Array(16 * p.length / 3), f = new Float32Array(cel.buffer), szczyt = Math.max(...M.dach); slowaTn(geo)(cel, 0); const ile = oznaczWnetrza(M, geo, cel, 0); assert.ok(ile > .3 * p.length / 3, `${co}: ${ile}`); const pietra = new Map();
      for (let v = 0; v < p.length / 3; v++) { const lokal = f[16 * v + 7]; if (lokal < POKOJE) continue; const k = lokal - POKOJE, z = p[3 * v + 2]; assert.ok(z < szczyt); assert.equal(Math.floor(f[16 * v + 3] + .5), 43); const q = pietra.get(k) ?? [Infinity, -Infinity]; pietra.set(k, [Math.min(q[0], z), Math.max(q[1], z)]); }
      assert.ok(pietra.size > 15, `${pietra.size}`); for (const [k, [a, b]] of pietra) assert.ok(b - a < 7, `piętro ${k}: ${a}–${b}`);
    }
    const DM = utworzDomy({ domy, wymiary, modele, grupy, szyby: null, materialy: W.domy, ziarno: () => .5, uwaga: (t) => assert.fail(t) }), manifest = JSON.parse(readFileSync(plik('/' + TN + 'drzewa-liscie/miasto.json'))), t1 = () => Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), {}), lod = new THREE.BoxGeometry(1, 1, 8), geometrie = new Map(manifest.odmiany.flatMap((o) => o.lod.map((q) => { const g = lod.clone(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(96), 4)); return [q.wezel, g]; })));
    const drzewa = utworzDrzewa({ zestaw: { manifest, geometrie, tekstury: { liscie: t1(), kora: t1(), imp: t1(), impN: t1() } }, lista: Array.from({ length: 400 }, (_, i) => ({ x: i * 5 - 1000, y: 30, z: 0, kat: 0, wys: 12, ziarno: i / 400, odcien: 0, gatunek: i % 3 ? 'dab' : 'swierk', bor: !(i % 3) })) }); W.drzewa(drzewa);
    for (const s of [...DM.siatki, ...drzewa.siatki]) { const b = zbuduj(s), f = b.fragmentShader; assert.deepEqual(bledyPrzypisan(f), [], s.material.name); assert.deepEqual(bledyPrzypisan(b.vertexShader), [], s.material.name); assert.ok((b.vertexShader.match(/var<storage/g) ?? []).length <= 8); assert.doesNotMatch(f, /v_positionWorld/, s.material.name); const miedzy = new Set([...b.vertexShader.matchAll(/@location\(\s*(\d+)\s*\)[^,;]*,?/g)].map((m) => m[1])); assert.ok(miedzy.size <= 16, `${s.material.name}: ${miedzy.size} zmiennych między etapami`); }
    const O = utworzObraz({ domy: DM, meble: null, drzewa, szyby: null, grunt: [], M: W, macierz: os.clone().setPosition(3e6, -5e6, -63900) }), cam = { position: new THREE.Vector3(3e6 - 60, -5e6 - 80, -63900), przod: [.8, -.6, 0], prawo: [0, 0, -1], gora: [-.6, -.8, 0], fov: 50, aspect: 1.78, viewH: 1080 }; assert.ok(O.ustaw(cam)); assert.ok(Math.abs(O.oko.z - 100) < 1e-3 && Math.abs(O.oko.x) < 1e-3, JSON.stringify(O.oko)); assert.equal(DM.g.stan.stoi, 66); assert.equal(DM.stan.pelnych + DM.stan.srednich + DM.stan.dalekich, 66); assert.ok(DM.stan.pelnych > 5 && DM.stan.srednich > 5 && DM.stan.dalekich > 5, JSON.stringify(DM.stan));
    // Każdy dom wskazuje źródło, które istnieje, a kod okien zapala mniej więcej tyle lokali, ile podano.
    const zrodel = DM.g.opis.size; for (let i = 0; i < 66; i++) assert.ok(DM.g.stoi.array[2 * i + 1] < zrodel); const kod = Math.floor(DM.g.rekordy.array[11] / 4), prog = Math.floor(kod / KROK_PROGU), ziarno = DM.g.rekordy.array[4]; let swieci = 0; for (let id = 1; id <= 2000; id++) if (losLokalu(id, ziarno) < prog) swieci++; const [od, do_] = DOMY.swieci.mieszkaniowa; assert.ok(swieci / 2000 > od - .05 && swieci / 2000 < do_ + .05, `${swieci}`); assert.ok(drzewa.stan().lod0 + drzewa.stan().lod1 + drzewa.stan().obrazki > 50);
    const krok = (i) => { cam.position.x += i % 2 ? 9 : -9; O.ustaw(cam); }, b = await untilSteady(() => allocatedBytes(krok, 200) / 200, (x) => x < 3000, { warm: () => { for (let i = 0; i < 200; i++) krok(i); }, rounds: 20 }); assert.ok(b < 6000, `${b} B na klatkę`); assert.equal(DOMY.prog, .5);
  } finally { globalThis.fetch = dawne; }
});

test('krawężniki leżą na końcu indeksu, więc z daleka można ich nie rysować', () => {
  const k = { warstwa: 'grunt', ox: 0, oy: 0, pozycje: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 5, 0, 0, 6, 0, 0, 5, 1, 0]), normalne: Float32Array.from(Array(6).fill([0, 0, 1]).flat()), pow: Float32Array.from([...Array(3).fill([7, 0, 0, 0]).flat(), ...Array(3).fill([2, 0, 0, 0]).flat()]), noc: new Float32Array(24), indeksy: Uint16Array.from([0, 1, 2, 3, 4, 5]) }, [g] = spakujGrunt(k, 500, 7);
  assert.equal(g.bezKonca, 3); assert.equal(g.idx.length, 6); assert.deepEqual([...g.idx.slice(0, 3)].map((v) => g.pow[4 * v]), [2, 2, 2]); assert.deepEqual([...g.idx.slice(3)].map((v) => g.pow[4 * v]), [7, 7, 7]);
});

test('część źródła puli ma te same trójkąty i wierzchołki, a jej skrajne poziomy stoją z każdej odległości', () => {
  // dwa poziomy zwykłe (błąd 0 i 0,7) i dwa dalekie (1,6 i 2,7); grupa 12 liczb: kula, stożek, błąd, rodzic, od, ile
  const wiersz = (b, r, od, ile, ruch = 0) => [0, 0, 0, 1, 0, 0, 1, 1, b, r, od, ile + 256 * ruch], z = { wierzcholki: 6, dodatki: { ile: 3 }, indeks: Uint32Array.from([0, 1, 2, 3, 4, 5, 0, 2, 5, 6, 7, 8, 8, 7, 6]), grupy: Float32Array.from([...wiersz(0, .7, 0, 2, 1), ...wiersz(.7, 1.6, 2, 1), ...wiersz(1.6, 2.7, 3, 1), ...wiersz(2.7, 1e9, 4, 1)]) };
  const slowa = (cel, od) => { for (let v = 0; v < 9; v++) cel.fill(100 + v, od + 16 * v, od + 16 * v + 16); }, blisko = czescZrodla(z, slowa, (b) => b < 1.5), dal = czescZrodla(z, slowa, (b) => b >= 1.5);
  assert.deepEqual([blisko.wierzcholki, dal.wierzcholki, blisko.indeks.length, dal.indeks.length], [6, 3, 9, 6]); assert.deepEqual([blisko.grupy[8], blisko.grupy[12 + 9]], [0, 1e9]); assert.deepEqual([dal.grupy[8], dal.grupy[12 + 9]], [0, 1e9]); assert.equal(blisko.grupy[11], 258, 'liczba trójkątów i znak ruchu zostają'); assert.equal(dal.grupy[12 + 10], 1);
  for (const [q, dawne] of [[blisko, [0, 1, 2, 3, 4, 5, 0, 2, 5]], [dal, [6, 7, 8, 8, 7, 6]]]) { const w = new Uint32Array(16 * (q.wierzcholki + 2)); q.slowa(w, 32); assert.deepEqual([...q.indeks].map((v) => w[32 + 16 * v] - 100), dawne); assert.equal(w[0], 0); }
});

test('mniej rodzajów domów: zamiany trzymają obrys, a każdy rodzaj stoi co najmniej dwadzieścia razy', DLUGI, () => {
  const rog = (b, s, t) => [b.x + Math.cos(b.obrot) * s * b.dl / 2 - Math.sin(b.obrot) * t * b.gl / 2, b.y + Math.sin(b.obrot) * s * b.dl / 2 + Math.cos(b.obrot) * t * b.gl / 2];
  for (const [klocek, dl, gl, ile, luk] of [['tn-pg-44-w', 49.2, 54.4, 2, { kappa: 0, yF: -27.2 }], ['tn-bx-117', 117, 103.7, 4], ['tn-kw-78-w', 77.7, 77.7, 1]]) {
    const b = { klocek, dl, gl, x: 100, y: -40, obrot: .7, luk }, W = mniejRodzajow(b); assert.equal(W.length, ile); for (const q of W) { assert.notEqual(q.klocek, klocek); for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [x, y] = rog(q, s, t), dx = x - 100, dy = y + 40, lx = dx * Math.cos(.7) + dy * Math.sin(.7), ly = dy * Math.cos(.7) - dx * Math.sin(.7); assert.ok(Math.abs(lx) <= dl / 2 + 1e-6 && Math.abs(ly) <= gl / 2 + 1e-6, `${q.klocek}: ${lx}, ${ly}`); } }
    for (const [i, p] of W.entries()) for (const q of W.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= Math.min(p.gl, q.gl) - 1e-6, 'domy nie wchodzą w siebie');
  }
  const ile = new Map(); for (const { strefa, budynki } of miastoDzielnicy().strefy) for (const b of budynki) { const m = modelDomu(b, strefa.typ); ile.set(m, (ile.get(m) ?? 0) + 1); } for (const [m, n] of ile) assert.ok(n >= 20, `${m} stoi ${n} razy`); assert.ok(ile.size < 50, `${ile.size}`);
});

test('domy są twarde: okręt nie przelatuje przez biurowiec, a nad dachem i na ulicy jest wolno', () => {
  const [x, y] = SRODEK, domy = Float64Array.from([x, y, 25, 25, 1, 0, 150, x + 300, y, 38, 12, Math.SQRT1_2, Math.SQRT1_2, 40]); ustawProbe({}); const P = utworzMiastoWojskowe({ orbita: o }), Q = new Float64Array(8), odstep = (a, b, h, naj = 400) => { Q[0] = S_WOJSKA + a; Q[1] = -6000 - h; Q[2] = b; Q[3] = naj; Q[4] = Q[5] = Q[6] = Q[7] = 0; P.zbierz(Q); return Q[3]; };
  const h0 = P.stan.M.poziomDzielnicy; assert.ok(Math.abs(odstep(x, y, h0 + 80) - 80) < 1e-6, 'bez domów sam grunt'); ustawProbe({ domy }); P.zProba(); assert.ok(odstep(x, y, h0 + 80) < -20); assert.ok(Math.abs(odstep(x, y, h0 + 200) - 50) < 1e-6); assert.ok(Math.abs(odstep(x + 125, y, h0 + 120) - 100) < 1e-6 && Q[4] === 1); assert.ok(odstep(x + 300, y, h0 + 20) < 0); assert.ok(Math.abs(odstep(x, y, h0 + 330) - 180) < 1e-6); ustawProbe(null);
});
