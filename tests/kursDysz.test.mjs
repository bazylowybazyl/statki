// Kurs A/D gracza z MOMENTU DYSZ (prośba użytkownika 2026-12-21: „przenieś też A/D na moment z dysz”): przyspieszenie
// kursu = moment żywych dysz zwrotu / bezwładność kadłuba, wspólny budżet ze strzałkami, uszkodzenia, ciąg niesymetryczny,
// autopilot hamujący obrót prawdziwym przyspieszeniem. Strzałki i stabilizacja — `obrotDysz.test.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { DYSZE_MODELI } from '../src/okrety-szkielet/modele.js';
import { utworzLot, krokLotu, wejscieLotu } from '../src/okrety-szkielet/lot.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { rozkazLotu } from '../src/okrety-szkielet/aerodynamika.js';

const d = await daneModelu('atlas');
const DEG = Math.PI / 180, dt = 1 / 60, NP = DYSZE_MODELI.atlas.pion.length;
const zawin = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Scena z Atlasem dziobem na wschód; `bezBocznych(w)` — które dysze boczne są rozbite (płyta oderwana). */
function scena(o = {}, bezBocznych = null) {
  const sc = new ScenaSzkieletu({ atlas: d }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  sc.wnetrznosci.ustaw(true);
  sc.ustawObrot(o);
  const g = sc.gracz, b = g.model.bodies[0], w = sc.wejscie;
  g.ustawPoze(0, 0, 0, 0, 0, 0, 0);
  sc.krok();
  if (bezBocznych) {
    DYSZE_MODELI.atlas.bok.forEach((q, i) => { if (bezBocznych(q)) g.stan.stan[sc.momentDysz.plyta[NP + i]] = 2; });
    sc.krok();
  }
  const R = () => g.model.D._refreshRot(b);
  const lec = (sek, ...klawisze) => {
    for (const k in w) w[k] = klawisze.includes(k);
    for (let n = Math.round(sek / dt); n > 0; n--) sc.krok();
    for (const k in w) w[k] = false;
  };
  const czekaj = (war, maks = 40) => { let n = 0; while (!war() && n < maks / dt) { sc.krok(); n++; } return n * dt; };
  return { sc, g, b, R, lec, czekaj, kurs: () => g.kurs(), przechyl: () => Math.atan2(R()[7], R()[8]), kat: () => Math.asin(R()[6]) };
}
// dysza dziobu z wydechem w prawo i rufy w lewo skręcają w lewo (Z+), pozostałe dwie — w prawo
const wLewo = (q) => (q.x > 0) === (q.ny < 0);

test('A/D: przyspieszenie kursu z momentu dysz i bezwładności, nie z tabeli; hamowanie dyszami, nowy kurs trzyma', () => {
  const S = scena(), A = S.sc.momentDysz.alfa, spec = S.sc.lot.spec;
  assert.ok(Math.abs(A[4] / DEG - spec.turnAccel) > 1, 'dysze Atlasa dają inne przyspieszenie niż tabela');
  S.lec(1, 'lewo');
  assert.ok(Math.abs(S.b.angVel.z - A[4]) < 0.01 * A[4], `po 1 s ${S.b.angVel.z / DEG}°/s, dysze ${A[4] / DEG}°/s²`);
  // 2 × bezwładność — połowa przyspieszenia
  const C = scena();
  for (let i = 0; i < 9; i++) C.b.invInertiaLocal[i] *= 0.5;
  C.lec(1, 'prawo');
  assert.ok(Math.abs(C.b.angVel.z + A[5] / 2) < 0.02 * A[5], `ciężki kadłub ${C.b.angVel.z / DEG}°/s`);
  // sufit tempa komputera lotu, hamowanie tak samo długo jak rozpędzanie, potem kurs stoi
  S.lec(3, 'lewo');
  const wmax = spec.turnRate * DEG;
  assert.ok(Math.abs(S.b.angVel.z - wmax) < 1e-3);
  const t = S.czekaj(() => Math.abs(S.b.angVel.z) < 1e-6);
  assert.ok(Math.abs(t - wmax / A[5]) < 0.1, `hamowanie ${t.toFixed(2)} s, z dysz ${(wmax / A[5]).toFixed(2)} s`);
  const k = S.kurs();
  S.lec(3);
  assert.ok(Math.abs(zawin(S.kurs() - k)) < 1e-4);
});

test('A/D: rozbite dysze zwrotu osłabiają skręt w swoją stronę, bez nich w tę stronę nie ma czym skręcić', () => {
  const pelna = scena(), jedna = scena({}, (q) => q.x > 0 && wLewo(q)), bez = scena({}, wLewo);
  for (const S of [pelna, jedna, bez]) S.lec(1, 'lewo');
  const p = pelna.b.angVel.z, j = jedna.b.angVel.z;
  assert.ok(j > 0.2 * p && j < 0.6 * p, `bez dyszy dziobu ${j / DEG}°/s z ${p / DEG}`);
  assert.ok(Math.abs(bez.b.angVel.z) < 1e-6, 'obie dysze skrętu w lewo rozbite');
  const prawo = scena({}, wLewo);
  prawo.lec(1, 'prawo');
  assert.ok(Math.abs(prawo.b.angVel.z + p) < 0.02 * p, 'w prawo jak całe');
  // bez dysz zwrotu okręt dalej się wyrównuje, także z lekkim przechyłem (oś bez dysz nie blokuje pozostałych)
  bez.lec(1, 'dziobGora'); bez.lec(0.15, 'beczkaP'); bez.lec(2);
  assert.ok(Math.abs(bez.kat()) > 0.2 && Math.abs(bez.przechyl()) > 0.01);
  assert.ok(rozkazLotu(null, 'poziom', bez.sc.lot));
  bez.lec(8);
  assert.ok(Math.abs(bez.kat()) < 0.01 && Math.abs(bez.przechyl()) < 0.01, `kąt ${bez.kat()}, przechył ${bez.przechyl()}`);
});

test('A/D i strzałki dzielą jeden budżet dysz: razem nie przekraczają momentu żadnej osi kadłuba', () => {
  const S = scena(), A = S.sc.momentDysz.alfa, w = S.sc.wejscie;
  S.lec(0.9, 'beczkaL'); S.lec(1.5);
  assert.ok(Math.abs(S.przechyl()) > 0.5);
  const os = (R, v) => [0, 1, 2].map((k) => v.x * R[k] + v.y * R[k + 3] + v.z * R[k + 6]);
  let najw = 0;
  w.lewo = w.dziobGora = w.beczkaP = true;
  for (let n = 0; n < 90; n++) {
    const R = Float64Array.from(S.R()), v0 = { ...S.b.angVel };
    S.sc.krok();
    os(R, { x: S.b.angVel.x - v0.x, y: S.b.angVel.y - v0.y, z: S.b.angVel.z - v0.z }).forEach((q, k) => {
      najw = Math.max(najw, Math.abs(q) / (A[2 * k + (q > 0 ? 0 : 1)] * dt));
    });
  }
  assert.ok(najw > 0.9 && najw < 1.02, `najwyższe użycie osi ${najw.toFixed(3)} budżetu`);
});

test('ster dysz A/D: rozpędzanie pełnym momentem zwrotu, hamowanie przeciwnym, w locie prosto — cisza', () => {
  const S = scena(), sd = S.sc.sterDysz;
  S.lec(0.5, 'lewo');
  assert.ok(sd.obrot > 0.99, `w lewo ${sd.obrot}`);
  S.lec(0.2);
  assert.ok(sd.obrot < -0.99, `hamowanie ${sd.obrot}`);
  S.czekaj(() => Math.abs(S.b.angVel.z) < 1e-6); S.lec(0.1);
  assert.ok(Math.abs(sd.obrot) < 1e-6 && Math.abs(sd.beczka) < 1e-6 && Math.abs(sd.pochyl) < 1e-6);
});

test('bez stabilizacji A/D to moment w osi kadłuba: na plecach skręca odwrotnie, a obrót trwa', () => {
  const S = scena({ stabilizacja: false });
  S.lec(1, 'lewo');
  const v = S.b.angVel.z;
  S.lec(2);
  assert.ok(v > 0.1 && Math.abs(S.b.angVel.z - v) < 1e-3 * v, 'nic nie hamuje');
  const P = scena();
  P.lec(2, 'beczkaL'); P.lec(2);
  assert.ok(Math.cos(P.przechyl()) < -0.99);
  P.sc.przelaczStabilizacje(false); P.lec(0.1);
  P.lec(1, 'lewo');
  assert.ok(P.b.angVel.z < -0.1, `na plecach w lewo kadłuba = w prawo świata (${P.b.angVel.z})`);
  // ze stabilizacją A/D to kurs w świecie — na plecach dalej w lewo
  const Q = scena();
  Q.lec(2, 'beczkaL'); Q.lec(2); Q.lec(1, 'lewo');
  assert.ok(Q.b.angVel.z > 0.1);
});

test('ciąg niesymetryczny: całe dysze trzymają kurs i przeważają sterem, bez dysz zwrotu okręt skręca', () => {
  const niesym = (S) => { S.sc.wnetrznosci.ciagLotu = (ok, s) => { s.ciag = 0.6; s.momentCiagu = 0.01; s.znosCiagu = 0; s.obrotK = 0.84; s.momentMaks = Math.min(0.8, 0.9 * 0.84); }; return S; };
  const S = niesym(scena()), k0 = S.kurs();
  S.lec(4, 'naprzod');
  assert.ok(Math.abs(zawin(S.kurs() - k0)) < 0.2 * DEG, `dryf kursu ${zawin(S.kurs() - k0) / DEG}°`);
  S.lec(0.2, 'naprzod');
  assert.ok(Math.abs(S.sc.sterDysz.obrot) > 0.3, `dysze równoważą ciąg (${S.sc.sterDysz.obrot})`);
  S.lec(3, 'naprzod', 'lewo');
  const wl = S.b.angVel.z;
  assert.ok(wl > 0, `ster w lewo przeważa (${wl})`);
  const B = niesym(scena({}, () => true)), k1 = B.kurs();
  B.lec(4, 'naprzod');
  assert.ok(zawin(B.kurs() - k1) < -5 * DEG, `bez dysz zwrotu ciąg obraca okręt (${zawin(B.kurs() - k1) / DEG}°)`);
});

test('autopilot: obrót na kurs hamuje z przyspieszenia dysz — bez przestrzału, także z rozbitą dyszą; bez dysz przerywa', () => {
  const lec = (bez) => {
    const S = scena({}, bez);
    S.sc.naped = utworzNapedSceny(S.sc);
    S.sc.naped.rozkaz('kule', [], null);
    S.sc.naped.rozkaz('lec', { x: -20000, y: 30000, z: 0, nazwa: 'próba' });
    return S;
  };
  for (const bez of [null, (q) => q.x > 0 && wLewo(q), (q) => q.x > 0 && !wLewo(q)]) {
    const S = lec(bez), cel = Math.atan2(30000, -20000);
    let maks = -9, w = 0;
    for (let n = 0; n < 40 / dt; n++) {
      S.sc.krok();
      if (S.sc.naped.wyj.kinematyka) break;
      maks = Math.max(maks, zawin(S.kurs() - cel)); w = Math.max(w, S.b.angVel.z);
      if (Math.abs(zawin(S.kurs() - cel)) < 1 * DEG && Math.abs(S.b.angVel.z) < 0.01) break;
    }
    assert.ok(w > 0.1 && Math.abs(zawin(S.kurs() - cel)) < 25 * DEG, `obrócił się na kurs (${zawin(S.kurs() - cel) / DEG}°)`);
    assert.ok(maks < 1.5 * DEG, `przestrzał ${(maks / DEG).toFixed(2)}°`);
  }
  const B = lec(wLewo);
  B.lec(1);
  assert.equal(B.sc.naped.podroz, null);
  assert.match(B.sc.naped.komunikat.tekst, /dysze zwrotu/);
});

test('kurs z dysz: 60 i 120 Hz dają ten sam obrót', () => {
  const przebieg = (h) => {
    const s = utworzLot({ kurs: 0 }), w = wejscieLotu(), q = Float64Array.from([10.4 * DEG, 9 * DEG]);
    let kat = 0, stop = 0;
    for (let n = 0, N = Math.round(8 / h); n < N; n++) {
      const t = n * h;
      s.alfaKursu = q; w.lewo = t < 3 - 1e-9;
      krokLotu(s, w, h);
      kat += s.omega * h;
      if (!stop && t > 3 && s.omega === 0) stop = t;
    }
    return { kat, stop };
  };
  const a = przebieg(1 / 60), c = przebieg(1 / 120);
  assert.ok(Math.abs(a.kat - c.kat) < 0.3 * DEG && Math.abs(a.stop - c.stop) < 0.05, `${a.kat / DEG}° / ${c.kat / DEG}°, ${a.stop} / ${c.stop} s`);
});
