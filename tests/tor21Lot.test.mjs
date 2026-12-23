// Jazda na platformie toru szybkiego ruchu w prawdziwej scenie fizyki (`src/okrety-szkielet/naped/tor.js`): cały przejazd na
// Planecie 21 i przy dużej Ziemi, przy 60 i 120 Hz, puszczenie w kanale, blokady napędu, reset, śmierć i rozpad w biegu, worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { RUCH_TORU, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { BLOKADA_TORU, daneToru } from '../src/okrety-szkielet/naped/tor.js';
import { rozkazZasilania } from '../src/okrety-szkielet/naped/zasilanie.js';
import { shipPowerOn } from '../src/game/shipPower.js';

const DEG = Math.PI / 180, dl = Math.hypot;
const PLANETY = { 'Planeta 21': 5675000, Ziemia: 6371000 };
const M = wymiaryStoczni(undefined, 'C');

// Krok fizyki jest stałą modułu, więc 120 Hz to drugi egzemplarz całego rdzenia z podmienioną stałą (`?hz=120` w adresie).
registerHooks({
  resolve(adres, ctx, dalej) {
    const r = dalej(adres, ctx);
    return ctx.parentURL?.endsWith('?hz=120') && r.url.startsWith('file:') ? { ...r, url: `${r.url}?hz=120`, shortCircuit: true } : r;
  },
  load(url, ctx, dalej) {
    const r = dalej(url, ctx);
    if (!url.endsWith('okrety-szkielet/stale.js?hz=120')) return r;
    return { ...r, source: String(r.source).replace('DT = 1 / 60', 'DT = 1 / 120'), shortCircuit: true };
  }
});
async function rdzen(hz) {
  const q = hz === 120 ? '?hz=120' : '', I = (p) => import(`../src/okrety-szkielet/${p}${q}`);
  const [scena, glb, wpiecie, tor, migawka] = await Promise.all(['scena.js', 'obraz/glb.js', 'naped/wpiecie.js', 'naped/tor.js', 'migawka.js'].map(I));
  assert.equal(scena.DT, 1 / hz);
  return { hz, ...scena, ...glb, ...wpiecie, ...tor, ...migawka };
}
const R60 = await rdzen(60);

const plik = (u) => { const b = readFileSync(`.${u}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const json = (u) => JSON.parse(readFileSync(`.${u}`, 'utf8'));
/** Surowe pliki modelu, takie jak dostaje worker ze strony. */
function surowe(k) {
  const p = plikiModelu(k), rz = existsSync(`.${p.rzadki.szkielet}`) ? { sj: json(p.rzadki.szkielet), pj: json(p.rzadki.plyty) } : null;
  return { sj: json(p.szkielet), pj: json(p.plyty), ab: plik(p.glb), meta: { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: rz } };
}
const OPCJE = { szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: 'kruche' };
const modele = new Map();
function model(Rd, k) {
  const id = `${k}:${Rd.hz}`;
  if (!modele.has(id)) { const s = surowe(k); modele.set(id, Rd.daneModelu(s.sj, s.pj, Rd.parsujGlb(s.ab), s.meta)); }
  return modele.get(id);
}

/** Dane trasy jak ze strony: środek ringu 120 mln j. od zera sceny, początek fizyki tysiąc km od startu. */
function dane(planeta, start, nad = 0) {
  const p = planOrbity21({ R: PLANETY[planeta], x: 1.2e8, y: 3e7 }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M), a = p.orbita.kat - .02;
  return daneToru(p.orbita, p.srodek, { X: p.srodek.x + p.orbita.r * Math.cos(a) - 7e5, Y: p.srodek.y + p.orbita.r * Math.sin(a) + 9e5 }, start, nad);
}

/** Scena z okrętem na platformie; `zero()` = początek modelu w świecie, `ma` = poza z trasy na dziś. */
function naTorze(Rd = R60, planeta = 'Planeta 21', { okret = 'atlas', kukly = [], start = 192, nad = 0 } = {}) {
  const mod = Object.fromEntries([okret, ...kukly].map((k) => [k, model(Rd, k)]));
  const sc = new Rd.ScenaSzkieletu(mod, { ...OPCJE, gracz: okret, kukly });
  sc.wnetrznosci.ustaw(true); sc.ustawTarcze(true);
  sc.naped = Rd.utworzNapedSceny(sc);
  const d = dane(planeta, start, nad), T = utworzTrase21(d, { start });
  const wynik = Rd.rozkazToru(sc, 'trasa', d);
  assert.ok(wynik.ok && wynik.sStart === T.sStart && wynik.sKorony === T.sKorony);
  const S = { sc, T, d, tor: sc.tor, rozkaz: (...a) => Rd.rozkazToru(sc, ...a), wy: {},
    get g() { return sc.gracz; }, get b() { return sc.gracz.model.bodies[0]; }, get R() { return sc.gracz.model.ramaM.R; },
    zero() { const r = sc.gracz.model.ramaM, R = r.R, c = sc.gracz.d.com; return [0, 3, 6].map((q, i) => r.o[i] - R[q] * c[0] - R[q + 1] * c[1] - R[q + 2] * c[2]); },
    ma() { T.poza(sc.tor.s, 0, nad, S.wy); return [S.wy.x + d.x, S.wy.y + d.y, S.wy.z + d.z]; },
    blad() { const z = S.zero(), m = S.ma(); return dl(z[0] - m[0], z[1] - m[1], z[2] - m[2]); },
    krok(n = 1) { while (n-- > 0) sc.krok(); },
    doKonca(maks = 200) { let n = 0; while (sc.tor.trzyma && n++ < maks * Rd.hz) sc.krok(); return n / Rd.hz; } };
  assert.ok(S.rozkaz('start').ok);
  return S;
}
const obrotOd = (A, B) => Math.acos(Math.min(1, Math.max(-1, (A[0] * B[0] + A[1] * B[1] + A[2] * B[2] + A[3] * B[3] + A[4] * B[4] + A[5] * B[5] + A[6] * B[6] + A[7] * B[7] + A[8] * B[8] - 1) / 2)));

for (const hz of [60, 120]) for (const planeta of Object.keys(PLANETY)) {
  test(`cały przejazd, ${planeta}, ${hz} Hz: okręt stoi dokładnie na torze, prędkość jest prawdziwa, puszczenie bez szarpnięcia`, async () => {
    const Rd = hz === 60 ? R60 : await rdzen(120), S = naTorze(Rd, planeta), { sc, T, tor } = S, dt = 1 / hz;
    S.krok(hz);
    assert.deepEqual([tor.stan, tor.uchwyt, tor.trzyma, tor.v, tor.s], ['czeka', 1, true, 0, T.sStart]);
    assert.ok(S.blad() < 1e-6 && dl(S.b.vel.x, S.b.vel.y, S.b.vel.z) < 1e-5, 'na platformie stoi');
    assert.ok(S.rozkaz('jedz').ok);
    let z0 = S.zero(), v0 = 0, R0 = S.R.slice(), blad = 0, katMaks = 0, vMaks = 0, bladObrotu = 0, przysp = 0, bladV = 0, tempo = 0, poprzedni = 1, n = 0;
    while (tor.trzyma && n < 80 * hz) {
      const stary = tor.s;
      S.krok(); n++;
      const z = S.zero(), R = S.R, w = S.b.vel, v = dl(w.x, w.y, w.z);
      if (tor.trzyma) {
        blad = Math.max(blad, S.blad());
        const p = S.wy, nos = [Math.cos(p.kurs) * Math.cos(p.kat), Math.sin(p.kurs) * Math.cos(p.kat), Math.sin(p.kat)];
        bladObrotu = Math.max(bladObrotu, dl(R[0] - nos[0], R[3] - nos[1], R[6] - nos[2]), Math.abs(R[7]));   // dziób wzdłuż osi, burty w poziomie
        assert.ok(tor.s > stary || tor.v === 0);
        assert.ok(tor.uchwyt <= poprzedni && poprzedni - tor.uchwyt < 1.01 * dt / Rd.PLATFORMA_TORU.uchwyty, 'uchwyty otwierają się równo');
        if (tor.s < T.sKorony - 1500) assert.equal(tor.uchwyt, 1, 'w przerwie i na rampie uchwyty trzymają');
        poprzedni = tor.uchwyt;
      }
      // prędkość ciała po obrocie wokół środka masy = droga początku modelu w kroku (czyta ją rozmycie ruchu)
      const c = S.g.d.com, om = S.b.angVel, ram = [0, 3, 6].map((q) => R[q] * c[0] + R[q + 1] * c[1] + R[q + 2] * c[2]);
      const vz = [w.x - (om.y * ram[2] - om.z * ram[1]), w.y - (om.z * ram[0] - om.x * ram[2]), w.z - (om.x * ram[1] - om.y * ram[0])];
      bladV = Math.max(bladV, dl(...z.map((x, i) => (x - z0[i]) / dt - vz[i])));
      przysp = Math.max(przysp, Math.abs(v - v0) / dt); vMaks = Math.max(vMaks, v);
      tempo = Math.max(tempo, obrotOd(R0, R) / dt); katMaks = Math.max(katMaks, Math.asin(R[6]));
      z0 = z; v0 = v; R0 = R.slice();
    }
    assert.ok(blad < 1e-3, `odległość od osi ${blad} m`);
    assert.ok(bladObrotu < 1e-6, `odchyłka od osi ${bladObrotu}`);
    assert.ok(bladV < 1, `prędkość ciała różni się od drogi o ${bladV} m/s`);
    assert.ok(Math.abs(vMaks - RUCH_TORU.najszybciej) < 30, `przelot ${vMaks} m/s`);
    assert.ok(przysp < 38500, `przyspieszenie ${przysp} m/s²`);
    assert.ok(tempo < 17.5 * DEG, `obrót ${tempo / DEG}°/s`);
    assert.ok(katMaks > 20 * DEG && katMaks < 23 * DEG, `pochylenie na rampie ${katMaks / DEG}°`);
    assert.ok(n * dt > 44.5 && n * dt < 50, `czas ${n * dt} s`);

    // puszczenie: przy Koronie, 500 m/s wzdłuż kanału, wysokość 0; pierwszy wolny krok już policzony. Zostaje 1,3° dzioba w górę.
    T.poza(T.sKorony, 0, 0, S.wy);
    const w = S.b.vel, k = S.g.kurs();
    assert.ok(dl(z0[0] - S.wy.x - S.d.x, z0[1] - S.wy.y - S.d.y) < 30, 'przy Koronie');
    assert.ok(Math.abs(z0[2]) < 1 && S.R[6] >= 0 && S.R[6] < 1.4 * DEG && Math.abs(k - Math.atan2(Math.sin(S.wy.kurs), Math.cos(S.wy.kurs))) < 1e-4);
    assert.ok(Math.abs(w.x * Math.cos(k) + w.y * Math.sin(k) - RUCH_TORU.koniec) < 1 && Math.abs(w.y * Math.cos(k) - w.x * Math.sin(k)) < .05 && Math.abs(w.z) < 3, `pion ${w.z}`);
    assert.equal(tor.uchwyt, 0); assert.equal(tor.stan, 'puszcza');
    // zwykły lot: bez skoku prędkości i kursu, prosto kanałem
    let dziob = 1, ster = Math.abs(sc.sterDysz.pion);
    for (let i = 0; i < 6 * hz; i++) {
      const va = dl(S.b.vel.x, S.b.vel.y, S.b.vel.z), Ra = S.R.slice();
      S.krok();
      dziob = Math.abs(S.R[6]); ster = Math.max(ster, Math.abs(sc.sterDysz.pochyl), Math.abs(sc.sterDysz.pion));
      assert.ok(i < 2 * hz || dziob < .1 * DEG, `dysze wyrównują dziób w dwie sekundy: ${dziob / DEG}°`);
      assert.ok(Math.abs(dl(S.b.vel.x, S.b.vel.y, S.b.vel.z) - va) < 40 * dt && obrotOd(Ra, S.R) < .1 * DEG * dt * 60, `szarpnięcie po ${i} krokach`);
    }
    // dysze obracają okręt wokół środka masy, więc początek modelu osiada o kilka metrów
    assert.ok(Math.abs(S.zero()[2]) < 4 && Math.abs(S.g.kurs() - k) < 1e-3, `wysokość ${S.zero()[2]}`);
    assert.equal(tor.stan, null); assert.ok(tor.pusta?.s > T.sKorony + 500, 'pusta platforma jedzie dalej');
    assert.ok(ster < .5, `dysze prostują dziób łagodnie: ${ster}`);
    // stery wracają do gracza
    const om = S.g.kurs(); sc.wejscie.lewo = true; S.krok(hz);
    assert.ok(S.g.kurs() - om > 2 * DEG);
  });
}

test('na platformie: okręt jest wyłączony, więc stery, broń, tarcza i napęd podróżny nie działają, a wracają po puszczeniu', () => {
  const S = naTorze(), { sc, tor } = S, w = sc.wejscie;
  S.rozkaz('jedz');
  for (const k of ['naprzod', 'lewo', 'gora', 'dziobGora', 'beczkaL', 'dopalacz']) w[k] = true;
  for (let q = 1; q < 6; q++) sc.walka.ogien(S.g.id, q, true);
  const ostrzal = (n) => { const s = S.g.strzalyLicz; for (let i = 0; i < n; i++) { const z = S.zero(); sc.walka.celuj(S.g.id, { punkt: [z[0] - 3000, z[1] - 1500, z[2] + 200] }); S.krok(); } return S.g.strzalyLicz - s; };
  assert.equal(ostrzal(360), 0, 'wieże milczą');
  assert.ok(S.blad() < 1e-3 && tor.v > 30000 && tor.v < 60000, 'odrzut i stery nie ruszają okrętu z osi');
  assert.deepEqual([sc.sterDysz.pion, sc.sterDysz.bok, sc.sterDysz.obrot, sc.sterDysz.pochyl], [0, 0, 0, 0]);
  for (const k in w) w[k] = false;
  assert.ok(!shipPowerOn(S.g) && !S.g.tarcza.wl, 'pole zgaszone razem z okrętem');
  assert.ok(R60.zbierzKrok(sc, 0).sterDysz.obroty === 0, 'silniki okrętu nie pracują');

  // napęd: odmowa z komunikatem, także gdyby automat dostał rozkaz z pominięciem workera; po puszczeniu nic samo nie rusza
  sc.naped.ustawCel({ x: 9e6, y: 0, nazwa: 'daleko' });
  for (const co of ['lec', 'warp', 'hiper']) {
    assert.equal(R60.blokadaToru(sc, co), BLOKADA_TORU);
    sc.naped.rozkaz(co); S.krok(2);
    assert.match(sc.naped.migawka().komunikat, /platforma toru|bez zasilania/);
    assert.ok(!sc.naped.zajety() && !sc.naped.podroz && !sc.naped._startPodrozy && !sc.naped._zadanie);
  }
  assert.equal(R60.blokadaToru(sc, 'cel'), '');
  assert.match(sc.powrotDoPlaszczyzny().powod, /platform/);
  assert.ok(sc.mysliwce.rozkaz('z') < 0, 'eskadry nie startują z wyłączonego okrętu');
  S.krok(330); assert.equal(sc.naped.migawka().komunikat, '', 'komunikat gaśnie jak w locie');

  // rozruch zlecony z pominięciem workera niczego na torze nie zmienia, zwykły rozkaz worker odrzuca
  const v = tor.v;
  assert.match(R60.blokadaZasilania(sc), /platformy/); assert.equal(R60.blokadaZasilania(sc, 999), '');
  assert.ok(rozkazZasilania(sc, 'okret', true)); S.krok(400); assert.ok(shipPowerOn(S.g) && tor.v >= v && S.blad() < 1e-3);
  assert.ok(rozkazZasilania(sc, 'okret', false)); S.krok(180);
  S.doKonca();
  assert.ok(shipPowerOn(S.g)); S.krok(60); assert.ok(S.g.tarcza.wl); for (let q = 1; q < 6; q++) sc.walka.ogien(S.g.id, q, true); assert.ok(ostrzal(360) > 10, 'wieże znowu strzelają');
  assert.equal(R60.blokadaToru(sc, 'warp'), '');
  sc.naped.rozkaz('warp'); S.krok(2);
  assert.ok(sc.naped.zajety(), 'po puszczeniu warp rusza');
});

test('pusta platforma: zostaje na szynie, hamuje, zjeżdża otworem pod kanał bez skoku i znika dopiero pod miastem; F9 ją zabiera', () => {
  for (const nazwa of ['Ziemia', 'Planeta 21']) {
    const S = naTorze(R60, nazwa, { okret: 'custos' }), { tor, T } = S, w = {}, p = {};
    tor.s = T.sKorony - 2600; T.poza(tor.s, 0, 0, tor.cel); for (const q of ['x', 'y', 'z']) tor.cel[q] += S.d[q]; { const c = tor.cel, k = Math.cos(c.kurs), n = Math.sin(c.kurs), p = Math.cos(c.kat), u = Math.sin(c.kat); S.g.ustawPoze(c.x, c.y, c.z, c.kurs, 0, 0, 0, [k * p, -n, -k * u, n * p, k, -n * u, u, 0, p]); }
    S.rozkaz('jedz'); while (tor.trzyma) S.krok();
    T.os(tor.pusta.s, w); T.osPustej(tor.pusta.s, p); assert.ok(Math.abs(p.kat - w.kat) < .02 * DEG && Math.abs(p.z) < .1, 'przy puszczeniu to samo pochylenie i wysokość');
    let s0 = tor.pusta.s, v0 = tor.pusta.v, z0 = p.z, kat0 = p.kat, n = 0, najwolniej = 1e9, tempo = 0, ost = null;
    while (tor.pusta && n < 90 * 60) {
      S.krok(); n++; const q = tor.pusta; if (!q) break; ost = { ...q }; T.osPustej(q.s, p);
      assert.ok(Math.abs(q.v - v0) < 170 / 60 && Math.abs(q.s - s0 - (q.v + v0) / 120) < 1e-6, 'bez skoku'); assert.ok(p.z <= z0 + 1e-6, 'tylko w dół'); tempo = Math.max(tempo, Math.abs(p.kat - kat0) * 60);
      najwolniej = Math.min(najwolniej, q.v); s0 = q.s; v0 = q.v; z0 = p.z; kat0 = p.kat;
    }
    assert.ok(najwolniej > 200 && najwolniej < 260 && tempo < 7 * DEG, `najwolniej ${najwolniej}, ${tempo / DEG}°/s`);
    assert.ok(ost.uchwyt === 1 && ost.s > T.sPustych + 6000 && p.z === -3600 && n / 60 > 25 && n / 60 < 60, `${n / 60} s`);
    tor.pusta = { s: T.sKorony + 900, v: 300, czas: 2, uchwyt: 0 }; S.rozkaz('start'); assert.equal(tor.pusta, null);
  }
});

test('mały okręt pod osią toru: cały przejazd na swojej wysokości, po puszczeniu sam wraca na płaszczyznę gry, R / F go zatrzymuje', () => {
  const nad = -321.4;
  for (const pilot of [false, true]) {
    const S = naTorze(R60, 'Ziemia', { okret: 'custos', nad }), { sc, tor, T } = S;
    S.krok(30); assert.ok(S.blad() < 1e-6 && Math.abs(S.zero()[2] - T.os(T.sStart, {}).z - nad) < 1);
    if (pilot) { tor.s = T.sKorony - 120; T.poza(tor.s, 0, nad, tor.cel); for (const q of ['x', 'y', 'z']) tor.cel[q] += S.d[q]; S.g.ustawPoze(...S.ma(), S.wy.kurs); }
    S.rozkaz('jedz');
    let blad = 0, z0 = S.zero(), roznica = 0;
    while (tor.trzyma) { S.krok(); const z = S.zero(), b = S.b, c = S.g.d.com, R = S.R, o = b.angVel, r = [0, 3, 6].map((q) => R[q] * c[0] + R[q + 1] * c[1] + R[q + 2] * c[2]); if (tor.trzyma) blad = Math.max(blad, S.blad());
      const v = [b.vel.x - (o.y * r[2] - o.z * r[1]), b.vel.y - (o.z * r[0] - o.x * r[2]), b.vel.z - (o.x * r[1] - o.y * r[0])]; if (tor.trzyma) roznica = Math.max(roznica, dl(...z.map((x, i) => (x - z0[i]) * 60 - v[i]))); z0 = z; }
    assert.ok(blad < 1e-3 && (pilot || roznica < 1), `od osi ${blad} m, prędkość ${roznica} m/s`);
    assert.ok(Math.abs(S.zero()[2] - nad) < 3, `schodzi z platformy na ${S.zero()[2]} m`);
    S.krok(235); assert.ok(tor.stan === 'puszcza' && Math.abs(S.zero()[2] - nad) < 5 && !sc.powrotPlaszczyzny, 'dopóki platforma schodzi, okręt leci prosto');
    S.krok(20); assert.ok(sc.powrotPlaszczyzny && tor.stan === null);
    if (pilot) { sc.wejscie.dol = true; S.krok(2); sc.wejscie.dol = false; S.krok(120); assert.ok(!sc.powrotPlaszczyzny && S.zero()[2] < nad / 2); continue; }
    S.krok(60 * 14); assert.ok(!sc.powrotPlaszczyzny && Math.abs(S.zero()[2]) < 12, `na płaszczyźnie: ${S.zero()[2]} m`);
  }
  // duży okręt leży na osi i nic mu nie włącza powrotu
  const A = naTorze(R60, 'Ziemia', { okret: 'custos' }); A.tor.s = A.T.sKorony - 120; A.T.poza(A.tor.s, 0, 0, A.tor.cel); for (const q of ['x', 'y', 'z']) A.tor.cel[q] += A.d[q];
  A.g.ustawPoze(...A.ma(), A.wy.kurs); A.rozkaz('jedz'); A.krok(600); assert.ok(A.tor.stan === null && !A.sc.powrotPlaszczyzny);
  assert.equal(A.rozkaz('trasa', { ...A.d, nad: NaN }).ok, false);
});

test('przerwij: hamuje i trzyma w przerwie, jedz rusza dalej; w kanale miasta puszcza na postoju', () => {
  const S = naTorze(), { tor, T } = S;
  assert.equal(S.rozkaz('przerwij').ok, false); assert.equal(tor.stan, 'czeka');
  S.rozkaz('jedz'); S.krok(312);
  const v = tor.v, zostalo = tor.zostalo;
  assert.ok(v > 29000 && S.rozkaz('przerwij').ok);
  S.krok(60); assert.ok(tor.hamuje && tor.trzyma && v - tor.v > 8000 && v - tor.v < 11000 && tor.a < -8000);
  let n = 0; while (tor.v > 0 && n++ < 900) { S.krok(); assert.ok(S.blad() < 1e-3); }
  assert.deepEqual([tor.stan, tor.uchwyt, tor.trzyma, tor.hamuje], ['czeka', 1, true, false]);
  assert.ok(tor.s > T.sStart + 1e5);
  assert.equal(S.rozkaz('przerwij').ok, false, 'w przerwie uchwyty nie puszczą');
  const s = tor.s; S.krok(120); assert.equal(tor.s, s); assert.ok(dl(S.b.vel.x, S.b.vel.y, S.b.vel.z) < 1e-5);
  assert.ok(S.rozkaz('jedz').ok && tor.zostalo < zostalo + 25);
  const t = tor.zostalo, czas = S.doKonca();
  assert.ok(Math.abs(czas - t) < .2, `zapowiedziane ${t} s, przejechane ${czas} s`);
  assert.equal(S.rozkaz('jedz').ok, false);

  // tuż przed Koroną: uchwyty zdążą się otworzyć, zanim okręt będzie wolny
  const K = naTorze(); K.tor.s = K.T.sKorony - 120; K.T.poza(K.tor.s, 0, 0, K.tor.cel); for (const q of ['x', 'y', 'z']) K.tor.cel[q] += K.d[q];
  K.g.ustawPoze(...K.ma(), K.wy.kurs); K.rozkaz('jedz');
  let u = 1; while (K.tor.trzyma) { K.krok(); assert.ok(u - K.tor.uchwyt < .015); u = K.tor.uchwyt; }
  assert.equal(u, 0); assert.ok(Math.abs(dl(K.b.vel.x, K.b.vel.y, K.b.vel.z) - 500) < 1);

  // wyrzutnia: przęsło 160 to jeszcze kanał miasta A
  const A = naTorze(R60, 'Planeta 21', { start: 160 });
  assert.ok(A.rozkaz('przerwij').ok); A.krok(90); assert.ok(A.tor.trzyma && A.tor.uchwyt === 1, 'najpierw rozruch'); A.krok(330);
  assert.ok(!A.tor.trzyma && shipPowerOn(A.g) && dl(A.b.vel.x, A.b.vel.y, A.b.vel.z) < 1e-5);
  A.sc.wejscie.naprzod = true; A.krok(120); assert.ok(dl(A.b.vel.x, A.b.vel.y) > 20, 'okręt leci na własnych silnikach');
});

test('reset w połowie, ponowny start i przestawienie okrętu zdejmują stan; trasa zostaje', () => {
  const S = naTorze(R60, 'Planeta 21', { kukly: ['bellator'] }), { sc, tor } = S;
  S.rozkaz('jedz'); S.krok(900);
  sc.reset();
  assert.deepEqual([tor.stan, tor.trzyma, tor.v, tor.uchwyt], [null, false, 0, 0]); assert.equal(sc.tor, tor);
  S.krok(60);
  assert.ok(dl(S.b.vel.x, S.b.vel.y, S.b.vel.z) < 1 && dl(...S.zero()) < 1e4, 'po resecie zwykły lot przy kukłach');
  assert.equal(S.rozkaz('jedz').ok, false);
  assert.ok(S.rozkaz('start').ok); S.krok(5); assert.ok(S.blad() < 1e-6);
  S.rozkaz('jedz'); S.krok(300);
  assert.equal(S.rozkaz('trasa', null).ok, false, 'w biegu trasy się nie zabiera');
  assert.ok(S.rozkaz('start').ok); S.krok(1); assert.deepEqual([tor.s, tor.v, tor.stan], [S.T.sStart, 0, 'czeka']);
  // narzędzie albo taran pokazowy przestawia okręt: tor go nie ściąga z powrotem
  S.g.ustawPoze(100, 200, 0, 0); S.krok(2);
  assert.equal(tor.stan, null); assert.ok(dl(S.zero()[0] - 100, S.zero()[1] - 200) < 5);
  assert.ok(S.rozkaz('start').ok && S.rozkaz('trasa', null).ok); assert.equal(sc.tor, null); S.krok(2);
  assert.equal(S.rozkaz('trasa', { ...S.d, kat: NaN }).ok, false);
});

test('duch: kukła na drodze platformy nie styka się z okrętem', () => {
  const S = naTorze(R60, 'Planeta 21', { kukly: ['bellator'] }), { sc } = S, k = sc.kukly[0];
  k.ustawPoze(...S.ma(), S.wy.kurs + 1);
  S.krok(30); S.rozkaz('jedz'); S.krok(30);
  assert.ok(S.blad() < 1e-3);
  assert.equal(k.zerwLicz, 0); assert.equal(S.g.zerwLicz, 0); assert.equal(k.stan.licz.oderwane, 0);
  const p = k.model.bodies[0]; assert.ok(dl(p.vel.x, p.vel.y, p.vel.z) < 1);
});

/** Przecięcie kadłuba w pół: wszystkie belki przez płaszczyznę x = `x` modelu. */
function przetnij(ok, x) {
  const P = ok.model.P0, L = [];
  for (let e = 0; e < ok.sz.a.length; e++) if ((P[ok.sz.a[e] * 3] < x) !== (P[ok.sz.b[e] * 3] < x)) L.push(e);
  ok.model.zerwijBelki(L); ok.wymusBelki = true;
}
const skonczone = (S) => S.g.model.bodies.every((b) => [b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, b.angVel.x, b.angVel.y, b.angVel.z, b.quat.w].every(Number.isFinite)) && S.zero().every(Number.isFinite);

test('rozpad i śmierć w biegu: oderwana część odlatuje, reszta jedzie dalej; zabity okręt schodzi z toru', () => {
  // mała część: okręt żyje i dojeżdża dokładnie po osi, mimo że środek masy uciekł
  const S = naTorze(), { sc, tor } = S;
  S.rozkaz('jedz'); S.krok(480);
  przetnij(S.g, S.g.d.obrys.x1 - 180); S.krok(120);
  assert.ok(S.g.model.bodies.length > 1 && !S.g.zniszczony, `części ${S.g.model.bodies.length}`);
  const h = S.g.model.ramaM.sh; assert.ok(dl(...h) > 1, 'środek masy się przesunął');
  let blad = 0; while (tor.trzyma) { S.krok(); if (tor.trzyma) blad = Math.max(blad, S.blad()); }
  assert.ok(blad < 5e-3 && skonczone(S), `błąd ${blad}`);      // przesunięty środek masy na zakrzywionym zejściu: kilka milimetrów
  assert.ok(Math.abs(dl(S.b.vel.x, S.b.vel.y, S.b.vel.z) - 500) < 2);
  // uszkodzony okręt wraca na platformę: także wtedy na osi leży początek modelu
  S.rozkaz('start'); assert.ok(S.blad() < 1e-6); S.krok(3); assert.ok(S.blad() < 1e-6 && tor.trzyma);

  // przecięty w pół: ginie, stan toru znika w tym samym kroku, w którym okręt zostaje wrakiem
  const P = naTorze(); P.rozkaz('jedz'); P.krok(600);
  przetnij(P.g, 0);
  let n = 0; while (!P.g.zniszczony && n++ < 240) P.krok();
  assert.ok(P.g.zniszczony); P.krok();
  assert.deepEqual([P.tor.stan, P.tor.trzyma], [null, false]);
  P.krok(120); assert.ok(skonczone(P) && dl(P.b.vel.x, P.b.vel.y, P.b.vel.z) < 700, 'wrak nie leci dalej 30 km/s');
  assert.equal(P.rozkaz('start').ok, false);
  P.sc.reset(); assert.ok(P.rozkaz('start').ok); P.krok(2); assert.ok(P.blad() < 1e-6);

  // śmierć od rdzenia reaktora
  const D = naTorze(); D.rozkaz('jedz'); D.krok(300);
  D.sc.wnetrznosci.stan(D.g).hp = 0; D.krok(3);
  assert.ok(D.g.zniszczony && D.tor.stan === null && skonczone(D));
});

test('część odległa o tysiąc km nie psuje par styku: bliski okręt dostaje parę, daleki nie', () => {
  const S = naTorze(R60, 'Planeta 21', { kukly: ['bellator'] }), { sc } = S, k = sc.kukly[0];
  przetnij(S.g, S.g.d.obrys.x1 - 180); S.krok(60);
  const cz = S.g.model.bodies.slice(1); assert.ok(cz.length);
  for (const b of cz) { b.pos.x += 1e6; b.pos.y -= 4e5; }
  k.ustawPoze(...S.ma(), 0); S.krok(2);
  assert.equal(sc.pary.length, 1);
  k.ustawPoze(S.zero()[0] - 1e7, 0, 0, 0); S.krok(2);
  assert.equal(sc.pary.length, 0);
});

test('worker i lustro: rozkazy toru, `torStan` strony, napęd odmawia; bez trasy pakiet nie ma pola toru', async () => {
  const odp = [], byl = globalThis.self;
  globalThis.self = { postMessage: (m) => odp.push(structuredClone(m)) };
  try {
    await import('../src/okrety-szkielet/fizyka.worker.js');
    let id = 1;
    const wyslij = (m) => { odp.length = 0; self.onmessage({ data: structuredClone({ id: id++, ...m }) }); assert.ok(odp.length === 1 && odp[0].typ !== 'blad', odp[0]?.blad); return odp[0]; };
    const opcje = { ...OPCJE, gracz: 'custos', kukly: [] }, lu = new R60.ScenaSzkieletu({ custos: model(R60, 'custos') }, { ...opcje, lustro: true });
    wyslij({ typ: 'init', surowe: { custos: surowe('custos') }, opcje });
    const rozkaz = (nazwa, ...args) => { const m = wyslij({ typ: 'rozkaz', nazwa, args }); if (nazwa === 'reset') lu.reset(); R60.zastosujKrok(lu, m.krok); R60.zastosujPaczke(lu, m.paczka); return m.wynik; };
    const kroki = (n) => { const m = wyslij({ typ: 'kroki', n, wejscie: {} }); for (const k of m.kroki) R60.zastosujKrok(lu, k); R60.zastosujPaczke(lu, m.paczka); return m; };
    assert.ok(!('tor' in kroki(1).kroki[0])); assert.equal(lu.torStan, null);
    assert.equal(rozkaz('tor', 'start').ok, false, 'bez trasy nie ma toru');
    const d = dane('Ziemia'), T = utworzTrase21(d);
    assert.ok(rozkaz('tor', 'trasa', d).czas > 44);
    assert.equal(lu.torStan.stan, null);
    assert.ok(rozkaz('tor', 'start').ok);
    assert.deepEqual([lu.torStan.stan, lu.torStan.uchwyt, lu.torStan.s], ['czeka', 0, T.sStart], 'w wyrzutni uchwyty są otwarte');
    assert.ok(rozkaz('tor', 'jedz').ok); kroki(30);
    assert.ok(lu.torStan.v === 0 && lu.torStan.uchwyt > .4 && lu.torStan.uchwyt < .5, 'najpierw zamykają się uchwyty'); assert.equal(rozkaz('zasilanie', 'okret', true), false); assert.equal(lu.gracz.shipPower.state, 3); kroki(94);
    const m = kroki(6);
    assert.ok(m.kroki.every((k, i) => i === 0 || k.tor.s > m.kroki[i - 1].tor.s), 'każdy krok paczki ma swój stan');
    kroki(600);
    assert.equal(lu.torStan.stan, 'jedzie'); assert.ok(lu.torStan.v > 29000 && lu.torStan.czas > 10);
    const wy = T.poza(lu.torStan.s, 0, 0, {}), r = lu.gracz.model.ramaM, c = lu.gracz.d.com;
    const z = [0, 3, 6].map((q, i) => r.o[i] - r.R[q] * c[0] - r.R[q + 1] * c[1] - r.R[q + 2] * c[2]);
    assert.ok(dl(z[0] - wy.x - d.x, z[1] - wy.y - d.y, z[2] - wy.z) < 1e-3, 'okręt lustra leży na trasie');
    assert.ok(Math.abs(dl(lu.gracz.model.bodies[0].vel.x, lu.gracz.model.bodies[0].vel.y, lu.gracz.model.bodies[0].vel.z) - lu.torStan.v) < 130, 'lustro zna prawdziwą prędkość');
    for (const co of ['warp', 'hiper', 'lec']) assert.equal(rozkaz('naped', co), BLOKADA_TORU);
    assert.equal(lu.napedStan.komunikat, BLOKADA_TORU);
    rozkaz('reset', {}); assert.equal(lu.torStan.stan, null);
    assert.ok(rozkaz('tor', 'trasa', null).ok); assert.equal(lu.torStan, null);
  } finally { globalThis.self = byl; }
});
