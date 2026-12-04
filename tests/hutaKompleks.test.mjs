// KOMPLEKS HUTY (dema/ring-dzielnice/huta/kompleks): złączenie elementów 1–5 w jedną całość. Testy w Node, bez GPU:
// UKŁAD (taśma rudy do muru bez zmian, przedłużenie: zjazd, łuki, komórki pierścienia, koniec nad ogonem taśmy komory,
// zwartość: pomost pieca przed licem stanowiska, piec odsłonięty od kosmosu i od zachodu), OTWARTY POKŁAD (etap 4: płyty
// pokładu bez nakładania i spójne, stanowisko i pirs na słupach do pokładu, estakada taśmy na kozłach, przęsła ≤ 240 j.,
// nic nie wisi bez podpory, okap podwieszony w zatoce, tunel kaset na słupkach nad placem odbioru, bryły nie
// przenikają się, w rzucie z góry nic nie zasłania pieca i linii, galeria pieca usunięta), KSIĘGA (bilans całości 0 po
// KAŻDYM kroku przez ≥ 3 obiegi pieca, trzy styki, ciąg cech na wejściu komory = ciąg z końca taśmy rudy, powtarzalność
// z ziarna), RYTM (obieg, piec nie głoduje, zator, zapas, zasiek, lej, linia bez przerw), gospodarz rudy w trybie kroków
// na zamówienie (ten sam przebieg przy innym podziale żądań) i ZASADA G (elementy z opcjami domyślnymi — te same skróty
// co przed złączeniem). Stanowisko rudy w teście kroczy trybem szybkim (ta sama księga i ten sam rytm, bez ciał).
// Testy nie mierzą czasu ściany.
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { createStationGeometry } from '../dema/ring-dzielnice/huta/ruda/geometria.js';
import { ORES } from '../dema/ring-dzielnice/huta/ruda/rudy.js';
import { createOreStation } from '../dema/ring-dzielnice/huta/ruda/stanowisko.js';
import { RUN_CMD, RUN_CN, createRudaHost } from '../dema/ring-dzielnice/huta/ruda/ruda.worker.js';
import { buildOreYardScene, buildOrePierScene, buildOreVacScene } from '../dema/ring-dzielnice/huta/ruda/scena.js';
import { resolvePortBuildingStyle } from '../src/3d/portBuildings/portBuildingStyle.js';
import { KOMORA } from '../dema/ring-dzielnice/huta/wytop/geometria.js';
import { LICZNIK, createMeltChamber } from '../dema/ring-dzielnice/huta/wytop/komora.js';
import { Budowniczy } from '../dema/ring-dzielnice/huta/wytop/wyposazenie.js';
import { BAY_INLET, buildFormingStatic } from '../dema/ring-dzielnice/huta/formowanie/otoczenie.js';
import { HALA, NACZYNIE, legAt } from '../dema/ring-dzielnice/huta/formowanie/geometria.js';
import { DZIEL, KASETA, PRZETOP } from '../dema/ring-dzielnice/huta/dzielenie/geometria.js';
import { ZWIJ } from '../dema/ring-dzielnice/huta/dzielenie/zwijanieGeom.js';
import { SLED_OUT } from '../dema/ring-dzielnice/huta/dzielenie/zwijanie.js';
import { LICZ } from '../dema/ring-dzielnice/huta/dzielenie/model.js';
import { LIN_STAN } from '../dema/ring-dzielnice/huta/formowanie/linia.js';
import { HALA_K, KOMPLEKS, OBRYS, ODBIOR, POKLAD, PRZESYP, PRZETOP_K, STANOWISKO, STYK_MAGAZYNU, chamberYToK7 } from '../dema/ring-dzielnice/huta/kompleks/uklad.js';
import { PRZ } from '../dema/ring-dzielnice/huta/kompleks/przesyp.js';
import { ROZBIEG, createComplex, stationInitOptions } from '../dema/ring-dzielnice/huta/kompleks/kompleks.js';
import { DAWNE, KEYMAP, PANEL_PX, VIEWS, frameTop, projectTop } from '../dema/ring-dzielnice/huta/kompleks/widoki.js';
import { PHASE, STAN } from '../dema/ring-dzielnice/huta/wytop/komora.js';
import { PROGRAM } from '../dema/ring-dzielnice/huta/dzielenie/model.js';
import { KAS, KAS_CAP, KAS_N, KAS_ST } from '../dema/ring-dzielnice/huta/dzielenie/stojak.js';
import { ZW, ZW_N, ZW_ST } from '../dema/ring-dzielnice/huta/dzielenie/zwijanie.js';
import { ESTAKADA, PODBUDOWA, buildComplexSeamScene, trestleLayout } from '../dema/ring-dzielnice/huta/kompleks/szew.js';
import { PLAC, placPos } from '../dema/ring-dzielnice/huta/kompleks/odbior.js';
// (runda 2, etap 2) magazyn wyrobów
import { MAGAZYN } from '../dema/ring-dzielnice/huta/kompleks/uklad.js';
import { IS, IS_N, IS_ST, LF, LF_CAP, LF_N, LF_ST, MG, MG_CAP, MG_F, MG_N, MG_ST, ML, SH_N, SHIELD, SW, SW_CAP, SW_JOB, SW_N, SW_PH, coolCoilRec, coolSheetsRec, createWarehouse } from '../dema/ring-dzielnice/huta/kompleks/magazyn.js';
import { S5_DDMAX, S5_DMAX, evalRamp, planLine, planRamp } from '../dema/ring-dzielnice/huta/kompleks/ruchMasy.js';
import { bayFloor, bayOpenings, buildWarehouseScene, issueShaft } from '../dema/ring-dzielnice/huta/kompleks/magazynBryly.js';
import { KOM } from '../dema/ring-dzielnice/huta/kompleks/komin.js';
import { ARK, ARK_N, ARK_ST } from '../dema/ring-dzielnice/huta/dzielenie/model.js';
import { KR, KR_CAP, KR_N, KR_ST } from '../dema/ring-dzielnice/huta/dzielenie/zwijanie.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const DEG = 180 / Math.PI;
const geo = createStationGeometry({ tail: KOMPLEKS.tail });
const base = createStationGeometry();
const style = resolvePortBuildingStyle('earth');

/** Punkt w wielokącie wypukłym albo dowolnym (parzystość przecięć). */
function inPoly(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

test('kompleks/układ: taśma rudy do muru bez zmian, przedłużenie łagodne, koniec nad ogonem taśmy komory', () => {
  const t0 = base.belt.track;
  const t1 = geo.belt.track;
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  let dev = 0;
  for (let s = 0; s <= base.belt.wallGate.s; s += 2) {
    t0.point(s, 0, 0, a);
    t1.point(s, 0, 0, b);
    dev = Math.max(dev, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
  }
  assert.ok(dev <= 0.01, `taśma do bramy w murze odchyla się o ${dev.toFixed(4)} j.`);
  // liczby stanowiska do bramy w murze bez zmian (zasuwy, szczelina, brama, łuk 1)
  assert.deepEqual(geo.belt.gateS, base.belt.gateS);
  assert.equal(geo.belt.wallGate.s, base.belt.wallGate.s);
  assert.equal(geo.belt.sClear, base.belt.sClear);
  assert.deepEqual(geo.belt.slot, base.belt.slot);
  // (runda 2) POZIOMY: płaszczyzna gry (K-7 116) na pierścieniu podpór naczynia, cały walec kotła (760 j.) nad nią,
  // pokład hali 940 j. pod nią, słupy stanowiska ok. 590 j.
  assert.equal(chamberYToK7(NACZYNIE.ring.y), KOMPLEKS.planeY, 'płaszczyzna gry = pierścień podpór naczynia');
  assert.equal(chamberYToK7(NACZYNIE.flange.y1) - KOMPLEKS.planeY, 760, 'kocioł wystaje 760 j. nad płaszczyznę gry');
  assert.equal(KOMPLEKS.LIFT, 760);
  assert.equal(HALA_K.deckY - KOMPLEKS.planeY, -940, 'pokład hali 940 j. pod płaszczyzną gry');
  assert.ok(Math.abs(KOMPLEKS.keelY - HALA_K.deckY - 594) < 1, 'słupy stanowiska 594 j.');
  // przedłużenie POD GÓRĘ: za załomem (łuk pionowy 160 j. przy grzbiecie) stałe ≤ 12°, nigdzie w dół; wjazd z zasieku jak
  // dawniej (≤ 14,5°), łuki R ≥ 220; ziarno się nie zsuwa — największe nachylenie taśmy poniżej kąta usypu każdej rudy
  let up = 0;
  let down = 0;
  const p = [0, 0, 0];
  const q = [0, 0, 0];
  for (let s = geo.belt.tail.sCrest; s < t1.length - 4; s += 4) {
    t1.point(s, 0, 0, p);
    t1.point(s + 4, 0, 0, q);
    const a = Math.atan2(q[1] - p[1], Math.hypot(q[0] - p[0], q[2] - p[2])) * DEG;
    if (s >= geo.belt.tail.sCrest + 80) up = Math.max(up, a);
    down = Math.max(down, -a);
  }
  assert.ok(up <= 12, `estakada pod górę ${up.toFixed(2)}°`);
  assert.ok(up >= 10, `estakada prawie płaska ${up.toFixed(2)}°`);
  assert.ok(down <= 0, `taśma za murem opada o ${down.toFixed(2)}°`);
  assert.ok(t1.maxSlope * DEG <= 14.5, `największe nachylenie ${(t1.maxSlope * DEG).toFixed(2)}°`);
  for (const o of ORES) assert.ok(t1.maxSlope * DEG < o.angle - 10, `${o.id}: taśma ${(t1.maxSlope * DEG).toFixed(1)}° przy kącie usypu ${o.angle}°`);
  assert.ok(t1.minRadius >= 219.9, `łuk R ${t1.minRadius}`);
  const cells = Math.ceil(t1.length / geo.belt.cell);
  assert.ok(cells + 4 > 512 && cells + 4 <= KOMPLEKS.beltCells, `${cells} komórek taśmy (pierścień ${KOMPLEKS.beltCells})`);
  assert.ok(t1.length > 3700 && t1.length < 4000, `długość ${t1.length.toFixed(0)}`);
  // wlot zatoki na kotle bez zmian: taśma komory 400 j. nad płaszczyzną gry, koniec taśmy rudy 34 j. nad nią
  assert.equal(chamberYToK7(KOMORA.belt.pts[0][1]) - KOMPLEKS.planeY, 400);
  assert.ok(Math.abs(geo.belt.end[1] - KOMPLEKS.planeY - 434) < 1e-9, `koniec taśmy rudy ${geo.belt.end[1]} (K-7)`);
  // koniec nad ogonem taśmy komory: ten sam z, spad 30–40 j., za ogonem w obrębie zakładki
  const B0 = KOMORA.belt.pts[0];
  const end = geo.belt.end;
  assert.equal(end[2], KOMPLEKS.ZC + B0[2]);
  const drop = end[1] - chamberYToK7(B0[1]);
  assert.ok(drop >= 30 && drop <= 40, `spad przesypu ${drop}`);
  const along = end[0] - (KOMPLEKS.XC + B0[0]);
  assert.ok(along > 0 && along <= 80, `koniec rudy ${along} j. za ogonem taśmy komory`);
  // ostatni odcinek prosto w osi taśmy komory (przesyp w linii, nie pod 90°)
  t1.frame(t1.length - 1, p);
  const F = new Float64Array(12);
  t1.frame(t1.length - 1, F);
  assert.ok(F[3] > 0.97 && Math.abs(F[5]) < 0.01, 'koniec taśmy rudy jedzie w +x jak taśma komory');
  // ZWARTOŚĆ (etap 4): lico stanowiska przed murem zasieku, pomost górny pieca ≥ 40 j. przed licem stanowiska; piec
  // widać w całości — od kosmosu (+z) stanowisko nie stoi przed płaszczem (r 575) ani stopami nóg, od zachodu (−x) — przed
  // nogami i kołnierzem
  const wallFace = base.bunker.z0 - base.bunker.wallT;
  assert.ok(STANOWISKO.z0 <= wallFace - 40 && STANOWISKO.z0 >= wallFace - 60, `lico stanowiska ${STANOWISKO.z0}`);
  assert.ok(KOMPLEKS.ZC + KOMORA.deck.z1 + 40 <= STANOWISKO.z0, `pomost pieca ${KOMPLEKS.ZC + KOMORA.deck.z1} przed licem ${STANOWISKO.z0}`);
  const feet = [0, 1, 2, 3].map((k) => legAt(k, HALA.deckY)).map(([x, z]) => [x + KOMPLEKS.XC, z + KOMPLEKS.ZC]);
  const footR = NACZYNIE.legs.foot / 2;
  const bodyX0 = Math.min(KOMPLEKS.XC - NACZYNIE.profile[2][0], ...feet.map(([x]) => x - footR));
  assert.ok(bodyX0 >= STANOWISKO.x1 + 10, `od kosmosu: płaszcz / stopy pieca od x ${bodyX0.toFixed(0)}, stanowisko do ${STANOWISKO.x1}`);
  const pieceZ1 = Math.max(KOMPLEKS.ZC + NACZYNIE.flange.rOut, ...feet.map(([, z]) => z + footR));
  assert.ok(pieceZ1 + 10 <= STANOWISKO.z0, `od zachodu: piec do z ${pieceZ1.toFixed(0)}, stanowisko od ${STANOWISKO.z0}`);
  // odcinki przedłużenia po kolei
  const names = geo.belt.sections.map((s) => s.name);
  assert.deepEqual(names.slice(-4), ['załom', 'estakada', 'łuk 2', 'przesyp']);
  for (let i = names.length - 4; i < names.length - 1; i++) assert.ok(Math.abs(geo.belt.sections[i].s1 - geo.belt.sections[i + 1].s0) < 1e-6);
});

/** Prostokąt osiowy (rzut z góry) instancji zestawu (pudło z obrotem; walec, torus, stożek — kula opisana). */
function instanceAabb(kind, d, o) {
  const cx = d[o];
  const cz = d[o + 2];
  const sx = d[o + 4];
  const sy = d[o + 5];
  const sz = d[o + 6];
  if (kind !== 'box') { const r = Math.max(sx, sz) + sy / 2; return [cx - r, cz - r, cx + r, cz + r]; }
  const qx = d[o + 8]; const qy = d[o + 9]; const qz = d[o + 10]; const qw = d[o + 11];
  let x0 = Infinity; let z0 = Infinity; let x1 = -Infinity; let z1 = -Infinity;
  for (const ax of [-1, 1]) for (const ay of [-1, 1]) for (const az of [-1, 1]) {
    const vx = ax * sx / 2; const vy = ay * sy / 2; const vz = az * sz / 2;
    // v' = v + 2w (q × v) + 2 q × (q × v)
    const tx = 2 * (qy * vz - qz * vy); const ty = 2 * (qz * vx - qx * vz); const tz = 2 * (qx * vy - qy * vx);
    const rx = vx + qw * tx + (qy * tz - qz * ty);
    const rz = vz + qw * tz + (qx * ty - qy * tx);
    x0 = Math.min(x0, cx + rx); x1 = Math.max(x1, cx + rx); z0 = Math.min(z0, cz + rz); z1 = Math.max(z1, cz + rz);
  }
  return [x0, z0, x1, z1];
}
const rectHitsDisc = (r, cx, cz, rad) => { const dx = Math.max(r[0] - cx, 0, cx - r[2]); const dz = Math.max(r[1] - cz, 0, cz - r[3]); return dx * dx + dz * dz < rad * rad; };
const rectHitsRect = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

test('kompleks/otwarty pokład: płyty bez nakładania, stanowisko i pirs na słupach, estakada na kozłach, nic nie wisi, piec i linia odsłonięte', () => {
  const sc = buildComplexSeamScene(geo, style);
  const R = sc.rig;
  const DECK = POKLAD.y;
  const KEEL = KOMPLEKS.keelY;
  const HALL = [HALA_K.x0, HALA_K.z0, HALA_K.x1, HALA_K.z1];
  const rects = [HALL, ...POKLAD.pieces.map((q) => q.r)];
  const inR = (r, x, z, e = 1e-6) => x >= r[0] - e && x <= r[2] + e && z >= r[1] - e && z <= r[3] + e;
  const onDeck = (x, z) => rects.some((r) => inR(r, x, z));
  assert.equal(DECK, HALA.deckY - KOMPLEKS.YK, 'pokład zakładu = poziom pokładu hali');
  assert.equal(POKLAD.thick, HALA.deck.thick);
  // 1) płyty pokładu bez nakładania (próbki co 10 j.) i spójne (każda styka się krawędzią z płytą hali albo inną)
  let over = 0;
  for (let x = OBRYS[0] + 5.3; x < OBRYS[2]; x += 10) {
    for (let z = OBRYS[1] + 5.3; z < OBRYS[3]; z += 10) {
      let k = 0;
      for (const r of rects) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) k++;
      if (k > 1) over++;
    }
  }
  assert.equal(over, 0, `płyty pokładu nachodzą na siebie: ${over} próbek`);
  const touch = (a, b) => {
    const ovZ = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
    const ovX = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
    return ((Math.abs(a[2] - b[0]) < 1e-6 || Math.abs(a[0] - b[2]) < 1e-6) && ovZ > 50) || ((Math.abs(a[3] - b[1]) < 1e-6 || Math.abs(a[1] - b[3]) < 1e-6) && ovX > 50);
  };
  const seen = new Set([0]);
  for (let pass = 0; pass < rects.length; pass++) for (let i = 0; i < rects.length; i++) if (!seen.has(i) && [...seen].some((j) => touch(rects[i], rects[j]))) seen.add(i);
  assert.equal(seen.size, rects.length, 'pokład zakładu spójny (wszystkie płyty połączone z płytą hali)');
  assert.equal(sc.plates.length, POKLAD.pieces.length, 'jedyne płyty szwu to płyty pokładu');
  for (const pl of sc.plates) assert.ok(Math.abs(pl.z1 - pl.z0 - POKLAD.thick) < 1e-6);
  // 2) pod całym stanowiskiem i pirsem jest pokład (fundament podbudowy)
  const P = geo.pier;
  for (const [x0, z0, x1, z1] of [[STANOWISKO.x0, STANOWISKO.z0, STANOWISKO.x1, STANOWISKO.z1], [P.x0, P.z0, P.x1, P.z1]]) {
    for (let x = x0 + 1; x < x1; x += 20) for (let z = z0 + 1; z < z1; z += 20) assert.ok(onDeck(x, z), `bez pokładu pod (${x}, ${z})`);
  }
  // 3) słupy podbudowy i pale pirsu: od pokładu do spodu korpusów, stopy na pokładzie, siatka obejmuje narożniki
  // (etap 7) słupy na obwodzie siatki (wnętrze puste)
  assert.equal(R.columns.length, 2 * (PODBUDOWA.xs.length + PODBUDOWA.zs.length) - 4);
  for (const [list, area] of [[R.columns, STANOWISKO], [R.piles, { x0: P.x0, x1: P.x1, z0: P.z0, z1: P.z1 }]]) {
    for (const c of list) {
      assert.equal(c.y0, DECK); assert.equal(c.y1, KEEL);
      assert.ok(c.x - c.w / 2 >= area.x0 && c.x + c.w / 2 <= area.x1 && c.z - c.w / 2 >= area.z0 && c.z + c.w / 2 <= area.z1, `słup (${c.x}, ${c.z}) pod budowlą`);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) assert.ok(onDeck(c.x + sx * c.foot / 2, c.z + sz * c.foot / 2), `stopa słupa (${c.x}, ${c.z}) na pokładzie`);
    }
  }
  for (const [x, z] of [[STANOWISKO.x0, STANOWISKO.z0], [STANOWISKO.x1, STANOWISKO.z0], [STANOWISKO.x0, STANOWISKO.z1], [STANOWISKO.x1, STANOWISKO.z1]]) {
    assert.ok(R.columns.some((c) => Math.abs(c.x - x) <= 100 && Math.abs(c.z - z) <= 100), `słup przy narożniku (${x}, ${z})`);
  }
  assert.ok(R.piles.length >= 4 && R.piles.every((c, i) => i === 0 || c.z - R.piles[i - 1].z <= 460), 'pale pirsu co ≤ 460 j.');
  assert.ok(Math.max(...R.piles.map((c) => c.z)) >= P.z1 - 100, 'pal przy końcu pirsu');
  // 4) estakada: dźwigar od lica stanowiska do ściany czołowej skrzyni zatoki, przęsła ≤ 240 j., kozły na pokładzie
  const T = trestleLayout(geo);
  const tr = geo.belt.track;
  const p = [0, 0, 0];
  tr.point(T.s0, 0, 0, p);
  assert.ok(Math.abs(p[2] - STANOWISKO.z0) <= 1 && Math.abs(p[0] - geo.belt.wallGate.x) < 1e-6, `początek dźwigara z ${p[2]}`);
  tr.point(T.s1, 0, 0, p);
  assert.ok(Math.abs(p[0] - (HALA_K.x0 - 1)) <= 1 && Math.abs(p[2] - KOMPLEKS.tail.z) < 1e-6, `koniec dźwigara x ${p[0]}`);
  for (let i = 1; i < T.supports.length; i++) assert.ok(T.supports[i] - T.supports[i - 1] <= ESTAKADA.span + 1e-6, `przęsło ${(T.supports[i] - T.supports[i - 1]).toFixed(0)} j.`);
  assert.equal(R.bents.length, T.bents.length);
  for (const b of R.bents) {
    for (const f of b.feet) {
      assert.equal(f[1], DECK);
      assert.ok(onDeck(f[0], f[2]), `stopa kozła (${f[0].toFixed(0)}, ${f[2].toFixed(0)}) na pokładzie`);
      assert.ok(f[2] < STANOWISKO.z0 && f[0] < HALA_K.x0, 'stopa kozła poza stanowiskiem i płytą hali (na pasie estakady)');
    }
    // (runda 2) kozły od ok. 900 j. (lico stanowiska) do ok. 1 370 j. (zatoka): rygle równo co ≤ 300 j.
    assert.ok(b.ties.length >= 2, 'kozioł z ryglami');
    const ys = [b.head, ...b.ties, DECK];
    for (let i = 1; i < ys.length; i++) assert.ok(ys[i - 1] - ys[i] <= ESTAKADA.tieStep + 1e-6, `rygle kozła co ${(ys[i - 1] - ys[i]).toFixed(0)} j.`);
  }
  // estakada pod górę: najwyższy kozioł przy zatoce, najniższy przy licu stanowiska
  assert.ok(R.bents[R.bents.length - 1].head - R.bents[0].head > 300, 'kozły rosną ku zatoce');
  // (runda 4) bryły szwu w konwencji gry (× 0,42 nad płaszczyzną): pas górny dźwigara przy zatoce w scenie na wysokości
  // (K-7 − 116) · 0,42 — tak jak taśma rudy i komora pod hakiem
  {
    const tb = sc.rig.beams.filter((q) => q.tag === 'pas');
    const hi = tb.reduce((m, q) => (q.a[1] > m.a[1] ? q : m), tb[0]);
    const cy = ((hi.a[1] + hi.b[1]) / 2 - 116) * 0.42;
    const boxes = sc.sets.bg.box;
    let found = false;
    for (let o = 0; o < boxes.length && !found; o += 20) if (Math.abs(boxes[o] - (hi.a[0] + hi.b[0]) / 2) < 1e-6 && Math.abs(boxes[o + 2] - (hi.a[2] + hi.b[2]) / 2) < 1e-6 && Math.abs(boxes[o + 1] - cy) < 1e-6) found = true;
    assert.ok(hi.a[1] > 400 && found, `pas dźwigara na K-7 ${hi.a[1].toFixed(0)} rysowany w konwencji gry (scena ${cy.toFixed(0)})`);
  }
  // dźwigar w rzucie: nie wchodzi nad stanowisko ani nad płytę hali
  const F = new Float64Array(12);
  for (let s = T.s0; s <= T.s1; s += 4) {
    for (const lat of [-T.lat, T.lat]) {
      tr.frame(s, F);
      const x = F[0] + F[6] * lat;
      const z = F[2] + F[8] * lat;
      assert.ok(z <= STANOWISKO.z0 + 1 && x <= HALA_K.x0, `dźwigar nad budowlą (${x.toFixed(0)}, ${z.toFixed(0)})`);
    }
  }
  // podstawka taśmy na licu stanowiska (między licem a murem): stoi na posadzce, sięga do spodu ramy taśmy
  assert.ok(R.pad.z > STANOWISKO.z0 && R.pad.z < base.bunker.z0 - base.bunker.wallT && R.pad.y0 === KOMPLEKS.floorY);
  tr.frame(R.pad.s, F);
  assert.ok(Math.abs(F[1] + F[10] * T.sec.bottom - (R.pad.y1 + 1)) < 1e-6, 'podstawka pod ramą taśmy');
  // 5) otwór w ścianie czołowej skrzyni zatoki mieści przekrój taśmy z ziarnami (rama −17, ziarna +25, ±38) i dźwigar
  assert.deepEqual({ ...BAY_INLET, rim: undefined }, { ...PRZESYP.inlet, rim: undefined });
  const sWall = tr.nearest(HALA_K.x0, KOMPLEKS.tail.z);
  tr.frame(sWall, F);
  const yk = F[1] + KOMPLEKS.YK;
  const zk = F[2] - KOMPLEKS.ZC;
  assert.ok(Math.abs(F[0] - HALA_K.x0) < 2);
  assert.ok(zk - 38 >= BAY_INLET.z0 + 5 && zk + 38 <= BAY_INLET.z1 - 5, `taśma w otworze po z: ${zk}`);
  assert.ok(yk - 17 >= BAY_INLET.y0 + 5 && yk + 25 <= BAY_INLET.y1 - 5, `taśma w otworze po y: ${yk.toFixed(0)}`);
  assert.ok(yk + T.bottom - 4 >= BAY_INLET.y0 + 2, 'pas dolny dźwigara w otworze zatoki');
  // 6) okap przesypu: nad końcem taśmy rudy i ogonem taśmy komory, w zatoce, pod pomostem, ponad ziarnami; podwieszony
  const O = PRZESYP.hood;
  const t = NACZYNIE.bayBox.thick;
  const end = geo.belt.end;
  const xTail = KOMPLEKS.XC + KOMORA.belt.pts[0][0];
  assert.ok(O.x0 <= xTail - 4 && O.x1 >= end[0] + 30, 'okap obejmuje ogon taśmy komory i koniec taśmy rudy');
  assert.ok(O.z0 <= end[2] - 60 - 10 && O.z1 >= end[2] + 60 + 10, 'okap szerszy niż taśma komory');
  assert.ok(O.z0 >= KOMORA.bay.z0 - t + KOMPLEKS.ZC && O.z1 <= KOMORA.bay.z1 + t + KOMPLEKS.ZC, 'okap w zatoce');
  assert.ok(O.roof - (end[1] + 25) >= 40, 'dach okapu nad ziarnami na bębnie');
  assert.ok(O.back - (chamberYToK7(KOMORA.belt.pts[0][1]) + 3 * 5.1 + 4) >= 10, 'ściana okapu nad ziarnami taśmy komory');
  assert.ok(O.roof + 16 < chamberYToK7(NACZYNIE.flange.y0), 'okap pod pomostem');
  assert.equal(R.hangers.length, 2);
  for (const h of R.hangers) {
    assert.ok(h.x > O.x0 && h.x < O.x1 && h.y0 >= O.roof + 8, 'belka podwieszenia na dachu okapu');
    assert.ok(Math.abs(h.z0 - (KOMPLEKS.ZC + KOMORA.bay.z0)) <= 1 && Math.abs(h.z1 - (KOMPLEKS.ZC + KOMORA.bay.z1)) <= 1, 'belka od ściany do ściany zatoki');
  }
  // 7) odbiór wyrobów na otwartym pokładzie: kaseta za bramą WYJAZD nad placem P-K, tunel kaset na słupkach co ≤ 350 j.;
  // tunele kręgów (od krawędzi +z pokładu hali, długość SLED_OUT + 60, ±160 j. od stojaka) na placu P-R
  const PK = ODBIOR.PK;
  const kx = KASETA.x1 + KASETA.exit.dx + KOMPLEKS.XC;
  const kz = (KASETA.deck.zb0 + KASETA.deck.zb1) / 2 + KOMPLEKS.ZC;
  assert.ok(inR(PK.apron, kx, kz) && kx > HALA_K.x1, 'kaseta za bramą stoi nad placem P-K');
  assert.ok(PK.tunnel.x0 >= HALA_K.x1 - 25 && inR(PK.apron, PK.tunnel.x1, PK.tunnel.z0) && inR(PK.apron, PK.tunnel.x1, PK.tunnel.z1));
  assert.ok(PK.tunnel.z0 >= KOMPLEKS.ZC + DZIEL.exit.z0 - 12 && PK.tunnel.z1 <= KOMPLEKS.ZC + DZIEL.exit.z1 + 12);
  // tunele za ścianą czołową (kasety, przetop) na słupkach od krawędzi hali do czoła, co ≤ 350 j., na swoich płytach
  const PZ = PRZETOP_K;
  assert.ok(PZ.tunnel.x1 >= KOMPLEKS.XC + PRZETOP.x1 + 10 && PZ.tunnel.z1 - PZ.tunnel.z0 >= 2 * PRZETOP.hz + 30);
  for (const [id, Tn, apron] of [['kasety', PK.tunnel, PK.apron], ['przetop', PZ.tunnel, PZ.apron]]) {
    const ps = R.posts.filter((q) => q.id === id);
    const xs = [...new Set(ps.map((q) => q.x))].sort((a, b) => a - b);
    assert.ok(xs.length >= 2 && xs[0] - HALA_K.x1 <= 120 && Tn.x1 - xs[xs.length - 1] <= 60, `słupki tunelu ${id} od krawędzi hali do czoła`);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] <= 350, `słupki tunelu ${id} co ≤ 350 j.`);
    for (const q of ps) { assert.equal(q.y0, DECK); assert.equal(q.y1, Tn.bottom); assert.ok(inR(apron, q.x, q.z) && q.z > Tn.z0 && q.z < Tn.z1, `słupek tunelu ${id} na płycie pod tunelem`); }
    assert.ok(inR(apron, Tn.x1, Tn.z0) && inR(apron, Tn.x1, Tn.z1), `tunel ${id} nad płytą`);
  }
  for (const Zk of ZWIJ.Z) {
    const x0 = KOMPLEKS.XC + Zk.xStand - 160 - 16;
    const x1 = KOMPLEKS.XC + Zk.xStand + 160 + 16;
    const z1 = HALA_K.z1 + SLED_OUT + 60 + 10;
    for (const [x, z] of [[x0, HALA_K.z1], [x1, HALA_K.z1], [x0, z1], [x1, z1]]) assert.ok(inR(ODBIOR.PR.apron, x, z), `tunel kręgów (${x}, ${z}) na placu P-R`);
  }
  // 8) bryły nie przenikają się: słupy, pale, nogi kozłów i słupki tunelu — osie dalej od siebie niż połowy szerokości
  const verts = [
    ...R.columns.map((c) => [c.x, c.z, c.foot / 2]), ...R.piles.map((c) => [c.x, c.z, c.foot / 2]),
    ...R.bents.flatMap((b) => b.feet.map((f) => [f[0], f[2], 24])), ...R.posts.map((q) => [q.x, q.z, 20])
  ];
  for (let i = 0; i < verts.length; i++) for (let j = i + 1; j < verts.length; j++) {
    const d = Math.hypot(verts[i][0] - verts[j][0], verts[i][1] - verts[j][1]);
    assert.ok(d >= verts[i][2] + verts[j][2], `podpory ${i} i ${j} przenikają się (${d.toFixed(0)} j.)`);
  }
  // słupy pomostu pieca i nogi pieca — z dala od podbudowy stanowiska, kozłów i słupków
  const pomostCols = [[-700, -800], [-700, 800], [-1400, -800], [-1400, 800]].map(([x, z]) => [x + KOMPLEKS.XC, z + KOMPLEKS.ZC]);
  const legFeet = [0, 1, 2, 3].map((k) => legAt(k, HALA.deckY)).map(([x, z]) => [x + KOMPLEKS.XC, z + KOMPLEKS.ZC]);
  for (const [x, z] of [...pomostCols, ...legFeet]) {
    for (const v of verts) assert.ok(Math.hypot(v[0] - x, v[1] - z) >= v[2] + 80 + 40, `podpora (${v[0]}, ${v[1]}) przy słupie / nodze pieca`);
  }
  // 9) W RZUCIE Z GÓRY nic z budowli szwu ani stanowiska nie zasłania pieca (kołnierz r 640 + 20, stopy nóg) ani linii
  // (pokład hali od wschodniej krawędzi kołnierza do ściany czołowej), poza samymi urządzeniami elementów
  const zones = [];
  const lineRect = [KOMPLEKS.XC + NACZYNIE.flange.rOut, HALA_K.z0, HALA_K.x1, HALA_K.z1];
  const footDiscs = legFeet.map(([x, z]) => [x, z, NACZYNIE.legs.foot / 2 + 10]);
  const scenes = { szew: sc, zasiek: buildOreYardScene(geo, style, { galeria: false, nearZ: STANOWISKO.z0 }), pirs: buildOrePierScene(geo), odkurzacz: buildOreVacScene(geo), magazyn: buildWarehouseScene(style) };
  let n = 0;
  for (const [name, scn] of Object.entries(scenes)) {
    for (const set of Object.values(scn.sets)) {
      for (const [kind, d] of Object.entries(set)) {
        for (let o = 0; o < d.length; o += 20) {
          const bb = instanceAabb(kind, d, o);
          n++;
          if (rectHitsDisc(bb, KOMPLEKS.XC, KOMPLEKS.ZC, NACZYNIE.flange.rOut + 20) || footDiscs.some(([x, z, r]) => rectHitsDisc(bb, x, z, r)) || rectHitsRect(bb, lineRect)) zones.push(`${name}/${kind} ${bb.map((v) => v.toFixed(0)).join(',')}`);
        }
      }
    }
    for (const pl of scn.plates) {
      const xsP = pl.points.map((q) => q[0]);
      const zsP = pl.points.map((q) => q[1]);
      const bb = [Math.min(...xsP), Math.min(...zsP), Math.max(...xsP), Math.max(...zsP)];
      if (rectHitsDisc(bb, KOMPLEKS.XC, KOMPLEKS.ZC, NACZYNIE.flange.rOut + 20) || rectHitsRect(bb, lineRect)) zones.push(`${name}/płyta ${bb.join(',')}`);
    }
  }
  assert.ok(n > 1000);
  assert.deepEqual(zones.slice(0, 6), [], 'bryły nad piecem albo linią');
  // 10) budowla szwu bez NaN; galeria pieca usunięta (bez napisu, lampy i brył wieży), platforma stanowiska w obrysie
  for (const set of Object.values(sc.sets)) for (const list of Object.values(set)) assert.ok(list.every((v) => Number.isFinite(v)), 'NaN w bryłach szwu');
  for (const pl of sc.plates) for (const [x, z] of pl.points) assert.ok(Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(pl.z0) && Number.isFinite(pl.z1));
  const y0 = buildOreYardScene(geo, style);
  const y1 = scenes.zasiek;
  assert.ok(y0.labels.some((l) => l.text === 'DO PIECA') && !y1.labels.some((l) => l.text === 'DO PIECA'));
  assert.equal(y1.lamps.length, y0.lamps.length - 1);
  const nInst = (q) => Object.values(q.sets).reduce((a2, set) => a2 + Object.values(set).reduce((b2, l) => b2 + l.length / 20, 0), 0);
  assert.ok(nInst(y1) <= nInst(y0) - 15, `bryły galerii: ${nInst(y0)} → ${nInst(y1)}`);
  assert.ok(y1.plates.every((pl) => pl.points.every(([x, z]) => z >= STANOWISKO.z0 - 1e-6 && z <= STANOWISKO.z1 + 1e-6 && x >= STANOWISKO.x0 - 1e-6 && x <= STANOWISKO.x1 + 1e-6)), 'platforma stanowiska w obrysie STANOWISKO');
});

/**
 * Całość bez GPU: gospodarz rudy na wątku (tryb `run`, ten sam kod co w workerze) + kompleks strony. Zwraca kompleks,
 * ciąg cech z końca taśmy rudy i ciąg podany do komory.
 */
function runComplex({ metal = 0, cycles = 3, maxSteps = 60 * 540, onStep = null, hashAt = -1, full = false, untilRunUp = false } = {}) {
  const K = createComplex({ metal, fullAfterRunUp: full });
  const out = [];
  const fed = [];
  const feed0 = K.chamber.feed;
  K.chamber.feed = (n, traits) => { const k = feed0(n, traits); for (let i = 0; i < k; i++) fed.push(traits[i]); return k; };
  const host = createRudaHost((m) => {
    if (m.type === 'arrived') { for (let i = 0; i < m.traits.length; i++) out.push(m.traits[i]); K.arrived(m); }
    else if (m.type === 'snap') host.handle({ type: 'recycle', buf: m.buf });
    else if (m.type === 'error') throw new Error(m.text);
  });
  host.handle({ type: 'init', gen: 1, ore: K.metal.ore, seed: 7, sun: [0.3, 0.7, 0.2], run: true, station: stationInitOptions() });
  const n0 = K.begin();
  host.handle({ type: 'run', gen: 1, to: K.L + 1, cmds: K.cmds.slice(0, n0 * 3), snap: 0 });
  let hash = null;
  for (let k = 0; k < maxSteps; k++) {
    assert.ok(K.canStep(), `brak przyjść z kroku ${K.steps + 1}`);
    const n = K.step();
    host.handle({ type: 'run', gen: 1, to: K.steps + K.L + 1, cmds: n ? K.cmds.slice(0, n * 3) : null, snap: 0 });
    if (onStep) onStep(K);
    if (K.steps === hashAt) hash = K.hash();
    if (K.rhythm.cycles.length > cycles || (hashAt > 0 && K.steps === hashAt && cycles === 0)) break;
    if (untilRunUp && !K.runUp) break;
  }
  return { K, out, fed, hash };
}

function checkRun({ K, out, fed }, { name, minLiveT, cycles }) {
  // ciągłość: komora dostaje ziarna tylko z przesypu, w tej samej kolejności i z tymi samymi cechami
  assert.equal(fed.length, K.chamber.counters[LICZNIK.fed], `${name}: podane do komory = licznik komory`);
  assert.equal(fed.length, K.transfer.counters[PRZ.fed]);
  assert.ok(fed.length > 3 * 46080 * 0.9, `${name}: podano ${fed.length} ziaren`);
  let same = true;
  for (let i = 0; i < fed.length && same; i++) if (fed[i] !== out[i]) same = false;
  assert.ok(same, `${name}: ciąg cech na wejściu komory ≠ ciąg z końca taśmy rudy`);
  // rytm (obiegi po pierwszym — pierwszy zawiera rozbieg)
  const C = K.rhythm.cycles;
  assert.ok(C.length >= cycles + 1, `${name}: ${C.length} obiegów`);
  for (const c of C.slice(1)) {
    assert.ok(c.dur >= 92 && c.dur <= 100, `${name}: obieg ${c.dur.toFixed(1)} s`);
    assert.ok(c.empty <= 2.0, `${name}: pusta komora czeka ${c.empty.toFixed(1)} s (piec głoduje)`);
    assert.ok(c.jam <= 3.0, `${name}: zator taśmy rudy ${c.jam.toFixed(1)} s na obieg`);
  }
  assert.ok(K.rhythm.minLive / 128 >= minLiveT, `${name}: zapas dostępny spadł do ${(K.rhythm.minLive / 128).toFixed(1)} t`);
  assert.ok(K.rhythm.maxBunker / 128 <= 940, `${name}: zasiek ${(K.rhythm.maxBunker / 128).toFixed(0)} t`);
  assert.ok(K.transfer.counters[PRZ.hopperMax] <= PRZESYP.cap, `${name}: lej ${K.transfer.counters[PRZ.hopperMax]}`);
  assert.equal(K.rhythm.dryAtOrder, 0, `${name}: zasuwy suche przy zamówieniu wsadu`);
  // linia pracuje bez przerwy, nic nie przelatuje za koniec drogi pasma, są oba wyroby
  assert.equal(K.line.stan[LIN_STAN.starts], 1, `${name}: linia ruszała od nowa`);
  const L = K.divider.view.licz;
  assert.equal(L[LICZ.przelot], 0, `${name}: przelot ${L[LICZ.przelot]}`);
  assert.ok(L[LICZ.odebrane] > 0 && L[LICZ.odebraneKregi] > 0, `${name}: kasety i kręgi odebrane`);
  assert.ok(L[LICZ.przetop] / 1536 < 30, `${name}: przetop ${(L[LICZ.przetop] / 1536).toFixed(1)} t`);
}

/**
 * (runda 2, etap 2) MAGAZYN — kontrole po każdym kroku przebiegu całości: suwnice się nie mijają, wyroby nie nachodzą na
 * siebie, przenoszony wyrób w jeździe nad wierzchami stojących, granice przyspieszeń urządzeń, bez cofania w ruchu, chwyt
 * i odłożenie w spoczynku, suma pędów + konstrukcja = 0, kolejność wydawania (najstarszy pierwszy), zapas w czasie.
 */
function warehouseChecker() {
  const S = { steps: 0, sepMin: [Infinity, Infinity], overlap: 0, lowCarry: 0, aOver: 0, reverse: 0, gripMoving: 0, pedMax: 0, fifo: 0, issued: [], stockK: [], stockR: [], mismatch: 0, liftA: 0, aMax: [0, 0, 0, 0],
    // (runda 2, etap 4) stoły wydawania: przekroczenia granic, cofanie, wyroby zniknięte poza zamkniętym szybem, skoki wyrobu
    tableOver: 0, tableRev: 0, gone: 0, goneBad: 0, jumps: 0, covered: 0 };
  const prevIs = new Float64Array(64);
  const lastPos = new Map();
  const prevV = new Float64Array(SW_CAP * 3);
  const prevPh = new Float64Array(SW_CAP);
  const seenOut = new Set();
  const lim = MAGAZYN.suwnica.lim;
  const hl = MAGAZYN.suwnica.hoist;
  const lfl = MAGAZYN.podnosnik.lim;
  return {
    S,
    step(K) {
      const M = K.magazyn;
      if (!M) return;
      const V = M.view;
      S.steps++;
      for (let b = 0; b < 2; b++) {
        const B = b === 0 ? MAGAZYN.K : MAGAZYN.R;
        const xw = V.sw[(2 * b) * SW_N + SW.x];
        const xe = V.sw[(2 * b + 1) * SW_N + SW.x];
        S.sepMin[b] = Math.min(S.sepMin[b], xe - xw);
        void B;
      }
      // wyroby stojące (miejsce, wydawanie, podnośnik u góry) nie nachodzą na siebie; przenoszony w jeździe — nad wierzchami
      const P = V.p;
      const rest = [];
      for (let i = 0; i < MG_CAP; i++) {
        const o = i * MG_N;
        const st = P[o + MG.st];
        if (st === MG_ST.MIEJSCE || st === MG_ST.WYDANIE || st === MG_ST.WEJSCIE) rest.push(i);
        if (st === MG_ST.SUWNICA) {
          const k = P[o + MG.loc];
          const ph = V.sw[k * SW_N + SW.ph];
          const B = P[o + MG.typ] === 0 ? MAGAZYN.K : MAGAZYN.R;
          if (ph === SW_PH.JAZDA && P[o + MG.y] < MAGAZYN.floorY + MAGAZYN.stand + B.h + MAGAZYN.suwnica.clear - 1e-6) S.lowCarry++;
        }
      }
      for (let a = 0; a < rest.length; a++) for (let c = a + 1; c < rest.length; c++) {
        const oa = rest[a] * MG_N; const oc = rest[c] * MG_N;
        const B = P[oa + MG.typ] === 0 ? MAGAZYN.K : MAGAZYN.R;
        if (P[oa + MG.typ] === P[oc + MG.typ] && Math.abs(P[oa + MG.x] - P[oc + MG.x]) < 2 * B.hx && Math.abs(P[oa + MG.z] - P[oc + MG.z]) < 2 * B.hz) S.overlap++;
      }
      // suwnice: |a| osi w granicach, bez cofania w ruchu (iloczyn prędkości z poprzednim krokiem ≥ 0 w tej samej fazie),
      // chwyt / puszczenie w spoczynku
      for (let k = 0; k < SW_CAP; k++) {
        const o = k * SW_N;
        const W = V.sw;
        if (Math.abs(W[o + SW.ax]) > lim[1] * 1.001 || Math.abs(W[o + SW.az]) > lim[4] * 1.001 || Math.abs(W[o + SW.ay]) > hl[1] * 1.001) S.aOver++;
        S.aMax[k] = Math.max(S.aMax[k], Math.abs(W[o + SW.ax]), Math.abs(W[o + SW.az]));
        const ph = W[o + SW.ph];
        if (ph === prevPh[k]) for (let q = 0; q < 3; q++) { const v = W[o + SW.vx + q]; if (v * prevV[k * 3 + q] < -1e-9) S.reverse++; }
        if ((ph === SW_PH.CHWYT || ph === SW_PH.PUSZCZA) && (W[o + SW.vx] !== 0 || W[o + SW.vz] !== 0 || W[o + SW.vy] !== 0)) S.gripMoving++;
        for (let q = 0; q < 3; q++) prevV[k * 3 + q] = W[o + SW.vx + q];
        prevPh[k] = ph;
      }
      for (let k = 0; k < LF_CAP; k++) if (Math.abs(V.lf[k * LF_N + LF.ay]) > lfl[1] * 1.001) S.liftA++;
      // (runda 2, etap 4) stoły wydawania i klapy: granice, bez cofania w jednym ruchu; wyrób znika z puli tylko pod
      // zamkniętym szybem (stół na dole, klapy w poziomie), położenie wyrobu ciągłe (bez skoku większego niż v·dt + 0,5)
      const TL = MAGAZYN.stol;
      for (let s = 0; s * IS_N < V.is.length; s++) {
        const o = s * IS_N; const I = V.is;
        if (Math.abs(I[o + IS.ay]) > TL.lim[1] * 1.001 || Math.abs(I[o + IS.aa]) > TL.leafLim[1] * 1.001) S.tableOver++;
        if (prevIs[s * 3] === I[o + IS.st] && (I[o + IS.vy] * prevIs[s * 3 + 1] < -1e-9 || I[o + IS.va] * prevIs[s * 3 + 2] < -1e-9)) S.tableRev++;
        prevIs[s * 3] = I[o + IS.st]; prevIs[s * 3 + 1] = I[o + IS.vy]; prevIs[s * 3 + 2] = I[o + IS.va];
      }
      const now = new Set();
      for (let i = 0; i < MG_CAP; i++) {
        const o = i * MG_N;
        if (P[o + MG.st] === MG_ST.WOLNY) continue;
        const id = P[o + MG.id];
        now.add(id);
        const q = lastPos.get(id);
        if (q) {
          const d = Math.sqrt((P[o + MG.x] - q[0]) ** 2 + (P[o + MG.y] - q[1]) ** 2 + (P[o + MG.z] - q[2]) ** 2);
          const v = Math.sqrt(P[o + MG.vx] ** 2 + P[o + MG.vy] ** 2 + P[o + MG.vz] ** 2) + q[3];
          if (d > v / 60 + 0.5) S.jumps++;
        }
        lastPos.set(id, [P[o + MG.x], P[o + MG.y], P[o + MG.z], Math.sqrt(P[o + MG.vx] ** 2 + P[o + MG.vy] ** 2 + P[o + MG.vz] ** 2), P[o + MG.st], P[o + MG.loc]]);
      }
      for (const [id, q] of lastPos) {
        if (now.has(id)) continue;
        S.gone++;
        const o = q[5] * IS_N;
        const ok = q[4] === MG_ST.WYDANIE && V.is[o + IS.st] === IS_ST.ZAMKNIETY && V.is[o + IS.a] === 0 && Math.abs(q[1] - V.is[o + IS.yDown]) < 1e-6;
        if (!ok) S.goneBad++; else S.covered++;
        lastPos.delete(id);
      }
      const au = M.audit();
      S.pedMax = Math.max(S.pedMax, Math.abs(au.ped[0]) + Math.abs(au.ped[1]) + Math.abs(au.ped[2]));
      S.mismatch += au.mismatch;
      // kolejność wydawania: wyrób kładziony na wydawanie (bez wydania z marszu) jest najstarszy swojego rodzaju w magazynie
      for (let i = 0; i < MG_CAP; i++) {
        const o = i * MG_N;
        if (P[o + MG.st] !== MG_ST.WYDANIE || seenOut.has(P[o + MG.id])) continue;
        seenOut.add(P[o + MG.id]);
        if (P[o + MG.flag] & MG_F.PRZELEW) continue;
        // dwie suwnice wydają naraz (zamówienie „ciężarówką” 2–4 szt.): starszych stojących może być najwyżej tyle, ile
        // zamówień czeka poza tym (n najstarszych — `dispatch`)
        let older = 0;
        for (let j = 0; j < MG_CAP; j++) { const q = j * MG_N; if (P[q + MG.st] === MG_ST.MIEJSCE && P[q + MG.typ] === P[o + MG.typ] && P[q + MG.born] < P[o + MG.born] - 1e-9) older++; }
        S.fifoMax = Math.max(S.fifoMax || 0, older);
        if (older > 3) S.fifo++;
        S.issued.push([P[o + MG.typ], M.time - P[o + MG.born], P[o + MG.Tavg]]);
      }
      if (S.steps % 60 === 0) { S.stockK.push(M.stock(0)); S.stockR.push(M.stock(1)); }
    }
  };
}

test('kompleks/księga i rytm (stal): bilans całości 0 po każdym kroku przez ≥ 6 obiegów, styki, ciągłość cech, przestoje, powtarzalność', DLUGI, () => {
  let bad = 0;
  let first = null;
  let maxErr = 0;
  // (etap 3) przestoje po rozbiegu: statek poza stanowiskiem (w drodze), statek przy pirsie z pustą ładownią, błona pusta
  const idle = { away: 0, awayMax: 0, dock: 0, dockMax: 0, empty: 0, emptyMax: 0 };
  // (runda 2, etap 2) magazyn wyrobów: kontrole po każdym kroku
  const MC = warehouseChecker();
  const r = runComplex({
    metal: 0, cycles: 6, hashAt: 1500, maxSteps: 60 * 760,
    onStep(K) {
      MC.step(K);
      if (!K.runUp) {
        const ship = K.cn[RUN_CN.ship];
        idle.away = ship === 0 ? idle.away + 1 / 60 : 0;
        idle.dock = ship === 2 && K.cn[RUN_CN.hold] + K.cn[RUN_CN.suction] === 0 ? idle.dock + 1 / 60 : 0;
        idle.empty = K.line.tons().blona < 1 ? idle.empty + 1 / 60 : 0;
        idle.awayMax = Math.max(idle.awayMax, idle.away); idle.dockMax = Math.max(idle.dockMax, idle.dock); idle.emptyMax = Math.max(idle.emptyMax, idle.empty);
      }
      const a = K.audit();
      if (!a.ok) {
        bad++;
        maxErr = Math.max(maxErr, Math.abs(a.balance), ...a.styk.map(Math.abs), ...a.elements.map(Math.abs), a.mismatch);
        if (!first) first = { step: K.steps, a: { balance: a.balance, styk: a.styk, elements: a.elements, mismatch: a.mismatch } };
      }
    }
  });
  assert.equal(bad, 0, `bilans ≠ 0 w ${bad} krokach (pierwszy: ${JSON.stringify(first)}, największy błąd ${maxErr})`);
  checkRun(r, { name: 'stal', minLiveT: 20, cycles: 6 });
  // statek wraca, gdy kopiec ma miejsce (w drodze ≤ 20 s), nie stoi pusty przy pirsie; rękaw linii nigdy pusty
  assert.ok(idle.awayMax <= 20, `statek w drodze ${idle.awayMax.toFixed(1)} s`);
  assert.ok(idle.dockMax <= 3, `pusty statek przy pirsie ${idle.dockMax.toFixed(1)} s`);
  assert.equal(idle.emptyMax, 0, 'rękaw linii pusty');
  // wejście = wnętrze + wyjścia w tonach (kontrola sum kont)
  const t = r.K.audit().tony;
  const inside = t.ruda + t.przesyp + t.komora + t.linia + t.dzielenie + t.kanal + t.zbiorniki + t.magazyn;
  const outT = t.zuzel + t.tlen + t.komin + t.zgorzelina + t.kasety + t.kregi + t.przetop;
  // (runda 2, etap 4) separator: opar do zbiorników i z pełnych do sieci ringu (tlen), dym kanałem do komina
  assert.ok(t.tlen > 100, `tlen do sieci ${t.tlen.toFixed(1)} t`);
  assert.ok(t.komin > 60, `emisja komina ${t.komin.toFixed(1)} t`);
  assert.ok(Math.abs(t.wejscie - inside - outT) < 1e-6);
  // (runda 2, etap 2) MAGAZYN WYROBÓW: przyjęte wyroby obu rodzajów, wydane (wyjście), zapas startowy w WEJŚCIU
  assert.ok(t.kasety > 0 && t.kregi > 0 && t.magazyn > 0, 'kasety i kręgi wydane z magazynu, zapas w magazynie');
  assert.ok(Math.abs(t.zapas - (5 * 8 * 5.01 + 5 * 40.1)) < 0.01, `zapas startowy ${t.zapas.toFixed(2)} t`);
  const S = MC.S;
  const L = r.K.magazyn.view.l;
  assert.equal(L[ML.awaria], 0, 'koniec toru zajęty drugi raz (linia czekałaby na magazyn)');
  assert.equal(S.mismatch, 0, 'konta magazynu = suma puli');
  assert.ok(S.sepMin[0] >= 2 * MAGAZYN.K.hx + 40 && S.sepMin[1] >= 2 * MAGAZYN.R.hx + 40, `suwnice: najmniejszy odstęp ${S.sepMin.map((v) => v.toFixed(0))}`);
  assert.equal(S.overlap, 0, 'wyroby stojące nachodzą na siebie');
  assert.equal(S.lowCarry, 0, 'przenoszony wyrób w jeździe niżej niż wierzchy stojących + luz');
  assert.equal(S.aOver, 0, 'przyspieszenie suwnicy ponad granicę');
  assert.equal(S.liftA, 0, 'przyspieszenie podnośnika ponad granicę');
  assert.equal(S.reverse, 0, 'cofanie w ruchu suwnicy');
  assert.equal(S.gripMoving, 0, 'chwyt / puszczenie w ruchu');
  assert.ok(S.pedMax < 1e-6, `suma pędów + konstrukcja ${S.pedMax.toExponential(2)}`);
  assert.equal(S.fifo, 0, `wydany wyrób nie był wśród najstarszych (starszych stojących najwyżej ${S.fifoMax})`);
  const nK = S.issued.filter((q) => q[0] === 0).length;
  const nR = S.issued.filter((q) => q[0] === 1).length;
  assert.ok(nK >= 8 && nR >= 8, `wydane kasety ${nK}, kręgi ${nR}`);
  // zapas rośnie i maleje (rozpiętość ≥ 4 sztuki na rodzaj po rozbiegu), nigdy ponad pojemność
  const span = (a) => Math.max(...a) - Math.min(...a);
  assert.ok(span(S.stockK.slice(120)) >= 4 && span(S.stockR.slice(120)) >= 4, `zapas K ${Math.min(...S.stockK)}…${Math.max(...S.stockK)}, R ${Math.min(...S.stockR)}…${Math.max(...S.stockR)}`);
  assert.ok(Math.max(...S.stockK) <= r.K.magazyn.capacity(0) && Math.max(...S.stockR) <= r.K.magazyn.capacity(1));
  // wyroby stygną w magazynie: kasety wydane po ≥ 2 min jasną czystą stalą (< 720 K), kręgi chłodniejsze niż przy wjeździe
  const oldK = S.issued.filter((q) => q[0] === 0 && q[1] > 150);
  assert.ok(oldK.length > 0 && oldK.every((q) => q[2] < 720), `kasety po 150 s: ${oldK.map((q) => q[2].toFixed(0))} K`);
  assert.ok(S.issued.filter((q) => q[0] === 1).every((q) => q[2] < 900), 'kręgi w magazynie stygną');
  // (runda 2, etap 4) kręgi wydawane po ≥ 5 min, średnio pod progiem odbicia (≈ 700 K)
  const kr = S.issued.filter((q) => q[0] === 1 && q[1] > 0);
  const krT = kr.reduce((a, q) => a + q[2], 0) / kr.length;
  assert.ok(kr.length > 0 && krT < 705 && kr.every((q) => q[1] > 280), `kręgi przy wydaniu: ${kr.map((q) => `${q[1].toFixed(0)} s / ${q[2].toFixed(0)} K`).join(', ')}`);
  // (runda 2, etap 4) stoły wydawania: wyrób znika tylko pod zamkniętym szybem, położenie ciągłe, granice ruchu
  assert.ok(S.covered >= nK + nR - 4 && S.goneBad === 0, `zniknięcia pod szybem ${S.covered}, poza nim ${S.goneBad}`);
  assert.equal(S.jumps, 0, 'skok położenia wyrobu');
  assert.equal(S.tableOver, 0, 'przyspieszenie stołu albo klap ponad granicę');
  assert.equal(S.tableRev, 0, 'cofanie stołu albo klap w ruchu');
  // powtarzalność z ziarna: drugi przebieg do kroku 1 500 ma ten sam skrót
  const r2 = runComplex({ metal: 0, cycles: 0, maxSteps: 1500, hashAt: 1500 });
  assert.equal(r2.hash, r.hash);
});

test('kompleks/księga i rytm (miedź): bilans 0 po każdym kroku przez ≥ 3 obiegi, zielona ruda do komory', DLUGI, () => {
  let bad = 0;
  let first = null;
  const r = runComplex({
    metal: 1, cycles: 3,
    onStep(K) { const a = K.audit(); if (!a.ok) { bad++; if (!first) first = { step: K.steps, balance: a.balance, styk: a.styk, elements: a.elements }; } }
  });
  assert.equal(bad, 0, `bilans ≠ 0 w ${bad} krokach (${JSON.stringify(first)})`);
  assert.equal(r.K.metal.id, 'miedz');
  assert.equal(r.K.metal.ore, 1);
  // miedź: kopiec stromszy — dostępny zapas schodzi niżej (bez głodzenia pieca: zasuwy nigdy suche przy zamówieniu)
  checkRun(r, { name: 'miedź', minLiveT: 8, cycles: 3 });
});

test('kompleks/gospodarz rudy: tryb kroków na zamówienie — rozkazy z numerem kroku, ten sam przebieg przy innym podziale żądań', DLUGI, () => {
  // zamówienie w kroku 7 (ziarno jedzie od zasuw do końca taśmy ok. 9 s), zator w krokach 700…759, tryb pełny od 800
  const N = 1000;
  const plan = [[7, RUN_CMD.ORDER, 120], [700, RUN_CMD.HOLD, 1], [760, RUN_CMD.HOLD, 0], [800, RUN_CMD.FAST, 0]];
  const runHost = (split) => {
    const msgs = [];
    const host = createRudaHost((m) => { if (m.type === 'snap') { msgs.push({ type: 'snap', step: m.step }); host.handle({ type: 'recycle', buf: m.buf }); } else msgs.push(m); });
    host.handle({ type: 'init', gen: 3, ore: 0, seed: 7, sun: [0.3, 0.7, 0.2], run: true, station: stationInitOptions() });
    if (split) {
      for (let s = 1; s <= N; s++) host.handle({ type: 'run', gen: 3, to: s, cmds: plan.filter((c) => c[0] === s).flat(), snap: s > N - 5 ? 2 : 0 });
    } else host.handle({ type: 'run', gen: 3, to: N, cmds: plan.flat(), snap: 0 });
    const arr = msgs.filter((m) => m.type === 'arrived');
    const traits = arr.flatMap((m) => Array.from(m.traits));
    const counts = arr.flatMap((m) => Array.from(m.counts));
    return { traits, counts, cn: Array.from(arr[arr.length - 1].cn), snaps: msgs.filter((m) => m.type === 'snap' && m.step > 0).map((m) => m.step), last: arr[arr.length - 1] };
  };
  const a = runHost(false);
  const b = runHost(true);
  assert.equal(a.counts.length, N);
  assert.deepEqual(b.counts, a.counts);
  assert.deepEqual(b.traits, a.traits);
  assert.deepEqual(b.cn, a.cn);
  assert.ok(a.traits.length > 1000, `do końca taśmy dojechało ${a.traits.length} ziaren`);
  assert.equal(a.last.cn[RUN_CN.bal], 0);
  assert.equal(a.last.cn[RUN_CN.fast], 0, 'rozkaz trybu pełnego wszedł');
  // zator: w krokach 700…759 do końca taśmy nic nie dojeżdża (taśma stoi; licznik i = krok i + 1)
  assert.ok(a.counts.slice(600, 699).some((k) => k > 0), 'przed zatorem ziarna dojeżdżają');
  assert.ok(a.counts.slice(699, 759).every((k) => k === 0), 'zator zatrzymuje taśmę');
  assert.ok(a.counts.slice(760, N).some((k) => k > 0), 'po zatorze taśma rusza');
  // migawki z numerem kroku (tryb `snap: 2`)
  assert.deepEqual(b.snaps, [996, 997, 998, 999, 1000]);
  // wylot stanowiska: ziarna czekają z cechami, `drainOutlet` oddaje je po kolei; bez wylotu — jak dawniej
  // (runda 2) taśma pod górę: pierścień `beltCells`, bez niego stanowisko odmawia (taśma dłuższa niż 512 komórek)
  assert.throws(() => createOreStation({ ore: 0, seed: 7, fast: true, outlet: true, autoFurnace: false, geometry: geo }), /pierścień/);
  const st = createOreStation({ ore: 0, seed: 7, fast: true, outlet: true, autoFurnace: false, geometry: geo, beltCells: KOMPLEKS.beltCells, beltTrueHeight: true });
  st.order(10);
  for (let k = 0; k < 900; k++) st.step(1 / 60);
  const f0 = st.counters().furnace;
  const t0 = st.counters().taken;
  assert.ok(f0 > 1000 && t0 > 0, `koniec taśmy: ${f0}`);
  const buf = new Uint8Array(f0 + 8);
  const n = st.drainOutlet(buf, 64);
  assert.equal(n, 64);
  assert.equal(st.counters().furnace, f0 - 64);
  assert.equal(st.counters().taken, t0 + 64);
  assert.equal(st.balance(), 0);
  // (runda 2) ziarna na taśmie: z `beltTrueHeight` rodzaj rekordu 4 + 8 (strefa 1:1 obrazu — taśma wznosi się nad
  // płaszczyznę gry do pieca rysowanego 1:1), domyślnie 4
  for (const [opt, kind] of [[true, 12], [false, 4]]) {
    const s2 = createOreStation({ ore: 0, seed: 7, fast: true, outlet: true, autoFurnace: false, geometry: geo, beltCells: KOMPLEKS.beltCells, beltTrueHeight: opt });
    s2.order(10);
    for (let k = 0; k < 240; k++) s2.step(1 / 60);
    const buf2 = new Float32Array(30 * 12 * 1100);
    const nb = s2.writeBelt(buf2, 0);
    assert.ok(nb > 100, `ziaren na taśmie ${nb}`);
    for (let i = 0; i < nb; i++) assert.equal(buf2[i * 12 + 11], kind);
  }
});

test('kompleks/zasada G: elementy z opcjami domyślnymi — te same skróty co przed złączeniem (strony rudy i wytopu bez zmian)', DLUGI, () => {
  // skróty sprzed etapu 2 (`.tmp/huta/kompleks/etap2/hasze-przed.json`)
  const fnv = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
  const ser = (o) => JSON.stringify(o, (k, v) => (k === 'tail' && v === null ? undefined : typeof v === 'function' ? `fn:${v.length}` : ArrayBuffer.isView(v) ? Array.from(v).map((q) => +q.toFixed(4)) : typeof v === 'number' ? +v.toFixed(6) : v));
  const g = createStationGeometry();
  assert.equal(fnv(ser({ ...g, belt: { ...g.belt, track: { length: g.belt.track.length, corners: g.belt.track.corners } } })), '2fd673a3');
  assert.equal(fnv(ser(buildOreYardScene(g, style))), '58f2576e');
  assert.equal(fnv(ser(buildOrePierScene(g))), '38c14005');
  assert.equal(fnv(ser(buildOreVacScene(g))), 'fa97f717');
  const st = createOreStation({ ore: 0, seed: 7 });
  for (let k = 0; k < 240; k++) st.step(1 / 60);
  assert.equal(st.hash(), 862372721);
  const sf = createOreStation({ ore: 1, seed: 7, fast: true });
  for (let k = 0; k < 6000; k++) sf.step(1 / 60);
  assert.equal(sf.hash(), 2251859212);
  const c = createMeltChamber({ seed: 7, metal: 0, prewarm: true });
  for (let k = 0; k < 1200; k++) c.step(1 / 60);
  assert.equal(c.hash(), 749177694);
  const B = new Budowniczy(340000);
  buildFormingStatic(B);
  let h = 2166136261;
  for (let i = 0; i < B.n * 3; i++) { h ^= Math.round(B.pos[i] * 100) | 0; h = Math.imul(h, 16777619); }
  assert.equal(B.n, 307071);
  assert.equal((h >>> 0).toString(16), '4b988df3');
  // otwór taśmy rudy w zatoce tylko z opcją (kompleks)
  const B2 = new Budowniczy(340000);
  buildFormingStatic(B2, { bayInlet: true });
  assert.ok(B2.n > B.n);
});

test('kompleks/odbiór (etap 7): tory wyjazdu otwarte tylko w kompleksie, stoły placów na płytach, wyrób na stole w obrysie stołu', () => {
  // opcja obrazu złożenia `exitOpen`: domyślnie ta sama siatka (strona wytopu bez zmian), w kompleksie bez dachów i czół torów
  const nVerts = (o) => { const B = new Budowniczy(400000); buildFormingStatic(B, o); return B.n; };
  assert.equal(nVerts({ bayInlet: true }), nVerts({ bayInlet: true, exitOpen: false }));
  assert.ok(nVerts({ bayInlet: true, exitOpen: true }) < nVerts({ bayInlet: true }), 'exitOpen zdejmuje dachy i czoła torów');
  const inR = (r, x, z) => x >= r[0] - 1e-6 && x <= r[2] + 1e-6 && z >= r[1] - 1e-6 && z <= r[3] + 1e-6;
  // stół kaset: od końca toru wyjazdu, wierzch na wysokości dna toru, na płycie P-K; kaseta na stole mieści się w stole
  const T = ODBIOR.PK.table;
  assert.ok(Math.abs(T.x0 - ODBIOR.PK.tunnel.x1 + 10) < 1e-6 && Math.abs(T.top - chamberYToK7(DZIEL.exit.y0)) < 1e-6);
  for (const [x, z] of [[T.x0, T.z0], [T.x1, T.z1]]) assert.ok(inR(ODBIOR.PK.apron, x, z), 'stół kaset na płycie P-K');
  const kx0 = KOMPLEKS.XC + KASETA.x0 + PLAC.kasDx1;
  const kx1 = KOMPLEKS.XC + KASETA.x1 + PLAC.kasDx1;
  assert.ok(kx0 >= T.x0 && kx1 <= T.x1 && KOMPLEKS.ZC + KASETA.z0 + PLAC.kasDz >= T.z0 && KOMPLEKS.ZC + KASETA.z1 + PLAC.kasDz <= T.z1, 'kaseta na stole');
  assert.ok(kx0 >= ODBIOR.PK.tunnel.x1, 'kaseta na stole za końcem toru (następna kaseta przejeżdża torem)');
  // przesuw S5: z końca toru na stół, bez skoku na początku i na końcu
  assert.equal(placPos(0, 0), KASETA.exit.dx);
  assert.equal(placPos(0, PLAC.move), PLAC.kasDx1);
  assert.equal(placPos(1, 0), ZWIJ.zEnd + SLED_OUT);
  // stoły kręgów: od końca toru sań, krąg (Ø ok. 295) na stole, stół na płycie P-R, wierzch pod spodem kręgu
  for (const [k, R] of ODBIOR.PR.tables.entries()) {
    const cx = KOMPLEKS.XC + ZWIJ.Z[k].xStand;
    const cz = KOMPLEKS.ZC + PLAC.krZ1;
    assert.ok(cx - 150 >= R.x0 && cx + 150 <= R.x1 && cz - 150 >= R.z0 && cz + 150 <= R.z1, `krąg na stole ${k + 1}`);
    assert.ok(Math.abs(R.z0 - (HALA_K.z1 + ODBIOR.PR.tunnelLen)) < 1e-6 && R.top < chamberYToK7(ZWIJ.coil.y0));
    for (const [x, z] of [[R.x0, R.z0], [R.x1, R.z1]]) assert.ok(inR(ODBIOR.PR.apron, x, z), `stół kręgów ${k + 1} na płycie P-R`);
  }
  // szew rysuje stoły (rig) tylko z opcją `plac` (A/B `?magazyn=0`); domyślnie wyroby przejmuje magazyn
  assert.deepEqual(buildComplexSeamScene(geo, style, { plac: true }).rig.tables.map((t) => t.id), ['P-K', 'P-R1', 'P-R2']);
  assert.deepEqual(buildComplexSeamScene(geo, style).rig.tables, []);
  // (runda 2) STYK MAGAZYNU WYROBÓW: poziomy, wejścia (stoły P-K / P-R)
  const SM = STYK_MAGAZYNU;
  assert.equal(SM.planeY, KOMPLEKS.planeY);
  assert.equal(SM.rise, KOMPLEKS.planeY - HALA_K.deckY);
  assert.equal(SM.wyjazd.kasety.table, ODBIOR.PK.table);
  assert.equal(SM.wyjazd.kregi.tables, ODBIOR.PR.tables);
});

test('kompleks/magazyn — układ: składy na poziomie gry przy wyjazdach, w obrysie, poza halą, piecem, stanowiskiem i smugą; posadzka na słupach', () => {
  const inR = (r, x, z) => x >= r[0] - 1e-6 && x <= r[2] + 1e-6 && z >= r[1] - 1e-6 && z <= r[3] + 1e-6;
  const busy = [
    [HALA_K.x0, HALA_K.z0, HALA_K.x1, HALA_K.z1], [STANOWISKO.x0, STANOWISKO.z0, STANOWISKO.x1, OBRYS[3]],
    [KOMPLEKS.XC + KOMORA.deck.x0, KOMPLEKS.ZC + KOMORA.deck.z0, KOMPLEKS.XC + KOMORA.deck.x1, KOMPLEKS.ZC + KOMORA.deck.z1],
    STYK_MAGAZYNU.smuga
  ];
  for (const B of [MAGAZYN.K, MAGAZYN.R]) {
    const F = bayFloor(B);
    assert.ok(F[0] >= OBRYS[0] && F[2] <= OBRYS[2] && F[1] >= OBRYS[1] && F[3] <= OBRYS[3], `${B.name} w obrysie`);
    for (const b of busy) assert.ok(!rectHitsRect(F, b), `${B.name} nachodzi na ${b.map((v) => Math.round(v)).join(',')}`);
    assert.ok(!rectHitsDisc(F, KOMPLEKS.XC, KOMPLEKS.ZC, NACZYNIE.flange.rOut + 20), `${B.name} nad kołnierzem pieca`);
    // posadzka na poziomie stanowiska rudy (płaszczyzna gry — „gameplay”), pod nią pokład (płyta magazynu)
    assert.equal(MAGAZYN.floorY, KOMPLEKS.floorY);
    const onDeck = (x, z) => POKLAD.pieces.some((p) => inR(p.r, x, z));
    for (let x = F[0]; x <= F[2]; x += (F[2] - F[0]) / 20) for (let z = F[1]; z <= F[3]; z += (F[3] - F[1]) / 10) assert.ok(onDeck(x, z), `${B.name}: pokład pod posadzką (${x.toFixed(0)}, ${z.toFixed(0)})`);
    // miejsca, podnośniki i wydawanie w obrysie posadzki; miejsca nie nachodzą na siebie ani na otwory szybów
    const cells = [...B.place.flat(), ...B.issue].map(([c, r]) => [B.cols[c], B.rows[r]]);
    for (const [x, z] of cells) assert.ok(x - B.hx >= F[0] - 30 && x + B.hx <= F[2] && z - B.hz >= F[1] && z + B.hz <= F[3], `${B.name}: miejsce (${x}, ${z}) na posadzce`);
    for (let a = 0; a < cells.length; a++) for (let b = a + 1; b < cells.length; b++) {
      assert.ok(Math.abs(cells[a][0] - cells[b][0]) >= 2 * B.hx + 30 || Math.abs(cells[a][1] - cells[b][1]) >= 2 * B.hz + 30, `${B.name}: miejsca ${a} i ${b} za blisko`);
    }
    // (runda 2, etap 4) stanowisko wydawania stoi nad SWOIM szybem stołu; miejsca i stanowiska nad innymi otworami nie
    const shafts = B.issue.map((_, h) => issueShaft(B, h));
    for (const h of bayOpenings(B)) for (const [k, [x, z]] of cells.entries()) {
      const own = k >= B.place.flat().length && shafts[k - B.place.flat().length].every((v, j) => v === h[j]);
      if (!own) assert.ok(!rectHitsRect(h, [x - B.hx, z - B.hz, x + B.hx, z + B.hz]), `${B.name}: miejsce nad otworem`);
    }
    for (const [h, sh] of shafts.entries()) assert.ok(bayOpenings(B).some((o) => o.every((v, j) => v === sh[j])), `${B.name}: szyb stołu wydawania ${h} w posadzce`);
    // każdy podnośnik pod szybem; połowy rozłączne (suwnice się nie mijają), każda połowa ma swój podnośnik, swoje
    // wydawanie i swoje miejsca; odstęp suwnic ≥ dwie połowy wyrobu + 40 j.
    for (const [c, r] of B.lifts) assert.ok(bayOpenings(B).some((h) => inR(h, B.cols[c], B.rows[r])), `${B.name}: podnośnik pod szybem`);
    assert.ok(Math.max(...B.W) < Math.min(...B.E), 'połowy rozłączne');
    assert.ok(B.cols[Math.min(...B.E)] - B.cols[Math.max(...B.W)] >= 2 * B.hx + 40, `${B.name}: odstęp połów`);
    for (const [h, list] of [[0, B.W], [1, B.E]]) {
      assert.ok(list.includes(B.lifts[h][0]) && list.includes(B.issue[h][0]), `${B.name}: podnośnik i wydawanie w połowie ${h}`);
      assert.ok(B.place[h].every(([c]) => list.includes(c)), `${B.name}: miejsca połowy ${h}`);
    }
    // pojemność: ≥ 2 wsady wyrobu (6 na wsad) — 2–3 obiegi pieca przy zmianie wyrobu co wsad
    assert.ok(B.place.flat().length >= 12, `${B.name}: ${B.place.flat().length} miejsc`);
  }
  // kasety: wydawanie na krawędzi od strony drogi (−z: najniższy wiersz), koniec toru WYJAZD = miejsce kasety po ruchu
  // elementu (bez skoku przy przejęciu)
  const K = MAGAZYN.K;
  assert.ok(K.issue.every(([, r]) => r === 0), 'wydawanie kaset (obie połowy) w wierszu od strony drogi');
  assert.ok(Math.abs(K.t0[0][0] - (KOMPLEKS.XC + (KASETA.x0 + KASETA.x1) / 2 + KASETA.exit.dx)) < 1e-9);
  assert.ok(Math.abs(K.t0[0][1] - (KOMPLEKS.ZC + (KASETA.z0 + KASETA.z1) / 2 + KASETA.out.dz)) < 1e-9);
  assert.ok(Math.abs(K.deckY - chamberYToK7(KASETA.y0)) < 1e-9);
  for (const [k, [x, z]] of MAGAZYN.R.t0.entries()) { assert.equal(x, KOMPLEKS.XC + ZWIJ.Z[k].xStand); assert.equal(z, KOMPLEKS.ZC + ZWIJ.zEnd + SLED_OUT); }
  // bryły: posadzka bez NaN, słupy od pokładu do spodu posadzki, stopy na pokładzie
  const sc = buildWarehouseScene(style);
  for (const set of Object.values(sc.sets)) for (const list of Object.values(set)) assert.ok(list.every((v) => Number.isFinite(v)), 'NaN w bryłach magazynu');
  assert.ok(sc.rig.columns.length >= 20);
  for (const c of sc.rig.columns) {
    assert.equal(c.y0, POKLAD.y);
    // (runda 2, etap 4) skład K na dwóch płytach (`magazyn-K`, `magazyn-K2`); nad tunelem przetopu słupów nie ma
    const decks = POKLAD.pieces.filter((p) => p.id.startsWith(`magazyn-${c.bay}`));
    assert.ok(decks.some((d) => inR(d.r, c.x - c.foot / 2, c.z - c.foot / 2) && inR(d.r, c.x + c.foot / 2, c.z + c.foot / 2)), `słup (${c.x.toFixed(0)}, ${c.z.toFixed(0)}) na pokładzie składu`);
    const T = PRZETOP_K.tunnel;
    assert.ok(!rectHitsRect([c.x - c.foot / 2, c.z - c.foot / 2, c.x + c.foot / 2, c.z + c.foot / 2], [T.x0, T.z0, T.x1, T.z1]), `słup (${c.x.toFixed(0)}, ${c.z.toFixed(0)}) w tunelu przetopu`);
  }
  assert.ok(sc.lamps.length <= 8);
});

test('kompleks/widoki: kadry kamery gry (32:9 i 16:9), cały kompleks w kadrze 1, jedna mapa klawiszy obu dem', () => {
  const tops = VIEWS.filter((v) => v.top);
  assert.deepEqual(tops.map((v) => v.key), ['1', '2', '3', 'X']);
  // zoom [px / j. na płaszczyźnie gry] kadrów kamery gry przy 5120 × 1440 i 1600 × 900 (bez panelu — zrzuty; z panelem —
  // strona). (runda 2) Kadry liczą się z brył na ich wysokościach (`vol`: pokład −940, płaszczyzna gry, kołnierz kotła
  // +760, wylot komina +1 060) — kamera gry patrzy w perspektywie, kocioł bliżej kamery wychodzi większy.
  // (runda 2, etap 2) kadr 1 z magazynem wyrobów (skład kaset na wschód od hali, wiersz wydawania od drogi), kadr X —
  // magazyn (oba składy z końcem hali)
  // (runda 2, etap 4) skład K o wiersz w +z (obrys od lica hali), obwiednia suwnic w bryłach kadrów 1 i X
  // (runda 4) wysokości rysunku w konwencji gry (kołnierz +319, komin +398, suwnice +244): bryły niżej, kadry ciaśniej
  const want = { 1: [0.252, 0.127], 2: [0.3345, 0.209], 3: [0.7205, 0.288], X: [0.3515, 0.2197] };
  const pp = [0, 0];
  for (const v of tops) {
    assert.ok(Array.isArray(v.vol) && v.vol.length > 0, `kadr ${v.key}: bryły kadru`);
    const a = frameTop(v.top, v.roll, 5120, 1440, 0, undefined, v.vol).zoom;
    const b = frameTop(v.top, v.roll, 1600, 900, 0, undefined, v.vol).zoom;
    assert.ok(Math.abs(a - want[v.key][0]) < 0.002 && Math.abs(b - want[v.key][1]) < 0.002, `kadr ${v.key}: ${a.toFixed(3)} / ${b.toFixed(3)}`);
    for (const [Wv, Hv, panel] of [[5120, 1440, 0], [1600, 900, 0], [1600, 900, PANEL_PX]]) {
      const c = frameTop(v.top, v.roll, Wv, Hv, panel, undefined, v.vol);
      if (panel) assert.ok(c.zoom >= b * 0.75, `kadr ${v.key} z panelem ${c.zoom.toFixed(3)}`);
      // każdy narożnik każdej bryły kadru w części ekranu bez panelu; kadr ciasny — bryły dotykają krawędzi w osi, która
      // ogranicza kadr (≤ 1 px)
      let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
      for (const [a0, b0, a1, b1, h0, h1] of v.vol) for (const x of [a0, a1]) for (const z of [b0, b1]) for (const h of [h0, h1]) {
        projectTop(c, x, h, z, Wv, Hv, pp);
        x0 = Math.min(x0, pp[0]); x1 = Math.max(x1, pp[0]); y0 = Math.min(y0, pp[1]); y1 = Math.max(y1, pp[1]);
      }
      assert.ok(x0 >= -0.01 && x1 <= Wv - panel + 0.01 && y0 >= -0.01 && y1 <= Hv + 0.01, `kadr ${v.key} ${Wv}×${Hv}: bryły w kadrze (${x0.toFixed(1)}…${x1.toFixed(1)}, ${y0.toFixed(1)}…${y1.toFixed(1)})`);
      assert.ok((x0 < 1 && x1 > Wv - panel - 1) || (y0 < 1 && y1 > Hv - 1), `kadr ${v.key} ${Wv}×${Hv} ciasny`);
    }
  }
  const inside = (r, x0, z0, x1, z1) => x0 >= r[0] && x1 <= r[2] && z0 >= r[1] && z1 <= r[3];
  // kadr 1: cały obrys (pokład hali, stanowisko, pirs, statek przy pirsie z rufą, place odbioru), ciasno — kadr nie
  // wychodzi poza obrys więcej niż o 100 j. (pod kadrem bez pustych połaci)
  const K1 = tops[0].top;
  assert.ok(inside(K1, ...OBRYS), 'obrys kompleksu w kadrze 1');
  assert.ok(K1[0] >= OBRYS[0] - 100 && K1[1] >= OBRYS[1] - 100 && K1[2] <= OBRYS[2] + 100 && K1[3] <= OBRYS[3] + 100, 'kadr 1 ciasno na obrysie');
  assert.ok(K1[3] >= geo.ship.z + geo.ship.length / 2 && K1[0] <= geo.ship.x - geo.ship.width / 2, 'statek przy pirsie w kadrze 1');
  for (const B of [MAGAZYN.K, MAGAZYN.R]) assert.ok(inside(K1, ...bayFloor(B)), `${B.name} w kadrze 1`);
  // kadr 2: stanowisko z pirsem i statkiem, estakada, piec (kołnierz)
  const K2 = tops[1].top;
  assert.ok(inside(K2, STANOWISKO.x0, STANOWISKO.z0, STANOWISKO.x1, geo.ship.z + geo.ship.length / 2), 'stanowisko i statek w kadrze 2');
  assert.ok(inside(K2, KOMPLEKS.XC - NACZYNIE.flange.rOut, KOMPLEKS.ZC - NACZYNIE.flange.rOut, KOMPLEKS.XC + NACZYNIE.flange.rOut, KOMPLEKS.ZC + NACZYNIE.flange.rOut), 'piec w kadrze 2');
  // kadr X: magazyn — oba składy i końce torów wyjazdu (kaset, sań)
  const X = tops[3].top;
  for (const B of [MAGAZYN.K, MAGAZYN.R]) assert.ok(inside(X, ...bayFloor(B)), `${B.name} w kadrze X`);
  for (const [x, z] of [...MAGAZYN.K.t0, ...MAGAZYN.R.t0]) assert.ok(inside(X, x, z, x, z), 'koniec toru wyjazdu w kadrze X');
  // jedna mapa klawiszy: klawisze różne, każdy ma kod, każdy dawny widok obu dem ma odpowiednik
  const keys = VIEWS.map((v) => v.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(Object.values(KEYMAP).sort(), keys.slice().sort());
  for (const code of ['KeyP', 'KeyK', 'Space']) assert.ok(!(code in KEYMAP), `${code} zajęty przez widok`);
  for (const [demo, list] of Object.entries(DAWNE)) {
    for (const k of list) assert.ok(VIEWS.some((v) => v.from === `${demo} ${k}`), `brak odpowiednika widoku ${demo} ${k}`);
  }
  assert.ok(VIEWS.every((v) => typeof v.sub === 'string' && v.sub.length > 10), 'opis widoku w panelu');
});

test('kompleks/rozbieg: na pierwszej klatce pracuje wszystko (kopiec, statek, piec po zrzucie, taśma stali, kaseta, krąg)', DLUGI, () => {
  const { K } = runComplex({ metal: 0, cycles: 9, maxSteps: ROZBIEG.maxSteps + 10, full: true, untilRunUp: true });
  assert.ok(!K.runUp, 'rozbieg skończony');
  assert.ok(K.steps <= 60 * 130, `rozbieg ${(K.steps / 60).toFixed(1)} s`);
  assert.ok(K.firstImpact > 0, 'pierwszy zrzut w rozbiegu');
  const S = K.chamber.view.stan;
  assert.ok(S[STAN.phase] === PHASE.DROP || S[STAN.phase] === PHASE.EMPTY || S[STAN.phase] === PHASE.GATHER, `faza komory ${K.phaseName()}`);
  // stanowisko: tryb pełny (ciała), statek przy pirsie z rudą w ładowni, kopiec usypany
  assert.equal(K.cn[RUN_CN.fast], 0, 'stanowisko w trybie pełnym');
  assert.equal(K.cn[RUN_CN.ship], 2, 'statek przy pirsie');
  assert.ok(K.cn[RUN_CN.hold] / 128 > 60, `ładownia ${(K.cn[RUN_CN.hold] / 128).toFixed(0)} t`);
  assert.ok(K.cn[RUN_CN.bunker] / 128 >= 350, `kopiec ${(K.cn[RUN_CN.bunker] / 128).toFixed(0)} t`);
  // linia: jeden start, pasmo na linii, program KRĘGI, krąg na zwijarce, pełna kaseta arkuszy w drodze do odbioru
  assert.equal(K.line.stan[LIN_STAN.starts], 1);
  assert.ok(K.line.tons().blona > 20, `błona ${K.line.tons().blona.toFixed(0)} t`);
  assert.equal(K.divider.program, PROGRAM.KREGI);
  const Z = K.divider.coiler.view.zw;
  assert.ok(Z[ZW.st] === ZW_ST.ZWIJA || Z[ZW_N + ZW.st] === ZW_ST.ZWIJA, 'krąg na zwijarce');
  const KS = K.divider.view.kas;
  let full = false;
  for (let c = 0; c < KAS_CAP; c++) { const st = KS[c * KAS_N + KAS.st]; if (st >= KAS_ST.ODJAZD && KS[c * KAS_N + KAS.k] >= 8) full = true; }
  assert.ok(full, 'pełna kaseta w drodze do odbioru');
  assert.ok(K.audit().ok, 'bilans całości po rozbiegu');
});

// ---------------------------------------------------------------------------------------------------------------------
// (runda 2, etap 2) MAGAZYN WYROBÓW: ruch ciał z masą, ciepło jak w elemencie, pełny magazyn, brak alokacji, rzut z góry
test('kompleks/magazyn — ruch: rampa S5 od spoczynku do spoczynku (granice v, a, zryw, bez cofania, ciągłość)', () => {
  const P = new Float64Array(8);
  const R = new Float64Array(4);
  const R2 = new Float64Array(4);
  let seed = 3;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let it = 0; it < 200; it++) {
    const D = it === 0 ? 0.5 : 5 + rnd() * 3000;
    const v = 100 + rnd() * 400; const a = 80 + rnd() * 400; const j = 200 + rnd() * 1500;
    const T = planRamp(D, v, a, j, P);
    assert.ok(T > 0 && Number.isFinite(T));
    let prevS = 0;
    for (let k = 0; k <= 2000; k++) {
      const t = T * k / 2000;
      evalRamp(P, t, R);
      assert.ok(R[1] >= -1e-9, 'cofanie');
      assert.ok(R[0] >= prevS - 1e-9, 'droga maleje');
      assert.ok(R[1] <= v * (1 + 1e-9) && Math.abs(R[2]) <= a * (1 + 1e-6) && Math.abs(R[3]) <= j * (1 + 1e-6), `granice: D ${D.toFixed(0)} v ${R[1].toFixed(1)}/${v.toFixed(0)} a ${R[2].toFixed(1)}/${a.toFixed(0)} j ${R[3].toFixed(1)}/${j.toFixed(0)}`);
      // ciągłość: pochodne z różnic
      if (k > 0 && k < 2000) {
        const e = 1e-4;
        evalRamp(P, t + e, R2);
        assert.ok(Math.abs((R2[0] - R[0]) / e - R[1]) < 1e-2 * Math.max(1, v), 'v = ds/dt');
        assert.ok(Math.abs((R2[1] - R[1]) / e - R[2]) < 1e-2 * Math.max(1, a), 'a = dv/dt');
      }
      prevS = R[0];
    }
    evalRamp(P, T, R);
    assert.ok(Math.abs(R[0] - D) < 1e-9 && R[1] === 0 && R[2] === 0, 'spoczynek w celu');
    evalRamp(P, 1e-9, R);
    assert.ok(Math.abs(R[1]) < 1e-6 && Math.abs(R[2]) < 1e-3, 'start ze spoczynku (v, a ≈ 0 — zryw ograniczony)');
  }
  assert.ok(Math.abs(S5_DMAX - 1.875) < 1e-12 && Math.abs(S5_DDMAX - 10 / Math.sqrt(3)) < 1e-12);
  // ruch po prostej: każda oś w swoich granicach
  const lim = MAGAZYN.suwnica.lim;
  for (const [dx, dz] of [[1500, 0], [0, 900], [760, 280], [-1520, -560]]) {
    const T = planLine(dx, dz, lim, P);
    for (let k = 0; k <= 400; k++) {
      evalRamp(P, T * k / 400, R);
      assert.ok(Math.abs(P[5] * R[1]) <= lim[0] + 1e-6 && Math.abs(P[6] * R[1]) <= lim[3] + 1e-6);
      assert.ok(Math.abs(P[5] * R[2]) <= lim[1] + 1e-6 && Math.abs(P[6] * R[2]) <= lim[4] + 1e-6);
    }
  }
});

/** Udawane dzielenie (bez wyrobów) — magazyn sam: zapas startowy, zamówienia, suwnice. */
function fakeDivider() {
  return { time: 0, view: { kas: new Float64Array(KAS_CAP * KAS_N), bodies: new Float64Array(96 * ARK_N), mov: new Float64Array(96 * 40) }, coiler: { view: { kr: new Float64Array(KR_CAP * KR_N) } } };
}

test('kompleks/magazyn — krok bez alokacji (stan ustalony JIT: suwnice wydają zapas startowy, ciepło, pęd)', async () => {
  const M = createWarehouse({ metal: 0 });
  const D = fakeDivider();
  const h = KOMPLEKS.DT;
  for (let k = 0; k < 60 * 70; k++) M.step(D, h);
  const busy = () => { let n = 0; for (let k = 0; k < SW_CAP; k++) if (M.view.sw[k * SW_N + SW.ph] !== SW_PH.WOLNA) n++; return n; };
  // (bateria K1) warunek testu (suwnice pracują) zapewniony przed pomiarem: w pełnym pliku test bywał czerwony z komunikatem
  // „suwnice pracowały w pomiarze” (osobno zielony) — rozgrzewka trwa, aż suwnica coś wyda (najwyżej 240 s)
  for (let k = 0; k < 60 * 240 && M.view.l[ML.nWydK] + M.view.l[ML.nWydR] === 0; k++) M.step(D, h);
  // (etap 0 baterii) NARZUT SAMEGO POMIARU odjęty: `v8.getHeapSpaceStatistics()` w `allocatedBytes` tworzy tablicę obiektów
  // (ok. 2,3–2,5 KB w Node 22 — tyle mierzy pusta funkcja), więc próg 2 KB na sam krok był poniżej narzutu i test oblewał
  // bez żadnej alokacji kroku; najmniejszy narzut z kilku prób pustej funkcji, próg bez zmian
  let overhead = Infinity;
  for (let k = 0; k < 6; k++) overhead = Math.min(overhead, allocatedBytes(() => {}, 600));
  const bytes = await untilSteady(() => allocatedBytes(() => M.step(D, h), 600) - overhead, (b) => b < 2048, { warm: () => { for (let k = 0; k < 120; k++) M.step(D, h); } });
  assert.ok(bytes < 2048, `magazyn: ${bytes} B na 600 kroków (ponad narzut pomiaru ${overhead} B)`);
  assert.ok(M.view.l[ML.nWydK] + M.view.l[ML.nWydR] > 0 || busy() > 0, 'suwnice pracowały w pomiarze');
});

test('kompleks/magazyn — ciepło: ten sam model co kaseta i krąg w elemencie (krok elementu = krok magazynu)', DLUGI, () => {
  // arkusze kasety w ODBIORZE i krąg na saniach: kopia rekordów → jeden krok wzoru magazynu (1/60 s) wobec kroku elementu
  // (cztery podkroki 1/240 s); przyrost T zgodny do 1 %
  const res = { kas: null, kr: null };
  let pend = null;
  let pendK = null;
  runComplex({
    metal: 0, cycles: 1, maxSteps: 60 * 200,
    onStep(K) {
      const dv = K.divider;
      if (!dv || (res.kas && res.kr)) return;
      const V = dv.view;
      const B = V.bodies;
      if (pend) {
        const IO = Float64Array.of(1 / 60);
        coolSheetsRec(pend.rec, 0, pend.n, IO);
        let err = 0; let dmax = 0;
        for (let j = 0; j < pend.n; j++) for (let q = 0; q < 4; q++) {
          const el = B[pend.bodies[j] * ARK_N + ARK.T0 + q];
          const d0 = pend.T[j * 4 + q] - el;
          const d1 = pend.T[j * 4 + q] - pend.rec[j * SH_N + ARK.T0 + q];
          dmax = Math.max(dmax, d0); err = Math.max(err, Math.abs(d1 - d0) / Math.max(1e-9, d0));
        }
        res.kas = { err, dmax };
        pend = null;
      } else if (!res.kas) {
        const KS = V.kas;
        for (let c = 0; c < KAS_CAP && !pend; c++) {
          if (KS[c * KAS_N + KAS.st] !== KAS_ST.ODBIOR) continue;
          const list = [];
          for (let i = 0; i < 96; i++) if (B[i * ARK_N + ARK.kas] === c && (B[i * ARK_N + ARK.st] === ARK_ST.ODBIOR)) list.push(i);
          if (list.length !== 8) continue;
          list.sort((a, b) => B[a * ARK_N + ARK.slot] - B[b * ARK_N + ARK.slot]);
          const rec = new Float64Array(8 * SH_N);
          const T = new Float64Array(32);
          list.forEach((i, j) => { for (let k = 0; k < ARK_N; k++) rec[j * SH_N + k] = B[i * ARK_N + k]; for (let q = 0; q < 4; q++) T[j * 4 + q] = B[i * ARK_N + ARK.T0 + q]; });
          pend = { rec, T, bodies: list, n: 8 };
        }
      }
      const KRS = dv.coiler.view.kr;
      if (pendK) {
        const IO = Float64Array.of(1 / 60);
        const q = pendK.c * KR_N;
        coolCoilRec(pendK.rec, 0, IO);
        let err = 0;
        for (let b = 0; b < 8; b++) { const d0 = pendK.rec0[KR.T0 + b] - KRS[q + KR.T0 + b]; const d1 = pendK.rec0[KR.T0 + b] - pendK.rec[KR.T0 + b]; err = Math.max(err, Math.abs(d1 - d0) / Math.max(1e-9, d0)); }
        res.kr = { err };
        pendK = null;
      } else if (!res.kr) {
        for (let c = 0; c < KR_CAP; c++) {
          const q = c * KR_N;
          if (KRS[q + KR.st] !== KR_ST.SANIE) continue;
          pendK = { c, rec: KRS.slice(q, q + KR_N), rec0: KRS.slice(q, q + KR_N) };
          break;
        }
      }
    }
  });
  assert.ok(res.kas && res.kr, 'kaseta w odbiorze i krąg na saniach w przebiegu');
  assert.ok(res.kas.dmax > 0.01 && res.kas.err < 0.01, `arkusze: ΔT ${res.kas.dmax.toFixed(3)} K, rozbieżność ${(res.kas.err * 100).toFixed(3)} %`);
  assert.ok(res.kr.err < 0.01, `krąg: rozbieżność ${(res.kr.err * 100).toFixed(3)} %`);
  assert.equal(SHIELD, 0.12);
});

test('kompleks/magazyn — pełny magazyn (bez zamówień): linia nie czeka, wyroby wychodzą z marszu, bilans 0', DLUGI, () => {
  let bad = 0;
  let first = null;
  const MC = warehouseChecker();
  const K = createComplex({ metal: 0, fullAfterRunUp: false, zamowienia: false });
  const host = createRudaHost((m) => { if (m.type === 'arrived') K.arrived(m); else if (m.type === 'snap') host.handle({ type: 'recycle', buf: m.buf }); });
  host.handle({ type: 'init', gen: 1, ore: K.metal.ore, seed: 7, sun: [0.3, 0.7, 0.2], run: true, station: stationInitOptions() });
  const n0 = K.begin();
  host.handle({ type: 'run', gen: 1, to: K.L + 1, cmds: K.cmds.slice(0, n0 * 3), snap: 0 });
  for (let k = 0; k < 60 * 700 && K.rhythm.cycles.length <= 5; k++) {
    const n = K.step();
    host.handle({ type: 'run', gen: 1, to: K.steps + K.L + 1, cmds: n ? K.cmds.slice(0, n * 3) : null, snap: 0 });
    MC.step(K);
    const a = K.audit();
    if (!a.ok) { bad++; if (!first) first = { step: K.steps, balance: a.balance, styk: a.styk, el: a.elements, mis: a.mismatch }; }
  }
  assert.equal(bad, 0, `bilans ≠ 0 w ${bad} krokach (${JSON.stringify(first)})`);
  const M = K.magazyn;
  const L = M.view.l;
  assert.equal(M.stock(0) + M.stock(1), M.capacity(0) + M.capacity(1), 'magazyn pełny');
  assert.ok(L[ML.przelew] >= 4, `wydania z marszu: ${L[ML.przelew]}`);
  assert.equal(L[ML.awaria], 0, 'koniec toru zajęty drugi raz');
  assert.equal(K.line.stan[LIN_STAN.starts], 1, 'linia ruszała od nowa');
  assert.equal(K.divider.view.licz[LICZ.przelot], 0);
  assert.equal(MC.S.overlap, 0); assert.equal(MC.S.aOver, 0); assert.equal(MC.S.reverse, 0); assert.ok(MC.S.pedMax < 1e-6);
});

test('kompleks/magazyn — rzut z góry: składy z suwnicami i wyrobami nie zasłaniają pieca ani linii w kadrach 1, 3, X', () => {
  const pp = [0, 0];
  const H = (y) => y - KOMPLEKS.planeY;
  const rectOf = (cam, x0, z0, x1, z1, h, Wv, Hv) => {
    let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity;
    for (const x of [x0, x1]) for (const z of [z0, z1]) { projectTop(cam, x, h, z, Wv, Hv, pp); a0 = Math.min(a0, pp[0]); a1 = Math.max(a1, pp[0]); b0 = Math.min(b0, pp[1]); b1 = Math.max(b1, pp[1]); }
    return [a0, b0, a1, b1];
  };
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  for (const key of ['1', '3', 'X']) {
    const v = VIEWS.find((q) => q.key === key);
    for (const [Wv, Hv] of [[5120, 1440], [1600, 900]]) {
      const cam = frameTop(v.top, v.roll, Wv, Hv, 0, undefined, v.vol);
      // linia: pokład hali od wschodniej krawędzi kołnierza do ściany czołowej; piec: kołnierz (+760)
      const line = rectOf(cam, KOMPLEKS.XC + NACZYNIE.flange.rOut, HALA_K.z0, HALA_K.x1, HALA_K.z1, H(HALA_K.deckY), Wv, Hv);
      const fr = NACZYNIE.flange.rOut;
      const pie = rectOf(cam, KOMPLEKS.XC - fr, KOMPLEKS.ZC - fr, KOMPLEKS.XC + fr, KOMPLEKS.ZC + fr, KOMPLEKS.LIFT, Wv, Hv);
      for (const B of [MAGAZYN.K, MAGAZYN.R]) {
        const F = bayFloor(B);
        const sw = MAGAZYN.suwnica;
        const parts = [
          rectOf(cam, F[0], F[1], F[2], F[3], H(MAGAZYN.floorY), Wv, Hv),
          // wyroby na miejscach (wierzch) i suwnice (wierzch wózka) w zasięgu jazdy
          rectOf(cam, B.cols[0] - B.hx, F[1], B.cols[B.cols.length - 1] + B.hx, F[3], H(MAGAZYN.floorY + MAGAZYN.stand + B.h), Wv, Hv),
          rectOf(cam, B.cols[0] - sw.legX, B.rails[0] - sw.legZ, B.cols[B.cols.length - 1] + sw.legX, B.rails[1] + sw.legZ, H(MAGAZYN.floorY + sw.trolleyTop), Wv, Hv)
        ];
        for (const p of parts) {
          assert.ok(!hit(p, line), `kadr ${key} ${Wv}×${Hv}: ${B.name} nad linią (${p.map((q) => q.toFixed(0))} / ${line.map((q) => q.toFixed(0))})`);
          assert.ok(!hit(p, pie), `kadr ${key} ${Wv}×${Hv}: ${B.name} nad piecem`);
        }
      }
    }
  }
});

test('kompleks/wysokości (runda 4): konwencja gry domyślnie, porównanie 1:1, nic nie wchodzi w kamerę gry przy oknach ≥ 1 080 px', async () => {
  const W = await import('../dema/ring-dzielnice/huta/kompleks/wysokosci.js');
  const { drawZ, gameHeight } = await import('../dema/ring-dzielnice/huta/kompleks/uklad.js');
  const { k7HeightToZ, K7_ABOVE_SCALE } = await import('../src/3d/haloRing/haloPortK7Layout.js');
  // kamera gry jak Core3D: przy 1080 px i zoomie 3,2 — 535 j. (liczba z `haloPortK7Layout.js`), przy 1440 px — 714 j.
  assert.ok(Math.abs(W.gameCamHeight(1080, 3.2) - 535.2) < 0.5);
  assert.ok(Math.abs(W.gameCamHeight(1440, 3.2) - 713.6) < 0.5);
  assert.ok(Math.abs(W.zoomForCamHeight(1440, W.gameCamHeight(1440, 1.7)) - 1.7) < 1e-9);
  // warianty: bez parametru konwencja gry; dawnego stanu mieszanego nie ma
  assert.equal(W.parseHeightVariant(null), 'gra');
  assert.equal(W.parseHeightVariant('demo'), 'gra');
  assert.equal(W.parseHeightVariant('gra'), 'gra');
  assert.equal(W.parseHeightVariant('1'), '1');
  assert.deepEqual([...W.HEIGHT_VARIANTS], ['gra', '1']);
  assert.equal(W.heightFactor('gra', 'k7'), 1);
  assert.ok(Math.abs(W.heightFactor('gra', 'true') - 0.42) < 1e-12);
  assert.equal(W.heightFactor('1', 'true'), 1);
  assert.ok(Math.abs(W.heightFactor('1', 'k7') * 0.42 - 1) < 1e-12);
  for (const z of [-940, -1, 0, 1, 760]) assert.ok(Math.abs(W.unmapZ(W.mapZ(z, 0.42), 0.42) - z) < 1e-9);
  // konwencja układu = konwencja budowli gry (`k7HeightToZ`), pod płaszczyzną 1:1
  assert.equal(K7_ABOVE_SCALE, 0.42);
  for (const y of [-824, 0, 116, 400, 876, 1064]) assert.ok(Math.abs(gameHeight(y) - k7HeightToZ(y)) < 1e-9, `K-7 ${y}`);
  assert.equal(drawZ(-940), -940);
  // spis: gra = × 0,42 nad płaszczyzną, porównanie = 1:1, prawdziwe wysokości wspólne
  const A = W.heightSpis('1');
  const B = W.heightSpis('gra');
  for (let i = 0; i < A.length; i++) {
    assert.ok(Math.abs(A[i].drawn - A[i].trueZ) < 1e-9, A[i].id);
    assert.ok(Math.abs(B[i].drawn - drawZ(A[i].trueZ)) < 1e-9, B[i].id);
  }
  const top = (S, id) => S.find((q) => q.id === id).drawn;
  assert.ok(Math.abs(top(B, 'kociol') - KOMPLEKS.LIFT * 0.42) < 1e-9);
  // wylot komina ≤ 400 j. sceny i wyraźnie (≥ 60 j.) ponad kotłem
  assert.ok(top(B, 'komin') <= 400 && top(B, 'komin') - top(B, 'kociol') >= 60, `komin ${top(B, 'komin')}`);
  // PRZEŚWIT: okna ≥ 1 080 px, cały zakres zoomu gry (0,035–3,2) — najwyższa bryła pod bliską płaszczyzną
  for (const H of [1080, 1200, 1440, 2160]) {
    for (let k = 0; k <= 200; k++) {
      const zoom = 0.035 * Math.pow(3.2 / 0.035, k / 200);
      const c = W.camClearance(H, zoom);
      assert.ok(c.gap > 0 && c.cut.length === 0, `okno ${H} px, zoom ${zoom.toFixed(3)}: ${JSON.stringify(c)}`);
    }
  }
  // 1 080 px przy zoomie 3,2: zapas nad wylotem komina ok. 37 j.
  assert.ok(W.camClearance(1080, 3.2).gap > 30);
  // 900 px: tnie tylko wylot komina (kamera dokładnie nad nim) od zoomu ok. 2,87; kocioł nigdy
  const c9 = W.camClearance(900, 3.2);
  assert.deepEqual(c9.cut, ['komin']);
  const zl = W.zoomLimitFor(900, top(B, 'komin'));
  assert.ok(zl > 2.8 && zl < 2.95, `zoom graniczny komina przy 900 px ${zl}`);
  assert.ok(W.camClearance(900, zl - 1e-3).cut.length === 0);
  assert.ok(W.zoomLimitFor(900, top(B, 'kociol')) > 3.2);
  // porównanie 1:1: kocioł nad kamerą przy największym zbliżeniu (1 440 px) — dlatego nie jest stanem domyślnym
  assert.ok(top(A, 'kociol') > W.gameCamHeight(1440, 3.2));
  // rzut: nad kamerą — poza kadrem, pod bliską — ucięty
  assert.equal(W.projectGame(1440, 3.2, 100, 760).behind, true);
  assert.equal(W.projectGame(900, 3.2, 100, 400).clipped, true);
  assert.equal(W.projectGame(1440, 1, 100, 0).m, 1);
  // ustawienia trybu „kamera gry”: zoomy gry, cele w obrysie kompleksu
  for (const g of W.GAME_CAM_PRESETS) {
    assert.ok([3.2, 1, 0.035].includes(g.zoom));
    assert.ok(g.x >= OBRYS[0] && g.x <= OBRYS[2] && g.z >= OBRYS[1] && g.z <= OBRYS[3], g.target);
  }
});

test('kompleks/kolizje (runda 3, etap 2): bryły kolizji w płaszczyźnie lotu obejmują każdą bryłę obrazu w pasie lotu i nad nim', async () => {
  const { PB_STRIDE } = await import('../src/3d/portBuildings/portBuildingScene.js');
  const { buildMeltDeckScene } = await import('../dema/ring-dzielnice/huta/wytop/scena.js');
  const { buildChimneyScene } = await import('../dema/ring-dzielnice/huta/kompleks/kominBryly.js');
  const { PAS_LOTU, complexSolids, convexHull, inConvex, vesselOutline } = await import('../dema/ring-dzielnice/huta/kompleks/kolizje.js');
  const solids = complexSolids();
  // wielokąty wypukłe (kontrakt dzielnic), otoczka bez zbędnych wierzchołków
  for (const s of solids) {
    assert.equal(convexHull(s.points).length, s.points.length, `${s.id}: wielokąt niewypukły`);
    assert.ok(s.points.every((p) => p.every(Number.isFinite)), s.id);
  }
  const inside = (x, z) => solids.some((s) => inConvex(s.points, x, z, 2));
  // obraz zestawu portowego: instancja z wysokością w pasie lotu (K-7) — narożniki bryły (okrąg walca stojącego) w wielokątach
  const k7true = (z) => z + KOMPLEKS.planeY;
  const k7game = (z) => (z > 0 ? KOMPLEKS.planeY + z / 0.42 : z + KOMPLEKS.planeY);
  const rot = (q, v) => {
    const [x, y, z, w] = q; const [vx, vy, vz] = v;
    const ix = w * vx + y * vz - z * vy; const iy = w * vy + z * vx - x * vz; const iz = w * vz + x * vy - y * vx; const iw = -x * vx - y * vy - z * vz;
    return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
  };
  const check = (name, scene, toK7, { off = [0, 0, 0], all = false } = {}) => {
    let tot = 0;
    const bad = [];
    for (const set of ['bg', 'roof']) for (const [kind, arr] of Object.entries(scene.sets[set] || {})) {
      for (let i = 0; i < arr.length; i += PB_STRIDE) {
        const cx = arr[i] + off[0]; const cy = arr[i + 1] + off[1]; const cz = arr[i + 2] + off[2]; const vs = arr[i + 3];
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
        if (!all && (toK7(y1) < PAS_LOTU.y0 || toK7(y0) > PAS_LOTU.y1)) continue;
        tot++;
        if (!pts.every(([x, z]) => inside(x, z))) bad.push([kind, Math.round(cx), Math.round(cz), Math.round(toK7(y0)), Math.round(toK7(y1))]);
      }
    }
    assert.equal(bad.length, 0, `${name}: ${bad.length} z ${tot} brył obrazu w pasie lotu poza kolizją: ${JSON.stringify(bad.slice(0, 4))}`);
    return tot;
  };
  const n = [
    check('zasiek i nabrzeże', buildOreYardScene(geo, style, { galeria: false, nearZ: STANOWISKO.z0 }), k7game),
    check('pirs', buildOrePierScene(geo), k7game),
    check('odkurzacz', buildOreVacScene(geo), k7game),
    // (runda 4) szew, magazyn i komin w konwencji gry (porównanie 1:1 — `trueHeights`)
    check('szew', buildComplexSeamScene(geo, style, {}), k7game),
    check('magazyn', buildWarehouseScene(style), k7game),
    check('komin', buildChimneyScene(style), k7game),
    check('szew 1:1', buildComplexSeamScene(geo, style, { trueHeights: true }), k7true),
    check('komin 1:1', buildChimneyScene(style, { trueHeights: true }), k7true),
    // pokład wytopu (pomost kotła): cały — nad płaszczyzną rysuje się warstwą BG (statek nad nim wyszedłby na wierzch)
    check('pomost kotła', buildMeltDeckScene(style), (z) => k7game(z) + KOMPLEKS.LIFT, { off: [KOMPLEKS.XC, 0, KOMPLEKS.ZC], all: true })
  ];
  assert.ok(n[0] > 100 && n[3] > 100 && n[4] > 10 && n[5] >= 2 && n[8] > 50 && n[6] > 100 && n[7] >= 2, JSON.stringify(n));
  // obraz otoczenia elementu formowania (naczynie, podpory, rura żużla, zatoka, hala, linia): każdy wierzchołek w pasie lotu
  // i nad nim — w wielokątach (układ komory → kompleks; wysokość komory → K-7)
  const B = new Budowniczy(400000);
  buildFormingStatic(B, { bayInlet: true, exitOpen: true });
  let inBand = 0;
  let out = 0;
  for (let i = 0; i < B.n; i++) {
    const k7 = chamberYToK7(B.pos[i * 3 + 1]);
    if (k7 < PAS_LOTU.y0) continue;
    if (k7 <= PAS_LOTU.y1) inBand++;
    if (!inside(B.pos[i * 3] + KOMPLEKS.XC, B.pos[i * 3 + 2] + KOMPLEKS.ZC)) out++;
  }
  assert.ok(inBand > 5000, `wierzchołków naczynia w pasie lotu: ${inBand}`);
  assert.equal(out, 0, `${out} wierzchołków otoczenia nad pasem lotu poza kolizją`);
  // kocioł: największy promień w pasie lotu i nad nim to kołnierz / pierścień podpór; nogi przy płaszczyźnie gry w środku
  const V = vesselOutline();
  assert.ok(V.r >= NACZYNIE.flange.rOut && V.r >= NACZYNIE.ring.r1);
  for (let k = 0; k < 4; k++) {
    const [x, z] = legAt(k, NACZYNIE.ring.y - 80);
    assert.ok(inside(x + KOMPLEKS.XC, z + KOMPLEKS.ZC), `noga ${k} przy płaszczyźnie gry poza kolizją`);
  }
  // magazyny: obwiednia suwnic (jak kadry `widoki.js`) i posadzka w bryle składu; komin w swojej bryle
  for (const Bk of [MAGAZYN.K, MAGAZYN.R]) {
    const F = bayFloor(Bk);
    for (const [x, z] of [[F[0], F[1]], [F[2], F[3]], [Bk.cols[0] - 124, Bk.rails[0] - 38], [Bk.cols[Bk.cols.length - 1] + 124, Bk.rails[1] + 38]]) assert.ok(inside(x, z), `skład ${Bk.id}: (${x}, ${z}) poza kolizją`);
  }
  // pole statku rudy (z luzem 30 j.) poza bryłami: pirs i stanowisko nie wchodzą w burtę ani w dziób
  const sh = geo.ship;
  for (const [x, z] of [[sh.x - sh.width / 2 - 30, sh.z], [sh.x + sh.width / 2 + 30, sh.z], [sh.x, sh.z - sh.length / 2 - 30]]) assert.ok(!solids.some((q) => inConvex(q.points, x, z, 0)), `pole statku rudy w kolizji (${x}, ${z})`);
});
