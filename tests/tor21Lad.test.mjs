// Nowa kolej pod portem. Testy obejmują całą sieć, z przejściem z dawnych szyn i jazdą w scenie fizyki.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/ladRingu.mjs';
import { CELE_KOLEI, CELE_Z_LADEM, nastepnaZwrotnica, utworzTraseSieci21 } from '../src/game/tor21/siec21.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { TUNELE_LADU, spadekToru, tunelToru, wysokoscToru } from '../src/game/tor21/profilToru.js';
import { DOL, LICO, PLECY, PRZELECZ, POWROT } from '../src/game/ringSzeroki/wymiary.js';
import { daneToru, rozkazToru } from '../src/okrety-szkielet/naped/tor.js';
import { POWER_OFF, POWER_ON, powerStateOf } from '../src/game/shipPower.js';
import { macierzToru } from '../src/okrety-szkielet/naped/torPrzechyl.js';
import { krokRozjazdu, opisRozjazdu, utworzStanRozjazdu } from '../src/gra/tor/rozjazd.js';
import { opisJazdy } from '../src/gra/tor/stanToru.js';
import { planRingu, scenaToru } from './helpers/scenaToru.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { DLUGI } from './helpers/dlugie.mjs';

const plan = planRingu(), o = plan.orbita, dt = 1 / 60;
o.ladRingu = { r: o.r, kat: o.kat, seed: 1 };
const T = utworzTraseSieci21(o), L = T.siec.lad;
const poza = (s, bok = 0, nad = 0) => T.poza(s, bok, nad, {});
const odleglosc = (p, q) => Math.sqrt((p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2);

// Sprawdzamy trzy osie razem. Na pionowym odcinku ten sam obrót ma wiele równoważnych zapisów kątowych.
function styk(s, d) {
  for (const [bok, nad] of [[0, 0], [325, -440], [-325, 720]]) {
    const p = poza(s, bok, nad), q = poza(d, bok, nad), A = macierzToru(p), B = macierzToru(q);
    assert.ok(odleglosc(p, q) < 1e-4, `styk ${s} → ${d}, szpara ${odleglosc(p, q)} m`);
    for (let i = 0; i < 9; i++) assert.ok(Math.abs(A[i] - B[i]) < 1e-8, `styk ${s} → ${d}, obrót ${i}`);
  }
}

test('krok jazdy na lądzie nie tworzy obiektów', async () => {
  for (const q of L.odcinki) {
    const st = { s: q.s0 + .5, v: .5, wybor: 'lad', wyjscie: 'glowny' }, n = 20000;
    const krok = () => { T.krok(st, dt); if (st.s < q.s0 || st.s >= q.s0 + q.dl) { st.s = q.s0 + .5; st.v = .5; } };
    const warm = () => { for (let i = 0; i < 40000; i++) krok(); };
    warm();
    const b = await untilSteady(() => allocatedBytes(krok, n), (b) => b / n < 24, { warm });
    assert.ok(b / n < 24, `${q.id}: ${b / n} B/krok`);
  }
});

test('zjazd, wjazd na tor główny i szew obwodu zachowują pozycję, kurs, pochylenie i przechył', () => {
  const { glowny: G, zjazd: Z } = L;
  styk(L.zwrotnica, Z.s0);
  styk(Z.s0 + Z.dl, L.wjazd);
  styk(G.s0 + G.dl, G.s0);
  assert.ok(Math.abs(poza(L.wjazd).przechyl - Math.PI / 2) < 1e-10);
  assert.equal(poza(L.wjazd).z, -75000);
  assert.ok(Math.abs(G.naRing(G.dl) - o.obwod) < 1e-5);
  const st = { s: G.s0 + G.dl - 300, v: 90000 };
  assert.equal(T.krok(st, dt), false);
  assert.ok(Math.abs(st.s - G.s0 - 1200) < .001);
  assert.equal(st.v, 90000);
});

test('długość szyny odpowiada drodze, dziób zawsze styczny, przechył bez skoku na całej trasie', () => {
  for (const q of L.odcinki) {
    const krok = q === L.glowny ? 2000 : 50;
    let blad = 0, obrot = 0, poprzedni = null;
    for (let u = 0; u <= q.dl; u += krok) {
      const s = q.s0 + u, p = poza(s), a = poza(s - .5), b = poza(s + .5), R = macierzToru(p);
      blad = Math.max(blad, Math.abs(b.x - a.x - R[0]), Math.abs(b.y - a.y - R[3]), Math.abs(b.z - a.z - R[6]));
      if (poprzedni) for (let i = 0; i < 9; i++) obrot = Math.max(obrot, Math.abs(R[i] - poprzedni[i]));
      poprzedni = R;
    }
    assert.ok(blad < 5e-5, `${q.id}, błąd na metrze szyny ${blad}`);
    assert.ok(obrot < .007, `${q.id}, skok obrotu ${obrot}`);
  }
});

test('lista z PORT zachowuje domyślną Palma Nova, na Planecie 21 obowiązują tylko dawne cele', () => {
  assert.deepEqual(CELE_Z_LADEM.slice(0, -1), CELE_KOLEI);
  assert.equal(CELE_Z_LADEM[0].id, 'PN');
  assert.equal(CELE_Z_LADEM.at(-1).nazwa, 'Na ląd');
  const D = utworzTraseSieci21(planRingu(5675000).orbita);
  assert.ok(!D.siec.lad);
  assert.equal(nastepnaZwrotnica(D, D.sStart).id, 'rozjazd');
  const s = L.zwrotnica;
  assert.equal(nastepnaZwrotnica(T, 1e9 - 14110).id, 'lad');
  for (const wybor of [undefined, 'prosto', 'zjazd']) assert.equal(T.naZwrotnicy(s - 20, s + 30, wybor), s + 30);
  assert.equal(T.naZwrotnicy(s - 20, s + 30, 'lad'), L.zjazd.s0 + 30);
  assert.equal(nastepnaZwrotnica(T, s + 1).id, 'rozjazd');
});

test('skrajnia platformy jest poza gruntem, krawędziami, plecami i kadłubem portu', () => {
  const teren = utworzLad(o), wy = {}, p = {};
  for (const q of L.odcinki) {
    let luz = Infinity;
    for (let u = 0; u <= q.dl; u += q === L.glowny ? 500 : 100) {
      q.poza(u, 0, 0, wy);
      const s = q.naRing(u), b = Math.sqrt(wy.x ** 2 + wy.y ** 2) - o.r, d = wy.z - DOL;
      const przekroj = teren.przekroj(s), grunt = LICO - teren.probka(przekroj, Math.max(0, Math.min(d, przekroj.do)), p).h;
      // Tor główny leży nisko: pod szyną zostaje co najmniej kilometr powietrza, a w tunelu nad stropem jest skała.
      if (q === L.glowny) {
        const nad = b - grunt, t = tunelToru(s, -200);
        if (t) assert.ok(nad > 1180 + 150, `tunel wystaje ze skały przy ${s} m: ${nad}`);
        else if (!tunelToru(s, 200)) assert.ok(-nad > 990, `szyna w gruncie przy ${s} m: ${-nad}`);
        continue;
      }
      // Odstęp od bryły w najkorzystniejszej osi, również przy mijaniu narożnika.
      luz = Math.min(luz, Math.max(grunt - b, b - PLECY, -d, d - przekroj.do));
      // W warstwie portu zjazd musi iść przez przerwę. Poniżej kila sprawdza się już tylko ląd.
      if (wy.z > -7000) assert.ok(s > T.sA + 2000 && s < T.sB - 2000, `pod kadłubem przy ${s} m`);
    }
    assert.ok(q === L.glowny || luz > 990, `${q.id}, prześwit od osi szyny ${luz} m`);
  }
});

test('Atlas na szynie mija bryły portu i dawnej kolei na rzeczywistym polu kolizji', DLUGI, async () => {
  const { ring, scenaPrzyRingu } = await import('./helpers/ringGry.mjs');
  const w = ring('Ziemia', { przerwa: true });
  w.o.ladRingu = { ...o.ladRingu, r: w.o.r, kat: w.o.kat };
  const sc = await scenaPrzyRingu('atlas', w), d = daneToru(w.o, w.uklad.srodekRingu, w.u, undefined, 0, true, {}, true);
  assert.ok(rozkazToru(sc, 'trasa', d).ok);
  const A = sc.tor.T.siec.lad;
  for (const q of A.odcinki) for (let u = 0; u <= q.dl; u += q === A.glowny ? 10000 : 100) {
    const p = q.poza(u, 0, 0, {});
    sc.gracz.ustawPoze(p.x + d.x, p.y + d.y, p.z, p.kurs, 0, 0, 0, macierzToru(p));
    assert.ok(sc.ring.przeswit(sc.gracz).odstep > 5, `${q.id}, kolizja przy ${u} m`);
  }
});

test('z PORT do toru głównego przez tunel, bez utraty prędkości na łączeniach', () => {
  const st = { s: 1e9 - 14110, v: 0, wybor: 'lad', wyjscie: 'port', trzyma: true };
  const drogi = new Set(), Q = utworzStanRozjazdu();
  let czytelny = 0, t = 0, a = 0;
  while (t < 90 && T.odcinek(st.s) !== L.glowny) {
    drogi.add(T.odcinek(st.s).nr);
    krokRozjazdu(Q, st, T, dt, false);
    if (Q.widac > .9 && !Q.zablokowany && Q.id === 'lad') {
      assert.match(opisRozjazdu(Q, {}).uwaga, /E /);
      czytelny += dt;
    }
    const v = st.v;
    assert.equal(T.krok(st, dt), false);
    a = Math.max(a, Math.abs(v - st.v) / dt);
    t += dt;
  }
  assert.equal(T.odcinek(st.s), L.glowny);
  assert.deepEqual([...drogi], [10, 3, 0, 5]);
  assert.ok(a < 24000, `przyspieszenie ${a} m/s²`);
  assert.ok(Math.abs(t - T.czasPrzejazdu(dt, 'lad', 1e9 - 14110)) < .1);
  assert.ok(czytelny > 4, `czas na wybór ${czytelny} s`);
});

test('start na zjeździe, W, S, wyjście na postoju na głównym i ponowny start w scenie fizyki', () => {
  const S = scenaToru('atlas', { plan }), { tor, g } = S;
  assert.ok(S.rozkaz('start', L.start).ok);
  assert.equal(tor.s, L.start);
  assert.deepEqual([S.migawka().cel, tor.wybor, tor.wyjscie], ['lad', 'lad', 'glowny']);
  assert.equal(powerStateOf(g), POWER_OFF);
  assert.equal(S.rozkaz('przerwij').ok, false);
  assert.ok(S.rozkaz('jedz').ok);
  S.do(() => tor.v === 90000, 35, 'pełna prędkość');
  assert.equal(powerStateOf(g), POWER_OFF);
  assert.equal(T.odcinek(tor.s), L.glowny);
  assert.ok(S.rozkaz('przerwij').ok);
  S.do(() => tor.stan === 'czeka', 10, 'zatrzymanie');
  assert.match(opisJazdy(S.migawka(), T, {}).klawisze, /S  .*(zejdź|opuść)/);
  const p = S.zero();
  assert.ok(S.rozkaz('przerwij').ok);
  S.do(() => !tor.trzyma, 16, 'wyjście');
  const q = S.zero(), k = poza(tor.s).kurs;
  assert.equal(powerStateOf(g), POWER_ON);
  assert.ok((q[0] - p[0]) * Math.sin(k) - (q[1] - p[1]) * Math.cos(k) > 400, 'okręt uniósł się ku Ziemi');
  assert.ok(Math.abs(q[2] - p[2]) < 1);
  assert.ok(S.rozkaz('start', L.start).ok);
  assert.equal(tor.v, 0); assert.equal(tor.s, L.start);
});

test('PORT przyjmuje cel „Na ląd”, E zmienia wybór i W prowadzi na zjazd', () => {
  const S = scenaToru('custos', { plan, s: -19300 }), { tor } = S;
  assert.ok(S.rozkaz('zamow', { wojskowy: 1, reputacja: 60, cel: 'lad' }).ok);
  S.do(() => tor.stan === 'czeka' && tor.uchwyt === 1 && tor.st.kol.wolna(), 90, 'PORT');
  assert.equal(tor.st.id, 'PORT'); assert.equal(tor.wybor, 'lad');
  const Q = utworzStanRozjazdu();
  for (const wybor of ['zjazd', 'lad']) {
    krokRozjazdu(Q, tor, T, dt, false);
    const kierunek = krokRozjazdu(Q, tor, T, dt, true);
    assert.equal(kierunek, wybor);
    assert.ok(S.rozkaz('kierunek', kierunek).ok);
  }
  assert.ok(S.rozkaz('jedz').ok);
  S.do(() => T.odcinek(tor.s) === L.zjazd, 70, 'zjazd');
  const m = S.migawka();
  assert.deepEqual([m.cel, m.wybor, m.wyjscie], ['lad', 'lad', 'glowny']);
  assert.equal(powerStateOf(S.g), POWER_OFF);
});

test('rondo jest zamknięte, przechodzi 2,2 km nad głównym i zostawia na środku płaskie koło 30 km', () => {
  const { wjazdRonda: A, rondo: R, wyjazdRonda: B } = L;
  styk(L.rozjazdRonda, A.s0);
  styk(A.s0 + A.dl, R.s0);
  styk(R.s0, R.s0 + R.dl);
  styk(R.s0 + R.dl, B.s0);
  styk(B.s0 + B.dl, L.powrotZRonda);
  assert.ok(Math.abs(R.dl / (2 * Math.PI) - 20000) < .001);
  const s = R.naRing(0), z = poza(R.s0).z - 20000, d = odleglosc(poza(R.s0), poza(L.glowny.s0 + L.glowny.zRingu(s)));
  assert.ok(Math.abs(d - 2200) < .001);
  assert.ok(-10200 < LICO - wysokoscToru(s), 'tor główny biegnie pod rondem');
  const teren = utworzLad(o), p = {};
  for (let x = -15000; x <= 15000; x += 500) for (let y = -15000; y <= 15000; y += 500) if (x*x + y*y <= 15000 ** 2) {
    teren.probka(teren.przekroj(s + x), z + y - DOL, p);
    assert.ok(Math.abs(p.h - 210) < .001 && p.woda < 0, `plac ${x}/${y}`);
  }
});

test('bez E tor główny mija rondo z prędkością 90 km/s, po E przejazd przez rondo 12 km/s i powrót', () => {
  for (const wybierz of [false, true]) {
    const st = { trzyma: true, s: L.start, v: 0, wybor: 'lad', wyjscie: 'glowny' }, Q = utworzStanRozjazdu();
    const trasa = new Set();
    let czas = 0, widac = 0, wybrano = false;
    while (czas < 120 && !(T.odcinek(st.s) === L.glowny && st.s > L.powrotZRonda + 50000)) {
      const q = T.odcinek(st.s), v = st.v;
      trasa.add(q.nr);
      if (q === L.rondo) assert.equal(v, 12000);
      if (q === L.glowny && st.s > L.rozjazdRonda && st.s < L.powrotZRonda) assert.equal(v, 90000);
      if (Q.id === 'rondo' && Q.widac > .9 && !Q.zablokowany) widac += dt;
      const id = krokRozjazdu(Q, st, T, dt, wybierz && !wybrano && widac >= 2);
      if (id) { assert.equal(id, 'rondo'); st.wyjscie = id; wybrano = true; }
      assert.equal(T.krok(st, dt), false);
      assert.ok(Math.abs(st.v - v) / dt < 19000, `skok tempa przy ${st.s}`);
      czas += dt;
    }
    assert.ok(czas < 120 && widac > 5, `przejazd ${czas} s, widoczność znaku ${widac} s`);
    assert.deepEqual([...trasa], wybierz ? [5, 6, 7, 8, 9] : [5, 6]);
    assert.equal(st.wyjscie, 'glowny');
  }
});

test('wybór ronda w rdzeniu, blokada ostatniej chwili i zmiana drogi także podczas hamowania', () => {
  const S = scenaToru('custos', { plan });
  assert.ok(S.rozkaz('start', L.start).ok);
  const Q = utworzStanRozjazdu();
  assert.equal(krokRozjazdu(Q, S.tor, T, dt, true), 'rondo');
  assert.ok(S.rozkaz('kierunek', 'rondo').ok);
  assert.equal(S.migawka().wyjscie, 'rondo');
  assert.ok(S.rozkaz('jedz').ok);
  S.do(() => T.odcinek(S.tor.s) === L.glowny, 25, 'zjazd po wyborze na starcie');
  assert.equal(S.migawka().wyjscie, 'rondo');
  assert.ok(S.rozkaz('start', L.rozjazdRonda - 530000).ok);
  for (const wybor of ['rondo', 'glowny', 'rondo']) {
    assert.ok(S.rozkaz('kierunek', wybor).ok);
    assert.equal(S.migawka().wyjscie, wybor);
  }
  S.rozkaz('jedz');
  S.do(() => S.tor.s > L.rozjazdRonda - 5000, 15, 'dojazd do zwrotnicy');
  assert.equal(S.rozkaz('kierunek', 'glowny').ok, false);
  S.rozkaz('przerwij');
  S.do(() => S.tor.v === 0, 6, 'zatrzymanie za zwrotnicą');
  assert.equal(T.odcinek(S.tor.s), L.wjazdRonda);
  assert.equal(S.tor.wyjscie, 'glowny');
});

test('odnoga przechodzi dwiema przełęczami i zachowuje ramę na obu krawędziach', () => {
  const O = L.odnoga, R = O.promien;
  assert.ok(R >= 12000 && R <= 15000);
  styk(L.rozjazdOdnogi, O.s0);
  styk(O.s0 + O.wspolne, L.rondo.s0 + O.wspolne);
  styk(O.s0 + O.dl, L.powrotZOdnogi);
  for (const w of O.wezly) styk(O.s0 + w - 1e-5, O.s0 + w + 1e-5);
  for (const [u, s, kierunek] of [[O.przewrot, PRZELECZ, -1], [O.powrot, POWROT, 1]]) {
    const p0 = poza(O.s0 + u), p1 = poza(O.s0 + u + Math.PI * R);
    const cx = (p0.x + p1.x) / 2, cy = (p0.y + p1.y) / 2;
    for (let i = 0; i <= 100; i++) {
      const a = i / 100 * Math.PI, w = u + a * R, p = poza(O.s0 + w), m = macierzToru(p);
      assert.ok(Math.abs(O.naRing(w) - s) < 100);
      assert.ok(Math.abs(odleglosc(p, { x: cx, y: cy, z: p0.z }) - R) < .001);
      const pion = (p.x * m[2] + p.y * m[5]) / Math.sqrt(p.x * p.x + p.y * p.y);
      assert.ok(Math.abs(pion - kierunek * Math.cos(a)) < 1e-8);
      assert.ok(Math.abs(m[8] + Math.sin(a)) < 1e-8, 'góra okrętu od krawędzi');
    }
  }
});

test('pełna pętla po W i dwóch E w scenie fizyki: tablice, wybory w migawce, zgodność obrotu i powrót na główny', () => {
  const S = scenaToru('atlas', { plan }), { tor, g } = S, Q = utworzStanRozjazdu();
  assert.ok(S.rozkaz('start', L.start).ok && S.rozkaz('jedz').ok);
  const znaki = { rondo: 0, odnoga: 0 }, wybrane = [], drogi = [];
  let t = 0, blad = 0, obrot = 0;
  while (t < 180 && !(tor.s > L.powrotZOdnogi && T.odcinek(tor.s) === L.glowny)) {
    const q = T.odcinek(tor.s);
    if (q.nr !== drogi.at(-1)) drogi.push(q.nr);
    if (Q.widac > .9 && !Q.zablokowany && Q.id in znaki) znaki[Q.id] += dt;
    const e = znaki[Q.id] > 2 && !wybrane.includes(Q.id);
    const id = krokRozjazdu(Q, tor, T, dt, e);
    if (id) {
      assert.ok(S.rozkaz('kierunek', id).ok);
      assert.equal(S.migawka().wyjscie, id);
      wybrane.push(id);
    }
    if (q === L.odnoga) assert.equal(tor.v, 10000);
    S.krok(); t += dt;
    assert.ok(tor.trzyma && powerStateOf(g) === POWER_OFF);
    const p = poza(tor.s), A = macierzToru(p), v = S.zero();
    blad = Math.max(blad, Math.abs(p.x + S.d.x - v[0]), Math.abs(p.y + S.d.y - v[1]), Math.abs(p.z - v[2]));
    for (let i = 0; i < 9; i++) obrot = Math.max(obrot, Math.abs(S.R[i] - A[i]));
  }
  assert.deepEqual(wybrane, ['rondo', 'odnoga']);
  assert.deepEqual(drogi, [5, 6, 7, 8, 16]);
  assert.ok(znaki.rondo > 5 && znaki.odnoga > 5, JSON.stringify(znaki));
  assert.ok(blad < .001 && obrot < 1e-6, `pozycja ${blad} m, obrót ${obrot}`);
  assert.ok(t < 180 && tor.wyjscie === 'glowny', `czas pętli ${t} s`);
});

test('F2 na rondzie: przełączenie w obie strony i S przed odnogą nie gubi wybranej drogi', () => {
  const S = scenaToru('custos', { plan });
  assert.ok(S.rozkaz('start', L.rondo.s0).ok);
  assert.equal(S.tor.wyjscie, 'glowny');
  for (const wybor of ['odnoga', 'glowny', 'odnoga']) {
    assert.ok(S.rozkaz('kierunek', wybor).ok);
    assert.equal(S.migawka().wyjscie, wybor);
  }
  S.rozkaz('jedz');
  S.do(() => S.tor.s > L.rozjazdOdnogi - 3500, 20, 'koniec ronda');
  assert.equal(S.rozkaz('kierunek', 'glowny').ok, false);
  S.rozkaz('przerwij');
  S.do(() => S.tor.v === 0, 5, 'postój za rondem');
  assert.equal(T.odcinek(S.tor.s), L.odnoga);
  assert.equal(S.tor.wyjscie, 'glowny');
  assert.equal(S.rozkaz('przerwij').ok, false);
});

test('profil toru głównego: łagodne podjazdy, poziom na stykach z innymi torami, tunele pod miastami i pasmami gór', () => {
  let spad = 0, skok = 0, pop = spadekToru(0);
  for (let s = 0; s <= o.obwod; s += 500) { const k = spadekToru(s); spad = Math.max(spad, Math.abs(k)); skok = Math.max(skok, Math.abs(k - pop)); pop = k; }
  assert.ok(spad < Math.tan(3 * Math.PI / 180), `spadek ${Math.atan(spad) * 180 / Math.PI}°`);
  assert.ok(skok < 1.2e-3, `załamanie ${skok} na 500 m`);
  assert.ok(Math.abs(wysokoscToru(0) - wysokoscToru(o.obwod)) < 1e-6);
  for (const s of [L.wjazd, L.rozjazdRonda, L.powrotZRonda, L.powrotZOdnogi].map((x) => L.glowny.naRing(x - L.glowny.s0))) for (const ds of [-3000, 0, 3000]) assert.deepEqual([wysokoscToru(s + ds), Math.abs(spadekToru(s + ds))], [2000, 0]);
  for (const km of [41329, 5500, 14900]) { const t = tunelToru(km * 1000); assert.equal(t?.[2], 'miasto'); assert.ok(wysokoscToru(km * 1000) < -1200); }
  assert.ok(TUNELE_LADU.filter((t) => t[2] === 'gory').length >= 7);
  // Droga szyny i miejsce na ringu są swoimi odwrotnościami, także za szwem.
  for (let s = -90000; s < o.obwod + 90000; s += 377777) assert.ok(Math.abs(L.glowny.naRing(L.glowny.zRingu(s)) - s) < 1e-5);
});

test('w tunelu nie da się zejść z platformy, na otwartym torze tak', () => {
  const S = scenaToru('custos', { plan }), t = TUNELE_LADU.find((q) => q[2] === 'gory'), G = L.glowny;
  for (const [s, ok] of [[(t[0] + t[1]) / 2, false], [t[0] - 60000, true]]) {
    assert.ok(S.rozkaz('start', G.s0 + G.zRingu(s)).ok);
    const w = S.rozkaz('przerwij'); assert.equal(w.ok, ok, w.powod);
    if (!ok) assert.match(w.powod, /tunel/i);
  }
});
