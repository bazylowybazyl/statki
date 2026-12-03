// HUTA — KOMPLEKS, RUNDA 2, ETAP 2: BRYŁY STAŁE MAGAZYNU WYROBÓW (dane instancji zestawu budowli portowych, bez three;
// makieta — wygląd przyjdzie po złączeniu, raz, na ostatecznym układzie).
//
// Dwa składy (`uklad.js` MAGAZYN): K — kasety (na wschód od hali), R — kręgi (na południe od hali). Każdy: POSADZKA na
// poziomie stanowiska rudy (K-7 18) z otworami SZYBÓW podnośników i (K) SZCZELINĄ nad torem po pokładzie (przesuw kaset
// z końca toru WYJAZD do bufora widać z góry), SŁUPY podbudowy do pokładu (obwód co ≤ 480 j. i linie między rzędami),
// SZYNY suwnic bramowych wzdłuż x, OBRYSY MIEJSC na posadzce, prowadnice szybów (słupy narożne od pokładu ponad posadzkę),
// szyny pola przesuwów na pokładzie, STANOWISKA WYDAWANIA (pasy, lampy), OSŁONA POLA (argon) nad składowiskiem: listwy
// emiterów na obwodzie — bez dachu (zapas widać z góry), napisy. Bryły ruchome (suwnice, platformy podnośników, ramy kaset)
// i wyroby rysuje `magazynObraz.js` partiami elementów. Wysokości w konwencji gry (runda 4) — jak szew i komin. Dane do testów
// (`rig`): płyty, słupy, otwory, szyny.
import { PB_FX, PB_MAT, newScene, sceneOf, xzTools } from '../../kit/sceny.js';
import { HALA_K, MAGAZYN, POKLAD, PRZETOP_K, gameHeight, sceneHeight } from './uklad.js';
import { trueHeights } from './szew.js';

const M = PB_MAT;
const DECK = HALA_K.deckY;
const FLOOR = MAGAZYN.floorY;
const SLAB = 30;

/** Otwory posadzki składu [x0, z0, x1, z1] (w obrysie posadzki): szyby podnośników (i szczelina toru kaset). */
export function bayOpenings(B) {
  const mx = 25;
  const out = [];
  for (const [c, r] of B.lifts) out.push([B.cols[c] - B.hx - mx, B.rows[r] - B.hz - mx, B.cols[c] + B.hx + mx, B.rows[r] + B.hz + mx]);
  // (runda 2, etap 4) szyby stołów wydawania (klapy zawiasowe na długich krawędziach — `issueShaft`)
  for (let h = 0; h < B.issue.length; h++) out.push(issueShaft(B, h));
  if (B.track >= 0) {
    // szczelina toru pod posadzką: od końca toru (t0) do najdalszego podnośnika — (bateria pieców) tor może wchodzić
    // od wschodu (t0 za podnośnikami): szczelina od najbliższego podnośnika do t0 (przycięta do posadzki niżej)
    const [tx, tz] = B.t0[0];
    const lx = B.lifts.map(([c]) => B.cols[c]);
    if (tx <= Math.min(...lx)) out.push([tx - B.hx - mx, tz - B.hz - mx, Math.max(...lx) + B.hx + mx, tz + B.hz + mx]);
    else out.push([Math.min(...lx) - B.hx - mx, tz - B.hz - mx, Math.max(tx, ...lx) + B.hx + mx, tz + B.hz + mx]);
  }
  const F = bayFloor(B);
  return out.map((h) => [Math.max(h[0], F[0]), Math.max(h[1], F[1]), Math.min(h[2], F[2]), Math.min(h[3], F[3])]);
}
/** Obrys posadzki składu [x0, z0, x1, z1]. */
export const bayFloor = (B) => [B.x0, B.rails[0] - 17, B.x1, B.rails[1] + 17];
/**
 * (runda 2, etap 4) SZYB STOŁU WYDAWANIA połowy h [x0, z0, x1, z1]: otwór o 25 j. szerszy od wyrobu z każdej strony;
 * klapy zawiasowe leżą na długich krawędziach (kaseta: wzdłuż x, zawiasy na z0 / z1; krąg: tak samo) — każda zamyka
 * połowę otworu w z.
 */
export function issueShaft(B, h) {
  const [c, r] = B.issue[h];
  const m = 25;
  return [B.cols[c] - B.hx - m, B.rows[r] - B.hz - m, B.cols[c] + B.hx + m, B.rows[r] + B.hz + m];
}

/** Prostokąty posadzki bez otworów (rozkład na pasy w z, w każdym pasie odcinki w x). */
function slabPieces(B) {
  const F = bayFloor(B);
  const holes = bayOpenings(B);
  const zs = [F[1], F[3]];
  for (const h of holes) zs.push(Math.max(F[1], h[1]), Math.min(F[3], h[3]));
  const Z = [...new Set(zs)].sort((a, b) => a - b);
  const pieces = [];
  for (let i = 0; i + 1 < Z.length; i++) {
    const z0 = Z[i];
    const z1 = Z[i + 1];
    if (z1 - z0 < 0.5) continue;
    const cut = holes.filter((h) => h[1] < z1 - 1e-6 && h[3] > z0 + 1e-6).map((h) => [h[0], h[2]]).sort((a, b) => a[0] - b[0]);
    let x = F[0];
    for (const [a, b] of cut) { if (a > x + 0.5) pieces.push([x, z0, a, z1]); x = Math.max(x, b); }
    if (F[2] > x + 0.5) pieces.push([x, z0, F[2], z1]);
  }
  return pieces;
}

/**
 * Bryły stałe magazynu (jedna budowla zestawu portowego w układzie kompleksu).
 * (bateria pieców; domyślnie jeden kocioł — te same instancje co dotąd) `opts.bays` — składy { K, R } (jak `MAGAZYN.K / R`),
 * `opts.decks` — płyty pokładu pod słupami składu { K: [[x0, z0, x1, z1], …], R: … }, `opts.trackK` — łamana toru kasety od
 * końca WYJAZD do wejścia pod posadzkę ([x, z], …), `opts.cranes` — suwnice bramowe stałymi bryłami w pozycji
 * spoczynkowej (podgląd układu bez symulacji; na żywo rysuje je `magazynObraz.js`).
 */
export function buildWarehouseScene(style, opts = {}) {
  const { f, plates, labels, lamps } = newScene();
  // (runda 4) domyślnie konwencja gry (× 0,42 nad płaszczyzną), `opts.trueHeights` — porównanie 1:1
  if (opts.trueHeights) trueHeights(f);
  const Q = xzTools(f, plates, labels);
  const rig = { slabs: [], columns: [], openings: [], rails: [], guides: [] };
  const top = FLOOR;
  const hz = opts.trueHeights ? sceneHeight : gameHeight;
  const addLamp = (x, z, y, kind = 1) => { if (lamps.length < 8) lamps.push([x, hz(y), z, kind]); };
  const BK = opts.bays ? opts.bays.K : MAGAZYN.K;
  const BR = opts.bays ? opts.bays.R : MAGAZYN.R;
  for (const B of [BK, BR]) {
    const F = bayFloor(B);
    const holes = bayOpenings(B);
    rig.openings.push(...holes.map((h) => ({ bay: B.id, r: h })));
    // --- POSADZKA (płyty z otworami) i krawędzie otworów
    for (const r of slabPieces(B)) {
      Q.plate([[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], top - SLAB, SLAB, M.floor);
      rig.slabs.push({ bay: B.id, r });
    }
    for (const h of holes) {
      for (const [a, b] of [[[h[0], h[1]], [h[2], h[1]]], [[h[0], h[3]], [h[2], h[3]]], [[h[0], h[1]], [h[0], h[3]]], [[h[2], h[1]], [h[2], h[3]]]]) Q.seg(a, b, top + 3, 6, 10, M.yellow);
    }
    // --- SŁUPY PODBUDOWY: obwód (co ≤ 480 j.) — poza szybami i torami na pokładzie
    // (runda 2, etap 4) stopa słupa tylko na płycie składu (`magazyn-K`, `magazyn-K2`, `magazyn-R`) — nad tunelem przetopu
    // (skład K sięga wierszem +2 nad jego płytę) słupów nie ma, posadzka opiera się o słupy po obu stronach tunelu
    const decks = opts.decks ? opts.decks[B.id] : POKLAD.pieces.filter((p) => p.id.startsWith(`magazyn-${B.id}`)).map((p) => p.r);
    const footOn = (x, z) => decks.some((r) => x - 45 >= r[0] - 1e-6 && x + 45 <= r[2] + 1e-6 && z - 45 >= r[1] - 1e-6 && z + 45 <= r[3] + 1e-6);
    const col = (x, z, w = 50, foot = 90, gap = 40) => {
      if (holes.some((h) => x > h[0] - gap && x < h[2] + gap && z > h[1] - gap && z < h[3] + gap)) return false;
      if (!footOn(x, z)) return false;
      Q.box([x, z], (DECK + top - SLAB) / 2, w, top - SLAB - DECK, w, M.steel);
      Q.box([x, z], DECK + 6, foot, 12, foot, M.dark);
      rig.columns.push({ bay: B.id, x, z, w, foot, y0: DECK, y1: top - SLAB });
      return true;
    };
    // (runda 2, etap 4) przy krawędzi, gdzie szyb sięga blisko lica posadzki (stanowiska wydawania, podnośnik W), słup
    // smukły (36 j.) w pasie między szybem a licem
    const edgeCol = (x, zIn, zEdge) => col(x, zIn) || col(x, zEdge, 36, 70, 4);
    const nx = Math.ceil((F[2] - F[0] - 100) / 480);
    for (let k = 0; k <= nx; k++) { const x = F[0] + 50 + (F[2] - F[0] - 100) * k / nx; edgeCol(x, F[1] + 50, F[1] + 22); edgeCol(x, F[3] - 50, F[3] - 22); }
    // słup przy wschodnim końcu płyty przetopu (pierwszy poza nią na krawędzi +z)
    if (!opts.bays && B.id === 'K' && F[3] > PRZETOP_K.apron[1]) col(PRZETOP_K.apron[2] + 50, F[3] - 50);
    // --- SZYNY SUWNIC (wzdłuż x) i odboje na końcach
    for (const z of B.rails) {
      Q.seg([F[0] + 10, z], [F[2] - 10, z], top + 4, 8, 16, M.rail);
      Q.seg([F[0] + 10, z - 12], [F[2] - 10, z - 12], top + 2, 4, 4, M.yellow);
      for (const x of [F[0] + 16, F[2] - 16]) Q.box([x, z], top + 14, 24, 28, 40, M.red);
      rig.rails.push({ bay: B.id, z, x0: F[0] + 10, x1: F[2] - 10 });
    }
    // --- OBRYSY MIEJSC (ciemne pola ze stalowymi podkładkami pola) i stanowiska wydawania
    const outline = (x, z, hx, hz, mat, w = 5) => {
      Q.seg([x - hx, z - hz], [x + hx, z - hz], top + 1.5, 3, w, mat);
      Q.seg([x - hx, z + hz], [x + hx, z + hz], top + 1.5, 3, w, mat);
      Q.seg([x - hx, z - hz], [x - hx, z + hz], top + 1.5, 3, w, mat);
      Q.seg([x + hx, z - hz], [x + hx, z + hz], top + 1.5, 3, w, mat);
    };
    const places = B.place.flat();
    // podkładki pola (wyrób stoi `stand` j. nad posadzką): kaseta — dwie belki pod końcami ramy, krąg — krzyż (siodło)
    const bearers = (x, z) => {
      const hs = MAGAZYN.stand;
      if (B.typ === 0) for (const dx of [-B.hx + 40, B.hx - 40]) Q.box([x + dx, z], top + hs / 2, 30, hs, 2 * B.hz - 10, M.rail);
      else { Q.box([x, z], top + hs / 2, 2 * B.hx - 50, hs, 22, M.rail); Q.box([x, z], top + hs / 2, 22, hs, 2 * B.hz - 50, M.rail); }
    };
    for (const [c, r] of places) {
      const x = B.cols[c];
      const z = B.rows[r];
      outline(x, z, B.hx + 12, B.hz + 12, M.rail);
      bearers(x, z);
    }
    for (const [c, r] of B.issue) {
      const x = B.cols[c];
      const z = B.rows[r];
      // (runda 2, etap 4) stanowisko to szyb stołu wydawania: obwódka i belki zawiasów klap na długich krawędziach
      // (podkładki pola jadą ze stołem — `magazynObraz.js`)
      outline(x, z, B.hx + 36, B.hz + 36, M.yellow, 10);
      for (const sz of [-1, 1]) Q.seg([x - B.hx - 25, z + sz * (B.hz + 31)], [x + B.hx + 25, z + sz * (B.hz + 31)], top + 4, 8, 10, M.rail);
      const side = z < (B.rails[0] + B.rails[1]) / 2 ? -1 : 1;
      Q.lamp([x - B.hx - 10, z + side * (B.hz + 32)], top + 10, 14, M.green, 1.2, PB_FX.blink, 0.1, 0.6);
      Q.lamp([x + B.hx + 10, z + side * (B.hz + 32)], top + 10, 14, M.green, 1.2, PB_FX.blink, 0.6, 0.6);
      addLamp(x, z, top + 260, 2);
    }
    // --- PROWADNICE SZYBÓW: słupy narożne od pokładu do 60 j. nad posadzkę, poprzeczki u góry
    for (const [c, r] of B.lifts) {
      const x = B.cols[c];
      const z = B.rows[r];
      const hx = B.hx + 18;
      const hz = B.hz + 18;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        Q.box([x + sx * hx, z + sz * hz], (DECK + top + 60) / 2, 16, top + 60 - DECK, 16, M.yellow);
        rig.guides.push({ bay: B.id, x: x + sx * hx, z: z + sz * hz, y0: DECK, y1: top + 60 });
      }
      for (const sz of [-1, 1]) Q.seg([x - hx, z + sz * hz], [x + hx, z + sz * hz], top + 60, 8, 8, M.yellow);
    }
    // --- OSŁONA POLA (argon): listwy emiterów na obwodzie posadzki (bez dachu)
    const n = Math.round((F[2] - F[0]) / 320);
    for (let k = 0; k < n; k++) {
      const x = F[0] + (F[2] - F[0]) * (k + 0.5) / n;
      for (const z of [F[1] + 6, F[3] - 6]) Q.lamp([x, z], top + 6, 10, M.cyan, 1.05, PB_FX.steady);
    }
    for (const x of [F[0] + 6, F[2] - 6]) for (let z = F[1] + 160; z < F[3] - 80; z += 320) Q.lamp([x, z], top + 6, 10, M.cyan, 1.05, PB_FX.steady);
    // krawędzie posadzki
    for (const [a, b] of [[[F[0], F[1] + 3], [F[2], F[1] + 3]], [[F[0], F[3] - 3], [F[2], F[3] - 3]], [[F[0] + 3, F[1]], [F[0] + 3, F[3]]], [[F[2] - 3, F[1]], [F[2] - 3, F[3]]]]) Q.seg(a, b, top + 2, 4, 6, M.yellow);
    addLamp((F[0] + F[2]) / 2, (F[1] + F[3]) / 2, top + 400, 1);
    if (opts.cranes) cranesAtRest(Q, B, F, top, rig);
  }
  // --- TORY NA POKŁADZIE: przesuw kaset (koniec toru WYJAZD → bufor → podnośniki A / B), przesuwy kręgów (sanie → podnośnik)
  {
    const B = BK;
    const [tx, z] = B.t0[0];
    // (bateria) tor wchodzi pod posadzkę od wschodu: od najbliższego podnośnika do węzła wejścia
    const lx = B.lifts.map(([c]) => B.cols[c]);
    const east = tx > Math.min(...lx);
    const x0 = east ? Math.min(...lx) - B.hx : tx - B.hx;
    const x1 = east ? tx + B.hx : Math.max(...lx) + B.hx;
    for (const dz of [-B.hz + 20, B.hz - 20]) {
      Q.seg([x0, z + dz], [x1, z + dz], B.deckY - 4, 8, 14, M.steel);
      f.fx(0.9, PB_FX.steady); Q.seg([x0 + 20, z + dz], [x1 - 20, z + dz], B.deckY + 0.6, 1.2, 3, M.cyan); f.nofx();
    }
    for (const [c, r] of B.lifts) {
      const x = B.cols[c];
      for (const dx of [-B.hx + 60, B.hx - 60]) Q.seg([x + dx, z], [x + dx, B.rows[r]], B.deckY - 4, 8, 14, M.steel);
    }
    Q.box([(x0 + x1) / 2, z], (DECK + B.deckY - 8) / 2, x1 - x0, B.deckY - 8 - DECK, 30, M.dark);
    // (bateria) nowy odcinek przesuwu po pokładzie: od końca toru WYJAZD do węzła wejścia pod posadzkę (łamana)
    if (opts.trackK) {
      const P = opts.trackK;
      for (let k = 0; k + 1 < P.length; k++) {
        const a = P[k]; const b = P[k + 1];
        const along = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
        // szyny pod krawędziami kasety (wzdłuż przesuwu w x — pod końcami w z; w z — pod końcami ramy w x)
        const offs = along ? [-B.hz + 20, B.hz - 20] : [-B.hx + 60, B.hx - 60];
        for (const o of offs) {
          const A = along ? [a[0], a[1] + o] : [a[0] + o, a[1]];
          const C = along ? [b[0], b[1] + o] : [b[0] + o, b[1]];
          Q.seg(A, C, B.deckY - 4, 8, 14, M.steel);
          f.fx(0.9, PB_FX.steady); Q.seg(A, C, B.deckY + 0.6, 1.2, 3, M.cyan); f.nofx();
        }
        Q.seg(a, b, (DECK + B.deckY - 8) / 2, B.deckY - 8 - DECK, along ? 30 : 30, M.dark);
        rig.track = rig.track || [];
        rig.track.push({ a, b });
      }
    }
  }
  {
    const B = BR;
    for (const [c, r] of B.lifts) {
      const x = B.cols[c];
      for (const dx of [-90, 90]) {
        Q.seg([x + dx, B.t0z - 150], [x + dx, B.rows[r]], B.deckY - 4, 8, 16, M.steel);
        f.fx(0.9, PB_FX.steady); Q.seg([x + dx, B.t0z - 140], [x + dx, B.rows[r] - 20], B.deckY + 0.6, 1.2, 3, M.cyan); f.nofx();
      }
      // stół końca toru sań (krąg stoi na nim po zjeździe z sań)
      Q.box([x, B.t0z], (DECK + B.deckY - 8) / 2, 200, B.deckY - 8 - DECK, 200, M.steel);
    }
  }
  // napisy
  {
    const K = BK;
    const FK = bayFloor(K);
    Q.label('MAGAZYN WYROBÓW · SKŁAD KASET · OSŁONA AR', [K.cols[4] - 40, FK[3] - 34], 760, 40, style.labels.berthLead, '', top + 3, 'bg');
    Q.label('WYDAWANIE K', [K.cols[2], FK[1] - 0 + 26], 300, 30, style.labels.berthLead, '', top + 3, 'bg');
    const R = BR;
    const FR = bayFloor(R);
    Q.label('SKŁAD KRĘGÓW · OSŁONA AR', [(R.cols[0] + R.cols[1]) / 2, FR[3] - 24], 680, 30, style.labels.berthLead, '', top + 3, 'bg');
    Q.label('WYDAWANIE R', [(R.cols[2] + R.cols[3]) / 2, FR[3] - 24], 300, 26, style.labels.berthLead, '', top + 3, 'bg');
  }
  // (bateria, etap 7b) dodatki układu (strefy metali, kosz złomu) w tej samej budowli — `opts.extra({ Q, f, rig, top, … })`
  if (opts.extra) opts.extra({ Q, f, plates, labels, lamps, rig, top, addLamp });
  return sceneOf(f, plates, labels, lamps, rig);
}

/**
 * (bateria pieców — podgląd układu) SUWNICE BRAMOWE w pozycji spoczynkowej jako bryły stałe: na składzie dwie, każda nad
 * skrajną kolumną swojej połowy (W — zachodnią, E — wschodnią); most (dwa dźwigary na `girder0…girder1` nad posadzką,
 * ±`girderX` od osi), nogi z wózkami jezdnymi na szynach, wózek z głowicą pola w połowie rozpiętości. Wymiary z
 * `MAGAZYN.suwnica` — te same, z których kadry liczą obwiednię suwnic.
 */
function cranesAtRest(Q, B, F, top, rig) {
  const S = MAGAZYN.suwnica;
  const zc = (B.rails[0] + B.rails[1]) / 2;
  const span = B.rails[1] - B.rails[0];
  rig.cranes = rig.cranes || [];
  for (const half of [B.W, B.E]) {
    const x = B.cols[half === B.W ? half[0] : half[half.length - 1]];
    for (const sx of [-1, 1]) {
      Q.box([x + sx * S.girderX, zc], top + (S.girder0 + S.girder1) / 2, S.girderW, S.girder1 - S.girder0, span + 68, M.yellow);
    }
    for (const z of B.rails) {
      Q.box([x, z], top + S.girder0 / 2 + 6, S.legX * 2 - 120, S.girder0 - 12, S.legZ, M.yellow);
      Q.box([x, z], top + 18, S.legX * 2, 28, S.legZ + 12, M.dark);
      for (const sx of [-1, 1]) Q.box([x + sx * (S.legX - 20), z], top + S.girder0 / 2, 24, S.girder0, S.legZ, M.steel);
    }
    Q.box([x, zc], top + (S.girder1 + S.trolleyTop) / 2, S.trolleyX * 2, S.trolleyTop - S.girder1, S.trolleyZ * 2, M.steel);
    Q.box([x, zc], top + S.girder1 - 40, S.trolleyX * 1.4, S.head, S.trolleyZ * 1.4, M.dark);
    Q.lamp([x, zc], top + S.trolleyTop + 4, 10, M.red, 1.2, PB_FX.blink, 0.4, 0.6);
    rig.cranes.push({ bay: B.id, x, z0: B.rails[0], z1: B.rails[1], top: top + S.trolleyTop });
  }
}
