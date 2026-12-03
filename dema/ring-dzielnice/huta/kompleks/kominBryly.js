// HUTA — KOMPLEKS, ETAP 5: BRYŁY DROGI GAZU DO KOMINA (dane instancji zestawu budowli portowych, bez three; makieta —
// wygląd przyjdzie po złączeniu, raz, na ostatecznym układzie).
//
// Osobna budowla zestawu (nie szew): kanał biegnie POD pokładem hali przez pas linii — w rzucie z góry zasłania go
// pokład, ale prostokąt pasa linii z testu szwu by go liczył. Od separatora komory: króciec po pokładzie, kolano w dół
// przez pokład (kołnierz z pasem), bieg pod pokładem z obejmami do spodu płyty, pion w górę do SKRZYNI FILTRA na płycie
// stacji (`KOMIN_PLYTA`), WENTYLATOR (ślimak z silnikiem), króciec do stopy KOMINA; komin: cokół, trzon dolny do płaszczyzny
// lotu, pierścień, trzon górny do wylotu (184 j. nad kołnierzem kotła, 1:1), pasy ostrzegawcze,
// pomost, ciemny pas sadzy i czarny wylot, lampa przeszkodowa. Dane do testów (`rig`).
// (runda 4) Komin rysuje się w konwencji gry (× 0,42 nad płaszczyzną — jak kocioł, nad którym wylot wychodzi o 184 j. 1:1:
// rysunek ok. 398 / 319 j.); `opts.trueHeights` — porównanie 1:1. Trzon dolny od pokładu hali do płaszczyzny gry
// (pierścień na płaszczyźnie gry), trzon górny do wylotu.
import { PB_FX, PB_MAT, newScene, sceneOf, xzTools } from '../../kit/sceny.js';
import { HALA_K, KOMIN_PLYTA, KOMPLEKS } from './uklad.js';
import { KOMIN } from './komin.js';
import { trueHeights } from './szew.js';

const M = PB_MAT;
const DECK = HALA_K.deckY;
const DECK_BOT = HALA_K.deckY - HALA_K.thick;

/** Bryły drogi gazu do komina (jedna budowla zestawu portowego w układzie stanowiska rudy = kompleksu). */
export function buildChimneyScene(style, opts = {}) {
  const { f, plates, labels, lamps } = newScene();
  if (opts.trueHeights) trueHeights(f);
  const Q = xzTools(f, plates, labels);
  // (bateria pieców) `opts.units` — jednostki jak `KOMIN` (separator, kanał, filtr, wentylator, komin), `opts.plate` —
  // płyta stacji z napisem `opts.label`; domyślnie jeden komin kompleksu (te same instancje co dotąd)
  const units = opts.units || [KOMIN];
  const rig = { duct: [], hangers: [], filter: null, fan: null, stack: null, outlet: [], collars: [] };
  if (opts.units) rig.units = [];
  for (const K of units) {
    const r = opts.units ? { duct: [], hangers: [], filter: null, fan: null, stack: null, outlet: [], collars: [] } : rig;
    chimneyUnit(Q, f, K, r);
    if (opts.units) rig.units.push(r);
  }
  // napis na płycie stacji
  const [px0, pz0, px1, pz1] = opts.plate || KOMIN_PLYTA;
  Q.label(opts.label || 'KOMIN · FILTR · WENTYLATOR', [(px0 + px1) / 2 - 40, pz1 - 46], 520, 46, style.labels.berthLead, '', DECK + 2, 'bg');
  // krawędzie płyty (od strony hali — krawędź pokładu hali)
  for (const [a, b] of [[[px0 + 6, pz0], [px0 + 6, pz1]], [[px1 - 6, pz0], [px1 - 6, pz1]], [[px0, pz1 - 6], [px1, pz1 - 6]]]) Q.seg(a, b, DECK + 3, 6, 12, M.yellow);
  return sceneOf(f, plates, labels, lamps, rig);
}

/** Jedna jednostka drogi gazu do komina (`K` — jak `KOMIN`): króciec, kanał pod pokładem, filtr, wentylator, komin. */
function chimneyUnit(Q, f, K, rig) {
  const D = K.duct;
  const SP = K.sep;
  const FI = K.filter;
  const FA = K.fan;
  const ST = K.stack;
  const x = SP.x;

  // --- KRÓCIEC od dennicy rozdzielacza po pokładzie i KOLANO w dół przez pokład (kołnierz z pasem na pokładzie)
  const z0 = SP.z + SP.r * 0.55;
  Q.pipe([x, z0], [x, D.zDrop], SP.y, SP.r, M.steel);
  Q.cyl([x, D.zDrop], (SP.y + D.y) / 2, SP.r + 1, SP.y + SP.r - D.y, M.steel);
  Q.cyl([x, D.zDrop], DECK + 2, SP.r + 12, 4, M.yellow);
  Q.cyl([x, D.zDrop], DECK + 5, SP.r + 4, 4, M.dark);
  f.cyl(x, SP.y, (z0 + D.zDrop) / 2, SP.r + 4, 6, M.rail, [Math.PI / 2, 0, 0]);
  rig.duct.push({ a: [x, SP.y, z0], b: [x, SP.y, D.zDrop], r: SP.r }, { a: [x, SP.y, D.zDrop], b: [x, D.y, D.zDrop], r: SP.r + 1 });
  rig.collars.push({ x, z: D.zDrop });
  // --- BIEG POD POKŁADEM (wierzch rury 16 j. pod spodem płyty), obejmy co `hangerStep`
  Q.pipe([x, D.zDrop], [x, D.zRise], D.y, D.r, M.steel);
  rig.duct.push({ a: [x, D.y, D.zDrop], b: [x, D.y, D.zRise], r: D.r });
  const nH = Math.max(1, Math.ceil((D.zRise - D.zDrop) / D.hangerStep));
  for (let k = 1; k < nH; k++) {
    const z = D.zDrop + (D.zRise - D.zDrop) * k / nH;
    const y0 = D.y + D.r;
    Q.box([x, z], (y0 + DECK_BOT) / 2, D.r * 2 + 10, DECK_BOT - y0, 8, M.dark);
    f.cyl(x, D.y, z, D.r + 3, 6, M.rail, [Math.PI / 2, 0, 0]);
    rig.hangers.push({ x, z, y0, y1: DECK_BOT });
  }
  // --- PION w górę do skrzyni filtra (wchodzi w dno skrzyni; kolano z kołnierzem pod płytą)
  Q.cyl([x, D.zRise], (D.y + DECK + 40) / 2, D.r, DECK + 40 - D.y, M.steel);
  rig.duct.push({ a: [x, D.y, D.zRise], b: [x, DECK + 40, D.zRise], r: D.r });
  rig.collars.push({ x, z: D.zRise });

  // --- SKRZYNIA FILTRA: korpus, dach, wkłady filtra na dachu (2 × 4), pas ostrzegawczy, napis
  const fx = (FI.x0 + FI.x1) / 2;
  const fz = (FI.z0 + FI.z1) / 2;
  Q.box([fx, fz], DECK + FI.h / 2, FI.x1 - FI.x0, FI.h, FI.z1 - FI.z0, M.steel);
  Q.box([fx, fz], DECK + FI.h + 3, FI.x1 - FI.x0 + 10, 6, FI.z1 - FI.z0 + 10, M.rail);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const cx = FI.x0 + 40 + i * ((FI.x1 - FI.x0 - 80) / 3);
    const cz = FI.z0 + 70 + j * (FI.z1 - FI.z0 - 140);
    Q.cyl([cx, cz], DECK + FI.h + 22, 18, 32, M.pale);
    Q.cyl([cx, cz], DECK + FI.h + 39, 12, 4, M.dark);
  }
  Q.box([fx, FI.z0 - 2], DECK + FI.h - 14, FI.x1 - FI.x0 - 20, 10, 4, M.yellow);
  rig.filter = { x0: FI.x0, x1: FI.x1, z0: FI.z0, z1: FI.z1, y0: DECK, y1: DECK + FI.h + 41 };
  // króciec skrzynia → wentylator
  Q.pipe([FI.x1, FA.z], [FA.x - FA.r * 0.6, FA.z], FA.y, 26, M.steel);

  // --- WENTYLATOR: ślimak (walec leżący, oś w z), silnik, cokół
  f.cyl(FA.x, FA.y, FA.z, FA.r, FA.len, M.dark, [Math.PI / 2, 0, 0]);
  f.cyl(FA.x, FA.y, FA.z - FA.len / 2 - 22, 26, 44, M.yellow, [Math.PI / 2, 0, 0]);
  Q.box([FA.x, FA.z], DECK + (FA.y - FA.r - DECK) / 2, FA.r * 1.6, FA.y - FA.r - DECK, FA.len + 50, M.steel);
  rig.fan = { x: FA.x, z: FA.z, y: FA.y, r: FA.r, len: FA.len };
  // króciec wentylator → stopa komina (wylot ślimaka w +z, potem w +x do trzonu)
  const xo = FA.x + FA.r * 0.55;
  const yo = FA.y + FA.r * 0.35;
  Q.pipe([xo, FA.z + FA.len / 2], [xo, ST.z], yo, 28, M.steel);
  Q.pipe([xo, ST.z], [ST.x - ST.rBase + 6, ST.z], yo, 28, M.steel);
  Q.cyl([xo, ST.z], yo, 31, 62, M.steel);
  Q.box([xo, (FA.z + FA.len / 2 + ST.z) / 2], (DECK + yo - 28) / 2, 20, yo - 28 - DECK, 20, M.dark);
  rig.outlet.push({ a: [xo, yo, FA.z + FA.len / 2], b: [xo, yo, ST.z], r: 28 }, { a: [xo, yo, ST.z], b: [ST.x - ST.rBase + 6, yo, ST.z], r: 28 });

  // --- KOMIN: cokół, trzon dolny (do płaszczyzny lotu), pierścień, trzon górny, pasy, pomost, sadza, wylot, lampa
  const sx = ST.x;
  const sz = ST.z;
  const PL = KOMPLEKS.planeY;
  Q.box([sx, sz], DECK + 20, ST.plinth, 40, ST.plinth, M.dark);
  Q.box([sx, sz], DECK + 42, ST.plinth - 30, 4, ST.plinth - 30, M.yellow);
  Q.cyl([sx, sz], (DECK + 40 + PL) / 2, ST.rBase, PL - (DECK + 40), M.pale);
  Q.cyl([sx, sz], PL, ST.rBase + 6, 14, M.rail);
  Q.cyl([sx, sz], (PL + ST.top) / 2, ST.rTop, ST.top - PL, M.pale);
  for (const y of [DECK + 300, DECK + 650]) Q.cyl([sx, sz], y, ST.rBase + 1, 6, M.rail);
  for (const y of [ST.top - 166, ST.top - 86]) Q.cyl([sx, sz], y, ST.rTop + 1, 26, M.yellow);
  Q.cyl([sx, sz], PL - 156, ST.rBase + 26, 8, M.yellow);                  // pomost (galeria)
  Q.cyl([sx, sz], ST.top - 22, ST.rTop + 1.5, 30, M.dark);                // sadza pod wylotem
  Q.cyl([sx, sz], ST.top - 4, ST.rTop + 8, 10, M.rail);                   // kołnierz wylotu
  Q.cyl([sx, sz], ST.top + 1, ST.mouthR, 4, M.black);                     // otwór wylotu
  Q.lamp([sx + ST.rTop + 10, sz], ST.top - 6, 10, M.red, 1.2, PB_FX.blink, 0.35, 0.5);
  rig.stack = { x: sx, z: sz, y0: DECK, y1: ST.top + 3, rBase: ST.rBase, plinth: ST.plinth };
}
