// Gniazdo stoczni wojskowej (`src/okrety-szkielet/dok/`, `GNIAZDO_W`): stanowisko o innych wymiarach niż R01. Gra zaczyna się tam w uchwytach, odlot jest jak w R01, a z powrotem okręt się cofa.
import assert from 'node:assert/strict';
import test from 'node:test';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import { PORT, U, poraniony, wPorcie } from './helpers/dokScena.mjs';
import { STOCZNIA_W } from '../src/game/ringSzeroki/stocznia.js';
import { START_DOKU, startLotu } from '../src/gra/ringSzeroki/start.js';
import { powerAllowsEngines } from '../src/game/shipPower.js';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { GNIAZDO_W as G, WYMIARY_R01, daneDoku, doDoku, gniazdaStoczni, miesciSie, stanowiskaR01, wFizyce, wymiary, zDoku } from '../src/okrety-szkielet/dok/stanowiska.js';

const BEZ = { skip: !saDaneOkretow && 'brak danych okrętów' }, P = STOCZNIA_W.pirs, KURS = 2.31, SRODEK = { x: U.X + 9000, y: U.Y - 4000 };
/** Oś stoczni (x wzdłuż kursu, b w lewo od niego) → scena. */
const FREGATY = ['fregata-tn', 'custos'].filter((k) => k in MODELE_SZKIELETU);      // Velox jest okrętem, pod który gniazdo jest strojone
const punkt = (x, b) => { const c = Math.cos(KURS), s = Math.sin(KURS); return { x: SRODEK.x + c * (x + 6000) - s * (b - 6200), y: SRODEK.y + s * (x + 6000) + c * (b - 6200), kurs: KURS }; };
const gniazdo = wFizyce(gniazdaStoczni(P, punkt), U)[0];

async function przyGniezdzie(okret = 'custos', o = {}) {
  const S = await wPorcie(okret, o); S.rozkaz('miejsca', [...daneDoku(PORT, U), gniazdo]);
  S.wGniezdzie = () => { const r = S.g.model.ramaM, R = r.R, c = S.g.d.com, p = [0, 3, 6].map((q, i) => r.o[i] - R[q] * c[0] - R[q + 1] * c[1] - R[q + 2] * c[2]); return { ...doDoku(gniazdo, p[0], p[1], {}), z: p[2], psi: Math.atan2(Math.sin(Math.atan2(R[3], R[0]) - KURS), Math.cos(Math.atan2(R[3], R[0]) - KURS)) }; };
  S.przed = (d, b, z, psi, v = 0) => { const w = zDoku(gniazdo, d, b, {}), k = KURS + psi; S.g.ustawPoze(w.x, w.y, z, k, Math.cos(k) * v, Math.sin(k) * v, 0); };
  return S;
}

test('gniazdo stoi tam, gdzie w projekcie stoczni, a dok R01 bez własnych wymiarów ma dotychczasowe', () => {
  const q = punkt(P.postoj, P.b), w = zDoku({ ...gniazdo, x: gniazdo.x + U.X, y: gniazdo.y + U.Y }, G.postoj, 0, {}); assert.ok(Math.hypot(q.x - w.x, q.y - w.y) < 1e-6);
  const n = gniazdaStoczni(P, punkt, P.ile); assert.deepEqual(n.map((m) => m.id), ['N1', 'N2', 'N3', 'N4', 'N5']); assert.ok(Math.abs(Math.hypot(n[1].x - n[0].x, n[1].y - n[0].y) - P.co) < 1e-6);
  assert.equal(wymiary(stanowiskaR01(PORT)[0]), WYMIARY_R01); assert.equal(G.dno, P.dno); assert.ok(G.polowa * 2 < P.szer); assert.ok(miesciSie({ x0: 0, x1: 325, y0: -67, y1: 67 }, gniazdo) && !miesciSie({ x0: 0, x1: 1704, y0: -300, y1: 300 }, gniazdo));
});

test('gra zaczyna się w uchwytach: okręt stoi równo, zgaszony, z pełnym zbiornikiem amunicji, a migawka mówi to samo co po dokowaniu', BEZ, async () => { for (const okret of FREGATY) {
  const S = await przyGniezdzie(okret, { lustro: true, v: 300 }), w = S.rozkaz('start', { id: 'N1' }); assert.deepEqual(w, { ok: true, id: 'N1', caly: true });
  S.krok(1); const t = S.t, st = S.lustro.dokStan; assert.equal(t.faza, 'stoi'); assert.equal(t.uchwyt, 1); assert.equal(powerAllowsEngines(S.g), false);
  assert.equal(st.id, 'N1'); assert.equal(st.faza, 'stoi'); assert.equal(st.uchwyt, 1); assert.equal(st.trzyma, true); assert.equal(st.strona, -1); assert.equal(st.bezBroni, true); assert.equal(st.blisko, true); assert.ok(st.naprawa && st.paliwo);
  S.krok(180); const q = S.wGniezdzie(); assert.ok(Math.abs(q.d - G.postoj) + Math.abs(q.b) + Math.abs(q.z) < 1e-3, JSON.stringify(q)); assert.ok(Math.abs(q.psi) < 1e-6, 'dziobem na zewnątrz'); assert.ok(Math.hypot(S.b.vel.x, S.b.vel.y, S.b.vel.z) < 1e-3);
} });

test('odlot jak w R01: okręt się włącza, uchwyty puszczają, gracz wylatuje przez wylot', BEZ, async () => { for (const okret of FREGATY) {
  const S = await przyGniezdzie(okret); S.rozkaz('start', 'N1'); S.krok(30); assert.deepEqual(S.rozkaz('dok'), { ok: true }); assert.equal(S.t.faza, 'odpina');
  const s = S.do(() => !S.t.faza, 20); assert.ok(s > 5 && s < 12, `stery po ${s.toFixed(1)} s`); assert.equal(powerAllowsEngines(S.g), true); const a = S.wGniezdzie(); assert.ok(Math.abs(a.d - G.postoj) < 1 && Math.abs(a.b) < 1);
  S.sc.wejscie.naprzod = true; S.do(() => S.wGniezdzie().d > G.wlot + 400, 40); const b = S.wGniezdzie(); assert.ok(Math.abs(b.b) < 20 && Math.abs(b.z) < 20, `${okret} ${JSON.stringify(b)}`);
} });

test('powrót: okręt staje przed wylotem, obraca się dziobem na zewnątrz i cofa na miejsce, nie dotykając ścian', BEZ, async () => {
  for (const okret of FREGATY) for (const [d, b, z, psi, v] of [[1500, 260, 40, 3.0, 60], [900, -420, -150, 1.2, 0], [2300, 500, 200, -2.0, 140]]) {
    const S = await przyGniezdzie(okret); S.przed(d, b, z, psi, v); S.krok(2); const ob = S.g.d.obrys, dl = (ob.x1 - ob.x0) / 2, pol = Math.max(-ob.y0, ob.y1), w = S.rozkaz('dok'); assert.ok(w.ok, w.powod); assert.equal(w.id, 'N1'); let bok = 0, vMaks = 0;
    const s = S.do(() => { const q = S.wGniezdzie(), p = Math.abs(q.psi); if (q.d - dl * Math.abs(Math.cos(p)) < G.wlot && S.t.faza === 'naprowadza') bok = Math.max(bok, Math.abs(q.b) + pol * Math.abs(Math.cos(p)) + dl * Math.abs(Math.sin(p))); vMaks = Math.max(vMaks, Math.hypot(S.b.vel.x, S.b.vel.y)); return S.t.faza === 'stoi'; }, 90);
    assert.ok(bok < G.polowa, `${okret}: burta ${bok.toFixed(0)} m od osi, ściana ${G.polowa}`); assert.ok(vMaks < Math.max(v + 8, G.lot.vD + G.lot.vB), `${vMaks.toFixed(0)} m/s`); const q = S.wGniezdzie(); assert.ok(Math.abs(q.d - G.postoj) + Math.abs(q.b) + Math.abs(q.z) < 1e-3 && Math.abs(q.psi) < 1e-5, `${s.toFixed(0)} s, ${JSON.stringify(q)}`);
  }
});

test('odmowy: za duży okręt, wymiana broni bez suwnicy, nieznane stanowisko; najbliższe stanowisko wybiera strefa', BEZ, async () => {
  const A = await przyGniezdzie('jacht-tn'); assert.deepEqual(A.rozkaz('start', 'N1'), { ok: false, powod: 'Okręt nie mieści się w doku' }); assert.equal(A.t.faza, null); assert.ok(A.rozkaz('start', 'D01').ok, 'w R01 mieści się i tam też można zacząć'); A.krok(3); assert.equal(A.t.faza, 'stoi');
  const S = await przyGniezdzie(); assert.equal(S.rozkaz('start', 'X9').ok, false); S.przed(5200, 0, 0, 0); S.krok(2); assert.equal(S.rozkaz('dok').powod, 'Podleć do bramy doku'); S.rozkaz('start', 'N1'); S.krok(2); assert.match(S.rozkaz('bron', { gniazda: [0], bron: null }).powod, /suwnicy/);
  // reset sceny zostawia stanowiska, więc F9 zaczyna w tym samym miejscu
  S.sc.reset(); S.krok(2); assert.equal(S.t.faza, null); assert.ok(S.rozkaz('start', 'N1').ok); S.krok(2); assert.equal(S.t.faza, 'stoi'); assert.equal(S.rozkaz('tankuj').ok || /pełne/.test(S.rozkaz('tankuj').powod), true);
});

test('naprawa w gnieździe: części przychodzą z podajników w jego ścianach', BEZ, async () => {
  const S = await przyGniezdzie(); poraniony(S, { r: .05, strzaly: 6 }); assert.ok(S.rozkaz('start', 'N1').ok); S.krok(5); const w = S.rozkaz('napraw', 'wszystko'); assert.ok(w.ok, w.powod); let ile = 0;
  S.do(() => { for (const L of S.t.naprawa?.loty.values() ?? []) { const c = S.g.d.com, x = G.postoj + L.S[0] + c[0], y = L.S[1] + c[1], z = L.S[2] + c[2]; ile++; assert.ok(x > 0 && x < G.wlot && Math.abs(Math.abs(y) - G.wneki.u) < 1 && z > 0 && z < 200, `podajnik ${[x, y, z].map(Math.round)}`); } return !S.t.naprawa; }, 400); assert.ok(ile > 0);
});

test('F9 i ponowny wybór w F2: po rozbiciu okręt stoi w uchwytach cały i zatankowany, cały okręt nie powstaje od nowa', BEZ, async () => {
  for (const okret of FREGATY) for (const stan of ['cały', 'uszkodzony', 'zniszczony', 'F9']) {
    const S = await przyGniezdzie(okret); let resety = 0; const ctx = { fiz: { get gracz() { return S.sc.gracz; } }, F: { reset: () => { resety++; S.sc.reset(); } }, dok: { naStart: async () => S.rozkaz('start', 'N1') } };
    if (stan === 'uszkodzony') poraniony(S, { r: .05, strzaly: 6 }); if (stan === 'zniszczony') { S.g.zniszczony = true; assert.equal(S.rozkaz('start', 'N1').powod, 'Okręt zniszczony'); }
    S.g.paliwo.ile *= .3; S.krok(2); if (stan === 'F9') ctx.F.reset(); const w = await startLotu(ctx, null, START_DOKU, stan === 'F9');
    assert.equal(resety, stan === 'cały' ? 0 : 1, `${okret}, ${stan}`); assert.ok(w.ok && w.caly, `${okret}, ${stan}: ${JSON.stringify(w)}`); S.krok(30); const q = S.wGniezdzie();
    assert.equal(S.t.faza, 'stoi'); assert.equal(S.t.plan.wszystko.czas, 0); assert.equal(S.g.paliwo.ile, S.g.paliwo.maks); assert.equal(S.g.zniszczony, false); assert.ok(Math.abs(q.d - G.postoj) + Math.abs(q.b) + Math.abs(q.z) < 1e-3, JSON.stringify(q));
    assert.ok(S.rozkaz('dok').ok); S.do(() => !S.t.faza, 20); assert.equal(powerAllowsEngines(S.g), true, 'i może znowu odlecieć');
  }
});
