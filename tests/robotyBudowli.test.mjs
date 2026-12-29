// Roboty w budowlach miasta (dema/budowa-miasta/robotyBudowli.js): kto gdzie stoi, kiedy znika, i czy na ruchomej części jedzie tak samo jak na karcie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { Fn, instanceIndex, storage, uniform, vec3, vec4 } from 'three/tsl';
import { WIDOK_ROBOTOW, ruchCzesci, utworzRobotyBudowli } from '../dema/budowa-miasta/robotyBudowli.js';
import { MNOZNIK_RUCHU, fazaRuchuTn, krokRuchuTn, ruchTn, ustawRuchTn, zarejestrujRuchyTn } from '../dema/budowa-miasta/ruchTn.js';
import { RUINA, kodOsmalenia, kodRuiny } from '../dema/budowa-miasta/ogienNaScianie.tsl.js';
import { R, REKORD, SW } from '../dema/pojazdy-miasta/dane.js';
import { rozlozModele, utworzPojazdy } from '../dema/pojazdy-miasta/pojazdy3D.js';
import { ROBOTY } from '../src/game/cityBuilder/agenciLiczby.js';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import * as RYS from './helpers/swiatlaProbne.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';

const KAT = 'dema/pojazdy-miasta/modele/roboty', bin = readFileSync(KAT + '.bin'), Z = rozlozModele(JSON.parse(readFileSync(KAT + '.json', 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
const czesc = (nazwa, q) => ({ nazwa, srodek: [0, 0, 0], os: [0, 0, 1], okres: 0, zakres: 0, postoj: 0, rodzic: 0, cien: false, ...q });
const RUCHY = [czesc('winda', { typ: 'przesuw', zakres: 15.6, okres: 54, postoj: 0.12 }), czesc('ramie', { typ: 'wahadlo', srodek: [15.4, -37, 1.1], zakres: 44, okres: 17, postoj: 0.16 }),
  czesc('przedramie', { typ: 'wahadlo', srodek: [14.69, -36.45, 4.4], os: [0.61631, 0.7875, 0], zakres: 16, okres: 9, postoj: 0.1, rodzic: 2 }), czesc('stol', { typ: 'obrot', srodek: [3, 4, 0], okres: 30 }),
  czesc('wozek', { typ: 'przesuw', os: [1, 0, 0], zakres: 40, okres: 60, postoj: 0.3 }), czesc('dach', { typ: 'stan-przesuw', zakres: 3 }), czesc('dyzur', { typ: 'stoi', maska: 2 }), czesc('odkurzacz', { typ: 'przesuw', zakres: 2, okres: 30, rodzic: 7 })];
const RAPORT = (nazwa, roboty) => ({ nazwa, ruch: RUCHY, roboty });

/** Partia jak w `budynki3D.js`: rekord to 12 liczb. */
function partia(raport, budowle) {
  const zrodlo = new Float32Array(Math.max(1, budowle.length) * 12), ids = budowle.map((b) => b.id), lista = new Map(budowle.map((b) => [b.id, b]));
  budowle.forEach((b, k) => zrodlo.set([b.x ?? 0, b.y ?? 0, Math.cos(b.obrot ?? 0), Math.sin(b.obrot ?? 0), b.ziarno ?? 0.37, b.stan ?? 0, b.zegar ?? 1, b.z ?? 0, 0, b.scena ?? 0, b.druk ?? 0, 3], k * 12));
  return { pa: { rek: 12 }, lista, zrodlo, ids, nZr: budowle.length, bliska: { raport } };
}
const kamera = (x, y, z, cel = [0, 0, 0]) => { const k = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 8000); k.up.set(0, 0, 1); k.position.set(x, y, z); k.lookAt(...cel); k.updateMatrixWorld(); return k; };
const KADR = 1080, naPx = (px) => 1.92 * KADR / (2 * Math.tan(20 * Math.PI / 180)) / px;       // odległość, z której Pierścień ma tyle pikseli
function miasto(P, { pojemnosc = 512 } = {}) {
  const poj = utworzPojazdy({ modele: Z, pojemnosc }), partie = new Map(P.map((p, i) => ['m' + i, p])), w = utworzRobotyBudowli({ poj, partie }); let t = 0;
  const krok = (k, dt = 0.31, noc = 0) => { t += dt; return w.klatka({ kamera: k, wysokosc: KADR, noc, czas: t }); };
  const zywe = () => { const L = []; for (let s = 0; s < poj.koniec; s++) if (poj.zywe[s]) L.push(s); return L; }, pole = (s, f) => poj.rek[s * REKORD + R[f]];
  return { poj, partie, w, krok, zywe, pole };
}

test('robot stoi tam, gdzie każe model: obrót, wysokość progu i kurs budowli', () => {
  const M = miasto([partia(RAPORT('a', [[10, -4, 3.5, 0.6, 15, 4, null], [0, 2, 0, -1, 17, 0], [1, 1, 0, 0, 19, 0, null], [2, 2, NaN, 0, 15, 0, null], 'śmieć', [5, 5, 0, 0, 15, 1, null, 4]]), [{ id: 'b', x: 200, y: -50, z: 7, obrot: 2.1 }])]);
  M.krok(kamera(200, -90, 30, [200, -50, 8])); const L = M.zywe(); assert.equal(L.length, 3, 'maszyna bez modelu i zepsute wpisy odpadają');
  const [a, b, c] = L, cs = Math.cos(2.1), sn = Math.sin(2.1); assert.ok(Math.abs(M.pole(a, 'x') - (200 + 10 * cs + 4 * sn)) < 1e-4 && Math.abs(M.pole(a, 'y') - (-50 + 10 * sn - 4 * cs)) < 1e-4);
  assert.equal(M.pole(a, 'z'), 10.5); assert.ok(Math.abs(Math.sin(M.pole(a, 'kurs') - 2.7)) < 1e-6 && Math.cos(M.pole(a, 'kurs') - 2.7) > 0.999);
  assert.equal(M.pole(a, 'skret'), 4, 'ładuje się'); assert.equal(Z.modele[M.pole(a, 'model')].ruchy[4][0], 'laduje'); assert.equal(M.pole(b, 'skret'), 0); assert.equal(M.pole(c, 'skret'), 0, 'bez ruchomej części nie idzie w miejscu');
  assert.equal(M.pole(b, 'model'), Z.nr[ROBOTY[17].id] ?? Z.nr.pierscien, 'rodzaj bez modelu rysuje się Pierścieniem');
  assert.deepEqual(L.map((s) => M.pole(s, 'swiatla')), [SW.pozycyjne | SW.wBudowli | SW.laduje, SW.pozycyjne | SW.wBudowli, SW.pozycyjne | SW.wBudowli]);
  assert.deepEqual(L.map((s) => +M.pole(s, 'pochylenie').toFixed(3)), [1.3, 1.3, 4], 'zasięg cienia: domyślny i podany przez model');
  assert.equal(M.pole(a, 'latarnia'), 0); M.krok(kamera(200, -90, 30, [200, -50, 8]), 0.01, 1); assert.ok(M.pole(a, 'latarnia') > 0.2, 'nocą lampy pod dachem');
});

test('budowla w druku, w gruzach albo zburzona nie ma robotów, a przestawiona ma je na nowym miejscu', () => {
  const r = RAPORT('b', [[0, 0, 0, 0, 15, 0, null], [3, 0, 0, 0, 15, 3, 'winda']]), M = miasto([partia(r, [{ id: 'a', druk: 4 }, { id: 'b', x: 30 }, { id: 'c', x: 60, stan: 2 }])]), k = kamera(30, -60, 30);
  M.krok(k); assert.equal(M.zywe().length, 2, 'tylko gotowa'); assert.equal(M.w.stats.ruchomych, 1);
  M.partie.set('m0', partia(r, [{ id: 'a' }, { id: 'b', x: 30 }])); M.krok(k); assert.equal(M.zywe().length, 4, 'druk się skończył'); assert.equal(M.w.stats.ruchomych, 2);
  M.partie.set('m0', partia(r, [{ id: 'a', z: 2 }, { id: 'b', x: 30, stan: 2 }])); M.krok(k); assert.equal(M.zywe().length, 2); assert.ok(M.zywe().some((s) => M.pole(s, 'z') === 2), 'podłoga się podniosła'); assert.equal(M.w.stats.ruchomych, 1);
  M.partie.set('m0', partia(r, [])); M.krok(k); assert.equal(M.zywe().length, 0); assert.deepEqual([M.w.stats.budowli, M.w.stats.robotow, M.w.stats.ruchomych], [0, 0, 0]);
  M.partie.set('m0', partia(r, [{ id: 'a' }])); M.krok(k); assert.equal(M.zywe().length, 2); M.w.wyczysc(); assert.equal(M.poj.ile, 0);
});

test('stan budowli: robot od części z maską jest tylko w swoim wydarzeniu, a pożar zdejmuje tych, do których doszedł ogień', () => {
  const r = RAPORT('g', [[0, 0, 0, 0, 15, 3, 'dyzur'], [2, 0, 0, 0, 15, 4, null], [0, 2, 0, 0, 15, 0, 'odkurzacz'], [40, 0, 0, 0, 15, 4, null], [0, 0, 9, 0, 15, 0, 'winda']]), k = kamera(20, -60, 40, [20, 0, 0]), ile = (b) => { M.partie.set('m0', partia(r, [{ id: 'a', ...b }])); M.krok(k); return M.zywe().length; }, M = miasto([partia(r, [{ id: 'a' }])]);
  assert.equal(ile({ scena: 0 }), 3, 'w godzinach obrad sprzątającego nie ma, a części pod nim też nie'); assert.equal(ile({ scena: 1 }), 5, 'po godzinach wraca'); assert.equal(ile({ scena: 8 * 3 + 1 }), 5, 'scena to reszta z dzielenia przez 8'); assert.equal(ile({ scena: 2 }), 3);
  // pali się od środka budowli: najpierw schodzą najbliżsi ognia, dalszy zostaje, a gdy budynek jest naprawiony, wszyscy wracają
  const pozar = (front) => { const [stan, druk] = kodOsmalenia({ zrodlo: [0, 0, 0], front, zasieg: 60, pali: true }); return ile({ scena: 1, stan, druk }); };
  assert.equal(pozar(0), 5, 'ogień dopiero się zaczyna'); assert.equal(pozar(0.12), 1, 'został najdalszy'); assert.equal(pozar(1), 0); const [stan, druk] = kodRuiny(0.4, 20); assert.ok(stan >= RUINA); assert.equal(ile({ stan, druk }), 0, 'szkielet'); assert.equal(ile({ scena: 1 }), 5, 'naprawiona');
  // przy pożarze części stają w chwili startowej, także na procesorze
  const [s1, d1] = kodOsmalenia({ zrodlo: [60, 60, 0], front: 0, zasieg: 60, pali: true }); ustawRuchTn(100); ile({ stan: s1, druk: d1 }); const z = M.zywe().map((s) => M.pole(s, 'z')).find((v) => v > 8); ustawRuchTn(130); M.krok(k, 0.02); assert.equal(M.zywe().map((s) => M.pole(s, 'z')).find((v) => v > 8), z, 'winda stoi');
});

test('z daleka tłum rzednie, a próg ma zapas', () => {
  const N = 200, r = RAPORT('c', Array.from({ length: N }, (_, i) => [(i % 20) * 0.1, Math.floor(i / 20) * 0.1, 0, 0, 15, 0, null])), M = miasto([partia(r, [{ id: 'a' }])]), ile = (px) => { M.krok(kamera(0, 0, naPx(px), [0, 0.01, 0])); return M.zywe().length; };
  assert.equal(ile(3.5), 0, 'za mały'); const w = ile(6); assert.ok(w > N * 0.35 && w < N * 0.65, `w połowie drogi ${w}`); assert.equal(ile(9), N);
  const cofa = ile(7.2); assert.equal(cofa, N, 'lekkie cofnięcie kamery nikogo nie zdejmuje'); assert.ok(ile(5) < N * 0.35); assert.equal(ile(3.5), 0);
});

test('kamera równoległa: liczy się wielkość i odległość od osi kadru', () => {
  const r = RAPORT('d', [[0, 0, 0, 0, 15, 0, null]]), M = miasto([partia(r, [{ id: 'a' }, { id: 'b', x: 3000 }])]), k = new THREE.OrthographicCamera(-160, 160, 90, -90, 0.1, 9000); k.up.set(0, 0, 1); k.position.set(0, -3000, 3000); k.lookAt(0, 0, 0); k.updateMatrixWorld();
  M.krok(k); assert.equal(M.zywe().length, 1, 'w kadrze'); k.zoom = 0.2; M.krok(k); assert.equal(M.zywe().length, 0, 'z oddali za mały');
});

test('gdy brakuje miejsc, zostają najbliżsi, a ulice mają swoją część puli', () => {
  const r = RAPORT('e', Array.from({ length: 100 }, (_, i) => [0, i * 0.2, 0, 0, 15, 0, null])), M = miasto([partia(r, [{ id: 'daleko', x: 150 }, { id: 'blisko', x: 0 }])], { pojemnosc: 160 }), k = kamera(-20, 10, 10, [0, 10, 0]);
  for (let i = 0; i < 40; i++) M.krok(k); const L = M.zywe(), bliskich = L.filter((s) => M.pole(s, 'x') < 10).length; assert.ok(L.length <= 160 * (1 - WIDOK_ROBOTOW.dlaUlic)); assert.equal(bliskich, 100, `najbliższych ${bliskich} z ${L.length}`);
  M.partie.clear(); M.krok(k); assert.equal(M.zywe().length, 0, 'pełna pula nie zostawia nikogo po zburzonej budowli');
});

test('na ruchomej części robot jedzie dokładnie tak jak karta', async () => {
  const { kanwa, device, kontekst, zle } = atrapaGpu(), r = new THREE.WebGPURenderer({ canvas: kanwa, device, context: kontekst }); await r.init();
  const raport = RAPORT('karta', []), od = zarejestrujRuchyTn(raport), ILE = 16, [we, wy] = [0, 1].map(() => new THREE.StorageBufferAttribute(new Float32Array(ILE * 4), 4)), sW = storage(we, 'vec4', ILE).setName('we'), sY = storage(wy, 'vec4', ILE).setName('wy'), iA = uniform(new THREE.Vector4(0, 0, 1, 0)), iB = uniform(new THREE.Vector4(0, 0, 1, 0)), iC = uniform(new THREE.Vector4());
  const jadro = Fn(() => { const w = sW.element(instanceIndex), p = vec3(w.xyz).toVar(), n = vec3(0, 0, 1).toVar(); ruchTn(p, n, { iA, iB, iC, pole: w.w }); sY.element(instanceIndex).assign(vec4(p, 0)); })().compute(ILE);
  r.compute(jadro); assert.deepEqual(zle, []); const { kod, O } = srodowisko(r, jadro), licz = tlumacz(kod); let naj = 0;
  for (const ziarno of [0.02, 0.37, 0.61, 0.98].map(Math.fround)) for (const zegar of [1, 1.013, -1.4]) for (const t of [0, 7.7, 133.3, 512, 959.5]) {
    ustawRuchTn(t); iB.value.set(ziarno, 0, zegar, 0); const f = zegar < 0 ? -zegar - 1 : (fazaRuchuTn() - (zegar - 1) + 1) % 1;
    RUCHY.slice(0, 5).forEach((q, i) => {
      const p = [6, -30, 2.5], k = [Math.cos(0.7), Math.sin(0.7)], dalej = p.map((v, j) => v + (j < 2 ? k[j] : 0)); [p, dalej].forEach((v, j) => { we.array.set([...v, 5 + MNOZNIK_RUCHU * (od + i + 1)], 4 * j); licz(j, O); });
      const g = [...wy.array.subarray(0, 3)], g2 = [...wy.array.subarray(4, 6)]; ruchCzesci(raport, q.nazwa, ziarno)(f, p, k); naj = Math.max(naj, Math.hypot(p[0] - g[0], p[1] - g[1], p[2] - g[2]));
      assert.ok(Math.hypot(k[0] - (g2[0] - g[0]), k[1] - (g2[1] - g[1])) < 5e-3, `${q.nazwa}: kierunek`);
    });
  }
  assert.ok(naj < 0.01, `największa różnica ${naj} m`); assert.equal(ruchCzesci(raport, 'dach', 0.4), null, 'ruch ze stanu budowli'); assert.equal(ruchCzesci(raport, 'nie ma', 0.4), null);
});

test('robot na wózku idzie, gdy wózek jedzie, i staje razem z nim; winda bez prądu wisi', () => {
  const r = RAPORT('f', [[0, 0, 0, 0, 15, 1, 'wozek'], [0, 0, 8, 0, 15, 0, 'winda']]), M = miasto([partia(r, [{ id: 'a', obrot: 0.5 }])]), k = kamera(0, -80, 40); ustawRuchTn(0);
  const dt = 1 / 30; let szedl = 0, stal = 0, droga = 0, odZwrotu = 0, kier = 0, pop = null, zMin = 1e9, zMax = -1e9;
  for (let i = 0; i < 30 * 70; i++) {
    krokRuchuTn(dt); M.krok(k, dt); const [a, b] = M.zywe(), x = M.pole(a, 'x'), y = M.pole(a, 'y'), l = pop ? Math.hypot(x - pop[0], y - pop[1]) : 0; droga += l; zMin = Math.min(zMin, M.pole(b, 'z')); zMax = Math.max(zMax, M.pole(b, 'z'));
    // wózek zawraca, a robot obraca się za nim: po metrze jazdy patrzy już w jej stronę
    if (l > 1e-3) { const q = Math.atan2(y - pop[1], x - pop[0]); odZwrotu = Math.cos(q - kier) < 0 ? 0 : odZwrotu + l; kier = q; }
    if (M.pole(a, 'skret') === 1) { szedl++; if (odZwrotu > 1) assert.ok(Math.cos(M.pole(a, 'kurs') - kier) > 0.98, `twarzą do kierunku jazdy: ${M.pole(a, 'kurs')}, ${kier}`); } else stal++; pop = [x, y];
  }
  assert.ok(szedl > 300 && stal > 300, `szedł ${szedl}, stał ${stal}`); assert.ok(Math.abs(M.pole(M.zywe()[0], 'obrot') - droga) < 0.6, 'krok bierze się z drogi'); assert.ok(zMin < 8.05 && zMax > 23.5, `winda ${zMin} … ${zMax}`);
  M.partie.set('m0', partia(r, [{ id: 'a', obrot: 0.5, zegar: -1.31 }])); M.krok(k); const z = M.pole(M.zywe()[1], 'z'); for (let i = 0; i < 60; i++) { krokRuchuTn(dt); M.krok(k, dt); } assert.equal(M.pole(M.zywe()[1], 'z'), z); assert.equal(M.pole(M.zywe()[0], 'skret'), 0);
});

test('cień: na ulicy cała sylwetka, w budowli tylko tyle metrów od stóp, ile pozwala podłoga; na drugim końcu miasta to samo', () => {
  const poj = utworzPojazdy({ modele: Z, pojemnosc: 8 }), slo = new THREE.DirectionalLight(0xffffff, 3); slo.position.set(-6, 0, 3); poj.ustawSlonce(-6, 0, 3, 0.02);      // Słońce nisko: cień wzrostu 1,9 m ma 3,8 m
  const gdzie = [{ x: 0 }, { x: 900, y: -700, z: 8 }], S = gdzie.flatMap((g) => [poj.dodaj('pierscien', { ...g, swiatla: SW.pozycyjne }), poj.dodaj('pierscien', { ...g, pochylenie: 1.3, swiatla: SW.pozycyjne | SW.wBudowli }), poj.dodaj('pierscien', { ...g, pochylenie: 0, swiatla: SW.pozycyjne | SW.wBudowli | SW.laduje })]);
  for (let i = 0; i < S.length * REKORD; i++) poj.gpu[i] = poj.rek[i]; const k = kamera(0, -20, 12), sc = new THREE.Scene(); sc.add(slo, poj.grupa);
  const b = RYS.zbuduj(poj.sladR, { kamera: k, swiatla: [slo] }), O = RYS.srodowisko(b, k, {}, poj.sladR.matrixWorld), rog = RYS.wierzcholki(b, O), piksel = RYS.piksele(b, O);
  Object.values(O.uniformy).find((q) => q?.isVector3 && q.lengthSq() === 0).copy(slo.position);      // położenie światła wpisuje dopiero prawdziwy rysunek
  for (const s of S) {
    const R4 = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => rog({ position: [x, y, 0], normal: [0, 0, 1] }, s).v), dlugo = Math.max(...R4.map((v) => v.vRcP[0])), zasieg = [1e3, 1.3, 0.4][s % 3];
    // najciemniejsze miejsce w poprzek cienia, `x` metrów od środka stóp w stronę od Słońca
    const c = (x) => { let naj = 0; for (let y = -0.33; y < 0.34; y += 0.03) naj = Math.max(naj, piksel(0, 0, { ...R4[0], vRcP: [x, y, R4[0].vRcP[2]] }).at(-1)); return naj; }, opis = `robot ${s}: ${[0.05, 0.5, 0.9, 1.3, 2.6].map((x) => c(x).toFixed(2))}, prostokąt do ${dlugo.toFixed(2)} m`;
    assert.ok(c(0.05) > 0.55, 'styk pod stopą; ' + opis); if (s % 3 === 0) assert.ok(dlugo > 3 && c(2.6) > 0.6, 'na ulicy cały; ' + opis); else assert.ok(dlugo <= zasieg + 0.4 && c(zasieg + 0.06) < 0.03 && c(2.6) < 1e-3, 'w budowli krótki; ' + opis);
    if (s % 3 === 1) assert.ok(c(0.5) > 0.6 && c(0.9) < c(0.5) - 0.1 && c(0.9) > 0.1, 'gaśnie łagodnie; ' + opis);
  }
});

test('moduł nie sięga strony ani losowości gry, a miejsca w gotowych modelach miasta są poprawne', () => {
  const kod = readFileSync('dema/budowa-miasta/robotyBudowli.js', 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''); assert.ok(!/\bwindow\b|\bdocument\b|Math\.random|positionWorld/.test(kod));
  // miejsca w gotowych modelach miasta: liczby, znany numer i ruch, część z tego samego pliku, w obrębie działki
  const kat = 'dema/budynki-miasta/tn2/'; if (!existsSync(kat)) return;
  for (const f of readdirSync(kat).filter((n) => n.startsWith('tn-bo-') && n.endsWith('.json'))) {
    const j = JSON.parse(readFileSync(kat + f, 'utf8')); if (!j.roboty?.length) continue;
    for (const q of j.roboty) {
      const [x, y, z, kurs, numer, ruch, element = null] = q, opis = `${f}: ${JSON.stringify(q)}`; assert.ok([x, y, z, kurs].every(Number.isFinite) && ROBOTY[numer] && [0, 1, 2, 3, 4].includes(ruch), opis);
      assert.ok(x >= j.zakres.min[0] && x <= j.zakres.max[0] && y >= j.zakres.min[1] && y <= j.zakres.max[1] && z >= -0.5 && z <= j.zakres.max[2], opis); if (element) assert.ok(ruchCzesci(j, element, 0.5), opis);
    }
  }
});
