// Gondole w grze (`src/3d/okretySzkielet/gondola/silnikiGry.js`): jeden graf na wszystkie Aquile, dawne silniki schowane na karcie,
// rozkazy z migawki gracza i AI, przełącznik na żywo.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { SILNIKI_MODELI, SilnikiGry, UDERZENIE, UKRYTA, brylyGondoli, maszynyModelu, rozkazyGracza } from '../src/3d/okretySzkielet/gondola/silnikiGry.js';
import { LOT_FLOAT, POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';

const pudlo = (o, x0, x1, y, r) => ({ obj: Float32Array.of(o, o, o), pos: Float32Array.of(x0, y - r, -r, x1, y + r, r, x1, y, 0) });
function model() {
  return { klucz: 'supercapital-tn', obrys: { x0: -667, x1: 667, y0: -200, y1: 200, z0: -90, z1: 90 }, M: { n: 3, nazwa: ['plyta_1', 'czesc__silnik-1', 'czesc__silnik-2'] },
    glb: { partie: [pudlo(0, 0, 100, 0, 50), pudlo(1, -660, -480, -67, 62.4), pudlo(2, -620, -480, 170, 47)] } };
}
function okret(d, nr) {
  const poza = new Float32Array(3 * POZA_FLOAT); for (let i = 0; i < 3; i++) for (const k of [0, 5, 10]) poza[i * POZA_FLOAT + k] = 1;
  const partie = { grupa: new THREE.Group(), lot: new Float32Array(3 * LOT_FLOAT), baza: nr * 3, z: { atrLot: new THREE.StorageBufferAttribute(new Float32Array(30 * LOT_FLOAT), 4) }, zasilanie: null };
  partie.grupa.matrixAutoUpdate = false; partie.grupa.matrix.setPosition(0, nr * 900, 0);
  return { d, partie, dysze: { ciag: 0 }, okret: { id: nr, zniszczony: false, stan: { poza, stan: new Uint8Array(3) }, aiStan: { naped: { gaz: 0, dopalacz: false, hamulec: false } } } };
}
const ster = (o = {}) => ({ glowny: 0, dopalacz: false, rewers: 0, ...o });

test('miejsca: gondole trochę mniejsze od dawnych silników, kołnierz zostaje przy kadłubie', () => {
  const d = model(), T = SILNIKI_MODELI['supercapital-tn'], M = maszynyModelu(d)[0].miejsca;
  assert.equal(M.length, 2); assert.ok(T.skala >= 0.85 && T.skala < 1, 'delikatnie, nie o połowę');
  assert.ok(Math.abs(M[0].s - T.skala) < 1e-3 && Math.abs(M[0].p[0] - (-660 + 193)) < 0.5, 'początek osi tam, gdzie przy pełnej skali');
  assert.equal(maszynyModelu({ ...d, klucz: 'atlas' }), null);
});

test('rozkazy gracza: hamulec trzyma, dopóki rdzeń domyka silniki, i puszcza przy otwieraniu', () => {
  const s = {};
  let r = rozkazyGracza(s, ster({ glowny: 1, dopalacz: true }), null, false, 0);
  assert.deepEqual([s.gaz, s.dopalacz, s.hamulec], [1, true, false]);
  for (const x of [0.02, 0.5, 1, 1]) { r = rozkazyGracza(s, ster({ rewers: x }), null, false, r); assert.equal(s.hamulec, true, `przy ${x}`); }
  r = rozkazyGracza(s, ster({ rewers: 0.9 }), null, false, r); assert.equal(s.hamulec, false);
  rozkazyGracza(s, ster(), { reczny3D: true, gaz: 0.25 }, false, 0); assert.deepEqual([s.gaz, s.dopalacz], [0.5, true]);
  rozkazyGracza(s, ster({ glowny: 1 }), null, true, 0); assert.equal(s.gaz, 0, 'na ziemi silniki milczą');
});

test('na atrapie karty: dwie Aquile z jednego programu, dawne silniki schowane, urwany odlatuje, F2 wraca do dawnych', async () => {
  await brylyGondoli();
  const A = atrapaGpu(), r = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  r.shadowMap.enabled = true;
  await r.init();
  const rysuj = r.backend.draw, nazwy = []; r.backend.draw = function (ro, info) { nazwy.push(ro.object.name); return rysuj.call(this, ro, info); };
  const scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(50, 1.6, 1, 9000), slonce = new THREE.DirectionalLight(), grupa = new THREE.Group();
  slonce.castShadow = true; slonce.position.set(100, 200, 500); Object.assign(slonce.shadow.camera, { left: -2500, right: 2500, top: 2500, bottom: -2500, near: 1, far: 6000 }); slonce.shadow.camera.updateProjectionMatrix(); kamera.position.set(-400, 400, 3000); scena.add(slonce, grupa);
  const d = model(), obrazy = [okret(d, 0), okret(d, 1)], okrety = { grupa, obrazy, envMap: null, envMapNowy: null, obrotOtoczenia: new THREE.Euler() }, g = new SilnikiGry(okrety), dt = 1 / 60;
  for (const ob of obrazy) grupa.add(ob.partie.grupa);
  g.geometrie = await brylyGondoli(); g.synchronizuj();
  const fiz = { gracz: obrazy[0].okret, sterDysz: ster({ glowny: 1 }) }, [a, b] = obrazy, S = (ob) => g.zestawy.get(ob).maszyny[0].s, stoi = (ob, i) => ob.partie.lot[i * LOT_FLOAT + 7];
  const klatka = (t) => { for (let i = 0; i < t * 60; i++) g.poKroku(fiz, dt); g.klatka(); for (const ob of obrazy) g.ustawLod(ob, 900, -1); nazwy.length = 0; r._nodes.nodeFrame.update(); r.render(scena, kamera); return nazwy.slice(); };
  const ile = (N, w) => N.filter((n) => n === w).length;
  const uderzenia = []; g.naUderzenie = (q) => uderzenia.push(q);
  let N = klatka(3);
  assert.deepEqual(uderzenia, [UDERZENIE.odpalenie]); fiz.sterDysz.dopalacz = true; N = klatka(1); fiz.sterDysz.dopalacz = false; assert.deepEqual(uderzenia.slice(1), [UDERZENIE.dopalacz], 'jedno szarpnięcie na dopalacz');
  assert.ok(ile(N, 'gondola') >= 8, 'cztery bryły i ich cienie');
  assert.equal(ile(N, 'gondola: struga'), 2, 'płomień tylko u okrętu, który daje ciąg');
  assert.ok(S(a).ciag > 0.95 && S(b).ciag === 0);
  const U = g.zestawy.get(a).maszyny[0].U, V = g.zestawy.get(b).maszyny[0].U; assert.notEqual(U.baza, V.baza); assert.notEqual(U.gaz.value.z, V.gaz.value.z);
  for (const ob of obrazy) assert.deepEqual([0, 1, 2].map((i) => stoi(ob, i)), [0, UKRYTA, UKRYTA], 'kadłub zostaje, dawne silniki schowane');
  assert.ok(a.dysze.gondole, 'dawna struga gry milknie');
  // AI: krótkie przyhamowanie nie rusza maszyny, dłuższe zamyka przesłony
  b.okret.aiStan.naped.hamulec = true; klatka(0.2); assert.equal(S(b).hamulec, false); N = klatka(2.5); assert.ok(S(b).wstecz > 0.9); assert.equal(ile(N, 'gondola: wsteczny'), 2);
  // migawka: płyta silnika odpadła → gondola znika, dawna beczka leci jako złom
  a.partie.lot[1 * LOT_FLOAT + 7] = 1; a.okret.stan.stan[1] = 1; N = klatka(0.1);
  assert.equal(ile(N, 'gondola: struga'), 1 + 2, 'jeden silnik gracza i dwa hamujące, w których gaz stoi w dzwonie'); assert.equal(stoi(a, 1), 1);
  g.wlacz(false); N = klatka(0.1);
  assert.equal(ile(N, 'gondola'), 0); assert.equal(stoi(b, 1), 0); assert.equal(stoi(a, 1), 1); assert.equal(b.dysze.gondole, false);
  g.wlacz(true); klatka(0.1); assert.equal(stoi(b, 1), UKRYTA);
  // z daleka lżejsza bryła
  for (const ob of obrazy) g.ustawLod(ob, 120, -1);
  assert.ok(g.zestawy.get(a).silniki[0].bryla.geometry.userData.trojkatow < 20000);
  okrety.obrazy = [a]; g.synchronizuj(); assert.equal(g.zestawy.size, 1);
  assert.deepEqual(A.zle, []);
});

test('praca napędu AI przechodzi przez migawkę', async () => {
  const { zbierzAi, zastosujAi } = await import('../src/okrety-szkielet/ai/ai.js');
  const lot = { ciagGlowny: 1, ciag: 0.8, dopalacz: true, hamulec: false }, ok = { strona: 'neutralny', strzalyLicz: 0, zniszczony: false, ai: { wl: true, lot, m: { tryb: 1, celId: 4, odl: 10 } } }, sc = { okrety: [ok] };
  zastosujAi(sc, zbierzAi(sc)); assert.deepEqual(ok.aiStan.naped, { gaz: 0.8, dopalacz: true, hamulec: false });
  Object.assign(lot, { ciagGlowny: 0, dopalacz: false, hamulec: true }); zastosujAi(sc, zbierzAi(sc)); assert.deepEqual(ok.aiStan.naped, { gaz: 0, dopalacz: false, hamulec: true });
  ok.zniszczony = true; zastosujAi(sc, zbierzAi(sc)); assert.deepEqual(ok.aiStan.naped, { gaz: 0, dopalacz: false, hamulec: false });
});

test('pręty w miejscu dawnego silnika chowają się, reszta szkieletu zostaje, po urwaniu gondoli wracają', async () => {
  const { BelkiBryly } = await import('../src/3d/okretySzkielet/belki3D.js'), { polowkiWSilnikach } = await import('../src/3d/okretySzkielet/gondola/gondola3D.js');
  // dwa pręty: jeden w dyszy, drugi wystaje z niej w kadłub (połówka w środku, połówka na zewnątrz)
  const sz = { n: 4, pos: Float64Array.of(-600, 0, 0, -560, 0, 0, -480, 0, 0, -300, 0, 0), a: Int32Array.of(0, 2), b: Int32Array.of(1, 3), klasa: new Uint8Array(2), przekroj: Float64Array.of(4, 4) };
  const maska = polowkiWSilnikach(sz, [0, 0, 0], [[-660, -62, -62, -440, 62, 62]]);
  assert.deepEqual([...maska], [1, 1, 1, 0]);
  const B = new BelkiBryly(sz, new THREE.MeshBasicMaterial());
  assert.equal(B.geo.instanceCount, 4);
  B.ustawSchowane(maska); assert.equal(B.geo.instanceCount, 1, 'zanim worker policzy widoczność');
  B.ustawDaneWidocznosci({ widoczna: Uint8Array.of(1, 1, 1, 0), licz: { widoczne: 3 }, zasStart: Int32Array.of(0, 0, 0, 0, 1), zas: Int32Array.of(0) });
  assert.equal(B.geo.instanceCount, 0);
  B.wid.odpadl(0); B._dopisz(); assert.equal(B.geo.instanceCount, 1, 'odsłonięta połówka kadłuba dochodzi jak dotąd');
  B.ustawSchowane(null); assert.equal(B.geo.instanceCount, 3);
});

test('Olimp: środkowy silnik i dwa boczne, małe dysze zostają dawne, miejsca zgadzają się z prawdziwym kadłubem', async () => {
  const { readFileSync } = await import('node:fs'), { daneModelu } = await import('../src/okrety-szkielet/scena.js'), { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js'), { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
  const K = 'olimp-mars', p = plikiModelu(K), plik = (n) => readFileSync(new URL('..' + (n.startsWith('/') ? n : '/' + n), import.meta.url)), J = (n) => JSON.parse(plik(n)), b = plik(p.glb);
  const d = daneModelu(J(p.szkielet), J(p.plyty), parsujGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), { uklad: MODELE_SZKIELETU[K].uklad, klucz: K, nazwa: 'Olimp' });
  const M = maszynyModelu(d); assert.deepEqual(M.map((q) => [q.rodzaj, q.miejsca.length]), [['skrzydlo', 1], ['boczny', 2]]);
  const [[sr], [L, P]] = M.map((q) => q.miejsca), ukryte = new Set(M.flatMap((q) => q.miejsca.flatMap((m) => m.ukryj)));
  let zostaje = 0; for (let o = 0; o < d.M.n; o++) if (/^czesc__silnik/.test(d.M.nazwa[o]) && !ukryte.has(o)) zostaje++;
  assert.equal(zostaje, 4, 'cztery małe dysze'); assert.ok(sr.ukryj.length >= 4 && L.ukryj.length === 1);
  assert.ok(Math.sign(L.p[1]) !== Math.sign(P.p[1]) && L.os[4] === Math.sign(L.p[1]) && P.os[4] === Math.sign(P.p[1]), 'oś Y na zewnątrz burty');
  // układ osi to obrót, nie odbicie: inaczej ściany są na lewej stronie
  for (const { os: o } of [L, P]) assert.equal(o[0] * (o[4] * o[8] - o[5] * o[7]) - o[1] * (o[3] * o[8] - o[5] * o[6]) + o[2] * (o[3] * o[7] - o[4] * o[6]), 1);
  // rama wnęki: najdalej ku rufie wysunięte poszycie nad i pod silnikiem; kołnierz (x = 9,8) ma na niej leżeć
  for (const m of [L, P]) {
    let rama = -1e9; for (const Q of d.glb.partie) for (let i = 0; i < Q.obj.length; i++) { if (!/^plyta__sciana/.test(d.M.nazwa[Q.obj[i]])) continue; const y = (Q.pos[i * 3 + 1] - m.p[1]) * m.os[4] / m.s, z = Math.abs(Q.pos[i * 3 + 2] - m.p[2]) / m.s; if (y > -60 && y < 100 && z < 90) rama = Math.max(rama, -(Q.pos[i * 3] - m.p[0]) / m.s); }
    assert.ok(rama > 7.5 && rama < 10.5, `rama wnęki na x = ${rama}`);
  }
});

test('na atrapie karty: Olimp i Aquila razem, każdy rodzaj silnika z własnego programu, urwanie zwraca dawne części', async () => {
  await brylyGondoli();
  const A = atrapaGpu(), r = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await r.init();
  const rysuj = r.backend.draw, nazwy = []; r.backend.draw = function (ro, info) { nazwy.push(ro.object.name); return rysuj.call(this, ro, info); };
  const scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(50, 1.6, 1, 19000), slonce = new THREE.DirectionalLight(), grupa = new THREE.Group(); kamera.position.set(-1800, 0, 6000); kamera.lookAt(-1800, 0, 0); scena.add(slonce, grupa);
  // rufa Olimpu w skrócie: cztery pionowe szczeliny, ościeżnica, dwa duże dzwony i mała dysza
  const kloc = (o, x0, x1, y, hy, hz, z = 0) => ({ obj: Float32Array.of(o, o, o), pos: Float32Array.of(x0, y - hy, z - hz, x1, y + hy, z + hz, x1, y, z) });
  const d = { klucz: 'olimp-mars', obrys: { x0: -2400, x1: 2200, y0: -1000, y1: 1000, z0: -300, z1: 900 }, M: { n: 9, nazwa: ['plyta__a', ...[1, 2, 3, 4].map((i) => `czesc__silnik-00${i}`), 'czesc__system-1', 'czesc__silnik-009', 'czesc__silnik-010', 'czesc__silnik-005'] },
    glb: { partie: [kloc(0, 0, 100, 0, 50, 50), ...[-350, -120, 120, 350].map((y, i) => kloc(i + 1, -2159, -1879, y, 50, 207, -23)), kloc(5, -1990, -1890, 0, 200, 200, -23), kloc(6, -2397, -2064, 729, 130, 130, -33), kloc(7, -2397, -2064, -715, 130, 130, -33), kloc(8, -2180, -2080, 541, 39, 39, 37)] } };
  const n = d.M.n, poza = new Float32Array(n * POZA_FLOAT); for (let i = 0; i < n; i++) for (const k of [0, 5, 10]) poza[i * POZA_FLOAT + k] = 1;
  const partie = { grupa: new THREE.Group(), lot: new Float32Array(n * LOT_FLOAT), baza: 0, z: { atrLot: new THREE.StorageBufferAttribute(new Float32Array(30 * LOT_FLOAT), 4) }, zasilanie: null };
  const olimp = { d, partie, dysze: { ciag: 0 }, okret: { id: 7, zniszczony: false, stan: { poza, stan: new Uint8Array(n) }, aiStan: { naped: { gaz: 1, dopalacz: false, hamulec: false } } } }, aquila = okret(model(), 0);
  const okrety = { grupa, obrazy: [olimp, aquila], envMap: null, envMapNowy: null, obrotOtoczenia: new THREE.Euler() }, g = new SilnikiGry(okrety); for (const ob of okrety.obrazy) { grupa.add(ob.partie.grupa); g.przygotuj(ob.d); }
  g.geometrie = await brylyGondoli(); g.synchronizuj();
  const fiz = { gracz: aquila.okret, sterDysz: ster({ glowny: 1 }) }, klatka = (t) => { for (let i = 0; i < t * 60; i++) g.poKroku(fiz, 1 / 60); g.klatka(); for (const ob of okrety.obrazy) g.ustawLod(ob, 2500, -1); nazwy.length = 0; r._nodes.nodeFrame.update(); r.render(scena, kamera); return nazwy.slice(); }, ile = (N, w) => N.filter((q) => q === w).length;
  let N = klatka(3);
  assert.deepEqual([ile(N, 'silnik: skrzydlo'), ile(N, 'silnik: boczny'), ile(N, 'gondola')], [1, 2, 2]); assert.equal(ile(N, 'gondola: wstega'), 3, 'trzy wstęgi Olimpu');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map((i) => partie.lot[i * LOT_FLOAT + 7]), [...Array(7).fill(UKRYTA), 0], 'mała dysza zostaje');
  assert.deepEqual([...olimp.dysze.gondole].sort(), [1, 2, 3, 4, 5, 6, 7], 'dawna struga milknie tylko tam, gdzie stoi nowy silnik');
  olimp.okret.aiStan.naped = { gaz: 0, dopalacz: false, hamulec: true }; N = klatka(3); assert.equal(ile(N, 'gondola: arkusze'), 3); assert.ok(g.zestawy.get(olimp).maszyny.every((q) => q.s.wstecz > 0.9), 'wszystkie trzy hamują razem');
  // urwana płyta nośna środkowego: skrzydło znika, a pozostałe dawne szczeliny znów widać
  const nosna = g.zestawy.get(olimp).silniki[0].m.plyta; olimp.okret.stan.stan[nosna] = 1; partie.lot[nosna * LOT_FLOAT + 7] = 1; N = klatka(0.1);
  assert.equal(ile(N, 'silnik: skrzydlo'), 0); assert.equal(ile(N, 'silnik: boczny'), 2); for (const o of [1, 2, 3, 4, 5]) if (o !== nosna) assert.equal(partie.lot[o * LOT_FLOAT + 7], 0);
  okrety.obrazy = []; g.synchronizuj(); assert.equal(g.wolne.length, 64, 'miejsca w buforze wracają'); assert.deepEqual(A.zle, []);
});
