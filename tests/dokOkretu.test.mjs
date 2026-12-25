// Dok okrętu gracza (`src/okrety-szkielet/dok/`) w prawdziwej scenie fizyki: naprowadzenie, uchwyty i zasilanie, naprawa do stanu fabrycznego razem z
// lustrem strony, wymiana broni, paliwo i odlot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { poraniony, wPorcie } from './helpers/dokScena.mjs';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import { BLOKADA_DOKU, blokadaDoku, blokadaZasilaniaDoku } from '../src/okrety-szkielet/dok/dok.js';
import { DOK_R01, daneDoku, stanowiskaR01 } from '../src/okrety-szkielet/dok/stanowiska.js';
import { ukrytaNaStale } from '../src/okrety-szkielet/dok/odbudowa.js';
import { BARKA, MAGAZYN, PIERSCIEN, WymianaBroni, drogaBroni, grupyBroni, miejsceLoza, nosnik, rozkladBarki, spisUzbrojenia } from '../src/okrety-szkielet/dok/uzbrojenie.js';
import { RODZINY_WIEZ, bronOkretu } from '../src/okrety-szkielet/walka/bronie.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { POWER_OFF, POWER_ON, powerStateOf } from '../src/game/shipPower.js';

const BEZ = { skip: !saDaneOkretow && 'brak danych okrętów' }, dl = Math.hypot;
const brakuje = (g) => { let n = 0; for (let o = 0; o < g.stan.n; o++) if (g.stan.stan[o] !== 0 && !ukrytaNaStale(g.stan.M, o)) n++; return n; };

test('stanowiska: D01 i D02 leżą na osiach pochylni R01, w fizyce i w scenie tak samo', () => {
  const p = { x: 1000, y: -500, kurs: 0 }, s = stanowiskaR01(p), f = daneDoku(p, { X: 400, Y: 300 });
  assert.deepEqual(s.map((m) => [m.id, m.x, m.y]), [['D01', 4110, -500], ['D02', -2110, -500]]);
  assert.deepEqual(f.map((m) => [m.x, m.y]), [[3710, -800], [-2510, -800]]);
  assert.ok(Math.abs(s[0].kat - Math.PI / 2) < 1e-12, 'oś doku patrzy w kosmos (+Y portu)');
});

for (const [okret, o] of [['custos', {}], ['custos', { d: 17000, b: -1700, z: 900, psi: 2.4, v: 420 }], ['jacht-tn', { d: -1500, b: 700, z: -200, psi: 1.5, v: 200 }], ['atlas', { d: 13800, b: 300, v: 260 }]]) {
  test(`${okret} ${JSON.stringify(o)}: dok prowadzi okręt bez szarpnięć i nie ociera go o ściany`, BEZ, async () => {
    const S = await wPorcie(okret, o), { sc, t } = S, pol = (S.g.d.obrys.y1 - S.g.d.obrys.y0) / 2, dlug = (S.g.d.obrys.x1 - S.g.d.obrys.x0) / 2;
    assert.ok(S.rozkaz('dok').ok); assert.equal(blokadaDoku(sc, 'warp'), BLOKADA_DOKU); assert.equal(blokadaZasilaniaDoku(sc), '');
    let a = 0, om = 0, v0 = [S.b.vel.x, S.b.vel.y, S.b.vel.z], w0 = [S.b.angVel.x, S.b.angVel.y, S.b.angVel.z], n = 0, bok = 0;
    const czas = S.do(() => {
      const v = [S.b.vel.x, S.b.vel.y, S.b.vel.z], w = [S.b.angVel.x, S.b.angVel.y, S.b.angVel.z], q = S.miejsce();
      if (++n > 2) { a = Math.max(a, dl(v[0] - v0[0], v[1] - v0[1], v[2] - v0[2]) * 60); om = Math.max(om, dl(w[0] - w0[0], w[1] - w0[1], w[2] - w0[2]) * 60); }
      if (q.d > dlug && q.d < DOK_R01.wlot - dlug) bok = Math.max(bok, Math.abs(q.b) + pol + dlug * Math.abs(Math.sin(t.os?.psi ?? 0)));
      v0 = v; w0 = w; return t.faza === 'osiada';
    }, 90);
    assert.ok(a < 320, `przyspieszenie ${a.toFixed(0)} m/s²`); assert.ok(om < 1.2, `przyspieszenie kątowe ${om.toFixed(2)}`);
    assert.ok(bok < DOK_R01.polowa, `burta ${bok.toFixed(0)} m od osi, ściana ${DOK_R01.polowa}`); assert.ok(czas < 60, `na miejscu po ${czas.toFixed(0)} s`);
    S.do(() => t.faza === 'stoi', 12);
    assert.deepEqual([t.uchwyt, powerStateOf(S.g), S.g.engineIgn.state], [1, POWER_OFF, 0]); assert.equal(blokadaZasilaniaDoku(sc), BLOKADA_DOKU);
    const q = S.miejsce(); assert.ok(Math.abs(q.d - DOK_R01.postoj) + Math.abs(q.b) + Math.abs(q.z) < 1e-3, 'początek modelu dokładnie na stanowisku');
    const p0 = { ...S.b.pos }; S.krok(300); assert.ok(dl(S.b.pos.x - p0.x, S.b.pos.y - p0.y, S.b.pos.z - p0.z) < 1e-6, 'w uchwytach ani drgnie');
    assert.ok(S.rozkaz('dok').ok); const wyj = S.do(() => t.faza === null, 14);
    assert.ok(wyj > 3 && powerStateOf(S.g) === POWER_ON || powerStateOf(S.g) === 3, 'odlatuje włączony'); assert.equal(t.trzyma, false); assert.ok(dl(S.b.vel.x, S.b.vel.y) < 1e-6);
    sc.wejscie.naprzod = true; S.krok(360); assert.ok(dl(S.b.vel.x, S.b.vel.y) > 20, 'stery działają'); assert.equal(blokadaDoku(sc, 'warp'), '');
  });
}

test('prośba spoza strefy, w skoku i z platformy toru dostaje odmowę; rezygnacja w powietrzu oddaje stery od razu', BEZ, async () => {
  const S = await wPorcie('custos', { d: 24000 });
  assert.equal(S.rozkaz('dok').powod, 'Podleć do bramy doku');
  S.ustaw(14000, 0, 0, 0); S.krok(2);
  S.sc.tor = { stan: 'czeka', wyj: {}, T: {}, zam: null }; assert.equal(S.rozkaz('dok').powod, 'Okręt trzyma kolej ringu'); S.sc.tor = null;
  assert.ok(S.rozkaz('dok').ok); S.krok(200); assert.equal(S.t.faza, 'naprowadza');
  assert.ok(S.rozkaz('dok').ok); assert.equal(S.t.faza, null); S.krok(3); assert.equal(powerStateOf(S.g), POWER_ON);
  assert.ok(S.rozkaz('dok').ok); S.krok(120); S.sc.reset(); assert.equal(S.t.faza, null, 'reset sceny zdejmuje dok, stanowiska zostają'); assert.equal(S.t.miejsca.length, 2);
});

for (const okret of ['hasta', 'jacht-tn']) {
  test(`${okret}: naprawa wszystkiego oddaje okręt fabryczny, a lustro strony widzi to samo`, BEZ, async () => {
    const wz = await wPorcie(okret, {}), S = await wPorcie(okret, { lustro: true }), { sc, t, g } = S, F = wz.sc.gracz.model.bodies[0];
    poraniony(S, okret === 'hasta' ? { r: .08, strzaly: 6 } : {}); assert.ok(!g.zniszczony, 'okręt dolatuje do doku żywy'); await S.wDoku();
    const ile = brakuje(g), zerw = g.zerwLicz; assert.ok(ile > 3 && zerw > 3, `uszkodzenia: ${ile} obiektów, ${zerw} belek`);
    const zap = t.plan.wszystko; assert.ok(zap.czas > 5 && zap.koszt > 0 && t.plan.uklady.czas <= zap.czas);
    S.krok(60); const poza = Float64Array.from(g.X), rama = [...g.model.ramaM.o];
    const w = S.rozkaz('napraw', 'wszystko'); assert.ok(w.ok, w.powod); assert.ok(Math.abs(w.czas - zap.czas) < 1);
    S.krok(1); let skok = 0; for (let i = 0; i < poza.length; i++) if (poza[i] === poza[i] && g.X[i] === g.X[i]) skok = Math.max(skok, Math.abs(g.X[i] - poza[i]));
    assert.ok(skok < .2 && dl(...g.model.ramaM.o.map((v, i) => v - rama[i])) < 1e-6, `rozpoczęcie naprawy nie rusza okrętu (${skok})`);
    let postep = 0, lotow = 0, krok = 0; const L = S.lustro.gracz;
    S.naKrok = (k) => { const n = k.dok.naprawa; if (!n?.trwa) return; assert.ok(n.postep >= postep); postep = n.postep; lotow = Math.max(lotow, k.dok.praca.loty.length);
      if (++krok % 97 === 0) { assert.equal(new Set(L.stan.wolne).size, L.stan.wolne.length, 'lista płyt w locie bez powtórzeń'); assert.deepEqual([...L.stan.stan], [...g.stan.stan]); } };
    const czas = S.do(() => !t.naprawa, 200);
    assert.ok(Math.abs(czas - zap.czas) < 2, `zapowiedź ${zap.czas.toFixed(1)}, trwało ${czas.toFixed(1)}`); assert.ok(lotow > 1);
    S.krok(120); const b = g.model.bodies[0];
    assert.equal(brakuje(g), 0); assert.equal(g.zerwLicz, 0); assert.equal(g.model.bodies.length, 1); assert.equal(b.activeNodes, b.nodeStore.count);
    assert.equal(b.mass, F.mass); assert.deepEqual([...b.invInertiaLocal], [...F.invInertiaLocal]); assert.deepEqual([...b.beamStore.rest], [...b.beamStore.restBase]);
    assert.ok(g.X.every((v, i) => Math.abs(v - g.model.P0[i]) < 1e-9), 'każdy węzeł na swoim miejscu'); assert.ok(g.stan.hp.every((v, o) => v === g.stan.hpMax[o]));
    assert.equal(g.wn.kadlub, 1); assert.ok(Math.abs(g.wn.hp - g.wn.hpMax) < 1e-9); assert.equal(g.wn.silZywe, g.wn.W.silniki.n); assert.ok(g.walka.zyje.every((v) => v === 1));
    assert.deepEqual([...L.stan.stan], [...g.stan.stan]); assert.equal(L.stan.wolne.length, g.stan.wolne.length); assert.equal(L.zerw.reduce((s, v) => s + v, 0), 0);
    for (let i = 0; i < g.stan.poza.length; i++) if (g.stan.poza[i] !== L.stan.poza[i]) assert.fail(`poza ${i}: ${g.stan.poza[i]} ≠ ${L.stan.poza[i]}`);
    assert.equal(t.plan.wszystko.czas, 0, 'nie ma już czego naprawiać'); assert.equal(S.rozkaz('napraw', 'wszystko').powod, 'Nie ma czego naprawiać');
    // naprawiony okręt zachowuje się jak nowy: ten sam strzał robi tę samą szkodę (rozpady silnik sprawdza co kilka kroków, więc oba w tym samym rytmie)
    S.rozkaz('dok'); S.do(() => t.faza === null, 14); assert.equal(brakuje(g), 0); while ((g.model.kroki - wz.g.model.kroki) % g.model.D.config.splitCheckInterval) S.krok(1);
    for (const q of [S, wz]) for (let i = 0; i < 6; i++) q.sc.strzelM('ciezka', i * 6, -300, 4, 0, 1, 0, q.sc.gracz);
    assert.equal(S.g.stan.licz.oderwane, wz.g.stan.licz.oderwane); for (let i = 0; i < 12; i++) { S.krok(1); wz.krok(1); assert.equal(S.g.zerwLicz, wz.g.zerwLicz); }
  });
}

test('naprawa samych układów: wieże i silniki wracają, reszta zostaje, a przerwanie niczego nie gubi', BEZ, async () => {
  const S = await wPorcie('hasta', { lustro: true }), { g, t } = S;
  poraniony(S, { x: .22, r: .06, strzaly: 4 }); S.sc.walka.wiezeOkretu(g); const w = g.walka.def[0].o, si = g.wn.W.silniki.o[0];
  g.stan.oderwij(g.model, w, 3, 0, 0, 20, S.sc.czas); g.stan.oderwij(g.model, si, 3, 0, 0, 20, S.sc.czas); S.krok(30);
  assert.ok(!g.zniszczony); assert.equal(g.walka.zyje[0], 0); await S.wDoku();
  const przed = brakuje(g), kadlub = g.wn.kadlub; assert.ok(t.plan.uklady.czas < t.plan.wszystko.czas && t.plan.uklady.R.wieze >= 1 && t.plan.uklady.R.silniki >= 1);
  S.rozkaz('napraw', 'uklady'); S.do(() => !t.naprawa, 120); S.krok(60);
  assert.equal(g.walka.zyje[0], 1); assert.equal(g.wn.silZywe, g.wn.W.silniki.n); assert.ok(brakuje(g) < przed && brakuje(g) > 0, `zostało ${brakuje(g)} z ${przed}`); assert.ok(g.wn.kadlub >= kadlub);
  // przerwanie w połowie: w powietrzu nic nie zostaje, a to, co zrobione, trzyma się w locie
  S.rozkaz('napraw', 'wszystko'); S.krok(60 * 6); S.rozkaz('stopNaprawy'); S.do(() => !t.naprawa, 20); S.krok(5);
  const po = brakuje(g); assert.equal(g.stan.montaz.reduce((s, v) => s + v, 0), 0); assert.ok(po > 0);
  S.rozkaz('dok'); S.do(() => t.faza === null, 14); S.sc.wejscie.naprzod = true; S.krok(600); assert.equal(brakuje(g), po, 'w locie nic nie odpada'); assert.ok(!g.zniszczony);
  assert.deepEqual([...S.lustro.gracz.stan.stan], [...g.stan.stan]);
});

test('wymiana broni: stara schodzi z gniazda, nowa strzela, a zapis przeżywa reset', BEZ, async () => {
  const S = await wPorcie('atlas', { lustro: true }), { sc, g, t } = S; await S.wDoku();
  const G = grupyBroni(g, (B) => sc.walka.lot(B)), bat = G.find((q) => q.nazwa === 'Bateria'); assert.equal(bat.ile, 8); assert.ok(bat.bronie.length >= 4 && bat.bronie.every((b) => b.sila > 0 && b.zasieg > 0 && b.koszt > 0));
  // pobór mocy to energia strzału na czas przeładowania: działa balistyczne nie biorą nic, plazma dużo
  for (const b of bat.bronie) { const B = bronOkretu(b.id); assert.ok(Math.abs(b.moc - (B.energia > 0 ? B.energia / B.przeladowanie : 0)) < 1e-9, b.id); } assert.ok(bat.bronie.some((b) => b.moc > 0) && bat.bronie.some((b) => b.moc === 0));
  const F = wiezeModelu(g.d), i = bat.gniazda.find((q) => nosnik(F[q]) === 'suwnica'), j = bat.gniazda.find((q) => nosnik(F[q]) === 'drony'); assert.ok(i !== undefined && j !== undefined, 'dolne wieże biorą drony');
  assert.equal(S.rozkaz('bron', { gniazda: [i], bron: 'laser_pd_mk1' }).powod, 'Nie ma gdzie jej osadzić');
  const w = S.rozkaz('bron', { gniazda: [i, j], bron: 'special_plasma_gatling' }); assert.ok(w.ok, w.powod);
  let pusta = false, trzyma = false, etapy = new Set();
  S.naKrok = (k) => { const q = k.dok.wymiana; if (!q) return; for (const [n, e] of q.gniazda) { etapy.add(e); if (e > 0) { pusta = S.lustro.gracz.walka.def[n].rodzinaObrazu === null; } } };
  const czas = S.do(() => { if (t.bron?.trzyma && !trzyma) { trzyma = true; } return !t.bron; }, 90);
  assert.ok(pusta && trzyma && etapy.size === 5); assert.ok(Math.abs(czas - w.czas) < 1.5, `zapowiedź ${w.czas}, trwało ${czas}`);
  for (const ok of [g, S.lustro.gracz]) for (const q of [i, j]) { const d = ok.walka.def[q]; assert.equal(d.bron, 'special_plasma_gatling'); assert.equal(d.rodzinaObrazu, 'plasmaGatling'); assert.equal(ok.walka.bron[q], bronOkretu('special_plasma_gatling')); assert.deepEqual(d.p, F[q].p); }
  assert.equal(F[i].bron, 'special_yamato_cannon', 'model okrętu zostaje fabryczny'); assert.equal(g.walka.zyje[i], 1);
  const pier = PIERSCIEN.plasmaGatling * g.walka.def[i].skala; assert.ok(pier <= PIERSCIEN.yamato * F[i].skala + 1e-9 || g.walka.def[i].skala <= 1.35 * 1.75, 'nowa wieża mieści się na podstawie');
  const spis = spisUzbrojenia(g); assert.deepEqual(Object.values(spis), ['special_plasma_gatling', 'special_plasma_gatling']);
  sc.ustawWyposazenie(JSON.parse(JSON.stringify(spis))); sc.reset(); sc.krok(); assert.deepEqual(spisUzbrojenia(sc.gracz), spis);
  sc.ustawWyposazenie({ 'czesc__gniazdo-001': 'mars_valkyrie', nieMa: 'railgun_mk2' }); sc.reset(); sc.krok(); assert.deepEqual(spisUzbrojenia(sc.gracz), {}, 'wpis, który nie pasuje, jest pomijany');
});

test('trafienie w czasie naprawy nie rozcina okrętu, a dok przerwany w połowie wymiany oddaje broń na gniazda', BEZ, async () => {
  const S = await wPorcie('atlas', { lustro: true }), { sc, g, t } = S, W = sc.wnetrznosci, ob = g.d.obrys, L = ob.x1 - ob.x0, n = g.sz.n;
  S.rozkaz('uszkodz'); S.krok(240); await S.wDoku(); assert.ok(S.rozkaz('napraw', 'uklady').ok); S.krok(120);
  for (const y of [-.6, -.3, 0, .3, .6]) W._impuls(g, W.stan(g), ob.x1 - .16 * L, y * ob.y1, 0, .05 * L, 40000, .055 * L, 45, 160, 60);
  S.do(() => { assert.equal(g.model.bodies.length, 1); assert.equal(g.model.bodies[0].nodeStore.count, n); return !t.naprawa; }, 130);
  assert.equal(g.model.bodies[0].noSplit, false); const P0 = g.model.P0, X = g.X; let krzywe = 0;
  for (let k = 0; k < n; k++) if (g.model.indeksCiala(k) === 0 && dl(X[k * 3] - P0[k * 3], X[k * 3 + 1] - P0[k * 3 + 1], X[k * 3 + 2] - P0[k * 3 + 2]) > 20) krzywe++;
  assert.equal(krzywe, 0, 'naprawa pisze we własne węzły');
  S.krok(60);      // odcięte kawałki schodzą z okrętu dopiero po pracy
  // narzędzie przestawia okręt, gdy jedna broń wisi, a druga jest już na barce
  const G = grupyBroni(g).find((q) => q.nazwa === 'Działa'), gn = G.gniazda.filter((i) => g.walka.zyje[i]).slice(0, 3), stare = gn.map((i) => g.walka.def[i].bron), nowa = G.bronie.find((b) => !stare.includes(b.id)).id;
  assert.ok(S.rozkaz('bron', { gniazda: gn, bron: nowa }).ok); S.do(() => t.bron.wToku.some((q) => q.etap === 2), 40);
  assert.deepEqual(Object.values(spisUzbrojenia(g)), [], 'zapis w połowie pracy trzyma starą broń'); S.ustaw(26000, 0, 0, 0); S.krok(3); assert.equal(t.faza, null);
  for (const ok of [g, S.lustro.gracz]) { assert.deepEqual(gn.map((i) => ok.walka.def[i].bron), stare); assert.ok(gn.every((i) => !ok.walka.def[i].puste && ok.walka.zyje[i] === 1), 'żadne gniazdo nie zostaje puste'); }
});

test('odlot w czasie wymiany czeka na osadzenie zaczętych sztuk, zniszczone gniazdo jest pomijane, a powtórzone liczy się raz', BEZ, async () => {
  const S = await wPorcie('atlas', { lustro: true }), { sc, g, t } = S; await S.wDoku(); const F = wiezeModelu(g.d);
  const bat = grupyBroni(g).find((q) => q.nazwa === 'Bateria'), gn = bat.gniazda, id = 'special_plasma_gatling';
  assert.ok(S.rozkaz('bron', { gniazda: [gn[0], gn[0], gn[1], gn[2], 999, 1.5, null], bron: id }).ok); assert.equal(t.bron.ile, 3);
  S.do(() => t.bron.trzyma, 40); const pierwsza = t.bron.wToku[0].i, druga = t.bron.kolejka[0].i, paliwo = g.paliwo.ile;
  assert.ok(S.rozkaz('dok').ok); assert.equal(t.faza, 'odpina'); S.krok(60); assert.equal(t.uchwyt, 1, 'uchwyty trzymają, póki broń wisi');
  S.do(() => t.faza === null, 60); assert.equal(g.walka.def[pierwsza].bron, id); assert.equal(g.walka.def[druga].bron, F[druga].bron); assert.ok(gn.every((i) => g.walka.zyje[i] === 1));
  assert.equal(g.paliwo.ile, paliwo); assert.deepEqual(S.lustro.gracz.paliwo, g.paliwo);
  // F9: ten sam okręt z tą samą bronią i paliwem, w rdzeniu i w lustrze
  g.paliwo.ile = g.paliwo.maks * .4; S.krok(2); sc.reset(); S.lustro.reset(); sc.krok();
  for (const q of [sc, S.lustro]) { q.walka.wiezeOkretu(q.gracz); q.nalozWyposazenie(q.gracz); assert.deepEqual(Object.values(spisUzbrojenia(q.gracz)), [id]); assert.ok(Math.abs(q.gracz.paliwo.ile / q.gracz.paliwo.maks - .4) < 1e-6); }
});

test('trafione gniazdo w kolejce: suwnica je omija, a wymiana dochodzi do końca', BEZ, async () => {
  const S = await wPorcie('atlas'), { g, t } = S; await S.wDoku(); const F = wiezeModelu(g.d), gn = grupyBroni(g).find((q) => q.nazwa === 'Bateria').gniazda.filter((i) => nosnik(F[i]) === 'suwnica').slice(0, 2);
  assert.ok(S.rozkaz('bron', { gniazda: gn, bron: 'special_goliath_autocannon' }).ok); const drugie = t.bron.kolejka[1].i; S.do(() => t.bron.trzyma, 40);
  g.stan.oderwij(g.model, F[drugie].o, 1, 0, 0, 30, g.stan._czasLotu); S.do(() => !t.bron, 60); assert.equal(g.walka.def[drugie].bron, F[drugie].bron); assert.equal(g.walka.def.filter((d) => d.bron === 'special_goliath_autocannon').length, 1);
});

test('przerwana i częściowa naprawa nie prostuje reszty okrętu za darmo, a trafienie w czasie pracy zostaje', BEZ, async () => {
  const S = await wPorcie('atlas', { lustro: true }), { g, t } = S; await S.wDoku(); const m = g.model, s = m.bodies[0].nodeStore;
  for (let k = 0; k < 40; k++) { s.x[k * 7] += .8; s.px[k * 7] += .8; s.hp[k * 7 + 1] *= .5; } S.krok(3);
  assert.ok(S.rozkaz('napraw', 'wszystko').ok); S.rozkaz('stopNaprawy'); S.do(() => !t.naprawa, 20); S.krok(3);
  let krzywe = 0, slabe = 0; const P0 = m.P0, q = m.bodies[0].nodeStore; for (let k = 0; k < q.count; k++) { if (Math.abs(g.X[k * 3] - P0[k * 3]) > .2) krzywe++; if (q.hp[k] < q.maxHp[k] * .9) slabe++; } assert.ok(krzywe > 10 && slabe > 10, `krzywe ${krzywe}, słabe ${slabe}`);
  assert.ok(t.plan.wszystko.czas > 0); assert.ok(S.rozkaz('napraw', 'wszystko').ok);
  // rdzeń trafiony w trakcie: ubytek zostaje, reszta idzie dalej
  S.do(() => !t.naprawa, 130); const n = m.bodies[0].nodeStore; for (let k = 0; k < n.count; k++) assert.ok(n.hp[k] === n.maxHp[k]);
  g.wn.hp = g.wn.hpMax * .5; S.krok(2); t.podpis = NaN; S.krok(2); assert.ok(S.rozkaz('napraw', 'wszystko').ok); S.krok(120); const przed = g.wn.hp; g.wn.hp -= .1 * g.wn.hpMax; S.krok(1); assert.ok(g.wn.hp < przed - .05 * g.wn.hpMax); S.do(() => !t.naprawa, 40); assert.ok(Math.abs(g.wn.hp / g.wn.hpMax - .9) < .01, `${g.wn.hp / g.wn.hpMax}`);
});

test('magazyn broni i barka: każda wieża ma pierścień, łoża się nie stykają, a droga między gniazdem a łożem jest ciągła i omija kadłub', BEZ, async () => {
  for (const L of Object.values(MAGAZYN)) for (const id of L) { const B = bronOkretu(id); assert.ok(B, id); if (B.rodzina) assert.ok(RODZINY_WIEZ[B.rodzina] && PIERSCIEN[B.rodzina] > 0, id); }
  for (const [n, r] of [[2, 26], [9, 16], [13, 16], [24, 3], [25, 11]]) {
    const R = rozkladBarki(n, r), m = []; for (let i = 0; i < n; i++) m.push(miejsceLoza(R, i, [0, 0]));
    for (let i = 0; i < n; i++) { for (let j = 0; j < i; j++) assert.ok(Math.hypot(m[i][0] - m[j][0], m[i][1] - m[j][1]) > 2 * r * BARKA.loze, `łoża ${i} i ${j}`); assert.ok(Math.abs(m[i][0] - BARKA.przodX * R.skala) + r <= BARKA.pokladX * R.skala / 2 + 1 && Math.abs(m[i][1]) + r <= BARKA.pokladY * R.skala / 2 + 1, 'łoże na pokładzie'); }
    assert.ok(R.skala <= BARKA.skalaMaks, `barka × ${R.skala}`);
  }
  for (const okret of ['atlas', 'supercapital-tn']) {
    const S = await wPorcie(okret), F = wiezeModelu(S.g.d), a = [0, 0, 0], b = [0, 0, 0], ob = S.g.d.obrys;
    for (const g of grupyBroni(S.g)) {
      const id = g.bronie.find((q) => q.id !== g.bron).id, { praca } = WymianaBroni.przygotuj(S.sc, S.g, { gniazda: g.gniazda, bron: id }), K = praca.barka, R = K.R;
      assert.ok(Math.abs(K.y) - BARKA.polowa * R.skala > K.pol + 20, 'barka obok burty');
      for (const q of praca.kolejka) {
        const w = F[q.i], m = miejsceLoza(R, q.odklada, [0, 0]);
        assert.equal(drogaBroni(w, 1, 0, K, q.odklada, a), 0); assert.ok(dl(a[0] - w.p[0], a[1] - w.p[1], a[2] - w.p[2]) < 1e-9);
        assert.equal(drogaBroni(w, 2, 1, K, q.odklada, a), 1); assert.ok(dl(a[0] - K.x - m[0], a[1] - K.y - m[1], a[2] - K.z) < 1e-9, 'stara broń staje na wolnym łożu');
        for (const [e, l, f, l2] of [[1, q.odklada, 2, q.odklada], [3, q.bierze, 4, q.bierze]]) { drogaBroni(w, e, 1, K, l, a); drogaBroni(w, f, 0, K, l2, b); assert.ok(dl(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-9, `${w.nazwa}: etap ${e} → ${f}`); }
        for (let u = .02; u < 1; u += .02) { drogaBroni(w, 2, u, K, q.odklada, a); const M = S.g.d.mapa, c = Math.floor((a[1] - M.y0) / M.cell) * M.W + Math.floor((a[0] - M.x0) / M.cell), luz = Math.max(a[2] - M.top[c], M.bot[c] - a[2]); assert.ok(!(Math.abs(a[1]) < K.pol) || !(luz < 22), `${okret}/${w.nazwa}: broń ${luz} m od kadłuba przy u ${u.toFixed(2)} ${a.map(Math.round)}`); }
      }
    }
  }
});

for (const okret of ['jacht-tn', 'supercapital-tn', 'supercapital-mars']) test(`szybka próba, ${okret}: okręt przeżywa szkody i jest co naprawiać`, BEZ, async () => {
  const S = await wPorcie(okret), { g, t } = S; assert.ok(S.rozkaz('uszkodz').ok); S.krok(240); assert.ok(!g.zniszczony && !S.b.dead); await S.wDoku();
  const P = t.plan.wszystko, R = P.R; assert.ok(R.plyty > 40 && R.wieze > 0 && R.belekWidocznych > 20, JSON.stringify({ plyty: R.plyty, wieze: R.wieze, belki: R.belekWidocznych })); assert.ok(P.czas > 25 && P.czas < 130, `${P.czas}`);
  assert.equal(S.rozkaz('uszkodz').ok, false, 'w doku nikt okrętu nie psuje');
});

test('paliwo: dok napełnia zbiornik, warp je zużywa tylko przy włączonej zasadzie', BEZ, async () => {
  const S = await wPorcie('custos', {}), { sc, g, t } = S; assert.equal(g.paliwo.ile, g.paliwo.maks);
  S.rozkaz('paliwo', { ile: .25 }); await S.wDoku(); assert.ok(S.rozkaz('tankuj').ok);
  const czas = S.do(() => !t.paliwo, 80); assert.equal(g.paliwo.ile, g.paliwo.maks); assert.ok(czas > 30 && czas < 50, `${czas}`); assert.equal(S.rozkaz('tankuj').powod, 'Zbiorniki są pełne');
  S.rozkaz('dok'); S.do(() => t.faza === null, 14);
  sc.naped.warp.state = 'active'; const ile = g.paliwo.ile; for (let i = 0; i < 60; i++) { const { zuzywajPaliwo } = await import('../src/okrety-szkielet/dok/paliwo.js'); zuzywajPaliwo(sc, 1 / 60); } assert.equal(g.paliwo.ile, ile);
  S.rozkaz('paliwo', { zuzycie: 'podroz' }); const { zuzywajPaliwo, brakPaliwa } = await import('../src/okrety-szkielet/dok/paliwo.js'); for (let i = 0; i < 60; i++) zuzywajPaliwo(sc, 1 / 60);
  assert.ok(g.paliwo.ile < ile * .95); g.paliwo.ile = 0; assert.match(brakPaliwa(sc, 'warp'), /Brak paliwa/); assert.equal(brakPaliwa(sc, 'stan'), '');
  sc.naped.warp.state = 'idle';
});

test('bez doku rdzeń i migawka są takie jak dotąd', BEZ, async () => {
  const { zbierzKrok } = await import('../src/okrety-szkielet/migawka.js'), S = await wPorcie('custos');
  assert.ok('dok' in zbierzKrok(S.sc, 0)); S.rozkaz('miejsca', null); assert.equal(S.sc.dok, null); S.krok(3); assert.ok(!('dok' in zbierzKrok(S.sc, 0)));
});
