// Ograniczenie prędkości w stoczni wojskowej (`src/okrety-szkielet/ring/predkoscStoczni.js`) w prawdziwej scenie przy ringu: fregata na samym W wylatuje przez bramę, dopalacz limit przełamuje, a poza strefą lot jest co do bitu dawny.
import assert from 'node:assert/strict';
import test from 'node:test';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import './helpers/ladRingu.mjs';
import { naRingu, postaw, ring, scenaPrzyRingu, wRingu } from './helpers/ringGry.mjs';
import { steryZlotej, zlotaLinia } from '../scripts/stocznia-trasa.mjs';
import { STOCZNIA_W, redaStoczni } from '../src/game/ringSzeroki/stocznia.js';
import { utworzStanPasa, wypelnijStanPasa } from '../src/gra/interfejs/stanPasa.js';
import { zastosujKrok, zbierzKrok } from '../src/okrety-szkielet/migawka.js';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { PREDKOSC_STOCZNI as V, limitStoczni, odStrefyStoczni } from '../src/okrety-szkielet/ring/predkoscStoczni.js';

const BEZ = { skip: !saDaneOkretow && 'brak danych okrętów' }, w = ring('Ziemia', { przerwa: true }), O = w.o.obwod, s0 = STOCZNIA_W.s, P = STOCZNIA_W.pirs, G = STOCZNIA_W.brama, L = zlotaLinia(20);
const FREGATY = ['fregata-tn', 'custos'].filter((k) => k in MODELE_SZKIELETU), KL = { KeyW: 'naprzod', KeyS: 'wstecz', KeyA: 'lewo', KeyD: 'prawo', KeyQ: 'bokL', KeyE: 'bokP', KeyR: 'gora', KeyF: 'dol' };
const R = { orbita: { ladRingu: {} }, x: w.S.x, y: w.S.y, r: w.o.r, kat: w.o.kat }, limit = (x, b, z = 0, pelna = 1412) => { const p = naRingu(w, s0 + x, b, z); return limitStoczni(R, { x: p.x, y: p.y, z }, pelna); };
/** Miejsce i ruch okrętu gracza w osiach stoczni. */
function gdzie(sc) {
  const g = sc.gracz, b = g.model.bodies[0], r = wRingu(w, b.pos), a = w.o.kat - r.luk / w.o.r, M = g.model.ramaM.R, ps = Math.atan2(M[3], M[0]) - a + Math.PI / 2, x = r.luk - s0;
  return { x: x - O * Math.round(x / O), b: r.bok, z: r.z, psi: Math.atan2(Math.sin(ps), Math.cos(ps)), vx: b.vel.x * Math.sin(a) - b.vel.y * Math.cos(a), vb: b.vel.x * Math.cos(a) + b.vel.y * Math.sin(a), vz: b.vel.z, omega: b.angVel.z };
}
const v = (sc) => { const q = sc.gracz.model.bodies[0].vel; return Math.sqrt(q.x * q.x + q.y * q.y); }, ster = (sc, ...k) => { for (const n in sc.wejscie) sc.wejscie[n] = k.includes(n); };
const wMiejscu = (sc, x, b, z = 0, kurs = 0, predkosc = 0) => postaw(w, sc.gracz, { luk: s0 + x, bok: b, z, kurs, v: predkosc });

test('strefa: od gniazda do bramy 300 m/s, za bramą limit rośnie bez skoku, a kanał, reda, R01 i lot nad stocznią są wolne', () => {
  for (const [x, b] of [[P.postoj, P.b], [-2000, 6200], [2000, 9500], [4300, 5400], [G.x, G.b]]) assert.equal(limit(x, b), V.maks, `${x}, ${b}`);
  for (const [x, b, z] of [[-2000, 0, 0], [7800, 1900, 0], [9700, 0, 0], redaStoczni(1704), redaStoczni(5328), [-2000, 6200, 2000], [-s0, 0, 0], [-s0 + 900, 13000, 0], [40000, 6200, 0]]) assert.equal(limit(x, b, z), 0, `${x}, ${b}, ${z}`);
  let byl = V.maks, wolny = null; for (const [x, b] of zlotaLinia(10)) { const l = limit(x, b) || 1412; assert.ok(l >= byl - 1e-6 && l - byl < 12, `x ${x.toFixed(0)}: ${byl.toFixed(0)} → ${l.toFixed(0)}`); if (l > 1411.9 && wolny === null) wolny = Math.hypot(x - G.x, b - G.b); byl = l; }
  assert.ok(wolny > 800 && wolny < 2000, `pełna prędkość ${wolny.toFixed(0)} m za bramą`); assert.equal(limit(-2000, 6200, 0, 280), 0, 'wolniejszego okrętu nie dotyczy');
  assert.equal(limitStoczni(null, { x: 0, y: 0, z: 0 }, 1412), 0); assert.equal(limitStoczni({ ...R, orbita: {} }, naRingu(w, s0, 6200, 0), 1412), 0, 'ring bez lądu nie ma stoczni'); assert.equal(odStrefyStoczni(0, 6200, 0), 0);
});

/** Lot na samym W od (x, oś basenu) za bramę; stery jak u gracza, bez S. */
async function naSamymW(x, v0) {
  for (const okret of FREGATY) {
    const sc = await scenaPrzyRingu(okret, w); wMiejscu(sc, x, P.b, 0, 0, v0); let otarc = 0, wStrefie = 0, szarp = 0, q = gdzie(sc), i = 0, przed = 0, dBylo = 0;
    for (; i < 60 * 80 && q.b > 2300; i++) {
      if (i % 3 === 0) { const st = steryZlotej(q, L, 1e9, -1e6); assert.ok(st.klawisze.includes('KeyW') && !st.klawisze.includes('KeyS')); ster(sc, ...st.klawisze.map((k) => KL[k])); }
      sc.krok(); otarc += sc.ring.nZd; q = gdzie(sc); const n = v(sc); if (q.b > G.b) wStrefie = Math.max(wStrefie, n); else szarp = Math.max(szarp, Math.abs(n - przed - dBylo)); dBylo = n - przed; przed = n;
      if (q.b > G.b && i > 120) assert.equal(sc.limitPredkosci, V.maks);
    }
    assert.ok(q.b <= 2300, `${okret}: ${JSON.stringify(q)}`); assert.equal(otarc, 0, okret); assert.ok(wStrefie > 280 && wStrefie <= V.maks + .01, `${okret}: ${wStrefie}`); assert.ok(v(sc) > 500, `${okret} za bramą: ${v(sc)}`); assert.ok(szarp < 2, `${okret}: przyspieszenie skacze o ${(szarp * 60).toFixed(0)} m/s², a jego pełny ciąg to ${sc.lot.spec.accel}`); assert.equal(sc.gracz.wn.kadlub, 1);
  }
}
test('na samym W: fregata z gniazda skręca za złotą linią, mija bramę bez otarcia i dopiero za nią się rozpędza', BEZ, () => naSamymW(P.postoj, 0));

test('dopalacz przełamuje limit, a po puszczeniu i po wlocie z zewnątrz okręt zwalnia łagodnie; S hamuje jak zawsze', BEZ, async () => {
  for (const okret of FREGATY) {
    const sc = await scenaPrzyRingu(okret, w); wMiejscu(sc, -5600, P.b); ster(sc, 'naprzod'); for (let i = 0; i < 240; i++) sc.krok(); assert.ok(Math.abs(v(sc) - V.maks) < 3, `${v(sc)}`); ster(sc, 'naprzod', 'dopalacz'); for (let i = 0; i < 240; i++) sc.krok(); assert.ok(v(sc) > 700, `${okret} z dopalaczem ${v(sc)}`);
    const szybko = .97 * sc.lot.spec.maxSpeed, s = (szybko - V.maks) / V.hamuje; wMiejscu(sc, -5000, P.b, 0, 0, szybko); ster(sc, 'naprzod'); let byl = v(sc), n = 0; for (; n < 60 * 9 && v(sc) > V.maks + 1; n++) { sc.krok(); const t = v(sc); assert.ok(t <= byl + 1e-9 && byl - t < V.hamuje / 60 + 1.5, `${okret}: ${byl} → ${t}`); byl = t; }
    assert.ok(n / 60 > .7 * s && n / 60 < 1.05 * s, `${okret} zwolnił po ${(n / 60).toFixed(1)} s, licząc samo ${V.hamuje} m/s²: ${s.toFixed(1)} s`); wMiejscu(sc, -5000, P.b, 0, 0, szybko); ster(sc, 'wstecz'); for (let i = 0; i < 60; i++) sc.krok(); assert.ok(v(sc) < szybko - 1.05 * V.hamuje, `${okret}, S: ${szybko} → ${v(sc)}`);
  }
});

test('poza strefą lot jest co do bitu dawny, a inne okręty w strefie nie mają limitu', BEZ, async () => {
  const lot = async (bezStoczni, x, b, z, kurs, predkosc, opcje = {}) => {
    const sc = await scenaPrzyRingu('custos', w, opcje); if (bezStoczni) sc.ring.orbita = { ...sc.ring.orbita, ladRingu: null }; wMiejscu(sc, x, b, z, kurs, predkosc); if (sc.kukly[0]) { const p = naRingu(w, s0 - 3000, 7000, 0); sc.kukly[0].ustawPoze(p.x, p.y, 0, p.kurs, Math.cos(p.kurs) * 700, Math.sin(p.kurs) * 700, 0); }
    const T = []; let limitow = 0; for (let i = 0; i < 240; i++) { ster(sc, 'naprzod', ...(i > 60 && i < 100 ? ['lewo'] : []), ...(i > 150 ? ['dopalacz'] : [])); sc.krok(); limitow += sc.limitPredkosci ? 1 : 0; const p = sc.gracz.model.bodies[0], k = sc.kukly[0]?.model.bodies[0]; T.push(p.pos.x, p.pos.y, p.vel.x, p.vel.y, k?.vel.x ?? 0, k?.vel.y ?? 0); } return { T, limitow };
  };
  for (const m of [[-9000, 0, 0, 0, 200], [-6000, 6200, 2600, 0, 900], [20000, 0, 0, 0, 0]]) { const a = await lot(false, ...m), b = await lot(true, ...m); assert.equal(a.limitow, 0); assert.deepEqual(a.T, b.T, m.join()); }
  const a = await lot(false, -9000, 0, 0, 0, 200, { kukly: ['custos'] }), b = await lot(true, -9000, 0, 0, 0, 200, { kukly: ['custos'] }); assert.deepEqual(a.T, b.T, 'okręt w basenie bez steru gracza');
});

test('pasek: napis przychodzi migawką do lustra i znika za strefą', BEZ, async () => {
  const sc = await scenaPrzyRingu('custos', w); wMiejscu(sc, -4000, P.b); ster(sc, 'naprzod'); sc.krok(); const k = structuredClone(zbierzKrok(sc, 1 / 60)); assert.equal(k.limitV, V.maks);
  const st = utworzStanPasa(), we = { gracz: { hp: 1, vx: 0, vy: 0, vz: 0, shipPower: sc.gracz.shipPower, engineIgn: sc.gracz.engineIgn }, okret: sc.gracz, limitV: k.limitV }; wypelnijStanPasa(st, we, 1 / 60); assert.ok(st.uwagi.includes('STOCZNIA 300 m/s'), st.uwagi.join('; ')); we.limitV = 0; wypelnijStanPasa(st, we, 1 / 60); assert.ok(!st.uwagi.some((u) => /STOCZNIA/.test(u)));
  wMiejscu(sc, -4000, 0); sc.krok(); const k2 = zbierzKrok(sc, 1 / 60); assert.ok(!('limitV' in k2)); const lustro = { ...sc, okrety: [], stat: {} }; Object.setPrototypeOf(lustro, Object.getPrototypeOf(sc)); lustro.limitPredkosci = 300; try { zastosujKrok(lustro, k2); } catch { /* reszta migawki nie jest tu potrzebna */ } assert.equal(lustro.limitPredkosci, 0);
});
