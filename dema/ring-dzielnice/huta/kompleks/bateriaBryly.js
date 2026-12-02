// HUTA — BATERIA TRZECH PIECÓW: BRYŁY STAŁE ZESTAWU (dane instancji zestawu budowli portowych, bez three; etap U —
// podgląd układu). Układ i liczby: `ukladBaterii.js`. Wysokości w konwencji gry (× 0,42 nad płaszczyzną gry, pod nią 1:1)
// — jak szew, komin i magazyn jednego kotła; te same pomocniki (`szew.js`, `kominBryly.js`, `magazynBryly.js`) z układem
// jako parametrem.
//
// SZEW BATERII (`buildBatterySeamScene`): płyty pokładu tylko pod tym, co stoi (`POKLAD_B`), podbudowy trzech stanowisk
// rudy z palami pirsów, estakady trzech taśm (dźwigar kratowy, kozły co ≤ 240 j. po torze), okapy przesypów przy trzech
// kotłach, słupki tuneli za ścianą czołową hali, RURA ZBIORCZA GAZU pod pokładem (piony trzech kotłów → wzdłuż rzędu
// kotłów → na wschód do separatora), SEPARATOR (walczak rozdzielacza na siodłach) z trzema ZBIORNIKAMI OPARU.
// Kominy (filtry, wentylatory, trzony) — `buildChimneyScene` z jednostkami `KOMINY_B`; składy K i R z torem kasety
// i suwnicami w spoczynku — `buildWarehouseScene` z `MAGAZYN_B`.
import { PB_FX, PB_MAT, sceneOf } from '../../kit/sceny.js';
import { HALA_K } from './uklad.js';
import { PODBUDOWA, seamContext, seamHood, seamPlates, seamStation, seamTrestle, seamTunnelPosts } from './szew.js';
import { buildChimneyScene } from './kominBryly.js';
import { buildWarehouseScene } from './magazynBryly.js';
import { KOMORA } from '../wytop/geometria.js';
import {
  GAZ_B, HALA_B, KOMINY_B, KOSZ_ZLOMU, KOTLY, MAG_K, MAG_R, PASY_STREF, PLYTA_KOMINOW, PLYTY_KOSZA, POKLAD_B, PRZESYPY, SEPARATOR_B, STANOWISKA,
  STREFY_B, TOR_KASETY, TUNELE_B, ZBIORNIKI_B
} from './ukladBaterii.js';

const M = PB_MAT;
const DECK = HALA_K.deckY;
const DECK_BOT = HALA_K.deckY - HALA_K.thick;

/** Podbudowa stanowiska baterii: siatka słupów i pale pirsu jak dziś względem nabrzeża (nabrzeże o `dz` bliżej ringu). */
export function podbudowaOf(st) {
  const dz = st.geo.quayZ - 11450;
  return Object.freeze({ ...PODBUDOWA, zs: Object.freeze(PODBUDOWA.zs.map((z) => z + dz)), pierZs: Object.freeze(PODBUDOWA.pierZs.map((z) => z + dz)) });
}
/** Granice estakady stanowiska (`trestleLayout`): lico platformy i ściana czołowa zatoki kotła (x w układzie stanowiska). */
export function trestleLimOf(st) {
  const K = KOTLY.find((k) => k.id === st.kociol);
  return { z0: st.platform[1], x1: K.x + KOMORA.bay.x0 - st.dx };
}

/** Szew baterii (jedna budowla zestawu w układzie kompleksu). `opts.trueHeights` — porównanie 1:1. */
export function buildBatterySeamScene(style, opts = {}) {
  const C = seamContext(opts, true);
  const { Q, f, rig } = C;
  seamPlates(C, POKLAD_B);
  rig.pieces = POKLAD_B;
  for (const st of STANOWISKA) {
    seamStation(C, podbudowaOf(st), st.dx);
    seamTrestle(C, st.geo, st.dx, trestleLimOf(st));
  }
  rig.girder = rig.girders[0];
  for (const P of PRZESYPY) seamHood(C, P.hood, P.bayZ0 + 0.5, P.bayZ1 - 0.5);
  seamTunnelPosts(C, TUNELE_B, HALA_B.x1);
  gasAndSeparator(C, style, opts);
  // napisy stanowisk rudy na nabrzeżu (metal zasieku)
  for (const st of STANOWISKA) Q.label(`${st.id} · RUDA · ${st.kociol} ${st.metal}`, [st.dx - 560, st.platform[3] - 40], 600, 46, style.labels.berthLead, '', 18 + 3, 'bg');
  return sceneOf(f, C.plates, C.labels, C.lamps, rig);
}

/**
 * RURA ZBIORCZA GAZU pod pokładem (oś `GAZ_B.y`, obejmy co `hangerStep` do spodu płyt) od pionów kotłów (trójniki) wzdłuż
 * rzędu kotłów do zakrętu na `zTurn`, na wschód do separatora, pion przez pokład do dennicy walczaka; SEPARATOR — walczak
 * rozdzielacza na siodłach, kołnierze, napis; ZBIORNIKI OPARU — trzy walce leżące wzdłuż x na siodłach, rozdzielacz oparu
 * od wschodniej dennicy separatora, listwy napełnienia (zgaszone — bez symulacji), wyloty do sieci ringu w pokład.
 * (etap 6, `opts.liveTanks`) listwy napełnienia rysuje obraz gałęzi z kont separatora modelu (`galezieObraz.js`) — tu bez listew.
 */
function gasAndSeparator(C, style, opts = {}) {
  const { Q, f, rig } = C;
  const G = GAZ_B;
  const S = SEPARATOR_B;
  const T = ZBIORNIKI_B;
  const x = G.piony[0][0];
  const zN = G.piony[0][1];
  const xRise = S.x0 - 60;
  rig.gas = { header: [[x, zN], [x, G.zTurn], [xRise, G.zTurn]], y: G.y, r: G.r, hangers: [] };
  Q.pipe([x, zN], [x, G.zTurn + G.r], G.y, G.r, M.steel);
  Q.pipe([x - G.r, G.zTurn], [xRise, G.zTurn], G.y, G.r, M.steel);
  for (const [px, pz] of G.piony) Q.cyl([px, pz], G.y, G.r + 6, 26, M.dark);                    // trójniki pod pionami
  Q.cyl([x, G.zTurn], G.y, G.r + 4, 2 * G.r + 8, M.dark);                                         // kolano
  // obejmy do spodu płyt pokładu (rura pod płytami: kotły N / hala / kotły S / płyta kominów)
  const hang = (hx, hz) => {
    const y0 = G.y + G.r;
    Q.box([hx, hz], (y0 + DECK_BOT) / 2, G.r * 2 + 10, DECK_BOT - y0, 8, M.dark);
    rig.gas.hangers.push({ x: hx, z: hz, y0, y1: DECK_BOT });
  };
  for (let z = zN + G.hangerStep; z < G.zTurn - 60; z += G.hangerStep) if (!G.piony.some((p) => Math.abs(p[1] - z) < 60)) hang(x, z);
  for (let hx = x + G.hangerStep; hx < xRise - 60; hx += G.hangerStep) hang(hx, G.zTurn);
  // pion przez pokład do walczaka
  Q.cyl([xRise, G.zTurn], (G.y + S.y) / 2, G.r, S.y - G.y, M.steel);
  Q.cyl([xRise, G.zTurn], DECK + 2, G.r + 12, 4, M.yellow);
  Q.pipe([xRise, G.zTurn], [S.x0, S.z], S.y, G.r, M.steel);
  // SEPARATOR: walczak, dennice (stopnie), kołnierze, siodła, pas, napis
  Q.pipe([S.x0, S.z], [S.x1, S.z], S.y, S.r, M.pale);
  for (const [xe, d] of [[S.x0, -1], [S.x1, 1]]) {
    Q.pipe([xe, S.z], [xe + d * 14, S.z], S.y, S.r * 0.86, M.pale);
    Q.pipe([xe + d * 14, S.z], [xe + d * 24, S.z], S.y, S.r * 0.55, M.pale);
  }
  for (let xx = S.x0 + 120; xx < S.x1 - 60; xx += 240) Q.pipe([xx - 4, S.z], [xx + 4, S.z], S.y, S.r + 3, M.dark);
  for (const xs of S.saddles) {
    Q.box([xs, S.z], (DECK + S.y - S.r * 0.6) / 2, 30, S.y - S.r * 0.6 - DECK, S.r * 2 + 16, M.steel);
    Q.box([xs, S.z], DECK + 5, 46, 10, S.r * 2 + 30, M.dark);
  }
  Q.box([(S.x0 + S.x1) / 2, S.z - S.r * 0.7], S.y + S.r * 0.72, S.x1 - S.x0 - 80, 2, 10, M.yellow);
  Q.lamp([S.x1 - 40, S.z - S.r - 4], S.y + 10, 8, M.cyan, 1.1, PB_FX.status, 0.3, 1);
  rig.separator = { x0: S.x0, x1: S.x1 + 24, z: S.z, y: S.y, r: S.r };
  // ZBIORNIKI OPARU: rozdzielacz od wschodniej dennicy, odgałęzienia z zaworami, walce na siodłach, listwy, wyloty
  const xm = T.xm;
  const zs = T.zs;
  Q.pipe([S.x1 + 24, S.z], [xm, S.z], S.y, 14, M.steel);
  Q.pipe([xm, Math.min(...zs)], [xm, Math.max(...zs)], T.y, 14, M.steel);
  rig.tanks = [];
  for (const z of zs) {
    const tx0 = T.x0;
    const tx1 = T.x1;
    Q.pipe([xm, z], [tx0, z], T.y, 9, M.steel);
    Q.cyl([(xm + tx0) / 2, z], T.y + 14, 6, 10, M.yellow);
    Q.pipe([tx0, z], [tx1, z], T.y, T.r, M.pale);
    Q.pipe([tx0 - T.head, z], [tx0, z], T.y, T.r * 0.7, M.pale);
    Q.pipe([tx1, z], [tx1 + T.head, z], T.y, T.r * 0.7, M.pale);
    for (const xs of [tx0 + 50, tx1 - 50]) Q.box([xs, z], (DECK + T.y - T.r * 0.5) / 2, 20, T.y - T.r * 0.5 - DECK, T.r * 2 + 8, M.steel);
    if (!opts.liveTanks) { f.fx(0.6, PB_FX.steady); Q.box([(tx0 + tx1) / 2, z], T.y + T.r + 0.6, 200, 1.2, 6, M.cyan); f.nofx(); }
    Q.cyl([tx1 + T.head + 20, z], (DECK + T.y) / 2, 8, T.y - DECK, M.steel);
    rig.tanks.push({ x0: tx0 - T.head, x1: tx1 + T.head, z, y: T.y, r: T.r });
  }
  Q.label('SEPARATOR · ZBIORNIKI OPARU', [(S.x0 + S.x1) / 2, S.z - S.r - 50], 620, 40, style.labels.berthLead, '', DECK + 2, 'bg');
}

/** Kominy baterii: trzy jednostki (filtr, wentylator, komin) na płycie stacji z separatorem. */
export function buildBatteryChimneyScene(style, opts = {}) {
  return buildChimneyScene(style, { ...opts, units: KOMINY_B, plate: PLYTA_KOMINOW, label: 'KOMINY · FILTRY · WENTYLATORY' });
}

/**
 * Składy K i R baterii z torem kasety i suwnicami w spoczynku (`cranes: false` — bez suwnic; na żywo rysuje je
 * `magazynObraz.js`). (etap 7b, opcje domyślnie wyłączone — podgląd układu i test brył bez zmian):
 *   `strefy` — STREFY METALI na posadzce (`PASY_STREF`): pas w barwie metalu pod miejscami strefy (stal — stalowoniebieski,
 *              miedź — miedziany, glin — jasny), obwódka pasa i napis szablonem STAL / MIEDŹ / GLIN na każdym miejscu (widać
 *              go na pustym miejscu — pełne zasłania wyrób);
 *   `kosz`   — KOSZ ZŁOMU (statyczne części): płyty pokładu `PLYTY_KOSZA` (D-11), listwy emiterów pola kosza na słupkach
 *              po obu stronach stanowiska łapania (na wysokości lotu kawałka), szyny pola drogi kosza (+z, potem −x),
 *              OSŁONA STANOWISKA ODBIORU (dach z fartuchami nad postojem wymiany — podmiana pełnego kosza na pusty, styk
 *              transportu D-17, dzieje się pod nią), napisy.
 */
export function buildBatteryWarehouseScene(style, opts = {}) {
  const decks = {
    K: POKLAD_B.filter((p) => p.id === 'magazyn-K' || p.id.startsWith('tor-kasety')).map((p) => p.r),
    R: POKLAD_B.filter((p) => p.id === 'magazyn-R').map((p) => p.r)
  };
  const styl = opts.strefyStyl || STREFY_STYL;
  const extra = opts.strefy || opts.kosz ? (E) => { if (opts.strefy) zoneStripes(E, styl); if (opts.kosz) binStatics(E, style, styl); } : null;
  return buildWarehouseScene(style, { ...opts, bays: { K: MAG_K, R: MAG_R }, decks, trackK: TOR_KASETY.pts.slice(0, 3), cranes: opts.cranes !== false, extra });
}

/** (etap 7b) Materiał pola strefy metalu (stal, miedź, glin) i barwa napisu — styl 'plyta' (pole w barwie metalu). */
export const STREFA_MAT = Object.freeze([M.dark, M.orange, M.pale]);
export const STREFA_NAPIS = Object.freeze(['#a9c4d8', '#e6a06a', '#eeeee6']);
/**
 * (K2-W, wada W10 krytyka) STYL STREF: 'huta' (domyślnie) — pole każdej strefy to spokojna, ciemna płyta (`STREFA_POLE`, jak
 * pole STAL), a metal rozróżnia OBWÓDKA w barwie metalu (`STREFA_PAS_MAT`, szerokość `STREFA_PAS_W`) i napis; 'plyta' — pole
 * w barwie metalu jak w etapie 7b (płyta `M.pale` zestawu ma wzór zabrudzeń, który z kamery gry czytał się jak beżowy
 * kamuflaż; `M.orange` — to samo w miedzi). Ten sam styl dla osłony stanowiska odbioru złomu (dach ciemny, nie `M.pale`).
 * STROJENIE: `STREFA_PAS_W` (szerokość obwódki) i materiały obwódki.
 */
export const STREFY_STYL = 'huta';
export const STREFA_POLE = M.dark;
// (część 2, na żywo: `paintCold` świecił jasnym cyjanem jak listwy pola, `copper` wychodził płowy jak glin) — stal `steel`, miedź `orange`, glin `pale`
export const STREFA_PAS_MAT = Object.freeze([M.steel, M.orange, M.pale]);
export const STREFA_PAS_W = 26;
/** (etap 7b) STREFY METALI na posadzce składów: pasy `PASY_STREF`, obwódka, napis metalu na każdym miejscu strefy. */
function zoneStripes({ Q, rig, top }, styl = STREFY_STYL) {
  rig.strefy = [];
  for (const p of PASY_STREF) {
    const [x0, z0, x1, z1] = p.r;
    const pole = styl === 'plyta' ? STREFA_MAT[p.metal] : STREFA_POLE;
    Q.plate([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], top, 1.2, pole);
    const rec = { bay: p.bay, metal: p.metal, r: p.r, pole, pas: null };
    if (styl !== 'plyta') {
      // obwódka w barwie metalu: cztery pasy wewnątrz pola (nad płytą, pod napisami)
      const w = STREFA_PAS_W;
      const m = STREFA_PAS_MAT[p.metal];
      const i = 10 + w / 2;
      Q.seg([x0 + i - w / 2, z0 + i], [x1 - i + w / 2, z0 + i], top + 1.8, 1.0, w, m);
      Q.seg([x0 + i - w / 2, z1 - i], [x1 - i + w / 2, z1 - i], top + 1.8, 1.0, w, m);
      Q.seg([x0 + i, z0 + i + w / 2], [x0 + i, z1 - i - w / 2], top + 1.8, 1.0, w, m);
      Q.seg([x1 - i, z0 + i + w / 2], [x1 - i, z1 - i - w / 2], top + 1.8, 1.0, w, m);
      rec.pas = { mat: m, w, inset: 10 };
    }
    rig.strefy.push(rec);
  }
  for (const [id, B] of [['K', MAG_K], ['R', MAG_R]]) {
    STREFY_B[id].forEach((S) => {
      for (const [c, r] of S.place.flat()) {
        // kaseta: napis w środku miejsca (między belkami podkładek); krąg: w ćwiartce pod ramionami krzyża siodła
        if (id === 'K') Q.label(S.nazwa, [B.cols[c], B.rows[r]], 2 * B.hx * 0.62, 2 * B.hz * 0.62, STREFA_NAPIS[S.metal], '', top + 2.6, 'bg');
        else Q.label(S.nazwa, [B.cols[c] + 0.5 * B.hx, B.rows[r] + 0.52 * B.hz], 0.8 * B.hx, 0.5 * B.hz, STREFA_NAPIS[S.metal], '', top + 2.6, 'bg');
      }
    });
  }
}
/**
 * (etap 7b) KOSZ ZŁOMU — części stałe: płyty pokładu, listwy emiterów pola na słupkach po obu stronach stanowiska łapania
 * (na wysokości lotu kawałka; kosz przejeżdża pod listwą +z), szyny pola drogi kosza, OSŁONA ODBIORU (dach z fartuchami na
 * słupkach poza drogą kosza — wschodnia strona otwarta ku windzie Z), napis.
 */
function binStatics({ Q, f, rig }, style, styl = STREFY_STYL) {
  const K = KOSZ_ZLOMU;
  const O = K.odbior;
  const DT_ = HALA_K.thick;
  for (const p of PLYTY_KOSZA) { const [x0, z0, x1, z1] = p.r; Q.plate([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], DECK - DT_, DT_, M.floor); }
  // listwy emiterów pola kosza: belka na wysokości lotu, lico pola (cyjan) zwrócone do kosza, słupki na końcach
  const xa = K.x0 - 20;
  const xb = K.x1 + 24;
  const yb = K.lotY;
  rig.kosz = { bars: [], posts: [], canopy: null, rails: [] };
  for (const [zb, sgn] of [[K.z0 - 14, 1], [K.z1 + 14, -1]]) {
    Q.seg([xa, zb], [xb, zb], yb, 24, 12, M.dark);
    f.fx(0.9, PB_FX.steady); Q.seg([xa + 10, zb + sgn * 6.5], [xb - 10, zb + sgn * 6.5], yb, 12, 1.2, M.cyan); f.nofx();
    for (const x of [xa, xb]) {
      Q.box([x, zb], (DECK + yb + 12) / 2, 14, yb + 12 - DECK, 14, M.yellow);
      rig.kosz.posts.push({ x, z: zb, w: 14 });
    }
    rig.kosz.bars.push({ x0: xa, x1: xb, z: zb, y0: yb - 12, y1: yb + 12 });
  }
  // szyny pola drogi kosza: +z (pod końcami kosza), potem −x (pod bokami)
  const rail = (a, b) => {
    Q.seg(a, b, DECK + 1, 2, 10, M.steel);
    f.fx(0.9, PB_FX.steady); Q.seg(a, b, DECK + 2.2, 0.6, 2.5, M.cyan); f.nofx();
    rig.kosz.rails.push({ a, b });
  };
  for (const x of [K.x0 + 60, K.x1 - 60]) rail([x, K.z0 + 30], [x, O.z1 - 30]);
  for (const z of [O.z0 + 50, O.z1 - 50]) rail([O.x0 + 30, z], [K.x1 - 30, z]);
  // OSŁONA ODBIORU: dach (spód nad obrzeżem kosza o 70 j.), fartuchy 50 j. w dół (nad obrzeżem zostaje 16 j.), słupki
  const yR = K.y0 + K.h + 70;
  const c = [O.x0 - 40, O.z0 - 50, O.x1 + 10, O.z1 + 40];
  // (K2-W, W10) dach osłony: ciemna płyta strefy huty (styl 'plyta' — `M.pale` jak w etapie 7b)
  const dach = styl === 'plyta' ? M.pale : STREFA_POLE;
  Q.plate([[c[0], c[1]], [c[2], c[1]], [c[2], c[3]], [c[0], c[3]]], yR, 10, dach);
  for (const [a, b] of [[[c[0], c[1]], [c[2], c[1]]], [[c[0], c[3]], [c[2], c[3]]], [[c[0], c[1]], [c[0], c[3]]], [[c[2], c[1]], [c[2], c[3]]]]) {
    Q.seg(a, b, yR - 25, 50, 6, M.steel);
    Q.seg(a, b, yR + 11, 2, 12, M.yellow);
  }
  for (const [x, z] of [[O.x0 - 12, c[1] + 10], [O.x0 - 12, c[3] - 8], [K.x0 - 20, c[1] + 10], [(O.x0 + O.x1) / 2, c[3] - 8], [O.x1 - 6, c[3] - 8]]) {
    Q.box([x, z], (DECK + yR) / 2, 12, yR - DECK, 12, M.yellow);
    rig.kosz.posts.push({ x, z, w: 12 });
  }
  Q.label('ODBIÓR ZŁOMU · WINDA Z', [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2], 560, 70, style.labels.berthLead, '', yR + 12, 'bg');
  rig.kosz.canopy = { r: c, y0: yR - 50, y1: yR + 10, mat: dach };
}
