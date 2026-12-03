// HUTA — KOMPLEKS: BRYŁY SZWU (dane instancji zestawu budowli portowych, bez three; makieta — wygląd przyjdzie po
// złączeniu, raz, na ostatecznym układzie).
//
// ETAP 4 — OTWARTY POKŁAD (uwaga użytkownika: „zatopili piec — stoi jak w basenie”; `.tmp/huta/kompleks/SPEC.md` § 5).
// Płyty placu, ścian wokół hali, rowu taśmy, tuneli i szybów nie ma: podstawą zakładu jest otwarty pokład na poziomie
// pokładu hali (K-7 −1 584), piec stoi na nogach nad nim i widać go z każdej strony. Szew to to, czego nie ma żaden
// element, a bez czego całość wisiałaby w powietrzu albo miała dziury:
//   • PŁYTY POKŁADU poza płytą hali (`POKLAD.pieces`): pod stanowiskiem rudy, pod pirsem, pas pod estakadą, place odbioru;
//   • PODBUDOWA STANOWISKA RUDY: słupy od spodu korpusów stanowiska (K-7 −230) do pokładu na obwodzie siatki 5 × 4
//     (etap 7: wnętrze puste), rygle obwodowe na dwóch poziomach, stężenia krzyżowe na ścianach zachodniej i północnej;
//     PALE PIRSU co ok. 450 j. z ryglami i stężeniami;
//   • ESTAKADA TAŚMY RUDY: dźwigar kratowy pod taśmą (pasy górne i dolne, słupki, krzyżulce, poprzeczki) od lica
//     stanowiska do ściany czołowej skrzyni zatoki, kozły (dwie nogi rozstawione do ±100 j., rygle co ok. 300 j.,
//     krzyżulce, stopy) co ≤ 240 j. po torze, stężenia podłużne między kozłami; podstawka taśmy na licu stanowiska;
//   • OKAP PRZESYPU nad końcem taśmy rudy i ogonem taśmy komory (w zatoce pod pomostem) z belkami podwieszenia do ścian
//     skrzyni zatoki — przeskok ziarna z bębna rudy na taśmę komory (D-19) jest pod nim;
//   • PLACE ODBIORU wyrobów za bramami WYJAZD (krawędzie, napisy, lampy) i słupki tuneli kaset i przetopu (tunele z
//     elementu dzielenia wystają za płytę hali na wysokości toru wyjazdu i pasa).
// Dane do testów (`rig`): płyty, słupy, pale, kozły, dźwigar z podporami, belki podwieszenia okapu, słupki tunelu.
//
// RUNDA 2 (poziomy, SPEC § 7): płaszczyzna gry na pierścieniu podpór naczynia — pokład 940 j. pod nią, taśma rudy
// wznosi się estakadą do wlotu zatoki 434 j. (1:1) nad nią. RUNDA 4: bryły szwu rysują się w konwencji gry (× 0,42 nad
// płaszczyzną) — tak samo jak komora i linia (hak wierzchołków) i taśma rudy, więc styk z zatoką komory się nie rozjeżdża;
// `trueHeights` zostaje dla porównania `?wysokosc=1`.
import { PB_FX, PB_MAT, newScene, sceneOf, xzTools } from '../../kit/sceny.js';
import { CONVEYOR_FRAME, conveyorSection } from '../../kit/tasmociag.js';
import { HALA_K, KOMPLEKS, ODBIOR, POKLAD, PRZESYP, PRZETOP_K, STANOWISKO, gameHeight, sceneHeight } from './uklad.js';
import { KOMORA } from '../wytop/geometria.js';

const M = PB_MAT;
const KEEL = KOMPLEKS.keelY;
const FLOOR = KOMPLEKS.floorY;
const DECK = POKLAD.y;

/**
 * Rejestrator zestawu (`PortRecorder` z `newScene`) w wysokościach 1:1 nad płaszczyzną gry: wysokość rysunku = y − 116
 * zamiast `k7HeightToZ` (× 0,42 nad płaszczyzną). Pod płaszczyzną to ta sama liczba. Płyty i napisy idą przez
 * `k7HeightToZ` modułu zestawu — w szwie i kominie leżą tylko na pokładzie (pod płaszczyzną), więc się nie różnią.
 * AGENT: nadpisuje pola obiektu rejestratora (`_range`, `_y`, `_vs` — `src/3d/portBuildings/portBuildingScene.js`);
 * zmiana tych nazw w zestawie gry wymaga poprawki tutaj (test `kompleks/otwarty pokład` sprawdza wysokości estakady).
 */
export function trueHeights(f) {
  f._range = (y, h) => [sceneHeight(y), Math.max(0.5, h)];
  f._y = (y) => sceneHeight(y);
  f._vs = () => 1;
  return f;
}

/** Wielokąt prostokąta [x0, z0, x1, z1]. */
export const rectPoly = (r) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];

/**
 * ESTAKADA (`geo` — geometria stanowiska z `tail`): dźwigar od lica stanowiska (`s0`, z = `STANOWISKO.z0`) do ściany
 * czołowej skrzyni zatoki (`s1`, x = `HALA_K.x0`), kozły w `bents` (s), podpory dźwigara `supports` (s0, kozły, s1),
 * wymiary przekroju. Najdłuższe przęsło ≤ `SPAN` j. po torze.
 */
export const ESTAKADA = Object.freeze({ span: 240, depth: 44, panel: 64, footOff: 100, legW: 16, tieStep: 300 });
/**
 * `lim` (bateria pieców; domyślnie jeden kocioł): `z0` — lico platformy stanowiska (z), `x1` — ściana czołowa skrzyni
 * zatoki W UKŁADZIE STANOWISKA (x od osi toru).
 */
export function trestleLayout(geo, lim = null) {
  const tr = geo.belt.track;
  const SEC = conveyorSection(geo.belt.width / 2);
  const p = [0, 0, 0];
  const Z0 = lim ? lim.z0 : STANOWISKO.z0;
  const X1 = lim ? lim.x1 : HALA_K.x0;
  // s0: taśma (noga −z) mija lico stanowiska; s1: oś taśmy (noga +x) dochodzi do ściany czołowej skrzyni zatoki
  let s0 = geo.belt.wallGate.s;
  for (; s0 < tr.length; s0 += 0.25) { tr.point(s0, 0, 0, p); if (p[2] <= Z0) break; }
  let s1 = s0;
  for (; s1 < tr.length; s1 += 0.25) { tr.point(s1, 0, 0, p); if (p[0] >= X1 - 1) break; }
  const n = Math.ceil((s1 - s0) / ESTAKADA.span);
  const bents = [];
  for (let k = 1; k < n; k++) bents.push(s0 + (s1 - s0) * k / n);
  const lat = SEC.outer + 4;                       // pasy dźwigara przy obrysie taśmy
  const top = SEC.bottom - 2;                      // pas górny tuż pod spodem ramy taśmy
  return { s0, s1, bents, supports: [s0, ...bents, s1], lat, top, bottom: top - ESTAKADA.depth, sec: SEC };
}

/** Słupy podbudowy stanowiska [x, z] i pale pirsu [x, z] (stopy na pokładzie, głowice pod spodem korpusów). */
export const PODBUDOWA = Object.freeze({
  xs: Object.freeze([-930, -465, 0, 465, 930]),
  zs: Object.freeze([10020, 10480, 10940, 11380]),
  col: 70, foot: 120,
  pierX: 480, pierZs: Object.freeze([11650, 12100, 12550, 13000, 13400]), pile: 60, pileFoot: 100,
  // rygle na 1/3 i 2/3 wysokości słupów (runda 2: słupy 594 j. — od spodu korpusów K-7 −230 do pokładu −824)
  ties: Object.freeze([Math.round(KEEL + (DECK - KEEL) / 3), Math.round(KEEL + 2 * (DECK - KEEL) / 3)])
});


/**
 * Bryły szwu kompleksu (jedna budowla zestawu portowego w układzie stanowiska rudy). `opts.plac` — (etap 7) place
 * odbioru ze stołami (A/B `?magazyn=0`; domyślnie magazyn wyrobów).
 * (bateria pieców) Treść budują pomocnicy z układem jako parametrem (`seamContext`, `seamPlates`, `seamStation`,
 * `seamTrestle`, `seamHood`, `seamTunnelPosts`) — dla jednego kotła wywołania i kolejność jak dotąd (te same instancje).
 */
export function buildComplexSeamScene(geo, style, opts = {}) {
  const C = seamContext(opts);
  const { Q, f, rig, DECKY } = C;

  // --- PŁYTY POKŁADU (wierzch na poziomie pokładu hali)
  seamPlates(C, POKLAD.pieces);
  rig.pieces = POKLAD.pieces;

  // --- PODBUDOWA STANOWISKA RUDY i PALE PIRSU
  seamStation(C, PODBUDOWA, 0);

  // --- ESTAKADA TAŚMY RUDY
  rig.girder = seamTrestle(C, geo, 0, null);

  // --- OKAP PRZESYPU
  seamHood(C, PRZESYP.hood, KOMPLEKS.ZC + KOMORA.bay.z0 + 0.5, KOMPLEKS.ZC + KOMORA.bay.z1 - 0.5);

  // --- (etap 7) PLACE ODBIORU: krawędzie, napisy, lampy, STOŁY PLACU (`odbior.js`) — (runda 2, etap 2) tylko z opcją
  // `plac` (A/B `?magazyn=0`; domyślnie wyroby przejmuje MAGAZYN WYROBÓW (`magazynBryly.js`, płyty pokładu pod składami)
  if (opts.plac) for (const S2 of [ODBIOR.PK, ODBIOR.PR]) {
    const [x0, z0, x1, z1] = S2.apron;
    const y = DECKY + 3;
    const isK = S2 === ODBIOR.PK;
    // krawędź od strony hali to krawędź jej pokładu (żółta listwa hali) — tu trzy pozostałe
    const edges = isK
      ? [[[x0, z0 + 6], [x1, z0 + 6]], [[x0, z1 - 6], [x1, z1 - 6]], [[x1 - 6, z0], [x1 - 6, z1]]]
      : [[[x0 + 6, z0], [x0 + 6, z1]], [[x1 - 6, z0], [x1 - 6, z1]], [[x0, z1 - 6], [x1, z1 - 6]]];
    for (const [a, b] of edges) Q.seg(a, b, y, 6, 12, M.yellow);
    Q.lamp([x1 - 20, z0 + 20], DECKY + 12, 12, M.green, 1.1, PB_FX.blink, 0.2, 0.5);
    Q.lamp([x1 - 20, z1 - 20], DECKY + 12, 12, M.green, 1.1, PB_FX.blink, 0.7, 0.5);
    if (isK) Q.label(`${S2.name} · ${S2.sub}`, [(x0 + x1) / 2 + 60, z1 - 40], 420, 46, style.labels.berthLead, '', DECKY + 2, 'bg');
    else Q.label(`${S2.name} · ${S2.sub}`, [(x0 + x1) / 2, z1 - 34], 440, 46, style.labels.berthLead, '', DECKY + 2, 'bg');
    C.addLamp(S2.x, S2.z, DECKY + 300, 2);
  }
  // (etap 7) STOŁY PLACU ODBIORU (`odbior.js`): kaseta zjeżdża z otwartego toru wyjazdu w +x na stół P-K (wierzch na
  // wysokości dna toru), krąg z toru sań w +z na niski stół P-R swojej linii; rolki i krawędzie stołu
  rig.tables = [];
  if (opts.plac) {
    const T = ODBIOR.PK.table;
    const h = T.top - DECKY;
    Q.box([(T.x0 + T.x1) / 2, (T.z0 + T.z1) / 2], DECKY + h / 2, T.x1 - T.x0, h, T.z1 - T.z0, M.steel);
    for (let x = T.x0 + 40; x < T.x1 - 20; x += 80) Q.seg([x, T.z0 + 12], [x, T.z1 - 12], T.top + 2, 4, 10, M.rail);
    for (const z of [T.z0 + 4, T.z1 - 4]) Q.seg([T.x0, z], [T.x1, z], T.top + 4, 8, 8, M.yellow);
    rig.tables = [{ id: 'P-K', ...T }];
    for (const [k, R] of ODBIOR.PR.tables.entries()) {
      const hr = R.top - DECKY;
      Q.box([(R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2], DECKY + hr / 2, R.x1 - R.x0, hr, R.z1 - R.z0, M.steel);
      for (let z = R.z0 + 40; z < R.z1 - 20; z += 80) Q.seg([R.x0 + 12, z], [R.x1 - 12, z], R.top + 2, 4, 10, M.rail);
      for (const x of [R.x0 + 4, R.x1 - 4]) Q.seg([x, R.z0], [x, R.z1], R.top + 4, 8, 8, M.yellow);
      rig.tables.push({ id: `P-R${k + 1}`, ...R });
    }
  }
  // słupki tuneli za ścianą czołową hali (kasety, przetop): od płyty pokładu do dna tunelu, co ≤ 300 j.
  seamTunnelPosts(C, [['kasety', ODBIOR.PK.tunnel], ['przetop', PRZETOP_K.tunnel]], HALA_K.x1);
  void f;
  return sceneOf(C.f, C.plates, C.labels, C.lamps, rig);
}

/**
 * Kontekst budowy szwu: rejestrator zestawu, narzędzia, lampy i dane do testów (`rig`). `opts.trueHeights` — porównanie
 * 1:1 (`?wysokosc=1`).
 */
export function seamContext(opts = {}, battery = false) {
  const { f, plates, labels, lamps } = newScene();
  // (runda 4) domyślnie konwencja gry (rejestrator zestawu: × 0,42 nad płaszczyzną); `opts.trueHeights` — porównanie 1:1
  const hz = opts.trueHeights ? sceneHeight : gameHeight;
  if (opts.trueHeights) trueHeights(f);
  const Q = xzTools(f, plates, labels);
  // (bateria) `girders` — dźwigary wszystkich estakad; dla jednego kotła dane do testów jak dotąd
  const rig = battery
    ? { pieces: [], columns: [], piles: [], bents: [], girder: null, girders: [], hangers: [], posts: [], beams: [] }
    : { pieces: [], columns: [], piles: [], bents: [], girder: null, hangers: [], posts: [], beams: [] };
  const C = {
    f, plates, labels, lamps, Q, rig, DECKY: DECK, battery,
    addLamp: (x, z, y, kind = 1) => { if (lamps.length < 8) lamps.push([x, hz(y), z, kind]); },
    beam: (a, b, w, mat, tag) => { f.beam(a, b, w, mat); if (tag) rig.beams.push({ tag, a, b, w }); }
  };
  return C;
}

/** PŁYTY POKŁADU (prostokąty `{ r }` — wierzch na poziomie pokładu hali). */
export function seamPlates(C, pieces) {
  for (const P of pieces) C.Q.plate(rectPoly(P.r), DECK - POKLAD.thick, POKLAD.thick, M.floor);
}

/**
 * PODBUDOWA STANOWISKA RUDY (słupy na obwodzie siatki `PB.xs` × `PB.zs`, stopy, głowice, rygle na dwóch poziomach,
 * stężenia na ścianach zachodniej i od nabrzeża) i PALE PIRSU — przesunięte w x o `dx` (oś toru stanowiska).
 */
export function seamStation(C, PB, dx) {
  const { Q, rig, beam } = C;
  const X = dx ? (x) => x + dx : (x) => x;
  const colH = KEEL - DECK;
  const column = (x, z, w, foot, list) => {
    Q.box([x, z], (DECK + KEEL) / 2, w, colH, w, M.steel);
    Q.box([x, z], DECK + 6, foot, 12, foot, M.dark);
    Q.box([x, z], KEEL - 8, w + 30, 16, w + 30, M.dark);
    list.push({ x, z, w, foot, y0: DECK, y1: KEEL });
  };
  // (etap 7) słupy tylko na OBWODZIE (wnętrze puste — z ukosa od zachodu i północy piec widać przez podbudowę)
  const nx = PB.xs.length;
  const nz = PB.zs.length;
  PB.xs.forEach((x, i) => PB.zs.forEach((z, j) => { if (i === 0 || i === nx - 1 || j === 0 || j === nz - 1) column(X(x), z, PB.col, PB.foot, rig.columns); }));
  for (const y of PB.ties) {
    for (const z of [PB.zs[0], PB.zs[nz - 1]]) for (let i = 0; i + 1 < nx; i++) Q.seg([X(PB.xs[i]) + PB.col / 2, z], [X(PB.xs[i + 1]) - PB.col / 2, z], y, 22, 22, M.rail);
    for (const x of [PB.xs[0], PB.xs[nx - 1]]) for (let j = 0; j + 1 < nz; j++) Q.seg([X(x), PB.zs[j] + PB.col / 2], [X(x), PB.zs[j + 1] - PB.col / 2], y, 22, 22, M.rail);
  }
  // stężenia: w każdym przęśle trzy pola (głowica → rygiel 1 → rygiel 2 → stopa), krzyżulec na przemian — (etap 7) tylko
  // na dwóch ścianach od strony przeciwnej do pieca (zachodniej i północnej, +z); od pieca same słupy i rygle
  const levels = [KEEL - 16, ...PB.ties, DECK + 12];
  const brace = (a, b, k) => {
    for (let l = 0; l + 1 < levels.length; l++) {
      const flip = (k + l) % 2 === 0;
      const ya = levels[l];
      const yb = levels[l + 1];
      beam([flip ? a[0] : b[0], ya, flip ? a[1] : b[1]], [flip ? b[0] : a[0], yb, flip ? b[1] : a[1]], 12, M.rail);
    }
  };
  for (let i = 0; i + 1 < nx; i++) brace([X(PB.xs[i]), PB.zs[nz - 1]], [X(PB.xs[i + 1]), PB.zs[nz - 1]], i + 1);
  for (let j = 0; j + 1 < nz; j++) brace([X(PB.xs[0]), PB.zs[j]], [X(PB.xs[0]), PB.zs[j + 1]], j);
  // pale pirsu: słup, stopa, głowica pod pirsem, rygle i krzyżulce w płaszczyźnie pirsu
  for (const z of PB.pierZs) column(X(PB.pierX), z, PB.pile, PB.pileFoot, rig.piles);
  for (let j = 0; j + 1 < PB.pierZs.length; j++) {
    const a = [X(PB.pierX), PB.pierZs[j]];
    const b = [X(PB.pierX), PB.pierZs[j + 1]];
    for (const y of PB.ties) Q.seg([a[0], a[1] + PB.pile / 2], [b[0], b[1] - PB.pile / 2], y, 18, 18, M.rail);
    brace(a, b, j);
  }
}

/**
 * ESTAKADA TAŚMY RUDY stanowiska (`geo` z przedłużeniem `tail`, oś toru przesunięta w x o `dx`; `lim` — lico platformy
 * i ściana czołowa zatoki, jak w `trestleLayout`): podstawka na licu, dźwigar kratowy, kozły, stężenia podłużne.
 * Zwraca opis dźwigara (`rig.girder`).
 */
export function seamTrestle(C, geo, dx, lim) {
  const { Q, rig, beam } = C;
  const X = dx ? (x) => x + dx : (x) => x;
  const tr = geo.belt.track;
  const F = new Float64Array(CONVEYOR_FRAME);
  const pt = (s, lat, h) => { tr.frame(s, F); return [X(F[0] + F[6] * lat + F[9] * h), F[1] + F[10] * h, F[2] + F[8] * lat + F[11] * h]; };
  const T = trestleLayout(geo, lim);
  const face = lim ? lim.z0 : STANOWISKO.z0;
  const girder = { s0: T.s0, s1: T.s1, supports: T.supports, lat: T.lat, top: T.top, bottom: T.bottom };
  if (C.battery) { girder.dx = dx; rig.girders.push(girder); }
  // podstawka taśmy na licu stanowiska (między murem zasieku a licem; taśma nad posadzką ok. 50 j.)
  {
    let sp = geo.belt.wallGate.s;
    const q = [0, 0, 0];
    for (; sp < T.s0; sp += 0.5) { tr.point(sp, 0, 0, q); if (q[2] <= (face + geo.bunker.z0 - geo.bunker.wallT) / 2) break; }
    const c = pt(sp, 0, T.sec.bottom);
    const h = c[1] - 1 - FLOOR;
    Q.box([c[0], c[2]], FLOOR + h / 2, 24, h, 2 * T.lat + 8, M.yellow, F[3], F[5]);
    if (!rig.pad) rig.pad = { s: sp, y0: FLOOR, y1: c[1] - 1, x: c[0], z: c[2] };
    if (C.battery) girder.pad = { s: sp, y0: FLOOR, y1: c[1] - 1, x: c[0], z: c[2] };
  }
  // dźwigar kratowy: pasy (odcinki po panelach), słupki, krzyżulce, poprzeczki dolne
  const np = Math.max(2, Math.round((T.s1 - T.s0) / ESTAKADA.panel));
  for (let k = 0; k < np; k++) {
    const a = T.s0 + (T.s1 - T.s0) * k / np;
    const b = T.s0 + (T.s1 - T.s0) * (k + 1) / np;
    for (const sd of [-1, 1]) {
      beam(pt(a, sd * T.lat, T.top), pt(b, sd * T.lat, T.top), 7, M.yellow, 'pas');
      beam(pt(a, sd * T.lat, T.bottom), pt(b, sd * T.lat, T.bottom), 7, M.yellow, 'pas');
      beam(pt(a, sd * T.lat, T.top), pt(a, sd * T.lat, T.bottom), 5, M.rail);
      beam(k % 2 ? pt(a, sd * T.lat, T.top) : pt(a, sd * T.lat, T.bottom), k % 2 ? pt(b, sd * T.lat, T.bottom) : pt(b, sd * T.lat, T.top), 4, M.rail);
    }
    beam(pt(a, -T.lat, T.bottom), pt(a, T.lat, T.bottom), 5, M.rail);
  }
  for (const sd of [-1, 1]) beam(pt(T.s1, sd * T.lat, T.top), pt(T.s1, sd * T.lat, T.bottom), 5, M.rail);
  // kozły: nogi od pasa dolnego do stóp na pokładzie (rozstaw ±100), rygle, krzyżulce, stopy, belka głowicy
  const S = ESTAKADA;
  const legPt = (s, sd, y) => {
    const a = pt(s, sd * T.lat, T.bottom);
    const b = pt(s, sd * S.footOff, 0);
    const t = (a[1] - y) / (a[1] - DECK);
    return [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
  };
  const bents = [];
  for (const s of T.bents) {
    const head = pt(s, 0, T.bottom);
    const yTop = head[1] - 2;
    const feet = [];
    for (const sd of [-1, 1]) {
      const a = legPt(s, sd, yTop);
      const b = legPt(s, sd, DECK + 12);
      beam(a, b, S.legW, M.steel, 'noga');
      Q.box([b[0], b[2]], DECK + 6, 48, 12, 48, M.dark);
      feet.push([b[0], DECK, b[2]]);
    }
    beam(pt(s, -T.lat - 10, T.bottom - 6), pt(s, T.lat + 10, T.bottom - 6), 12, M.yellow);
    // rygle równo co ≤ `tieStep` (runda 2: kozły od ok. 900 j. przy licu stanowiska do ok. 1 370 j. przy zatoce)
    const ties = [];
    const nT = Math.max(2, Math.ceil((yTop - DECK) / S.tieStep));
    for (let k = 1; k < nT; k++) ties.push(yTop - (yTop - DECK) * k / nT);
    let prev = yTop;
    ties.forEach((y, i) => {
      beam(legPt(s, -1, y), legPt(s, 1, y), 9, M.rail);
      beam(legPt(s, i % 2 ? -1 : 1, prev), legPt(s, i % 2 ? 1 : -1, y), 6, M.rail);
      prev = y;
    });
    const bent = C.battery ? { s, feet, head: yTop, ties, dx } : { s, feet, head: yTop, ties };
    rig.bents.push(bent);
    bents.push(bent);
  }
  if (C.battery) girder.bents = bents;
  // stężenia podłużne: między sąsiednimi kozłami w połowie wysokości (po obu stronach)
  for (let k = 0; k + 1 < T.bents.length; k++) {
    const a = T.bents[k];
    const b = T.bents[k + 1];
    const ya = (pt(a, 0, T.bottom)[1] + DECK) / 2;
    const yb = (pt(b, 0, T.bottom)[1] + DECK) / 2;
    for (const sd of [-1, 1]) beam(legPt(a, sd, ya), legPt(b, sd, yb), 7, M.rail);
  }
  return girder;
}

/**
 * OKAP PRZESYPU (`O` — jak `PRZESYP.hood`): dach, fartuchy ±z, ściana nad taśmą komory (+x); od strony estakady otwarty
 * (wjazd taśmy rudy); dwie belki podwieszenia na dachu, od ściany do ściany skrzyni zatoki (z `bz0` … `bz1`).
 */
export function seamHood(C, O, bz0, bz1) {
  const { Q, rig } = C;
  const cx = (O.x0 + O.x1) / 2;
  const cz = (O.z0 + O.z1) / 2;
  Q.box([cx, cz], O.roof + 4, O.x1 - O.x0, 8, O.z1 - O.z0, M.steel);
  Q.box([cx, cz], O.roof + 9, O.x1 - O.x0 - 24, 3, O.z1 - O.z0 - 24, M.pale);
  for (const z of [O.z0 + 3, O.z1 - 3]) Q.box([cx, z], (O.roof + O.skirt) / 2, O.x1 - O.x0, O.roof - O.skirt, 6, M.dark);
  Q.box([O.x1 - 3, cz], (O.roof + O.back) / 2, 6, O.roof - O.back, O.z1 - O.z0, M.dark);
  Q.seg([O.x0, O.z0 - 2], [O.x1, O.z0 - 2], O.roof + 9, 4, 6, M.yellow);
  Q.seg([O.x0, O.z1 + 2], [O.x1, O.z1 + 2], O.roof + 9, 4, 6, M.yellow);
  Q.lamp([O.x1 - 12, O.z0 + 10], O.roof + 12, 8, M.warm, 1.0, PB_FX.status, 0, 1);
  for (const x of [O.x0 + 22, O.x1 - 40]) {
    Q.seg([x, bz0], [x, bz1], O.roof + 17, 12, 14, M.steel);
    rig.hangers.push({ x, z0: bz0, z1: bz1, y0: O.roof + 11, y1: O.roof + 23 });
  }
  C.addLamp(cx, cz, O.roof + 40, 1);
}

/** Słupki tuneli za ścianą czołową hali (`[id, tunel]`, ściana na x `wallX`): od płyty pokładu do dna tunelu, co ≤ 300 j. */
export function seamTunnelPosts(C, tunnels, wallX) {
  const { Q, rig } = C;
  for (const [id, Tn] of tunnels) {
    const xa = wallX + 80;
    const xb = Tn.x1 - 40;
    const n = Math.max(1, Math.round((xb - xa) / 300));
    for (let k = 0; k <= n; k++) {
      const x = xa + (xb - xa) * k / n;
      for (const z of [Tn.z0 + 8, Tn.z1 - 8]) {
        Q.box([x, z], (DECK + Tn.bottom) / 2, 16, Tn.bottom - DECK, 16, M.steel);
        Q.box([x, z], DECK + 5, 40, 10, 40, M.dark);
        rig.posts.push({ id, x, z, y0: DECK, y1: Tn.bottom });
      }
    }
  }
}
