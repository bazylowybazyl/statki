// Powrót z miasta B własną platformą: droga (`powrotB21.js`), stacja przy Koronie (`naped/stacjeToru.js`), dokowanie i cała jazda przed Bramę
// miasta A w prawdziwej scenie fizyki.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { Y_POWROTU } from '../src/game/tor21/obwod21.js';
import { MOST_POWROTU } from '../src/game/tor21/powrotB21.js';
import { PRZESLO_STARTU, RUCH_POWROTU, S_OBWODU, S_POWROTU, Z_TORU, naObwodzie, naPowrocie, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { ScenaSzkieletu, daneModelu } from '../src/okrety-szkielet/scena.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { zbierzKrok } from '../src/okrety-szkielet/migawka.js';
import { daneToru, rozkazToru } from '../src/okrety-szkielet/naped/tor.js';
import { KOLEJKA_TORU, POL_STATKU, prawoPrzejazdu } from '../src/okrety-szkielet/naped/kolejkaToru.js';
import { STACJA_B, utworzStacje } from '../src/okrety-szkielet/naped/stacjeToru.js';
import { ENGINE_RUNNING } from '../src/game/engineIgnition.js';
import { POWER_OFF, POWER_ON, POWER_STARTUP, powerStateOf } from '../src/game/shipPower.js';

const dl = Math.hypot, DEG = 180 / Math.PI, M = wymiaryStoczni(undefined, 'C'), DT = 1 / 60, kat = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const plan = (R, x = 0, y = 0) => planOrbity21({ R, x, y }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M), PLANETY = [['Planeta 21', 5675000], ['Ziemia', 6371000]];
const ZESTAW = JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url)));

for (const [nazwa, R] of PLANETY) test(`${nazwa}: droga powrotu jest ciągła, na końcu łuku przechodzi na obwód i mieści się w czasie`, () => {
  const T = utworzTrase21(plan(R).orbita, { rozjazdy: true }), P = T.powrot, O = T.obwod, a = {}, b = {};
  assert.equal(utworzTrase21(plan(R).orbita).powrot, null, 'bez rozjazdów powrotu nie ma');
  // stoi na wierzchołku, dziobem w stronę rampy
  T.poza(S_POWROTU, 0, 0, a); T.poza(T.sKorony, 0, 0, b); assert.ok(dl(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-6 && Math.abs(a.kat) < 1e-6); assert.ok(Math.abs(Math.abs(kat(a.kurs, b.kurs)) - Math.PI) < 1e-9);
  T.poza(S_POWROTU + P.koniec, 0, 0, a); T.poza(S_OBWODU + O.uPowrotu, 0, 0, b); assert.ok(dl(a.x - b.x, a.y - b.y, a.z - b.z) < .01 && Math.abs(a.kurs - b.kurs) < 1e-6 && Math.abs(a.kat - b.kat) < 1e-6, 'złącze z obwodem, także kurs bez pełnego obrotu');
  assert.equal(T.sRingu(S_POWROTU), T.sKorony); assert.ok(Math.abs(T.doKonca(S_POWROTU + P.koniec) - (O.koniec - O.uPowrotu)) < 1e-6);
  const st = { s: S_POWROTU, v: 0, wybor: 'prosto' }; let t = 0, p = T.poza(st.s, 0, 0, {}), kurs = 0, poch = 0, rozjazd = 0, przeszla = 0, zost = Infinity;
  for (; t < 100; t += DT) {
    const s0 = st.s, koniec = T.krok(st, DT), q = T.poza(st.s, 0, 0, {}), droga = dl(q.x - p.x, q.y - p.y, q.z - p.z); if (koniec) break;
    kurs = Math.max(kurs, Math.abs(kat(q.kurs, p.kurs)) / DT * DEG); poch = Math.max(poch, Math.abs(q.kat - p.kat) / DT * DEG); rozjazd = Math.max(rozjazd, Math.abs(droga - st.v * DT) / Math.max(30, st.v * DT));
    if (naPowrocie(s0) && naObwodzie(st.s)) przeszla++; assert.ok(T.doKonca(st.s) < zost); zost = T.doKonca(st.s); p = q;
  }
  assert.equal(przeszla, 1); assert.equal(st.s, T.koniecJazdy(st.s)); assert.ok(t > 42 && t < 48, `jazda ${t.toFixed(1)} s`);
  assert.ok(kurs < 30 && poch < 30 && rozjazd < .12, `skręt ${kurs.toFixed(0)}°/s, pochylenie ${poch.toFixed(0)}°/s, droga ${rozjazd.toFixed(3)}`);
  assert.ok(Math.abs(T.czasPrzejazdu(DT, 'prosto', S_POWROTU) - t) < .1);
});

for (const [nazwa, R] of PLANETY) test(`${nazwa}: most mija statki małych pasów i szynę obwodu, a iglice opuszczone leżą w szynach obu pasów`, () => {
  const T = utworzTrase21(plan(R).orbita, { rozjazdy: true }), P = T.powrot, O = T.obwod, a = {}, b = {}, bok = (q) => dl(q.x, q.y) - T.o.r, S = ZESTAW.czesci['wiraz-szyna'].poziomy[0].prostokat, KIL = ZESTAW.czesci['wiraz-kil'].poziomy[0].prostokat[2];
  const wierzch = Math.max(...['jacht', 'liniowiec', 'kurier', 'fregata', 'niszczyciel'].map((n) => ZESTAW.statki[n].hi[2])), szer = 175, okret = ZESTAW.statki.atlas.hi[2];
  for (let x = 0; x <= MOST_POWROTU.koniec; x += 50) {
    T.poza(S_POWROTU + P.wMostu + x, 0, 0, a); const y = bok(a), h = a.z - Z_TORU;
    for (const pas of [-1550, -2200]) if (Math.abs(y - pas) < szer + Math.max(-S[1], S[4]) + 30) assert.ok(h + KIL * Math.cos(a.przechyl) - 527 * Math.sin(Math.abs(a.przechyl)) > wierzch + 5, `x ${x}: brzuch mostu ${Math.round(h + KIL)} nad pasem ${pas}`);
    for (let u = 0; u < 90000; u += 250) { O.poza(u, 0, 0, b); if (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) > 4000 || dl(b.x - a.x, b.y - a.y) > 1500) continue; const c = Math.cos(b.przechyl), s = Math.sin(b.przechyl), dol = Math.min(KIL * c, S[2] * c - S[4] * s); assert.ok(b.z + dol - a.z > Math.max(okret + 60, 650 + 160), `x ${x}: obwód ${Math.round(b.z + dol - a.z)} m nad szyną, a nad nią leci okręt i oko kamery`); }
    const nr = T.sRingu(S_POWROTU + P.wMostu + x) / T.o.krok; assert.ok(nr > 801 && nr < 857, 'most stoi między portalem Klifu a zwrotnicą, z dala od znaków');
    // opuszczona iglica: pas główny z jednej strony, wielki pas z drugiej
    if (P.iglica(x)) { P.poza(P.wMostu + x, 0, 0, b, 0); assert.ok(Math.abs(bok(b) - (x < MOST_POWROTU.iglice[0] ? 0 : Y_POWROTU)) < 1e-3 && Math.abs(b.z - Z_TORU) < 1e-6 && Math.abs(b.kat) + Math.abs(b.przechyl) < 1e-9); }
    else if (h > 0) assert.ok(-y - 527 > 380 && y - Y_POWROTU - 527 > 420, `x ${x}: stały odcinek mostu poza skrajnią obu pasów (${Math.round(y)})`);
  }
});

test('kolejka w mieście B: platformy wjeżdżają spod dna, stoją na zboczu, ruszają w stronę rampy i nikt na nikogo nie wpada', () => {
  const T = utworzTrase21(plan(6371000).orbita, { rozjazdy: true }), [A, B] = utworzStacje(T, { pol: 925, pod: 0 }), K = B.kol, w = {}; assert.deepEqual([A.id, B.id, utworzStacje(utworzTrase21(plan(6371000).orbita), { pol: 925, pod: 0 }).length], ['A', 'B', 1]);
  const badaj = (bez = 0) => { const L = K.lista.filter((e) => Math.abs(e.y) < 300 && e.faza === 'dojazd').sort((x, y) => y.s - x.s); for (let i = 1; i < L.length; i++) assert.ok(L[i - 1].s - L[i - 1].pol - L[i].s - L[i].pol > 20, `odstęp ${Math.round(L[i - 1].s - L[i - 1].pol - L[i].s - L[i].pol)}`); for (const e of K.lista) { K.poza(e, w); const z = T.poza(e.s, 0, 0, {}).z; assert.ok(Math.abs(w.z - z - (e.rodzaj ? -199 : 0)) < 1e-6 && Math.abs(w.kat) < .45); } };
  // gracz przyleciał do miasta i stoi obok: nikt nie wyskakuje przed dziobem, statki dopiero nadjeżdżają
  K.krok(DT, 3000); assert.ok(K.czynna && K.lista.every((e) => e.s < S_POWROTU - 12200 && T.poza(e.s, 0, 0, {}).z < -2700), 'zaczynają pod dnem');
  let starty = 0; const byly = new Set(); for (let i = 0; i < 150 * 60; i++) { K.krok(DT, 3000); badaj(); for (const e of K.lista) if (e.faza === 'jedzie' && !byly.has(e.nr)) { byly.add(e.nr); starty++; } } assert.ok(starty > 10, `startów ${starty}`);
  // zamówienie przy każdej reputacji
  for (const [reputacja, wojskowy] of [[0, 1], [60, 0], [60, 1], [-30, 0]]) for (let proba = 0; proba < 5; proba++) {
    const { kol } = utworzStacje(T, { pol: proba % 2 ? 282 : 925, pod: 0 })[1], P = prawoPrzejazdu({ reputacja, wojskowy }); kol.krok(DT, 60000); for (let i = 0; i < proba * 170; i++) kol.krok(DT, 3000);
    kol.zamow(P); let n = 0; while (!(kol.gotowa() && kol.wolna()) && n < 90 * 60) { kol.krok(DT, 3000); n++; } assert.ok(kol.gotowa() && kol.wolna(), `rep ${reputacja}: po 90 s dalej ${kol.miejsce()} przed graczem`); assert.ok(n / 60 < 68, `czeka ${(n / 60).toFixed(0)} s`);
    assert.ok(Math.abs(kol.gracza().s - S_POWROTU) < 2); kol.ruszyla(); const st = { s: S_POWROTU, v: 0, wybor: 'prosto' }; for (let i = 0; i < 900; i++) { T.krok(st, DT); kol.krok(DT, st.s - S_POWROTU, st.s - 925); for (const e of kol.lista) assert.ok(e.faza !== 'jedzie' || e.s - e.pol > st.s + 925 || e.s > st.s, 'nikt nie rusza na ogon gracza'); }
  }
  // szyną jedzie gracz do miasta: kolejki nie ma, dopóki nie zwolni się miejsce
  K.krok(DT, 3000, Infinity, true); assert.ok(!K.czynna && !K.lista.length); K.krok(DT, 3000); assert.ok(K.czynna);
});

// ── Prawdziwa scena fizyki ──
const plik = (u) => { const b = readFileSync(`.${u}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, json = (u) => JSON.parse(readFileSync(`.${u}`, 'utf8')), modele = new Map();
function model(k) {
  if (!modele.has(k)) { const p = plikiModelu(k), rz = existsSync(`.${p.rzadki.szkielet}`) ? { sj: json(p.rzadki.szkielet), pj: json(p.rzadki.plyty) } : null; modele.set(k, daneModelu(json(p.szkielet), json(p.plyty), parsujGlb(plik(p.glb)), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: rz })); }
  return modele.get(k);
}
const OKRETY = { custos: { nad: -321.4, pod: -199, pol: 282 }, atlas: { nad: 0, pod: 0, pol: 925 } };
/** Okręt w kanale miasta B, `w` metrów od Korony w stronę rampy, kurs `psi` względem jazdy z B do A. */
function wMiescieB(okret, { w = -3000, y = 0, z = 0, psi = Math.PI, v = 300, klient = { wojskowy: 1, reputacja: 60 } } = {}) {
  const sc = new ScenaSzkieletu({ [okret]: model(okret) }, { szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: 'kruche', gracz: okret, kukly: [] }); sc.wnetrznosci.ustaw(true); sc.ustawTarcze(true); sc.naped = utworzNapedSceny(sc);
  const p = plan(6371000, 1.2e8, 3e7), O = OKRETY[okret], T = utworzTrase21(p.orbita, { rozjazdy: true }), k0 = T.poza(T.sKorony, 0, 0, {}), d = daneToru(p.orbita, p.srodek, { X: p.srodek.x + k0.x - 4e5, Y: p.srodek.y + k0.y + 5e5 }, PRZESLO_STARTU, O.nad, true, O);
  assert.ok(rozkazToru(sc, 'trasa', d).ok && rozkazToru(sc, 'gracz', klient).ok);
  const S = { sc, T, d, O, tor: sc.tor, get g() { return sc.gracz; }, get b() { return sc.gracz.model.bodies[0]; }, get R() { return sc.gracz.model.ramaM.R; }, rozkaz: (...q) => rozkazToru(sc, ...q), krok(n = 1) { while (n-- > 0) sc.krok(); }, k: () => zbierzKrok(sc, 0).tor.kolejka,
    zero() { const r = sc.gracz.model.ramaM, R = r.R, c = sc.gracz.d.com; return [0, 3, 6].map((q, i) => r.o[i] - R[q] * c[0] - R[q + 1] * c[1] - R[q + 2] * c[2]); },
    ustaw(w, y, z, psi, v) { const q = T.poza(S_POWROTU + w, y, 0, {}), k = q.kurs + psi; sc.gracz.ustawPoze(q.x + d.x, q.y + d.y, z, k, Math.cos(k) * v, Math.sin(k) * v, 0); }, do(war, maks = 90) { let n = 0; while (!war() && n++ < maks * 60) sc.krok(); assert.ok(war(), `po ${maks} s dalej: ${S.k()?.faza}`); return n / 60; } };
  S.ustaw(w, y, z, psi, v); S.krok(2); return S;
}

for (const [okret, o] of [['custos', {}], ['custos', { w: -8000, y: 900, z: 500, psi: -.5, v: 40, klient: { wojskowy: 0, reputacja: 0 } }], ['atlas', { w: -2500, y: -300, z: 100, psi: 2.7, v: 480 }]]) {
  test(`${okret}, ${JSON.stringify(o)}: stacja przy Koronie obraca okręt w stronę rampy i sadza go bez szarpnięć, a platforma wraca pod Bramę miasta A`, () => {
    const S = wMiescieB(okret, o), { sc, tor, T, d } = S; assert.equal(S.k().stacja, 'B'); assert.ok(S.k().blisko && S.k().wStrefie); const w0 = S.rozkaz('zamow', tor.klient); assert.ok(w0.ok, w0.powod);
    let a = 0, om = 0, v0 = null, q0 = null, bok = 0; const czas = S.do(() => {
      const v = [S.b.vel.x, S.b.vel.y, S.b.vel.z], q = [S.b.angVel.x, S.b.angVel.y, S.b.angVel.z];
      if (tor.prowadzi && v0) { a = Math.max(a, dl(v[0] - v0[0], v[1] - v0[1], v[2] - v0[2]) * 60); om = Math.max(om, dl(q[0] - q0[0], q[1] - q0[1], q[2] - q0[2]) * 60); const m = tor.gdzie; if (m.s > S_POWROTU - 2600 && m.s < S_POWROTU - 300 && Math.abs(m.z - tor.zam.p.z) < 1) bok = Math.max(bok, Math.abs(tor.zam.p.vs) > 30 ? Math.abs(m.y) : 0); }
      v0 = tor.prowadzi ? v : null; q0 = q; return tor.trzyma; }, 130);
    assert.ok(a < 420 && om < 1.2, `${a.toFixed(0)} m/s², ${om.toFixed(2)} rad/s²`); assert.ok(bok < 900, `między jarzmami ${bok.toFixed(0)} m od osi`); assert.ok(czas < 120);
    S.do(() => S.k().faza === 'gotowy' && tor.st.kol.wolna(), 70); assert.equal(powerStateOf(S.g), POWER_OFF);
    assert.equal(tor.wybor, 'prosto', 'z miasta B jest jedna droga'); const p = T.poza(S_POWROTU, 0, S.O.nad, {}), z = S.zero(); assert.ok(dl(z[0] - p.x - d.x, z[1] - p.y - d.y, z[2] - p.z) < 1e-3, 'leży dokładnie na wierzchołku'); assert.ok(Math.abs(kat(Math.atan2(S.R[3], S.R[0]), p.kurs)) < 1e-6);
    // cała droga powrotna aż do puszczenia przed Bramą
    const zapowiedz = tor.zostalo; assert.ok(S.rozkaz('jedz').ok); let n = 0, maksV = 0, blad = 0, budzi = null, naMoscie = 0;
    while (tor.trzyma && n < 80 * 60) { S.krok(); n++; maksV = Math.max(maksV, tor.v); if (tor.trzyma) { const q = T.poza(tor.s, 0, S.O.nad, {}), z = S.zero(); blad = Math.max(blad, dl(z[0] - q.x - d.x, z[1] - q.y - d.y, z[2] - q.z)); if (naPowrocie(tor.s) && tor.s > S_POWROTU + T.powrot.wMostu && tor.s < S_POWROTU + T.powrot.wPasa) naMoscie++; if (powerStateOf(S.g) === POWER_STARTUP) budzi ??= tor.zostalo; } }
    assert.ok(!tor.trzyma, 'dojechał'); assert.ok(Math.abs(n / 60 - zapowiedz) < 1.5, `jazda ${(n / 60).toFixed(1)} s, zapowiedź ${zapowiedz.toFixed(1)}`); assert.ok(naMoscie > 60 && maksV > 85000 && blad < .5, `most ${naMoscie}, ${maksV}, błąd ${blad.toFixed(2)}`); assert.ok(budzi > 5.5 && budzi < 6.7);
    assert.deepEqual([powerStateOf(S.g), S.g.engineIgn.state], [POWER_ON, ENGINE_RUNNING]); S.krok(300); const m = zbierzKrok(sc, 0).tor; assert.equal(m.kolejka.stacja, 'A', 'przed Bramą czeka znowu stacja A'); assert.ok(m.kolejka.odleglosc < 0 && naObwodzie(m.pusta.s));
  });
}

test('w mieście B: rezygnacja w każdej fazie, F9 i postój na rampie; po przyjeździe stacja czeka, aż pusta platforma zniknie pod dnem', () => {
  const S = wMiescieB('custos'), { tor, T } = S; S.rozkaz('zamow', tor.klient); S.do(() => S.k().faza === 'opada', 90); S.krok(150); S.rozkaz('rezygnuj'); S.do(() => !tor.stan && !tor.prowadzi, 20); assert.equal(powerStateOf(S.g), POWER_ON);
  S.rozkaz('zamow', tor.klient); S.do(() => S.k().faza === 'gotowy' && tor.st.kol.wolna(), 90); S.rozkaz('rezygnuj'); S.do(() => !tor.stan && !tor.prowadzi, 20); S.krok(60); assert.ok(S.zero()[2] > S.O.nad + 100 && powerStateOf(S.g) === POWER_ON);
  S.rozkaz('zamow', tor.klient); S.do(() => S.k().faza === 'gotowy' && tor.st.kol.wolna(), 90); S.rozkaz('jedz'); S.krok(150); S.rozkaz('przerwij'); S.do(() => tor.v === 0, 5); assert.ok(tor.s > S_POWROTU && tor.s < S_POWROTU + 2000);
  assert.ok(S.rozkaz('jedz').ok); S.krok(600); S.rozkaz('przerwij'); S.do(() => tor.v === 0, 12); assert.match(S.rozkaz('przerwij').powod, /nie ma kanału/, 'w tunelu uchwyty trzymają'); assert.ok(S.rozkaz('jedz').ok); S.krok(30);
  // F9: znowu wyrzutnia miasta A
  assert.ok(S.rozkaz('start').ok); assert.deepEqual([tor.s, tor.st.id, powerStateOf(S.g)], [T.sStart, 'A', POWER_ON]); S.krok(2); assert.equal(tor.stacje[1].kol.lista.length, 0);
  // jazda do miasta B, bez wyboru kierunku
  S.rozkaz('jedz'); S.do(() => !tor.trzyma, 70); S.krok(5); assert.equal(tor.st.id, 'A'); S.do(() => !tor.stan, 6); S.krok(2); assert.equal(tor.st.id, 'B'); assert.ok(tor.pusta && tor.stacje[1].kol.lista.length === 0, 'szyną zjeżdża jeszcze pusta platforma'); assert.equal(S.k().droga, false);
  const w = S.rozkaz('zamow', tor.klient); assert.ok(w.ok, w.powod); S.krok(60); assert.ok(tor.zam, 'zamówienie poczeka');
  S.sc.wejscie.wstecz = true; S.krok(240); S.sc.wejscie.wstecz = false; S.ustaw(-3500, 0, 0, Math.PI, 0); S.do(() => S.k().faza === 'gotowy' && tor.st.kol.wolna(), 200); assert.equal(tor.pusta, null); assert.equal(tor.s, S_POWROTU);
});
