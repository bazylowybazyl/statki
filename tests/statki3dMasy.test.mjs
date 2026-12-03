// Generator statków 3D, ETAP 1 — masy pancernika Terra Novy, gniazda i makieta pomiarowa (czyste moduły, Node).
// Testy nie mierzą czasu ściany.   node --test tests/statki3dMasy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { MATERIALY, TYPY_GNIAZD, normalizujSpec, poziomySpec, SPEC_DOMYSLNY } from '../dema/statki-3d/gen/kontrakt.js';
import { pole, czyWypukly, lustroY } from '../dema/statki-3d/gen/geom/wielokat.js';
import { objetosc, plaszczyznyBryly, poleWielokata } from '../dema/statki-3d/gen/geom/bryla.js';
import { czesciZBryl, krawedzieBezPary, objetoscCzesci, liczTrojkaty } from '../dema/statki-3d/gen/geom/siatka.js';
import {
  masyPancernika, masyZTabeli, przenikanie, poleWspolneRzutow, szerokoscWielokata, statystykaPokrycia, wysokoscGory,
  wRzucieMasy, odsunZachowujac, podzielSciane, zNaPlaszczyznie, pokrycieNad,
} from '../dema/statki-3d/gen/forma/masy.js';
import { TABELA_PANCERNIKA_TN } from '../dema/statki-3d/gen/forma/tabelaPancernikaTN.js';
import { gniazdaPancernika, statystykaGniazd } from '../dema/statki-3d/gen/forma/gniazda.js';
import { zbudujOkret } from '../dema/statki-3d/warianty/masy/index.js';

const POKRYCIA = ['pancerz', 'otwarte', 'pasBurty', 'fartuch', 'styk', 'dno'];
const blisko = (a, b, eps, co = '') => assert.ok(Math.abs(a - b) <= eps, `${co}: oczekiwane ${b} ± ${eps}, jest ${a}`);
const wynik = masyPancernika();
const { masy, spec } = wynik;
const poId = new Map(masy.map((m) => [m.id, m]));

test('moduły etapu „masy” są czyste: bez three, DOM, Math.random i zegara', () => {
  for (const p of ['gen/forma/masy.js', 'gen/forma/tabelaPancernikaTN.js', 'gen/forma/gniazda.js', 'warianty/masy/index.js']) {
    const kod = readFileSync(new URL(`../dema/statki-3d/${p}`, import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.ok(!/from\s+['"]three/.test(kod), `${p}: import three`);
    assert.ok(!/Math\.random/.test(kod), `${p}: Math.random`);
    assert.ok(!/\b(window|document|navigator)\s*\./.test(kod), `${p}: DOM`);
    assert.ok(!/performance\.now|Date\.now|new Date/.test(kod), `${p}: zegar`);
  }
});

test('tabela buduje się bez uwag; id są różne; role i poziomy mają sens', () => {
  assert.deepEqual(wynik.uwagi, [], 'uwagi budowniczego');
  assert.equal(new Set(masy.map((m) => m.id)).size, masy.length, 'powtórzone id');
  assert.ok(masy.length >= 50, `liczba mas ${masy.length}`);
  for (const m of masy) {
    assert.ok(['kadlub', 'row', 'nadbudowka'].includes(m.rola), `${m.id}: rola ${m.rola}`);
    assert.equal(m.poziom === 0, m.rola === 'row', `${m.id}: poziom 0 tylko dla rowu`);
    assert.ok(['pancerz', 'otwarte'].includes(m.pokrycieGory), `${m.id}: pokrycie wierzchu`);
    if (m.rola === 'row') assert.equal(m.pokrycieGory, 'otwarte', `${m.id}: rów ma wierzch otwarty`);
    assert.ok(m.opis.length > 10, `${m.id}: opis`);
  }
});

test('każda masa: obrys wypukły w obiegu przeciwnym do zegara, płaski spód, wierzch nad spodem, szerokość ≥ 8 j.', () => {
  for (const m of masy) {
    assert.ok(czyWypukly(m.obrys, 1e-6), `${m.id}: obrys niewypukły`);
    assert.ok(pole(m.obrys) > 50, `${m.id}: pole rzutu ${pole(m.obrys)}`);
    assert.ok(m.zGoraMin > m.zDol + 3, `${m.id}: wierzch ${m.zGoraMin} tuż nad spodem ${m.zDol}`);
    assert.ok(m.gora[2] > 0.5, `${m.id}: płaszczyzna wierzchu zwrócona w górę`);
    blisko(Math.hypot(m.gora[0], m.gora[1], m.gora[2]), 1, 1e-9, `${m.id}: normalna wierzchu`);
    assert.ok(szerokoscWielokata(m.obrys) >= 8, `${m.id}: szerokość ${szerokoscWielokata(m.obrys).toFixed(2)} j.`);
    for (let i = 0, n = m.obrys.length; i < n; i++) {
      const a = m.obrys[i], b = m.obrys[(i + 1) % n];
      assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) >= 4, `${m.id}: krawędź ${i} krótsza niż 4 j. (ściana-drzazga)`);
    }
    if (m.polac) {
      assert.ok(m.zGora - m.zGoraMin > 1, `${m.id}: połać bez spadku`);
      // zawias leży na wysokości poziomu masy, spadek idzie w stronę masy
      for (const h of m.polac.zawias) blisko(zNaPlaszczyznie(m.gora, h[0], h[1]), h[2], 1e-9, `${m.id}: zawias na płaszczyźnie`);
      assert.ok(m.polac.kat > 3 && m.polac.kat < 60, `${m.id}: kąt połaci ${m.polac.kat}`);
    } else {
      blisko(m.zGora, m.zGoraMin, 1e-9, `${m.id}: płaski wierzch`);
    }
  }
});

test('każda bryła: zamknięta, wypukła, objętość > 0', () => {
  for (const m of masy) {
    const cz = czesciZBryl(m.bryla, { warstwa: 'szkielet', material: 'maszynownia' });
    assert.equal(krawedzieBezPary(cz), 0, `${m.id}: krawędzie bez pary`);
    assert.ok(objetoscCzesci(cz) > 0, `${m.id}: objętość siatki`);
    const v = objetosc(m.bryla);
    assert.ok(v > 100, `${m.id}: objętość ${v}`);
    blisko(m.objetosc, v, 1e-9, `${m.id}: pole objetosc`);
    assert.equal(m.bryla.wypukla, true, `${m.id}: bryła oznaczona jako wypukła`);
    const pl = plaszczyznyBryly(m.bryla);
    for (const s of m.bryla.sciany) for (const p of s.w) for (const q of pl) {
      assert.ok(q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3] <= 1e-6, `${m.id}: wierzchołek poza płaszczyzną — bryła niewypukła`);
    }
    // bryła zgadza się z opisem: pudło w z od spodu do najwyższego punktu wierzchu
    let z0 = Infinity, z1 = -Infinity;
    for (const s of m.bryla.sciany) for (const p of s.w) { z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
    blisko(z0, m.zDol, 1e-9, `${m.id}: spód bryły`);
    blisko(z1, m.zGora, 1e-6, `${m.id}: wierzch bryły`);
  }
});

test('masy się nie przenikają; rzuty nakładają się tylko u mas stojących na innych', () => {
  for (let i = 0; i < masy.length; i++) for (let j = i + 1; j < masy.length; j++) {
    const a = masy[i], b = masy[j];
    assert.ok(przenikanie(a, b) < 1e-6, `przenikają się: ${a.id} i ${b.id} (${przenikanie(a, b).toFixed(4)} j.)`);
    if (a.na !== b.id && b.na !== a.id) {
      assert.ok(poleWspolneRzutow(a, b) < 1e-4, `rzuty nakładają się: ${a.id} i ${b.id} (${poleWspolneRzutow(a, b).toFixed(4)} j²)`);
    }
  }
  for (const m of masy) {
    if (!m.na) continue;
    const baza = poId.get(m.na);
    assert.ok(baza, `${m.id}: baza ${m.na}`);
    blisko(m.zDol, baza.zGora, 1e-9, `${m.id}: stoi na wierzchu bazy`);
    for (const p of m.obrys) assert.ok(wRzucieMasy(baza, p[0], p[1], 1e-6), `${m.id}: wystaje poza bazę ${baza.id}`);
  }
});

test('ściany: komplet, normalne, sąsiedztwo symetryczne, styk + odsłonięte = cała ściana', () => {
  for (const m of masy) {
    const n = m.obrys.length;
    assert.equal(m.sciany.length, n + 2, `${m.id}: liczba ścian`);
    assert.equal(m.sciany[0].rodzaj, 'gora'); assert.equal(m.sciany[1].rodzaj, 'dol');
    assert.equal(m.sciany[0].pokrycie, m.pokrycieGory, `${m.id}: pokrycie wierzchu`);
    assert.equal(m.sciany[1].pokrycie, m.na ? 'styk' : 'dno', `${m.id}: pokrycie spodu`);
    blisko(poleWielokata(m.sciany[0].wielokat) * m.gora[2], pole(m.obrys), 1e-6, `${m.id}: pole wierzchu`);
    for (let i = 0; i < n; i++) {
      const s = m.sciany[2 + i];
      assert.equal(s.rodzaj, 'bok'); assert.equal(s.krawedz, i);
      assert.ok(POKRYCIA.includes(s.pokrycie), `${m.id}/${i}: pokrycie ${s.pokrycie}`);
      const a = m.obrys[i], b = m.obrys[(i + 1) % n];
      // normalna prostopadła do krawędzi, na zewnątrz (obieg przeciwny do zegara: wnętrze po lewej)
      blisko(s.n[0] * (b[0] - a[0]) + s.n[1] * (b[1] - a[1]), 0, 1e-9, `${m.id}/${i}: normalna ⟂ krawędź`);
      assert.ok(s.n[0] * (b[1] - a[1]) - s.n[1] * (b[0] - a[0]) > 0, `${m.id}/${i}: normalna na zewnątrz`);
      assert.ok(s.sasiedzi.length <= 1, `${m.id}/${i}: więcej niż jeden sąsiad na krawędzi`);
      let suma = 0;
      for (const t of s.styk) suma += poleWielokata(t.wielokat);
      for (const o of s.odsloniete) {
        assert.ok(POKRYCIA.includes(o.pokrycie) && o.pokrycie !== 'styk' && o.pokrycie !== 'dno', `${m.id}/${i}: pokrycie części ${o.pokrycie}`);
        suma += poleWielokata(o.wielokat);
      }
      blisko(suma, poleWielokata(s.wielokat), 1e-6, `${m.id}/${i}: styk + odsłonięte = ściana`);
      if (!s.sasiedzi.length) {
        assert.equal(s.styk.length, 0);
        assert.equal(s.odsloniete.length, 1); assert.equal(s.odsloniete[0].strona, 'cala');
        assert.equal(s.odsloniete[0].pokrycie, m.pokrycieBurty, `${m.id}/${i}: ściana zewnętrzna ma pokrycie burty masy`);
        continue;
      }
      // sąsiad ma tę samą krawędź w przeciwnym kierunku, z nami jako sąsiadem i tym samym stykiem
      const q = poId.get(s.sasiedzi[0]);
      assert.ok(q, `${m.id}/${i}: nieznany sąsiad ${s.sasiedzi[0]}`);
      const k = q.obrys.findIndex((p, j) => {
        const r = q.obrys[(j + 1) % q.obrys.length];
        return p[0] === b[0] && p[1] === b[1] && r[0] === a[0] && r[1] === a[1];
      });
      assert.ok(k >= 0, `${m.id}/${i}: sąsiad ${q.id} nie ma tej samej krawędzi (wierzchołki nie są wspólne)`);
      const sq = q.sciany[2 + k];
      assert.deepEqual(sq.sasiedzi, [m.id], `${m.id}/${i}: sąsiedztwo niesymetryczne z ${q.id}`);
      const polStyku = (x) => x.styk.reduce((v, t) => v + poleWielokata(t.wielokat), 0);
      blisko(polStyku(s), polStyku(sq), 1e-6, `${m.id}/${i}: pole styku po obu stronach`);
      if (!s.styk.length) assert.ok(s.odsloniete.length > 0, `${m.id}/${i}: ściana bez styku i bez części odsłoniętej`);
    }
  }
});

test('wspólne wierzchołki: żaden wierzchołek nie leży w środku cudzej krawędzi (brak styków w T)', () => {
  const boczne = masy.filter((m) => !m.na);
  for (const m of boczne) {
    for (let i = 0, n = m.obrys.length; i < n; i++) {
      const a = m.obrys[i], b = m.obrys[(i + 1) % n];
      const ex = b[0] - a[0], ey = b[1] - a[1], d2 = ex * ex + ey * ey;
      for (const q of boczne) {
        if (q === m) continue;
        for (const p of q.obrys) {
          const t = ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / d2;
          if (!(t > 1e-6 && t < 1 - 1e-6)) continue;
          const d = Math.hypot(a[0] + ex * t - p[0], a[1] + ey * t - p[1]);
          assert.ok(d > 0.5, `wierzchołek masy ${q.id} (${p[0].toFixed(2)}, ${p[1].toFixed(2)}) leży ${d.toFixed(4)} j. od krawędzi ${i} masy ${m.id}, a nie jest jej wierzchołkiem`);
        }
      }
    }
  }
});

test('pokrycie według reguł: rów → otwarte, stopień między płytami → pancerz, nadbudówka i bryły z pancerną burtą → fartuch', () => {
  for (const m of masy) {
    for (const s of m.sciany) {
      if (s.rodzaj !== 'bok' || !s.sasiedzi.length) continue;
      const q = poId.get(s.sasiedzi[0]);
      for (const o of s.odsloniete) {
        if (o.strona === 'nad') {
          // reguła zapisana tu drugi raz, niezależnie od `pokrycieNad`: ściana rowu otwarta; nadbudówka ZAWSZE w fartuchu
          // (także nad polem rur i nad rowem osi — na wzorze to białe płyty); bryła kadłuba nad rowem otwarta, chyba że
          // tabela dała jej pancerną burtę; nad niższą płytą — stopień pancerza
          let oczek;
          if (m.rola === 'row') oczek = 'otwarte';
          else if (m.rola === 'nadbudowka') oczek = 'fartuch';
          else if (q.rola === 'row') oczek = m.pokrycieBurty === 'fartuch' ? 'fartuch' : 'otwarte';
          else oczek = 'pancerz';
          assert.equal(o.pokrycie, oczek, `${m.id} nad ${q.id}`);
          assert.equal(pokrycieNad(m, q), oczek, `pokrycieNad(${m.id}, ${q.id})`);
        } else if (o.strona === 'pod') {
          assert.equal(o.pokrycie, m.rola === 'row' ? 'otwarte' : 'pasBurty', `${m.id} pod ${q.id}`);
        }
      }
    }
  }
  // przypadki z obrazu-wzoru: tylna ściana nadbudówki nad polem rur i czoło szyi nad rowem osi to pancerz boczny,
  // ściana pasa wewnętrznego nad rowem osi i ściana skrzydła nad rowem burtowym — maszynownia
  const nad = (idMasy, idSasiada) => {
    const sc = poId.get(idMasy).sciany.find((s) => s.rodzaj === 'bok' && s.sasiedzi[0] === idSasiada);
    assert.ok(sc, `${idMasy} nie sąsiaduje z ${idSasiada}`);
    const o = sc.odsloniete.find((q) => q.strona === 'nad');
    assert.ok(o, `${idMasy} nie wystaje nad ${idSasiada}`);
    return o.pokrycie;
  };
  assert.equal(nad('nadb-bok', 'maszynownia-rufy-2'), 'fartuch');
  assert.equal(nad('nadb-szyja', 'row-osi-1'), 'fartuch');
  assert.equal(nad('blok-rufy-skos', 'maszynownia-rufy-2'), 'fartuch');
  assert.equal(nad('pas-wewn', 'row-osi-1'), 'otwarte');
  assert.equal(nad('skrzydlo-stopien', 'row-burty'), 'otwarte');
  assert.equal(nad('nasada-dziobu', 'pas-wewn'), 'pancerz');
  const st = statystykaPokrycia(masy);
  for (const k of Object.keys(st)) assert.ok(POKRYCIA.includes(k), `nieznane pokrycie ${k}`);
  for (const k of POKRYCIA) assert.ok(st[k] && st[k].liczba > 0, `brak ścian z pokryciem ${k}`);
  // udział otwartych wierzchów w rzucie: wzór ma ~1/4 maszynowni, ~3/4 pancerza (BRIEF § 2)
  let otwarte = 0, wszystko = 0;
  for (const m of masy) { if (m.na) continue; const p = pole(m.obrys); wszystko += p; if (m.pokrycieGory === 'otwarte') otwarte += p; }
  const udzial = otwarte / wszystko;
  assert.ok(udzial > 0.15 && udzial < 0.35, `udział otwartych wierzchów ${udzial.toFixed(3)}`);
});

test('lustro burty: pary mają odbite obrysy i płaszczyzny, masy w osi są symetryczne', () => {
  const ten = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
  const tenSamWielokat = (u, v) => u.length === v.length && u.some((_, s) => u.every((p, i) => ten(p, v[(i + s) % v.length])));
  let pary = 0, wOsi = 0;
  for (const m of masy) {
    if (m.strona === 'os') {
      wOsi++;
      assert.equal(m.lustro, null); assert.equal(m.para, null);
      assert.ok(tenSamWielokat(m.obrys, lustroY(m.obrys)), `${m.id}: masa w osi niesymetryczna`);
      blisko(m.gora[1], 0, 1e-12, `${m.id}: wierzch masy w osi pochylony w poprzek`);
      continue;
    }
    const p = poId.get(m.para);
    assert.ok(p, `${m.id}: brak pary ${m.para}`);
    assert.equal(p.para, m.id);
    if (m.strona === 'P') {
      pary++;
      assert.equal(m.id, m.lustro + '-p'); assert.equal(m.lustro, p.id); assert.equal(p.lustro, null); assert.equal(p.strona, 'L');
      assert.ok(tenSamWielokat(m.obrys, lustroY(p.obrys)), `${m.id}: obrys nie jest lustrem ${p.id}`);
      blisko(m.zDol, p.zDol, 0, `${m.id}: spód`);
      assert.deepEqual(m.gora.map((v, i) => (i === 1 ? -v : v) + 0), p.gora.map((v) => v + 0), `${m.id}: płaszczyzna wierzchu`);
      blisko(m.objetosc, p.objetosc, 1e-6, `${m.id}: objętość`);
      for (const q of m.obrys) assert.ok(q[1] <= 1e-9, `${m.id}: prawa burta ma punkt po lewej`);
      for (const q of p.obrys) assert.ok(q[1] >= -1e-9, `${p.id}: lewa burta ma punkt po prawej`);
    }
  }
  assert.equal(pary * 2 + wOsi, masy.length);
});

test('wysokości idą z poziomów specyfikacji, rzut z L i W (tabela w ułamkach)', () => {
  const poz = poziomySpec(spec);
  blisko(poId.get('cwiartka').zGora, poz.z(1), 1e-9, 'pokład pancerza');
  blisko(poId.get('row-osi-1').zGora, poz.zDno, 1e-9, 'dno rowu');
  blisko(poId.get('blok-rufy').zDol, spec.zKil, 1e-9, 'kil');
  blisko(poId.get('zab-czolo').zDol, spec.zKil + TABELA_PANCERNIKA_TN.spody.burta * spec.H, 1e-9, 'spód zębów dziobu');
  blisko(poId.get('skrzydlo').zDol, spec.zKil + TABELA_PANCERNIKA_TN.spody.skrzydlo * spec.H, 1e-9, 'spód skrzydła');
  blisko(wynik.poziomy.spody.burta, poId.get('zab-czolo').zDol, 0, 'poziomy.spody');
  // okręt jest płaski: kadłub 0,12 L, szczyt wieży ~0,19 L nad kilem
  const szczyt = Math.max(...masy.map((m) => m.zGora));
  const wys = (szczyt - spec.zKil) / spec.L;
  assert.ok(wys > 0.17 && wys < 0.21, `wysokość okrętu ${wys.toFixed(3)} L`);
  // rzut mieści się w L × W i sięga blisko jego brzegów
  let x0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of masy) for (const p of m.obrys) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  assert.ok(x0 >= -spec.L / 2 && x1 <= spec.L / 2 && y1 <= spec.W / 2, 'rzut wychodzi poza L × W');
  assert.ok(x1 > 0.49 * spec.L && y1 > 0.48 * spec.W, 'rzut nie sięga dziobu albo burty');
  // inna specyfikacja: rzut skaluje się z L i W, wysokości z H i stopni
  const wiekszy = masyPancernika({ L: spec.L * 2, W: spec.W * 1.5, H: spec.H * 2, stopien: spec.stopien * 2, glebokoscRowu: spec.glebokoscRowu * 2 });
  assert.deepEqual(wiekszy.uwagi, []);
  for (let i = 0; i < masy.length; i++) {
    const a = masy[i], b = wiekszy.masy[i];
    assert.equal(a.id, b.id);
    for (let k = 0; k < a.obrys.length; k++) {
      blisko(b.obrys[k][0], a.obrys[k][0] * 2, 1e-9, `${a.id}: X × 2`);
      blisko(b.obrys[k][1], a.obrys[k][1] * 1.5, 1e-9, `${a.id}: Y × 1,5`);
    }
    blisko(b.zDol, a.zDol * 2, 1e-9, `${a.id}: spód × 2`);
    if (!a.polac) blisko(b.zGora, a.zGora * 2, 1e-9, `${a.id}: wierzch × 2`);
  }
});

test('determinizm: ta sama specyfikacja = te same dane (masy, gniazda, makieta)', () => {
  const a = masyPancernika(), b = masyPancernika();
  const bezFunkcji = (x) => JSON.stringify(x);
  assert.equal(bezFunkcji(a.masy), bezFunkcji(b.masy));
  assert.equal(bezFunkcji(gniazdaPancernika(a.spec, a.masy)), bezFunkcji(gniazdaPancernika(b.spec, b.masy)));
  assert.equal(bezFunkcji(masyZTabeli(TABELA_PANCERNIKA_TN, SPEC_DOMYSLNY).masy), bezFunkcji(a.masy));
  const o1 = zbudujOkret(), o2 = zbudujOkret();
  assert.equal(o1.czesci.length, o2.czesci.length);
  for (let i = 0; i < o1.czesci.length; i++) {
    for (const k of ['pos', 'nor', 'idx', 'dane', 'dane2']) assert.deepEqual(o1.czesci[i][k], o2.czesci[i][k], `część ${i}: ${k}`);
  }
});

test('gniazda: komplet systemów, każde w rzucie i w bryle swojej masy (dysze — kotwicą na jej ścianie)', () => {
  const { gniazda, uwagi } = gniazdaPancernika(spec, masy);
  assert.deepEqual(uwagi, [], 'uwagi gniazd');
  assert.equal(new Set(gniazda.map((g) => g.id)).size, gniazda.length, 'powtórzone id gniazd');
  const st = statystykaGniazd(gniazda);
  // dane gry: 13 gniazd głównych + działo w osi, 14 pomocniczych, 4 rakietowe, 4 silniki MAIN, 4 dysze boczne
  assert.equal(st.reaktor, 1); assert.equal(st.mostek, 1); assert.equal(st.zbiornik, 1); assert.equal(st.ladownia, 1);
  assert.equal(st.main, 4); assert.equal(st.bron, 14); assert.equal(st.pd, 14); assert.equal(st.rakiety, 4);
  assert.equal(st.tarcza, 2); assert.equal(st.kwatery, 2);
  assert.ok(st.manewr >= 12, `dysze manewrowe ${st.manewr}`);
  const kier = gniazda.filter((g) => g.typ === 'manewr').map((g) => g.kier.join(','));
  for (const k of ['0,1,0', '0,-1,0', '0,0,1', '0,0,-1', '1,0,0']) assert.ok(kier.includes(k), `brak dyszy manewrowej w kierunku ${k}`);
  for (const g of gniazda) {
    assert.ok(TYPY_GNIAZD.includes(g.typ), `${g.id}: typ ${g.typ}`);
    const m = poId.get(g.masa);
    assert.ok(m, `${g.id}: nieznana masa ${g.masa}`);
    const px = g.kotwica ? g.kotwica[0] : g.x, py = g.kotwica ? g.kotwica[1] : g.y;
    assert.ok(wRzucieMasy(m, px, py, 1e-6), `${g.id}: poza rzutem masy ${m.id}`);
    const zG = wysokoscGory(m, px, py);
    assert.ok(g.z >= m.zDol - 1e-6 && g.z <= zG + 1e-6, `${g.id}: z ${g.z} poza bryłą ${m.id} (${m.zDol} … ${zG})`);
    blisko(Math.hypot(g.kier[0], g.kier[1], g.kier[2]), 1, 1e-9, `${g.id}: kierunek`);
    if (g.kotwica) {
      // kotwica leży na ścianie masy, a wylot dyszy — od niej w kierunku wylotu
      assert.ok(g.odKrawedzi < 1e-6, `${g.id}: kotwica ${g.odKrawedzi} j. od ściany`);
      const d = (g.x - g.kotwica[0]) * g.kier[0] + (g.y - g.kotwica[1]) * g.kier[1];
      assert.ok(d > -2, `${g.id}: wylot dyszy ${(-d).toFixed(2)} j. w głębi kadłuba`);
    }
    if (g.typ === 'bron' && !g.rodzaj || g.typ === 'pd' || g.typ === 'rakiety' || g.typ === 'tarcza') {
      blisko(g.z, zG, 1e-9, `${g.id}: stoi na wierzchu masy`);
      assert.ok(g.kier[2] === 1, `${g.id}: wieża patrzy w górę`);
    }
    if (g.lustro) {
      const w = gniazda.find((q) => q.id === g.lustro);
      if (w) { blisko(g.x, w.x, 1e-9, g.id); blisko(g.y, -w.y, 1e-9, g.id); blisko(g.z, w.z, 1e-9, g.id); }
    }
  }
  // skala: gniazda jadą ze specyfikacją
  const duzy = masyPancernika({ L: spec.L * 2, W: spec.W * 2, H: spec.H * 2, stopien: spec.stopien * 2, glebokoscRowu: spec.glebokoscRowu * 2 });
  const gd = gniazdaPancernika(duzy.spec, duzy.masy);
  assert.deepEqual(gd.uwagi, []);
  blisko(gd.gniazda[0].x, gniazda[0].x * 2, 1e-9, 'skala gniazd');
});

test('pomocniki: odsunięcie z zachowaniem wierzchołków, podział ściany', () => {
  const kw = [[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]];            // z wierzchołkiem współliniowym
  const o = odsunZachowujac(kw, 1);
  assert.equal(o.length, kw.length);
  assert.deepEqual(o.map((p) => p.map((v) => Math.round(v * 1e9) / 1e9)), [[1, 1], [5, 1], [9, 1], [9, 9], [1, 9]]);
  // ściana 10 × (0…8) przy sąsiedzie o spodzie 2 i wierzchu 5: styk 3, nad 3, pod 2
  const cz = podzielSciane([0, 0], [10, 0], 0, [0, 0, 1, 8], { zDol: 2, gora: [0, 0, 1, 5] });
  blisko(poleWielokata(cz.cala), 80, 1e-9, 'cała'); blisko(poleWielokata(cz.styk), 30, 1e-9, 'styk');
  blisko(poleWielokata(cz.nad), 30, 1e-9, 'nad'); blisko(poleWielokata(cz.pod), 20, 1e-9, 'pod');
  // sąsiad wyższy: brak części nad
  const cz2 = podzielSciane([0, 0], [10, 0], 0, [0, 0, 1, 8], { zDol: 0, gora: [0, 0, 1, 12] });
  assert.equal(cz2.nad, null); assert.equal(cz2.pod, null); blisko(poleWielokata(cz2.styk), 80, 1e-9, 'styk pełny');
});

test('makieta pomiarowa: tylko warstwa szkielet, materiały z kontraktu, semantyka z masami i gniazdami', () => {
  const o = zbudujOkret();
  assert.equal(o.spec.klucz, 'masy');
  assert.ok(o.czesci.length >= 2);
  for (const c of o.czesci) {
    assert.equal(c.warstwa, 'szkielet', 'makieta rysuje tylko w warstwie szkielet (bez bryły-wypełniacza „rdzen”)');
    assert.ok(MATERIALY[c.material], `materiał ${c.material}`);
    for (const v of c.pos) assert.ok(Number.isFinite(v));
  }
  assert.ok(o.czesci.some((c) => c.material === 'pancerz') && o.czesci.some((c) => c.material === 'maszynownia'));
  assert.ok(liczTrojkaty(o.czesci) > 2000 && liczTrojkaty(o.czesci) < 200000, `trójkąty ${liczTrojkaty(o.czesci)}`);
  assert.equal(o.semantyka.masy.length, masy.length);
  assert.ok(o.semantyka.gniazda.length > 40);
  assert.deepEqual(o.semantyka.uwagi, []);
  // szczelina: bryły makiety leżą wewnątrz mas, pudło okrętu mieści się w rzucie L × W
  assert.ok(o.bounds.min[0] >= -o.spec.L / 2 && o.bounds.max[0] <= o.spec.L / 2);
  assert.ok(o.bounds.max[1] <= o.spec.W / 2 && o.bounds.min[1] >= -o.spec.W / 2);
  blisko(o.bounds.min[2], o.spec.zKil, 1e-3, 'spód makiety = kil');
  // normalizacja specyfikacji nie zmienia wyniku
  assert.equal(JSON.stringify(zbudujOkret(normalizujSpec({ klucz: 'masy' })).bounds), JSON.stringify(o.bounds));
});

// ───────────────────────────────────────────── klasy błędów znalezione w przeglądzie etapu

test('pod szkielet: w jednym punkcie rzutu wierzchy sąsiadów są RÓWNE albo różnią się o co najmniej 2 j.', () => {
  // Błąd klasy „rampa kończy się 0,9 j. nad stopniem skrzydła”: dwa pasy górne szkieletu wypadałyby prawie w jednym
  // miejscu (belka ma 6–9 j.) — ani wspólny węzeł, ani stopień. To samo dla spodów.
  let rowne = 0;
  for (const m of masy) {
    if (m.na) continue;
    const n = m.obrys.length;
    for (let i = 0; i < n; i++) {
      const s = m.sciany[2 + i];
      if (!s.sasiedzi.length) continue;
      const q = poId.get(s.sasiedzi[0]);
      for (const p of [m.obrys[i], m.obrys[(i + 1) % n]]) {
        const d = Math.abs(wysokoscGory(m, p[0], p[1]) - wysokoscGory(q, p[0], p[1]));
        assert.ok(d < 1e-6 || d >= 2, `${m.id} i ${q.id} w punkcie (${p[0].toFixed(1)}, ${p[1].toFixed(1)}): wierzchy różnią się o ${d.toFixed(4)} j.`);
        if (d < 1e-6) rowne++;
      }
      const dd = Math.abs(m.zDol - q.zDol);
      assert.ok(dd < 1e-9 || dd >= 2, `${m.id} i ${q.id}: spody różnią się o ${dd.toFixed(4)} j.`);
      // żadna część ściany (styk, nad, pod) nie jest paskiem niższym niż 2 j. na całej długości
      for (const o of s.odsloniete.concat(s.styk)) {
        let z0 = Infinity, z1 = -Infinity;
        for (const p of o.wielokat) { z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
        assert.ok(z1 - z0 >= 2, `${m.id} → ${q.id}: część ściany „${o.strona || 'styk'}” ma ${(z1 - z0).toFixed(3)} j. wysokości (drzazga)`);
      }
    }
  }
  assert.ok(rowne > 40, `wspólnych węzłów górnych ${rowne}`);
});

test('połać kończy się na stałej wysokości: krawędź, ku której opada, jest równoległa do zawiasu', () => {
  // Błąd klasy „połać zęba u nasady”: jedna połać z zawiasem równoległym do skośnej krawędzi zęba obejmowała też odcinek
  // krawędzi równoległy do osi — załamanie leżało do 13,7 j. od załamania widocznego na wzorcu, a okap opadał wzdłuż burty.
  for (const m of masy) {
    if (!m.polac) continue;
    const n = m.obrys.length;
    const h0 = m.polac.zawias[0], h1 = m.polac.zawias[1];
    const hx = h1[0] - h0[0], hy = h1[1] - h0[1], hl = Math.hypot(hx, hy);
    for (let i = 0; i < n; i++) {
      const a = m.obrys[i], b = m.obrys[(i + 1) % n];
      const ex = b[0] - a[0], ey = b[1] - a[1], dl = Math.hypot(ex, ey);
      const s = m.sciany[2 + i];
      const wDol = s.n[0] * m.polac.kier[0] + s.n[1] * m.polac.kier[1];     // 1 = ściana patrzy dokładnie w stronę spadku
      if (dl < 15 || wDol < 0.8) continue;
      const sinus = Math.abs(ex * hy - ey * hx) / (dl * hl);
      assert.ok(sinus < Math.sin(3 * Math.PI / 180), `${m.id}: krawędź ${i} (${dl.toFixed(1)} j.) odchylona od zawiasu o ${(Math.asin(Math.min(1, sinus)) * 180 / Math.PI).toFixed(1)}°`);
    }
  }
  // załamanie połaci zęba u nasady biegnie równolegle do osi, a krawędź naroża dachu jest wspólna dla czterech mas
  const rufa = poId.get('zab-polac-rufa'), glowna = poId.get('zab-polac'), nasada = poId.get('zab-nasada'), grzbiet = poId.get('zab-grzbiet');
  blisko(rufa.gora[0], 0, 1e-9, 'połać u nasady zęba opada wprost ku burcie');
  assert.ok(rufa.gora[1] > 0.5 && glowna.gora[0] > 0.2 && glowna.gora[1] > 0.5, 'połać główna opada ku burcie i dziobowi');
  const wspolne = rufa.obrys.filter((p) => glowna.obrys.some((q) => q[0] === p[0] && q[1] === p[1]));
  assert.equal(wspolne.length, 2, 'połacie zęba mają wspólną krawędź naroża');
  for (const p of wspolne) blisko(wysokoscGory(rufa, p[0], p[1]), wysokoscGory(glowna, p[0], p[1]), 1e-9, 'połacie zgodne na krawędzi naroża');
  const naroze = rufa.obrys.find((p) => [glowna, nasada, grzbiet].every((q) => q.obrys.some((r) => r[0] === p[0] && r[1] === p[1])));
  assert.ok(naroze, 'cztery masy zęba mają wspólny punkt naroża dachu');
  for (const q of [glowna, nasada, grzbiet]) blisko(wysokoscGory(q, naroze[0], naroze[1]), wysokoscGory(rufa, naroze[0], naroze[1]), 1e-9, `naroże dachu: ${q.id}`);
});

test('wysokości według wzorów: płyta dziobu stopień nad pokładem, dach nadbudówki jedną połacią, blok rufowy z narożem', () => {
  const poz = poziomySpec(spec);
  // nasada dziobu i płyta-klin: JEDEN stopień nad pokładem pasa (trzy obrazy-wzory), klin nad grzbietem zęba
  blisko(poId.get('nasada-dziobu').zGora - poId.get('pas-wewn').zGora, poz.krok, 1e-9, 'nasada dziobu nad pasem');
  blisko(poId.get('zab-klin').zGora, poId.get('nasada-dziobu').zGora, 1e-9, 'klin = nasada');
  const klin = poId.get('zab-klin'), grzbiet = poId.get('zab-grzbiet');
  for (const p of grzbiet.obrys) assert.ok(wysokoscGory(grzbiet, p[0], p[1]) < klin.zGora - 2, 'grzbiet zęba leży pod płytą-klinem');
  // dach boku nadbudówki: oba pasy na jednej płaszczyźnie, od stopnia nad pokładem do grzbietu
  const skos = poId.get('nadb-skos'), bok = poId.get('nadb-bok');
  for (let k = 0; k < 4; k++) blisko(skos.gora[k], bok.gora[k], 1e-12, 'nadb-skos i nadb-bok: ta sama płaszczyzna');
  blisko(skos.zGoraMin - poId.get('cwiartka-wewn').zGora, poz.krok, 1e-9, 'ściana nadbudówki nad ćwiartką');
  assert.ok(bok.zGora < poId.get('nadb-grzbiet').zGora - 2 && bok.zGora > poId.get('nadb-grzbiet').zGora - poz.krok, 'próg grzbietu nad dachem boku');
  assert.ok(bok.polac.kat > 12 && bok.polac.kat < 30, `kąt dachu nadbudówki ${bok.polac.kat}`);
  // blok rufowy: płaski wierzch, skos ku burcie i połać ku pawęży spotykają się na krawędzi naroża
  const bs = poId.get('blok-rufy-skos'), br = poId.get('blok-rufy-rufa');
  const wsp = bs.obrys.filter((p) => br.obrys.some((q) => q[0] === p[0] && q[1] === p[1]));
  assert.equal(wsp.length, 2, 'skos i połać rufowa bloku mają wspólną krawędź');
  for (const p of wsp) blisko(wysokoscGory(bs, p[0], p[1]), wysokoscGory(br, p[0], p[1]), 1e-9, 'naroże bloku rufowego');
  assert.ok(br.gora[0] < -0.3 && Math.abs(br.gora[1]) < 1e-12, 'połać rufowa bloku opada ku pawęży');
  // burty: ściana pod krawędzią płyty skrzydła to około połowy burty rufowej, ściana zęba — około jednej trzeciej
  const scianaZewn = (id) => {
    const m = poId.get(id);
    let naj = 0;
    for (const s of m.sciany) {
      // ściana zewnętrzna pod okapem połaci: patrzy w stronę spadku
      if (s.rodzaj !== 'bok' || s.sasiedzi.length || s.n[0] * m.polac.kier[0] + s.n[1] * m.polac.kier[1] < 0.95) continue;
      let z0 = Infinity, z1 = -Infinity;
      for (const p of s.wielokat) { z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
      naj = Math.max(naj, z1 - z0);
    }
    assert.ok(naj > 0, `${id}: brak ściany zewnętrznej pod okapem`);
    return naj;
  };
  const rufa = scianaZewn('cwiartka-polac'), skrz = scianaZewn('skrzydlo-polac'), zab = scianaZewn('zab-polac');
  assert.ok(skrz / rufa > 0.42 && skrz / rufa < 0.65, `ściana skrzydła / burta rufowa = ${(skrz / rufa).toFixed(2)}`);
  assert.ok(zab / rufa > 0.25 && zab / rufa < 0.42, `ściana zęba / burta rufowa = ${(zab / rufa).toFixed(2)}`);
  assert.ok(poId.get('skrzydlo').zDol < poId.get('zab-czolo').zDol, 'spód skrzydła leży niżej niż spód zęba');
});

test('budowniczy tabeli: spody nazwane, połać „spadekDo.jak” zgodna na wspólnej krawędzi, błędy tabeli zgłaszane', () => {
  // dwie połacie nad kwadratem 100 × 100 px przeciętym przekątną naroża: pierwsza opada ku +x, druga ku −y (ekranu)
  const tabela = (zmiany = {}) => ({
    klucz: 'proba', wzorzec: { plik: '', szer: 400, wys: 400, srodekX: 200, osY: 200 }, spody: { plytki: 0.5 },
    masy: [
      { id: 'a', rola: 'kadlub', dol: 'plytki', gora: { p: 2, zawias: [[100, 40], [100, 140]], kat: 8 },
        obrys: [[100, 40], [200, 40], [100, 140]], opis: 'połać pierwsza (wzorzec wysokości)' },
      { id: 'b', rola: 'kadlub', dol: 'kil', gora: { p: 2, zawias: [[100, 140], [200, 140]], spadekDo: { punkt: [200, 40], jak: 'a' } },
        obrys: [[100, 140], [200, 40], [200, 140]], opis: 'połać druga: nad punktem naroża jak pierwsza', ...zmiany },
    ],
  });
  const w = masyZTabeli(tabela(), { L: 400, W: 400 });
  assert.deepEqual(w.uwagi, []);
  const po = new Map(w.masy.map((m) => [m.id, m]));
  blisko(po.get('a').zDol, w.spec.zKil + 0.5 * w.spec.H, 1e-9, 'spód nazwany');
  blisko(w.poziomy.spody.plytki, po.get('a').zDol, 0, 'poziomy.spody');
  for (const id of ['a', 'a-p']) {
    const a = po.get(id), b = po.get(id === 'a' ? 'b' : 'b-p');
    const wsp = a.obrys.filter((p) => b.obrys.some((q) => q[0] === p[0] && q[1] === p[1]));
    assert.equal(wsp.length, 2, 'wspólna przekątna');
    for (const p of wsp) blisko(wysokoscGory(a, p[0], p[1]), wysokoscGory(b, p[0], p[1]), 1e-9, `${id}: połacie zgodne na przekątnej`);
    // i w jej środku (płaszczyzny przecinają się wzdłuż całej krawędzi)
    const sx = (wsp[0][0] + wsp[1][0]) / 2, sy = (wsp[0][1] + wsp[1][1]) / 2;
    blisko(wysokoscGory(a, sx, sy), wysokoscGory(b, sx, sy), 1e-9, `${id}: środek przekątnej`);
    const sc = a.sciany.find((s) => s.rodzaj === 'bok' && s.sasiedzi[0] === b.id);
    assert.ok(!sc.odsloniete.some((o) => o.strona === 'nad'), 'na wspólnej krawędzi nie ma stopnia');
  }
  assert.throws(() => masyZTabeli(tabela({ gora: { p: 2, zawias: [[100, 140], [200, 140]], spadekDo: { punkt: [200, 40], jak: 'nie-ma' } } }), { L: 400, W: 400 }), /nie ma wcześniej/);
  assert.throws(() => masyZTabeli(tabela({ dol: 'nieznany' }), { L: 400, W: 400 }), /nieznany spód/);
  assert.throws(() => masyZTabeli({ ...tabela(), spody: { kil: 0.2 } }, { L: 400, W: 400 }), /spód nazwany/);
});
