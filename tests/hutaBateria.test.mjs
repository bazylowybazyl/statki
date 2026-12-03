// HUTA — BATERIA TRZECH PIECÓW, etap U (układ): liczby układu (`kompleks/ukladBaterii.js`), bryły stałe zestawu
// (`kompleks/bateriaBryly.js`), części baterii w otoczeniu formowania (opcja `battery`), kolizje i kadry. Testy w Node,
// bez GPU i bez czasu ściany: kotły i pomosty bez przenikania, prześwity rur gałęzi, długości i masy rur, taśmy (≤ 12°
// za grzbietem, bez skrzyżowań, ≤ 1 536 komórek), pas dokowy (okręgi obrotu poza pirsami i autostradą), płyty pokładu bez
// nakładania, smugi kominów poza kotłami, linią, kopcami i składami, obrys w dzielnicy, bryły kolizji wypukłe i zgodne
// z obrazem, składy nie zasłaniają kotłów ani linii z kamery gry; jeden kocioł (`uklad.js`, `complexSolids`, budowniczowie
// z wartościami domyślnymi) bez zmian — hasze liczb sprzed etapu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolvePortBuildingStyle } from '../src/3d/portBuildings/portBuildingStyle.js';
import { PB_STRIDE } from '../src/3d/portBuildings/portBuildingScene.js';
import { KOMORA, pathSample } from '../dema/ring-dzielnice/huta/wytop/geometria.js';
import { DROGA, NACZYNIE, SPUST } from '../dema/ring-dzielnice/huta/formowanie/geometria.js';
import { Budowniczy } from '../dema/ring-dzielnice/huta/wytop/wyposazenie.js';
import { buildFormingStatic } from '../dema/ring-dzielnice/huta/formowanie/otoczenie.js';
import { buildVesselExterior } from '../dema/ring-dzielnice/huta/kociol/bryla.js';
import { createStationGeometry } from '../dema/ring-dzielnice/huta/ruda/geometria.js';
import { buildOrePierScene, buildOreVacScene, buildOreYardScene } from '../dema/ring-dzielnice/huta/ruda/scena.js';
import * as U from '../dema/ring-dzielnice/huta/kompleks/uklad.js';
import { KOLIZJE, PAS_LOTU, bayEnvelope, complexSolids, convexHull, inConvex } from '../dema/ring-dzielnice/huta/kompleks/kolizje.js';
import { buildComplexSeamScene, trestleLayout } from '../dema/ring-dzielnice/huta/kompleks/szew.js';
import { buildChimneyScene } from '../dema/ring-dzielnice/huta/kompleks/kominBryly.js';
import { bayFloor, bayOpenings, buildWarehouseScene } from '../dema/ring-dzielnice/huta/kompleks/magazynBryly.js';
import { VIEWS, frameTop, projectTop } from '../dema/ring-dzielnice/huta/kompleks/widoki.js';
import { buildBatteryChimneyScene, buildBatterySeamScene, buildBatteryWarehouseScene } from '../dema/ring-dzielnice/huta/kompleks/bateriaBryly.js';
import {
  BELT_CELLS, DZIELNICA_B, GAZ_B, HALA_B, KADRY_B, KOLEKTOR, KOMINY_B, KOTLY, LUZ_RURY, MAG_K, MAG_R, NABRZEZE, OBRYS_B, OBRYS_PAS,
  PAS, POKLAD_B, RURA_T_NA_J, RURY, SMUGI, STANOWISKA, STATEK, STATKI_PODGLAD, TASMY, ZAWORY, batterySolids, fillOf, shipPoly
} from '../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js';

const style = resolvePortBuildingStyle('earth');
const YK = U.KOMPLEKS.YK;
const overlapArea = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const segX = (a, b, c, d) => {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
const segDist2 = (px, pz, a, b) => {
  const abx = b[0] - a[0]; const abz = b[1] - a[1];
  const l2 = abx * abx + abz * abz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - a[0]) * abx + (pz - a[1]) * abz) / l2)) : 0;
  return Math.hypot(px - a[0] - abx * t, pz - a[1] - abz * t);
};
const rectDistToSeg = (r, a, b) => {
  // odległość odcinka od prostokąta: 0 przy przecięciu, inaczej min z narożników i krawędzi
  const inR = (p) => p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3];
  if (inR(a) || inR(b)) return 0;
  const C = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
  for (let i = 0; i < 4; i++) if (segX(a, b, C[i], C[(i + 1) % 4])) return 0;
  let d = Infinity;
  for (const c of C) d = Math.min(d, segDist2(c[0], c[1], a, b));
  for (const p of [a, b]) d = Math.min(d, Math.max(0, r[0] - p[0], p[0] - r[2]) ** 2 + Math.max(0, r[1] - p[1], p[1] - r[3]) ** 2 > 0 ? Math.hypot(Math.max(0, r[0] - p[0], p[0] - r[2]), Math.max(0, r[1] - p[1], p[1] - r[3])) : 0);
  return d;
};

test('bateria/kotły: rząd w poprzek linii co 1 800 j., pomosty stykają się bez przenikania, cały kocioł w pasie |z| ≤ 900', () => {
  assert.deepEqual(KOTLY.map((K) => [K.id, K.numer, K.metal]), [['K-N', 1, 'GLIN'], ['K-S', 2, 'STAL'], ['K-P', 3, 'MIEDŹ']]);
  for (let i = 0; i + 1 < KOTLY.length; i++) {
    assert.equal(KOTLY[i + 1].z - KOTLY[i].z, 1800);
    // pomost: krawędź z1 kotła i = krawędź z0 kotła i + 1 (jeden pomost baterii, bez szpary i bez nakładania)
    assert.equal(KOTLY[i].z + KOMORA.deck.z1, KOTLY[i + 1].z + KOMORA.deck.z0);
  }
  assert.equal(KOTLY[1].dz, 0);
  assert.ok(KOTLY.every((K) => K.dx === -250 && K.x === U.KOMPLEKS.XC - U.KOMPLEKS.XC + 6090 - 250));
  // bryła kotła (wzorzec wyglądu: korona, płaszcz, nogi ze stopami, zastrzały, skrzynia zatoki, pomost z wyposażeniem)
  const B = buildVesselExterior({ bayInlet: true });
  let zMax = 0;
  for (let i = 0; i < B.n; i++) zMax = Math.max(zMax, Math.abs(B.pos[i * 3 + 2]));
  assert.ok(zMax <= 900 + 1e-3, `kocioł wychodzi poza pas ±900: ${zMax}`);
  // części przy kotle w siatce otoczenia (dok żużla z rurą, wsporniki i pion rury gazu): siatka z jednym kotłem minus
  // siatka bez kotłów — dopisane wierzchołki w pasie |z| ≤ 900 kotła
  const bat = (kettles) => ({ kettles, gasUnderY: GAZ_B.y + YK, branches: [], collector: KOLEKTOR, valves: [] });
  const H0 = new Budowniczy(420000);
  buildFormingStatic(H0, { vessel: false, battery: bat([]) });
  const H1 = new Budowniczy(420000);
  buildFormingStatic(H1, { vessel: false, battery: bat([{ dx: 0, dz: 0 }]) });
  const added = H1.n - H0.n;
  assert.ok(added > 1000, `części kotła: ${added} wierzchołków`);
  // części kotła dopisują się zaraz po hali: od pierwszego wierzchołka, którym siatki się różnią, `added` wierzchołków
  let p = 0;
  while (p < H0.n && H0.pos[p * 3] === H1.pos[p * 3] && H0.pos[p * 3 + 1] === H1.pos[p * 3 + 1] && H0.pos[p * 3 + 2] === H1.pos[p * 3 + 2]) p++;
  let zk = 0;
  for (let i = p; i < p + added; i++) zk = Math.max(zk, Math.abs(H1.pos[i * 3 + 2]));
  assert.ok(zk <= 900, `części kotła poza pasem ±900: ${zk}`);
});

test('bateria/rury gałęzi: prześwity od nóg, zastrzałów, słupów pomostu, pionów gazu i żużla, doków ≥ 20 j.; długości i masy', () => {
  for (const R of RURY) {
    for (const [k, v] of Object.entries(R.przeswity)) assert.ok(v.gap >= LUZ_RURY, `${R.id}: ${k} (${v.kociol}) ${v.gap} j.`);
    assert.ok(['noga', 'zastrzał', 'słup pomostu', 'pion gazu', 'rura żużla', 'dok żużla'].every((k) => R.przeswity[k]), `${R.id}: brak rodzaju przeszkody`);
    assert.equal(R.masa, +(R.L * RURA_T_NA_J).toFixed(1));
    assert.ok(R.widoczna > 300, `${R.id}: rura widoczna z góry ${R.widoczna} j.`);
    // podpory na płytach pokładu (hala albo płyty kotłów) i z dala od zaworów
    for (const [x, z] of R.podpory) {
      const X = x + 6090; const Z = z + 9050;
      const on = [[HALA_B.x0, HALA_B.z0, HALA_B.x1, HALA_B.z1], ...POKLAD_B.map((p) => p.r)].some((r) => X - 34 >= r[0] && X + 34 <= r[2] && Z - 34 >= r[1] && Z + 34 <= r[3]);
      assert.ok(on, `${R.id}: podpora (${x}, ${z}) poza płytą`);
    }
    assert.ok(R.podpory.length >= 2, `${R.id}: podpory ${R.podpory.length}`);
  }
  // K-S: dzisiejsza droga wydłużona o cofnięcie kotła; boczne: przez kolektor do wargi
  assert.ok(Math.abs(RURY[1].L - (250 + DROGA.sLip)) < 1, `K-S ${RURY[1].L}`);
  assert.equal(RURY[0].L.toFixed(3), RURY[2].L.toFixed(3));
  assert.ok(RURY[0].L > RURY[1].L && RURY[0].L < 3000);
  // rura boczna mija oś K-S w planie dalej niż kołnierz + płaszcz rury + luz (widać ją z góry obok kotła)
  const q = new Float64Array(6);
  for (const R of [RURY[0], RURY[2]]) {
    let d = Infinity;
    for (let s = 0; s <= R.path.len; s += 4) { pathSample(R.path, s, q); d = Math.min(d, Math.hypot(q[0] - KOTLY[1].dx, q[2])); }
    assert.ok(d >= NACZYNIE.flange.rOut + SPUST.rOut + 20, `${R.id}: ${d.toFixed(0)} j. od osi K-S`);
    // oś pozioma na wysokości dzisiejszej rury, koniec w boku kolektora
    pathSample(R.path, R.path.len, q);
    assert.ok(Math.abs(q[1] - SPUST.y) < 1e-6 && Math.abs(Math.abs(q[2]) - KOLEKTOR.r) < 1e-6 && Math.abs(q[0] - KOLEKTOR.x) < 1e-6);
  }
  // zawory przy kolektorze, na swojej gałęzi
  assert.equal(ZAWORY.length, 3);
  assert.ok(ZAWORY.every((V) => Math.hypot(V.x - KOLEKTOR.x, V.z) < 400));
});

test('bateria/taśmy rudy: za grzbietem ≤ 12°, łuki R 220, bez skrzyżowań, ≤ 1 536 komórek, koniec 434 j. nad płaszczyzną gry przy wlocie zatoki', () => {
  for (const T of TASMY) {
    assert.ok(T.pochylenieZaGrzbietem <= 12, `${T.id}: ${T.pochylenieZaGrzbietem.toFixed(2)}°`);
    assert.ok(T.promienie.every((r) => Math.abs(r - 220) < 1e-6), `${T.id}: promienie ${T.promienie}`);
    assert.ok(T.komorek <= BELT_CELLS, `${T.id}: ${T.komorek} komórek`);
    const st = STANOWISKA.find((s) => s.id === T.stanowisko);
    const K = KOTLY.find((k) => k.id === T.kociol);
    const e = st.geo.belt.end;
    assert.ok(Math.abs(e[1] - 116 - 434) < 1e-6);
    assert.ok(Math.abs(e[0] + st.dx - (K.x + KOMORA.belt.pts[0][0] + 70)) < 1e-6 && Math.abs(e[2] - (K.z + KOMORA.belt.pts[0][2])) < 1e-6);
  }
  // skrzyżowania osi w planie (między taśmami) i przejścia przez bryły (platformy cudzych stanowisk, pomosty kotłów, składy)
  for (let i = 0; i < TASMY.length; i++) for (let j = i + 1; j < TASMY.length; j++) {
    const A = TASMY[i].plan; const Bp = TASMY[j].plan;
    for (let a = 0; a + 1 < A.length; a++) for (let b = 0; b + 1 < Bp.length; b++) assert.ok(!segX(A[a], A[a + 1], Bp[b], Bp[b + 1]), `${TASMY[i].id} × ${TASMY[j].id}`);
  }
  const bodies = [
    ...STANOWISKA.map((s) => ({ id: s.id, r: s.platform })),
    ...KOTLY.map((K) => ({ id: `pomost ${K.id}`, r: [K.x + KOMORA.deck.x0 + 1, K.z + KOMORA.deck.z0, K.x + KOMORA.deck.x1, K.z + KOMORA.deck.z1] })),
    { id: 'skład K', r: bayEnvelope(MAG_K) }, { id: 'skład R', r: bayEnvelope(MAG_R) }
  ];
  for (const T of TASMY) {
    const P = T.plan;
    for (let k = 0; k + 1 < P.length; k++) for (const b of bodies) {
      if (b.id === T.stanowisko && k === 0) continue;                    // pierwszy odcinek wychodzi z własnego zasieku
      if (b.id === `pomost ${T.kociol}` && k + 2 === P.length) continue;  // ostatni wchodzi w zatokę własnego kotła
      assert.ok(rectDistToSeg(b.r, P[k], P[k + 1]) > 60, `${T.id}: odcinek ${k} przez ${b.id}`);
    }
  }
  // czas jazdy ziarna z prędkością taśmy stanowiska
  assert.ok(TASMY.every((T) => T.jazda > 15 && T.jazda < 30));
});

test('bateria/strona rudy: pas dokowy — okręgi obrotu poza pirsami, statkami przy pirsach i autostradą; statki podglądu bez kolizji', () => {
  for (const s of STANOWISKA) {
    assert.ok(s.obrot.z + s.obrot.r < PAS.autostrada, `${s.id}: obrót do v ${(s.obrot.z + s.obrot.r).toFixed(0)}`);
    assert.ok(Math.abs(s.obrot.r - Math.hypot(STATEK.length / 2, STATEK.width / 2)) < 1e-9);
    for (const t of STANOWISKA) {
      // pirs i statek przy pirsie każdego stanowiska poza okręgiem obrotu
      for (const r of [t.pier, t.berth]) {
        const dx = Math.max(r[0] - s.obrot.x, 0, s.obrot.x - r[2]);
        const dz = Math.max(r[1] - s.obrot.z, 0, s.obrot.z - r[3]);
        assert.ok(Math.hypot(dx, dz) > s.obrot.r + 30, `${s.id}: okrąg obrotu do ${t.id}`);
      }
    }
    assert.equal(s.platform[3], NABRZEZE);
    assert.ok(s.pier[3] === NABRZEZE + 2000);
    // droga statku: pas → obrót → dojście dziobem do nabrzeża (stanowisko statku przy pirsie z geometrii)
    assert.equal(s.droga.stoisko[1], s.geo.berthZ);
    assert.ok(s.droga.dojscie > 0 && s.droga.dojscie < 2100);
  }
  // pas w obrysie dzielnicy; statek na pasie między pirsami a autostradą
  assert.ok(PAS.x0 >= DZIELNICA_B.x0 - 1e-9);
  assert.ok(PAS.v - PAS.half > NABRZEZE + 2000 && PAS.v + PAS.half < PAS.autostrada);
  const polys = STATKI_PODGLAD.map((s) => ({ id: s.id, p: shipPoly(s.x, s.z, s.heading) }));
  const inPoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i]; const [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  const hit = (A, B) => A.some(([x, z]) => inPoly(B, x, z)) || B.some(([x, z]) => inPoly(A, x, z)) || A.some((a, i) => B.some((b, j) => segX(a, A[(i + 1) % A.length], b, B[(j + 1) % B.length])));
  for (let i = 0; i < polys.length; i++) {
    for (let j = i + 1; j < polys.length; j++) assert.ok(!hit(polys[i].p, polys[j].p), `${polys[i].id} × ${polys[j].id}`);
    for (const s of STANOWISKA) assert.ok(!hit(polys[i].p, [[s.pier[0], s.pier[1]], [s.pier[2], s.pier[1]], [s.pier[2], s.pier[3]], [s.pier[0], s.pier[3]]]), `${polys[i].id} × pirs ${s.id}`);
    for (const [x, z] of polys[i].p) assert.ok(z < PAS.autostrada && x > DZIELNICA_B.x0, `${polys[i].id} poza pasem`);
  }
  // statek w obrocie: cały w swoim okręgu; statek na pasie: poza okręgiem obrotu sąsiada
  const B = STATKI_PODGLAD[1]; const C = STATKI_PODGLAD[2];
  for (const [x, z] of shipPoly(B.x, B.z, B.heading)) assert.ok(Math.hypot(x - B.x, z - B.z) <= STATEK.rObrotu + 1e-6);
  for (const [x, z] of shipPoly(C.x, C.z, C.heading)) assert.ok(Math.hypot(x - B.x, z - B.z) > STATEK.rObrotu);
});

test('bateria/płyty pokładu: bez nakładania (z pokładem hali), w obrysie, tylko pod tym, co stoi', () => {
  const all = [{ id: 'hala', r: [HALA_B.x0, HALA_B.z0, HALA_B.x1, HALA_B.z1] }, ...POKLAD_B];
  for (let i = 0; i < all.length; i++) {
    assert.ok(all[i].r[2] > all[i].r[0] && all[i].r[3] > all[i].r[1], all[i].id);
    for (let j = i + 1; j < all.length; j++) assert.ok(overlapArea(all[i].r, all[j].r) < 1, `${all[i].id} × ${all[j].id}`);
  }
  // pod każdym kotłem (stopy nóg) i pod każdym stanowiskiem jest płyta
  const covered = (x, z) => all.some((p) => x >= p.r[0] - 1e-6 && x <= p.r[2] + 1e-6 && z >= p.r[1] - 1e-6 && z <= p.r[3] + 1e-6);
  for (const K of KOTLY) for (const az of NACZYNIE.legs.az) {
    const a = az * Math.PI / 180;
    assert.ok(covered(K.x + Math.cos(a) * NACZYNIE.legs.rFoot, K.z + Math.sin(a) * NACZYNIE.legs.rFoot), `${K.id}: stopa nogi ${az}° bez płyty`);
  }
  // pion gazu każdego kotła przechodzi przez płytę
  for (const [x, z] of GAZ_B.piony) assert.ok(covered(x, z));
  // płyty kotłów nie sięgają w rząd zewnętrzny
  assert.ok(Math.min(...POKLAD_B.map((p) => p.r[1])) >= DZIELNICA_B.z0);
});

test('bateria/smugi kominów: tor z ciągiem WIATR nie przechodzi nad kotłami, linią, kopcami ani składami', () => {
  const bodies = [
    ...KOTLY.map((K) => ({ id: `kocioł ${K.id}`, r: [K.x - 650, K.z - 650, K.x + 650, K.z + 650] })),
    ...KOTLY.map((K) => ({ id: `pomost ${K.id}`, r: [K.x + KOMORA.deck.x0, K.z + KOMORA.deck.z0, K.x + KOMORA.deck.x1, K.z + KOMORA.deck.z1] })),
    { id: 'hala z linią', r: [HALA_B.x0, HALA_B.z0, HALA_B.x1, HALA_B.z1] },
    ...STANOWISKA.map((s) => ({ id: `zasiek ${s.id}`, r: s.zasiek })),
    { id: 'skład K', r: bayEnvelope(MAG_K) }, { id: 'skład R', r: bayEnvelope(MAG_R) }
  ];
  assert.equal(SMUGI.length, 3);
  for (const S of SMUGI) for (const b of bodies) assert.ok(rectDistToSeg(b.r, S.a, S.b) > S.half, `smuga z (${S.a.map(Math.round)}) nad: ${b.id}`);
  // kominy w rzędzie, po jednym na kocioł, wylot ponad kotłem
  assert.equal(KOMINY_B.length, 3);
  assert.ok(KOMINY_B.every((U2) => U2.stack.top + 4 > KOMORA.deckY - YK));
});

test('bateria/obrys: w dzielnicy (|s| ≤ 8 200 przy x dzielnicy = x − 5 260), od rzędu zewnętrznego (v 6 300) do autostrady (v 14 000)', () => {
  assert.ok(OBRYS_PAS[0] >= DZIELNICA_B.x0 && OBRYS_PAS[2] <= DZIELNICA_B.x1, JSON.stringify(OBRYS_PAS));
  assert.ok(OBRYS_PAS[1] >= DZIELNICA_B.z0 && OBRYS_PAS[3] < DZIELNICA_B.z1, JSON.stringify(OBRYS_PAS));
  assert.ok(OBRYS_B[3] <= NABRZEZE + 2000);
  for (const s of batterySolids()) for (const [x, z] of s.points) {
    assert.ok(x - 5260 >= -8200 && x - 5260 <= 8200 && z >= 6300 && z < 14000, `${s.id}: (${x.toFixed(0)}, ${z.toFixed(0)})`);
  }
});

test('bateria/kolizje: bryły wypukłe; każda bryła obrazu w pasie lotu i nad nim leży w wielokątach (zestaw, otoczenie, kotły)', () => {
  const solids = batterySolids();
  for (const s of solids) {
    assert.equal(convexHull(s.points).length, s.points.length, `${s.id}: niewypukły`);
    assert.ok(s.points.every((p) => p.every(Number.isFinite)));
  }
  const inside = (x, z) => solids.some((s) => inConvex(s.points, x, z, 2));
  const k7game = (z) => (z > 0 ? 116 + z / 0.42 : z + 116);
  const rot = (q, v) => {
    const [x, y, z, w] = q; const [vx, vy, vz] = v;
    const ix = w * vx + y * vz - z * vy; const iy = w * vy + z * vx - x * vz; const iz = w * vz + x * vy - y * vx; const iw = -x * vx - y * vy - z * vz;
    return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
  };
  const check = (name, scene, dx = 0) => {
    let tot = 0;
    const bad = [];
    for (const set of ['bg', 'roof']) for (const [kind, arr] of Object.entries(scene.sets[set] || {})) {
      for (let i = 0; i < arr.length; i += PB_STRIDE) {
        const cx = arr[i] + dx; const cy = arr[i + 1]; const cz = arr[i + 2]; const vs = arr[i + 3];
        const q = [arr[i + 8], arr[i + 9], arr[i + 10], arr[i + 11]];
        const h = kind === 'box' ? [arr[i + 4] / 2, arr[i + 5] / 2, arr[i + 6] / 2] : kind === 'torus' ? [arr[i + 4] * 1.25, arr[i + 4] * 0.3, arr[i + 4] * 1.25] : [arr[i + 4], arr[i + 5] / 2, arr[i + 6]];
        const pts = [];
        let y0 = Infinity; let y1 = -Infinity;
        if (kind !== 'box' && Math.abs(q[0]) < 1e-6 && Math.abs(q[2]) < 1e-6) {
          for (let k = 0; k < 16; k++) { const a = (k / 16) * 2 * Math.PI; pts.push([cx + Math.cos(a) * h[0], cz + Math.sin(a) * h[2]]); }
          y0 = cy - h[1] * vs; y1 = cy + h[1] * vs;
        } else {
          for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
            const v = rot(q, [a * h[0], b * h[1], c * h[2]]);
            pts.push([cx + v[0], cz + v[2]]);
            y0 = Math.min(y0, cy + v[1] * vs); y1 = Math.max(y1, cy + v[1] * vs);
          }
        }
        if (k7game(y1) < PAS_LOTU.y0 || k7game(y0) > PAS_LOTU.y1) continue;
        tot++;
        if (!pts.every(([x, z]) => inside(x, z))) bad.push([kind, Math.round(cx), Math.round(cz), Math.round(k7game(y0)), Math.round(k7game(y1))]);
      }
    }
    assert.equal(bad.length, 0, `${name}: ${bad.length} z ${tot} brył w pasie lotu poza kolizją: ${JSON.stringify(bad.slice(0, 4))}`);
    return tot;
  };
  const n = [check('szew baterii', buildBatterySeamScene(style)), check('kominy', buildBatteryChimneyScene(style)), check('magazyny z suwnicami', buildBatteryWarehouseScene(style))];
  for (const st of STANOWISKA) {
    n.push(check(`zasiek ${st.id}`, buildOreYardScene(st.geo, style, { galeria: false, nearZ: st.platform[1] }), st.dx));
    n.push(check(`pirs ${st.id}`, buildOrePierScene(st.geo), st.dx));
    n.push(check(`odkurzacz ${st.id}`, buildOreVacScene(st.geo), st.dx));
  }
  assert.ok(n[0] > 100 && n[1] >= 3 && n[2] > 10 && n[3] > 100, JSON.stringify(n));
  // otoczenie z częściami baterii (piony gazu na płaszczach, nogi i kołnierze w siatce kotła) i bryły kotłów: wierzchołki
  // w pasie lotu i nad nim — w wielokątach (układ linii / kotła → kompleks; wysokość komory → K-7)
  const O = new Budowniczy(420000);
  buildFormingStatic(O, {
    bayInlet: true, exitOpen: true, vessel: false,
    battery: { kettles: KOTLY.map((K) => ({ dx: K.dx, dz: K.dz })), gasUnderY: GAZ_B.y + YK, branches: RURY.map((R) => ({ path: R.path, cx: R.pts[0][0], cz: R.pts[0][2], lip: R.kociol === 1, supports: R.podpory })), collector: KOLEKTOR, valves: ZAWORY }
  });
  let inBand = 0; let out = 0;
  for (let i = 0; i < O.n; i++) {
    const k7 = O.pos[i * 3 + 1] - YK;
    if (k7 < PAS_LOTU.y0) continue;
    inBand++;
    if (!inside(O.pos[i * 3] + 6090, O.pos[i * 3 + 2] + 9050)) out++;
  }
  assert.ok(inBand > 500, `otoczenie w pasie lotu: ${inBand}`);
  assert.equal(out, 0, `${out} wierzchołków otoczenia nad pasem lotu poza kolizją`);
  const V = buildVesselExterior({ bayInlet: true });
  for (const K of KOTLY) {
    let bad = 0;
    for (let i = 0; i < V.n; i++) {
      if (V.pos[i * 3 + 1] - YK < PAS_LOTU.y0) continue;
      if (!inside(V.pos[i * 3] + K.x, V.pos[i * 3 + 2] + K.z)) bad++;
    }
    assert.equal(bad, 0, `kocioł ${K.id}: ${bad} wierzchołków poza kolizją`);
  }
});

test('bateria/kadry: całość w kadrze 1 (32:9 i 16:9), składy z suwnicami nie zasłaniają kotłów ani linii w kadrach 1, 3, X', () => {
  const pp = [0, 0];
  const rectOf = (cam, x0, z0, x1, z1, h, Wv, Hv) => {
    let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity;
    for (const x of [x0, x1]) for (const z of [z0, z1]) { projectTop(cam, x, h, z, Wv, Hv, pp); a0 = Math.min(a0, pp[0]); a1 = Math.max(a1, pp[0]); b0 = Math.min(b0, pp[1]); b1 = Math.max(b1, pp[1]); }
    return [a0, b0, a1, b1];
  };
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const H = (y) => y - 116;
  const fr = NACZYNIE.flange.rOut;
  for (const key of ['1', '3', 'X']) {
    const v = KADRY_B.find((q) => q.key === key);
    for (const [Wv, Hv] of [[5120, 1440], [2560, 1440], [1600, 900]]) {
      const cam = frameTop(v.top, v.roll, Wv, Hv, 0, undefined, v.vol);
      const line = rectOf(cam, KOTLY[1].x + fr, HALA_B.z0, HALA_B.x1, HALA_B.z1, H(HALA_B.deckY), Wv, Hv);
      const kotly = KOTLY.map((K) => rectOf(cam, K.x - fr, K.z - fr, K.x + fr, K.z + fr, U.KOMPLEKS.LIFT, Wv, Hv));
      for (const B of [MAG_K, MAG_R]) {
        const F = bayFloor(B);
        const sw = U.MAGAZYN.suwnica;
        const parts = [
          rectOf(cam, F[0], F[1], F[2], F[3], H(U.MAGAZYN.floorY), Wv, Hv),
          rectOf(cam, B.cols[0] - sw.legX, B.rails[0] - sw.legZ, B.cols[B.cols.length - 1] + sw.legX, B.rails[1] + sw.legZ, H(U.MAGAZYN.floorY + sw.trolleyTop), Wv, Hv)
        ];
        for (const p of parts) {
          assert.ok(!hit(p, line), `kadr ${key} ${Wv}×${Hv}: ${B.name} nad linią`);
          for (const k of kotly) assert.ok(!hit(p, k), `kadr ${key} ${Wv}×${Hv}: ${B.name} nad kotłem`);
        }
      }
    }
  }
  // kadr 1: cały obrys z pasem dokowym w kadrze (bryły kadru z perspektywą), 32:9 i 16:9
  for (const [Wv, Hv] of [[5120, 1440], [2560, 1440]]) {
    const f = fillOf('1', Wv, Hv, OBRYS_PAS);
    assert.ok(f.cols > 0.4 && f.rows > 0.6, `${Wv}×${Hv}: ${JSON.stringify([f.cols, f.rows])}`);
    // narożniki obrysu na pokładzie (płyty, −940) i statki na pasie dokowym (płaszczyzna gry) w kadrze
    for (const x of [OBRYS_PAS[0], OBRYS_PAS[2]]) for (const z of [OBRYS_PAS[1], OBRYS_B[3]]) {
      projectTop(f.cam, x, -940, z, Wv, Hv, pp);
      assert.ok(pp[0] >= -1 && pp[0] <= Wv + 1 && pp[1] >= -1 && pp[1] <= Hv + 1, `${Wv}×${Hv}: narożnik (${x}, ${z}) poza kadrem`);
    }
    for (const s of STANOWISKA) {
      projectTop(f.cam, s.obrot.x, 0, s.obrot.z + s.obrot.r, Wv, Hv, pp);
      assert.ok(pp[1] <= Hv + 1, `${Wv}×${Hv}: okrąg obrotu ${s.id} poza kadrem`);
    }
  }
});

test('bateria/szew i magazyny: estakady na kozłach co ≤ 240 j. z podporami na płytach, składy na słupach, tor kasety do składu K', () => {
  const sc = buildBatterySeamScene(style);
  assert.equal(sc.rig.girders.length, 3);
  const plates = [[HALA_B.x0, HALA_B.z0, HALA_B.x1, HALA_B.z1], ...POKLAD_B.map((p) => p.r)];
  const onPlate = (x, z, m = 0) => plates.some((r) => x - m >= r[0] - 1e-6 && x + m <= r[2] + 1e-6 && z - m >= r[1] - 1e-6 && z + m <= r[3] + 1e-6);
  for (const g of sc.rig.girders) {
    for (let k = 0; k + 1 < g.supports.length; k++) assert.ok(g.supports[k + 1] - g.supports[k] <= 240 + 1e-6);
    // stopa kozła (48 × 48): każdy narożnik na płycie (stopa przy zakręcie może stać na płycie sąsiedniej taśmy)
    for (const b of g.bents) for (const f of b.feet) for (const [ox, oz] of [[-24, -24], [24, -24], [24, 24], [-24, 24]]) assert.ok(onPlate(f[0] + ox, f[2] + oz), `stopa kozła (${f[0].toFixed(0)}, ${f[2].toFixed(0)}) poza płytą`);
  }
  for (const c of [...sc.rig.columns, ...sc.rig.piles]) assert.ok(onPlate(c.x, c.z, c.foot / 2), `słup (${c.x}, ${c.z}) poza płytą`);
  for (const h of sc.rig.gas.hangers) assert.ok(onPlate(h.x, h.z, 4), `obejma rury gazu (${h.x}, ${h.z}) poza płytą`);
  const mg = buildBatteryWarehouseScene(style);
  assert.ok(mg.rig.columns.length > 20);
  for (const c of mg.rig.columns) assert.ok(onPlate(c.x, c.z, c.foot / 2), `słup składu ${c.bay} (${c.x}, ${c.z}) poza płytą`);
  assert.equal(mg.rig.cranes.length, 4);
  assert.ok(mg.rig.track.length === 2 && mg.rig.track.every((t) => onPlate(t.a[0], t.a[1]) && onPlate(t.b[0], t.b[1])));
  // wydawanie: K przy krawędzi od strony rzędu (wiersz 0), R — połowa E na wschodniej krawędzi
  assert.ok(MAG_K.issue.every(([, r]) => r === 0));
  assert.ok(MAG_R.issue.some(([c]) => c === MAG_R.cols.length - 1));
  // pojemności jak dziś
  assert.equal(MAG_K.place.flat().length, 12);
  assert.equal(MAG_R.place.flat().length, 14);
  // otwory posadzki K w obrysie (tor od wschodu)
  for (const h of bayOpenings(MAG_K)) assert.ok(h[2] > h[0] && h[3] > h[1]);
});

// ---------------------------------------------------------------------------
// JEDEN KOCIOŁ BEZ ZMIAN: hasze liczb układu i wyjść budowniczych z wartościami domyślnymi sprzed etapu U
// (`.tmp/huta/bateria/uklad/hasze-przed.json`; ten sam sposób liczenia)
const h = (o) => createHash('sha256').update(typeof o === 'string' ? o : JSON.stringify(o, (k, v) => (v && v.buffer instanceof ArrayBuffer ? Array.from(v) : typeof v === 'function' ? String(v) : v))).digest('hex').slice(0, 16);
const PRZED = Object.freeze({
  uklad: '3180e53beac6392c', complexSolids: '5313dda4df5e0dfb', complexSolidsD: '4881cd91bf4b1c5a', szew: '84d28dc89a6af88c',
  szew1: '87872f83b3791a21', szewPlac: 'ddcf44654d3ae637', komin: '6ed9b3e04065f5b2', komin1: 'fec6aca91831caf5', magazyn: '9da0408339ff8b9e',
  magazyn1: '68c514aae690671f', otwory: 'e16dfedbb5c069dc', widoki: '6fa6216a6f22e3fa', kadr: '119143150fbbc969', trestle: 'bc9dd231ffe02ee6',
  geoTail: 'ebd54763d5420394', geoBase: '07b84cf6d0b7d42b', otoczenieKompleks: 'ea7a5bd3d3bddeb9:237786', otoczenieWytop: 'f1c3da74674d9729:307071'
});
test('bateria/jeden kocioł bez zmian: układ, kolizje, szew, komin, magazyn, kadry, geometria stanowiska i otoczenie — hasze sprzed etapu', () => {
  const geo = createStationGeometry({ tail: U.KOMPLEKS.tail });
  const sc = (s) => ({ sets: s.sets, plates: s.plates, labels: s.labels, lamps: s.lamps, rig: s.rig });
  const B = new Budowniczy(400000); buildFormingStatic(B, { bayInlet: true, exitOpen: true, vessel: false });
  const B2 = new Budowniczy(400000); buildFormingStatic(B2, {});
  const po = {
    uklad: h({ K: U.KOMPLEKS, H: U.HALA_K, S: U.STANOWISKO, P: U.PRZESYP, O: U.ODBIOR, PT: U.PRZETOP_K, KP: U.KOMIN_PLYTA, M: U.MAGAZYN, PO: U.POKLAD, OB: U.OBRYS, SM: U.STYK_MAGAZYNU }),
    complexSolids: h(complexSolids()), complexSolidsD: h(complexSolids(-5260, 0)),
    szew: h(sc(buildComplexSeamScene(geo, style, {}))), szew1: h(sc(buildComplexSeamScene(geo, style, { trueHeights: true }))), szewPlac: h(sc(buildComplexSeamScene(geo, style, { plac: true }))),
    komin: h(sc(buildChimneyScene(style))), komin1: h(sc(buildChimneyScene(style, { trueHeights: true }))),
    magazyn: h(sc(buildWarehouseScene(style))), magazyn1: h(sc(buildWarehouseScene(style, { trueHeights: true }))),
    otwory: h([U.MAGAZYN.K, U.MAGAZYN.R].map((b) => bayOpenings(b))),
    widoki: h(VIEWS), kadr: h(VIEWS.filter((v) => v.top).map((v) => frameTop(v.top, v.roll, 5120, 1440, 0, undefined, v.vol))),
    trestle: h(trestleLayout(geo)),
    geoTail: h({ len: geo.belt.length, s: geo.belt.sections, e: geo.belt.end, t: geo.belt.tail, pts: Array.from({ length: 200 }, (_, i) => geo.belt.track.point(geo.belt.length * i / 199, 0, 0, [0, 0, 0])) }),
    geoBase: h((() => { const g = createStationGeometry(); return { len: g.belt.length, s: g.belt.sections, pts: Array.from({ length: 100 }, (_, i) => g.belt.track.point(g.belt.length * i / 99, 0, 0, [0, 0, 0])) }; })()),
    otoczenieKompleks: h(Array.from(B.pos.subarray(0, B.n * 3))) + ':' + B.n,
    otoczenieWytop: h(Array.from(B2.pos.subarray(0, B2.n * 3))) + ':' + B2.n
  };
  assert.deepEqual(po, PRZED);
  void KOLIZJE;
});

test('bateria/strefy i osłona odbioru (K2-W, W10): pole strefy ciemne (jak STAL), metal rozróżnia obwódka i napis; dach osłony ciemny; styl „plyta” jak w etapie 7b', async () => {
  const { PB_MAT } = await import('../dema/ring-dzielnice/kit/sceny.js');
  const B = await import('../dema/ring-dzielnice/huta/kompleks/bateriaBryly.js');
  const sc = B.buildBatteryWarehouseScene(style, { cranes: false, strefy: true, kosz: true });
  const old = B.buildBatteryWarehouseScene(style, { cranes: false, strefy: true, kosz: true, strefyStyl: 'plyta' });
  assert.equal(B.STREFY_STYL, 'huta');
  for (const p of sc.rig.strefy) {
    assert.equal(p.pole, PB_MAT.dark, 'pole strefy: ciemna płyta (bez wzoru zabrudzeń płyty jasnej)');
    assert.ok(p.pas && p.pas.mat === B.STREFA_PAS_MAT[p.metal], 'obwódka w barwie metalu');
  }
  assert.equal(new Set(B.STREFA_PAS_MAT).size, 3, 'trzy metale — trzy barwy obwódki');
  assert.ok(!B.STREFA_PAS_MAT.includes(PB_MAT.dark));
  assert.equal(sc.rig.kosz.canopy.mat, PB_MAT.dark, 'dach osłony odbioru ciemny');
  // styl „plyta”: materiały pól i dachu jak w etapie 7b, ta sama liczba płyt; nowy styl = 4 obwódki na pas strefy więcej
  for (const p of old.rig.strefy) { assert.equal(p.pole, B.STREFA_MAT[p.metal]); assert.equal(p.pas, null); }
  assert.equal(old.rig.kosz.canopy.mat, PB_MAT.pale);
  assert.equal(sc.plates.length, old.plates.length);
  assert.equal(sc.instances, old.instances + 4 * sc.rig.strefy.length);
});
