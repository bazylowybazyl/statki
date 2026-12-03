// src/3d/repair/repairDroneHeight.js
//
// WYSOKOŚĆ DRONÓW NAPRAWCZYCH W OBRAZIE (kamera pochylona i kamery 3D; audyt efektów pod kamerą pochyloną —
// docs/AUDYT-efekty-kamera-pochylona-2026-12-03.md, wiersz „drony naprawcze”). Tylko obraz: rig (src/game/repairRig.js)
// prowadzi drona na stałych wysokościach liczonych od płaszczyzny gry (dok 10, przelot 34, praca 7 j.), a okręty to modele
// z prawdziwą wysokością (pokład flagowca ~88 j., pancernika ~30 j.). Przy kamerze pochylonej punkt na wysokości z leży
// w kadrze 0,64·z wyżej, więc dron z samym z rigu rysował się pod pokładem, płasko jak naklejka. Tu z obrazu drona =
// pokład modelu pod nim + z rigu:
//   • POKŁAD (`ground`): `modelTopAt` celu i nosiciela (rejestr src/3d/modelHeight.js — strona i worker tak samo, bez
//     importów src/game) w środku drona i pod dziobem (płyta łaty nad komórką); przy pracy — pod dziobem (dron siedzi na
//     ranie), w locie — wyższa z próbek. Wygładzony per dron (τ `groundTau`), więc krawędź kadłuba nie szarpie.
//   • Poza obrysem modelu zapytanie oddaje zapas modułu modeli (GLB: połowa wysokości modelu, modele z budowniczego:
//     pokład), nie 0 — próbka równa odpowiedzi daleko poza kadłubem (`off`, raz na rig i klatkę) to „nie wiem”: pokład
//     zostaje (min(poprzedni, off)), zamiast skoczyć na zapas.
//   • PUŁAP PRZELOTU (`ceil`): najwyższa znana próbka pokładu przed dronem (wzdłuż kursu — w locie rig kieruje drona
//     wzdłuż ruchu), zasięg × udział przelotu, po stoku wznoszenia (`climbSlope`: próbka w odległości D liczy się jako
//     wysokość − D · stok — wznoszenie zaczyna się przed wieżą, bez skoku); rośnie szybko (tempo `ceilRiseRate`), opada
//     wolno (`ceilFallTau`) — dron idzie nad wieżą i mostkiem, nie po ich zboczach.
//   • UDZIAŁ PRZELOTU t = (z rigu − max(praca, dok)) / (przelot − max(praca, dok)) ∈ [0, 1]: z obrazu = pokład +
//     t · (pułap − pokład) + z rigu — start z doku na grzbiecie, wzniesienie, przelot górą, zejście do rany idą z ruchu
//     rigu (zejście w ostatnich 70 j. do celu, `_flyTo`).
// Z góry (`?izo=0`, `ModelHeight.active` fałsz) obraz tego nie woła — z = z rigu, bit w bit jak dawniej.
// Bez alokacji na klatkę: stan per rig w Float64Array (WeakMap rig → rekord; nowa tablica tylko przy nowym rigu albo
// większej liczbie dronów).

import { ModelHeight, modelTopAt } from '../modelHeight.js';
import { REPAIR_TUNE } from '../../data/repairDrones.js';

/** Strojenie wysokości (window.RepairDroneLook.height). */
export const REPAIR_DRONE_HEIGHT = {
  on: true,             // A/B: false — dawny obraz (z rigu wprost, efekty na płaszczyźnie) także przy kamerze pochylonej
  groundTau: 0.07,      // [s] wygładzenie pokładu pod dronem
  ceilRiseRate: 1400,   // [j/s] pułap przelotu w górę — najwyżej tyle (stok niżej daje ~0,7 · 900 = 630 j/s)
  ceilFallTau: 0.9,     // [s] pułap w dół (po minięciu wieży)
  // [j.] próbki pułapu przed dronem (× udział przelotu) — gęsto, żeby skoki celu między próbkami były małe
  ahead: Object.freeze([12, 30, 50, 75, 100, 130, 160, 195, 235, 280, 330, 385, 440]),
  climbSlope: 0.7,      // [j. / j.] stok wznoszenia: próbka w odległości D podnosi pułap o (wysokość − D · stok)
  offProbe: 5e5         // [j.] punkt daleko poza kadłubem: odpowiedź modułu modeli poza obrysem
};

/** Pola stanu drona w rekordzie rigu (Float64Array, STRIDE liczb na drona). */
export const REPAIR_HEIGHT_FIELD = Object.freeze({ GROUND: 0, CEIL: 1, SEEN: 2, Z: 3, WX: 4, WY: 5, STRIDE: 6 });
const F = REPAIR_HEIGHT_FIELD;
const EPS = 1e-3;

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function finiteOr(v, d) {
  return typeof v === 'number' && Number.isFinite(v) ? v : d;
}

/** Wysokości dronów wszystkich rigów (jedna na partię dronów). */
export class RepairDroneHeights {
  constructor() {
    this.frame = 0;
    this._rigs = new WeakMap();
  }

  /** Raz na klatkę renderu, przed rigami. */
  begin() {
    this.frame++;
  }

  /**
   * Rekord rigu na tę klatkę (cel, nosiciel, wysokości rigu). Zapas modułu modeli poza obrysem liczy się leniwie
   * (`_offs`) — rig bez dronów w powietrzu i bez zdarzeń nie pyta modeli.
   */
  rig(rig) {
    let rec = this._rigs.get(rig);
    const n = rig.drones ? rig.drones.length : 0;
    if (!rec) {
      rec = { a: new Float64Array(Math.max(4, n) * F.STRIDE), target: null, carrier: null, offT: 0, offC: 0, minOff: 0,
        offFrame: -1, cruiseZ: 0, lowZ: 0 };
      this._rigs.set(rig, rec);
    } else if (n * F.STRIDE > rec.a.length) {
      const a = new Float64Array(n * 2 * F.STRIDE);
      a.set(rec.a);
      rec.a = a;
    }
    rec.target = rig.target || null;
    rec.carrier = rig.carrier || null;
    const T = rig.tune || REPAIR_TUNE;
    const workZ = finiteOr(T.workZ, REPAIR_TUNE.workZ), dockZ = finiteOr(T.dockZ, REPAIR_TUNE.dockZ);
    rec.cruiseZ = finiteOr(T.cruiseZ, REPAIR_TUNE.cruiseZ);
    rec.lowZ = Math.max(workZ, dockZ);
    return rec;
  }

  // Odpowiedź modułu modeli daleko poza kadłubem (zapas), raz na rig i klatkę.
  _offs(rec) {
    if (rec.offFrame === this.frame) return;
    rec.offFrame = this.frame;
    const H = REPAIR_DRONE_HEIGHT;
    rec.offT = rec.target ? modelTopAt(rec.target, entX(rec.target) + H.offProbe, entY(rec.target)) : 0;
    rec.offC = rec.carrier && rec.carrier !== rec.target ? modelTopAt(rec.carrier, entX(rec.carrier) + H.offProbe, entY(rec.carrier)) : rec.offT;
    rec.minOff = Math.min(rec.offT, rec.offC);
  }

  /** Znany pokład modelu celu albo nosiciela w punkcie (x, y gry) — wyższy z dwóch; NaN, gdy punkt poza obrysem. */
  sample(rec, x, y) {
    this._offs(rec);
    let best = NaN;
    if (rec.target) {
      const t = modelTopAt(rec.target, x, y);
      if (Math.abs(t - rec.offT) > EPS) best = t;
    }
    if (rec.carrier && rec.carrier !== rec.target) {
      const c = modelTopAt(rec.carrier, x, y);
      if (Math.abs(c - rec.offC) > EPS && !(c <= best)) best = c;
    }
    return best;
  }

  /**
   * z obrazu drona `k` (świat), zapisany też w rekordzie (pole Z). (x, y) — środek drona w świecie gry, yaw — kurs w świecie
   * gry, lz — z rigu, working — praca przy komórce (pokład pod dziobem), nose — płyta przed środkiem [j.], dt — czas klatki.
   */
  drone(rec, k, x, y, yaw, lz, working, nose, dt) {
    const H = REPAIR_DRONE_HEIGHT;
    const a = rec.a, o = k * F.STRIDE;
    // narysowany w poprzedniej klatce (świeży wpis ma SEEN = 0 — nigdy, liczniki klatek od 1)
    const last = a[o + F.SEEN];
    const seen = last > 0 && last === this.frame - 1;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // Pokład: pod dziobem (płyta nad komórką) i w środku drona.
    const sn = this.sample(rec, x + c * nose, y + s * nose);
    const sc = this.sample(rec, x, y);
    let gt;
    if (working) gt = sn === sn ? sn : sc;
    else gt = sn === sn ? (sc === sc && sc > sn ? sc : sn) : sc;
    if (gt !== gt) gt = seen ? Math.min(a[o + F.GROUND], rec.minOff) : rec.minOff;
    let g = gt;
    if (seen && dt > 0) {
      const g0 = a[o + F.GROUND];
      g = g0 + (gt - g0) * (1 - Math.exp(-dt / H.groundTau));
    } else if (seen) g = a[o + F.GROUND];
    // Udział przelotu z wysokości rigu (dok / praca → 0, przelot → 1).
    const span = rec.cruiseZ - rec.lowZ;
    const t = span > 1e-6 ? clamp01((lz - rec.lowZ) / span) : 0;
    // Pułap przelotu: najwyższy znany pokład przed dronem (zasięg × t), po stoku wznoszenia — wieża w odległości D podnosi
    // pułap o (wysokość − D · stok), więc dron wznosi się płynnie, zanim do niej doleci, zamiast skoczyć.
    let ct = gt;
    if (t > 0) {
      const ah = H.ahead, k = H.climbSlope;
      for (let i = 0; i < ah.length; i++) {
        const D = ah[i] * t;
        const v = this.sample(rec, x + c * D, y + s * D) - D * k;
        if (v > ct) ct = v;
      }
    }
    let ceil = ct;
    if (seen) {
      const c0 = a[o + F.CEIL];
      ceil = c0;
      if (dt > 0) {
        // w górę ze stałym tempem (bez opóźnienia na stoku — wykładnik zostawał w tyle o tempo · τ i dron wchodził
        // w wieżę), w dół wolno
        if (ct > c0) ceil = Math.min(ct, c0 + H.ceilRiseRate * dt);
        else ceil = c0 + (ct - c0) * (1 - Math.exp(-dt / H.ceilFallTau));
      }
    }
    if (ceil < g) ceil = g;
    const z = g + t * (ceil - g) + lz;
    a[o + F.GROUND] = g;
    a[o + F.CEIL] = ceil;
    a[o + F.SEEN] = this.frame;
    a[o + F.Z] = z;
    a[o + F.WX] = x;
    a[o + F.WY] = y;
    return z;
  }

  /** Wygładzony pokład pod dronem `k` (po `drone` tej klatki). */
  ground(rec, k) {
    return rec.a[k * F.STRIDE + F.GROUND];
  }

  // Dron narysowany ostatnio najbliżej punktu (w ostatnich klatkach); -1 — żaden w promieniu `r`.
  _nearest(rec, x, y, r) {
    const a = rec.a, n = a.length / F.STRIDE;
    let best = -1, bd = r * r;
    for (let k = 0; k < n; k++) {
      const o = k * F.STRIDE;
      if (!(a[o + F.SEEN] > 0) || this.frame - a[o + F.SEEN] > 3) continue;
      const dx = a[o + F.WX] - x, dy = a[o + F.WY] - y;
      const d = dx * dx + dy * dy;
      if (d <= bd) { bd = d; best = k; }
    }
    return best;
  }

  /** Pokład w punkcie zdarzenia (odbudowana komórka): znany pokład, inaczej pokład pod najbliższym dronem, inaczej zapas. */
  deckAt(rec, x, y) {
    const v = this.sample(rec, x, y);
    if (v === v) return v;
    const k = this._nearest(rec, x, y, 120);
    return k >= 0 ? rec.a[k * F.STRIDE + F.GROUND] : rec.minOff;
  }

  /**
   * Wysokość zestrzelonego drona (zdarzenie DRONE_LOST w punkcie jego śmierci): z obrazu drona narysowanego tam
   * w ostatnich klatkach; bez niego — pokład w punkcie + wysokość pracy.
   */
  lostZ(rec, x, y) {
    const k = this._nearest(rec, x, y, 200);
    if (k >= 0) return rec.a[k * F.STRIDE + F.Z];
    return this.deckAt(rec, x, y) + rec.lowZ;
  }
}

function entX(e) {
  return e.pos && typeof e.pos.x === 'number' ? e.pos.x : (Number(e.x) || 0);
}

function entY(e) {
  return e.pos && typeof e.pos.y === 'number' ? e.pos.y : (Number(e.y) || 0);
}

/** Obraz z wysokością w tej klatce (kamera pochylona, kamery 3D) — rejestr modułu modeli. */
export function repairHeightActive() {
  return ModelHeight.active === true;
}
