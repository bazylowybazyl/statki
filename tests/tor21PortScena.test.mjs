// Kolej z lewego pokładu w prawdziwej scenie fizyki: zamówienie i dokowanie czterech kadłubów, rezygnacja w każdej fazie, cały obieg PORT → Palma Nova → port, puste tory przed graczem,
// wezwanie z losowych miejsc, zapowiedź czasu, rozkazy i migawka. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkty 6, 7, 8, 13 i 16. Prześwity: `tor21Port.test.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { POWER_OFF, POWER_ON, powerStateOf } from '../src/game/shipPower.js';
import { KLAPA_KOLEJKI, nrDrogi } from '../src/game/tor21/trasa21.js';
import { WYRZUT_PORT } from '../src/game/tor21/tunelA21.js';
import { kadlubDokowania } from '../src/okrety-szkielet/naped/dokowaniePokladu.js';
import { BLOKADA_TORU, blokadaToru, krokToru } from '../src/okrety-szkielet/naped/tor.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { TESTY_DLUGIE } from './helpers/dlugie.mjs';
import { KADLUBY, modelOkretu, scenaToru } from './helpers/scenaToru.mjs';

const dl = (...v) => Math.sqrt(v.reduce((n, x) => n + x * x, 0)), SOJUSZNIK = { wojskowy: 1, reputacja: 60 };
/** Odległość początku modelu od osi szyny w drodze `s` [m]. */
const odOsi = (S, s) => { const p = S.T.poza(s, 0, S.H.nad, {}), z = S.zero(); return dl(z[0] - p.x - S.d.x, z[1] - p.y - S.d.y, z[2] - p.z); };
/** Największe przyspieszenie [m/s²] i przyspieszenie kątowe [rad/s²] ciała, dopóki prowadzi je stacja. */
function miernik(S) { let v0 = null, q0 = null; const w = { a: 0, om: 0, krok() { const { vel: v, angVel: q } = S.b; if (S.tor.prowadzi && v0) { w.a = Math.max(w.a, dl(v.x - v0[0], v.y - v0[1], v.z - v0[2]) * 60); w.om = Math.max(w.om, dl(q.x - q0[0], q.y - q0[1], q.z - q0[2]) * 60); } v0 = S.tor.prowadzi ? [v.x, v.y, v.z] : null; q0 = [q.x, q.y, q.z]; } }; return w; }

// AGENT: próg to kilka pojedynczych liczb zapakowanych na granicy funkcji (po 16 B), a nie obiekty: nowy obiekt albo tablica w kroku przekracza go od razu. Test stoi pierwszy,
// zanim inne przyzwyczają silnik do czterech kadłubów naraz.
test('cały krok toru nie tworzy obiektów: przy stacji, przy długim odcinku, daleko od kolei i w jeździe', async () => {
  const S = scenaToru('custos'), { sc, tor } = S, mierz = async (co, prog, f, n = 6000) => { const b = await untilSteady(() => allocatedBytes(f, n), (x) => x / n < prog, { warm: () => { for (let i = 0; i < 6000; i++) f(i); } }); assert.ok(b / n < prog, `${co}: ${(b / n).toFixed(0)} B na krok`); };
  await mierz('przy stacji', 220, () => krokToru(sc, 1 / 60)); S.ustaw(112000, 0, 0, 0, 0); S.krok(2); await mierz('przy M2', 320, () => krokToru(sc, 1 / 60)); S.ustaw(1.2e7, 0, 0, 0, 0); S.krok(2); await mierz('daleko', 100, () => krokToru(sc, 1 / 60));
  S.ustaw(-14110, 0, 0, 0, 0); S.krok(3); S.rozkaz('zamow', SOJUSZNIK); S.do(() => S.faza() === 'gotowy'); S.rozkaz('jedz'); S.do(() => tor.v > 0, 5); const s0 = tor.s, p = S.b.pos;
  await mierz('w jeździe', 380, () => { krokToru(sc, 1 / 60); if (nrDrogi(tor.s) === 0 && tor.s > 1.2e6) { tor.s = s0; tor.v = .5; tor.stan = 'jedzie'; } p.x += tor.wyj.vx / 60; p.y += tor.wyj.vy / 60; p.z += tor.wyj.vz / 60; S.g.model.liczRame(); });
});

test('kadłuby z testów prześwitów to prawdziwe modele: obrys co do metra', () => {
  for (const [k, h] of Object.entries(KADLUBY)) { const S = scenaToru(k), q = kadlubDokowania(S.g.d); for (const n of ['x0', 'x1', 'z0', 'z1', 'pol', 'dlg']) assert.ok(Math.abs(q[n] - h[n]) < 1, `${k}.${n}: ${q[n]} i ${h[n]}`); }
  assert.ok(modelOkretu('atlas'));
});

for (const [okret, o] of [['custos', { s: -18000, psi: -Math.PI / 2 }], ['jacht-tn', { s: -10500, y: -700, z: -900, psi: Math.PI, v: 250 }], ['atlas', { s: -18000, v: 500 }], ['supercapital-tn', { s: 97000, v: 300, psi: 3 }]]) test(`${okret} z km ${o.s / 1e3}: stacja prowadzi bez szarpnięć i blokuje napęd, okręt leży dokładnie na platformie i gaśnie, a zapowiedź czasu się zgadza`, () => {
  const S = scenaToru(okret, o), { tor } = S, k0 = S.kolejka(); assert.ok(k0.wezwanie.wolno, k0.wezwanie.powod); const w = S.rozkaz('zamow', { ...SOJUSZNIK, cel: 'PN' }); assert.ok(w.ok, w.powod); const k1 = S.kolejka(), m = miernik(S); assert.ok(Math.abs(k1.czas - k0.czas) < .6, 'panel mówi to samo przed zamówieniem i po nim');
  const t = S.do(() => { m.krok(); if (tor.prowadzi) assert.equal(blokadaToru(S.sc, 'warp'), BLOKADA_TORU); return tor.trzyma; }, 40, 'na platformie');
  assert.ok(Math.abs(t - k1.czas) < 5 || t < k1.czas, `zapowiedź ${k1.czas.toFixed(1)} s, naprawdę ${t.toFixed(1)}`); assert.ok(t <= 32); assert.ok(m.a < 330 && m.om < .4, `przyspieszenie ${m.a.toFixed(0)} m/s², ${m.om.toFixed(2)} rad/s²`);
  S.do(() => S.faza() === 'gotowy', 4); assert.equal(powerStateOf(S.g), POWER_OFF); assert.ok(odOsi(S, tor.st.slot) < 1e-3, `od osi ${odOsi(S, tor.st.slot)} m`); assert.ok(Math.abs(S.R[6]) < 1e-5 && Math.abs(S.R[7]) < 1e-5);
  S.do(() => tor.st.kol.wolna(), 20); assert.ok(S.rozkaz('jedz').ok); S.krok(4); assert.ok(tor.v > 0 && !tor.st.kol.gracza() && !tor.st.kol.pustaPlatforma());
});

test('rezygnacja w każdej fazie: stery wracają nad kanałem, okręt jest włączony i nie dryfuje na pokład, platforma chowa się do windy', () => {
  for (const okret of ['custos', 'atlas']) for (const [faza, kroki] of [['naprowadza', 60], ['naprowadza', 330], ['naprowadza', 540], ['opada', 30], ['opada', 250], ['wpina', 0], ['gotowy', 0], ['ruszyla', 0]]) {
    const S = scenaToru(okret), { tor } = S, opis = `${okret}, ${faza} + ${kroki}`; assert.ok(S.rozkaz('zamow', SOJUSZNIK).ok);
    if (faza === 'ruszyla') { S.do(() => S.faza() === 'gotowy' && tor.st.kol.wolna(), 60); S.rozkaz('jedz'); S.krok(30); assert.equal(S.rozkaz('rezygnuj').ok, false, 'platforma już jedzie'); continue; }
    S.do(() => S.faza() === faza, 40, opis); S.krok(kroki); const m = miernik(S); assert.ok(S.rozkaz('rezygnuj').ok, opis); S.do(() => { m.krok(); return !tor.prowadzi && !tor.stan; }, 20, opis);
    assert.ok(m.a < 330, `${opis}: ${m.a.toFixed(0)} m/s²`); const y0 = tor.gdzie.y; assert.ok(y0 < 760, `${opis}: stery oddane na boku ${y0.toFixed(0)}`); assert.equal(S.faza(), null); let bok = 0; for (let i = 0; i < 600; i++) { S.krok(); bok = Math.max(bok, tor.gdzie.y); } assert.ok(bok < 850, `${opis}: okręt dryfuje do boku ${bok.toFixed(0)}`);
    assert.equal(powerStateOf(S.g), POWER_ON); const k = S.g.kurs(); S.sc.wejscie.lewo = true; S.krok(60); S.sc.wejscie.lewo = false; assert.ok(Math.abs(S.g.kurs() - k) > .02, `${opis}: stery działają`); S.krok(900); assert.ok(!tor.st.kol.gracza() && !tor.st.kol.pustaPlatforma() && tor.st.kol.winda.w === 0, `${opis}: winda zamknięta`);
  }
});

test('cały obieg fregatą i dookoła Atlasem: nikt nie wjeżdża na tor główny przed graczem, kolejka przy Bramie stoi z zamkniętą klapą, a po powrocie okręt leci kanałem do R01', () => {
  const klapa = (S) => KLAPA_KOLEJKI.przeslo * S.T.o.krok + KLAPA_KOLEJKI.od;
  /** Od zamówienia do puszczenia: pilnuje torów przed graczem w każdym kroku. */
  const jedz = (S, dane, czas) => {
    const { tor, T } = S, A = tor.stacje.find((q) => q.id === 'A'), sK = klapa(S); assert.ok(S.rozkaz('zamow', { ...SOJUSZNIK, ...dane }).ok); S.do(() => S.faza() === 'gotowy' && tor.st.kol.wolna(), 70, 'gotowy'); const z = S.rozkaz('jedz'); assert.ok(z.ok); let n = 0, wTunelu = 0, blad = 0;
    while (tor.trzyma) {
      S.krok(); assert.ok(n++ < 130 * 60, 'jazda się nie kończy'); if (!tor.trzyma) break; const nr = nrDrogi(tor.s), s = T.sRingu(tor.s); if (n % 30 === 0) blad = Math.max(blad, odOsi(S, tor.s));
      if (nr >= 3) { wTunelu++; assert.ok(!A.kol.czynna && A.kol.lista.length === 0, `kolejka przy Bramie wjeżdża na tor główny, gracz na km ${(s / 1e3).toFixed(0)}`); }
      if (nr === 4 && Math.abs(s - sK) < 60000) assert.ok(!A.kol.czynna, 'klapa otwarta przed graczem'); assert.ok(!(nr === 1 && tor.hamuje));
      // statki kolejek na pokładzie mają własną szynę i kończą za wrotami, więc żaden nie jest na osi toru głównego
      for (const q of tor.stacje) if (q.rodzaj === 'poklad' && q.kol.czynna) for (const e of q.kol.lista) assert.equal(e.y, 4700);
    }
    assert.ok(Math.abs(n / 60 - czas) < 3, `jazda ${(n / 60).toFixed(1)} s`); assert.ok(Math.abs(z.zostalo - n / 60) < .5, `zapowiedź ${z.zostalo.toFixed(1)}`); assert.ok(blad < .02, `od osi ${blad} m`); assert.ok(wTunelu > 600); assert.equal(powerStateOf(S.g), POWER_ON, 'stery wracają do okrętu, który pracuje');
  };
  const S = scenaToru('custos'), { tor, T } = S; jedz(S, { cel: 'PN' }, 69); assert.ok(Math.abs(T.sRingu(tor.pusta.s) - T.sKorony) < 60); assert.ok(Math.abs(dl(S.b.vel.x, S.b.vel.y) - 490) < 25);
  // stacja w Palma Nova sama wraca do gry, gdy pusta platforma schowa się pod dnem; cel podróży zostaje zapamiętany
  S.sc.wejscie.wstecz = true; S.krok(400); S.sc.wejscie.wstecz = false; assert.equal(tor.st.id, 'B'); assert.equal(S.migawka().cel, 'PN'); S.ustaw(2e8 - 3000, 0, 0, 0, 0); S.krok(60);
  jedz(S, {}, 64); assert.equal(nrDrogi(tor.pusta.s), 4); assert.ok(Math.abs(T.sRingu(tor.pusta.s) - WYRZUT_PORT.korona) < 60, 'puszczony na km 24,6'); const m = { x: S.zero()[0] - S.d.x, y: S.zero()[1] - S.d.y }, r = dl(m.x, m.y), a = Math.atan2(m.y, m.x); assert.ok(Math.abs(r - T.o.r) < 5); assert.ok((S.b.vel.x * -Math.sin(a) + S.b.vel.y * Math.cos(a)) > 400, 'dziobem w stronę malejącej drogi, do R01');
  let t = 0; while (tor.pusta && t++ < 60 * 60) S.krok(); assert.ok(!tor.pusta && t / 60 < 40, 'pusta platforma znika we wrotach zajezdni'); assert.ok(Math.abs(S.zero()[2]) < 5, 'mały okręt wrócił na płaszczyznę gry'); assert.equal(tor.st.id, 'PORT');
  const P = scenaToru('atlas'); jedz(P, { cel: 'dookola' }, 97.5); assert.equal(nrDrogi(P.tor.pusta.s), 4); assert.equal(P.migawka().cel, 'dookola'); assert.ok(Math.abs(P.zero()[2]) < 5);
});

test('kierunki i cele: E zmienia cel aż do zwrotnicy, tajnego zjazdu i nieznanego celu rdzeń odmawia tymi samymi słowami, przy Bramie i w Palma Nova stacje działają jak dotąd', () => {
  const S = scenaToru('custos'), { tor, T } = S; assert.deepEqual([S.migawka().cel, S.migawka().wyjscie], ['PN', 'port']); assert.equal(S.rozkaz('zamow', { ...SOJUSZNIK, cel: 'Zapadlisko' }).powod, 'Nie ma takiego celu'); assert.ok(!tor.zam);
  assert.ok(S.rozkaz('zamow', { ...SOJUSZNIK, cel: 'dookola' }).ok); S.do(() => S.faza() === 'gotowy' && tor.st.kol.wolna(), 40); assert.equal(tor.wybor, 'prosto'); const z0 = S.rozkaz('jedz').zostalo; S.krok(600);
  assert.deepEqual(S.rozkaz('kierunek', 'stary-pas'), S.rozkaz('kierunek', 'zmyślony')); assert.equal(tor.wybor, 'prosto'); const w = S.rozkaz('kierunek', 'zjazd'); assert.ok(w.ok); assert.ok(tor.zostalo < z0 - 30 && S.migawka().cel === 'PN', 'czas i cel idą za wyborem'); assert.ok(S.rozkaz('kierunek', 'prosto').ok);
  S.do(() => nrDrogi(tor.s) === 0 && tor.s > T.sRozjazdu - 60000, 60); assert.match(S.rozkaz('kierunek', 'zjazd').powod, /Za późno/); S.do(() => nrDrogi(tor.s) === 1, 10); assert.equal(S.rozkaz('kierunek', 'zjazd').powod, 'Nie ma takiego zjazdu'); assert.ok(S.rozkaz('kierunek', 'prosto').ok); assert.equal(tor.wyjscie, 'prosto'); assert.equal(S.migawka().cel, 'dookola', 'wyjście z pasa powrotnego nie zmienia celu');
  const B = scenaToru('custos', { s: 293500 }); assert.equal(B.tor.st.id, 'A'); const k = B.kolejka(); assert.equal(k.rodzaj, 'rampa'); assert.equal(k.wezwanie.najblizej.nazwa, 'Stacja przy Bramie'); assert.ok(B.rozkaz('zamow', SOJUSZNIK).ok);
});

test('wezwanie z losowych miejsc kanału: albo platforma staje najwyżej 6 km od miejsca, w którym okręt wyhamuje, albo panel mówi, co przeszkadza i gdzie jest najbliższe miejsce', () => {
  let r = 77; const los = () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return r / 4294967296; }, S = scenaToru('custos'), { tor, T } = S; let tak = 0, nie = 0; const stacje = new Set();
  // dalej niż 30 km od szyn panelu nie ma
  for (let i = 0; i < (TESTY_DLUGIE ? 120 : 30); i++) {
    const s = -20000 + 275000 * los(), v = los() < .5 ? 0 : 500 * los(), y = 700 * (2 * los() - 1), z = -900 + 1500 * los(); S.ustaw(s, y, z, 0, v); S.krok(3); const k = S.kolejka(), stan = s + v * v / 350;
    if (k?.rodzaj !== 'poklad') { assert.ok(tor.st.id === 'A' || tor.od > 30000, `km ${(s / 1e3).toFixed(1)}: nie ma panelu`); continue; } const N = k.wezwanie.najblizej; assert.ok(Math.abs(N.odleglosc - (N.s - s)) < 60 && N.nazwa.length > 5, `km ${(s / 1e3).toFixed(1)}`);
    if (!k.wezwanie.wolno) { nie++; assert.ok(Math.abs(N.s - stan) > 5900, `km ${(s / 1e3).toFixed(1)}: odmowa, choć miejsce jest blisko`); assert.ok(k.wezwanie.powod.length > 2); const w = S.rozkaz('zamow', SOJUSZNIK); assert.ok(!w.ok && w.powod.includes(k.wezwanie.powod), w.powod); continue; }
    tak++; assert.ok(S.rozkaz('zamow', SOJUSZNIK).ok); assert.ok(Math.abs(tor.st.slot - tor.st.s0 - stan) <= 6001); stacje.add(tor.st.id); const zap = S.kolejka().czas, t = S.do(() => tor.trzyma, 40, `km ${(s / 1e3).toFixed(1)}`); assert.ok(t < 33 && Math.abs(t - zap) < 5, `km ${(s / 1e3).toFixed(1)}: ${t.toFixed(1)} s, zapowiedź ${zap.toFixed(1)}`); assert.ok(odOsi(S, tor.st.slot) < .01);
    S.ustaw(2e6, 0, 0, 0, 0); S.krok(3); assert.equal(tor.stan, null);
  }
  assert.ok(tak >= 12 && nie >= 4 && stacje.size >= 4, `${tak} tak, ${nie} nie, ${[...stacje]}`); assert.ok(T.siec);
});

test('mała reputacja: okręt czeka już na platformie, a zapowiedziany czas zgadza się co do 5 s; poza kanałem zamówienie przepada', () => {
  for (const [s, reputacja] of [[-16000, 0], [120000, -30], [86000, 25]]) { const S = scenaToru('jacht-tn', { s, klient: { wojskowy: 0, reputacja } }), k = S.kolejka(); assert.ok(k.przede > 0 && k.czas <= 60); assert.ok(S.rozkaz('zamow', { wojskowy: 0, reputacja }).ok); const zap = S.kolejka().czas; const t = S.do(() => S.tor.trzyma && S.tor.st.kol.wolna(), 70, 'droga wolna'); assert.ok(Math.abs(t - zap) < 5, `${zap.toFixed(1)} i ${t.toFixed(1)}`); assert.ok(t <= 60); assert.ok(S.rozkaz('jedz').ok); }
  const S = scenaToru('custos'); assert.equal(S.rozkaz('zamow', { wojskowy: 1, reputacja: -90 }).powod, 'Terra Nova odmawia przejazdu'); S.ustaw(-14110, 0, 2500, 0, 0); S.krok(2); assert.match(S.rozkaz('zamow', SOJUSZNIK).powod, /Podleć nad kanał/); assert.equal(S.kolejka().wezwanie.powod, 'poza kanałem');
});

test('migawka: pola z punktu 13 umowy, same liczby i napisy, statki na obu szynach, winda 0…1', () => {
  const S = scenaToru('atlas'), k = S.migawka().kolejka; assert.deepEqual([k.stacja, k.rodzaj, k.cel, k.faza, k.wStrefie, k.blisko], ['PORT', 'poklad', 'PN', null, true, true]); assert.deepEqual(Object.keys(k.wezwanie), ['wolno', 'powod', 'najblizej']); assert.deepEqual(Object.keys(k.wezwanie.najblizej), ['s', 'odleglosc', 'nazwa']); assert.deepEqual([k.winda.length, k.winda[1], k.winda[2]], [3, 2900, 0]);
  assert.ok(k.statki.length >= 5 && k.statki.every((w) => typeof w[0] === 'string' && w.length === 6 && w.slice(1).every(Number.isFinite) && w[2] === 4700)); assert.equal(k.plyta, null);
  S.rozkaz('zamow', SOJUSZNIK); S.krok(150); const w = S.migawka().kolejka; assert.ok(w.winda[2] > 0 && w.winda[2] < 1); assert.ok(w.plyta.length === 5 && w.plyta[1] === 2900 && w.plyta[2] < -100, 'platforma jest jeszcze w windzie'); S.do(() => S.faza() === 'opada', 30); assert.ok(Math.abs(S.migawka().kolejka.plyta[2]) < 1e-9); assert.equal(S.migawka().kolejka.winda[2], 1);
  // stacja przy rampie ma te same pola, a dawny ring bez sieci nie dostaje żadnego nowego
  const D = scenaToru('custos'); assert.ok(['cel', 'wyjscie'].every((n) => n in D.migawka())); D.rozkaz('trasa', { ...D.d, siec: null }); D.krok(2); const m = D.migawka(); assert.ok(!('cel' in m) && !('wyjscie' in m)); assert.equal(m.kolejka, null); assert.deepEqual(D.sc.tor.stacje.map((q) => q.id), ['A', 'B']);
});
