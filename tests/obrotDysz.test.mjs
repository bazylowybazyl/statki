// Obrót kadłuba gracza strzałkami z FIZYKI (prośba użytkownika 2026-12-21: „czy to skręcanie strzałkami jest fizyczne —
// silnikowe? mam wrażenie, że hardcoded i fake”): moment dysz manewrowych (rozstaw z modelu, siła z modelu lotu) przez
// bezwładność kadłuba z mas węzłów → przyspieszenie kątowe; stabilizacja (domyślnie wł. — decyzja użytkownika 2026-12-21)
// hamuje i trzyma ustawienie, bez niej obrót trwa; uszkodzone i odcięte dysze osłabiają obrót; ster dysz dla obrazu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { DYSZE_MODELI } from '../src/okrety-szkielet/modele.js';
import { PION, utworzLot } from '../src/okrety-szkielet/lot.js';
import { kierunekDyszy, momentDyszy, momentJednostkowy, skosna, udzialDyszy, PROG_POMOCY } from '../src/okrety-szkielet/momentDysz.js';
import { sterujKadlubem, obrocKadlub } from '../src/okrety-szkielet/obrotKadluba.js';
import { rozkazZasilania } from '../src/okrety-szkielet/naped/zasilanie.js';
import { rozkazLotu } from '../src/okrety-szkielet/aerodynamika.js';

const d = await daneModelu('atlas');
const DEG = Math.PI / 180, dt = 1 / 60;

function scena(o = {}) {
  const sc = new ScenaSzkieletu({ atlas: d }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  sc.wnetrznosci.ustaw(true);
  sc.ustawObrot(o);
  const g = sc.gracz, b = g.model.bodies[0];
  g.ustawPoze(0, 0, 0, Math.PI / 2, 0, 0, 0);
  sc.krok();
  const R = () => g.model.D._refreshRot(b);
  const przechyl = () => Math.atan2(R()[7], R()[8]);
  const kat = () => Math.asin(R()[6]);
  const w = sc.wejscie;
  const lec = (sek, klawisz = null) => {
    for (const k in w) w[k] = false;
    if (klawisz) w[klawisz] = true;
    for (let n = Math.round(sek / dt); n > 0; n--) sc.krok();
    if (klawisz) w[klawisz] = false;
  };
  /** Trzyma klawisz, aż warunek; zwraca czas [s]. */
  const trzymaj = (klawisz, warunek, maks = 20) => {
    for (const k in w) w[k] = false;
    w[klawisz] = true;
    let n = 0;
    while (!warunek() && n < maks / dt) { sc.krok(); n++; }
    w[klawisz] = false;
    return n * dt;
  };
  const stoi = () => Math.abs(b.angVel.x) + Math.abs(b.angVel.y) + Math.abs(b.angVel.z) < 2e-3;
  const czekaj = (warunek, maks = 20) => { let n = 0; while (!warunek() && n < maks / dt) { sc.krok(); n++; } return n * dt; };
  return { sc, g, b, R, przechyl, kat, lec, trzymaj, czekaj, stoi };
}

/** Spacja (rozkaz `poziom` — jak w grze: `rozkazLotu` w kosmosie poziomuje kadłub). */
function wyrownaj(S) { assert.ok(rozkazLotu(null, 'poziom', S.sc.lot)); }

/**
 * Beczka o 90°: trzymanie do 45° (rozpędzanie — czysty moment dysz / bezwładność), hamowanie dyszami do tempa < 0,01 rad/s
 * (bez ogona regulatora przy samym kącie zadanym) i kąt, na którym okręt staje.
 */
function beczka90(S, klawisz = 'beczkaP') {
  const z = klawisz === 'beczkaP' ? 1 : -1;
  const t = S.trzymaj(klawisz, () => z * S.przechyl() >= 45 * DEG);
  const t2 = S.czekaj(() => Math.hypot(S.b.angVel.x, S.b.angVel.y, S.b.angVel.z) < 0.01);
  S.czekaj(S.stoi);
  return { rozped: t, czas: t + t2, kat: z * S.przechyl() };
}

test('moment z dysz i bezwładność: budżet osi z rozstawu dysz, siły modelu lotu i tensora z mas węzłów', () => {
  const S = scena();
  const m = S.sc.momentDysz, b = S.b, A = m.alfa;
  assert.equal(m.n, DYSZE_MODELI.atlas.pion.length + DYSZE_MODELI.atlas.bok.length);
  assert.equal(m.zywe, m.n);
  // ręcznie: beczka w lewo (oś X−) — górne dysze lewej burty pchają w dół, dolne prawej w górę: Σ |y| · F
  const com = d.com, Fv = b.mass * PION.przysp / 6;
  let tau = 0;
  for (const w of DYSZE_MODELI.atlas.pion) {
    const y = w.y - com[1];
    if ((w.nz > 0 && y > 0) || (w.nz < 0 && y < 0)) tau += Math.abs(y) * Fv;
  }
  assert.ok(Math.abs(A[1] - tau * b.invInertiaLocal[0]) < 1e-9 * A[1], `X− ${A[1]} ≠ ${tau * b.invInertiaLocal[0]}`);
  // długi kadłub: beczka najłatwiejsza, pochylenie trudniejsze, zwrot (same boczne) najtrudniejszy
  for (const a of A) assert.ok(a > 0);
  assert.ok(A[0] > 2.5 * A[2] && A[2] > 1.5 * A[4], `beczka ${A[0] / DEG}, pochylenie ${A[2] / DEG}, zwrot ${A[4] / DEG} °/s²`);
  // Atlas (rzadki, masy z gry): ~62°/s² beczka, ~19–20°/s² pochylenie, ~10°/s² zwrot
  assert.ok(Math.abs(A[0] / DEG - 62.5) < 3 && Math.abs(A[3] / DEG - 18.9) < 1.5 && Math.abs(A[4] / DEG - 10.4) < 1);
});

test('czas beczki o 90° zależy od dysz i bezwładności: 2 × bezwładność → √2 × czas', () => {
  const pelna = beczka90(scena());
  const S = scena();
  const I = S.b.invInertiaLocal;
  for (let i = 0; i < 9; i++) I[i] *= 0.5;          // kadłub o podwójnej bezwładności (te same dysze)
  const ciezka = beczka90(S);
  assert.ok(Math.abs(pelna.kat - Math.PI / 2) < 0.02 && Math.abs(ciezka.kat - Math.PI / 2) < 0.02, `staje na ${pelna.kat / DEG}°, ${ciezka.kat / DEG}°`);
  const kr = ciezka.rozped / pelna.rozped, k = ciezka.czas / pelna.czas;
  assert.ok(Math.abs(kr - Math.SQRT2) < 0.03, `rozpędzanie do 45° ${pelna.rozped.toFixed(2)} → ${ciezka.rozped.toFixed(2)} s (× ${kr.toFixed(3)})`);
  assert.ok(Math.abs(k - Math.SQRT2) < 0.1, `90° ${pelna.czas.toFixed(2)} → ${ciezka.czas.toFixed(2)} s (× ${k.toFixed(3)})`);
});

test('stabilizacja włączona: po puszczeniu dysze hamują i trzymają ustawienie; wyłączona — obrót trwa', () => {
  const S = scena();
  S.lec(0.8, 'beczkaP');
  const w0 = Math.abs(S.b.angVel.y);
  assert.ok(w0 > 0.5, `tempo beczki ${w0}`);
  const t = S.czekaj(() => Math.abs(S.b.angVel.y) < 0.05 * w0);
  assert.ok(t > 0.6 && t < 1.1, `hamowanie dyszami ${t} s (jak rozpędzanie)`);
  S.czekaj(S.stoi);
  const f0 = S.przechyl();
  S.lec(3);
  assert.ok(Math.abs(S.przechyl() - f0) < 0.002, 'trzyma ustawienie');

  const B = scena({ stabilizacja: false });
  B.lec(0.8, 'beczkaP');
  const v0 = B.b.angVel.y, f1 = B.przechyl();
  B.lec(1);
  // bez stabilizacji nic nie hamuje (tłumienie silnika belek skompensowane — próżnia)
  assert.ok(Math.abs(B.b.angVel.y - v0) < 1e-3 * Math.abs(v0), `tempo ${v0} → ${B.b.angVel.y}`);
  assert.ok(Math.abs(B.przechyl() - f1 - v0) < 0.02, 'obraca się dalej tym samym tempem');
  assert.equal(B.sc.sterDysz.beczka, 0, 'dysze nie pracują po puszczeniu');
  // przeciwna strzałka wyhamowuje; włączenie stabilizacji zatrzymuje płynnie
  B.sc.ustawObrot({ stabilizacja: true });
  assert.ok(B.czekaj(B.stoi) < 1.5);
  const f2 = B.przechyl();
  B.lec(2);
  assert.ok(Math.abs(B.przechyl() - f2) < 0.002);
  // A/D bez stabilizacji też się nie wygasza samo
  const C = scena({ stabilizacja: false });
  C.lec(1, 'lewo');
  const om = C.b.angVel.z;
  C.lec(1);
  assert.ok(om > 0.05 && Math.abs(C.b.angVel.z - om) < 0.02 * om, `kurs ${om} → ${C.b.angVel.z}`);
});

test('stabilizacja trzyma też kurs: beczka zaczęta przy hamującym pochyleniu i wyrównanie nie skręcają okrętu', () => {
  // ta sama kolejność co scena `beczka` narzędzia (`atlas-planeta21.mjs --ladowanie --kadry beczka`): dziób w dół,
  // od razu beczka w lewo na plecy, wyrównanie Spacją — oś obrotu musi nadążać za dziobem (moment zwrotu, słabe dysze)
  const S = scena(), kurs = () => Math.atan2(S.R()[3], S.R()[0]), k0 = kurs();
  S.trzymaj('dziobDol', () => S.kat() < -0.16);
  let maks = 0;
  const w = S.sc.wejscie;
  w.beczkaL = true;
  for (let n = 0; n < 600 && Math.abs(S.przechyl()) < 1.9; n++) { S.sc.krok(); maks = Math.max(maks, Math.abs(kurs() - k0)); }
  w.beczkaL = false;
  S.czekaj(() => Math.cos(S.przechyl()) < -0.99);
  for (let n = 0; n < 120; n++) { S.sc.krok(); maks = Math.max(maks, Math.abs(kurs() - k0)); }
  assert.ok(maks < 0.5 * DEG && Math.abs(kurs() - k0) < 0.05 * DEG, `skręt w beczce: najwięcej ${(maks / DEG).toFixed(3)}°, na plecach ${((kurs() - k0) / DEG).toFixed(3)}°`);
  wyrownaj(S);
  S.czekaj(() => Math.abs(S.kat()) < 0.002 && Math.abs(S.przechyl()) < 0.002 && S.stoi());
  assert.ok(Math.abs(kurs() - k0) < 0.1 * DEG, `po wyrównaniu ${((kurs() - k0) / DEG).toFixed(3)}°`);
  // A/D zmienia kurs dalej normalnie (kurs zadany idzie za modelem lotu), po puszczeniu trzyma nowy
  S.lec(1, 'lewo');
  S.czekaj(() => Math.abs(S.b.angVel.z) < 1e-4);
  const k1 = kurs();
  assert.ok(k1 > k0 + 0.05);
  S.lec(2);
  assert.ok(Math.abs(kurs() - k1) < 0.01 * DEG, 'trzyma nowy kurs');
});

test('uszkodzone dysze osłabiają obrót w swoją stronę, odcięta część kadłuba i brak zasilania też', () => {
  // płyty pod górnymi dyszami lewej burty — oderwane
  const uszkodzona = () => {
    const S = scena(), m = S.sc.momentDysz, zabite = [];
    DYSZE_MODELI.atlas.pion.forEach((w, i) => { if (w.nz > 0 && w.y > 0) zabite.push(m.plyta[i]); });
    for (const o of zabite) S.g.stan.stan[o] = 2;
    S.sc.krok();
    return { S, m, zabite };
  };
  const A0 = Float64Array.from(scena().sc.momentDysz.alfa);
  const { S, m, zabite } = uszkodzona();
  assert.equal(m.zywe, m.n - zabite.length);
  assert.ok(m.alfa[1] < 0.6 * A0[1], `beczka w lewo: ${A0[1] / DEG} → ${m.alfa[1] / DEG} °/s²`);
  assert.ok(Math.abs(m.alfa[0] - A0[0]) < 1e-9, 'w prawo bez zmian (te dysze nie pomagały)');
  const lewo = beczka90(S, 'beczkaL'), cala = beczka90(scena(), 'beczkaL');
  // rozpędzanie w lewo (te dysze) wolniej; hamowanie idzie dyszami drugiej strony (całe) — całość 90° dłużej mniej
  assert.ok(lewo.rozped > 1.3 * cala.rozped, `rozpędzanie w lewo do 45°: ${cala.rozped.toFixed(2)} → ${lewo.rozped.toFixed(2)} s`);
  assert.ok(lewo.czas > cala.czas, `90° w lewo: ${cala.czas.toFixed(2)} → ${lewo.czas.toFixed(2)} s`);
  const prawo = beczka90(uszkodzona().S, 'beczkaP'), prawoCale = beczka90(scena(), 'beczkaP');
  assert.ok(Math.abs(prawo.rozped - prawoCale.rozped) < 0.05, 'w prawo rozpędza się jak całe');

  // dysza na odciętej części kadłuba (węzły płyty poza ciałem głównym) — bez prądu z rdzenia
  const C = scena(), mC = C.sc.momentDysz, mod = C.g.model, M = C.g.d.M;
  const odciete = new Set();
  DYSZE_MODELI.atlas.pion.forEach((w, i) => { if (w.x > 300) { const o = mC.plyta[i]; for (let j = 0; j < M.nRozne[o]; j++) odciete.add(M.rozne[o * 6 + j]); } });
  const ic = mod.indeksCiala.bind(mod);
  mod.indeksCiala = (k) => (odciete.has(k) ? 1 : ic(k));
  C.sc.krok();
  assert.ok(mC.zywe < mC.n && mC.alfa[2] < 0.7 * A0[2] && mC.alfa[3] < 0.7 * A0[3], `pochylenie ${mC.alfa[2] / DEG} / ${mC.alfa[3] / DEG}`);

  // okręt bez zasilania: strzałki nic nie robią, dysze milczą
  const P = scena();
  assert.ok(rozkazZasilania(P.sc, 'okret', false));
  P.lec(1, 'beczkaP');
  assert.ok(Math.abs(P.przechyl()) < 1e-3 && P.sc.sterDysz.beczka === 0);
});

test('ster dysz niesie moment osi: rozpędzanie pełnym, hamowanie przeciwnym; obraz zapala dysze, które go dają', () => {
  const S = scena();
  S.lec(0.5, 'beczkaL');
  assert.ok(S.sc.sterDysz.beczka < -0.99, `beczka w lewo ${S.sc.sterDysz.beczka}`);
  S.lec(0.3);
  assert.ok(S.sc.sterDysz.beczka > 0.5, 'hamowanie — przeciwny moment');
  S.czekaj(S.stoi);
  S.lec(0.5, 'dziobGora');
  assert.ok(S.sc.sterDysz.pochyl < -0.99 && Math.abs(S.sc.sterDysz.beczka) < 0.05, `dziób ku dachowi = moment −Y (${S.sc.sterDysz.pochyl})`);
  // reguła obrazu (`udzialDyszy`, ta sama co budżet): beczka w lewo — górne lewej burty i dolne prawej
  const m = S.sc.momentDysz;
  DYSZE_MODELI.atlas.pion.forEach((w, i) => {
    const pali = udzialDyszy(m.tau, i * 3, m.maks, -1, 0, 0) > 0;
    const y = w.y - d.com[1];
    assert.equal(pali, (w.nz > 0 && y > 0) || (w.nz < 0 && y < 0), `dysza ${i} (${w.x}, ${w.y}, nz ${w.nz})`);
  });
  // dziób w górę: dolne przed środkiem masy (i nad nim — małe ramię, ale ≥ PROG_POMOCY), górne za nim
  DYSZE_MODELI.atlas.pion.forEach((w, i) => {
    const pali = udzialDyszy(m.tau, i * 3, m.maks, 0, -1, 0) > 0;
    const x = w.x - d.com[0];
    assert.equal(pali, (w.nz < 0 && x > 0) || (w.nz > 0 && x < 0), `dysza ${i} (x ${x.toFixed(0)}, nz ${w.nz})`);
  });
  assert.ok(PROG_POMOCY > 0 && PROG_POMOCY < 0.2);
});

test('obrót ustawienia nie zależy od kroku fizyki: 60 i 120 Hz dają ten sam ruch', () => {
  // ciało sztywne na samym kwaternionie (jak `integrate` silnika belek), stały budżet dysz
  function przebieg(h) {
    const s = utworzLot();
    s.alfaDysz = Float64Array.from([1.1, 1.1, 0.35, 0.33, 0.18, 0.18]);
    const b = { angVel: { x: 0, y: 0, z: 0 }, config: { angularDamping: 0 } };
    const q = { x: 0, y: 0, z: 0, w: 1 }, R = new Float64Array(9);
    const rot = () => {
      const { x, y, z, w } = q;
      R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w);
      R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w);
      R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y);
      return R;
    };
    const w = { beczkaP: false, dziobGora: false };
    const wynik = [];
    let stop = -1;
    for (let n = 0, N = Math.round(6 / h); n < N; n++) {
      const t = n * h;
      w.beczkaP = t < 1; w.dziobGora = t >= 1 && t < 2;
      sterujKadlubem(s, w, h);
      s.obrotZ0 = s.obrotZ; s.omega = 0;
      obrocKadlub(s, b, 2.5, h, null, rot());
      const { x: wx, y: wy, z: wz } = b.angVel;
      q.x += 0.5 * h * (wx * q.w + wy * q.z - wz * q.y); q.y += 0.5 * h * (wy * q.w + wz * q.x - wx * q.z);
      q.z += 0.5 * h * (wz * q.w + wx * q.y - wy * q.x); q.w += 0.5 * h * (-wx * q.x - wy * q.y - wz * q.z);
      const l = Math.hypot(q.x, q.y, q.z, q.w); q.x /= l; q.y /= l; q.z /= l; q.w /= l;
      if (Math.abs(t + h - 1.5) < h / 2 || Math.abs(t + h - 3) < h / 2) { rot(); wynik.push(Math.atan2(R[7], R[8]), Math.asin(R[6])); }
      if (stop < 0 && t > 2 && Math.hypot(wx, wy, wz) < 1e-3) stop = t;
    }
    return { wynik, stop };
  }
  const a = przebieg(1 / 60), c = przebieg(1 / 120);
  for (let i = 0; i < a.wynik.length; i++) assert.ok(Math.abs(a.wynik[i] - c.wynik[i]) < 0.6 * DEG, `${i}: ${a.wynik[i] / DEG} vs ${c.wynik[i] / DEG}°`);
  assert.ok(a.stop > 0 && Math.abs(a.stop - c.stop) < 0.1, `zatrzymanie ${a.stop} vs ${c.stop} s`);
});

test('klawisz L: stabilizacja przełącza się rozkazem, migawka niesie stan do lustra (kokpit)', async () => {
  const { zbierzKrok, zastosujKrok } = await import('../src/okrety-szkielet/migawka.js');
  const S = scena();
  assert.equal(S.sc.stabilizacja, true, 'domyślnie włączona');
  assert.equal(S.sc.przelaczStabilizacje(), false);
  S.sc.krok();
  const k = zbierzKrok(S.sc, dt);
  assert.equal(k.stab, false); assert.equal(k.powrot, false); assert.equal(k.trybObrotu, 'dysze');
  // lustro (druga scena z tymi samymi danymi — jak strona) dostaje stan z pakietu kroku
  const L = scena({ tryb: 'dawny' }).sc;
  L.powrotPlaszczyzny = true;
  zastosujKrok(L, k);
  assert.equal(L.stabilizacja, false); assert.equal(L.powrotPlaszczyzny, false); assert.equal(L.trybObrotu, 'dysze');
  assert.equal(S.sc.przelaczStabilizacje(), true);
  assert.equal(S.sc.przelaczStabilizacje(false), false);
});

test('Home: powrót do płaszczyzny gry — pion dyszami z hamowaniem, kadłub w poziomie, kurs zostaje; R / F i drugi Home przerywają', () => {
  const S = scena(), sc = S.sc, b = S.b, z0 = sc.zStartu, kurs = () => Math.atan2(S.R()[3], S.R()[0]);
  S.lec(2.5, 'gora');
  S.lec(0.8, 'dziobDol');
  S.lec(0.7, 'beczkaP');
  S.lec(1.5);
  const k0 = kurs(), h0 = b.pos.z - z0;
  assert.ok(h0 > 300 && Math.abs(S.kat()) > 0.1 && Math.abs(S.przechyl()) > 0.3, `wysokość ${h0}, kąt ${S.kat()}, przechył ${S.przechyl()}`);
  assert.deepEqual(sc.powrotDoPlaszczyzny(), { wl: true, powod: '' });
  let n = 0, pionDysz = 0, vMin = 0;
  while (sc.powrotPlaszczyzny && n < 30 / dt) { sc.krok(); n++; pionDysz = Math.min(pionDysz, sc.sterDysz.pion); vMin = Math.min(vMin, b.vel.z); }
  const t = n * dt, dz = b.pos.z - z0;
  assert.ok(!sc.powrotPlaszczyzny && t < 12, `powrót trwał ${t.toFixed(1)} s`);
  assert.ok(Math.abs(dz) < 1 && Math.abs(b.vel.z) < 0.6, `płaszczyzna: dz ${dz.toFixed(2)}, pion ${b.vel.z.toFixed(2)}`);
  assert.ok(Math.abs(S.kat()) < 0.005 && Math.abs(S.przechyl()) < 0.005, 'kadłub w poziomie');
  assert.ok(Math.abs(kurs() - k0) < 0.2 * DEG, `kurs ${((kurs() - k0) / DEG).toFixed(3)}°`);
  assert.ok(pionDysz < -0.9 && vMin < -250, `dysze górne pchały w dół (${pionDysz.toFixed(2)}, ${vMin.toFixed(0)} j/s)`);
  S.lec(3);
  assert.ok(Math.abs(b.pos.z - z0) < 1, 'zostaje na płaszczyźnie');
  // R przejmuje pion — przerywa; drugi Home — przerywa
  S.lec(1.5, 'dol');
  assert.ok(sc.powrotDoPlaszczyzny().wl);
  S.lec(0.2, 'gora');
  assert.equal(sc.powrotPlaszczyzny, false, 'R przerywa');
  assert.ok(sc.powrotDoPlaszczyzny().wl);
  assert.deepEqual(sc.powrotDoPlaszczyzny(), { wl: false, powod: 'przerwany' });
  // bez zasilania — odmowa
  rozkazZasilania(sc, 'okret', false);
  assert.equal(sc.powrotDoPlaszczyzny().powod, 'bez zasilania');
});

test('Home w locie planetarnym bez automatu napędu — odmowa (z nim okręt wiezie podróż: `odlotPoziom`)', async () => {
  const { strefaPlanety } = await import('../src/okrety-szkielet/lotPlanetarny.js');
  const S = scena();
  S.sc.planeta21 = strefaPlanety({ x: 0, y: 0, R: 5675000 }, null);
  S.sc.planeta21.aktywna = true;
  const r = S.sc.powrotDoPlaszczyzny();
  assert.equal(r.wl, false); assert.match(r.powod, /planetarny/);
});

test('bez stabilizacji: Spacja i Home gaszą obrót do zera (bez dryfu po wyrównaniu), strzałka przejmuje stery', () => {
  const tempo = (S) => Math.hypot(S.b.angVel.x, S.b.angVel.y, S.b.angVel.z);
  // Spacja w trwającej beczce: poziom i stoi — resztka obrotu przechylała okręt o ~5° w 30 s
  const S = scena({ stabilizacja: false });
  S.lec(0.6, 'beczkaP'); S.lec(0.5);
  assert.ok(tempo(S) > 0.5);
  wyrownaj(S);
  S.czekaj(() => !S.sc.lot.poziomowanie);
  assert.ok(!S.sc.lot.poziomowanie && tempo(S) < 1e-9, `tempo ${tempo(S)}`);
  S.lec(10);
  assert.ok(Math.abs(S.przechyl()) < 0.005 && Math.abs(S.kat()) < 0.005, `po 10 s przechył ${S.przechyl() / DEG}°`);
  // Home w trwającej beczce: kończy się i zostaje w poziomie
  S.lec(1.5, 'gora'); S.lec(0.6, 'beczkaL'); S.lec(0.5);
  assert.ok(S.sc.powrotDoPlaszczyzny().wl);
  assert.ok(S.czekaj(() => !S.sc.powrotPlaszczyzny) < 12, 'powrót się kończy');
  S.lec(10);
  assert.ok(Math.abs(S.przechyl()) < 0.005 && Math.abs(S.b.pos.z - S.sc.zStartu) < 1 && !S.sc.stabilizacja);
  // strzałka w czasie wyrównywania przejmuje stery — potem obrót trwa jak bez stabilizacji
  S.lec(0.6, 'beczkaP'); wyrownaj(S); S.lec(0.2); S.lec(0.4, 'beczkaP');
  const w = tempo(S);
  S.lec(1);
  assert.ok(w > 0.1 && Math.abs(tempo(S) - w) < 1e-3 * w, `tempo ${w} → ${tempo(S)}`);
  // Spacja przy włączonej stabilizacji nie zostaje na później: po L kurs A/D dalej się obraca
  const T = scena();
  wyrownaj(T); T.lec(1); T.lec(1, 'lewo');
  T.sc.przelaczStabilizacje(false);
  const om = T.b.angVel.z;
  T.lec(1);
  assert.ok(om > 0.05 && Math.abs(T.b.angVel.z - om) < 0.02 * om, `kurs ${om} → ${T.b.angVel.z}`);
});

test('dysza skośna: pełny kierunek z tabeli, moment tylko w osiach swojej grupy; dysza w osi kadłuba bez zmian', () => {
  const e = [0, 0, 0], p = [600, -90, 50];
  // w osi: dokładnie ±1 i pełny moment (te same liczby co przed skosem)
  for (const [w, k] of [[{ nz: 1 }, [0, 0, 1]], [{ nz: -1 }, [0, 0, -1]], [{ ny: 1 }, [0, 1, 0]], [{ ny: -1 }, [0, -1, 0]]]) {
    assert.deepEqual(kierunekDyszy(w, e), k);
    assert.equal(skosna(w), false);
    for (const pion of [true, false]) assert.deepEqual(momentDyszy(p, e, false, pion, [0, 0, 0]), momentJednostkowy(...p, ...k, [0, 0, 0]));
  }
  // skośna: kierunek jednostkowy niezależnie od długości wpisu
  const w = { nx: 0, ny: 3, nz: 4 };
  assert.deepEqual(kierunekDyszy(w, e), [0, 0.6, 0.8]);
  assert.equal(skosna(w), true);
  const t = momentJednostkowy(...p, ...e, [0, 0, 0]);
  assert.ok(t.every((v) => Math.abs(v) > 1), 'skos daje moment w każdej osi');
  assert.deepEqual(momentDyszy(p, e, true, true, [0, 0, 0]), [t[0], t[1], 0], 'pion: beczka i pochylenie');
  assert.deepEqual(momentDyszy(p, e, true, false, [0, 0, 0]), [0, 0, t[2]], 'bok: zwrot');
});
