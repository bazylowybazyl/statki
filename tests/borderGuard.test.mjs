// Straż graniczna (src/game/zone/borderGuard.js): boje i patrole z kąta, wykrycie z sygnatury, eskalacja, odwołanie,
// przejęcie, fale, determinizm (bez Math.random), brak alokacji w kroku.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createBorderGuard, setBlockade, stepBorderGuard, drainGuardEvents, resetBorderGuard, BORDER_GUARD_TUNE, GUARD_STATE,
  GUARD_EVT, layoutBuoys, nearestBuoyIndex, buoyAt, patrolAt, guardWaveSize, guardFine, guardMessage, guardSnapshot
} from '../src/game/zone/borderGuard.js';

const R = 5_900_000;
const T = BORDER_GUARD_TUNE;

function events(G) {
  const out = [];
  drainGuardEvents(G, (c) => out.push(c));
  return out;
}

/** Atlas na promieniu `dist` pod kątem θ z prędkością radialną `vr`. */
function inp(dist, vr, extra = {}) {
  const th = extra.theta ?? 0.3;
  return {
    R, x: Math.cos(th) * dist, y: Math.sin(th) * dist, vx: Math.cos(th) * vr, vy: Math.sin(th) * vr,
    sig: extra.sig ?? 1.3, alive: extra.alive ?? true, immobilized: !!extra.immobilized,
    fleetAlive: extra.fleetAlive ?? 0, fleetNear: extra.fleetNear ?? Infinity
  };
}

/** Lot radialny ze stałą prędkością `vr` przez `sec` s krokami 1/60 s; zwraca zdarzenia. */
function fly(G, from, vr, sec, extra) {
  let d = from;
  const evs = [];
  const n = Math.round(sec * 60);
  for (let i = 0; i < n; i++) {
    d += vr / 60;
    stepBorderGuard(G, 1 / 60, inp(d, vr, extra));
    drainGuardEvents(G, (c) => evs.push(c));
  }
  return { d, evs };
}

test('granica otwarta: brak eskalacji, nawet za okręgiem', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  const r = fly(G, R - 400000, 5000, 100);
  assert.equal(G.state, GUARD_STATE.CALM);
  assert.deepEqual(r.evs, []);
});

test('boje: liczba z obwodu, najbliższa boja pod kątem, położenie na okręgu', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  const n = layoutBuoys(G, R);
  assert.equal(n, Math.round((2 * Math.PI * R) / T.buoySpacing));
  const k = nearestBuoyIndex(G, 1.0);
  const b = buoyAt(G, k, {});
  assert.ok(Math.abs(Math.hypot(b.x, b.y) - R) < 1e-3);
  assert.ok(Math.abs(b.angle - 1.0) <= G.buoyStep / 2 + 1e-12);
  // kąt ujemny i zawinięcie
  const k2 = nearestBuoyIndex(G, -0.0001);
  assert.ok(k2 === 0);
});

test('patrole: kąt z zegara straży (prędkość przelotu), fazy z id układu bez losowania', () => {
  const a = createBorderGuard({ systemId: 'sol' });
  const b = createBorderGuard({ systemId: 'sol' });
  const c = createBorderGuard({ systemId: 'alfa-centauri' });
  setBlockade(a, true); setBlockade(b, true);
  for (let i = 0; i < 600; i++) { stepBorderGuard(a, 1 / 60, inp(R - 2e6, 0)); stepBorderGuard(b, 1 / 60, inp(R - 2e6, 0)); }
  const pa = patrolAt(a, 0, {}); const pb = patrolAt(b, 0, {});
  assert.equal(pa.x, pb.x); assert.equal(pa.y, pb.y);
  assert.notEqual(c.patrolPhase[0], a.patrolPhase[0]);
  // droga po orbicie w 10 s ≈ prędkość × czas
  const r = R - T.patrolInset;
  const p0 = patrolAt(createBorderGuard({ systemId: 'sol' }), 0, {}, R);
  const arc = Math.abs(pa.angle - p0.angle) * r;
  assert.ok(Math.abs(arc - T.patrolSpeed * 10) < 1, `łuk ${arc}`);
});

test('eskalacja: ostrzeżenie 1 w pasie 300 km, 2 w pasie 120 km, przechwycenie po przekroczeniu', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  setBlockade(G, true, { reason: 'KAMPANIA W TOKU' });
  let r = fly(G, R - 400000, 5000, 15);   // do ~325 km — jeszcze spokój
  assert.equal(G.state, GUARD_STATE.CALM);
  r = fly(G, r.d, 5000, 10);               // przez 300 km
  assert.deepEqual(r.evs, [GUARD_EVT.WARN1]);
  assert.ok(R - r.d < T.warn1Belt && R - r.d > T.warn2Belt);
  r = fly(G, r.d, 5000, 30);               // przez 120 km
  assert.deepEqual(r.evs, [GUARD_EVT.WARN2]);
  r = fly(G, r.d, 5000, 16, { fleetAlive: 3 }); // 15 s ostatniego ostrzeżenia dalej ku granicy
  assert.deepEqual(r.evs, [GUARD_EVT.INTERCEPT]);
  assert.equal(G.state, GUARD_STATE.INTERCEPT);
  assert.equal(G.wave, 1);
  assert.ok(G.chaseIdx >= 0, 'patrol w pościgu');
});

test('ostrzeżenie 1 → 2 po 20 s bez zawrócenia (bez wejścia w pas 120 km)', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  setBlockade(G, true);
  fly(G, R - 310000, 2000, 10);
  assert.equal(G.state, GUARD_STATE.WARN1);
  // stoi (vr = 0) — nie zawrócił
  for (let i = 0; i < 60 * (T.warn1Sec + 1); i++) stepBorderGuard(G, 1 / 60, inp(G.dist, 0));
  assert.equal(G.state, GUARD_STATE.WARN2);
  // w ostrzeżeniu 2 stojący nie przechodzi do przechwycenia (liczy się dalej ku granicy)
  for (let i = 0; i < 60 * 30; i++) stepBorderGuard(G, 1 / 60, inp(G.dist, 0));
  assert.equal(G.state, GUARD_STATE.WARN2);
  // ku granicy 15 s → przechwycenie
  fly(G, G.dist, 300, T.warn2Sec + 0.5);
  assert.equal(G.state, GUARD_STATE.INTERCEPT);
});

test('zawrócenie i odejście 150 km w głąb = odwołanie (ostrzeżenie i przechwycenie)', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  setBlockade(G, true);
  let r = fly(G, R - 200000, 3000, 30);
  assert.equal(G.state, GUARD_STATE.WARN2);
  r = fly(G, r.d, -5000, 40);
  assert.ok(r.evs.includes(GUARD_EVT.CALM));
  assert.equal(G.state, GUARD_STATE.CALM);
  // przechwycenie → odprowadzenie → spokój
  r = fly(G, r.d, 6000, 60);
  assert.equal(G.state, GUARD_STATE.INTERCEPT);
  r = fly(G, r.d, -6000, 40, { fleetAlive: 3 });
  assert.ok(r.evs.includes(GUARD_EVT.STANDDOWN));
  assert.equal(G.state, GUARD_STATE.STANDDOWN);
  r = fly(G, r.d, -100, T.standdownSec + 1, { fleetAlive: 3 });
  assert.ok(r.evs.includes(GUARD_EVT.CALM));
  assert.equal(G.state, GUARD_STATE.CALM);
});

test('odprowadzenie: ponowny kurs ku granicy = przechwycenie od nowa (ta sama fala)', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  setBlockade(G, true);
  let r = fly(G, R - 200000, 6000, 40);
  let d = r.d;
  for (let i = 0; i < 60 * 60 && G.state !== GUARD_STATE.STANDDOWN; i++) {
    d -= 6000 / 60;
    stepBorderGuard(G, 1 / 60, inp(d, -6000, { fleetAlive: 3 }));
  }
  assert.equal(G.state, GUARD_STATE.STANDDOWN);
  r = fly(G, d, 6000, 10, { fleetAlive: 3 });
  assert.ok(r.evs.includes(GUARD_EVT.REENGAGE), `głębokość ${R - r.d}`);
  assert.equal(G.state, GUARD_STATE.INTERCEPT);
  assert.equal(G.wave, 1);
});

test('wykrycie z sygnatury: niska sygnatura (zasilanie wył., maskowanie) — bliżej niezauważony; linia wykrywa zawsze', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  setBlockade(G, true);
  // sygnatura 0,1 — boja widzi 23 km; patrole daleko (kąt dobrany tak, by nie stały obok)
  const th = 0.3;
  let d = R - 250000;
  for (let i = 0; i < 60 * 120; i++) {
    d += 3000 / 60;
    stepBorderGuard(G, 1 / 60, inp(d, 3000, { sig: 0.1, theta: th }));
    if (G.state !== GUARD_STATE.CALM) break;
  }
  const detectedAt = R - d;
  assert.ok(detectedAt < 60000 && detectedAt > -1000, `wykryty ${detectedAt} j. od granicy`);
  // ta sama droga w pełnej sygnaturze — ostrzeżenie już w pasie 300 km
  const F = createBorderGuard({ systemId: 'sol' });
  setBlockade(F, true);
  stepBorderGuard(F, 1 / 60, inp(R - 250000, 3000, { sig: 1.3, theta: th }));
  assert.equal(F.state, GUARD_STATE.WARN1);
  // sygnatura 0 — wykrywa tylko linia
  const H = createBorderGuard({ systemId: 'sol' });
  setBlockade(H, true);
  stepBorderGuard(H, 1 / 60, inp(R - 20000, 100, { sig: 0 }));
  assert.equal(H.detected, false);
  stepBorderGuard(H, 1 / 60, inp(R - T.lineDetect + 10, 100, { sig: 0 }));
  assert.equal(H.detected, true);
  assert.equal(H.by, 'linia');
});

test('utrata kontaktu w ostrzeżeniu (np. maskowanie) → spokój po 10 s', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  setBlockade(G, true);
  const r = fly(G, R - 310000, 2000, 10);
  assert.equal(G.state, GUARD_STATE.WARN1);
  const s = fly(G, r.d, 0, T.lostSec + 0.5, { sig: 0.01 });
  assert.ok(s.evs.includes(GUARD_EVT.LOST));
  assert.equal(G.state, GUARD_STATE.CALM);
});

test('przechwycenie: zniszczona flota → kolejna, większa fala; przejęcie po unieruchomieniu przy flocie', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  setBlockade(G, true);
  let r = fly(G, R - 150000, 6000, 30);
  assert.equal(G.state, GUARD_STATE.INTERCEPT);
  // flota żyje — bez nowej fali
  r = fly(G, r.d, 0, T.waveArmSec + 2, { fleetAlive: 3 });
  assert.equal(G.wave, 1);
  // flota zniszczona
  r = fly(G, r.d, 0, 1, { fleetAlive: 0 });
  assert.ok(r.evs.includes(GUARD_EVT.WAVE));
  assert.equal(G.wave, 2);
  assert.ok(guardWaveSize(G, 2) > guardWaveSize(G, 1));
  // unieruchomiony, ale flota daleko — nic
  r = fly(G, r.d, 0, 5, { immobilized: true, fleetAlive: 4, fleetNear: 50000 });
  assert.equal(G.state, GUARD_STATE.INTERCEPT);
  r = fly(G, r.d, 0, T.seizeHoldSec + 0.5, { immobilized: true, fleetAlive: 4, fleetNear: 9000 });
  assert.ok(r.evs.includes(GUARD_EVT.SEIZE));
  assert.equal(G.state, GUARD_STATE.SEIZED);
  assert.equal(guardFine(G), T.fineBase + T.fineWave);
  resetBorderGuard(G);
  assert.equal(G.state, GUARD_STATE.CALM);
  assert.deepEqual(events(G), [GUARD_EVT.RESET]);
});

test('zdjęcie blokady w przechwyceniu → LIFTED; śmierć Atlasa → spokój', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  setBlockade(G, true);
  fly(G, R - 150000, 6000, 30);
  assert.equal(G.state, GUARD_STATE.INTERCEPT);
  events(G);
  setBlockade(G, false);
  assert.deepEqual(events(G), [GUARD_EVT.LIFTED]);
  setBlockade(G, true);
  fly(G, R - 150000, 6000, 30);
  events(G);
  stepBorderGuard(G, 1 / 60, inp(R + 1000, 0, { alive: false }));
  assert.equal(G.state, GUARD_STATE.CALM);
  assert.deepEqual(events(G), [GUARD_EVT.RESET]);
});

test('przelot w jednym kroku (pęd warpa) — kaskada zdarzeń do przechwycenia', () => {
  const G = createBorderGuard({ systemId: 'sol' });
  setBlockade(G, true);
  stepBorderGuard(G, 1 / 60, inp(R - 600000, 0));
  stepBorderGuard(G, 1 / 60, inp(R + 5000, 175000));
  assert.deepEqual(events(G), [GUARD_EVT.WARN1, GUARD_EVT.WARN2, GUARD_EVT.INTERCEPT]);
  assert.equal(G.state, GUARD_STATE.INTERCEPT);
});

test('teksty łączności i migawka', () => {
  const G = createBorderGuard({ systemId: 'sol', factionName: 'TERRA NOVA' });
  setBlockade(G, true, { reason: 'KAMPANIA W TOKU' });
  assert.match(guardMessage(G, GUARD_EVT.WARN1), /ZAWRÓĆ/);
  assert.match(guardMessage(G, GUARD_EVT.WARN1), /KAMPANIA W TOKU/);
  const s = guardSnapshot(G);
  assert.equal(s.blockade, true);
  assert.equal(s.state, 'calm');
  JSON.stringify(s);
});

test('krok bez alokacji i bez Math.random / DOM w module', () => {
  const src = readFileSync(new URL('../src/game/zone/borderGuard.js', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/Math\.random/.test(src));
  assert.ok(!/\bwindow\b|\bdocument\b|from 'three/.test(src));
  const G = createBorderGuard({ systemId: 'sol' });
  setBlockade(G, true);
  const I = inp(R - 250000, 2000);
  for (let i = 0; i < 2000; i++) stepBorderGuard(G, 1 / 60, I);
  if (typeof globalThis.gc === 'function') {
    globalThis.gc();
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < 20000; i++) { stepBorderGuard(G, 1 / 60, I); G.nEv = 0; }
    const grow = process.memoryUsage().heapUsed - before;
    assert.ok(grow < 200000, `przyrost sterty ${grow}`);
  }
});

// Zaczep w kontrolerze strefy (zoneMode.boundaryStep): blokada → 'guard' (bez ściany, bez wylotu, bez odwołania
// jednostek), poza blokadą — ściana kampanii jak dotąd.
test('zaczep kontrolera: blokada pilnowana przez straż — „guard” zamiast ściany i bez wylotu', async () => {
  const { generateSector } = await import('../src/game/sector/sectorGen.js');
  const { cornerAngle } = await import('../src/game/sector/sectorZone.js');
  const { createZoneState } = await import('../src/game/zone/zoneState.js');
  const { createZoneMode } = await import('../src/game/zone/zoneMode.js');
  const { createTransitionFx } = await import('../src/game/zone/zoneTransitions.js');
  const sector = generateSector({ seed: 1 });
  let guarded = true;
  let recalls = 0;
  const msgs = [];
  const zm = createZoneMode({
    sector, pageSystemId: 'sol', fx: createTransitionFx(),
    hooks: {
      departBlockers: () => ({ massLocked: false, campaign: true }), craftAboard: () => false,
      recallCraft: () => { recalls++; }, message: (t) => msgs.push(t), borderGuard: () => guarded
    }
  });
  zm.setState(createZoneState(sector, { runUp: 0 }));
  const th = cornerAngle(1);
  const probe = (dist, vr) => ({ dist, vr, theta: th, R, belt: 120000, heading: th });
  assert.equal(zm.boundaryStep(probe(5.0e6, 500)), null, 'daleko — bez haka');
  assert.equal(zm.boundaryStep(probe(R - 50000, 500)), 'guard');
  assert.equal(zm.boundaryStep(probe(R + 200, 500)), 'guard');
  assert.equal(zm.boundaryStep(probe(R + 200, -50)), 'guard');
  assert.equal(zm.transitions.active, false, 'bez wylotu');
  assert.equal(recalls, 0, 'bez odwołania jednostek');
  assert.equal(msgs.length, 0, 'bez komunikatu ściany');
  // straż wyłączona (dev) — ściana kampanii jak dotąd
  guarded = false;
  assert.equal(zm.boundaryStep(probe(R + 200, 500)), 'wall');
  assert.ok(msgs.some((t) => /KAMPANIA W TOKU/.test(t)));
});
