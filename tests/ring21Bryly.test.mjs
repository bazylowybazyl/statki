// POLE BRYŁ KANAŁU I PORTÓW ringu Terra Novy (`src/game/ringStocznia/bryly21/`): czy ściana kolizji stoi tam, gdzie ściana na ekranie.
// Prawdą są trójkąty modeli, które rysuje gra, w miejscach z `coStoi21.js` (`scripts/ring21-bryly/swiat.mjs`). Umowa:
// docs/nowa-gra/KONTRAKT-kolizje-ringu.md. Długie części: HULLFALL_TESTY_DLUGIE=1 node --test tests/ring21Bryly.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { DLUGI } from './helpers/dlugie.mjs';
import { WYDAJNOSC } from './helpers/wydajnosc.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { daneModelu } from './helpers/aiScena.mjs';
import { DEKODER21, koduj21, odczytajDrzewa } from '../src/game/ringStocznia/bryly21/drzewo21.js';
import { RODZAJ_KANALU as R, utworzKanal21 } from '../src/game/ringStocznia/bryly21/kanal21.js';
import { Kadlub21 } from '../src/game/ringStocznia/bryly21/kadlub21.js';
import { PRZEKROJ_KADLUBA21, nocneDoki21 } from '../src/game/ringStocznia/orbita21.js';
import { bramaWPrzerwie21, lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { dworce21 } from '../src/game/dworzec21/miejsca21.js';
import { DOK_R01 } from '../src/okrety-szkielet/dok/stanowiska.js';
import { utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { ukladRingu } from '../scripts/ring21-bryly/uklady.mjs';
import { okolica } from '../scripts/ring21-bryly/swiat.mjs';
import { kwantyl, obrysOkretu, opis, promienie, przeswit } from '../scripts/ring21-bryly/kontrola.mjs';

const PLIK = 'assets/terra-nova/bryly21/kanal21.bin';
let bryly = null; const pola = () => (bryly ??= odczytajDrzewa(new Uint8Array(gunzipSync(readFileSync(PLIK)))));
const WARIANTY = { zwykly: {}, pelny: { przerwa: true, miastoB: true, dworce: true } }, swiaty = new Map();
function swiat(planeta = 'Planeta 21', wariant = 'zwykly') {
  const k = planeta + wariant; if (!swiaty.has(k)) { const uklad = ukladRingu(planeta, WARIANTY[wariant]), o = uklad.droga.orbita; swiaty.set(k, { uklad, o, K: utworzKanal21({ orbita: o, bryly: pola(), dworce: !!WARIANTY[wariant].dworce }) }); }
  return swiaty.get(k);
}

test('kod odległości: krok pół metra przy ścianie, kilka procent dalej, cały zakres ±400 m', () => {
  for (let d = -400; d <= 400; d += .37) { const w = DEKODER21[koduj21(d) & 255]; assert.ok(Math.abs(w - d) <= Math.max(.26, Math.abs(d) * .05), `${d} → ${w}`); }
  assert.equal(DEKODER21[koduj21(400) & 255], 400); assert.equal(DEKODER21[koduj21(-400) & 255], -400); assert.equal(koduj21(0), 0);
});
test('plik: rozmiar, przekrój kadłuba ten sam co w układzie stoczni', () => {
  assert.ok(statSync(PLIK).size < 3.8e6, `kanal21.bin ma ${(statSync(PLIK).size / 1e6).toFixed(2)} MB`);
  const P = swiat().uklad.droga.przekroj; for (const k in PRZEKROJ_KADLUBA21) assert.equal(P[k], PRZEKROJ_KADLUBA21[k], k);
});

// ── Kadłub liczony wzorem ──
const KADLUB_MIEJSCA = [
  ['otwarty kanał', 'zwykly', (o) => 100 * o.krok, 3000, (l) => [l() * 6000, 2000 * l() - 1000, 3000 * l() - 2500]],
  ['pod halą C', 'zwykly', (o) => o.hala, 3000, (l) => [l() * 6000, 2000 * l() - 1000, 3000 * l() - 2500]],
  ['ściana miasta A od strony toru', 'pelny', (o) => 160 * o.krok + 3000, 2000, (l) => [l() * 4000, 8000 * l() - 4000, 4000 * l() - 6000]],
  ['ściana miasta B od strony toru', 'pelny', (o) => 858 * o.krok - 2500, 2000, (l) => [l() * 4000, 8000 * l() - 4000, 4000 * l() - 6000]],
  ['rampa toru', 'pelny', (o) => 1000 * o.krok, 4000, (l) => [l() * 8000, 2000 * l() - 1000, 2500 * l() - 2400]],
  ['klapa kolejki', 'pelny', (o) => 153 * o.krok + 1500, 3000, (l) => [l() * 6000, 2000 * l() - 1000, 2500 * l() - 2400]],
  // lewy brzeg, na zewnątrz burty: z dołu, z przodu i znad pokładu; skos w obie strony, wąski mur i doki
  ['skos 10 600 → 5500 za bramą', 'pelny', (o) => 60 * o.krok, 2600, (l) => [l() * 5200, 11900 + 900 * l(), 1500 * l() - 5500]],
  ['skosy przed dokami', 'pelny', (o) => 72.5 * o.krok, 3500, (l) => [l() * 7000, 11900 + 900 * l(), 6000 * l() - 5500]],
  ['wąski mur', 'pelny', (o) => 65 * o.krok, 2000, (l) => [l() * 4000, 6200 + 1500 * l(), 6000 * l() - 5500]],
  ['nabrzeże przy lagunie', 'pelny', (o) => 1005.5 * o.krok, 2500, (l) => [l() * 5000, 2000 * l() - 1000, 2500 * l() - 2400]]
];
test('kadłub: wzór zgadza się z siatką, którą rysuje gra, także przy hali, przerwie na tor i lagunie', DLUGI, async () => {
  const { kadlub } = await import('../scripts/ring21-bryly/swiat.mjs'), { Bvh } = await import('../scripts/ring21-bryly/bvh.mjs');
  for (const planeta of ['Planeta 21', 'Ziemia']) for (const [nazwa, wariant, gdzie, pol, zrodla] of KADLUB_MIEJSCA) {
    // z tunelem kolei pod miastem A szyb klapy otwiera się do jego nawy, a siatka kadłuba pokazuje tam wnętrze: sam szyb porównujemy bez tunelu
    const uklad = ukladRingu(planeta, wariant === 'pelny' ? { przerwa: true, miastoB: true, tunelA: nazwa !== 'klapa kolejki' } : {}), o = uklad.droga.orbita, H = new Kadlub21(o), s0 = Math.floor(gdzie(o) - pol), T = { bvh: new Bvh(kadlub(uklad, s0, s0 + 2 * pol, 3000).t) };
    const K = { odstep(a, b, c) { H.Q[0] = a; H.Q[1] = b; H.Q[2] = c; H.czytaj(); return Math.max(-400, Math.min(400, H.Q[3])); } };
    const w = promienie(K, T, s0, zrodla, 500, { odbic: 1, wOknie: (x) => x > 0 && x < 2 * pol });
    assert.ok(w.trafien > 50 && kwantyl(w.zawyzenia, .999) < 3 && Math.abs(kwantyl(w.sciany, .01)) < 1 && kwantyl(w.sciany, .99) < 3, `${planeta}, ${nazwa}: ${opis(w)}`);
  }
});

// ── Ściany pola wobec trójkątów modeli ──
/** [nazwa, wariant, środek na łuku, połowa okna, punkty startu promieni w wolnej przestrzeni, najdalsza ściana widoczna z przejścia]. */
const MIEJSCA = [
  ['kanał między portami', 'zwykly', (o) => 60 * o.krok, 1900, (l) => [l() * 3800, 1800 * l() - 900, 3000 * l() - 2400]],
  ['kanał, inne odmiany krawędzi', 'zwykly', (o) => 7003 * o.krok, 2800, (l) => [l() * 5600, 1800 * l() - 900, 3000 * l() - 2400]],
  ['brama G0001, przelot', 'zwykly', (o) => lukBramy21(o, 0), 3000, (l) => [3000 + 3000 * l() - 1500, 1500 + 13500 * l(), 1500 * l() - 500]],
  ['wąski mur z wieżą', 'pelny', (o) => 65 * o.krok, 1500, (l) => [l() * 3000, 6700 + 1500 * l(), 5500 * l() - 5000], .7],
  ['skos i wielka wieża na rogu', 'pelny', (o) => 59.6 * o.krok, 1700, (l) => [l() * 3400, 12500 + 1500 * l(), 5500 * l() - 5000], .7],
  ['kanał w dworcu', 'pelny', (o) => 144 * o.krok, 1500, (l) => [l() * 3000, 1800 * l() - 900, 3000 * l() - 2400]]
], MIEJSCA_PORTU = [
  ['dok D01', 'zwykly', () => 3110, 1500, (l) => [1500 + 1800 * l() - 900, 2300 + 10000 * l(), 1500 * l() - 550]],
  ['dok D02', 'zwykly', () => -3110, 1500, (l) => [1500 + 1800 * l() - 900, 2300 + 10000 * l(), 1500 * l() - 550]],
  ['kanał R01', 'zwykly', () => 3000, 4000, (l) => [l() * 8000, 1800 * l() - 900, 3000 * l() - 2400]],
  ['tunel R01', 'zwykly', () => 12000, 2000, (l) => [l() * 4000, 1800 * l() - 900, 3000 * l() - 1800]],
  ['hala C wzdłuż', 'zwykly', (o) => o.hala, 7000, (l) => [l() * 14000, 3000 * l() - 1500, 2500 * l() - 1300]],
  ['wlot C03', 'zwykly', (o) => o.hala, 1700, (l) => [1700 + 3000 * l() - 1500, 1500 + 11000 * l(), 2000 * l() - 700]],
  ['huta H02', 'zwykly', (o) => o.porty.H02, 3000, (l) => [3000 + 3000 * l() - 1500, 2500 + 9000 * l(), 1500 * l() - 500]],
  ['magazyn M03 z halą przeładunku', 'zwykly', (o) => o.porty.M03, 1500, (l) => [l() * 3000, 1800 * l() - 900, 3000 * l() - 2400]]
];
async function sprawdzMiejsce([nazwa, wariant, gdzie, pol, zrodla0, zgodnych = .8], ile, planeta = 'Planeta 21') {
  const { uklad, o, K } = swiat(planeta, wariant), s0 = Math.floor(gdzie(o) - pol), T = await okolica(uklad, s0, s0 + 2 * pol, WARIANTY[wariant]), mur = zgodnych < .8;
  // przy murze promień zaczyna poza wieżą
  const zrodla = (l) => { for (;;) { const p = zrodla0(l); if (!mur || K.odstep(s0 + p[0], p[1], p[2], null) > 15) return p; } };
  // w dworcu ściany są w sąsiednim polu, więc patrzymy tylko na dno i na przęsła przed nim
  const wOknie = wariant === 'pelny' && !mur ? (x, y, z) => x > 0 && x < 2 * pol && (x < pol - 1100 || z < -2500) : (x) => x > 0 && x < 2 * pol;
  const w = promienie(K, T, s0, zrodla, ile, { odbic: 2, wOknie });
  assert.ok(w.trafien > (mur ? .15 : 1) * ile, `${nazwa}: ${opis(w)}`);
  // Najgorsze promile to wierzchołki drobiazgów i szczeliny węższe niż 20 m: tam pole wygładza kształt.
  assert.ok(kwantyl(w.zawyzenia, .999) <= K.blad, `${nazwa}: ${opis(w)}\n zawyża ${w.zawyzaGdzie.slice(0, 5).join(' | ')}`);
  assert.ok(kwantyl(w.sciany, .99) <= 8 && (mur ? kwantyl(w.sciany, .06) >= -14 : kwantyl(w.sciany, .01) >= -11), `${nazwa}: ${opis(w)}`);      // wnętrze ram muru jest w polu pełne: okręt i tak tam nie wejdzie
  // żebra i rury muru są cieńsze niż 30 m, więc normalna częściej wychodzi z ich drugiej strony
  assert.ok(w.zgodne.filter((c) => c > .866).length > w.zgodne.length * zgodnych && w.zgodne.filter((c) => c < 0).length < w.zgodne.length * (mur ? .2 : .04), `${nazwa}: ${opis(w)}`);
  assert.ok(kwantyl(w.zjawy, .99) <= (mur ? 15 : 12), `${nazwa}: ${opis(w)}\n bryła w wolnym miejscu ${w.zjawaGdzie.slice(0, 5).join(' | ')}`);
}
test('ściany kanału, bramy i dna pod dworcem stoją tam, gdzie trójkąty modeli', async () => { for (const m of MIEJSCA) await sprawdzMiejsce(m, 700); });
test('ściany portów i hali C stoją tam, gdzie trójkąty modeli', DLUGI, async () => { for (const m of MIEJSCA_PORTU) await sprawdzMiejsce(m, 2500); });
test('to samo przy Ziemi', DLUGI, async () => { for (const m of [...MIEJSCA, ...MIEJSCA_PORTU]) await sprawdzMiejsce(m, 1200, 'Ziemia'); });

// ── Prześwit: żadna droga w grze nie jest zatkana ──
const OKRETY = ['atlas', 'supercapital-mars', 'supercapital-tn'];
const obrysy = async () => Promise.all(OKRETY.map(async (k) => [k, obrysOkretu(await daneModelu(k), 9)]));
function przejdz(K, nazwa, P, okret, droga, min = 12) { let naj = Infinity, gdzie = null; for (const [luk, bok, z, kurs] of droga) { const w = przeswit(K, P, luk, bok, z, kurs, naj); if (w.d < naj) { naj = w.d; gdzie = [Math.round(luk), Math.round(bok), kurs.toFixed(2), w.gdzie?.map(Math.round)]; } } assert.ok(naj > min, `${nazwa}, ${okret}: prześwit ${naj.toFixed(1)} m, ${JSON.stringify(gdzie)}`); return naj; }
const odcinek = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), DO_KANALU = -Math.PI / 2;
for (const wariant of ['zwykly', 'pelny']) test(`prześwit (${wariant}): kanał, bramy G ze skrętem, doki R01, hala C i porty przepuszczają superkapitały`, async () => {
  for (const planeta of ['Planeta 21', 'Ziemia']) {
    const { o, K } = swiat(planeta, wariant), G = o.wloty.ile;
    for (const [okret, P] of await obrysy()) {
      // oś kanału w obie strony wzdłuż wszystkich osobliwości: porty, hala, dworce, krawędzie przerwy, rampa, ujście
      const ciag = (a, b) => przejdz(K, `${planeta}: oś kanału ${Math.round(a / 1000)}…${Math.round(b / 1000)} km`, P, okret, odcinek(Math.ceil((b - a) / 650), (t) => [a + (b - a) * t, 0, 0, 0]));
      ciag(-46000, 86000); ciag(140 * o.krok, 166 * o.krok); ciag(850 * o.krok, 862 * o.krok); ciag(988 * o.krok, 1016 * o.krok); ciag(o.obwod / 2, o.obwod / 2 + 20000); ciag(o.obwod - 9000, o.obwod + 3000);
      // bramy: wlot z kosmosu dziobem do miasta, na osi kanału obrót w obie strony
      for (const i of [0, 1, 2, 3, Math.floor(G / 3), Math.floor(G / 2), G - 1]) {
        if (bramaWPrzerwie21(o, i)) continue; const s = lukBramy21(o, i), n = `${planeta}: brama G${i + 1}`;
        przejdz(K, n, P, okret, odcinek(44, (t) => [s, 19000 * (1 - t), 0, DO_KANALU])); przejdz(K, n + ', skręt', P, okret, odcinek(36, (t) => [s, 0, 0, -Math.PI * t]));
      }
      // doki: od planety przez całe stanowisko w kosmos; okręt stoi początkiem modelu na osi doku, dziobem do kanału albo w kosmos
      for (const strona of [1, -1]) for (const kurs of [DO_KANALU, -DO_KANALU]) przejdz(K, `${planeta}: dok ${strona > 0 ? 'D01' : 'D02'}`, P, okret, odcinek(40, (t) => [strona * DOK_R01.os, 2060 + DOK_R01.kanal + (DOK_R01.brama + 7600 - DOK_R01.kanal) * t, 0, kurs]));
      przejdz(K, `${planeta}: wlot C03`, P, okret, odcinek(40, (t) => [o.hala, 18000 * (1 - t), 0, DO_KANALU])); przejdz(K, `${planeta}: skręt pod halą C`, P, okret, odcinek(36, (t) => [o.hala, 0, 0, -Math.PI * t]));
      for (const id of ['H02', 'M03', 'P04']) przejdz(K, `${planeta}: podejście ${id}`, P, okret, odcinek(40, (t) => [o.porty[id], 17000 * (1 - t), 0, DO_KANALU]));
      const noc = nocneDoki21(o, o.obwod / 2); przejdz(K, `${planeta}: nocne nabrzeże`, P, okret, odcinek(20, (t) => [noc - 3000 + 6000 * t, 0, -350, 0]));
    }
  }
});
test('tor szybkiego ruchu: skrajnia platformy przechodzi przez rampę, zjazd i tunel, a za krawędzią miasta nic nie stoi', () => {
  for (const planeta of ['Planeta 21', 'Ziemia']) {
    const { o, K } = swiat(planeta, 'pelny'), T = utworzTrase21(o), w = {};
    for (let s = 859 * o.krok; s < T.sKorony; s += 220) { T.os(s, w); const c = Math.cos(w.kat), k = Math.sin(w.kat); for (const [b, g] of [[-950, -400], [950, -400], [-950, 650], [950, 650], [0, 650], [0, -400]]) { const d = K.odstep(s - g * k, b, w.z + g * c, null); assert.ok(d > 0, `${planeta}: tor na przęśle ${(s / o.krok).toFixed(2)}, bok ${b}, ${g}: ${d.toFixed(0)} m`); } }
    for (let s = 162 * o.krok; s < 856 * o.krok; s += 40000) for (const z of [-3600, -700, 0]) assert.equal(K.odstep(s, 0, z, null), 400);
    assert.equal(K.wPoblizu(400 * o.krok, 0, 0), false); assert.equal(K.wPoblizu(100 * o.krok, 0, 0), true); assert.equal(K.wPoblizu(100 * o.krok, 0, 9000), false);
  }
});

// ── Umowa wywołania ──
test('normalna jest jednostkowa, bryła ma wnętrze, wersje zbiorcze mówią to samo co pojedyncza', () => {
  const { o, K } = swiat(), out = { n: [0, 0, 0], rodzaj: 0 }, s = 60 * o.krok; let z = 5; const los = () => (z = Math.imul(z ^ (z >>> 15), 0x2c1b3c6d) + 0x297a2d39 >>> 0) / 4294967296;
  assert.ok(Math.abs(K.odstep(s, 0, -2620, out) - 11) < 3 && K.odstep(s, 0, -2400, out) > 170 && out.n[2] > .98 && (out.rodzaj === R.zebro || out.rodzaj === R.dno), 'dno kanału');
  assert.ok(K.odstep(s, -1700, -2650, out) < -30, 'ściana kanału jest pełna'); assert.ok(K.odstep(s, -10000, -3000, out) < -100, 'kadłub jest pełny');
  assert.ok(K.odstep(s + 236, 1500, -1900, out) < 0 || out.n[1] < 0, 'ściana kosmosu patrzy na kanał'); const P = new Float64Array(3 * 4000), D = new Float64Array(4000), N = new Float64Array(12000), M = new Float64Array(4000);
  for (let i = 0; i < 4000; i++) { P[3 * i] = s + 6000 * los() - (i % 3) * 60 * o.krok; P[3 * i + 1] = 13000 * los() - 3000; P[3 * i + 2] = 3400 * los() - 2700; }
  K.odstepyN(P, 4000, D, N); K.odstepy(P, 4000, M);
  for (let i = 0; i < 4000; i++) {
    const [a, b, c] = P.subarray(3 * i, 3 * i + 3), d = K.odstep(a, b, c, out); assert.equal(D[i], M[i]); assert.ok(Math.abs(Math.max(-400, D[i]) - d) < 1e-9); assert.ok(Math.abs(Math.sqrt(out.n[0] ** 2 + out.n[1] ** 2 + out.n[2] ** 2) - 1) < 1e-6, 'długość normalnej'); assert.equal(N[3 * i + 1], out.n[1]);
  }
});
test('na styku przęseł i pól odległość nie skacze', () => {
  const { o, K } = swiat(); let naj = 0, gdzie = null;
  for (let i = 0; i < 400; i++) { const luk = (57 + i * .25) * o.krok; for (const [bok, z] of [[-1100, -1500], [-1240, -560], [1100, -1500], [1240, -560], [-1660, -330], [0, -2560], [1700, -300], [3000, -700]]) { const a = K.odstep(luk - .4, bok, z, null), b = K.odstep(luk + .4, bok, z, null); if (Math.min(a, b) < 60 && Math.abs(a - b) > naj) { naj = Math.abs(a - b); gdzie = [luk / o.krok, bok, z, a, b]; } } }
  assert.ok(naj < 16, `skok ${naj.toFixed(1)} m w ${gdzie}`);
});
test('odłączone przęsło znika z pola po `odswiez`', () => {
  const uklad = ukladRingu('Planeta 21'), o = uklad.droga.orbita, m = uklad.droga.montaz, K = utworzKanal21({ orbita: o, bryly: pola(), montaz: m }), s = 60.25 * o.krok; assert.ok(K.odstep(s, 1150, -1500, null) < 60);
  m.ustaw(m.adres(60, m.pola.zebra), false); K.odswiez(); assert.ok(K.odstep(s, 1150, -1500, null) > 250); assert.equal(K.rewizja, m.rewizja);
});
test('dworce: dno kanału zostaje, a odłączonych ścian nie ma', () => {
  const { o, K } = swiat('Ziemia', 'pelny'), out = { n: [0, 0, 0], rodzaj: 0 }; for (const d of dworce21(o).filter((q) => q.rodzaj === 'sciana')) for (const p of d.pola) if (d.id !== 'PN') { assert.ok(Math.abs(K.odstep(p.s, -500, -2600, out) - 31) < 8, `${d.id}: dno`); assert.ok(K.odstep(p.s, -1200, -1500, out) > 120, `${d.id}: bez żebra`); }
});
test('zbieranie odległości nie zostawia śmieci', async () => {
  const { o, K } = swiat(), P = new Float64Array(3 * 512), D = new Float64Array(512), N = new Float64Array(3 * 512); let z = 9; const los = () => (z = Math.imul(z ^ (z >>> 15), 0x2c1b3c6d) + 0x297a2d39 >>> 0) / 4294967296;
  for (let i = 0; i < 512; i++) { P[3 * i] = (i % 4 ? 60 * o.krok : 0) + 9000 * los(); P[3 * i + 1] = 6000 * los() - 2500; P[3 * i + 2] = 3000 * los() - 2600; }
  const mierz = () => allocatedBytes(() => K.odstepyN(P, 512, D, N), 200) / (200 * 512); for (let i = 0; i < 60; i++) K.odstepyN(P, 512, D, N);
  const b = await untilSteady(mierz, (v) => v < 1); assert.ok(b < 1, `${b.toFixed(1)} bajtów na punkt`);
});
test('koszt jednego odczytu z normalną: do 1 µs', WYDAJNOSC, () => {
  const { o, K } = swiat(), n = 200000, P = new Float64Array(3 * n), D = new Float64Array(n), N = new Float64Array(3 * n), t = {}; let z = 9; const los = () => (z = Math.imul(z ^ (z >>> 15), 0x2c1b3c6d) + 0x297a2d39 >>> 0) / 4294967296;
  // chmura punktów jak kadłub: gromady po 64 obok siebie
  const chmura = (f) => { let c = null; for (let i = 0; i < n; i++) { if (i % 64 === 0) c = f(); for (let k = 0; k < 3; k++) P[3 * i + k] = c[k] + 60 * los() - 30; } };
  for (const [nazwa, f] of [['środek kanału', () => [60 * o.krok + 30000 * los(), 1600 * los() - 800, 1500 * los() - 1500]], ['przy ścianie kanału', () => [60 * o.krok + 30000 * los(), (los() < .5 ? -1 : 1) * (1000 + 500 * los()), 2000 * los() - 2400]], ['brama', () => [lukBramy21(o, 0) + 5000 * los() - 2500, 15000 * los(), 2500 * los() - 700]], ['port R01', () => [16000 * los() - 8000, 16000 * los() - 3000, 3000 * los() - 1500]], ['hala C', () => [o.hala + 14000 * los() - 7000, 14000 * los() - 3000, 3500 * los() - 1500]]]) {
    chmura(f); let naj = Infinity; for (let i = 0; i < 6; i++) { const a = performance.now(); K.odstepyN(P, n, D, N); naj = Math.min(naj, performance.now() - a); } t[nazwa] = +(naj * 1000 / n).toFixed(3);
  }
  console.log('µs na odczyt z normalną:', JSON.stringify(t)); for (const k in t) assert.ok(t[k] < 1, `${k}: ${t[k]} µs`);
});
test('plik powstał z dzisiejszych modeli', DLUGI, async () => {
  const { PRZEPISY } = await import('../scripts/ring21-bryly/przepisy.mjs'), { odciskPrzepisu, zloz } = await import('../scripts/ring21-bryly.mjs'), { odciski } = pola().opis;
  for (const [nazwa, zrob] of PRZEPISY) assert.equal(odciskPrzepisu(zloz(await zrob())).slice(0, 12), odciski[nazwa], `${nazwa}: uruchom node scripts/ring21-bryly.mjs`);
});
test('kolej pod miastem A: tor główny od nawy do otwartego portalu Bramy jest w kadłubie pusty, a bez tunelu pełny; rampa portu ma otwór w dnie kanału', () => {
  for (const planeta of ['Planeta 21', 'Ziemia']) {
    const jest = (tunelA) => { const o = ukladRingu(planeta, { przerwa: true, tunelA }).droga.orbita, H = new Kadlub21(o); return (luk, bok, z) => { H.Q[0] = luk; H.Q[1] = bok; H.Q[2] = z; H.czytaj(); return H.Q[3]; }; }, tak = jest(true), nie = jest(false), o = ukladRingu(planeta, { przerwa: true }).droga.orbita, sA = 160 * o.krok;
    for (const s of [50 * o.krok, 100.3 * o.krok, 159 * o.krok, sA - 50, sA + 50]) { assert.ok(tak(s, 0, -3600) > 300, `${planeta}, przęsło ${(s / o.krok).toFixed(1)}`); if (s < sA) assert.ok(nie(s, 0, -3600) < -100 || s > sA - 60); }
    assert.ok(tak(100 * o.krok, 0, -2750) < 0 && tak(100 * o.krok, 4000, -3600) < 0, 'strop i ściany zostają'); assert.ok(tak(33500, 0, -2750) > 200 && nie(33500, 0, -2750) < 0, 'otwór rampy portu');
  }
});
