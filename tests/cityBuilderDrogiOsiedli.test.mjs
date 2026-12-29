// City builder — DROGI OSIEDLI: szkielet i układ (`osiedleUklad.js`), sieć dla aut i pieszych (`drogiOsiedli.js`), przeszkody wypełnień
// (`osiedleGrunt.js`). Sprawdza trzy miasta próbne agentów na wszystkich poziomach: każdy budynek ma dojazd i dojście, a drogi nie
// przechodzą przez budynki.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { szkieletOsiedla, zabudujOsiedle } from '../src/game/cityBuilder/osiedleUklad.js';
import { siecOsiedla, drogiOsiedla, sasiedztwoOsiedli, dopisekDrog, wersjaDrog } from '../src/game/cityBuilder/drogiOsiedli.js';
import { przeszkodyDrog, naOdcinku, brylyOsiedla } from '../src/game/cityBuilder/osiedleGrunt.js';
import { Zajete, Teren, prostokat4, rzutBudynku, rozdzielone, punktProgu } from '../src/game/cityBuilder/osiedleGeometria.js';
import { polSzerokosci, ZABUDOWA_DOMYSLNA, KATALOG_BUDOWY } from '../src/game/cityBuilder/katalogBudowy.js';
import { zabudujStrefeBudowy } from '../src/game/cityBuilder/zabudowaBudowy.js';
import { pojemnoscBudynku } from '../src/game/cityBuilder/gospodarkaLiczby.js';
import { utworzMiasto, wczytajMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';
import { dopasujBudowle, rogiBudowli } from '../src/game/cityBuilder/budowleBudowy.js';
import { POSTOJ_CIEZAROWKI, WJAZDY_FABRYK, wjazdFabryki } from '../src/game/cityBuilder/wjazdyFabryk.js';
import { siatkaStrefy } from '../src/game/cityBuilder/osiedleSiatka.js';
import { GLEBOKIE_PRZEMYSLU_TN } from '../src/game/cityBuilder/katalogBudowy.js';

const MIASTA = Object.fromEntries(['male', 'srednie', 'duze'].map((n) => [n, JSON.parse(fs.readFileSync(new URL(`../dema/agenci-miasta/miasta/${n}.json`, import.meta.url), 'utf8'))]));
/** Kwartał między dwiema ulicami i zakrętem, w całości w strefie `typ` (`dl` oczek długości). */
function kwartal(typ, dl, ziarno = 417, zabudowa = ZABUDOWA_DOMYSLNA) {
  const O = 26, m = utworzMiasto({ ziarno, zabudowa }), rob = (p) => { const r = wykonaj(m, p); assert.ok(r.ok || /mają już ten typ/.test(r.blad), `${JSON.stringify(p)}: ${r.blad}`); };
  for (const [a, b, c, d] of [[7, 0, 7 + dl, 0], [7 + dl, 0, 7 + dl, 13], [7 + dl, 13, 7, 13]]) rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[a * O, b * O], [c * O, d * O]] });
  for (const y of [3, 10]) rob({ typ: 'wylej', strefa: typ, x: (7 + dl / 2) * O, y: y * O });
  return m.stan;
}
/** Strefy miasta tak, jak układa je gra: z polami sąsiedztwa (skrzyżowania, przejazdy, kształt bez resztek). */
const zSasiedztwem = (st, o) => { const pola = sasiedztwoOsiedli(st, st.strefy, o); return st.strefy.map((s) => ({ ...s, ...(pola.get(s.klucz) || {}) })); };
const STREFY = Object.fromEntries(Object.entries(MIASTA).map(([n, st]) => [n, zSasiedztwem(st)]));
const uklad = (st, s, lv) => zabudujOsiedle(s, lv, { ziarno: st.ziarno, styl: st.zabudowa?.[s.typ] || null }).map((b, i) => ({ id: `${s.klucz}/p${lv}/${i}`, ...b }));
/** Kwadraciki jezdni wzdłuż odcinka co 3 m. */
function* jezdnia(o, zapas = 0) {
  for (let i = 1; i < o.pkt.length; i++) {
    const [ax, ay] = o.pkt[i - 1], [bx, by] = o.pkt[i], l = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2), n = Math.max(1, Math.ceil(l / 30));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; yield prostokat4(ax + (bx - ax) * t, ay + (by - ay) * t, Math.atan2(by - ay, bx - ax), l / n, o.szer - zapas); }
  }
}

// miasta jak w grze, a `srednie` także z samych rekordów stref, bez pól sąsiedztwa (tak woła układ strona agentów)
const PROBY = Object.entries(MIASTA).flatMap(([nazwa, st]) => [1, 2, 3, 4].map((lv) => [nazwa, st, STREFY[nazwa], lv])).concat([1, 4].map((lv) => ['srednie bez sąsiedztwa', MIASTA.srednie, MIASTA.srednie.strefy, lv]));
for (const [nazwa, st, strefy, lv] of PROBY) {
  test(`${nazwa}, poziom ${lv}: każdy budynek ma dojazd i dojście, drogi omijają budynki`, () => {
    let razem = 0;
    for (const s of strefy) {
      const bud = uklad(st, s, lv), D = drogiOsiedla(st, s, bud), opis = `${s.typ} ${s.klucz}`;
      razem += bud.length;
      assert.deepEqual(D.bezDojazdu, [], opis);
      // budynki w strefie i bez nakładania
      const T = new Teren(s), Z = new Zajete();
      for (const b of bud) for (const q of rzutBudynku(b)) {
        const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2;
        for (const [x, y] of q) { const l = 0.35 / Math.hypot(cx - x, cy - y); assert.ok(T.w(x + (cx - x) * l, y + (cy - y) * l), `${opis}: ${b.id} wystaje poza strefę`); }
        assert.ok(T.odChodnika(...q[0]) > -0.6, `${opis}: budynek na ulicy`); const w = Z.trafia(q, -0.12, (k) => k === b); assert.ok(!w, `${opis}: ${b.id} zachodzi na ${w?.kto.id}`); Z.dodaj(q, b);
      }
      // wjazdy leżą na zewnętrznej krawędzi chodnika prawdziwej ulicy, po właściwej stronie
      for (const w of D.wjazdy) {
        const k = st.krawedzie[w.e], A = st.wezly[k.a], B = st.wezly[k.b], [x, y] = D.wezly[w.wezel], px = A.x + (B.x - A.x) * w.t, py = A.y + (B.y - A.y) * w.t;
        assert.ok(w.t >= 0 && w.t <= 1);
        assert.ok(Math.abs(Math.hypot(x - px, y - py) - polSzerokosci(k.klasa)) < 1.2, `${opis}: wjazd ${Math.hypot(x - px, y - py)} m od osi`);
        assert.equal(w.lewa, (B.x - A.x) * (y - A.y) - (B.y - A.y) * (x - A.x) > 0);
        // droga osiedla nie wychodzi na zakręcie ulicy: auto zawracałoby prawie w miejscu
        if (w.rodzaj === 'droga' && D.odcinki.some((o) => (o.a === w.wezel || o.b === w.wezel) && o.klasa !== 'podjazd')) assert.ok(T.prostaUlica(x, y), `${opis}: wjazd na zakręcie ${Math.round(x)}, ${Math.round(y)}`);
      }
      // jezdnia, chodnik i ścieżki poza budynkami, końce odcinków w węzłach
      for (const o of D.odcinki) {
        assert.deepEqual(o.pkt[0], D.wezly[o.a]); assert.deepEqual(o.pkt[o.pkt.length - 1], D.wezly[o.b]);
        assert.ok(o.dl > 0 && o.szer > 0 && (o.rodzaj === 'droga' || o.rodzaj === 'sciezka') && o.jedno === false);
        if (o.klasa === 'podjazd' || o.klasa === 'prog') continue;
        for (const q of jezdnia(o, 0.1)) { const w = Z.trafia(q, 0); assert.ok(!w, `${opis}: droga ${o.klasa} przez budynek ${w?.kto.id}`); }
      }
      // dojście po sieci: od ulicy do odcinka budynku, autem tylko drogami, a na końcu prosto do ściany bez przechodzenia przez sąsiada
      const przy = D.wezly.map(() => []);
      D.odcinki.forEach((o, i) => { przy[o.a].push(i); przy[o.b].push(i); });
      const zasieg = (auto) => { const byl = new Set(), odc = new Set(), stos = D.wjazdy.filter((w) => !auto || w.rodzaj === 'droga').map((w) => w.wezel); for (const v of stos) byl.add(v); while (stos.length) for (const i of przy[stos.pop()]) { const o = D.odcinki[i]; if (auto && o.rodzaj !== 'droga') continue; odc.add(i); for (const v of [o.a, o.b]) if (!byl.has(v)) { byl.add(v); stos.push(v); } } return odc; };
      const autem = zasieg(true), pieszo = zasieg(false);
      for (const b of bud) for (const [co, dokad] of [['auto', autem], ['drzwi', pieszo]]) {
        const m = D.budynki[b.id][co], o = D.odcinki[m.odc];
        assert.ok(dokad.has(m.odc), `${opis}: ${b.id} ${co} poza siecią`);
        assert.ok(m.s >= 0 && m.s <= o.dl + 0.01);
        if (o.klasa === 'podjazd' || o.klasa === 'prog') continue;
        const c = naOdcinku(o, m.s), l = Math.hypot(c[0] - m.x, c[1] - m.y);
        assert.ok(l < 20, `${opis}: ${co} ${l} m od drogi`);
        const w = Z.trafia(prostokat4((c[0] + m.x) / 2, (c[1] + m.y) / 2, Math.atan2(c[1] - m.y, c[0] - m.x), Math.max(0.1, l - 0.5), 1), 0, (k) => k === b);
        assert.ok(!w, `${opis}: ${co} ${b.id} przez ${w?.kto.id}`);
      }
    }
    assert.ok(razem > 200);
  });
}

test('drogi zostają na miejscu, gdy osiedle rośnie', () => {
  const st = MIASTA.srednie, wspolne = (A, B) => { const Z = new Zajete(); for (const o of B) for (const q of jezdnia(o)) Z.dodaj(q); let jest = 0, razem = 0; for (const o of A) for (let u = 1; u < o.dl; u += 4) { const p = naOdcinku(o, u); razem++; if (Z.trafia(prostokat4(p[0], p[1], 0, 0.2, 0.2), 0)) jest++; } return jest / Math.max(1, razem); };
  for (const s of STREFY.srednie) {
    if (s.typ === 'przemyslowa') continue;
    const drogi = (lv) => siecOsiedla(s, uklad(st, s, lv)).odcinki.filter((o) => o.rodzaj === 'droga' && o.klasa !== 'podjazd'), pierwszy = drogi(1), stale = (l, klasy) => l.filter((o) => klasy.includes(o.klasa) || o.klasa === 'wjazd');
    for (const lv of [2, 3, 4]) {
      const D = drogi(lv), opis = `${s.typ} poziom ${lv}`;
      // handel poziomu 3 może mieć centrum, które zajmuje kawałek drogi w głębi. Na poziomie 4 mieszkań drugi rząd wieżowców zajmuje kawałki
      // drogi tylnej, a jeździ się wtedy zaułkiem z poziomu 1: stała jest tam droga główna, a żadna droga nie jest nowa
      const zostalo = wspolne(stale(pierwszy, ['glowna', 'tylna', 'petla']), D);
      if (s.typ !== 'mieszkaniowa' || lv < 4) assert.ok(zostalo > (s.typ === 'handlowa' ? 0.7 : 0.93), `${opis}: zostało ${zostalo.toFixed(2)}`);
      assert.ok(wspolne(pierwszy.filter((o) => o.klasa === 'glowna'), D) > 0.97, `${opis}: droga główna`);
      // żadna droga nie powstaje w nowym miejscu
      assert.ok(wspolne(D, pierwszy) > 0.97, `${opis}: nowe drogi, wspólne ${wspolne(D, pierwszy).toFixed(2)}`);
    }
  }
});

test('ten sam układ i ta sama sieć przy każdym liczeniu; szkielet nie zależy od klucza ani poziomu', () => {
  const st = MIASTA.srednie, nowa = (s, klucz = s.klucz) => ({ ...s, klucz, ksztalt: JSON.parse(JSON.stringify(s.ksztalt)), front: JSON.parse(JSON.stringify(s.front)) });
  for (const s of st.strefy) {
    const a = nowa(s), b = nowa(s), A = uklad(st, a, 3), B = uklad(st, b, 3);
    assert.deepEqual(A, B);
    assert.deepEqual(siecOsiedla(a, A), siecOsiedla({ ...b }, B));
    const linie = (q) => szkieletOsiedla(q).drogi.map((d) => [d.rodzaj, d.L.P]);
    assert.deepEqual(linie(a), linie(nowa(s, 'inny-klucz')));
  }
});

for (const [typ, co] of [['mieszkaniowa', 'm'], ['przemyslowa', 'p'], ['handlowa', 'p'], ['biurowa', 'p']]) {
  test(`strefa ${typ} z drogami: najwyżej o jedną dziesiątą mniej ludzi niż w dawnym układzie i żaden rodzaj budynku nie znika`, () => {
    const bylo = new Set(), jest = new Set(), model = (b) => b.klocek.replace(/^kwartal-\d+$/, 'kwartal');      // osiem wariantów wielkiego centrum
    for (const lv of [1, 2, 3, 4]) {
      let dawniej = 0, teraz = 0;
      for (const [n, st] of Object.entries(MIASTA)) STREFY[n].forEach((s, i) => {
        if (s.typ !== typ) return;
        const styl = st.zabudowa?.[typ] || null, ile = (l, M) => l.reduce((a, b) => { M.add(model(b)); return a + pojemnoscBudynku(typ, b.klocek, b.dl, b.gl)[co]; }, 0);
        dawniej += ile(zabudujStrefeBudowy({ ...st.strefy[i], poziom: lv }, { ziarno: st.ziarno, katalog: KATALOG_BUDOWY, styl }), bylo); teraz += ile(uklad(st, s, lv), jest);
      });
      assert.ok(teraz >= 0.9 * dawniej, `poziom ${lv}: ${teraz} zamiast ${dawniej}`);
    }
    // rzadkie rodzaje: jeszcze trzy osobne kwartały, w tym samym stylu co miasta
    for (const [dl, ziarno] of [[21, 438], [30, 447], [24, 441]]) { const st = kwartal(typ, dl, ziarno, MIASTA.duze.zabudowa); for (const s of zSasiedztwem(st)) for (const lv of [1, 2, 3, 4]) for (const b of uklad(st, s, lv)) jest.add(model(b)); }
    assert.deepEqual([...bylo].filter((k) => !jest.has(k)), [], 'budynki, których nowy układ nigdzie nie stawia');
  });
}

/** Rondo na skrzyżowaniu czterech ulic i strefy we wszystkich ćwiartkach: mieszkania, mieszkania, handel, biura. */
function rondo() {
  const O = 26, m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), rob = (p) => { const r = wykonaj(m, p); assert.ok(r.ok, `${JSON.stringify(p)}: ${r.blad}`); }, X = 27 * O, L = 20 * O;
  for (const [a, b] of [[[7 * O, 0], [X, 0]], [[X, 0], [X + L, 0]], [[X, 0], [X, L]], [[X, 0], [X, -L]]]) rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [a, b] });
  rob({ typ: 'rondo', x: X, y: 0, ksztalt: 'kolo' });
  const r = m.stan.ronda[0];
  [[1, 1, 'mieszkaniowa'], [-1, 1, 'mieszkaniowa'], [-1, -1, 'handlowa'], [1, -1, 'biurowa']].forEach(([sx, sy, strefa]) => { for (const [x, y] of [[X + sx * L * 0.6, sy * 60], [X + sx * 60, sy * L * 0.6], [X + sx * (r.a + 60) * Math.SQRT1_2, sy * (r.a + 60) * Math.SQRT1_2]]) { const q = wykonaj(m, { typ: 'wylej', strefa, x, y }); assert.ok(q.ok || /mają już ten typ/.test(q.blad), q.blad); } });
  return { st: m.stan, r };
}
test('rondo: osiedle obchodzi je dookoła jedną drogą, bez ślepych końców i bez wjazdów z samego ronda', () => {
  const { st, r } = rondo(), strefy = zSasiedztwem(st);
  assert.equal(strefy.length, 4);
  for (const s of strefy) {
    const Sz = szkieletOsiedla(s);
    assert.ok(s.ksztalt.t === 'wielokat', `${s.typ}: w kształcie nie zostały resztki między siatkami ulic`);
    assert.equal(Sz.drogi.filter((d) => d.rodzaj === 'glowna').length, 1, `${s.typ}: jedna droga główna`);
    assert.equal(Sz.zawrotki.length, 0, `${s.typ}: bez ślepych końców`);
    for (const lv of [1, 2, 3, 4]) {
      const bud = uklad(st, s, lv), D = drogiOsiedla(st, s, bud), opis = `${s.typ} poziom ${lv}`, odl = (x, y) => Math.hypot(x - r.x, y - r.y) - r.a - r.pas / 2;
      assert.deepEqual(D.bezDojazdu, [], opis);
      for (const w of D.wjazdy) if (w.rodzaj === 'droga') assert.ok(odl(...D.wezly[w.wezel]) > 60, `${opis}: wjazd ${odl(...D.wezly[w.wezel]).toFixed(0)} m od ronda`);
      // pierwszy rząd stoi przy samym rondzie, a droga główna idzie za nim po łuku
      const przy = bud.filter((b) => { const q = punktProgu(b); return b.rzad === 0 && Math.abs(odl(q[0], q[1])) < 3; });
      assert.ok(przy.reduce((a, b) => a + b.dl, 0) > (s.typ === 'biurowa' ? 50 : 60), `${opis}: przy rondzie ${przy.length} domów`);
      assert.ok(D.odcinki.some((o) => o.klasa === 'glowna' && [0.25, 0.5, 0.75].every((f) => { const q = naOdcinku(o, o.dl * f); return odl(q[0], q[1]) > 25; }) && o.pkt.filter(([x, y]) => Math.abs(odl(x, y) - 31) < 1).length > 5), `${opis}: droga za pierwszym rzędem`);
    }
  }
});
/** Ile bram z ulicy ma w zasięgu każdy budynek, jadąc samymi drogami osiedla. */
function bramy(D, bud) {
  const rod = D.wezly.map((_, k) => k), zn = (k) => { while (rod[k] !== k) k = rod[k]; return k; }, ile = new Map();
  for (const o of D.odcinki) if (o.rodzaj === 'droga') rod[zn(o.a)] = zn(o.b);
  for (const w of D.wjazdy) if (w.rodzaj === 'droga') { const z = zn(w.wezel); ile.set(z, (ile.get(z) || 0) + 1); }
  return bud.map((b) => ile.get(zn(D.odcinki[D.budynki[b.id].auto.odc].a)) || 0);
}
test('dwie bramy do wyboru: droga osiedla łączy sąsiednie wjazdy, a wjazdy naprzeciw siebie tworzą drogę na wylot', () => {
  let dwie = 0, razem = 0;
  for (const [n, st] of Object.entries(MIASTA)) for (const s of STREFY[n]) if (s.typ === 'mieszkaniowa' || s.typ === 'biurowa') for (const lv of [2, 4]) { const bud = uklad(st, s, lv), B = bramy(drogiOsiedla(st, s, bud), bud); razem += B.length; dwie += B.filter((q) => q > 1).length; }
  assert.ok(dwie > 0.97 * razem, `z dwiema bramami ${dwie} z ${razem}`);
  for (const typ of ['mieszkaniowa', 'biurowa']) {
    const st = kwartal(typ, 21), [s] = zSasiedztwem(st).sort((a, b) => b.pole - a.pole), bud = uklad(st, s, 3), D = drogiOsiedla(st, s, bud), gora = D.wjazdy.filter((w) => w.rodzaj === 'droga' && D.wezly[w.wezel][1] > 200).map((w) => D.wezly[w.wezel][0]), dol = D.wjazdy.filter((w) => w.rodzaj === 'droga' && D.wezly[w.wezel][1] < 60).map((w) => D.wezly[w.wezel][0]);
    assert.ok(gora.some((x) => dol.some((y) => Math.abs(x - y) < 0.1)), `${typ}: wjazdy naprzeciw siebie`);
    const naWylot = szkieletOsiedla(s).wjazdy.filter((w) => w.wylot > 150);
    assert.ok(naWylot.length > 0, `${typ}: droga na wylot`);
    // biura mają bramy gęściej niż mieszkania
    const x = gora.sort((a, b) => a - b), naj = Math.max(...x.slice(1).map((v, k) => v - x[k]));
    assert.ok(naj <= (typ === 'biurowa' ? 142 : 244), `${typ}: odstęp bram ${naj}`);
  }
});
test('nowe biura (51,7×25,7, 25,7×25,7 i 51,7×51,7 m) mieszczą się w każdym rzędzie i mają dojazd', () => {
  const pz = (klocek, dl) => ({ klocek, klasa: 'd', dl, gl: 25.7, yF: -12.85, xMin: -dl / 2, xMax: dl / 2, h: 14 }), program = { lista: [pz('tn-bp-52x26', 51.7), pz('tn-bt-26', 25.7)], przod: { d: 1 }, reszta: { d: 1 }, bloki: [{ klocek: 'tn-bk-52', dl: 51.7, gl: 51.7, waga: 1, pokrycie: 51.7 }] };
  const st = kwartal('biurowa', 21), [s] = zSasiedztwem(st).sort((a, b) => b.pole - a.pole), bud = zabudujOsiedle(s, 1, { ziarno: st.ziarno, katalog: { ...KATALOG_BUDOWY, programOsiedla: () => program } }).map((b, i) => ({ id: `${i}`, ...b })), rzedy = new Set(bud.map((b) => `${b.klocek}|${b.rzad}`));
  assert.deepEqual(drogiOsiedla(st, s, bud).bezDojazdu, []);
  for (const k of ['tn-bp-52x26|0', 'tn-bt-26|0', 'tn-bk-52|1', 'tn-bp-52x26|3', 'tn-bp-52x26|4', 'tn-bt-26|4']) assert.ok(rzedy.has(k), `brak ${k}`);
  assert.ok(bud.reduce((a, b) => a + b.dl * b.gl, 0) > 0.55 * s.pole);
});
test('resztka między siatkami ulic należy do strefy; pole bez malowania, budowla i mała dziura z komórką zostają dziurą', () => {
  const { st } = rondo(), ile = (k) => (k.t === 'roznica' ? k.b.length : 0), dziur = (S) => S.reduce((a, s) => a + ile(s.ksztalt), 0), przed = dziur(st.strefy);
  assert.ok(przed >= 12, `dziur ${przed}`);
  assert.equal(dziur(zSasiedztwem(st)), 0);
  assert.equal(dziur(zSasiedztwem(st, { komorka: () => true })), przed, 'komórka w dziurze: gracz może ją jeszcze pomalować');
  const s = st.strefy.find((q) => ile(q.ksztalt)), d = s.ksztalt.b[0].p, x = d.reduce((a, q) => a + q[0], 0) / d.length, y = d.reduce((a, q) => a + q[1], 0) / d.length;
  assert.equal(dziur(zSasiedztwem({ ...st, cytadela: { x, y, bok: 6 } })), 1, 'budowla w dziurze');
  // ten sam kształt daje ten sam obiekt: szkielet nie liczy się od nowa przy każdym poleceniu
  assert.equal(zSasiedztwem(st)[0].ksztalt, zSasiedztwem(st)[0].ksztalt);
});
test('park przy osiedlu: domy i drogi nie wchodzą na jego działkę', () => {
  const m = wczytajMiasto(JSON.stringify(MIASTA.duze)), O = 26;
  let ile = 0;
  for (let x = -60 * O; x < 100 * O && ile < 12; x += 5 * O) for (const y of [-17 * O, -13 * O, 13 * O, 17 * O]) { const q = dopasujBudowle(m.stan, 'park-maly', x, y); if (q && ile < 12 && wykonaj(m, { typ: 'budowla', rodzaj: 'park-maly', x: q.x, y: q.y, obrot: q.obrot }).ok) ile++; }
  assert.ok(ile > 5, `parków ${ile}`);
  const P = new Zajete(); for (const b of m.stan.budowle) P.dodaj(rogiBudowli(b), b);
  for (const s of zSasiedztwem(m.stan)) {
    const bud = uklad(m.stan, s, 2), D = drogiOsiedla(m.stan, s, bud);
    for (const b of bud) for (const q of rzutBudynku(b)) { const w = P.trafia(q, -0.02); assert.ok(!w, `${s.typ}: ${b.klocek} na ${w?.kto.rodzaj}`); }
    for (const o of D.odcinki) if (o.rodzaj === 'droga' && o.klasa !== 'podjazd') for (const q of jezdnia(o)) assert.ok(!P.trafia(q, -0.02), `${s.typ}: droga ${o.klasa} przez budowlę`);
    assert.deepEqual(D.bezDojazdu, []);
  }
});
test('podjazd fabryki trafia we wjazd w jej płocie, a tabela wjazdów zgadza się z modelami', () => {
  let wBramie = 0, obok = 0;
  for (const [n, S] of Object.entries(STREFY)) for (const s of S) if (s.typ === 'przemyslowa') for (const lv of [1, 2, 3, 4]) {
    const B = uklad(MIASTA[n], s, lv).map((b, i) => ({ id: `${s.klucz}#${i}`, ...b })), siec = siecOsiedla({ ...s, poziom: lv }, B);
    for (const b of B) {
      const w = wjazdFabryki(b), a = siec.budynki[b.id]?.auto; if (!w) continue;
      assert.ok(a, `${n} poziom ${lv}: ${b.klocek} bez dojazdu`);
      const c = Math.cos(b.obrot), si = Math.sin(b.obrot), x = (a.x - b.x) * c + (a.y - b.y) * si, y = -(a.x - b.x) * si + (a.y - b.y) * c;
      if (Math.abs(x - w.x) < 0.2 && y < 0) { wBramie++; assert.deepEqual([a.szer, a.szerU, a.glab], [w.szer, w.szerU, w.glab]); if (siec.odcinki[a.odc].klasa === 'podjazd') assert.equal(siec.odcinki[a.odc].szer, w.szer); else assert.ok(siec.odcinki[a.odc].szer >= 8, 'droga dla ciężarówek'); } else obok++;
    }
  }
  assert.ok(wBramie > 40 && obok <= wBramie * 0.05, `we wjeździe ${wBramie}, obok ${obok}`);
  // przerwa w płocie od frontu, zmierzona na bryle: tam ma celować podjazd
  for (const m of new Set(Object.values(GLEBOKIE_PRZEMYSLU_TN).flatMap((e) => e.modele))) {
    const b = fs.readFileSync(new URL(`../dema/budynki-miasta/tn2/${m}.glb`, import.meta.url)), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), pr = j.meshes[(j.nodes.find((q) => q.name === 'lod0') || j.nodes[0]).mesh].primitives[0], K = 0.25;
    const dane = (i, T, ile) => { const q = j.accessors[i], v = j.bufferViews[q.bufferView], od = 28 + jl + (v.byteOffset || 0) + (q.byteOffset || 0); return new T(b.buffer.slice(b.byteOffset + od, b.byteOffset + od + q.count * ile * T.BYTES_PER_ELEMENT)); };
    const P = dane(pr.attributes.POSITION, Float32Array, 3), I = dane(pr.indices, { 5125: Uint32Array, 5123: Uint16Array }[j.accessors[pr.indices].componentType], 1), pol = P.reduce((a, v, i) => (i % 3 ? a : Math.max(a, v)), 0), przod = P.reduce((a, v, i) => (i % 3 === 2 ? Math.max(a, v) : a), 0), pelne = new Uint8Array(Math.ceil((2 * pol) / K));
    for (let t = 0; t < I.length; t += 3) { const v = [I[t], I[t + 1], I[t + 2]], X = v.map((i) => P[3 * i]), H = v.map((i) => P[3 * i + 1]), Y = v.map((i) => P[3 * i + 2]); if (Math.max(...Y) < przod - 2.2 || Math.max(...H) < 0.7 || Math.min(...H) > 1.6) continue; pelne.fill(1, Math.max(0, Math.floor((Math.min(...X) + pol) / K)), Math.floor((Math.max(...X) + pol) / K) + 1); }
    const w = WJAZDY_FABRYK[m]; assert.ok(w, `${m}: nowy model fabryki bez wjazdu w tabeli`); const [x, przerwa, glab] = w; let plac = Infinity;
    for (const d of [-przerwa / 2 + 0.4, 0, przerwa / 2 - 0.4]) assert.equal(pelne[Math.floor((x + d + pol) / K)], 0, `${m}: w miejscu wjazdu stoi płot (${x + d})`);
    // wolny plac w pasie 4 m na wprost wjazdu
    for (let t = 0; t < I.length; t += 3) { const v = [I[t], I[t + 1], I[t + 2]], X = v.map((i) => P[3 * i]), H = v.map((i) => P[3 * i + 1]), d = przod - Math.max(...v.map((i) => P[3 * i + 2])); if (d >= 2.2 && Math.max(...H) >= 0.35 && Math.min(...H) <= 4.2 && Math.min(...X) < x + 2 && Math.max(...X) > x - 2) plac = Math.min(plac, d); }
    assert.ok(Math.abs(plac - glab) < 0.3, `${m}: za płotem ${plac.toFixed(1)} m placu, w tabeli ${glab}`);
  }
});

test('przed bramą małej fabryki krawężnik jest wolny, żeby ciężarówka miała gdzie stanąć, a droga dalej ma latarnie', () => {
  let postojow = 0, latarni = 0, drog = 0;
  for (const s of STREFY.srednie) if (s.typ === 'przemyslowa') for (const lv of [1, 3]) {
    const strefa = { ...s, poziom: lv }, B = uklad(MIASTA.srednie, s, lv).map((b, i) => ({ id: `${s.klucz}#${i}`, ...b })), siec = siecOsiedla(strefa, B), propy = siatkaStrefy(MIASTA.srednie, strefa, B, 417).propy;
    latarni += propy.filter((p) => p.rodzina === 'latarnia').length; for (const o of siec.odcinki) if (o.rodzaj === 'droga' && o.klasa !== 'podjazd') drog += o.dl;
    for (const b of B) {
      const w = wjazdFabryki(b), a = siec.budynki[b.id]?.auto; if (!w || !a || w.glab >= POSTOJ_CIEZAROWKI.plac || siec.odcinki[a.odc].klasa === 'podjazd') continue;
      postojow++; const c = Math.cos(b.obrot), si = Math.sin(b.obrot), jezdnia = siec.odcinki[a.odc].szer;
      for (const p of propy) if (['latarnia', 'hydrant', 'donica_uliczna', 'sygnalizator'].includes(p.rodzina)) {
        // układ bramy: wzdłuż frontu i w stronę drogi, do przeciwległego krawężnika
        const u = (p.x - a.x) * c + (p.y - a.y) * si, v = (p.x - a.x) * si - (p.y - a.y) * c;
        assert.ok(!(Math.abs(u) < POSTOJ_CIEZAROWKI.zasieg - 1 && v > 0 && v < 3.3 + jezdnia / 2), `${p.rodzina} ${u.toFixed(1)} m od bramy ${b.klocek}`);
      }
    }
  }
  assert.ok(postojow > 20, `postojów ${postojow}`); assert.ok(latarni > drog / 60, `latarni ${latarni} na ${drog.toFixed(0)} m`);
});

test('klucz strefy niesie wersję układu', () => {
  assert.equal(wersjaDrog(`s1#terranova-nowe${dopisekDrog({ podpis: 'abc' })}`), wersjaDrog(`s1${dopisekDrog(null)}`));
  assert.ok(wersjaDrog(`s1${dopisekDrog(null)}`) > 0);
  assert.equal(wersjaDrog('s1#terranova-nowe'), 0);
});

/** Miasto z ulicą na północ i strefą `tyl` po jej wschodniej stronie, której `rzedy` pierwszych rzędów komórek zajmuje strefa `przod`. */
function zaStrefa(przod, tyl, rzedy) {
  const O = 26, m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), rob = (p) => { const r = wykonaj(m, p); assert.ok(r.ok, `${JSON.stringify(p)}: ${r.blad}`); };
  rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[7 * O, 0], [14 * O, 0]] });
  rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[14 * O, 0], [14 * O, 24 * O]] });
  const x = 14 * O + 13;
  rob({ typ: 'wylej', strefa: tyl, x: x + 90, y: 12 * O });
  rob({ typ: 'prostokat', strefa: przod, x0: x + 13, y0: 1.5 * O, x1: x + O * rzedy - 13, y1: 23.5 * O });
  const pola = sasiedztwoOsiedli(m.stan, m.stan.strefy), strefy = m.stan.strefy.map((s) => ({ ...s, ...(pola.get(s.klucz) || {}) }));
  return { st: m.stan, pola, A: strefy.find((s) => s.typ === przod), B: strefy.find((s) => s.typ === tyl) };
}
for (const [przod, tyl, rzedy, lv] of [['handlowa', 'mieszkaniowa', 1, 1], ['handlowa', 'mieszkaniowa', 1, 3], ['handlowa', 'biurowa', 2, 2], ['mieszkaniowa', 'przemyslowa', 1, 2]]) {
  test(`strefa ${tyl} za strefą ${przod} (${rzedy} rz., poziom ${lv}): własny wjazd z ulicy, a z przodu przerwa w zabudowie`, () => {
    const { st, pola, A, B } = zaStrefa(przod, tyl, rzedy), budA = uklad(st, A, lv), budB = uklad(st, B, lv), DA = drogiOsiedla(st, A, budA), DB = drogiOsiedla(st, B, budB);
    assert.ok(budA.length > 2 && budB.length > 2, `budynki ${budA.length} i ${budB.length}`);
    assert.deepEqual(DA.bezDojazdu, []); assert.deepEqual(DB.bezDojazdu, []);
    assert.ok(DB.wjazdy.some((w) => w.rodzaj === 'droga'), 'strefa z tyłu ma wjazd z ulicy');
    assert.ok(A.przejazdy?.length > 0 && pola.get(A.klucz).podpis && pola.get(B.klucz).podpis);
    const Z = new Zajete(); for (const b of [...budA, ...budB]) for (const q of rzutBudynku(b)) { const w = Z.trafia(q, -0.12, (k) => k === b); assert.ok(!w, `${b.id} zachodzi na ${w?.kto.id}`); Z.dodaj(q, b); }
    for (const D of [DA, DB]) for (const o of D.odcinki) if (o.klasa !== 'podjazd' && o.klasa !== 'prog') for (const q of jezdnia(o, 0.1)) { const w = Z.trafia(q, 0); assert.ok(!w, `droga ${o.klasa} przez ${w?.kto.id}`); }
    // przejazd wycina tylko okolicę drogi: domy dalej niż 110 m zostają na swoich miejscach
    const { przejazdy, ...bez } = A, dawne = new Set(uklad(st, bez, lv).map((b) => `${b.klocek}|${b.x}|${b.y}`)), daleko = budA.filter((b) => przejazdy.every((q) => (q.x - b.x) ** 2 + (q.y - b.y) ** 2 > 110 ** 2));
    if (przod !== 'przemyslowa') for (const b of daleko) assert.ok(dawne.has(`${b.klocek}|${b.x}|${b.y}`), `${b.id} przestawiony bez potrzeby`);
  });
}

test('przeszkody wypełnień leżą na drogach i nie wchodzą na budynki', () => {
  const st = MIASTA.male, s = st.strefy.find((q) => q.typ === 'mieszkaniowa'), bud = uklad(st, s, 1), D = siecOsiedla(s, bud), P = przeszkodyDrog(D, s.klucz), rz = bud.flatMap((b) => rzutBudynku(b));
  assert.ok(P.length > 50);
  for (const p of P) { const q = prostokat4(p.x, p.y, p.obrot, p.rzut[0], p.rzut[1]); for (const r of rz) assert.ok(rozdzielone(q, r, -0.3), 'przeszkoda w budynku'); assert.ok(!p.luk && p.strefa === s.klucz); }
});

test('zbocze: droga osiedla ma półkę równą w poprzek, a próg domu leży przy drodze, z której wchodzą mieszkańcy', () => {
  const st = MIASTA.srednie, stok = (x, y) => 0.12 * x - 0.05 * y;
  for (const s of st.strefy.slice(0, 6)) {
    const bud = uklad(st, s, 1), D = siecOsiedla(s, bud), B = brylyOsiedla(s, stok);
    assert.ok(B.length > 0 && B.every((b) => b.plasko > 0 && b.przejscie > b.plasko));
    for (const o of D.odcinki) {
      if (o.rodzaj !== 'droga' || o.klasa === 'podjazd') continue;
      const m = o.dl / 2, c = naOdcinku(o, m), k = naOdcinku(o, Math.min(o.dl, m + 1)), l = Math.hypot(k[0] - c[0], k[1] - c[1]) || 1, n = [-(k[1] - c[1]) / l, (k[0] - c[0]) / l];
      const pod = B.filter((b) => b.odl(c[0], c[1]) < -1).sort((a, b) => a.odl(c[0], c[1]) - b.odl(c[0], c[1]))[0];
      assert.ok(pod, `${s.typ}: pod drogą ${o.klasa} nie ma półki`);
      // oba brzegi jezdni na wysokości osi
      for (const zn of [1, -1]) assert.ok(Math.abs(pod.wys(c[0] + n[0] * zn * o.szer / 2, c[1] + n[1] * zn * o.szer / 2) - stok(c[0], c[1])) < 0.05);
    }
    const T = new Teren(s);
    for (const b of bud) { const [x, y] = punktProgu(b), z = D.odcinki.reduce((naj, o) => { for (let i = 1; i < o.pkt.length; i++) { const [ax, ay] = o.pkt[i - 1], dx = o.pkt[i][0] - ax, dy = o.pkt[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); naj = Math.min(naj, Math.hypot(ax + dx * t - x, ay + dy * t - y) - o.szer / 2 - o.chodnik); } return naj; }, Math.abs(T.odChodnika(x, y))); assert.ok(z < 9, `${b.id}: próg ${z.toFixed(1)} m od drogi`); }
  }
});

test('moduły osiedli są czyste: bez three, DOM i Math.random', () => {
  for (const f of ['osiedleGeometria', 'osiedleUklad', 'osiedlePrzemysl', 'drogiOsiedli', 'osiedleGrunt']) {
    const t = fs.readFileSync(new URL(`../src/game/cityBuilder/${f}.js`, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(t, /Math\.random|from 'three|\bdocument\b|\bwindow\b|performance\.now|Date\.now/, f);
  }
});
