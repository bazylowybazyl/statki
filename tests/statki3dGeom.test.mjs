// Generator statków 3D (demo `dema/statki-3d.html`) — czyste narzędzia geometrii, kontrakt, AO i okręt próbny.
// Wszystko działa w Node bez three i bez DOM. Testy nie mierzą czasu ściany.
// node --test tests/statki3dGeom.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  WARSTWY, MATERIALY, LICO, PALETA_TN, TYPY_GNIAZD, DALEKO_OD_KRAWEDZI, normalizujSpec, poziomySpec, srgbNaLiniowo,
} from '../dema/statki-3d/gen/kontrakt.js';
import { mulberry32, hash32, hashNapis, hashWielu, hash01, stworzLos, ziarnoZ } from '../dema/statki-3d/gen/geom/prng.js';
import {
  pole, srodek, pudlo, zawiera, czyWypukly, przytnijPolplaszczyzna, przytnijPasem, przytnijWielokatem, odsun, zetnijRogi,
  prostokat, prostokatSciety, trapez, klin as klin2, foremny, obroc, lustroY, skaluj, linieObrysu, odlegloscOdObrysu, glownaKrawedz,
} from '../dema/statki-3d/gen/geom/wielokat.js';
import {
  pryzma, skrzynia, klin, tnij, fazuj, walec, stozekSciety, beczka, kopula, pierscien, rura, osRury, punktNaOsi, obejma,
  plaszczyzna, plaszczyzna3, plaszczyznaSpadku, objetosc, pudloBryly, plaszczyznyBryly, wPlaszczyznach,
  lustroYBryly, obrocBryleZ, przesunBryle, transformuj, podzielSiatkowo, podzielRame, podzielOsiowo, poleWielokata,
} from '../dema/statki-3d/gen/geom/bryla.js';
import {
  stworzPisarza, czesciZBryl, lustroYCzesci, obrocCzescZ, przesunCzesc, scalCzesci, pudloCzesci, liczTrojkaty,
  liczWierzcholki, objetoscCzesci, krawedzieBezPary, dane2BezUkladu,
} from '../dema/statki-3d/gen/geom/siatka.js';
import { wypieczAO, zbudujMapeWysokosci, probkaWysokosci } from '../dema/statki-3d/gen/ao.js';
import { zbudujOkret } from '../dema/statki-3d/warianty/zero/index.js';

const OPIS = { warstwa: 'pancerz', material: 'pancerz' };
const blisko = (a, b, eps, co = '') => assert.ok(Math.abs(a - b) <= eps, `${co} oczekiwane ${b} ± ${eps}, jest ${a}`);
const siatka = (bryla, opis = OPIS) => czesciZBryl(bryla, opis);

/** Bryła zamknięta, z normalnymi na zewnątrz: każda krawędź ma parę, objętość ze znakiem > 0. */
function zamknieta(bryla, co) {
  const cz = siatka(bryla);
  assert.equal(krawedzieBezPary(cz), 0, `${co}: krawędzie bez pary`);
  assert.ok(objetoscCzesci(cz) > 0, `${co}: objętość siatki ze znakiem`);
  const v = objetosc(bryla);                                        // z punktów bryły (double), nie z float32 siatki
  assert.ok(v > 0, `${co}: objętość ze znakiem ${v}`);
  for (const s of bryla.sciany) {
    blisko(Math.hypot(s.n[0], s.n[1], s.n[2]), 1, 1e-9, `${co}: normalna ściany`);
  }
  return v;
}

// ───────────────────────────────────────────── czystość modułów

test('moduły generatora są czyste: bez three, DOM i Math.random', () => {
  const pliki = [
    'gen/kontrakt.js', 'gen/ao.js', 'gen/geom/prng.js', 'gen/geom/wielokat.js', 'gen/geom/bryla.js', 'gen/geom/siatka.js',
    'warianty/zero/index.js',
  ];
  for (const p of pliki) {
    const kod = readFileSync(new URL(`../dema/statki-3d/${p}`, import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.ok(!/from\s+['"]three/.test(kod), `${p}: import three`);
    assert.ok(!/Math\.random/.test(kod), `${p}: Math.random`);
    assert.ok(!/\b(window|document|navigator)\s*\./.test(kod), `${p}: DOM`);
    assert.ok(!/performance\.now|Date\.now/.test(kod), `${p}: zegar`);
  }
});

// ───────────────────────────────────────────── kontrakt

test('kontrakt: warstwy, lica, materiały', () => {
  assert.deepEqual([...WARSTWY], ['rdzen', 'szkielet', 'systemy', 'pancerz', 'detal', 'emisja']);
  assert.deepEqual({ ...LICO }, { LICO: 0, FAZA: 1, BOK: 2, DNO: 3, WNETRZE: 4 });
  const klucze = ['pancerz', 'pancerzNadbudowka', 'pancerzCiemny', 'maszynownia', 'stal', 'stalCiemna', 'miedz', 'kabel', 'zolty',
    'okno', 'lampaCzerwona', 'lampaZielona', 'lampaBiala', 'zar'];
  assert.deepEqual(Object.keys(MATERIALY), klucze);
  for (const k of klucze) {
    const m = MATERIALY[k];
    assert.ok(['pancerz', 'metal', 'emisja'].includes(m.rodzaj), `${k}: rodzaj`);
    assert.equal(m.barwa.length, 3);
    for (const c of m.barwa) assert.ok(c >= 0 && c <= 1, `${k}: barwa liniowa 0–1`);
    assert.ok(m.szorstkosc > 0 && m.szorstkosc <= 1 && m.metal >= 0 && m.metal <= 1, `${k}: szorstkość / metal`);
    assert.equal(m.emisja > 0, m.rodzaj === 'emisja', `${k}: emisja tylko w rodzaju emisja`);
  }
  // pancerz TN: kość słoniowa (ciepła), albedo pod progiem bloomu także przy pełnym świetle
  const p = MATERIALY.pancerz.barwa;
  assert.ok(p[0] > p[1] && p[1] > p[2] && p[0] < 0.8, 'pancerz ciepły i poniżej 0,8');
  assert.deepEqual([...PALETA_TN.hull], [...srgbNaLiniowo(208, 204, 196)]);
  blisko(PALETA_TN.hull[0], 0.631, 0.002, 'paleta TN hull.r');
  assert.equal(TYPY_GNIAZD.length, 11);
});

test('kontrakt: normalizujSpec — domyślny pancernik TN, walidacja, stałe klucze', () => {
  const s = normalizujSpec();
  assert.equal(s.L, 612); assert.equal(s.W, 377); assert.equal(s.przesadaStopni, 1.3);
  // SKALA (BRIEF § 2): ułamki L wzoru × 612, nie liczby w j. z raportu liczonego dla L = 1040
  blisko(s.H / s.L, 0.12, 0.004, 'kadłub 0,12 L');
  blisko(s.zKil, -0.56 * s.H, 1e-9); blisko(s.zPoklad, s.zKil + s.H, 1e-9);
  const p = poziomySpec(s);
  blisko(p.krok, s.stopien * s.przesadaStopni, 1e-9);
  assert.ok(p.krok >= 8 && p.krok <= 10, `stopień między poziomami płyt Z przesadą 8–10 j.: ${p.krok}`);
  assert.ok(s.gruboscPlyty >= 8 && s.gruboscPlyty <= 10, `widoczna krawędź płyty 8–10 j.: ${s.gruboscPlyty}`);
  assert.ok(s.faza >= 0.15 * s.gruboscPlyty && s.faza <= 0.25 * s.gruboscPlyty, `faza 15–25% grubości płyty: ${s.faza}`);
  blisko(s.szerRowuOsi / s.L, 0.054, 0.002, 'rów osi 0,054 L');
  assert.ok(s.szerRowu >= 22 && s.szerRowu <= 30, `rów boczny 22–30 j.: ${s.szerRowu}`);
  assert.ok(s.glebokoscRowu >= 0.5 * s.H && s.glebokoscRowu <= 0.6 * s.H, `głębokość rowu 50–60% kadłuba: ${s.glebokoscRowu}`);
  assert.ok(s.glebokoscRowu / s.szerRowuOsi > 1.05 && s.glebokoscRowu / s.szerRowuOsi < 1.4, 'proporcja głębokość / szerokość rowu osi ≈ 1,2');
  blisko(p.z(1), s.zPoklad, 1e-9); blisko(p.z(2), s.zPoklad + p.krok, 1e-9); blisko(p.zDno, s.zPoklad - s.glebokoscRowu, 1e-9);
  assert.ok(Object.isFrozen(s));
  assert.equal(normalizujSpec({ ziarno: 'bellator' }).ziarno, hashNapis('bellator'));
  assert.equal(normalizujSpec({ ziarno: 7 }).ziarno, 7);
  assert.deepEqual(Object.keys(normalizujSpec({ zebra: 1, alfa: 2, L: 500 })).slice(-2), ['alfa', 'zebra']);
  assert.equal(JSON.stringify(normalizujSpec({ L: 500, alfa: 2 })), JSON.stringify(normalizujSpec({ alfa: 2, L: 500 })));
  assert.throws(() => normalizujSpec({ L: -1 }));
  assert.throws(() => normalizujSpec({ H: NaN }));
  assert.throws(() => normalizujSpec({ glebokoscRowu: 500 }));
  assert.throws(() => normalizujSpec({ zKil: 10, zPoklad: 0 }));
});

// ───────────────────────────────────────────── PRNG

test('prng: determinizm, zakresy, gałęzie, hash', () => {
  const a = mulberry32(12345), b = mulberry32(12345), c = mulberry32(12346);
  const ciagA = Array.from({ length: 64 }, () => a()), ciagB = Array.from({ length: 64 }, () => b()), ciagC = Array.from({ length: 64 }, () => c());
  assert.deepEqual(ciagA, ciagB);
  assert.notDeepEqual(ciagA, ciagC);
  for (const v of ciagA) assert.ok(v >= 0 && v < 1);
  // przypięte wartości: zmiana algorytmu zmieniłaby każdy okręt z ziarna
  assert.equal(hash32(1), 1364076727);
  assert.equal(Math.round(mulberry32(1)() * 1e9), 627073941);
  assert.equal(hashNapis('terra nova'), hashNapis('terra nova'));
  assert.notEqual(hashNapis('terra nova'), hashNapis('terra novb'));
  assert.equal(hashWielu(1, 2, 'a'), hashWielu(1, 2, 'a'));
  assert.notEqual(hashWielu(1, 2), hashWielu(2, 1));
  assert.equal(hashWielu(0.5), hashWielu(0.5));
  assert.notEqual(hashWielu(0.5), hashWielu(0.25));
  assert.equal(hashWielu(0), hashWielu(-0));
  const h = hash01(3, 'x'); assert.ok(h >= 0 && h < 1);
  assert.equal(ziarnoZ('x'), hashNapis('x')); assert.equal(ziarnoZ(5), 5);

  const los = stworzLos(99);
  let suma = 0;
  for (let i = 0; i < 2000; i++) {
    const z = los.zakres(-3, 5); assert.ok(z >= -3 && z < 5);
    const k = los.calk(2, 6); assert.ok(Number.isInteger(k) && k >= 2 && k <= 6);
    assert.ok(['a', 'b', 'c'].includes(los.wybor(['a', 'b', 'c'])));
    suma += los.los();
  }
  blisko(suma / 2000, 0.5, 0.03, 'średnia strumienia');
  assert.deepEqual(stworzLos(4).tasuj([1, 2, 3, 4, 5]).sort(), [1, 2, 3, 4, 5]);
  assert.equal(stworzLos(4).wyborWazony(['a', 'b'], [0, 1]), 'b');
  // gałąź nie zależy od tego, ile liczb zużył rodzic
  const r1 = stworzLos(7), r2 = stworzLos(7);
  r2.los(); r2.los(); r2.los();
  assert.equal(r1.galaz('plyty').los(), r2.galaz('plyty').los());
  assert.notEqual(r1.galaz('plyty').los(), r1.galaz('okna').los());
});

// ───────────────────────────────────────────── wielokąty

test('wielokąt: pole, środek, test punktu, wypukłość', () => {
  const p = prostokat(-2, -1, 4, 3);
  blisko(pole(p), 24, 1e-12); assert.deepEqual(srodek(p), [1, 1]);
  assert.ok(czyWypukly(p)); assert.ok(!czyWypukly(p.slice().reverse()));
  assert.ok(zawiera(p, 0, 0)); assert.ok(zawiera(p, 4, 3)); assert.ok(!zawiera(p, 4.01, 0));
  assert.deepEqual(pudlo(p), { min: [-2, -1], max: [4, 3] });
  blisko(pole(foremny(64, 10)), Math.PI * 100, 0.6);
});

test('wielokąt: przycięcie półpłaszczyzną, pasem, wielokątem', () => {
  const p = prostokat(0, 0, 10, 4);
  const l = przytnijPolplaszczyzna(p, 1, 0, 3);                 // x ≤ 3
  blisko(pole(l), 12, 1e-9); assert.ok(czyWypukly(l));
  assert.deepEqual(przytnijPolplaszczyzna(p, 1, 0, -1), []);      // nic nie zostaje
  blisko(pole(przytnijPolplaszczyzna(p, 1, 0, 50)), 40, 1e-9);    // bez zmian
  blisko(pole(przytnijPolplaszczyzna(p, 1, 1, 4)), 8, 1e-9);      // skos 45°: trójkąt 4 × 4 / 2
  blisko(pole(przytnijPasem(p, 1, 0, 2, 7)), 20, 1e-9);
  blisko(pole(przytnijPasem(p, 0, 2, 2, 6)), 20, 1e-9);           // normalna nieznormalizowana: 1 ≤ y ≤ 3
  const c = przytnijWielokatem(prostokat(-5, -5, 5, 5), obroc(prostokat(-5, -5, 5, 5), 45));
  blisko(pole(c), 200 * (Math.SQRT2 - 1), 1e-6);                  // ośmiokąt foremny
  assert.equal(c.length, 8); assert.ok(czyWypukly(c));
});

test('wielokąt: odsunięcie do środka — także ze znikającymi krawędziami', () => {
  const p = prostokat(0, 0, 20, 10);
  blisko(pole(odsun(p, 2)), 16 * 6, 1e-9);
  assert.deepEqual(odsun(p, 5), []);                              // znika cały
  assert.deepEqual(odsun(p, 9), []);
  blisko(pole(odsun(p, [1, 0, 3, 0])), 20 * 6, 1e-9);             // per krawędź: dół 1, góra 3
  blisko(pole(odsun(p, -1)), 22 * 12, 1e-6);                      // na zewnątrz, narożniki na ostro
  // prostokąt ze ścięciami 2: przy odsunięciu 5 ścięcia znikają (2 / (2 − √2) ≈ 3,41 < 5) → czysty prostokąt
  const s = prostokatSciety(0, 0, 40, 30, 2);
  assert.equal(s.length, 8);
  const w = odsun(s, 5);
  assert.equal(w.length, 4, 'krawędzie ścięć znikły');
  blisko(pole(w), 30 * 20, 1e-9); assert.ok(czyWypukly(w));
  // przy odsunięciu 1 ścięcia zostają, pole = prostokąt − 4 rogi
  const m = odsun(s, 1);
  assert.equal(m.length, 8);
  const c = 2 + Math.SQRT2 - 2;                                    // przyprostokątna po odsunięciu: 2 − 2 + √2
  blisko(pole(m), 38 * 28 - 4 * (c * c) / 2, 1e-9);
  // trójkąt: odsunięcie o promień okręgu wpisanego i więcej → pusty
  const t = klin2(0, 0, 30, 0, 0, 40);                            // r wpisanego = 10
  assert.ok(odsun(t, 9.9).length === 3); assert.deepEqual(odsun(t, 10.1), []);
});

test('wielokąt: ścięcia rogów, trapez, klin, obrót, lustro', () => {
  const s = prostokatSciety(0, 0, 10, 6, 1);
  assert.equal(s.length, 8); blisko(pole(s), 60 - 4 * 0.5, 1e-12); assert.ok(czyWypukly(s));
  const j = prostokatSciety(0, 0, 10, 6, { pp: 2 });              // jeden róg: (x1, y1)
  assert.equal(j.length, 5); blisko(pole(j), 60 - 2, 1e-12);
  assert.ok(!zawiera(j, 9.5, 5.5)); assert.ok(zawiera(j, 0.1, 5.9));
  assert.equal(prostokatSciety(0, 0, 10, 6, [0, 3, 0, 0]).length, 5);
  // ścięcie za duże jest ograniczane — wielokąt zostaje wypukły i niepusty
  const d = zetnijRogi(prostokat(0, 0, 10, 6), 50);
  assert.ok(d.length >= 4 && czyWypukly(d) && pole(d) > 0);
  const tr = trapez(0, -5, 5, 10, -2, 2);
  blisko(pole(tr), (10 + 4) / 2 * 10, 1e-12); assert.ok(czyWypukly(tr));
  blisko(pole(klin2(0, 0, 0, 4, 3, 0)), 6, 1e-12); assert.ok(czyWypukly(klin2(0, 0, 0, 4, 3, 0)));
  assert.deepEqual(obroc([[1, 0], [0, 2]], 90), [[0, 1], [-2, 0]]);  // 90° dokładnie
  const lu = lustroY(tr);
  assert.ok(czyWypukly(lu), 'lustro zachowuje obieg przeciwny do zegara');
  blisko(pole(lu), pole(tr), 1e-12);
  assert.deepEqual(lu.map((p) => p[1]).sort((a, b) => a - b), tr.map((p) => -p[1]).sort((a, b) => a - b));
  assert.ok(pole(skaluj(tr, 1, -1)) > 0);
});

// ───────────────────────────────────────────── bryły

test('bryła: pryzma — objętość, zamkniętość, normalne na zewnątrz', () => {
  const b = skrzynia(0, 0, 0, 4, 3, 2);
  blisko(zamknieta(b, 'skrzynia'), 24, 1e-9);
  blisko(objetosc(b), 24, 1e-12);
  assert.deepEqual(pudloBryly(b), { min: [0, 0, 0], max: [4, 3, 2] });
  const o = pryzma(prostokatSciety(-10, -5, 10, 5, 2), 1, 4);
  blisko(zamknieta(o, 'ośmiokąt'), (200 - 8) * 3, 1e-9);
  assert.equal(o.sciany.filter((s) => s.lico === LICO.LICO).length, 1);
  assert.equal(o.sciany.filter((s) => s.lico === LICO.BOK).length, 8);
  const pl = plaszczyznyBryly(o);
  assert.equal(pl.length, 10);
  assert.ok(wPlaszczyznach(pl, 0, 0, 2)); assert.ok(!wPlaszczyznach(pl, 9.5, 4.5, 2)); assert.ok(!wPlaszczyznach(pl, 0, 0, 5));
  assert.throws(() => pryzma(prostokat(0, 0, 1, 1), 2, 2));
});

test('bryła: pryzma odrzuca wielokąt w złym obiegu, wklęsły i zdegenerowany', () => {
  const kw = [[0, 0], [4, 0], [4, 3], [0, 3]];
  assert.ok(objetosc(pryzma(kw, 0, 2)) > 0);
  // obieg zgodny z zegarem dawał bryłę wywróconą (objętość ujemna) bez błędu
  assert.throws(() => pryzma(kw.slice().reverse(), 0, 2), /obieg/);
  // wielokąt wklęsły z fazą dawał siatkę otwartą bez błędu
  const wklesly = [[0, 0], [6, 0], [6, 6], [3, 2], [0, 6]];
  assert.ok(pole(wklesly) > 0);
  assert.throws(() => pryzma(wklesly, 0, 2, { fazaGora: 0.3 }), /wklęsły/);
  assert.throws(() => pryzma(wklesly, 0, 2), /wklęsły/);
  assert.throws(() => pryzma([[0, 0], [4, 0], [4, 0], [4, 3], [0, 3]], 0, 2), /zerową długość/);
  assert.throws(() => pryzma([[0, 0], [4, 0], [8, 0]], 0, 2), /zerowym polu/);
  assert.throws(() => pryzma([[0, 0], [4, 0], [4, NaN]], 0, 2), /NaN/);
  assert.throws(() => skrzynia(0, 0, 0, 0, 3, 2), /zerow/);
  // punkty współliniowe i szum numeryczny przycięć przechodzą (tolerancja względna)
  zamknieta(pryzma([[0, 0], [2, 0], [4, 0], [4, 3], [0, 3]], 0, 2, { fazaGora: 0.3 }), 'punkt współliniowy');
  zamknieta(pryzma([[0, 0], [300, 0], [300 + 1e-11, 150], [300, 300], [0, 300]], 0, 2), 'szum 1e-11');
});

test('bryła: cięcie płaszczyzną — objętość, domknięty przekrój, przypadki brzegowe', () => {
  const s = skrzynia(0, 0, 0, 10, 10, 10);
  const pol = tnij(s, [1, 0, 0, 5]);                                // x ≤ 5
  blisko(zamknieta(pol, 'połowa'), 500, 1e-9);
  const skos = tnij(s, [1, 0, 1, 10]);                              // x + z ≤ 10: połowa po przekątnej
  blisko(zamknieta(skos, 'skos'), 500, 1e-9);
  assert.equal(skos.sciany.length, 5);
  const rog = tnij(s, [1, 1, 1, 3]);                                // odcięty wszystko poza narożnikiem: czworościan
  blisko(zamknieta(rog, 'narożnik'), 27 / 6, 1e-9);
  assert.equal(rog.sciany.length, 4);
  const bezRogu = tnij(s, [-1, -1, -1, -3]);
  blisko(zamknieta(bezRogu, 'bez narożnika'), 1000 - 27 / 6, 1e-9);
  assert.equal(tnij(s, [1, 0, 0, 20]), s, 'płaszczyzna obok bryły — ta sama bryła');
  assert.equal(tnij(s, [1, 0, 0, 10]), s, 'płaszczyzna po ścianie — ta sama bryła');
  assert.equal(tnij(s, [1, 0, 0, -1]).sciany.length, 0, 'wszystko odcięte');
  assert.equal(tnij(s, [1, 0, 0, 0]).sciany.length, 0, 'zostaje sama ściana — bryła pusta');
  // płaszczyzna dokładnie przez krawędź i wierzchołki
  blisko(zamknieta(tnij(s, [1, -1, 0, 0]), 'przez krawędź'), 500, 1e-9);
  // seria cięć: sześcian → ośmiościan ścięty; zawsze zamknięty
  let b = s;
  for (const n of [[1, 1, 0], [1, -1, 0], [-1, 1, 0], [-1, -1, 0], [0, 1, 1], [0, -1, 1], [1, 0, -1]]) {
    b = tnij(przesunBryle(b, 0, 0, 0), plaszczyzna(n[0], n[1], n[2], n[0] * 5 + n[1] * 5 + n[2] * 5 + 4));
    zamknieta(b, `seria ${n}`);
  }
  assert.throws(() => tnij(pierscien([0, 0, 0], [0, 0, 1], 1, 2, 1, 8), [1, 0, 0, 0]), /wypukła/);
});

test('bryła: fazy krawędzi to prawdziwa geometria', () => {
  const a = 20, h = 6, f = 2;
  const b = pryzma(prostokat(0, 0, a, a), 0, h, { fazaGora: f });
  const ostroslup = (f / 3) * (a * a + (a - 2 * f) ** 2 + a * (a - 2 * f));
  blisko(zamknieta(b, 'faza górna'), a * a * (h - f) + ostroslup, 1e-9);
  const fazy = b.sciany.filter((s) => s.lico === LICO.FAZA);
  assert.equal(fazy.length, 4);
  for (const s of fazy) { blisko(s.n[2], Math.SQRT1_2, 1e-9, 'faza 45°'); assert.equal(s.w.length, 4); }
  const gora = b.sciany.find((s) => s.rola === 'gora');
  blisko(poleWielokata(gora.w), (a - 2 * f) ** 2, 1e-9, 'wierzch pomniejszony o fazy');
  // góra i dół, różna szerokość i wysokość
  const c = pryzma(prostokat(0, 0, a, a), 0, h, { fazaGora: { szer: 3, wys: 1 }, fazaDol: 1 });
  const vG = (1 / 3) * (a * a + (a - 6) ** 2 + a * (a - 6)), vD = (1 / 3) * (a * a + (a - 2) ** 2 + a * (a - 2));
  blisko(zamknieta(c, 'faza góra + dół'), a * a * (h - 2) + vG + vD, 1e-9);
  assert.equal(c.sciany.filter((s) => s.lico === LICO.FAZA).length, 8);
  // faza per krawędź: tylko jedna
  const d = pryzma(prostokat(0, 0, a, a), 0, h, { fazaGora: [f, 0, 0, 0] });
  blisko(zamknieta(d, 'jedna faza'), a * a * h - (f * f / 2) * a, 1e-9);
  assert.equal(d.sciany.filter((s) => s.lico === LICO.FAZA).length, 1);
  // faza większa niż krótkie ścięcia rogów: krawędzie znikają, bryła zostaje zamknięta i wypukła
  const e = pryzma(prostokatSciety(0, 0, 30, 20, 1), 0, 8, { fazaGora: 4, fazaDol: 1.5 });
  const vE = zamknieta(e, 'faza > ścięcie');
  assert.ok(vE > 0.7 * 30 * 20 * 8 && vE < 30 * 20 * 8);
  // fazuj wprost na walcu (krawędź denka)
  const w = fazuj(walec([0, 0, 0], [0, 0, 5], 4, 12), { rolaA: 'bok', rolaB: 'gora', faza: 1 });
  zamknieta(w, 'walec z fazą');
  assert.equal(w.sciany.filter((s) => s.lico === LICO.FAZA).length, 12);
});

test('bryła: połać pochyła, klin, płyta pochyła o stałej grubości', () => {
  const p = prostokat(0, 0, 10, 8);
  // wierzch opada w +x pod 45° od x = 4 (tam z = 6): dwie połacie
  const b = pryzma(p, 0, 6, { gora: plaszczyznaSpadku(4, 0, 6, 1, 0, 45) });
  blisko(zamknieta(b, 'połać'), 8 * (4 * 6 + 6 * 6 / 2), 1e-9);
  assert.equal(b.sciany.filter((s) => s.rola === 'gora').length, 2);
  // fazy idą także po krawędziach połaci
  const bf = pryzma(p, 0, 6, { gora: plaszczyznaSpadku(4, 0, 6, 1, 0, 30), fazaGora: 0.5 });
  zamknieta(bf, 'połać z fazami');
  assert.ok(bf.sciany.filter((s) => s.lico === LICO.FAZA).length >= 5);
  // klin zadany wysokościami: objętość = pole × (średnia wysokość − spód)
  const k = klin(p, 0, [0, 0, 2], [10, 0, 5]);
  blisko(zamknieta(k, 'klin'), 80 * 3.5, 1e-9);
  // połać przez trzy punkty
  const pl = plaszczyzna3([0, 0, 3], [10, 0, 3], [0, 8, 7]);
  assert.ok(pl[2] > 0);
  blisko(zamknieta(pryzma(p, 0, 20, { gora: pl }), 'trzy punkty'), 80 * 5, 1e-9);
  // góra i dół równoległe: stała grubość w pionie
  const gora = plaszczyznaSpadku(0, 0, 10, 1, 0, 25), dol = plaszczyznaSpadku(0, 0, 8, 1, 0, 25);
  const pp = pryzma(p, 0, 11, { gora, dol, fazaGora: 0.4, fazaDol: 0.2 });
  const v = zamknieta(pp, 'płyta pochyła');
  assert.ok(v < 80 * 2 && v > 80 * 2 * 0.9);
  blisko(zamknieta(pryzma(p, 0, 11, { gora, dol }), 'płyta pochyła bez faz'), 160, 1e-9);
});

test('bryła: lustro, obrót, przesunięcie, wstawienie w układ', () => {
  const b = pryzma(klin2(0, 1, 6, 1, 0, 5), 0, 3, { fazaGora: 0.5 });
  const v = zamknieta(b, 'wzór');
  const l = lustroYBryly(b);
  blisko(zamknieta(l, 'lustro'), v, 1e-9);
  assert.deepEqual(pudloBryly(l).min[1], -5);
  for (const s of l.sciany) {                                       // normalna z obiegu zgadza się z zapisaną
    const [a, bb, c] = s.w;
    const nx = (bb[1] - a[1]) * (c[2] - a[2]) - (bb[2] - a[2]) * (c[1] - a[1]);
    const ny = (bb[2] - a[2]) * (c[0] - a[0]) - (bb[0] - a[0]) * (c[2] - a[2]);
    const nz = (bb[0] - a[0]) * (c[1] - a[1]) - (bb[1] - a[1]) * (c[0] - a[0]);
    assert.ok(nx * s.n[0] + ny * s.n[1] + nz * s.n[2] > 0, 'obieg ściany po lustrze');
  }
  blisko(zamknieta(obrocBryleZ(b, 37, 2, 2), 'obrót'), v, 1e-9);
  assert.deepEqual(pudloBryly(obrocBryleZ(skrzynia(0, 0, 0, 2, 1, 1), 90)), { min: [-1, 0, 0], max: [0, 2, 1] });
  assert.deepEqual(pudloBryly(przesunBryle(skrzynia(0, 0, 0, 2, 1, 1), 5, 5, 5)).min, [5, 5, 5]);
  // układ lewoskrętny odwraca obieg — objętość dalej dodatnia
  blisko(zamknieta(transformuj(b, { o: [1, 2, 3], x: [0, 1, 0], y: [1, 0, 0], z: [0, 0, 1] }), 'układ lewy'), v, 1e-9);
  blisko(zamknieta(transformuj(b, { o: [1, 2, 3], x: [0, 0, 1], y: [1, 0, 0], z: [0, 1, 0] }), 'układ prawy'), v, 1e-9);
});

test('bryła: walce, stożki, beczki, kopuły, pierścienie', () => {
  const n = 16, r = 5, h = 7;
  const poleN = 0.5 * n * r * r * Math.sin((2 * Math.PI) / n);
  const w = walec([1, 2, 3], [1, 2, 3 + h], r, n);
  blisko(zamknieta(w, 'walec'), poleN * h, 1e-9);
  assert.equal(w.wypukla, true);
  for (const s of w.sciany.filter((e) => e.nw)) for (const q of s.nw) blisko(Math.hypot(q[0], q[1], q[2]), 1, 1e-9, 'normalna gładka');
  assert.ok(walec([0, 0, 0], [0, 0, 1], 1, 8, { gladkie: false }).sciany.every((s) => !s.nw));
  // walec po dowolnej osi: ta sama objętość
  blisko(zamknieta(walec([0, 0, 0], [3, 4, 12], r, n), 'walec ukośny'), poleN * 13, 1e-9);
  blisko(zamknieta(stozekSciety([0, 0, 0], [0, 0, h], r, 2, n), 'stożek ścięty'), poleN * h * (1 + 0.4 + 0.16) / 3, 1e-9);
  blisko(zamknieta(stozekSciety([0, 0, 0], [0, 0, h], r, 0, n), 'stożek'), poleN * h / 3, 1e-9);
  // beczka: najszersza w brzuchu, węższa na końcach
  const b = beczka([0, 0, 0], [20, 0, 0], 6, 20, { segmenty: 8 });
  const vb = zamknieta(b, 'beczka');
  assert.ok(vb > Math.PI * 36 * 20 * 0.7 && vb < Math.PI * 36 * 20);
  const promien = (x) => Math.max(...b.sciany.flatMap((s) => s.w).filter((p) => Math.abs(p[0] - x) < 1e-6).map((p) => Math.hypot(p[1], p[2])));
  blisko(promien(0), 6 * 0.8, 1e-9, 'nasada'); blisko(promien(20), 6 * 0.85, 1e-9, 'wylot');
  blisko(Math.max(...b.sciany.flatMap((s) => s.w).map((p) => Math.hypot(p[1], p[2]))), 6, 1e-9, 'brzuch');
  // kopuła: podstawa r, wierzch płaski, wysokość poniżej czaszy
  const k = kopula([0, 0, 10], 8, 3, 24, { pierscienie: 5, plaski: 0.3 });
  zamknieta(k, 'kopuła');
  const pk = pudloBryly(k);
  blisko(pk.min[2], 10, 1e-9); assert.ok(pk.max[2] > 12 && pk.max[2] <= 13 + 1e-9);
  blisko(pk.max[0], 8, 1e-9);
  zamknieta(kopula([0, 0, 0], 5, 5, 12, { plaski: 0 }), 'półkula z czubkiem');
  // pierścień
  const p = pierscien([0, 0, 0], [0, 0, 1], 3, r, 2, n);
  blisko(zamknieta(p, 'pierścień'), (poleN - poleN * 9 / 25) * 2, 1e-9);
  blisko(zamknieta(pierscien([0, 0, 0], [1, 0, 0], 0, r, 2, n), 'krążek'), poleN * 2, 1e-9);
});

test('bryła: rura po łamanej — ciągłość, promień, kolana', () => {
  const r = 2, rg = 10, n = 12;
  const b = rura([[0, 0, 0], [50, 0, 0], [50, 50, 0]], r, n, { rGiecia: rg });
  zamknieta(b, 'rura 90°');
  blisko(b.dlugosc, 40 + 40 + (Math.PI / 2) * rg * (Math.sin(Math.PI / 16) / (Math.PI / 16)), 1e-6, 'długość osi (łuk z 4 cięciw)');
  const st = b.os.stacje;
  // kolano 90° = 4 odcinki po 22,5°; stacje łuku leżą na okręgu o promieniu gięcia
  const luk = st.filter((e) => e.luk);
  assert.equal(luk.length, 5);
  for (const e of luk) blisko(Math.hypot(e.p[0] - 40, e.p[1] - 10), rg, 1e-9, 'promień gięcia');
  // ciągłość: styczne jednostkowe, skręt między stacjami ≤ 22,5°, droga rośnie
  for (let i = 0; i < st.length; i++) {
    blisko(Math.hypot(...st[i].t), 1, 1e-9, 'styczna');
    if (i === 0) continue;
    const c = st[i].t[0] * st[i - 1].t[0] + st[i].t[1] * st[i - 1].t[1] + st[i].t[2] * st[i - 1].t[2];
    assert.ok(Math.acos(Math.min(1, c)) <= (22.5 * Math.PI) / 180 + 1e-9, 'skręt między przekrojami');
    assert.ok(st[i].s > st[i - 1].s);
  }
  assert.deepEqual(st[0].p, [0, 0, 0]); assert.deepEqual(st[st.length - 1].p, [50, 50, 0]);
  // promień: każdy wierzchołek leży dokładnie r od swojej stacji osi
  for (const s of b.sciany) {
    for (const p of s.w) {
      const d = Math.min(...st.map((e) => Math.hypot(p[0] - e.p[0], p[1] - e.p[1], p[2] - e.p[2])));
      blisko(d, r, 1e-9, 'promień rury');
    }
  }
  // normalne gładkie patrzą od osi
  for (const s of b.sciany.filter((e) => e.nw)) {
    for (let i = 0; i < s.w.length; i++) {
      const e = st.reduce((m, q) => (Math.hypot(s.w[i][0] - q.p[0], s.w[i][1] - q.p[1], s.w[i][2] - q.p[2]) < Math.hypot(s.w[i][0] - m.p[0], s.w[i][1] - m.p[1], s.w[i][2] - m.p[2]) ? q : m));
      const d = (s.w[i][0] - e.p[0]) * s.nw[i][0] + (s.w[i][1] - e.p[1]) * s.nw[i][1] + (s.w[i][2] - e.p[2]) * s.nw[i][2];
      blisko(d, r, 1e-9, 'normalna promieniowa');
    }
  }
  // kolana 45° (dwa odcinki), łamana w 3D, obejście przeszkody
  const z = rura([[0, 0, 0], [20, 0, 0], [30, 10, 0], [60, 10, 0], [60, 10, 20]], 1.5, 8, { rGiecia: 4 });
  zamknieta(z, 'rura 45° + 90° w pionie');
  const o = osRury([[0, 0, 0], [20, 0, 0], [30, 10, 0], [60, 10, 0]], 4);
  assert.equal(o.stacje.filter((e) => e.luk).length, 6, 'dwa kolana 45° po 2 odcinki');
  // promień gięcia, który się nie mieści, jest zmniejszany — bez pętli na osi
  const ciasna = rura([[0, 0, 0], [6, 0, 0], [6, 6, 0], [12, 6, 0]], 1, 8, { rGiecia: 30 });
  zamknieta(ciasna, 'rura ciasna');
  for (let i = 1; i < ciasna.os.stacje.length; i++) assert.ok(ciasna.os.stacje[i].s > ciasna.os.stacje[i - 1].s);
  assert.throws(() => osRury([[0, 0, 0], [5, 0, 0], [0, 0, 0]], 2));
  // punkt na osi i obejma
  const q = punktNaOsi(b.os, 20);
  assert.deepEqual(q.p, [20, 0, 0]); assert.equal(q.luk, false);
  const ob = obejma(q.p, q.t, r, 10, { stopka: { kier: [0, 0, -1], dl: 6 } });
  assert.equal(ob.length, 2);
  const po = pudloBryly(ob[1]);
  blisko(po.min[2], -6, 1e-9, 'stopka sięga podłoża');
  zamknieta(ob[1], 'stopka');
});

// ───────────────────────────────────────────── siatka

test('siatka: pisarz — płaskie normalne, dane wierzchołków, wachlarz', () => {
  const p = stworzPisarza();
  const b = pryzma(prostokatSciety(0, 0, 10, 6, 1), 0, 3, { fazaGora: 0.5 });
  p.dodajBryle(b, { warstwa: 'pancerz', material: 'pancerz', ton: 0.25, idPlyty: 7 });
  p.dodajBryle(walec([0, 0, 5], [0, 0, 8], 1, 8), { warstwa: 'systemy', material: 'miedz' });
  const cz = p.czesci();
  assert.equal(cz.length, 2);
  assert.deepEqual(cz.map((c) => c.warstwa), ['systemy', 'pancerz'], 'kolejność warstw z kontraktu');
  const c = cz[1];
  assert.ok(c.pos instanceof Float32Array && c.nor instanceof Float32Array && c.dane instanceof Float32Array && c.idx instanceof Uint32Array);
  const nV = c.pos.length / 3;
  assert.equal(c.nor.length, nV * 3); assert.equal(c.dane.length, nV * 4);
  assert.equal(nV, b.sciany.reduce((s, e) => s + e.w.length, 0), 'wierzchołki nie są współdzielone między ścianami');
  assert.equal(c.idx.length / 3, b.sciany.reduce((s, e) => s + e.w.length - 2, 0));
  const lica = new Set();
  for (let i = 0; i < nV; i++) {
    blisko(Math.hypot(c.nor[i * 3], c.nor[i * 3 + 1], c.nor[i * 3 + 2]), 1, 1e-6, 'normalna jednostkowa');
    blisko(c.dane[i * 4], 0.25, 1e-7); assert.equal(c.dane[i * 4 + 1], 1); assert.equal(c.dane[i * 4 + 2], 7);
    lica.add(c.dane[i * 4 + 3]);
  }
  assert.deepEqual([...lica].sort(), [LICO.LICO, LICO.FAZA, LICO.BOK, LICO.WNETRZE]);
  for (let i = 0; i < c.idx.length; i += 3) {                       // trójkąt: normalna z obiegu = normalna zapisana
    const [ia, ib, ic] = [c.idx[i] * 3, c.idx[i + 1] * 3, c.idx[i + 2] * 3];
    assert.ok(c.idx[i] < nV && c.idx[i + 1] < nV && c.idx[i + 2] < nV);
    const ux = c.pos[ib] - c.pos[ia], uy = c.pos[ib + 1] - c.pos[ia + 1], uz = c.pos[ib + 2] - c.pos[ia + 2];
    const vx = c.pos[ic] - c.pos[ia], vy = c.pos[ic + 1] - c.pos[ia + 1], vz = c.pos[ic + 2] - c.pos[ia + 2];
    const d = (uy * vz - uz * vy) * c.nor[ia] + (uz * vx - ux * vz) * c.nor[ia + 1] + (ux * vy - uy * vx) * c.nor[ia + 2];
    assert.ok(d > 0, 'obieg trójkąta zgodny z normalną');
    assert.equal(c.nor[ia], c.nor[ib]); assert.equal(c.nor[ia + 2], c.nor[ic + 2]);   // płasko: jedna normalna na ścianę
  }
  assert.equal(krawedzieBezPary(cz), 0);
  assert.equal(krawedzieBezPary(czesciZBryl({ sciany: [b.sciany[0]] }, OPIS)), b.sciany[0].w.length, 'sama ściana: brzeg bez pary');
  assert.throws(() => p.dodajBryle(b, { warstwa: 'pancerz', material: 'nieznany' }));
  assert.throws(() => p.dodajBryle(b, { warstwa: 'nieznana', material: 'pancerz' }));
  assert.equal(liczTrojkaty(cz) * 3, cz[0].idx.length + cz[1].idx.length);
  assert.equal(liczWierzcholki(cz), cz[0].pos.length / 3 + nV);
});

test('siatka: lustro burty odwraca obieg trójkątów, przekształcenia, scalanie, pudło', () => {
  const b = pryzma(prostokatSciety(2, 3, 12, 9, 1), 0, 3, { fazaGora: 0.5 });
  const [c] = siatka(b);
  const v = objetoscCzesci([c]);
  const l = lustroYCzesci(c, { idPlus: 100 });
  blisko(objetoscCzesci([l]), v, 1e-4, 'objętość ze znakiem po lustrze dodatnia (obieg odwrócony)');
  assert.equal(krawedzieBezPary([l]), 0);
  for (let i = 0; i < c.pos.length; i += 3) { assert.ok(l.pos[i + 1] + c.pos[i + 1] === 0 && l.nor[i + 1] + c.nor[i + 1] === 0 && l.pos[i] === c.pos[i] && l.nor[i + 2] === c.nor[i + 2]); }
  for (let i = 0; i < c.idx.length; i += 3) { assert.equal(l.idx[i + 1], c.idx[i + 2]); assert.equal(l.idx[i + 2], c.idx[i + 1]); }
  assert.deepEqual(pudloCzesci([l]), { min: [2, -9, 0], max: [12, -3, 3] });
  assert.equal(c.pos[1] > 0, true, 'wejście bez zmian');
  blisko(objetoscCzesci([obrocCzescZ(c, 30, 1, 1)]), v, 1e-3);
  assert.deepEqual(pudloCzesci([obrocCzescZ(c, 90)]), { min: [-9, 2, 0], max: [-3, 12, 3] });
  assert.deepEqual(pudloCzesci([przesunCzesc(c, 1, 2, 3)]).min, [3, 5, 3]);

  // pisarz: lustro od znacznika, id płyt odbicia przesunięte
  const p = stworzPisarza();
  p.dodajBryle(skrzynia(-1, -1, 0, 1, 1, 1), { warstwa: 'rdzen', material: 'maszynownia' });       // oś — nie odbijana
  const znak = p.znacznik();
  p.dodajBryle(b, { warstwa: 'pancerz', material: 'pancerz', idPlyty: 5 });
  p.dodajBryle(rura([[0, 4, 5], [10, 4, 5], [10, 8, 5]], 0.5, 6), { warstwa: 'systemy', material: 'miedz' });
  const przed = liczTrojkaty(p.czesci());
  p.dodajLustroY(znak, { idPlus: 1000 });
  const cz = p.czesci();
  assert.equal(liczTrojkaty(cz), przed * 2 - 12);
  assert.equal(krawedzieBezPary(cz), 0);
  const pan = cz.find((e) => e.warstwa === 'pancerz');
  blisko(objetoscCzesci([pan]), 2 * v, 1e-3);
  assert.deepEqual([...new Set(pan.dane.filter((_, i) => i % 4 === 2))].sort((x, y) => x - y), [5, 1005]);
  const pc = pudloCzesci(cz);
  assert.deepEqual([pc.min[0], pc.min[1], pc.min[2], pc.max[1]], [-1, -9, 0, 9]);
  assert.ok(pc.max[2] > 5.4 && pc.max[2] <= 5.5 + 1e-6, 'wierzch rury');

  // scalanie po (warstwa, materiał)
  const s = scalCzesci([c, l, ...siatka(skrzynia(0, 0, 0, 1, 1, 1), { warstwa: 'rdzen', material: 'maszynownia' }), przesunCzesc(c, 50, 0, 0)]);
  assert.deepEqual(s.map((e) => `${e.warstwa}|${e.material}`), ['rdzen|maszynownia', 'pancerz|pancerz']);
  assert.equal(s[1].idx.length, 3 * c.idx.length);
  assert.equal(krawedzieBezPary(s), 0);
  blisko(objetoscCzesci(s), 3 * v + 1, 1e-2);
});

test('siatka: podział siatkowy nie otwiera bryły (bez styków w T)', () => {
  const b = pryzma(obroc(prostokatSciety(-23, -11, 31, 17, 4), 17), -3, 9, { fazaGora: 1.5, fazaDol: 0.7, gora: plaszczyznaSpadku(5, 0, 9, 1, 0.3, 12) });
  const bez = siatka(b);
  const p = stworzPisarza({ podzial: 5 });
  p.dodajBryle(b, OPIS);
  const z = p.czesci();
  assert.ok(liczTrojkaty(z) > 8 * liczTrojkaty(bez));
  assert.equal(krawedzieBezPary(z), 0);
  blisko(objetoscCzesci(z), objetoscCzesci(bez), 1e-2);
  // kawałki nie są większe od oczka i pokrywają całe pole
  const sc = b.sciany.find((s) => s.rola === 'gora');
  const kaw = podzielSiatkowo(sc.w, 5);
  blisko(kaw.reduce((s, w) => s + poleWielokata(w), 0), poleWielokata(sc.w), 1e-9);
  for (const w of kaw) for (let os = 0; os < 3; os++) assert.ok(Math.max(...w.map((q) => q[os])) - Math.min(...w.map((q) => q[os])) <= 5 + 1e-9);
  assert.equal(podzielSiatkowo(sc.w, 0).length, 1);
});

test('siatka: bryła z gładkimi normalnymi idzie cała bez podziału — walec, rura, kopuła, beczka zostają zamknięte', () => {
  const bryly = {
    walec: walec([1.3, 0.7, 0.2], [1.3, 0.7, 8.9], 5, 12),
    walecSkosny: walec([0, 0, 0], [7, 3, 5], 4, 12),
    stozek: stozekSciety([0, 0, 0], [0, 9, 0], 5, 3, 10),
    rura: rura([[0.4, 0.1, 2], [20, 0.1, 2], [20, 10, 2], [20, 10, 9]], 2, 10, { rGiecia: 4 }),
    kopula: kopula([0.5, 0.5, 0], 10, 6, 16, { pierscienie: 4, plaski: 0.35 }),
    beczka: beczka([0, 0, 0], [20, 0, 0], 8, 16, { segmenty: 5 }),
    pierscien: pierscien([0, 0, 0], [1, 0, 0], 6, 9, 3, 16),
  };
  for (const [nazwa, b] of Object.entries(bryly)) {
    assert.ok(b.sciany.some((sc) => sc.nw), `${nazwa}: ma ściany gładkie`);
    const bez = siatka(b);
    assert.equal(krawedzieBezPary(bez), 0, `${nazwa}: zamknięta bez podziału`);
    for (const podzial of [3, 1.7]) {
      const p = stworzPisarza({ podzial });                          // podział domyślny pisarza (pod AO)
      p.dodajBryle(b, { warstwa: 'systemy', material: 'stal' });
      const z = p.czesci();
      assert.equal(krawedzieBezPary(z), 0, `${nazwa}: podział ${podzial} nie otwiera bryły (styki w T na obwodzie denek)`);
      assert.equal(liczTrojkaty(z), liczTrojkaty(bez), `${nazwa}: bryła gładka bez podziału`);
      const q = stworzPisarza();
      q.dodajBryle(b, { warstwa: 'systemy', material: 'stal', podzial });   // podział z opisu — tak samo
      assert.equal(krawedzieBezPary(q.czesci()), 0, `${nazwa}: podział z opisu`);
    }
  }
  // bryła płaska obok gładkiej w jednej liście: płaska dzielona, gładka nie
  const p = stworzPisarza({ podzial: 3 });
  p.dodajBryle([bryly.walec, skrzynia(20, 0, 0, 32, 9, 4)], { warstwa: 'systemy', material: 'stal' });
  assert.equal(krawedzieBezPary(p.czesci()), 0);
  assert.ok(liczTrojkaty(p.czesci()) > liczTrojkaty(siatka(bryly.walec)) + 12 * 4);
  // ta sama bryła z ostrymi krawędziami (bez nw) dzieli się normalnie
  const ostra = walec([0, 0, 0], [0, 0, 8], 5, 12, { gladkie: false });
  const o = stworzPisarza({ podzial: 3 });
  o.dodajBryle(ostra, OPIS);
  assert.equal(krawedzieBezPary(o.czesci()), 0);
  assert.ok(liczTrojkaty(o.czesci()) > 2 * liczTrojkaty(siatka(ostra)));
});

// ───────────────────────────────────────────── układ płyty (dane2)

/** Odległość punktu od brzegu wielokąta — wprost z odcinków (wzorzec dla `dane2.z`). */
function odlOdcinkow(w, x, y) {
  let naj = Infinity;
  for (let i = 0; i < w.length; i++) {
    const a = w[i], b = w[(i + 1) % w.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey)));
    naj = Math.min(naj, Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y));
  }
  return naj;
}

test('wielokąt: proste obrysu, odległość od brzegu, główna krawędź', () => {
  const w = prostokatSciety(0, 0, 40, 20, 4);
  const l = linieObrysu(w);
  assert.equal(l.length, 8);
  for (const e of l) blisko(Math.hypot(e[0], e[1]), 1, 1e-12, 'normalna jednostkowa');
  blisko(odlegloscOdObrysu(l, 20, 10), 10, 1e-12);
  blisko(odlegloscOdObrysu(l, 20, 3), 3, 1e-12);
  blisko(odlegloscOdObrysu(l, 3, 3), odlOdcinkow(w, 3, 3), 1e-12, 'przy ścięciu rogu');
  blisko(odlegloscOdObrysu(l, 3, 3), Math.SQRT2, 1e-12);
  assert.ok(odlegloscOdObrysu(l, 1, 1) < 0, 'za ścięciem rogu — na zewnątrz');
  assert.ok(odlegloscOdObrysu(l, -1, 10) < 0, 'na zewnątrz ujemna');
  assert.deepEqual(glownaKrawedz(w), [1, 0]);
  assert.deepEqual(glownaKrawedz(obroc(w, 90)).map((v) => Math.round(v * 1e9) / 1e9), [0, 1]);
  // ząb dziobu: najdłuższa jest skośna krawędź zewnętrzna — linie paneli idą wzdłuż niej; z wagą osi 2 zostają w osiach
  const zab = [[106, 16], [306, 16], [306, 96], [106, 152]];
  const g = glownaKrawedz(zab);
  assert.ok(g[0] > 0.95 && g[1] < -0.2 && Math.abs(Math.hypot(g[0], g[1]) - 1) < 1e-12, `skośna: ${g}`);
  assert.deepEqual(glownaKrawedz(zab, 2), [1, 0]);
});

test('bryła: rama płyty — pasy przy krawędziach i środek, pole bez zmian, siatka zamknięta', () => {
  const obrys = obroc(prostokatSciety(-30, -14, 34, 18, { pp: 9, mp: 3, mm: 6, pm: 0 }), 13);
  const b = pryzma(obrys, 0, 6, { fazaGora: 1.2, fazaDol: 0.5 });
  const r = podzielRame(b, obrys, 7);
  const gora = b.sciany.find((sc) => sc.rola === 'gora');
  const kaw = r.sciany.filter((sc) => sc.rola === 'gora');
  assert.ok(kaw.length >= 6, `wierzch podzielony: ${kaw.length}`);
  blisko(kaw.reduce((a, sc) => a + poleWielokata(sc.w), 0), poleWielokata(gora.w), 1e-9, 'pole wierzchu');
  assert.equal(krawedzieBezPary(siatka(r)), 0, 'bryła z ramą zamknięta');
  blisko(objetoscCzesci(siatka(r)), objetoscCzesci(siatka(b)), 1e-3);
  // w każdym kawałku odległość od brzegu jest liniowa: wartość w środku = średnia z wierzchołków (albo ≥ rama)
  const l = linieObrysu(obrys);
  for (const sc of kaw) {
    let sx = 0, sy = 0, sd = 0;
    for (const q of sc.w) { sx += q[0]; sy += q[1]; sd += odlegloscOdObrysu(l, q[0], q[1]); }
    const n = sc.w.length;
    const wSrodku = odlegloscOdObrysu(l, sx / n, sy / n);
    if (wSrodku < 7 - 1e-6) blisko(sd / n, wSrodku, 1e-9, 'pas: odległość liniowa');
    else assert.ok(sd / n >= 7 - 1e-6, 'środek: wszędzie ≥ rama');
  }
  // przypadki brzegowe: rama 0, bryła gładka, rama szersza niż płyta (sam szkielet dwusiecznych)
  assert.equal(podzielRame(b, obrys, 0), b);
  const wal = walec([0, 0, 0], [0, 0, 4], 5, 12);
  assert.equal(podzielRame(wal, foremny(12, 5), 2), wal);
  const waska = podzielRame(pryzma(prostokat(0, 0, 30, 6), 0, 2), prostokat(0, 0, 30, 6), 10);
  assert.equal(krawedzieBezPary(siatka(waska)), 0);
  assert.equal(waska.sciany.filter((sc) => sc.rola === 'gora').length, 4, 'wąska płyta: cztery pasy, bez środka');
  assert.deepEqual(podzielOsiowo([[0, -1, 0], [2, -1, 0], [2, 1, 0], [0, 1, 0]], 1, 0).length, 2);
  assert.deepEqual(podzielOsiowo([[0, 1, 0], [2, 1, 0], [2, 3, 0]], 1, 0).length, 1);
});

test('siatka: układ płyty (dane2) — współrzędne w osi płyty, odległość od krawędzi dokładna także w narożach, lustro kopiuje wzór', () => {
  const obrys = obroc(prostokatSciety(-30, -14, 34, 18, { pp: 9, mp: 3, mm: 6, pm: 0 }), 13, 5, 60);
  const os = glownaKrawedz(obrys);
  blisko(os[0], Math.cos((13 * Math.PI) / 180), 1e-9); blisko(os[1], Math.sin((13 * Math.PI) / 180), 1e-9);
  const p = stworzPisarza({ podzial: 5 });
  const znak = p.znacznik();
  p.dodajBryle(pryzma(obrys, 0, 6, { fazaGora: 1.2, fazaDol: 0.5 }), { ...OPIS, idPlyty: 7, uklad: { os, obrys, rama: 7 } });
  p.dodajLustroY(znak, { idPlus: 1000 });
  const [c] = p.czesci();
  assert.ok(c.dane2 instanceof Float32Array && c.dane2.length === c.dane.length);
  assert.equal(krawedzieBezPary([c]), 0, 'rama + podział siatkowy + lustro: siatka zamknięta');
  const nV = c.pos.length / 3, pol = nV / 2;
  const l = linieObrysu(obrys);
  let gorne = 0, boczne = 0;
  for (let i = 0; i < pol; i++) {
    const x = c.pos[i * 3], y = c.pos[i * 3 + 1], z = c.pos[i * 3 + 2], nz = c.nor[i * 3 + 2];
    const [u, v, kr, wz] = c.dane2.subarray(i * 4, i * 4 + 4);
    assert.equal(wz, 7, 'ziarno wzoru = id płyty');
    if (Math.abs(nz) > 0.5) {
      blisko(u, x * os[0] + y * os[1], 2e-4, 'u wzdłuż głównej krawędzi');
      blisko(v, y * os[0] - x * os[1], 2e-4, 'v w poprzek');
      if (nz > 0.5) { gorne++; blisko(kr, Math.max(0, odlegloscOdObrysu(l, x, y)), 2e-4, 'odległość od krawędzi'); }
      else assert.equal(kr, DALEKO_OD_KRAWEDZI, 'spód: bez krawędzi');
    } else {
      boczne++;
      blisko(v, z, 1e-6, 'ściana: v = wysokość');
      const pu = x * os[0] + y * os[1], pv = y * os[0] - x * os[1];
      assert.ok(Math.abs(u - pu) < 2e-4 || Math.abs(u - pv) < 2e-4, 'ściana: u = współrzędna płyty wzdłuż ściany');
      assert.equal(kr, DALEKO_OD_KRAWEDZI);
    }
    // lustro: pozycja odbita, układ skopiowany (wzór lustrzany), id płyty osobne
    const j = i + pol;
    assert.ok(c.pos[j * 3] === x && c.pos[j * 3 + 1] === -y);
    for (let k = 0; k < 4; k++) assert.equal(c.dane2[j * 4 + k], c.dane2[i * 4 + k], 'dane2 lustra = dane2 wzorca');
    assert.equal(c.dane[j * 4 + 2], 1007); assert.equal(c.dane[i * 4 + 2], 7);
  }
  assert.ok(gorne > 100 && boczne > 50);
  // dokładność w TRÓJKĄTACH (to widzi materiał po interpolacji): w środku każdego trójkąta wierzchu wartość
  // interpolowana = prawdziwa odległość od brzegu, gdy leży bliżej niż rama — także w narożach (dwusieczne)
  let sprawdzone = 0;
  for (let t = 0; t < c.idx.length / 2; t += 3) {
    const [a, b, e] = [c.idx[t], c.idx[t + 1], c.idx[t + 2]];
    if (!(c.nor[a * 3 + 2] > 0.99)) continue;
    const x = (c.pos[a * 3] + c.pos[b * 3] + c.pos[e * 3]) / 3, y = (c.pos[a * 3 + 1] + c.pos[b * 3 + 1] + c.pos[e * 3 + 1]) / 3;
    const interp = (c.dane2[a * 4 + 2] + c.dane2[b * 4 + 2] + c.dane2[e * 4 + 2]) / 3;
    const prawda = odlOdcinkow(obrys, x, y);
    if (prawda < 7 - 1e-3) { blisko(interp, prawda, 1e-3, `odległość w trójkącie (${x.toFixed(1)}, ${y.toFixed(1)})`); sprawdzone++; }
    else assert.ok(interp > 7 - 1e-3, 'środek płyty: ≥ rama');
  }
  assert.ok(sprawdzone > 120, `trójkąty ramy: ${sprawdzone}`);

  // bez układu: sam idPlyty → osie okrętu i ziarno = id; bez id → „bez układu”; bryła gładka → „bez układu”
  const q = stworzPisarza();
  q.dodajBryle(skrzynia(1, 2, 0, 5, 4, 1), { ...OPIS, idPlyty: 3 });
  q.dodajBryle(skrzynia(11, 2, 0, 15, 4, 1), { warstwa: 'rdzen', material: 'maszynownia' });
  q.dodajBryle(kopula([0, 20, 0], 4, 2, 12), { warstwa: 'detal', material: 'pancerzCiemny', idPlyty: 9 });
  const cz = q.czesci();
  const zId = cz.find((e) => e.warstwa === 'pancerz'), bezId = cz.find((e) => e.warstwa === 'rdzen'), kop = cz.find((e) => e.warstwa === 'detal');
  for (let i = 0; i < zId.pos.length / 3; i++) {
    assert.equal(zId.dane2[i * 4 + 3], 3); assert.equal(zId.dane2[i * 4 + 2], DALEKO_OD_KRAWEDZI);
    if (zId.nor[i * 3 + 2] > 0.5) { assert.equal(zId.dane2[i * 4], zId.pos[i * 3]); assert.equal(zId.dane2[i * 4 + 1], zId.pos[i * 3 + 1]); }
  }
  assert.deepEqual([...bezId.dane2], [...dane2BezUkladu(bezId.pos.length / 3)]);
  assert.deepEqual([...kop.dane2], [...dane2BezUkladu(kop.pos.length / 3)], 'bryła gładka: wzór rzutuje materiał');
  assert.throws(() => q.dodajBryle(skrzynia(0, 0, 0, 1, 1, 1), { ...OPIS, uklad: { os: [1, 0] } }), /wzor/);
  assert.throws(() => q.dodajBryle(skrzynia(0, 0, 0, 1, 1, 1), { ...OPIS, idPlyty: 1, uklad: { os: [0, 0] } }), /os/);
  // scalanie: część pisana ręcznie (bez dane2) obok części z układem → wartości „bez układu”
  const reczna = { warstwa: 'pancerz', material: 'pancerz', pos: zId.pos.slice(), nor: zId.nor.slice(), idx: zId.idx.slice(), dane: zId.dane.slice() };
  const sc = scalCzesci([zId, reczna]);
  assert.equal(sc[0].dane2.length, 2 * zId.dane2.length);
  assert.deepEqual([...sc[0].dane2.subarray(zId.dane2.length)], [...dane2BezUkladu(zId.pos.length / 3)]);
  assert.equal(scalCzesci([reczna])[0].dane2, undefined, 'same części bez układu: pola nie ma');
  assert.deepEqual([...lustroYCzesci(zId).dane2], [...zId.dane2]);
  assert.deepEqual([...obrocCzescZ(zId, 30).dane2], [...zId.dane2], 'wzór jedzie z częścią');
});

test('siatka: płyta w osi okrętu (osiowa) — wzór symetryczny względem osi, płyta z połacią — rama przez obie części', () => {
  const obrys = prostokatSciety(-20, -15, 30, 15, 4);
  const p = stworzPisarza({ podzial: 7 });
  p.dodajBryle(pryzma(obrys, 0, 5, { fazaGora: 1 }), { ...OPIS, idPlyty: 2, uklad: { obrys, osiowa: true, rama: 6 } });
  const [c] = p.czesci();
  assert.equal(krawedzieBezPary([c]), 0);
  const mapa = new Map();
  const klucz = (x, y, z, nx, ny, nz) => [x, y, z, nx, ny, nz].map((v) => Math.round(v * 1e4)).join(',');
  for (let i = 0; i < c.pos.length / 3; i++) mapa.set(klucz(c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2], c.nor[i * 3], c.nor[i * 3 + 1], c.nor[i * 3 + 2]), i);
  let pary = 0;
  for (let i = 0; i < c.pos.length / 3; i++) {
    const y = c.pos[i * 3 + 1];
    if (Math.abs(c.nor[i * 3 + 2]) > 0.5) blisko(c.dane2[i * 4 + 1], Math.abs(y), 1e-5, 'v = |y|');
    if (!(y > 0.01)) continue;
    const j = mapa.get(klucz(c.pos[i * 3], -y, c.pos[i * 3 + 2], c.nor[i * 3], -c.nor[i * 3 + 1], c.nor[i * 3 + 2]));
    if (j === undefined) continue;
    pary++;
    for (let k = 0; k < 4; k++) blisko(c.dane2[j * 4 + k], c.dane2[i * 4 + k], 1e-5, 'wierzchołek odbity w osi: ten sam układ');
  }
  assert.ok(pary > 100, `pary: ${pary}`);
  // żaden trójkąt nie przechodzi przez oś (|y| nie jest liniowe w poprzek osi)
  for (let t = 0; t < c.idx.length; t += 3) {
    const ys = [c.pos[c.idx[t] * 3 + 1], c.pos[c.idx[t + 1] * 3 + 1], c.pos[c.idx[t + 2] * 3 + 1]];
    assert.ok(!(Math.min(...ys) < -1e-6 && Math.max(...ys) > 1e-6), 'trójkąt po jednej stronie osi');
  }

  // płyta z połacią: dwie bryły (płaska i pochyła) z jednym układem — odległość od krawędzi CAŁEJ płyty,
  // punkty ramy na linii załamania wstawione także w ścianę sąsiednią (obie bryły zamknięte)
  const plyta = prostokatSciety(0, 0, 60, 40, 5);
  const uklad = { os: [1, 0], obrys: plyta, rama: 8 };
  const linia = 26;
  const plaska = plyta.filter((q) => q[1] <= linia).concat([[60, linia], [0, linia]]);
  const pochyla = [[0, linia], [60, linia]].concat(plyta.filter((q) => q[1] > linia));
  const krPl = plaska.map((q, i) => (q[1] === linia && plaska[(i + 1) % plaska.length][1] === linia ? 0 : 1));
  const krPo = pochyla.map((q, i) => (q[1] === linia && pochyla[(i + 1) % pochyla.length][1] === linia ? 0 : 1));
  const gora = plaszczyznaSpadku(0, linia, 10, 0, 1, 20), dol = plaszczyznaSpadku(0, linia, 6, 0, 1, 20);
  const r = stworzPisarza({ podzial: 6 });
  r.dodajBryle(pryzma(plaska, 6, 10, { fazaGora: krPl.map((e) => e * 1.2) }), { ...OPIS, idPlyty: 4, uklad });
  const samaPlaska = r.czesci();
  assert.equal(krawedzieBezPary(samaPlaska), 0, 'część płaska zamknięta (punkt ramy na linii załamania w obu ścianach)');
  const r2 = stworzPisarza({ podzial: 6 });
  r2.dodajBryle(pryzma(pochyla, 0, 11, { gora, dol, fazaGora: krPo.map((e) => e * 1.2) }), { ...OPIS, idPlyty: 4, uklad });
  const samaPochyla = r2.czesci();
  assert.equal(krawedzieBezPary(samaPochyla), 0, 'część pochyła zamknięta');
  const l = linieObrysu(plyta);
  for (const cz of [samaPlaska[0], samaPochyla[0]]) {
    let przyLinii = 0;
    for (let i = 0; i < cz.pos.length / 3; i++) {
      if (!(cz.nor[i * 3 + 2] > 0.5)) continue;
      const x = cz.pos[i * 3], y = cz.pos[i * 3 + 1];
      blisko(cz.dane2[i * 4 + 2], Math.max(0, odlegloscOdObrysu(l, x, y)), 2e-4, 'odległość od obrysu całej płyty');
      if (Math.abs(y - linia) < 1e-4 && x > 12 && x < 48) { przyLinii++; assert.ok(cz.dane2[i * 4 + 2] > 7.9, 'linia załamania to nie krawędź płyty'); }
    }
    assert.ok(przyLinii > 2);
  }
});

// ───────────────────────────────────────────── AO

function okretZBryl(lista) {
  const p = stworzPisarza({ podzial: 4 });
  for (const [b, opis] of lista) p.dodajBryle(b, opis || OPIS);
  const czesci = p.czesci();
  return { czesci, bounds: pudloCzesci(czesci) };
}

/** AO wierzchołków lic poziomych na wysokości z, w prostokącie XY. */
function aoLic(okret, z, x0, y0, x1, y1) {
  const wy = [];
  for (const c of okret.czesci) {
    for (let i = 0; i < c.pos.length / 3; i++) {
      if (c.nor[i * 3 + 2] < 0.99 || Math.abs(c.pos[i * 3 + 2] - z) > 1e-3) continue;
      const x = c.pos[i * 3], y = c.pos[i * 3 + 1];
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) wy.push(c.dane[i * 4 + 1]);
    }
  }
  return wy;
}

test('AO: płaska płyta ≈ 1, wartości w 0…1, bez NaN', () => {
  const o = okretZBryl([[pryzma(prostokatSciety(-40, -30, 40, 30, 5), 0, 10, { fazaGora: 2 })]]);
  const st = wypieczAO(o);
  assert.equal(st.wierzcholki, liczWierzcholki(o.czesci));
  const c = o.czesci[0];
  for (let i = 0; i < c.pos.length / 3; i++) {
    const ao = c.dane[i * 4 + 1];
    assert.ok(Number.isFinite(ao) && ao >= 0 && ao <= 1, `AO ${ao}`);
    if (c.nor[i * 3 + 2] > 0.5) blisko(ao, 1, 1e-6, 'lico i fazy górne odsłonięte');
    if (Math.abs(c.nor[i * 3 + 2]) < 0.01) assert.ok(ao > 0.9, `ściana boczna wolno stojącej płyty odsłonięta: ${ao}`);
  }
});

test('AO: dno wąskiego rowu wyraźnie ciemniejsze, szeroki rów jaśniejszy, gradient od ściany', () => {
  const spod = [skrzynia(-80, -80, -10, 80, 80, 0, { lica: { gora: LICO.DNO } }), { warstwa: 'rdzen', material: 'maszynownia' }];
  const row = (szer, glebia = 30) => okretZBryl([
    spod,
    [skrzynia(-80, -80, 0, 80, -szer / 2, glebia)],
    [skrzynia(-80, szer / 2, 0, 80, 80, glebia)],
  ]);
  const sr = (t) => t.reduce((s, v) => s + v, 0) / t.length;
  const srodekDna = (o) => {
    const naOsi = aoLic(o, 0, -20, -0.01, 20, 0.01);
    assert.ok(naOsi.length > 3, 'są wierzchołki dna na osi rowu');
    return sr(naOsi);
  };
  const waski = row(8), sredni = row(36), szeroki = row(120);
  for (const o of [waski, sredni, szeroki]) {
    wypieczAO(o);
    for (const c of o.czesci) for (let i = 1; i < c.dane.length; i += 4) assert.ok(c.dane[i] >= 0 && c.dane[i] <= 1 && !Number.isNaN(c.dane[i]));
  }
  const aW = srodekDna(waski), aS = srodekDna(sredni), aSz = srodekDna(szeroki);
  assert.ok(aW < 0.3, `dno głębokiego wąskiego rowu: ${aW}`);
  assert.ok(aW > 0.05, `dno rowu nie jest czarne: ${aW}`);
  assert.ok(aS > aW + 0.15 && aS < 0.8, `rów 36 j.: ${aS}`);
  assert.ok(aSz > aS + 0.15 && aSz > 0.8, `szeroki rów: ${aSz}`);
  // wierzch płyt przy rowie zostaje odsłonięty
  for (const v of aoLic(waski, 30, -60, -70, 60, 70)) blisko(v, 1, 1e-6, 'wierzch płyty');
  // gradient: przy ścianie ciemniej niż na osi rowu (szeroki rów)
  const przySc = aoLic(szeroki, 0, -20, 55.9, 20, 56.1), dalej = aoLic(szeroki, 0, -20, 31.9, 20, 32.1);
  assert.ok(przySc.length && dalej.length);
  assert.ok(sr(przySc) < sr(dalej) - 0.1, `przy ścianie ${sr(przySc)} < dalej ${sr(dalej)}`);
  // ściana rowu: u góry jaśniej niż przy dnie
  const sciana = (o, z) => {
    const t = [];
    for (const c of o.czesci) for (let i = 0; i < c.pos.length / 3; i++) {
      if (c.nor[i * 3 + 1] < -0.99 && Math.abs(c.pos[i * 3 + 1] - 18) < 1e-3 && Math.abs(c.pos[i * 3 + 2] - z) < 1e-3 && Math.abs(c.pos[i * 3]) < 20) t.push(c.dane[i * 4 + 1]);
    }
    return sr(t);
  };
  assert.ok(sciana(sredni, 28) > sciana(sredni, 4) + 0.1, 'ściana rowu: góra jaśniejsza od dołu');
  // moc > 1 pogłębia, min ogranicza od dołu
  const m = row(8);
  wypieczAO(m, { moc: 2, min: 0.1 });
  const aM = srodekDna(m);
  assert.ok(aM < aW && aM >= 0.1);
});

test('AO: ściana pod okapem płyty jest równa (bez plam od kratki mapy), pustka nie zasłania', () => {
  // cokół pod płytą wystającą o 4 j., wolno w przestrzeni, ukośnie do siatki mapy
  const rdzen = { warstwa: 'rdzen', material: 'maszynownia' };
  for (const kat of [0, 23, 45]) {
    const o = okretZBryl([
      [pryzma(obroc(prostokat(-30, -20, 30, 20), kat), 0, 20), rdzen],
      [pryzma(obroc(prostokat(-34, -24, 34, 24), kat), 19, 31, { fazaGora: 2 })],
    ]);
    wypieczAO(o);
    const c = o.czesci.find((e) => e.warstwa === 'rdzen');
    const sciany = [];
    for (let i = 0; i < c.pos.length / 3; i++) {
      if (Math.abs(c.nor[i * 3 + 2]) < 0.01 && c.pos[i * 3 + 2] > 3.9 && c.pos[i * 3 + 2] < 12.1) sciany.push(c.dane[i * 4 + 1]);
    }
    assert.ok(sciany.length > 40, `kąt ${kat}: wierzchołki ścian`);
    const mn = Math.min(...sciany), mx = Math.max(...sciany);
    assert.ok(mn > 0.8, `kąt ${kat}: ściana pod okapem w pustce odsłonięta od dołu i z boku: ${mn}`);
    assert.ok(mx - mn < 0.1, `kąt ${kat}: AO ściany pod okapem równe: ${mn} … ${mx}`);
  }
});

test('AO: mapa wysokości i próbka dwuliniowa', () => {
  const o = okretZBryl([[skrzynia(0, 0, 0, 20, 10, 5)], [walec([10, 5, 5], [10, 5, 9], 2, 12), { warstwa: 'detal', material: 'stal' }]]);
  const m = zbudujMapeWysokosci(o.czesci, o.bounds, { krok: 1 });
  blisko(probkaWysokosci(m, 4, 5), 5, 1e-6, 'wierzch skrzyni');
  blisko(probkaWysokosci(m, 10, 5), 9, 1e-6, 'wierzch walca');
  assert.ok(probkaWysokosci(m, -2, 5) < -5, 'poza bryłą: dno mapy');
  const g = probkaWysokosci(m, 20, 5);
  assert.ok(g < 5 && g > m.dno, 'krawędź: rampa dwuliniowa, nie schodek');
  const bezDetalu = zbudujMapeWysokosci(o.czesci, o.bounds, { krok: 1, warstwy: ['pancerz'] });
  blisko(probkaWysokosci(bezDetalu, 10, 5), 5, 1e-6);
});

test('AO: wnętrze zakopane pod pancerzem liczy się bez pancerza (rozbiór), w rowie — z pancerzem', () => {
  const rdzen = { warstwa: 'rdzen', material: 'maszynownia' };
  const o = okretZBryl([
    [skrzynia(-60, -60, -10, 60, 60, 0, { lica: { gora: LICO.DNO } }), rdzen],
    [skrzynia(-60, -60, 6, 60, -10, 14)],                           // płyta nad wnętrzem (z przerwą)
    [skrzynia(-60, 10, 6, 60, 60, 14)],
  ]);
  wypieczAO(o);
  const dno = o.czesci.find((c) => c.warstwa === 'rdzen');
  const ao = (x, y) => {
    for (let i = 0; i < dno.pos.length / 3; i++) {
      if (dno.nor[i * 3 + 2] > 0.99 && Math.abs(dno.pos[i * 3] - x) < 1e-3 && Math.abs(dno.pos[i * 3 + 1] - y) < 1e-3) return dno.dane[i * 4 + 1];
    }
    throw new Error(`brak wierzchołka dna (${x}, ${y})`);
  };
  assert.ok(ao(0, -40) > 0.9, `dno głęboko pod płytą — jak bez pancerza: ${ao(0, -40)}`);
  assert.ok(ao(0, 0) < 0.85, `dno w rowie między płytami — zacienione ścianami: ${ao(0, 0)}`);
});

test('AO: rura uniesiona nad dnem rowu nie gasi dna (elementy drobne liczone osobno i słabiej), bez skoków między sąsiadami', () => {
  const rdzen = { warstwa: 'rdzen', material: 'maszynownia' };
  const r = 2.5;
  const zbuduj = (zRura) => {
    const lista = [
      [skrzynia(-80, -60, -10, 80, 60, 0, { lica: { gora: LICO.DNO } }), rdzen],
      [skrzynia(-80, -60, 0, 80, -16, 36)],                            // rów 32 × 36 j. (jak rów osi okrętu)
      [skrzynia(-80, 16, 0, 80, 60, 36)],
    ];
    if (zRura !== null) lista.push([rura([[-70, 6, zRura], [70, 6, zRura]], r, 10), { warstwa: 'systemy', material: 'miedz' }]);
    return okretZBryl(lista);
  };
  // dno wzdłuż poprzecznego przekroju rowu (x = 0): wierzchołki co 4 j. (oczko podziału okretZBryl)
  const przekroj = (o) => {
    const dno = o.czesci.find((c) => c.warstwa === 'rdzen');
    const m = new Map();
    for (let i = 0; i < dno.pos.length / 3; i++) {
      if (dno.nor[i * 3 + 2] < 0.99 || Math.abs(dno.pos[i * 3 + 2]) > 1e-6 || Math.abs(dno.pos[i * 3]) > 1e-6) continue;
      const y = dno.pos[i * 3 + 1];
      if (Math.abs(y) <= 12.01) m.set(Math.round(y), dno.dane[i * 4 + 1]);
    }
    return [...m].sort((a, b) => a[0] - b[0]);
  };
  const pusty = zbuduj(null); wypieczAO(pusty);
  const zRura = zbuduj(3 * r); wypieczAO(zRura);                        // oś rury 3 r nad dnem: spód uniesiony o 2 promienie
  const bezRury = new Map(przekroj(pusty));
  const p = przekroj(zRura);
  assert.ok(p.length >= 6, `wierzchołki dna w przekroju: ${p.length}`);
  for (const [y, ao] of p) {
    const baza = bezRury.get(y);
    assert.ok(ao <= baza + 1e-9, `y ${y}: rura nie rozjaśnia dna`);
    assert.ok(ao >= 0.55 * baza, `y ${y}: dno przy rurze uniesionej o 2 promienie zostaje ≥ 55% wartości bez rury (${ao.toFixed(3)} / ${baza.toFixed(3)})`);
    assert.ok(ao > 0.2, `y ${y}: dno rowu z rurą nie na dolnym ograniczniku: ${ao.toFixed(3)}`);
  }
  for (let i = 1; i < p.length; i++) {
    assert.ok(Math.abs(p[i][1] - p[i - 1][1]) < 0.2, `skok AO między sąsiednimi wierzchołkami dna (y ${p[i - 1][0]} → ${p[i][0]}): ${p[i - 1][1].toFixed(3)} → ${p[i][1].toFixed(3)}`);
  }
  assert.ok(p.some(([y, ao]) => ao < bezRury.get(y) - 0.02), 'rura jednak przyciemnia dno pod sobą (cień styku)');
  // stare zachowanie (drobne liczone jak ściany) dawało pod rurą dolny ogranicznik — opcja zostaje do porównań
  const stare = zbuduj(3 * r); wypieczAO(stare, { drobne: [] });
  const ps = new Map(przekroj(stare));
  assert.ok(Math.min(...ps.values()) < 0.25, `bez reguły drobnych dno pod rurą gaśnie: ${Math.min(...ps.values()).toFixed(3)}`);
  // sama rura liczy się z mapy pełnej: jej wierzch w rowie ciemniejszy niż pokład, spód ciemny
  const rur = zRura.czesci.find((c) => c.warstwa === 'systemy');
  let wierzch = 0, spod = 1;
  for (let i = 0; i < rur.pos.length / 3; i++) {
    if (rur.nor[i * 3 + 2] > 0.9) wierzch = Math.max(wierzch, rur.dane[i * 4 + 1]);
    if (rur.nor[i * 3 + 2] < -0.9) spod = Math.min(spod, rur.dane[i * 4 + 1]);
  }
  assert.ok(wierzch > 0.25 && wierzch < 0.8 && spod >= 0.13 && spod < wierzch, `rura: wierzch ${wierzch.toFixed(2)}, spód ${spod.toFixed(2)}`);
  // dolny ogranicznik warstw wnętrza
  for (const c of zRura.czesci) {
    const min = c.warstwa === 'pancerz' ? 0.06 : 0.13;
    for (let i = 1; i < c.dane.length; i += 4) assert.ok(c.dane[i] >= min - 1e-6, `${c.warstwa}: AO ≥ ${min}`);
  }
});

// ───────────────────────────────────────────── okręt próbny

function bajty(okret) {
  return okret.czesci.map((c) => [c.warstwa, c.material, Buffer.from(c.pos.buffer).toString('base64'), Buffer.from(c.nor.buffer).toString('base64'),
    Buffer.from(c.idx.buffer).toString('base64'), Buffer.from(c.dane.buffer).toString('base64'), Buffer.from(c.dane2.buffer).toString('base64')].join(':')).join('|');
}

test('okręt próbny: wymiary, brak NaN, liczba trójkątów, kontrakt części', () => {
  const o = zbudujOkret();
  assert.equal(o.spec.klucz, 'zero'); assert.equal(o.spec.L, 612);
  const { min, max } = o.bounds;
  assert.ok(min[0] >= -306 - 1e-3 && max[0] <= 306 + 1e-3, `długość: ${min[0]} … ${max[0]}`);
  assert.ok(max[0] - min[0] > 600, 'okręt wypełnia długość');
  blisko(min[1], -188.5, 1e-3); blisko(max[1], 188.5, 1e-3);
  blisko(min[2], o.spec.zKil, 1e-3);
  // SKALA (BRIEF § 2): kadłub 0,12 L, całość z nadbudówką ~0,19 L
  const wys = (max[2] - min[2]) / o.spec.L;
  assert.ok(wys > 0.16 && wys < 0.2, `wysokość całego okrętu ${wys.toFixed(3)} L (cel ~0,19 L)`);
  assert.deepEqual(o.bounds, pudloCzesci(o.czesci));
  const tr = liczTrojkaty(o.czesci);
  assert.ok(tr > 15000 && tr < 150000, `trójkąty: ${tr}`);
  const pary = new Set();
  for (const c of o.czesci) {
    assert.ok(WARSTWY.includes(c.warstwa) && MATERIALY[c.material], `${c.warstwa} / ${c.material}`);
    assert.ok(!pary.has(c.warstwa + c.material), 'jedna część na parę (warstwa, materiał)');
    pary.add(c.warstwa + c.material);
    const nV = c.pos.length / 3;
    assert.equal(c.nor.length, nV * 3); assert.equal(c.dane.length, nV * 4); assert.equal(c.idx.length % 3, 0);
    assert.ok(c.dane2 instanceof Float32Array && c.dane2.length === nV * 4, 'dane2: układ płyty');
    for (let i = 0; i < c.pos.length; i++) assert.ok(Number.isFinite(c.pos[i]) && Number.isFinite(c.nor[i]), 'pos / nor skończone');
    for (let i = 0; i < c.dane.length; i++) assert.ok(Number.isFinite(c.dane[i]) && Number.isFinite(c.dane2[i]), 'dane skończone');
    for (let i = 0; i < nV; i++) {
      assert.ok(c.dane2[i * 4 + 2] >= 0 && c.dane2[i * 4 + 2] <= DALEKO_OD_KRAWEDZI && c.dane2[i * 4 + 3] >= 0 && c.dane2[i * 4 + 3] === Math.round(c.dane2[i * 4 + 3]));
    }
    for (let i = 0; i < c.idx.length; i++) assert.ok(c.idx[i] < nV);
    for (let i = 0; i < nV; i++) {
      blisko(Math.hypot(c.nor[i * 3], c.nor[i * 3 + 1], c.nor[i * 3 + 2]), 1, 1e-5, 'normalna jednostkowa');
      assert.ok(c.dane[i * 4] >= -1 && c.dane[i * 4] <= 1 && c.dane[i * 4 + 2] >= 0 && c.dane[i * 4 + 3] >= 0 && c.dane[i * 4 + 3] <= 4);
    }
  }
  // każda warstwa i każdy rodzaj materiału jest na okręcie (stanowisko do strojenia światła)
  assert.deepEqual([...new Set(o.czesci.map((c) => c.warstwa))], [...WARSTWY]);
  assert.deepEqual(new Set(o.czesci.map((c) => c.material)), new Set(Object.keys(MATERIALY)));
  // pancerz i kadłub wewnętrzny są zamknięte (cięcia, fazy, podział siatkowy, lustro)
  for (const c of o.czesci.filter((e) => e.warstwa === 'pancerz' || e.warstwa === 'rdzen')) {
    assert.equal(krawedzieBezPary([c]), 0, `${c.warstwa} / ${c.material}: krawędzie bez pary`);
    assert.ok(objetoscCzesci([c]) > 0);
  }
  // burty są lustrzane: pudło symetryczne, tyle samo geometrii po obu stronach pancerza
  const pan = o.czesci.find((c) => c.warstwa === 'pancerz' && c.material === 'pancerz');
  let lewa = 0, prawa = 0;
  for (let i = 1; i < pan.pos.length; i += 3) { if (pan.pos[i] > 1e-6) lewa++; else if (pan.pos[i] < -1e-6) prawa++; }
  assert.equal(lewa, prawa);
  // układ wzoru: burta odbita ma dane2 burty wzorcowej (wzór lustrzany, to samo ziarno), id płyty osobne (+1000)
  const mapa = new Map();
  const klucz = (x, y, z, nx, ny, nz) => [x, y, z, nx, ny, nz].map((v) => Math.round(v * 1e3)).join(',');
  for (let i = 0; i < pan.pos.length / 3; i++) mapa.set(klucz(pan.pos[i * 3], pan.pos[i * 3 + 1], pan.pos[i * 3 + 2], pan.nor[i * 3], pan.nor[i * 3 + 1], pan.nor[i * 3 + 2]), i);
  let paryL = 0, zRama = 0, skosne = 0;
  for (let i = 0; i < pan.pos.length / 3; i++) {
    const y = pan.pos[i * 3 + 1];
    assert.ok(pan.dane2[i * 4 + 3] >= 1, 'każdy wierzchołek pancerza ma układ płyty');
    if (pan.dane2[i * 4 + 2] < 6) zRama++;
    if (pan.nor[i * 3 + 2] > 0.99 && Math.abs(pan.dane2[i * 4] - pan.pos[i * 3]) > 1 && Math.abs(pan.dane2[i * 4 + 1] - Math.abs(y)) > 1) skosne++;
    if (!(y > 1)) continue;
    const j = mapa.get(klucz(pan.pos[i * 3], -y, pan.pos[i * 3 + 2], pan.nor[i * 3], -pan.nor[i * 3 + 1], pan.nor[i * 3 + 2]));
    if (j === undefined) continue;
    paryL++;
    for (let k = 0; k < 4; k++) blisko(pan.dane2[j * 4 + k], pan.dane2[i * 4 + k], 1e-4, 'burta odbita: ten sam układ wzoru');
    const idA = pan.dane[i * 4 + 2], idB = pan.dane[j * 4 + 2];
    assert.ok(idA === idB || Math.abs(idA - idB) === 1000, `id płyt pary lustrzanej: ${idA} / ${idB}`);
  }
  assert.ok(paryL > 4000, `pary lustrzane wierzchołków: ${paryL}`);
  assert.ok(zRama > 2000, `wierzchołki przy krawędziach płyt (pod obwódkę): ${zRama}`);
  assert.ok(skosne > 300, `płyty ze wzorem obróconym do własnej krawędzi (zęby dziobu): ${skosne}`);
});

test('okręt próbny: semantyka wypełniona', () => {
  const o = zbudujOkret();
  const s = o.semantyka;
  assert.ok(s.masy.length >= 3);
  for (const m of s.masy) { assert.ok(czyWypukly(m.obrys) && m.z1 > m.z0 && m.plaszczyzny.length >= 5, `masa ${m.id}`); }
  assert.equal(new Set(s.masy.map((m) => m.id)).size, s.masy.length);
  const [cx, cy] = srodek(s.masy[0].obrys);
  assert.ok(wPlaszczyznach(s.masy[0].plaszczyzny, cx, cy, (s.masy[0].z0 + s.masy[0].z1) / 2));
  assert.ok(!wPlaszczyznach(s.masy[0].plaszczyzny, cx, cy, s.masy[0].z1 + 1));

  const grube = s.plyty.filter((p) => p.normalna[2] === 1);
  assert.ok(grube.length >= 8 && grube.length <= 16, `grube płyty: ${grube.length}`);
  assert.ok(new Set(grube.map((p) => p.poziom)).size >= 3, 'co najmniej trzy poziomy płyt');
  assert.equal(new Set(s.plyty.map((p) => p.id)).size, s.plyty.length, 'id płyt bez powtórzeń');
  assert.ok(grube.some((p) => p.polac), 'jest płyta z połacią pochyłą');
  const idWGeometrii = new Set();
  for (const c of o.czesci) for (let i = 2; i < c.dane.length; i += 4) idWGeometrii.add(c.dane[i]);
  for (const p of s.plyty) {
    assert.ok(p.id > 0 && idWGeometrii.has(p.id), `płyta ${p.id} ma wierzchołki`);
    assert.ok(czyWypukly(p.obrys) && p.pole > 0 && p.grubosc > 0 && MATERIALY[p.material]);
    if (p.normalna[2] === 1) blisko(pole(p.obrys), p.pole, 1e-6);  // płyta pozioma: pole lica = pole obrysu
  }
  // płyty burt w parach lustrzanych
  for (const p of s.plyty.filter((e) => e.id < 1000 && e.srodek[1] > 1)) {
    const l = s.plyty.find((e) => e.id === p.id + 1000);
    assert.ok(l, `para lustrzana płyty ${p.id}`);
    blisko(l.srodek[1], -p.srodek[1], 1e-9); blisko(l.pole, p.pole, 1e-9);
  }

  assert.ok(s.rowy.wezly.length >= 2 && s.rowy.odcinki.length >= 1);
  for (const e of s.rowy.odcinki) { assert.ok(s.rowy.wezly[e.a] && s.rowy.wezly[e.b] && e.szer > 0 && e.gora > e.dno); }
  blisko(Math.max(...s.rowy.odcinki.map((e) => e.szer)), o.spec.szerRowuOsi, 1e-9, 'rów osi ze specyfikacji');
  assert.ok(s.rowy.odcinki.some((e) => Math.abs(e.szer - o.spec.szerRowu) < 1e-9), 'rowy boczne ze specyfikacji');
  for (const pl of s.plyty) {
    blisko(Math.hypot(pl.os[0], pl.os[1]), 1, 1e-9, `płyta ${pl.id}: oś układu wzoru`);
    assert.ok(pl.wzor >= 1 && pl.wzor < 1000, `płyta ${pl.id}: ziarno wzoru = id płyty wzorcowej`);
  }
  assert.ok(s.plyty.some((pl) => Math.abs(pl.os[1]) > 0.2), 'jest płyta ze wzorem obróconym do skośnej krawędzi');
  assert.ok(s.wregi.length > 10);
  for (let i = 1; i < s.wregi.length; i++) blisko(s.wregi[i] - s.wregi[i - 1], o.spec.rozstawWreg, 1e-9);
  for (const typ of TYPY_GNIAZD) assert.ok(s.gniazda.some((g) => g.typ === typ), `gniazdo typu ${typ}`);
  assert.equal(s.gniazda.filter((g) => g.typ === 'main').length, 4, 'cztery silniki MAIN');
  assert.equal(new Set(s.gniazda.map((g) => g.id)).size, s.gniazda.length);
  for (const g of s.gniazda) {
    assert.ok([g.x, g.y, g.z, g.r, ...g.kier].every(Number.isFinite) && g.r > 0, `gniazdo ${g.id}`);
    blisko(Math.hypot(...g.kier), 1, 1e-9);
    assert.ok(Math.abs(g.x) <= 306 && Math.abs(g.y) <= 188.5);
  }
  // semantyka to czyste dane
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

test('okręt próbny: ten sam spec = te same bajty; ziarno i wymiary zmieniają wynik', () => {
  const a = zbudujOkret(), b = zbudujOkret({});
  assert.equal(bajty(a), bajty(b));
  assert.equal(JSON.stringify(a.semantyka), JSON.stringify(b.semantyka));
  assert.equal(JSON.stringify(a.spec), JSON.stringify(b.spec));
  wypieczAO(a); wypieczAO(b);
  assert.equal(bajty(a), bajty(b), 'AO też deterministyczne');
  const c = zbudujOkret({ ziarno: 2 });
  assert.notEqual(bajty(c), bajty(zbudujOkret()), 'inne ziarno — inne tony płyt i okna');
  assert.equal(bajty(c), bajty(zbudujOkret({ ziarno: 2 })));
  // wymiary ze specyfikacji
  const m = zbudujOkret({ L: 480, W: 300, H: 80 });
  assert.ok(m.bounds.max[0] <= 240 + 1e-3 && m.bounds.min[0] >= -240 - 1e-3 && m.bounds.max[0] - m.bounds.min[0] > 470);
  blisko(m.bounds.max[1], 150, 1e-3); blisko(m.bounds.min[2], -44.8, 1e-3);
  const w = zbudujOkret({ przesadaStopni: 2 });
  assert.ok(w.bounds.max[2] > a.bounds.max[2] + 15, 'przesada stopni podnosi poziomy');
});

test('okręt próbny: AO — pancerz odsłonięty, dno rowów ciemne, burty symetryczne', () => {
  const o = zbudujOkret();
  const st = wypieczAO(o);
  assert.ok(st.min >= 0 && st.srednia > 0.2 && st.srednia < 1);
  let lica = 0, jasne = 0;
  const pan = o.czesci.find((c) => c.warstwa === 'pancerz' && c.material === 'pancerz');
  const mapa = new Map();
  const klucz = (x, y, z, nx, ny, nz) => [x, y, z, nx, ny, nz].map((v) => Math.round(v * 100)).join(',');
  for (let i = 0; i < pan.pos.length / 3; i++) {
    const ao = pan.dane[i * 4 + 1];
    assert.ok(Number.isFinite(ao) && ao >= 0 && ao <= 1);
    if (pan.dane[i * 4 + 3] === LICO.LICO && pan.nor[i * 3 + 2] > 0.8) { lica++; if (ao > 0.85) jasne++; }
    mapa.set(klucz(pan.pos[i * 3], pan.pos[i * 3 + 1], pan.pos[i * 3 + 2], pan.nor[i * 3], pan.nor[i * 3 + 1], pan.nor[i * 3 + 2]), ao);
  }
  assert.ok(jasne / lica > 0.8, `lica pancerza w większości odsłonięte: ${(jasne / lica).toFixed(2)}`);
  // symetria: wierzchołek odbity ma to samo AO (mapa wysokości i kierunki są symetryczne względem osi)
  let pary = 0, rozjazd = 0;
  for (let i = 0; i < pan.pos.length / 3; i++) {
    if (!(pan.pos[i * 3 + 1] > 1)) continue;
    const lu = mapa.get(klucz(pan.pos[i * 3], -pan.pos[i * 3 + 1], pan.pos[i * 3 + 2], pan.nor[i * 3], -pan.nor[i * 3 + 1], pan.nor[i * 3 + 2]));
    if (lu === undefined) continue;
    pary++;
    if (Math.abs(lu - pan.dane[i * 4 + 1]) > 0.05) rozjazd++;
  }
  assert.ok(pary > 2000, `pary lustrzane: ${pary}`);
  assert.ok(rozjazd / pary < 0.01, `AO burt symetryczne: rozjazd ${rozjazd} z ${pary}`);
  // dno rowu osi (odsłonięte, na osi okrętu przed reaktorem) wyraźnie ciemniejsze od pokładu
  const rdzen = o.czesci.find((c) => c.warstwa === 'rdzen');
  const dno = [];
  for (let i = 0; i < rdzen.pos.length / 3; i++) {
    if (rdzen.dane[i * 4 + 3] !== LICO.DNO || rdzen.nor[i * 3 + 2] < 0.99) continue;
    const x = rdzen.pos[i * 3], y = rdzen.pos[i * 3 + 1];
    if (x > 60 && x < 160 && Math.abs(y) < 1) dno.push(rdzen.dane[i * 4 + 1]);
  }
  assert.ok(dno.length > 3);
  const sr = dno.reduce((s, v) => s + v, 0) / dno.length;
  assert.ok(sr < 0.6 && sr > 0.08, `dno rowu osi: ${sr}`);
});

test('siatka: nośnik rozbioru — osobna część z polem `nosnik`, lustro i scalanie go zachowują', () => {
  const p = stworzPisarza();
  p.dodajBryle(skrzynia(0, 1, 0, 1, 2, 1), { warstwa: 'emisja', material: 'zar', nosnik: 'systemy' });
  p.dodajBryle(skrzynia(2, 1, 0, 3, 2, 1), { warstwa: 'emisja', material: 'zar' });                       // bez nośnika
  p.dodajBryle(skrzynia(4, 1, 0, 5, 2, 1), { warstwa: 'emisja', material: 'zar', nosnik: 'emisja' });     // nośnik = własna warstwa
  const znak = p.znacznik();
  p.dodajBryle(skrzynia(6, 1, 0, 7, 2, 1), { warstwa: 'emisja', material: 'zar', nosnik: 'systemy' });
  p.dodajLustroY(znak);
  const cz = p.czesci();
  assert.deepEqual(cz.map((c) => `${c.warstwa}|${c.material}|${c.nosnik ?? '-'}`).sort(), ['emisja|zar|-', 'emisja|zar|systemy']);
  const zNos = cz.find((c) => c.nosnik === 'systemy'), bez = cz.find((c) => !c.nosnik);
  assert.equal(liczTrojkaty([zNos]), 36, 'trzy skrzynie z nośnikiem (jedna odbita)');
  assert.equal(liczTrojkaty([bez]), 24, 'dwie skrzynie bez nośnika (własna warstwa = bez nośnika)');
  assert.equal(lustroYCzesci(zNos).nosnik, 'systemy');
  assert.equal(przesunCzesc(zNos, 1, 0, 0).nosnik, 'systemy');
  const s = scalCzesci([zNos, bez, przesunCzesc(zNos, 10, 0, 0)]);
  assert.deepEqual(s.map((c) => c.nosnik ?? '-').sort(), ['-', 'systemy']);
  assert.throws(() => p.dodajBryle(skrzynia(0, 0, 0, 1, 1, 1), { warstwa: 'emisja', material: 'zar', nosnik: 'kadlub' }), /nośnik/);
  // okręt próbny: żar dysz jedzie z silnikami, lampy pozycyjne z kadłubem, okna z pancerzem (bez nośnika)
  const o = zbudujOkret();
  const nos = Object.fromEntries(o.czesci.filter((c) => c.warstwa === 'emisja').map((c) => [c.material, c.nosnik ?? null]));
  assert.deepEqual(nos, { okno: null, lampaCzerwona: 'rdzen', lampaZielona: 'rdzen', lampaBiala: 'rdzen', zar: 'systemy' });
});

test('AO: pancerz pod nakładką (detal) liczy się bez niej — płyta pod łatą czysta, cień styku obok zostaje', () => {
  const zbuduj = () => {
    const p = stworzPisarza();
    p.dodajBryle(skrzynia(-60, -60, -10, 60, 60, 0), { warstwa: 'pancerz', material: 'pancerz', podzial: 6 });
    p.dodajBryle(skrzynia(-12, -12, -0.5, 12, 12, 6), { warstwa: 'detal', material: 'pancerz' });
    return { czesci: p.czesci() };
  };
  const ao = (o, x, y) => {
    const c = o.czesci.find((e) => e.warstwa === 'pancerz');
    let naj = -1, d2 = Infinity;
    for (let v = 0; v < c.pos.length / 3; v++) {
      if (c.nor[v * 3 + 2] < 0.99 || Math.abs(c.pos[v * 3 + 2]) > 1e-6) continue;
      const d = (c.pos[v * 3] - x) ** 2 + (c.pos[v * 3 + 1] - y) ** 2;
      if (d < d2) { d2 = d; naj = c.dane[v * 4 + 1]; }
    }
    return naj;
  };
  const a = zbuduj(); wypieczAO(a);
  assert.ok(ao(a, 0, 0) > 0.9, `pod łatą bez plamy: ${ao(a, 0, 0)}`);
  assert.ok(ao(a, 18, 0) < 0.93 && ao(a, 18, 0) > 0.5, `cień styku obok łaty: ${ao(a, 18, 0)}`);
  assert.ok(ao(a, 48, 0) > 0.97, `daleko od łaty czysto: ${ao(a, 48, 0)}`);
  const b = zbuduj(); wypieczAO(b, { nakladki: [] });
  assert.ok(ao(b, 0, 0) < 0.2, `bez reguły nakładek pod łatą ciemno: ${ao(b, 0, 0)}`);
});
