// src/render/zoneFleetMotion.js — RUCH OKRĘTÓW FLOT NA MAPIE STREFY (obraz, nie rozgrywka).
//
// Słowa użytkownika (2026-12-01): „a same statki — obecnie latają jako zbita kupa — da się zrobić, żeby były trochę
// bardziej »fizyczne«?”. Flota w rozgrywce zostaje JEDNYM punktem (`src/game/sector/sectorFleets.js`: położenie, kurs,
// prędkość, siła, wykrycie, przechwycenie, zapis). Ten moduł liczy WYŁĄCZNIE obraz: każdy okręt to własne ciało
// (położenie, prędkość, kurs) WZGLĘDEM punktu floty, które goni swoje miejsce w szyku z bezwładnością swojej klasy.
//
//   • JEDNOSTKA `u` = px LOGICZNY przy skali ikon 1 (jak przesunięcia szyku i długości `MAP_HULLS`). Na ekranie
//     przesunięcie × `zoneShipScale(z)` — szyk rośnie z przybliżeniem jak ikony. Dynamika liczy się w skali lotu:
//     1 u = `MOTION_LY_PER_U` ly (zoom lotu 190 px / ly, skala ikon 1,15), więc prędkość floty [ly/s] / `MOTION_LY_PER_U`
//     to prędkość w u/s — przy zoomie lotu ruch okrętu i floty mają na ekranie te same proporcje co w modelu.
//   • UKŁAD FLOTY: stan okrętu to przesunięcie i prędkość WZGLĘDEM punktu floty (osie strefy, bez obrotu). Zmiana
//     prędkości floty ΔV działa na okręty jak siła bezwładności (v −= ΔV): okręt przyspiesza najwyżej `acc` swojej
//     klasy, więc przy ruszaniu ciężkie zostają z tyłu, przy hamowaniu grupa się zbija, potem rozluźnia.
//   • MIEJSCE W SZYKU (`formationLayout`): kształt wg rodzaju floty — konwój: kolumna frachtowców z eskortą na
//     skrzydłach, patrol: klin, piraci: luźna wataha; miejsca obracają się kursem floty (w zakręcie zewnętrzne okręty
//     nie nadążają — szyk się rozciąga). Postój (prędkość floty bliska 0): szyk luźniejszy, okręty krążą powoli
//     wokół miejsc (`wander`) — flota przy układzie nie zamiera.
//   • STEROWANIE: sprężyna krytyczna do miejsca (z prędkością miejsca), przyspieszenie przycięte w osiach okrętu
//     (wzdłuż kursu `acc`, hamowanie i bok — części `acc`), prędkość względem przestrzeni ≤ `vMax` floty, kurs za
//     wektorem prędkości z limitem obrotu `turn`; okręty tej samej floty odpychają się przy zbliżeniu (`sep`).
//   • KROK STAŁY `MOTION.h` z akumulatorem i interpolacją do chwili klatki — ten sam ciąg widoków (oba tryby renderu)
//     daje ten sam obraz; worker pomija strony, a przyrost czasu bierze się z zegara strefy (`view.time`). Przerwa
//     > `MOTION.maxGap`, cofnięcie czasu, skok punktu floty, flota wchodząca w kadr (wiersz „zimny”) → okręty od razu
//     na miejscach, bez lotu przez mapę (`snapped[wiersz]` — obraz czyści wtedy ogony okrętów).
//
// Moduł czysty: bez three, DOM i `window`; bez alokacji w `update`; losowość tylko z ziaren podanych przez
// wołającego (`hashU32` z id floty), nigdy `Math.random`. Stałe ruchu w nazwanych tabelach (`SHIP_MOTION` — klasa
// okrętu, `FLEET_MOTION` — rodzaj floty, `MOTION` — wspólne).

import { zoneShipScale, ZONE_SHIP_SCALE } from './zoneScreen.js';

/**
 * Długość ikony okrętu [u] — wpis obrazu (`MAP_HULLS` w `src/3d/sector/zoneFleets.js` bierze długość stąd; plik
 * sylwetki zostaje tam). Nowy klucz sylwetki = wpis tu i tam.
 */
export const MAP_HULL_LEN = Object.freeze({
  atlas: 24,
  'terra:fregata': 7,
  'terra:niszczyciel': 9,
  'terra:pancernik': 12,
  'terra:lotniskowiec': 13,
  'piraci:fregata': 7,
  'piraci:niszczyciel': 9,
  'piraci:pancernik': 12,
  prom: 6,
  kontenerowiec: 9,
  frachtowiec: 9.5,
  ciezki: 10.5
});

/** ly na jednostkę u w skali lotu (zoom 190 px logicznych / ly, skala ikon `zoneShipScale(190)`). */
export const MOTION_LY_PER_U = zoneShipScale(ZONE_SHIP_SCALE.flight) / ZONE_SHIP_SCALE.flight;

/**
 * Bezwładność wg KLASY okrętu: `agi` — przyspieszenie jako wielokrotność manewru FLOTY (`kindAccU`: większe z
 * przyspieszenia rodzaju i przyspieszenia w najostrzejszym zakręcie prędkość · obrót — `FLEET_KINDS`; patrol
 * ~13,5 u/s², konwój ~7, piraci ~19,5), `w` — sztywność sprężyny do miejsca [rad/s] (stały uchyb przy
 * przyspieszeniu floty A to A / w²: lżejsze trzymają miejsce, ciężkie zostają z tyłu i wychodzą na zewnątrz
 * zakrętu), `turn` — obrót kadłuba [rad/s] (najmniej `MOTION.turnMinMul` × obrót floty), `ff` — część
 * przyspieszenia floty, którą okręt przewiduje (reszta zostaje uchybem: zwinne nadążają, ciężkie zostają z tyłu przy
 * ruszaniu i wychodzą na zewnątrz zakrętu). Fregata zwinna, pancernik i lotniskowiec ciężkie, frachtowce ociężałe.
 */
export const SHIP_MOTION = Object.freeze({
  fregata: Object.freeze({ agi: 2.4, w: 1.4, turn: 2.4, ff: 0.7 }),
  niszczyciel: Object.freeze({ agi: 2.1, w: 1.1, turn: 1.7, ff: 0.45 }),
  pancernik: Object.freeze({ agi: 1.8, w: 0.75, turn: 0.95, ff: 0.15 }),
  lotniskowiec: Object.freeze({ agi: 1.7, w: 0.7, turn: 0.85, ff: 0.1 }),
  prom: Object.freeze({ agi: 2.0, w: 1.1, turn: 1.6, ff: 0.5 }),
  kontenerowiec: Object.freeze({ agi: 1.8, w: 0.85, turn: 1.0, ff: 0.25 }),
  frachtowiec: Object.freeze({ agi: 1.75, w: 0.8, turn: 0.95, ff: 0.2 }),
  ciezki: Object.freeze({ agi: 1.65, w: 0.72, turn: 0.85, ff: 0.15 }),
  atlas: Object.freeze({ agi: 1.8, w: 0.85, turn: 1.0, ff: 0.3 })
});

/**
 * Szyk wg RODZAJU floty [× średnia długość okrętu]: `along` / `side` — odstęp środków wzdłuż kursu i w bok, `jit` —
 * rozrzut miejsca (część odstępu), `idleLoose` — rozluźnienie na postoju, `wander` — promień krążenia wokół miejsca
 * na postoju [× odstęp], `vMaxMul` — najwyższa prędkość okrętu względem przestrzeni [× prędkość floty].
 */
export const FLEET_MOTION = Object.freeze({
  trade: Object.freeze({ along: 1.65, side: 1.05, jit: 0.08, idleLoose: 0.12, wander: 0.22, vMaxMul: 1.45 }),
  patrol: Object.freeze({ along: 1.2, side: 1.5, jit: 0.12, idleLoose: 0.12, wander: 0.26, vMaxMul: 1.5 }),
  pirate: Object.freeze({ along: 1.9, side: 1.9, jit: 0.3, idleLoose: 0.18, wander: 0.4, vMaxMul: 1.55 })
});

/** Wspólne stałe modelu. */
export const MOTION = Object.freeze({
  /** Krok stały [s] i najwięcej kroków na klatkę (dłuższa przerwa → okręty na miejscach). */
  h: 1 / 120,
  maxSteps: 30,
  /** Przerwa zegara [s], po której okręty stają na miejscach (otwarcie mapy, przejście, przewinięcie). */
  maxGap: 0.25,
  /** Skok punktu floty: ponad (prędkość + `jumpSpeed`) · dt · 3 + `jumpLy` [ly] w jednej klatce → na miejsca. */
  jumpSpeed: 0.05,
  jumpLy: 0.08,
  /** Promień szyku najwyżej [u] (zoom lotu: 1 u = 1,15 px; atak / kontakt 0,35 ly = 66 px) i najmniejsze ściśnięcie. */
  radiusMax: 30,
  minSquash: 0.5,
  /** Tłumienie sprężyny (1 = krytyczne). */
  zeta: 0.95,
  /** Hamowanie i przyspieszenie w bok [× acc] — ciężki okręt zakręca łukiem. */
  brake: 0.7,
  side: 0.95,
  /** Obrót kadłuba najmniej × obrót rodzaju floty. */
  turnMinMul: 1.6,
  /** Odpychanie: odległość środków < (len_i + len_j) / 2 · `sepK` → przyspieszenie do `sepAcc` [u/s²]. */
  sepK: 1.15,
  sepAcc: 40,
  /** Kurs za prędkością: składnik kursu floty [u/s] dodawany do wektora (na postoju okręty patrzą w kurs floty). */
  hdBias: 2.2,
  /** Postój: prędkość floty / prędkość rodzaju poniżej `idleLo` — pełny, powyżej `idleHi` — lot. */
  idleLo: 0.08,
  idleHi: 0.35,
  /** Krążenie w locie [u] (drobne życie szyku) i pulsacja krążenia [rad/s] (min, rozrzut; zwrot wspólny dla floty — sąsiedzi się nie krzyżują). */
  wanderMove: 0.9,
  wanderW: 0.1,
  wanderWSpread: 0.03,
  /** Okręt dalej od miejsca niż (promień szyku · `snapR` + `snapAdd`) [u] → na miejsce (np. zmiana składu). */
  snapR: 4,
  snapAdd: 30,
  /** Ciąg (poświata dysz, ogon): wygładzanie [1/s]. */
  thrRate: 4,
  /**
   * Zoom logiczny [jednostki ekranu / ly], poniżej którego obraz nie liczy ruchu (wszystkie wiersze zimne — okręty po
   * kilka px, cały sektor w kadrze: ~0,27 ms CPU klatki przy 60 Hz za ruch, którego nie widać); powyżej — okręty od razu
   * na miejscach. Zoom lotu 190, cała mapa ~7.
   */
  simZoomMin: 30,
  /**
   * Grupy rozsunięte (spotkanie flot: kontakt ≤ 0,35 ly ≈ 58 u — dwie floty i Atlas lądowały w jednej kupie): floty w
   * kadrze, których szyki nachodzą (odległość punktów < (R_a + R_b) · `groupSepK`, R — promień szyku), przesuwają CAŁE
   * miejsca szyku od siebie — mniejsza flota bardziej, od Atlasa (promień `groupAtlasR` u, nieruchomy — punkt gracza)
   * odsuwa się sama flota; przesunięcie najwyżej `groupMax` × R, dochodzi do celu z szybkością `groupRate` [1/s].
   * Punkty flot (rozgrywka, kółka nakładki) bez zmian — przesuwa się tylko obraz okrętów.
   */
  groupSepK: 1.0,
  groupMax: 0.85,
  groupRate: 1.2,
  groupAtlasR: 16
});

const ESCORTS = new Set(['fregata', 'niszczyciel', 'pancernik', 'lotniskowiec']);

/** Klasa okrętu z klucza sylwetki (`terra:fregata` → `fregata`). */
export function hullClassOf(key) {
  const s = String(key);
  const i = s.indexOf(':');
  return i >= 0 ? s.slice(i + 1) : s;
}

/** Liczba 0..1 z ziarna u32 i soli (mieszanie bitów; deterministyczne). */
export function seed01(seed, salt) {
  let x = (Math.imul((seed >>> 0) ^ Math.imul(salt + 1, 0x9e3779b1), 0x85ebca6b) >>> 0);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return x / 4294967296;
}

const lenOf = (k) => MAP_HULL_LEN[k] || 8;

/**
 * Miejsca w szyku [u, x wzdłuż kursu, y w bok — osie gry] dla składu `keys` (kolejność `fleetComposition`: okręty
 * prowadzące pierwsze) i rodzaju floty. `seeds[i]` — ziarno okrętu (rozrzut miejsca). Środek ciężkości w punkcie
 * floty; za duży szyk ściśnięty do `MOTION.radiusMax` (najwyżej do `minSquash`). Zwraca { off: Float64Array(2n),
 * radius [u] — z połową długości okrętu }.
 */
export function formationLayout(kind, keys, seeds) {
  const n = keys.length;
  const off = new Float64Array(2 * n);
  if (!n) return { off, radius: 0 };
  const P = FLEET_MOTION[kind] || FLEET_MOTION.patrol;
  const sd = (i, salt) => (seeds && seeds[i] != null ? seed01(seeds[i], salt) : 0.5);
  let avg = 0;
  for (let i = 0; i < n; i++) avg += lenOf(keys[i]);
  avg /= n;
  const put = (i, x, y) => {
    const jx = (sd(i, 1) - 0.5) * 2 * P.jit;
    const jy = (sd(i, 2) - 0.5) * 2 * P.jit;
    off[2 * i] = x + jx * avg * P.along;
    off[2 * i + 1] = y + jy * avg * P.side;
  };
  if (kind === 'trade') {
    // kolumna frachtowców (dwie przy > 4), eskorta: niszczyciel na czele, fregaty parami na skrzydłach
    const fr = [];
    const es = [];
    for (let i = 0; i < n; i++) (ESCORTS.has(hullClassOf(keys[i])) ? es : fr).push(i);
    let fAvg = 0;
    for (const i of fr) fAvg += lenOf(keys[i]);
    fAvg = fr.length ? fAvg / fr.length : avg;
    const sx = fAvg * P.along;
    const sy = fAvg * P.side;
    const cols = fr.length > 4 ? 2 : 1;
    const rows = Math.max(1, Math.ceil(fr.length / cols));
    fr.forEach((i, k) => {
      const r = Math.floor(k / cols);
      const c = k % cols;
      put(i, -r * sx - (cols === 2 && c === 1 ? sx * 0.3 : 0), cols === 2 ? (c - 0.5) * sy : 0);
    });
    let e0 = 0;
    if (es.length && hullClassOf(keys[es[0]]) !== 'fregata') { put(es[0], sx * 1.1, 0); e0 = 1; }
    const wing = (cols === 2 ? sy * 0.5 : 0) + sy * 1.7 + avg * 0.5;
    const pairs = Math.max(1, Math.ceil((es.length - e0) / 2));
    for (let k = e0; k < es.length; k++) {
      const j = k - e0;
      const pr = Math.floor(j / 2);
      const side = j % 2 ? 1 : -1;
      const u = pairs > 1 ? pr / (pairs - 1) : 0.5;
      put(es[k], sx * 0.35 + (-(rows - 1) * sx - sx * 0.7) * u, side * wing);
    }
  } else if (kind === 'pirate') {
    // luźna wataha: prowadzący z przodu, reszta po spirali (słonecznik) z rozrzutem, wydłużona wzdłuż kursu
    const sp = avg * P.along;
    put(0, sp * 0.7, 0);
    const rot = sd(0, 3) * Math.PI * 2;
    for (let i = 1; i < n; i++) {
      const rr = sp * 0.62 * Math.sqrt(i + 0.3) * (0.85 + 0.3 * sd(i, 4));
      const a = rot + i * 2.39996 + (sd(i, 5) - 0.5) * 0.6;
      put(i, Math.cos(a) * rr * 1.15 - sp * 0.3, Math.sin(a) * rr);
    }
  } else {
    // klin: prowadzący na czele, rzędy coraz szersze (najwyżej `wMax`), co drugi przesunięty w bok
    const sx = avg * P.along;
    const sy = avg * P.side;
    const wMax = Math.max(3, Math.ceil(Math.sqrt(n * 1.1)));
    put(0, 0, 0);
    let i = 1;
    for (let r = 1; i < n; r++) {
      const w = Math.min(n - i, Math.min(r + 1, wMax));
      for (let k = 0; k < w; k++, i++) put(i, -r * sx, (k - (w - 1) / 2) * sy + (r % 2 ? 0.25 * sy : 0));
    }
  }
  const relax = () => {
    // miejsca nie bliżej niż odległość odpychania (inaczej okręt i sąsiad wiecznie się przepychają)
    for (let it = 0; it < 40; it++) {
      let moved = false;
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          const dx = off[2 * b] - off[2 * a];
          const dy = off[2 * b + 1] - off[2 * a + 1];
          const dmin = (lenOf(keys[a]) + lenOf(keys[b])) * 0.5 * MOTION.sepK * 1.08;
          const d2 = dx * dx + dy * dy;
          if (d2 >= dmin * dmin) continue;
          const d = Math.sqrt(d2);
          const nx = d > 1e-6 ? dx / d : Math.cos(a + b);
          const ny = d > 1e-6 ? dy / d : Math.sin(a + b);
          const push = (dmin - d) * 0.5;
          off[2 * a] -= nx * push; off[2 * a + 1] -= ny * push;
          off[2 * b] += nx * push; off[2 * b + 1] += ny * push;
          moved = true;
        }
      }
      if (!moved) break;
    }
  };
  relax();
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) { cx += off[2 * i]; cy += off[2 * i + 1]; }
  cx /= n;
  cy /= n;
  let rad = 0;
  for (let i = 0; i < n; i++) {
    off[2 * i] -= cx;
    off[2 * i + 1] -= cy;
    rad = Math.max(rad, Math.sqrt(off[2 * i] ** 2 + off[2 * i + 1] ** 2) + lenOf(keys[i]) * 0.5);
  }
  if (rad > MOTION.radiusMax) {
    const s = Math.max(MOTION.minSquash, MOTION.radiusMax / rad);
    for (let i = 0; i < 2 * n; i++) off[i] *= s;
    relax();
    rad = 0;
    for (let i = 0; i < n; i++) rad = Math.max(rad, Math.sqrt(off[2 * i] ** 2 + off[2 * i + 1] ** 2) + lenOf(keys[i]) * 0.5);
  }
  return { off, radius: rad };
}

/** Promień kółka floty [u] (nakładka 2D): szyk + zapas na luz w zakręcie i na postoju. */
export function formationMarkRadius(radius) {
  return radius * 1.12 + 4;
}

/**
 * Pamięć promieni szyku dla nakładki 2D (bez obrazu GPU): `get(f)` → promień kółka [u] floty z jej składu;
 * przeliczany tylko przy zmianie rodzaju / siły floty (`classesOf(f)` — np. `fleetComposition` gry, wołane wtedy raz;
 * odczyt bez alokacji). Promień bez ziaren rozrzutu — obraz liczy go z ziarnami, różnica w granicach zapasu kółka.
 */
export function createFormationRadiusCache(classesOf) {
  const memo = new Map();
  return {
    get(f) {
      let r = memo.get(f.id);
      if (r && r.kind === f.kind && r.strength === f.strength) return r.radius;
      const fam = f.kind === 'pirate' ? 'piraci' : 'terra';
      const keys = classesOf(f).map((c) => (MAP_HULL_LEN[`${fam}:${c}`] ? `${fam}:${c}` : c));
      r = { kind: f.kind, strength: f.strength, radius: formationMarkRadius(formationLayout(f.kind, keys, null).radius) };
      memo.set(f.id, r);
      return r.radius;
    }
  };
}

const wrapPi = (a) => {
  a %= Math.PI * 2;
  if (a > Math.PI) a -= Math.PI * 2;
  else if (a < -Math.PI) a += Math.PI * 2;
  return a;
};

/**
 * Stan ruchu okrętów wszystkich wierszy (flot). `rows[r]` = { kind, keys, seeds, speed, accel, turn } — prędkość
 * [ly/s], przyspieszenie [ly/s²] i obrót [rad/s] RODZAJU floty (`FLEET_KINDS`).
 * Wynik klatki (interpolowany do chwili klatki): `ox / oy` [u] — przesunięcie okrętu od punktu floty (osie gry),
 * `hd` — kurs, `thr` — ciąg 0..1; `rowStart[r]` — pierwszy okręt wiersza; `snapped[r]` — 1, gdy w tej klatce okręty
 * wiersza stanęły na miejscach.
 */
export class FleetMotion {
  constructor(rows) {
    const R = rows.length;
    this.rowCount = R;
    this.rowStart = new Int32Array(R + 1);
    let S = 0;
    for (let r = 0; r < R; r++) { this.rowStart[r] = S; S += rows[r].keys.length; }
    this.rowStart[R] = S;
    this.count = S;
    // na okręt: miejsce w szyku, stałe klasy, stan, poprzedni stan (interpolacja), wynik
    this.fx = new Float64Array(S); this.fy = new Float64Array(S);
    this.len = new Float64Array(S); this.acc = new Float64Array(S); this.w = new Float64Array(S); this.turn = new Float64Array(S); this.ff = new Float64Array(S);
    this.wph = new Float64Array(S); this.ww = new Float64Array(S);
    this.px = new Float64Array(S); this.py = new Float64Array(S); this.vx = new Float64Array(S); this.vy = new Float64Array(S);
    this.h = new Float64Array(S); this.th = new Float64Array(S);
    this.qx = new Float64Array(S); this.qy = new Float64Array(S); this.qh = new Float64Array(S);
    this.ax = new Float64Array(S); this.ay = new Float64Array(S);
    this.ox = new Float32Array(S); this.oy = new Float32Array(S); this.hd = new Float32Array(S); this.thr = new Float32Array(S);
    // na wiersz
    this.radius = new Float64Array(R);
    this.spacing = new Float64Array(R);
    this.kindSpeedU = new Float64Array(R);
    this.vMaxMul = new Float64Array(R);
    this.idleLoose = new Float64Array(R);
    this.wanderK = new Float64Array(R);
    this.cold = new Uint8Array(R).fill(1);
    this.snapped = new Uint8Array(R);
    this.lastX = new Float64Array(R); this.lastY = new Float64Array(R);
    this.lastVx = new Float64Array(R); this.lastVy = new Float64Array(R); this.lastH = new Float64Array(R);
    this.idle = new Float64Array(R);
    this.omega = new Float64Array(R);
    this.fAx = new Float64Array(R); this.fAy = new Float64Array(R);
    /** Przesunięcie grupy [u, osie strefy] i jego cel (`MOTION.groupSepK`); Atlas: x, y [ly], widoczny. */
    this.gx = new Float64Array(R); this.gy = new Float64Array(R);
    this.gtx = new Float64Array(R); this.gty = new Float64Array(R);
    this.obs = new Float64Array(3);
    this.alive = new Int32Array(R);
    /**
     * Wymiana liczb z metodami kroku przez tablice (argument double wywołania niewklejonego V8 pakuje w HeapNumber —
     * alokacja na okręt i krok): `_s` — miejsce z `_slot` (x, y, vx, vy [u, u/s]), `_p` — kurs floty H, cos H, sin H,
     * chwila kroku t, prędkość floty Vx, Vy [u/s], Atlas względem punktu floty ax, ay [u] i flaga (odpychanie okrętów).
     */
    this._s = new Float64Array(4);
    this._p = new Float64Array(9);
    this.t = NaN;
    this.accT = 0;
    this.steps = 0;
    for (let r = 0; r < R; r++) {
      const spec = rows[r];
      const P = FLEET_MOTION[spec.kind] || FLEET_MOTION.patrol;
      const lay = formationLayout(spec.kind, spec.keys, spec.seeds);
      this.radius[r] = lay.radius;
      let avg = 0;
      for (const k of spec.keys) avg += lenOf(k);
      avg = spec.keys.length ? avg / spec.keys.length : 8;
      this.spacing[r] = avg * Math.min(P.along, P.side);
      this.kindSpeedU[r] = (Number(spec.speed) || 0.15) / MOTION_LY_PER_U;
      const kTurn = Number(spec.turn) || 0.5;
      const kindAccU = Math.max(Number(spec.accel) || 0.05, (Number(spec.speed) || 0.15) * kTurn) / MOTION_LY_PER_U;
      this.vMaxMul[r] = P.vMaxMul;
      this.idleLoose[r] = P.idleLoose;
      this.wanderK[r] = P.wander;
      this.alive[r] = spec.keys.length;
      for (let k = 0; k < spec.keys.length; k++) {
        const i = this.rowStart[r] + k;
        const key = spec.keys[k];
        const M = SHIP_MOTION[hullClassOf(key)] || SHIP_MOTION.niszczyciel;
        this.fx[i] = lay.off[2 * k];
        this.fy[i] = lay.off[2 * k + 1];
        this.len[i] = lenOf(key);
        this.acc[i] = kindAccU * M.agi;
        this.w[i] = M.w;
        this.ff[i] = M.ff;
        this.turn[i] = Math.max(M.turn, kTurn * MOTION.turnMinMul);
        const sd = spec.seeds && spec.seeds[k] != null ? spec.seeds[k] : (r * 7919 + k * 104729) >>> 0;
        this.wph[i] = seed01(sd, 11) * Math.PI * 2;
        this.ww[i] = (MOTION.wanderW + MOTION.wanderWSpread * seed01(sd, 12)) * (seed01(spec.seeds && spec.seeds[0] != null ? spec.seeds[0] : r, 13) < 0.5 ? -1 : 1);
      }
    }
  }

  /** Miejsce okrętu `i` wiersza `r` w chwili `_p[3]` (kurs floty z `_p`) → `this._s` (położenie i prędkość miejsca). */
  _slot(r, i) {
    const P = this._p;
    const c = P[1];
    const s = P[2];
    const t = P[3];
    const loose = 1 + this.idleLoose[r] * this.idle[r];
    const lx = this.fx[i] * loose;
    const ly = this.fy[i] * loose;
    const sx = lx * c - ly * s;
    const sy = lx * s + ly * c;
    const om = this.omega[r];
    const A = MOTION.wanderMove + this.idle[r] * this.wanderK[r] * this.spacing[r];
    const ph = this.ww[i] * t + this.wph[i];
    const cw = Math.cos(ph);
    const sw = Math.sin(ph);
    const o = this._s;
    o[0] = sx + A * cw + this.gx[r];
    o[1] = sy + A * 0.8 * sw + this.gy[r];
    o[2] = -om * sy - A * sw * this.ww[i];
    o[3] = om * sx + A * 0.8 * cw * this.ww[i];
  }

  _snapRow(r) {
    const H = this._p[0];
    for (let i = this.rowStart[r]; i < this.rowStart[r + 1]; i++) {
      this._slot(r, i);
      const o = this._s;
      this.px[i] = this.qx[i] = o[0];
      this.py[i] = this.qy[i] = o[1];
      this.vx[i] = o[2];
      this.vy[i] = o[3];
      this.h[i] = this.qh[i] = H;
      this.th[i] = 0.4 * (1 - this.idle[r]);
    }
    this.snapped[r] = 1;
  }

  /** Atlas (punkt statku gracza [ly]) jako przeszkoda dla grup flot; `on` = 0 — brak (podgląd mapy z układu). */
  setAtlas(x, y, on) {
    const o = this.obs;
    o[0] = x; o[1] = y; o[2] = on ? 1 : 0;
  }

  /** Cele przesunięć grup (`gtx / gty`) z punktów flot w kadrze i Atlasa — bez alokacji. */
  _groupTargets(X, Y, act, m) {
    const K = MOTION_LY_PER_U;
    const gtx = this.gtx;
    const gty = this.gty;
    gtx.fill(0);
    gty.fill(0);
    const R = this.radius;
    for (let a = 0; a < m; a++) {
      if (!act[a]) continue;
      for (let b = a + 1; b < m; b++) {
        if (!act[b]) continue;
        const dx = (X[b] - X[a]) / K;
        const dy = (Y[b] - Y[a]) / K;
        const sep = (R[a] + R[b]) * MOTION.groupSepK;
        const d2 = dx * dx + dy * dy;
        if (d2 >= sep * sep) continue;
        const d = Math.sqrt(d2);
        let nx;
        let ny;
        if (d > 1e-6) { nx = dx / d; ny = dy / d; } else { const an = (a * 7 + b * 13) * 2.39996; nx = Math.cos(an); ny = Math.sin(an); }
        const ov = sep - d;
        // mniejsza flota ustępuje bardziej
        const sa = R[b] / (R[a] + R[b]);
        gtx[a] -= nx * ov * sa; gty[a] -= ny * ov * sa;
        gtx[b] += nx * ov * (1 - sa); gty[b] += ny * ov * (1 - sa);
      }
    }
    const o = this.obs;
    for (let r = 0; r < m; r++) {
      if (!act[r]) continue;
      if (o[2]) {
        const dx = (X[r] - o[0]) / K;
        const dy = (Y[r] - o[1]) / K;
        const sep = (R[r] + MOTION.groupAtlasR) * MOTION.groupSepK;
        const d2 = dx * dx + dy * dy;
        if (d2 < sep * sep) {
          const d = Math.sqrt(d2);
          let nx;
          let ny;
          if (d > 1e-6) { nx = dx / d; ny = dy / d; } else { const an = r * 2.39996; nx = Math.cos(an); ny = Math.sin(an); }
          gtx[r] += nx * (sep - d); gty[r] += ny * (sep - d);
        }
      }
      const g = Math.sqrt(gtx[r] * gtx[r] + gty[r] * gty[r]);
      const gm = R[r] * MOTION.groupMax;
      if (g > gm) { gtx[r] *= gm / g; gty[r] *= gm / g; }
    }
  }

  /**
   * Klatka: `t` — zegar strefy [s]; `X, Y, HD, SP` — punkt floty (ly), kurs, prędkość [ly/s] w kolejności wierszy
   * (n pierwszych); `act[r]` — 1, gdy wiersz liczony (w kadrze), 0 — zimny (stanie na miejscach przy wejściu);
   * `alive[r]` — okręty bez strat (odpychają się tylko żywe). Bez alokacji.
   */
  update(t, X, Y, HD, SP, act, alive, n) {
    const m = Math.min(n, this.rowCount);
    const snapped = this.snapped;
    snapped.fill(0);
    let dtRaw = Number.isFinite(this.t) ? t - this.t : -1;
    const snapAll = !(dtRaw >= 0) || dtRaw > MOTION.maxGap;
    if (snapAll) dtRaw = 0;
    this.t = t;
    const h = MOTION.h;
    let steps = 0;
    if (!snapAll) {
      this.accT += dtRaw;
      steps = Math.floor(this.accT / h);
      if (steps > MOTION.maxSteps) { steps = MOTION.maxSteps; this.accT = 0; } else this.accT -= steps * h;
    } else this.accT = 0;
    this.steps = steps;
    const al = this.accT / h;
    const K = MOTION_LY_PER_U;
    this._groupTargets(X, Y, act, m);
    const kg = 1 - Math.exp(-dtRaw * MOTION.groupRate);
    for (let r = 0; r < m; r++) {
      if (alive) this.alive[r] = Math.max(0, alive[r] | 0);
      const x = X[r];
      const y = Y[r];
      const H = HD[r];
      const sp = Math.max(0, Number(SP[r]) || 0);
      if (!act[r]) { this.cold[r] = 1; continue; }
      const Vx = (sp * Math.cos(H)) / K;
      const Vy = (sp * Math.sin(H)) / K;
      const kindU = this.kindSpeedU[r];
      const fr = kindU > 0 ? sp / K / kindU : 0;
      const e = Math.min(1, Math.max(0, (fr - MOTION.idleLo) / (MOTION.idleHi - MOTION.idleLo)));
      const idleT = 1 - e * e * (3 - 2 * e);
      const dx = x - this.lastX[r];
      const dy = y - this.lastY[r];
      const jump = (sp + MOTION.jumpSpeed) * dtRaw * 3 + MOTION.jumpLy;
      if (snapAll || this.cold[r] || dx * dx + dy * dy > jump * jump) {
        this.idle[r] = idleT;
        this.omega[r] = 0;
        this.fAx[r] = 0;
        this.fAy[r] = 0;
        this.gx[r] = this.gtx[r];
        this.gy[r] = this.gty[r];
        const P = this._p;
        P[0] = H; P[1] = Math.cos(H); P[2] = Math.sin(H); P[3] = t;
        this._snapRow(r);
        this.cold[r] = 0;
      } else {
        // zmiana prędkości floty = siła bezwładności na okręty; obrót floty → prędkość miejsc w szyku
        for (let i = this.rowStart[r]; i < this.rowStart[r + 1]; i++) {
          this.vx[i] -= Vx - this.lastVx[r];
          this.vy[i] -= Vy - this.lastVy[r];
        }
        this.omega[r] = dtRaw > 0 ? wrapPi(H - this.lastH[r]) / dtRaw : 0;
        if (dtRaw > 0) {
          const ka = 1 - Math.exp(-dtRaw * 8);
          this.fAx[r] += ((Vx - this.lastVx[r]) / dtRaw - this.fAx[r]) * ka;
          this.fAy[r] += ((Vy - this.lastVy[r]) / dtRaw - this.fAy[r]) * ka;
        }
        if (dtRaw > 0) this.idle[r] += (idleT - this.idle[r]) * (1 - Math.exp(-dtRaw * 0.6));
        this.gx[r] += (this.gtx[r] - this.gx[r]) * kg;
        this.gy[r] += (this.gty[r] - this.gy[r]) * kg;
        const tc = t - this.accT - steps * h;
        const P = this._p;
        P[0] = H; P[1] = Math.cos(H); P[2] = Math.sin(H); P[4] = Vx; P[5] = Vy;
        const ob = this.obs;
        P[6] = (ob[0] - x) / K; P[7] = (ob[1] - y) / K;
        const reach = this.radius[r] * 2 + MOTION.groupAtlasR;
        P[8] = ob[2] && P[6] * P[6] + P[7] * P[7] < reach * reach ? 1 : 0;
        for (let k = 0; k < steps; k++) {
          P[3] = tc + (k + 1) * h;
          this._stepRow(r);
        }
      }
      this.lastX[r] = x; this.lastY[r] = y; this.lastVx[r] = Vx; this.lastVy[r] = Vy; this.lastH[r] = H;
      // wynik: interpolacja poprzedni → bieżący krok do chwili klatki
      const a = snapped[r] ? 1 : al;
      for (let i = this.rowStart[r]; i < this.rowStart[r + 1]; i++) {
        this.ox[i] = this.qx[i] + (this.px[i] - this.qx[i]) * a;
        this.oy[i] = this.qy[i] + (this.py[i] - this.qy[i]) * a;
        this.hd[i] = this.qh[i] + wrapPi(this.h[i] - this.qh[i]) * a;
        this.thr[i] = this.th[i];
      }
    }
  }

  _stepRow(r) {
    const h = MOTION.h;
    const P = this._p;
    const c = P[1];
    const s = P[2];
    const Vx = P[4];
    const Vy = P[5];
    const i0 = this.rowStart[r];
    const i1 = this.rowStart[r + 1];
    const nAlive = Math.min(i1 - i0, this.alive[r]);
    const vMax = this.kindSpeedU[r] * this.vMaxMul[r] + 3;
    const zeta = MOTION.zeta;
    const snapD = this.radius[r] * MOTION.snapR + MOTION.snapAdd;
    const ffx = this.fAx[r];
    const ffy = this.fAy[r];
    // sterowanie do miejsca
    for (let i = i0; i < i1; i++) {
      this._slot(r, i);
      const o = this._s;
      const ex = o[0] - this.px[i];
      const ey = o[1] - this.py[i];
      if (ex * ex + ey * ey > snapD * snapD) {
        this.px[i] = o[0]; this.py[i] = o[1]; this.vx[i] = o[2]; this.vy[i] = o[3];
      }
      const w = this.w[i];
      const ff = this.ff[i];
      this.ax[i] = w * w * ex + 2 * zeta * w * (o[2] - this.vx[i]) + ffx * ff;
      this.ay[i] = w * w * ey + 2 * zeta * w * (o[3] - this.vy[i]) + ffy * ff;
    }
    // odpychanie żywych okrętów floty
    for (let a = i0; a < i0 + nAlive; a++) {
      for (let b = a + 1; b < i0 + nAlive; b++) {
        const dx = this.px[b] - this.px[a];
        const dy = this.py[b] - this.py[a];
        const dmin = (this.len[a] + this.len[b]) * 0.5 * MOTION.sepK;
        const d2 = dx * dx + dy * dy;
        if (d2 >= dmin * dmin) continue;
        const d = Math.sqrt(d2);
        let nx;
        let ny;
        if (d > 1e-6) { nx = dx / d; ny = dy / d; } else { nx = Math.cos(a * 2.4); ny = Math.sin(a * 2.4); }
        const q = 1 - d / dmin;
        const f = (q + 2 * q * q) * MOTION.sepAcc;
        // cięższy (dłuższy) ustępuje mniej
        const wa = this.len[b] / (this.len[a] + this.len[b]);
        this.ax[a] -= nx * f * wa * 2; this.ay[a] -= ny * f * wa * 2;
        this.ax[b] += nx * f * (1 - wa) * 2; this.ay[b] += ny * f * (1 - wa) * 2;
      }
    }
    // odpychanie od Atlasa (nieruchomy punkt gracza; długość sylwetki `MAP_HULL_LEN.atlas`)
    if (P[8]) {
      const ax = P[6];
      const ay = P[7];
      for (let i = i0; i < i0 + nAlive; i++) {
        const dx = this.px[i] - ax;
        const dy = this.py[i] - ay;
        const dmin = (this.len[i] + MAP_HULL_LEN.atlas) * 0.5 * MOTION.sepK;
        const d2 = dx * dx + dy * dy;
        if (d2 >= dmin * dmin) continue;
        const d = Math.sqrt(d2);
        const nx = d > 1e-6 ? dx / d : Math.cos(i * 2.4);
        const ny = d > 1e-6 ? dy / d : Math.sin(i * 2.4);
        const q = 1 - d / dmin;
        const f = (q + 2 * q * q) * MOTION.sepAcc * 2;
        this.ax[i] += nx * f;
        this.ay[i] += ny * f;
      }
    }
    // całkowanie: przyspieszenie w osiach okrętu, prędkość względem przestrzeni, kurs za prędkością
    for (let i = i0; i < i1; i++) {
      const hc = Math.cos(this.h[i]);
      const hs = Math.sin(this.h[i]);
      const acc = this.acc[i];
      let par = this.ax[i] * hc + this.ay[i] * hs;
      let per = -this.ax[i] * hs + this.ay[i] * hc;
      if (par > acc) par = acc; else if (par < -acc * MOTION.brake) par = -acc * MOTION.brake;
      const sideMax = acc * MOTION.side;
      if (per > sideMax) per = sideMax; else if (per < -sideMax) per = -sideMax;
      const axw = par * hc - per * hs;
      const ayw = par * hs + per * hc;
      this.qx[i] = this.px[i];
      this.qy[i] = this.py[i];
      this.qh[i] = this.h[i];
      this.vx[i] += axw * h;
      this.vy[i] += ayw * h;
      let ux = Vx + this.vx[i];
      let uy = Vy + this.vy[i];
      const us = Math.sqrt(ux * ux + uy * uy);
      if (us > vMax) {
        const k = vMax / us;
        ux *= k; uy *= k;
        this.vx[i] = ux - Vx;
        this.vy[i] = uy - Vy;
      }
      this.px[i] += this.vx[i] * h;
      this.py[i] += this.vy[i] * h;
      const tx = ux + c * MOTION.hdBias;
      const ty = uy + s * MOTION.hdBias;
      const dh = wrapPi(Math.atan2(ty, tx) - this.h[i]);
      const mx = this.turn[i] * h;
      this.h[i] = wrapPi(this.h[i] + (dh > mx ? mx : dh < -mx ? -mx : dh));
      // ciąg: prędkość względem przestrzeni + przyspieszanie wzdłuż kursu
      const kU = this.kindSpeedU[r] || 1;
      const thrT = Math.min(1, 0.15 + 0.7 * Math.min(1, us / kU) + 0.6 * Math.max(0, par) / acc);
      this.th[i] += (thrT - this.th[i]) * (1 - Math.exp(-h * MOTION.thrRate));
    }
  }
}

/** Wariant szyku z adresu strony: `?szyk=stary` — dawny sztywny szyk (bit w bit), inaczej nowy ruch. */
export function zoneFormationFromSearch(search) {
  return /[?&]szyk=stary\b/.test(String(search || '')) ? 'stary' : 'nowy';
}
