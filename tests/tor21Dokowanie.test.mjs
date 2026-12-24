// Dokowanie na platformie toru w prawdziwej scenie fizyki (`naped/tor.js`, `naped/dokowanieToru.js`): zamówienie, naprowadzenie, zejście,
// zasilanie okrętu, rezygnacja w każdej fazie i cały przejazd aż do oddania sterów w mieście B.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { PRZESLO_STARTU, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { ScenaSzkieletu, daneModelu } from '../src/okrety-szkielet/scena.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { zbierzKrok } from '../src/okrety-szkielet/migawka.js';
import { BLOKADA_TORU, BLOKADA_ZASILANIA, blokadaToru, blokadaZasilania, daneToru, rozkazToru } from '../src/okrety-szkielet/naped/tor.js';
import { rozkazZasilania } from '../src/okrety-szkielet/naped/zasilanie.js';
import { POWER_OFF, POWER_ON, POWER_STARTUP, powerStateOf } from '../src/game/shipPower.js';
import { ENGINE_RUNNING } from '../src/game/engineIgnition.js';

const dl = Math.hypot, M = wymiaryStoczni(undefined, 'C');
const plik = (u) => { const b = readFileSync(`.${u}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const json = (u) => JSON.parse(readFileSync(`.${u}`, 'utf8'));
const modele = new Map();
function model(k) {
  if (!modele.has(k)) {
    const p = plikiModelu(k), rz = existsSync(`.${p.rzadki.szkielet}`) ? { sj: json(p.rzadki.szkielet), pj: json(p.rzadki.plyty) } : null;
    modele.set(k, daneModelu(json(p.szkielet), json(p.plyty), parsujGlb(plik(p.glb)), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: rz }));
  }
  return modele.get(k);
}
const OKRETY = { custos: { nad: -321.4, pod: -199, pol: 282 }, atlas: { nad: 0, pod: 0, pol: 925 } };

/** Okręt w kanale miasta A, `s` metrów od miejsca postoju, z prędkością i ustawieniem gracza. */
function wKanale(okret = 'custos', { s = -4300, y = 0, z = 0, psi = 0, v = 0, klient = { wojskowy: 1, reputacja: 60 } } = {}) {
  const sc = new ScenaSzkieletu({ [okret]: model(okret) }, { szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: 'kruche', gracz: okret, kukly: [] });
  sc.wnetrznosci.ustaw(true); sc.ustawTarcze(true); sc.naped = utworzNapedSceny(sc);
  const p = planOrbity21({ R: 6371000, x: 1.2e8, y: 3e7 }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M), O = OKRETY[okret], a0 = p.orbita.kat - .02;
  const d = daneToru(p.orbita, p.srodek, { X: p.srodek.x + p.orbita.r * Math.cos(a0) - 7e5, Y: p.srodek.y + p.orbita.r * Math.sin(a0) + 9e5 }, PRZESLO_STARTU, O.nad, true, O), T = utworzTrase21(d, { rozjazdy: true });
  assert.ok(rozkazToru(sc, 'trasa', d).ok); assert.ok(rozkazToru(sc, 'gracz', klient).ok);
  const S = { sc, T, d, tor: sc.tor, O, get g() { return sc.gracz; }, get b() { return sc.gracz.model.bodies[0]; }, get R() { return sc.gracz.model.ramaM.R; },
    rozkaz: (...q) => rozkazToru(sc, ...q), krok(n = 1) { while (n-- > 0) sc.krok(); },
    zero() { const r = sc.gracz.model.ramaM, R = r.R, c = sc.gracz.d.com; return [0, 3, 6].map((q, i) => r.o[i] - R[q] * c[0] - R[q + 1] * c[1] - R[q + 2] * c[2]); },
    faza: () => zbierzKrok(sc, 0).tor.kolejka.faza,
    ustaw(s, y, z, psi, v) { const w = T.poza(T.sStart + s, y, 0, {}), k = w.kurs + psi; sc.gracz.ustawPoze(w.x + d.x, w.y + d.y, z, k, Math.cos(k) * v, Math.sin(k) * v, 0); },
    do(war, maks = 90) { let n = 0; while (!war() && n++ < maks * 60) sc.krok(); assert.ok(war(), `po ${maks} s dalej: ${S.faza()}`); return n / 60; } };
  S.ustaw(s, y, z, psi, v); S.krok(2);
  return S;
}

for (const [okret, o] of [['custos', {}], ['custos', { s: -9000, y: 900, z: 700, psi: 2.2, v: 380 }], ['custos', { s: 900, y: -800, z: -300, psi: -1.4, v: 200, klient: { wojskowy: 0, reputacja: 0 } }], ['atlas', { s: -5200, y: -500, z: 260, psi: .6, v: 450, klient: { wojskowy: 1, reputacja: 0 } }]]) {
  test(`${okret}, ${JSON.stringify(o)}: stacja prowadzi okręt bez szarpnięć, sadza dokładnie na platformie i gasi`, () => {
    const S = wKanale(okret, o), { sc, tor, T, d } = S;
    const w = S.rozkaz('zamow', tor.klient); assert.ok(w.ok, w.powod);
    let praca = 0, a = 0, om = 0, v0 = [S.b.vel.x, S.b.vel.y, S.b.vel.z], o0 = [S.b.angVel.x, S.b.angVel.y, S.b.angVel.z], obrot = 0, wJarzmie = 0, prowadzony = 0;
    const czas = S.do(() => {
      const v = [S.b.vel.x, S.b.vel.y, S.b.vel.z], q = [S.b.angVel.x, S.b.angVel.y, S.b.angVel.z];
      if (tor.prowadzi) {
        prowadzony++;
        if (prowadzony > 1) { a = Math.max(a, dl(v[0] - v0[0], v[1] - v0[1], v[2] - v0[2]) * 60); om = Math.max(om, dl(q[0] - o0[0], q[1] - o0[1], q[2] - o0[2]) * 60); }
        obrot = Math.max(obrot, dl(...q)); praca = Math.max(praca, Math.abs(sc.sterDysz.pion), Math.abs(sc.sterDysz.bok));
        const m = tor.gdzie; if (m.s > 158.05 * T.o.krok && m.s < T.sStart - 200) wJarzmie = Math.max(wJarzmie, Math.abs(m.y));
        assert.equal(blokadaToru(sc, 'warp'), BLOKADA_TORU);
      }
      v0 = v; o0 = q; return tor.trzyma;
    }, 80);
    assert.ok(a < 420, `przyspieszenie ${a.toFixed(0)} m/s²`); assert.ok(om < 1.2, `przyspieszenie kątowe ${om.toFixed(2)}`); assert.ok(obrot < .8, `obrót ${obrot.toFixed(2)} rad/s`);
    assert.ok(wJarzmie < 900 && prowadzony > 300, `w jarzmie ${wJarzmie.toFixed(0)} m od osi`);
    assert.equal(powerStateOf(S.g) === POWER_ON || powerStateOf(S.g) === 3, true); assert.ok(tor.uchwyt < .1);
    S.do(() => S.faza() === 'gotowy', 6); assert.ok(praca > .3 && praca <= 1, 'w dokowaniu widać dysze manewrowe'); assert.equal(Math.abs(sc.sterDysz.pion) + Math.abs(sc.sterDysz.bok) + Math.abs(sc.sterDysz.obrot), 0);
    assert.deepEqual([tor.stan, tor.uchwyt, powerStateOf(S.g), S.g.engineIgn.state], ['czeka', 1, POWER_OFF, 0]);
    const p = T.poza(T.sStart, 0, S.O.nad, {}), z = S.zero();
    assert.ok(dl(z[0] - p.x - d.x, z[1] - p.y - d.y, z[2] - p.z) < 1e-3, 'okręt leży dokładnie w miejscu postoju'); assert.ok(Math.abs(S.R[6]) < 1e-6 && Math.abs(S.R[7]) < 1e-6);
    assert.ok(czas < 70, `na platformie po ${czas.toFixed(0)} s`);
    // droga jeszcze zajęta: W nic nie daje, potem platforma rusza od razu, bo okręt jest już zgaszony
    if (!tor.st.kol.wolna()) assert.equal(S.rozkaz('jedz').powod, 'Tor zajęty');
    S.do(() => tor.st.kol.wolna(), 60);
    assert.ok(S.rozkaz('jedz').ok); S.krok(3); assert.ok(tor.v > 0 && tor.stan === 'jedzie' && tor.st.kol.gracza() === null);
  });
}

test('cały przejazd: okręt wyłączony od uchwytów do ostatnich sekund, puszczony już pracuje i słucha sterów', () => {
  const S = wKanale(), { sc, tor, T } = S;
  assert.ok(S.rozkaz('zamow', { wojskowy: 0, reputacja: 60 }).ok); assert.equal(zbierzKrok(sc, 0).tor.priorytet, false, 'cywilny jedzie z ruchem'); S.rozkaz('rezygnuj'); S.krok();
  // mała reputacja: w kolejce czeka jak wszyscy, ale na torze ruch ustępuje okrętowi wojskowemu
  assert.ok(S.rozkaz('zamow', { wojskowy: 1, reputacja: 0 }).ok); const m = zbierzKrok(sc, 0).tor; assert.deepEqual([m.priorytet, m.kolejka.priorytet], [true, false]);
  S.do(() => S.faza() === 'gotowy' && tor.st.kol.wolna(), 90);
  assert.equal(blokadaZasilania(sc), BLOKADA_ZASILANIA);
  S.rozkaz('jedz'); let wyl = 0, n = 0, budzi = null, zapowiedz = 0;
  while (tor.trzyma && n < 80 * 60) {
    S.krok(); n++;
    const st = powerStateOf(S.g); if (st === POWER_OFF) wyl++;
    if (st === POWER_STARTUP && budzi === null) { budzi = n; zapowiedz = tor.zostalo; }
    assert.ok(st === POWER_OFF || budzi !== null, 'okręt nie włącza się sam w drodze');
    if (tor.trzyma) assert.equal(sc.sterDysz.bok + sc.sterDysz.pion + sc.sterDysz.obrot, 0);
  }
  assert.ok(wyl / n > .8, `wyłączony przez ${(wyl / n * 100).toFixed(0)}% drogi`); assert.ok(zapowiedz > 5.6 && zapowiedz < 6.6, `rozruch ${zapowiedz.toFixed(1)} s przed Koroną`);
  assert.deepEqual([powerStateOf(S.g), S.g.engineIgn.state], [POWER_ON, ENGINE_RUNNING], 'stery wracają do okrętu, który pracuje');
  assert.equal(blokadaZasilania(sc), ''); assert.ok(rozkazZasilania(sc, 'okret', false) && rozkazZasilania(sc, 'okret', true));
  S.krok(400); const k = S.g.kurs(); sc.wejscie.lewo = true; S.krok(60); assert.ok(Math.abs(S.g.kurs() - k) > .02);
  S.krok(300); assert.equal(zbierzKrok(sc, 0).tor.priorytet, false);
});

test('okręt wyłączony przez gracza przed wpięciem też wraca włączony; F9 i przestawienie zostawiają go włączonego', () => {
  const S = wKanale(), { sc, tor } = S;
  assert.ok(rozkazZasilania(sc, 'okret', false)); S.krok(150); assert.equal(powerStateOf(S.g), POWER_OFF);
  S.rozkaz('zamow', { wojskowy: 1, reputacja: 60 }); S.do(() => S.faza() === 'gotowy' && tor.st.kol.wolna(), 90);
  S.rozkaz('jedz'); S.krok(200); assert.equal(powerStateOf(S.g), POWER_OFF);
  // F9: okręt od nowa na platformie, włączony, z otwartymi uchwytami; droga od razu wolna
  assert.ok(S.rozkaz('start').ok); assert.deepEqual([powerStateOf(S.g), S.g.engineIgn.state, tor.uchwyt, S.faza(), tor.st.kol.wolna()], [POWER_ON, ENGINE_RUNNING, 0, 'stoi', true]);
  S.rozkaz('jedz'); S.krok(60); assert.ok(tor.uchwyt > .8 && tor.v === 0, 'platforma czeka, aż okręt zgaśnie'); S.krok(70); assert.ok(tor.v > 0 && powerStateOf(S.g) === POWER_OFF);
  S.krok(100); S.g.ustawPoze(100, 200, 0, 0); S.krok(1);
  assert.equal(tor.stan, null); assert.equal(powerStateOf(S.g), POWER_STARTUP); S.krok(400); assert.deepEqual([powerStateOf(S.g), S.g.engineIgn.state], [POWER_ON, ENGINE_RUNNING]);
});

test('rezygnacja: w kolejce, w drodze nad platformę, w zejściu, na platformie i z zamkniętymi uchwytami — zawsze oddaje włączony okręt', () => {
  const dalej = (S) => { S.do(() => !S.tor.prowadzi && !S.tor.stan, 20); assert.equal(S.faza(), null); assert.equal(S.tor.prawo, null); S.krok(120); assert.equal(powerStateOf(S.g), POWER_ON); const k = S.g.kurs(); S.sc.wejscie.lewo = true; S.krok(60); S.sc.wejscie.lewo = false; assert.ok(Math.abs(S.g.kurs() - k) > .02, 'stery działają'); };
  const zamow = (o, okret = 'custos') => { const S = wKanale(okret, o); assert.ok(S.rozkaz('zamow', S.tor.klient).ok); assert.equal(S.rozkaz('zamow').ok, false); return S; };
  const A = zamow({ klient: { reputacja: 0 } }, 'atlas'); A.krok(60); assert.equal(A.faza(), 'kolejka'); assert.ok(!A.tor.prowadzi, 'w kolejce gracz lata sam'); A.rozkaz('rezygnuj'); dalej(A);
  const B = zamow(); B.do(() => B.faza() === 'naprowadza'); B.krok(150); B.rozkaz('rezygnuj'); dalej(B);
  const C = zamow(); C.do(() => C.faza() === 'opada', 60); C.krok(150); C.rozkaz('rezygnuj'); assert.equal(C.faza(), 'unosi'); dalej(C);
  const E = zamow(); E.do(() => E.faza() === 'gotowy', 60); E.rozkaz('rezygnuj'); assert.equal(E.faza(), 'odpina'); assert.equal(E.rozkaz('jedz').ok, false); E.do(() => E.faza() === 'unosi', 8); E.krok(100); dalej(E);
  assert.ok(E.zero()[2] > E.O.nad + 100, 'okręt uniósł się nad platformę');
  // i jeszcze raz od nowa
  assert.ok(E.rozkaz('zamow', E.tor.klient).ok); E.do(() => E.faza() === 'gotowy', 60);
  const F = zamow(); F.do(() => F.faza() === 'gotowy' && F.tor.st.kol.wolna(), 60); F.rozkaz('start'); F.rozkaz('jedz'); F.krok(40); assert.equal(F.tor.v, 0); assert.ok(F.rozkaz('rezygnuj').ok); dalej(F);
  assert.equal(F.rozkaz('rezygnuj').ok, false);
});

test('przejęcie w obrocie i rezygnacja w połowie zejścia: prędkość i obrót zmieniają się płynnie', () => {
  const badaj = (S, n, co) => { let a = 0, om = 0, v0 = S.b.vel, q0 = S.b.angVel; v0 = [v0.x, v0.y, v0.z]; q0 = [q0.x, q0.y, q0.z]; for (let i = 0; i < n; i++) { S.krok(); const v = [S.b.vel.x, S.b.vel.y, S.b.vel.z], q = [S.b.angVel.x, S.b.angVel.y, S.b.angVel.z]; a = Math.max(a, dl(v[0] - v0[0], v[1] - v0[1], v[2] - v0[2]) * 60); om = Math.max(om, dl(q[0] - q0[0], q[1] - q0[1], q[2] - q0[2]) * 60); v0 = v; q0 = q; } assert.ok(a < 420 && om < 1.8, `${co}: ${a.toFixed(0)} m/s², ${om.toFixed(2)} rad/s²`); };
  for (const [klawisz, os] of [['beczkaL', 'przechył'], ['beczkaP', 'przechył'], ['dziobGora', 'pochylenie']]) {
    const S = wKanale(); S.sc.wejscie[klawisz] = true; S.krok(70); const w = S.b.angVel; assert.ok(dl(w.x, w.y, w.z) > .25, `${os}: okręt się obraca`);
    assert.ok(S.rozkaz('zamow', S.tor.klient).ok); S.do(() => { badaj(S, 1, klawisz); return S.tor.prowadzi; }, 20); badaj(S, 600, klawisz); assert.ok(Math.abs(S.R[6]) < .01 && Math.abs(S.R[7]) < .02 && S.R[8] > .99, 'kadłub w poziomie');
  }
  for (const ile of [30, 120, 170, 260, 310]) { const S = wKanale(); S.rozkaz('zamow', S.tor.klient); S.do(() => S.faza() === 'opada', 60); S.krok(ile); S.rozkaz('rezygnuj'); assert.equal(S.faza(), 'unosi'); badaj(S, 420, `zejście, krok ${ile}`); assert.equal(S.faza(), null); }
});

test('panel i dźwięk dostają prawdę: faza po W, okolica stacji tylko poza platformą, w prowadzeniu bez hamulca z klawisza S', () => {
  const S = wKanale(), { sc, tor } = S; S.rozkaz('start'); assert.equal(S.faza(), 'stoi'); S.rozkaz('jedz'); assert.equal(S.faza(), 'wpina', 'uchwyty się zamykają, U dalej rezygnuje');
  S.krok(25); S.rozkaz('przerwij'); S.krok(2); assert.equal(S.faza(), 'wpina'); S.krok(130); assert.equal(S.faza(), 'gotowy', 'S w trakcie zamykania: uchwyty się domykają'); assert.equal(powerStateOf(S.g), POWER_OFF);
  S.rozkaz('jedz'); S.krok(40); S.rozkaz('przerwij'); S.do(() => tor.v === 0, 5); const k = zbierzKrok(sc, 0).tor; assert.deepEqual([k.stan, k.kolejka.faza, k.kolejka.blisko], ['czeka', null, false], 'postój w wyrzutni: mówi napis przejazdu'); assert.ok(S.rozkaz('jedz').ok);
  const H = wKanale('custos', { v: 300 }); H.sc.wejscie.wstecz = true; H.krok(5); H.rozkaz('zamow', H.tor.klient); H.do(() => H.tor.prowadzi, 20); H.sc.wejscie.wstecz = false; H.krok(3); assert.equal(zbierzKrok(H.sc, 0).sterDysz.hamowanie, 0); assert.match(H.sc.powrotDoPlaszczyzny().powod, /stacja/);
});

test('odmowy: poza strefą, wrogie nastawienie, skok, wrak; zamówienie przepada, gdy okręt odleci od stacji', () => {
  const S = wKanale('custos', { s: -30000 }); assert.match(S.rozkaz('zamow').powod, /Podleć/); assert.equal(zbierzKrok(S.sc, 0).tor.kolejka.blisko, false);
  S.ustaw(-6000, 0, 0, 0, 0); S.krok(2); assert.match(S.rozkaz('zamow', { wojskowy: 1, reputacja: -90 }).powod, /odmawia/);
  assert.ok(S.rozkaz('zamow', { reputacja: 0 }).ok); S.ustaw(-20000, 0, 0, 0, 0); S.krok(60 * 19); assert.equal(S.faza(), 'kolejka'); S.krok(120); assert.equal(S.faza(), null);
  S.sc.wnetrznosci.stan(S.g).hp = 0; S.krok(3); assert.match(S.rozkaz('zamow').powod, /zniszczony/);
  const przed = S.tor.st.kol.lista.map((e) => e.s); S.krok(300); assert.ok(S.tor.st.kol.lista.some((e, i) => e.s !== przed[i]), 'ruch przy stacji trwa po śmierci gracza');
});
