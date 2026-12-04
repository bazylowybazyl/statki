// src/game/k7BerthFit.js
//
// STANOWISKO K-7 DOPASOWANE DO KADŁUBA (prośba użytkownika 2026-12-04: „jak gracz siedzi w Bellatorze, to slot jest dla
// Atlasa — trzeba to poprawić, bo chwytaki doku trzymają powietrze”). Stanowisko capital ma zamki pola w rozstawie
// Atlasa (470 j. od osi, ±760 wzdłuż) i wlewy paliwa Atlasa (K7_ATLAS_FUEL_PORTS) — przy krótszym albo węższym okręcie
// zamki stały obok burt, a ramiona paliwowe zawieszały złączki w powietrzu przed dziobem. Tu gra liczy z MASKI kadłuba
// (hullFootprint — żywe komórki siatki belek: zwężony dziób, rozwidlenia, rany) dopasowanie w układzie huba hali:
//   • zasięg kadłuba (`cx0`…`cx1` w poprzek, `cz0`…`cz1` wzdłuż) — zamki pola dosuwają się do burt i rozkładają na
//     długość kadłuba (obraz hali: haloPortK7.js, `_clampMatrix`);
//   • wlew dla każdego słupka paliwowego (`fx0, fz0` — słupek po stronie −1, `fx1, fz1` — +1): żywy teksel maski z
//     zapasem od brzegu (złączka na pancerzu, nie na krawędzi ani w szczelinie rozwidlonego dziobu) po stronie słupka,
//     w zasięgu ramienia SCARA (człony 300 + 280 j.), najbliżej odległości wygodnej; poza zasięgiem — najbliższy.
// Wynik idzie do POZY obsługi stanowiska (te same pola, NaN — brak okrętu: rozstaw i wlewy stanowiska), a poza
// dociera do obrazu hali (blok `ring` migawki) i źródeł pary (blok obsługi wejścia pyłu hal). Liczenie tylko przy
// zmianie (maska, położenie, kurs) — w doku raz. Czysty moduł (bez three i DOM).
import { hullFootprint, hullFootprintBit } from './hullFootprint.js';
import { hallToGameAffine, gameToHall } from './hallDustInput.js';
import { K7_ATLAS } from '../3d/haloRing/haloPortK7Layout.js';

export const K7_BERTH_FIT = Object.freeze({
  reachMin: 280,    // najbliżej barku słupka [j.] (ramię nie składa się nad samym słupkiem)
  reachMax: 550,    // najdalej (człony 300 + 280 = 580 — zapas na złączkę)
  reachPref: 470,   // odległość wygodna
  across: 440,      // środek okrętu w poprzek od osi stanowiska [j.] — dalej: okręt nie stoi na stanowisku
  along: 1150,      // wzdłuż od środka stanowiska
  endGap: 60        // okręt krótszy niż Atlas: koniec kadłuba tyle przed końcem Atlasa od strony słupków [j.]
});

/**
 * MIEJSCE OKRĘTU KRÓTSZEGO NIŻ ATLAS na stanowisku capital (fabuła — StoryGame._dockPlace, gra swobodna — dociąganie
 * zamkami pola w k7BerthService.js): środek przesunięty od środka stanowiska ku słupkom paliwowym tak, że koniec
 * kadłuba leży `endGap` przed końcem Atlasa — ramiona SCARA sięgają wtedy jego pancerza. Zwraca przesunięcie [j.] ≥ 0
 * dla długości `length` (Atlas i dłuższe — 0, środek jak dawniej); kierunek — `k7BerthShiftDir`.
 */
export function k7BerthShift(length, T = K7_BERTH_FIT) {
  const hl = Math.max(0, Number(length) || 0) * 0.5;
  return hl > 0 ? Math.max(0, K7_ATLAS.w * 0.5 - T.endGap - hl) : 0;
}

/** Kierunek przesunięcia wzdłuż z huba (+1 / −1): ku słupkom paliwowym stanowiska (`serviceAnchors`; brak — +1). */
export function k7BerthShiftDir(berth) {
  const a = berth && Array.isArray(berth.serviceAnchors) ? berth.serviceAnchors[0] : null;
  return a && a.z < berth.z ? -1 : 1;
}

/** Pola dopasowania w pozie obsługi (NaN — brak: rozstaw zamków i wlewy stanowiska). */
export const K7_BERTH_FIT_KEYS = Object.freeze(['fx0', 'fz0', 'fx1', 'fz1', 'cx0', 'cx1', 'cz0', 'cz1']);

/** Pozę bez dopasowania (okręt zjechał, obsługa zwinięta). */
export function clearK7BerthFit(pose) {
  if (!pose) return;
  for (let i = 0; i < K7_BERTH_FIT_KEYS.length; i++) pose[K7_BERTH_FIT_KEYS[i]] = NaN;
}

const _aff = { p0x: 0, p0y: 0, ax: 1, ay: 0, bx: 0, by: 1 };
const _h = { x: 0, z: 0 };
const _cache = new WeakMap();

/**
 * Dopasowanie stanowiska `berth` (układ hali: x, z, serviceAnchors) do okrętu `ship` w hali o ramie `frame` (rejestr:
 * owner.frame) ringu w miejscu `place` (kolider: `place`). Wynik w `out` (pola K7_BERTH_FIT_KEYS) i true; okręt poza
 * stanowiskiem albo bez maski — false (out bez zmian).
 */
export function k7BerthFit(ship, place, frame, berth, out, T = K7_BERTH_FIT) {
  if (!ship || ship.dead || !ship.pos || !place || !frame || !berth) return false;
  const px = Number(ship.pos.x), py = Number(ship.pos.y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
  hallToGameAffine(place, frame, _aff);
  gameToHall(_aff, px, py, _h);
  if (Math.abs(_h.x - berth.x) > T.across || Math.abs(_h.z - berth.z) > T.along) return false;
  const fp = hullFootprint(ship);
  if (!fp || !fp.cells) return false;
  const ang = Number(ship.angle) || 0;
  // pamięć: ta sama maska, położenie (do 0,5 j.) i kurs — wynik bez zmian
  let mem = _cache.get(ship);
  const key = `${berth.id}|${fp.version}|${Math.round(px * 2)}|${Math.round(py * 2)}|${ang.toFixed(4)}|${frame.origin.x}`;
  if (mem && mem.key === key) { copyFit(mem.fit, out); return true; }
  if (!mem) { mem = { key: '', fit: {} }; _cache.set(ship, mem); }
  // układ kadłuba → gra (jak HullBodies.nodeWorld): θ = −(angle + rot), gra = poza + (c·X − s·Y, −(s·X + c·Y))
  const th = -(ang + fp.rot);
  const c = Math.cos(th), s = Math.sin(th);
  const anchors = Array.isArray(berth.serviceAnchors) ? berth.serviceAnchors : [];
  let cx0 = Infinity, cx1 = -Infinity, cz0 = Infinity, cz1 = -Infinity;
  const best = [null, null];   // [słupek −1, słupek +1]: { x, z, score }
  const near = [null, null];   // poza zasięgiem — najbliższy
  for (let j = 1; j < fp.H - 1; j++) {
    for (let i = 1; i < fp.W - 1; i++) {
      if (!hullFootprintBit(fp, i, j)) continue;
      const X = fp.x0 + (i + 0.5) * fp.tx;
      const Y = fp.y0 + (j + 0.5) * fp.ty;
      gameToHall(_aff, px + c * X - s * Y, py - (s * X + c * Y), _h);
      const hx = _h.x, hz = _h.z;
      if (hx < cx0) cx0 = hx;
      if (hx > cx1) cx1 = hx;
      if (hz < cz0) cz0 = hz;
      if (hz > cz1) cz1 = hz;
      // wlew: teksel z sąsiadami (złączka na pancerzu, nie na krawędzi ani nad szczeliną)
      if (!hullFootprintBit(fp, i - 1, j) || !hullFootprintBit(fp, i + 1, j) || !hullFootprintBit(fp, i, j - 1) || !hullFootprintBit(fp, i, j + 1)) continue;
      for (let k = 0; k < anchors.length && k < 4; k++) {
        const a = anchors[k];
        const slot = a.side < 0 ? 0 : 1;
        if ((hx - berth.x) * a.side < -fp.tx) continue;   // po stronie słupka
        const d = Math.sqrt((hx - a.x) * (hx - a.x) + (hz - a.z) * (hz - a.z));
        if (d >= T.reachMin && d <= T.reachMax) {
          const score = Math.abs(d - T.reachPref);
          if (!best[slot] || score < best[slot].score) best[slot] = { x: hx, z: hz, score };
        } else if (!near[slot] || d < near[slot].score) near[slot] = { x: hx, z: hz, score: d };
      }
    }
  }
  if (!(cx1 >= cx0)) return false;
  const f = mem.fit;
  const p0 = best[0] || near[0], p1 = best[1] || near[1];
  f.fx0 = p0 ? p0.x : NaN; f.fz0 = p0 ? p0.z : NaN;
  f.fx1 = p1 ? p1.x : NaN; f.fz1 = p1 ? p1.z : NaN;
  f.cx0 = cx0; f.cx1 = cx1; f.cz0 = cz0; f.cz1 = cz1;
  mem.key = key;
  copyFit(f, out);
  return true;
}

function copyFit(f, out) {
  for (let i = 0; i < K7_BERTH_FIT_KEYS.length; i++) { const k = K7_BERTH_FIT_KEYS[i]; out[k] = f[k]; }
}
