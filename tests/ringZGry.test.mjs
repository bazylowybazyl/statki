// Demo dzielnic ringu z prawdziwym ringiem Ziemi (dema/ring-dzielnice/kit/ringGryUklad.js): promień R0 dema = krawędź
// ścian ringu gry, obrót stawia kompleks portu 0 (hala K-7 gracza) w osi wjazdu dema, przeliczenia kątów odwracalne.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RING_ROT, complexesInArc, earthRingLayout, ringCenter, ringFit, ringPortElements, sToTheta, thetaToS } from '../dema/ring-dzielnice/kit/ringGryUklad.js';
import { YARD_R0, yardPoint } from '../dema/ring-dzielnice/kit/uklad.js';
import { HALO_STATION_ANGLE } from '../src/3d/haloRing/haloRingConfig.js';

test('R0 dema = krawędź ścian ringu Ziemi (rząd przy ringu bez szpary)', () => {
  const fit = ringFit(earthRingLayout());
  assert.equal(fit.rim, YARD_R0);
  assert.equal(fit.gap, 0);
  assert.equal(fit.vFloor, -fit.wallHeight);        // pas zastępczy v −1 500…0 = habitat (podłoga … krawędź)
  assert.ok(fit.vBack < fit.vFloor);
});

test('obrót ringu: kompleks 0 w s = 0, kompleksy co 90° i tranzyty w połowie między nimi', () => {
  assert.ok(Math.abs(thetaToS(HALO_STATION_ANGLE)) < 1e-6);
  const el = ringPortElements();
  const halls = el.filter((e) => e.kind === 'hala K-7').sort((a, b) => a.complex - b.complex);
  assert.equal(halls.length, 4);
  assert.ok(Math.abs(halls[0].s) < 1e-6);
  const q = (Math.PI / 2) * YARD_R0;
  assert.ok(Math.abs(Math.abs(halls[1].s) - q) < 1e-6 && Math.abs(Math.abs(halls[3].s) - q) < 1e-6);
  const transits = el.filter((e) => e.kind === 'tranzyt').map((e) => Math.abs(e.s)).sort((a, b) => a - b);
  assert.ok(Math.abs(transits[0] - q / 2) < 1e-6);
  // łuk całości dema (droga −77,8 … +68,5 tys.) obejmuje kompleksy 0 i ±90°
  assert.deepEqual([...complexesInArc(el, -77800, 68500)].sort(), [0, 1, 3]);
});

test('s ↔ θ odwracalne, kierunek: +s w prawo na ekranie (+x)', () => {
  for (const s of [-70000, -1234, 0, 999, 61500]) assert.ok(Math.abs(thetaToS(sToTheta(s)) - s) < 1e-6);
  // punkt ringu pod kątem θ w układzie three po obrocie grupy → świat gry dema → s z yardPoint
  const P0 = { x: 7_080_000, y: 6_290_000 };
  const c = ringCenter(P0);
  const s = 20000;
  const th = sToTheta(s) + RING_ROT;
  const gx = c.x + YARD_R0 * Math.cos(th);
  const gy = c.y - YARD_R0 * Math.sin(th);      // three y = −y gry
  const [x, z] = yardPoint(s, 0);
  assert.ok(Math.abs(gx - (P0.x + x)) < 1e-6 && Math.abs(gy - (P0.y + z)) < 1e-6);
});

test('pylony: rozstaw na łuku, bez pylonu w przelocie tranzytu i w kopule sięgającej płaszczyzny gry', async () => {
  const { pylonPlan, PYLON, buildRingPylonScene } = await import('../dema/ring-dzielnice/kit/pylonyRingu.js');
  const list = pylonPlan({ sMin: -10000, sMax: 10000, step: 3000, skip: [[-1500, 1500]], obstacles: [{ s: 6000, halfS: 500, z: 100, halfZ: 400 }, { s: -6000, halfS: 500, z: -2000, halfZ: 400 }] });
  assert.ok(list.length >= 4);
  for (const s of list) {
    assert.ok(s >= -10000 && s <= 10000);
    assert.ok(Math.abs(s) >= 1500 + (PYLON.width * PYLON.flare) / 2);
    assert.ok(Math.abs(s - 6000) >= 500 + (PYLON.width * PYLON.flare) / 2);
  }
  for (let i = 1; i < list.length; i++) assert.ok(list[i] - list[i - 1] >= 3000 - 1e-6);
  assert.ok(list.some((s) => Math.abs(s + 6000) < 1600));    // kopuła daleko od płaszczyzny gry nie przeszkadza
  assert.ok(buildRingPylonScene(list).instances > 0);
});

test('przejście do tranzytu: rząd przy ringu i pas habitatu wycięte, korytarz wolny dla Atlasa od drogi do strony Ziemi', async () => {
  const { carveSolids, passagePlan, cutPolygonArc, PASSAGE } = await import('../dema/ring-dzielnice/kit/przejscieTranzytu.js');
  const { sector, RING_V, pointInConvex } = await import('../dema/ring-dzielnice/kit/uklad.js');
  const sT = -34363;
  // rząd przy ringu i pas ringu kawałkami po 900 j. jak w złożeniu, plus rząd zewnętrzny (nietknięty)
  const solids = [];
  for (let s = sT - 6000; s < sT + 6000; s += 900) {
    solids.push({ id: 'rząd', zone: 'INNER', points: sector(s, s + 900, RING_V.inner0, RING_V.inner1) });
    solids.push({ id: 'ŚCIANA RINGU', zone: 'RING', points: sector(s, s + 900, -1500, 0) });
    solids.push({ id: 'zewn', zone: 'OUTER', points: sector(s, s + 900, RING_V.outer0, RING_V.outer1) });
  }
  const pl = { ...passagePlan(sT), name: 'T-04' };
  const out = carveSolids(solids, [pl], RING_V);
  assert.equal(out.filter((q) => q.id === 'zewn').length, solids.filter((q) => q.id === 'zewn').length);
  // oś korytarza i burty Atlasa (±420) od drogi do v −2 100: żaden punkt w bryle
  for (let v = RING_V.road; v > -2100; v -= 50) {
    for (const x of [-420, 0, 420]) {
      const p = pl.pt(x, v);
      for (const q of out) assert.ok(!pointInConvex(q.points, p[0], p[1]), `${q.id} zasłania korytarz w v ${v}, x ${x}`);
    }
  }
  // poza wycięciem rząd zostaje
  const far = pl.pt(-PASSAGE.carve - 400, 500);
  assert.ok(out.some((q) => pointInConvex(q.points, far[0], far[1])));
  // przycięcie wielokąta: części tylko po obu stronach
  const pieces = cutPolygonArc(sector(sT - 900, sT + 900, 0, 1000), sT - 200, sT + 200);
  assert.equal(pieces.length, 2);
});

// TRANZYT W DEMIE (2026-11-22, zgłoszenie użytkownika: „statek wlatuje w podłogę ringu, a nie w dziurę — dziury mają złą
// lokalizację”): kolizje mają płytę ringu z gry z przelotami (jak kolider gry), a nie zastępczy pas w habitacie.
test('tranzyt: liczby z ringu gry — przelot jak kolider gry, światło tunelu, portale na obu wylotach', async () => {
  const { ringTransitFit, transitOpening } = await import('../dema/ring-dzielnice/kit/ringGryUklad.js');
  const { HALO_TRANSIT } = await import('../src/3d/haloRing/haloRingConfig.js');
  const fit = ringTransitFit();
  const layout = earthRingLayout();
  assert.equal(fit.gap, HALO_TRANSIT.halfWidth + HALO_TRANSIT.wall);
  assert.equal(fit.clear, HALO_TRANSIT.halfWidth);
  assert.equal(fit.frame, HALO_TRANSIT.halfWidth + HALO_TRANSIT.wall + HALO_TRANSIT.frame);
  assert.equal(fit.vFloor, layout.radii.floorMid - YARD_R0);
  assert.equal(fit.vBack, layout.radii.back - YARD_R0);
  // kąt przelotu kolidera gry: (halfWidth + wall) / floorMid
  assert.ok(Math.abs(fit.gapS / YARD_R0 - (HALO_TRANSIT.halfWidth + HALO_TRANSIT.wall) / layout.radii.floorMid) < 1e-12);
  // portal od strony habitatu wystaje nad podłogę, od strony Ziemi — za tył kadłuba
  assert.ok(fit.portalHab[0] < fit.vFloor && fit.portalHab[1] > fit.vFloor);
  assert.ok(fit.portalEarth[0] < fit.vBack && fit.portalEarth[1] > fit.vBack);
  // otwór w dachu: od lica portalu po stronie Ziemi do lica po stronie habitatu; przy licach płyty mieści Atlasa (±403)
  const op = transitOpening(-34363, fit);
  assert.ok(Math.abs(op.v - op.b - fit.portalEarth[0]) < 1e-9 && Math.abs(op.v + op.b - fit.portalHab[1]) < 1e-9);
  const rc = Math.min(op.a, op.b);
  for (const v of [fit.vBack, fit.vFloor]) {
    const dv = Math.abs(v - op.v);
    assert.ok(dv < op.b);
    const along = op.a - rc + Math.sqrt(rc * rc - Math.max(0, dv - (op.b - rc)) ** 2);
    assert.ok(along >= fit.clear, `wycięcie zasłania wyściółkę przy v ${v}`);
    assert.ok(along > 403 + 100, `otwór przy v ${v}: ±${along.toFixed(0)}`);
  }
});

test('płyta ringu z gry w kolizjach: przeszkoda poza tranzytem, przelot w osi tranzytu, habitat i strona Ziemi wolne', async () => {
  const { ringSlabSolids, ringTransitFit } = await import('../dema/ring-dzielnice/kit/ringGryUklad.js');
  const { HALO_COLLISION } = await import('../src/game/haloRingCollision.js');
  const { pointInConvex } = await import('../dema/ring-dzielnice/kit/uklad.js');
  const fit = ringTransitFit();
  const transits = ringPortElements().filter((e) => e.kind === 'tranzyt').map((e) => e.s);
  assert.equal(transits.length, 4);
  const solids = ringSlabSolids({ fit, transits });
  const slab = solids.filter((q) => q.zone === 'SLAB');
  const portals = solids.filter((q) => q.zone === 'PORTAL');
  assert.equal(portals.length, 4 * 4);
  // kawałki wypukłe, krótkie (łuk ≈ cięciwa), cały obwód poza przelotami
  let len = 0;
  for (const q of slab) {
    assert.equal(q.points.length, 4);
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const [a, b, c] = [q.points[i], q.points[(i + 1) % 4], q.points[(i + 2) % 4]];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (!sign) sign = Math.sign(cr); else assert.equal(Math.sign(cr), sign, 'kawałek płyty niewypukły');
    }
    // długość kawałka na R0 z kąta wokół środka ringu (0, −R0)
    const ang = (p) => Math.atan2(p[0], p[1] + YARD_R0);
    let d = ang(q.points[1]) - ang(q.points[0]);
    d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    const piece = Math.abs(d) * YARD_R0;
    assert.ok(piece <= 450 + 1e-6);
    len += piece;
  }
  assert.ok(Math.abs(len - (2 * Math.PI * YARD_R0 - 4 * 2 * fit.gapS)) < 0.5);
  const inside = (list, s, v) => { const p = yardPoint(s, v); return list.some((q) => pointInConvex(q.points, p[0], p[1])); };
  // płyta (kadłub … podłoga) daleko od tranzytów — przeszkoda; habitat nad podłogą i strona Ziemi — wolne
  for (const s of [-60000, -30000, 0, 12000, 70000]) {
    for (const v of [fit.vBack - 10, -3000, (fit.vBack + fit.vFloor) / 2, -1800, -1600, fit.vFloor + 10]) assert.ok(inside(slab, s, v), `płyta wolna w s ${s}, v ${v}`);
    for (const v of [-1400, -700, -100, fit.vBack - 60, fit.vBack - 1000]) assert.ok(!inside(solids, s, v), `bryła w s ${s}, v ${v}`);
  }
  // przelot w osi każdego tranzytu: oś i burty Atlasa (±403 → ±420) wolne od kadłuba po stronę Ziemi
  for (const sT of transits) {
    const pt = (x, v) => yardPoint(sT + (x * YARD_R0) / (YARD_R0 + v), v);
    for (let v = 300; v > fit.portalEarth[0] - 500; v -= 50) {
      for (const x of [-420, 0, 420]) {
        const p = pt(x, v);
        assert.ok(!solids.some((q) => pointInConvex(q.points, p[0], p[1])), `tranzyt s ${Math.round(sT)}: bryła w v ${v}, x ${x}`);
      }
    }
    // słupy portali przy wylotach: poza światłem przelotu
    for (const v of [fit.portalHab[0] + 50, fit.portalEarth[1] - 50]) {
      const p = pt((fit.gap + fit.frame) / 2, v);
      assert.ok(portals.some((q) => pointInConvex(q.points, p[0], p[1])), `brak słupa portalu w v ${v}`);
    }
  }
  // wierzch płyty na terenie podłogi (jak kolider gry: max(płyta portu, teren) + odstęp)
  const hill = ringSlabSolids({ fit, transits, heightAt: () => 120, sMin: -2000, sMax: 2000 });
  assert.ok(inside(hill, 0, fit.vFloor + 120 + HALO_COLLISION.clearance - 5));
  assert.ok(!inside(hill, 0, fit.vFloor + 120 + HALO_COLLISION.clearance + 5));
});

test('Atlas w kolizjach z płytą: przez przejście i tunel na stronę Ziemi przechodzi, obok tranzytu odbija się od płyty', async () => {
  const { ringSlabSolids, ringTransitFit } = await import('../dema/ring-dzielnice/kit/ringGryUklad.js');
  const { carveSolids, passagePlan, passageAt, PASSAGE } = await import('../dema/ring-dzielnice/kit/przejscieTranzytu.js');
  const { K7CollisionWorld, K7FlightModel, K7_ATLAS } = await import('../src/3d/haloRing/haloPortK7Layout.js');
  const { sector, RING_V, yardRadial } = await import('../dema/ring-dzielnice/kit/uklad.js');
  const fit = ringTransitFit();
  const sT = -34363;
  // złożenie jak w demie: rząd przy ringu, pas zastępczy (z ringiem z gry wyłączony), rząd zewnętrzny
  const solids = [];
  for (let s = sT - 6000; s < sT + 6000; s += 900) {
    solids.push({ id: 'rząd', zone: 'INNER', points: sector(s, s + 900, RING_V.inner0, RING_V.inner1) });
    solids.push({ id: 'ŚCIANA RINGU', zone: 'RING', points: sector(s, s + 900, -1500, 0) });
    solids.push({ id: 'zewn', zone: 'OUTER', points: sector(s, s + 900, RING_V.outer0, RING_V.outer1) });
  }
  const pl = { ...passagePlan(sT), name: 'T-04' };
  const carved = carveSolids(solids, [pl], RING_V).filter((q) => q.zone !== 'RING');
  const world = new K7CollisionWorld();
  for (const q of [...carved, ...ringSlabSolids({ fit, transits: [sT], sMin: sT - 8000, sMax: sT + 8000 })]) {
    world.addPolygon(q.id, q.points.map(([x, z]) => ({ x, z })), 0, 150);
  }
  const atlas = new K7FlightModel(world, { x: 0, z: 0, angle: 0 });
  const heading = yardRadial(sT) + Math.PI;     // dziobem ku Ziemi
  for (let v = RING_V.road; v > fit.vBack - K7_ATLAS.w; v -= 40) {
    const p = pl.pt(0, v);
    assert.equal(world.test(atlas.polygon(p[0], p[1], heading)), null, `Atlas w przejściu zahacza w v ${v}`);
  }
  // obok tranzytu (3 tys. j. dalej po łuku) dziób od strony Ziemi trafia w płytę, zanim dojdzie do podłogi
  const s1 = sT + 3000;
  let hit = null;
  for (let v = fit.vBack - K7_ATLAS.w / 2 - 300; v < fit.vFloor && !hit; v += 25) {
    const p = yardPoint(s1, v);
    hit = world.test(atlas.polygon(p[0], p[1], yardRadial(s1)));
    if (hit) assert.ok(v + K7_ATLAS.w / 2 > fit.vBack - 60 && v + K7_ATLAS.w / 2 < fit.vBack + 60, `płyta zatrzymała dziób w v ${v + K7_ATLAS.w / 2}`);
  }
  assert.equal(hit, 'PŁYTA RINGU');
  // opis miejsca: tunel w płycie, korytarz i skręt, poza przejściem nic
  const at = (v, x = 0) => { const p = pl.pt(x, v); const out = { place: 'ring', inside: 0 }; return passageAt([pl], p[0], p[1], out) ? `${out.place} ${out.passage} ${out.inside}` : out.place; };
  assert.equal(at(-1750), 'transit T-04 0.35');
  assert.equal(at(-800), 'passage T-04 0.35');
  assert.equal(at(900, 2000), 'passage T-04 0.35');
  assert.equal(at(-800, 1200), 'ring');
  assert.equal(at(PASSAGE.vBack - 50), 'ring');
});
