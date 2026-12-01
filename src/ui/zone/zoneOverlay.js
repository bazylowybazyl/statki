// src/ui/zone/zoneOverlay.js
//
// NAKŁADKA 2D STREFY MIĘDZYGWIEZDNEJ (etap 1A, SPEC § „Lot i HUD strefy w grze”, reguła `strefa-w-grze`): etykiety
// układów, granice układów (okręgi), floty, trasa, zasięg czujników, fala skanu, HUD przy kursorze (kursor = centrum informacji,
// bez ramek) i dziennik. Dopóki obrazu GPU strefy nie ma (moduł `src/3d/sector/zoneView.js` — etap 1B), nakładka
// rysuje też OBRAZ ZASTĘPCZY: czarne tło, mgławice z gęstości rozgrywki (wypiek raz, `nebulaDensityAt`), szlaki,
// gwiazdy układów (kropki w barwie klasy), floty (groty) i Atlas z ogonem. Nic ponad poziom eksploracji.
//
// Moduł strony (kanwa 2D gry `#c`): bez three, bez stanu gry poza tym, co poda wołający (`zm` — kontroler trybu
// `src/game/zone/zoneMode.js`). RYSUNEK BEZ ALOKACJI W KLATCE (przegląd 1A, 2026-11-24): napisy HUD-u i karty
// układu pieczone w pamięci wiersza przy zmianie wartości (klucz z zaokrąglonych liczb), podpisy klas gwiazd i flot
// raz na układ / flotę, przezroczystość przez `globalAlpha` przy stałych barwach, stałe czcionki i wzory kresek,
// liczby bez `Intl` (`fmtNum`).
// ZNACZNIKI FLOT Z LICZB OBRAZU KLATKI: podpis, okrąg i linia pościgu floty oraz kamera nakładki idą z widoku obrazu
// tej klatki (`o.view` — `fillZoneViewState`: `fleetX / fleetY` z ekstrapolacją reszty kroku 10 Hz, `camX / camY /
// zoom`), a bez niego — tym samym wzorem (`zoneFleetDrawPos`, `zoneViewCamera`). Samo `f.x / f.y` floty to krok 10 Hz:
// podpisy skakały 10 razy na sekundę względem płynnych sylwetek obrazu GPU.

import { STAR_CLASSES } from '../../game/sector/sectorStars.js';
import { nebulaDensityAt, ZONE } from '../../game/sector/sectorZone.js';
import { EXPLORE, EXPLORE_LABELS } from '../../game/sector/sectorExploration.js';
import { FLEET_MODE, FLEET_DEFAULTS, fleetComposition } from '../../game/sector/sectorFleets.js';
import { SECTOR_FLIGHT } from '../../game/sector/sectorFlight.js';
import { PLANET_TYPE_LABELS } from '../../game/sector/sectorBodies.js';
import { FACTIONS } from '../../data/factions.js';
import { zoneSystemName, zoneRouteInfo, zoneRouteIndex, zoneFleetVisible, ZONE_STATE } from '../../game/zone/zoneState.js';
import { zoneFxLook, newZoneFxLook } from '../../render/zoneFxLook.js';
import { zoneFleetExtrap, zoneFleetDrawPos, zoneViewCamera } from '../../game/zone/zoneViewFill.js';
import { ZONE_STAR_SIZE as STAR_SIZE_SHARED, zoneStarSize, zoneTextScale, zoneShipUp, zoneShipScale } from '../../render/zoneScreen.js';
import { createFormationRadiusCache, zoneFormationFromSearch } from '../../render/zoneFleetMotion.js';

/** Kółko floty obejmuje luźniejszy szyk ruchu okrętów (promień szyku z jej składu); `?szyk=stary` — dawne kółko. */
const _formR = createFormationRadiusCache(fleetComposition);
const _szykStary = typeof location !== 'undefined' && zoneFormationFromSearch(location.search) === 'stary';
const _smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/**
 * Promień kółka floty [px logiczne] przy zoomie logicznym `z`: dawne kółko znacznika, a od ~zoomu 40 rośnie do promienia
 * szyku ruchu okrętów (u × skala ikon); `stary` — dawne kółko (`?szyk=stary`).
 */
export function zoneFleetCircleR(f, z, stary = _szykStary) {
  const r0 = (6 + 0.02 * Math.min(z, 190)) * zoneShipUp(z);
  return stary ? r0 : Math.max(r0, r0 + (_formR.get(f) * zoneShipScale(z) - r0) * _smooth01(40, 120, z));
}

const _hudLook = newZoneFxLook();
/**
 * Krycie podpisów i HUD-u strefy (nakładka, baner strony) w bieżącym przejściu: `1 − cover`, a w fazach `in` i `settle`
 * przejścia z wpisem efektu (`fxCurve`) — `hudTo` z osi czasu efektu (`cover` to NAJSŁABIEJ zakryty piksel: spada do 0,
 * gdy biel błysku zakrywa jeszcze większość kadru — podpisy wyskakiwały nad błyskiem). `settle` też: krzywe skoków mają
 * `hudTo` = 0 w `in` i narastanie dopiero w `settle` — bez tego podpisy wskakiwałyby na pełne krycie na jego starcie.
 * Jeden rekord, bez alokacji.
 */
export function zoneHudAlpha(tr) {
  if (!tr) return 1;
  if ((tr.phase === 'in' || tr.phase === 'settle') && tr.fxCurve) {
    zoneFxLook(tr, _hudLook);
    return clamp(_hudLook.hudTo, 0, 1);
  }
  return clamp(1 - (Number(tr.cover) || 0), 0, 1);
}

/**
 * Krycie HUD-u UKŁADU (kanwa gry: celownik, znaczniki, podpis granicy; kokpit DOM) w przejściu z wpisem efektu
 * (`fxCurve`): wylot — `hudFrom` osi czasu efektów w `charge` / `out` (1 − smoothstep(0; 0,4; u)), od `hold` 0; przylot
 * — 0 do `in`, w `in` / `settle` `hudTo` (0 w `in`, 0 → 1 w `settle`). Bez przejścia, inne rodzaje i bez wpisu
 * (`?przejscia=fade`) — 1 (kokpit chowa i pokazuje słuchacz faz jak dotąd). Jeden rekord, bez alokacji.
 */
export function zoneSystemHudAlpha(tr) {
  if (!tr || !tr.fxCurve) return 1;
  if (tr.kind === 'depart') {
    if (tr.phase !== 'charge' && tr.phase !== 'out') return 0;
    zoneFxLook(tr, _hudLook);
    return clamp(_hudLook.hudFrom, 0, 1);
  }
  if (tr.kind === 'arrive') {
    if (tr.phase !== 'in' && tr.phase !== 'settle') return 0;
    zoneFxLook(tr, _hudLook);
    return clamp(_hudLook.hudTo, 0, 1);
  }
  return 1;
}

/** Rozmiar gwiazdy [px logiczne] — ten sam co obraz GPU (`src/render/zoneScreen.js`, `STAR_SIZE` w zoneImage.js). */
export const ZONE_STAR_SIZE = STAR_SIZE_SHARED;
/** Skala napisów strefy (HUD, karta, dziennik, komunikat) z wysokości okna — klej rysuje komunikat tą samą. */
export { zoneTextScale };
const NEBULA_PX_PER_LY = 2;
const NEBULA_COLORS = Object.freeze({ emisyjna: [255, 96, 120], pylowa: [190, 140, 110], ciemna: [70, 60, 90], fioletowa: [170, 110, 255] });
const PLANET_COLORS = Object.freeze({
  terran: '#5cc77a', ocean: '#3f86e0', desert: '#dba65c', rocky: '#a0958b', ice: '#c4e6f2',
  volcanic: '#e85f3c', barren: '#858585', toxic: '#bccd4c', gas: '#dcb88e', ice_giant: '#82bfe0'
});
const TAIL_N = 48;
const TAU = Math.PI * 2;
// stałe wzory kresek (setLineDash z literałem tablicy alokowałby co wywołanie)
const DASH_NONE = Object.freeze([]);
const DASH_EDGE = Object.freeze([6, 8]);
const DASH_WELL = Object.freeze([3, 5]);
const DASH_CHASE = Object.freeze([4, 4]);
const DASH_ROUTE = Object.freeze([2, 6]);
const DASH_RANGE = Object.freeze([10, 10]);
const DASH_BOUND = Object.freeze([10, 7]);
// stałe czcionki
const F_10 = '10px system-ui, sans-serif';
const F_11 = '11px system-ui, sans-serif';
const F_12 = '12px system-ui, sans-serif';
const F_12B = '600 12px system-ui, sans-serif';
const F_13B = '600 13px system-ui, sans-serif';
const F_13 = '13px system-ui, sans-serif';
const F_15B = '600 15px system-ui, sans-serif';
const F_ATLAS = '600 11px system-ui, sans-serif';
const F_SYS = Object.freeze(['500 11px system-ui, sans-serif', '500 12px system-ui, sans-serif', '600 11px system-ui, sans-serif', '600 12px system-ui, sans-serif']);
/**
 * Czcionki warstwy MAPY (podpisy gwiazd, flot, granic, Atlasa): mapa rysuje się w px logicznych × jednostka ekranu, a
 * napis ma rosnąć jak HUD (skala tekstu), nie × jednostka — rozmiar w px logicznych = px napisu × skala tekstu / jednostka.
 * Napisy pieczone przy zmianie stosunku (okno), nie co klatkę.
 */
const MAP_FONT = { k: NaN, f10: F_10, f10b: '600 10px system-ui, sans-serif', atlas: F_ATLAS, sys: F_SYS.slice() };
function mapFontsFor(k) {
  if (MAP_FONT.k === k) return MAP_FONT;
  MAP_FONT.k = k;
  const px = (n) => `${(n * k).toFixed(2)}px system-ui, sans-serif`;
  MAP_FONT.f10 = px(10);
  MAP_FONT.f10b = `600 ${px(10)}`;
  MAP_FONT.atlas = `600 ${px(11)}`;
  MAP_FONT.sys[0] = `500 ${px(11)}`; MAP_FONT.sys[1] = `500 ${px(12)}`; MAP_FONT.sys[2] = `600 ${px(11)}`; MAP_FONT.sys[3] = `600 ${px(12)}`;
  return MAP_FONT;
}
const C_TEXT = 'rgba(215, 230, 250, 0.92)';
const C_MUTED = 'rgba(150, 165, 190, 0.7)';
const C_DIM = 'rgba(170, 185, 210, 0.9)';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Liczba z przecinkiem dziesiętnym (bez Intl — wołane tylko przy zmianie napisu). */
export function fmtNum(v, d = 1) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(d).replace('.', ',');
}
export function fmtZoneTime(s) {
  if (!Number.isFinite(s)) return '—';
  const m = Math.floor(s / 60);
  const r = Math.round(s - m * 60);
  return m > 0 ? `${m} min ${String(r).padStart(2, '0')} s` : `${r} s`;
}
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * SYLWETKI OKRĘTÓW w panelu rozmowy (zamiast portretów): te same rysunki co obraz floty na mapie (`MAP_HULLS` w
 * src/3d/sector/zoneFleets.js — moduł obrazu, więc ścieżki tu osobno), wczytane raz przy pierwszym panelu; `len` —
 * długość względna (fregata 7 … lotniskowiec 13). Wszystkie rysunki leżą poziomo (dziób w prawo).
 */
const CONTACT_HULLS = Object.freeze({
  'terra:fregata': { src: '../../assets/ships/terranfrigate.png', len: 7 },
  'terra:niszczyciel': { src: '../../assets/ships/terrandestroyer.png', len: 9 },
  'terra:pancernik': { src: '../../assets/ships/terranbattleship.png', len: 12 },
  'terra:lotniskowiec': { src: '../../assets/ships/terrancarrier.png', len: 13 },
  'piraci:fregata': { src: '../../assets/ships/piratefrigate.png', len: 7 },
  'piraci:niszczyciel': { src: '../../assets/ships/piratedestroyer.png', len: 9 },
  'piraci:pancernik': { src: '../../assets/ships/piratebattleship.png', len: 12 },
  prom: { src: '../../../assets/inter_station_shuttle.png', len: 6 },
  kontenerowiec: { src: '../../../assets/container_ship.png', len: 9 },
  frachtowiec: { src: '../../../assets/long_haul_freighter.png', len: 9.5 },
  ciezki: { src: '../../../assets/ships/heavy_freighter.png', len: 10.5 }
});
const _hullImg = new Map();
/** Rysunek klasy `cls` floty rodzaju `kind` (Image po wczytaniu albo null — wtedy znak zastępczy). */
function contactHullImage(kind, cls) {
  const key = CONTACT_HULLS[cls] ? cls : `${kind === 'pirate' && cls !== 'lotniskowiec' ? 'piraci' : 'terra'}:${cls}`;
  const def = CONTACT_HULLS[key];
  if (!def) return { img: null, len: 8 };
  let rec = _hullImg.get(key);
  if (!rec) {
    rec = { img: null, ok: false, len: def.len };
    _hullImg.set(key, rec);
    if (typeof Image !== 'undefined') {
      try {
        const im = new Image();
        im.onload = () => { rec.ok = true; };
        im.src = new URL(def.src, import.meta.url).href;
        rec.img = im;
      } catch { rec.img = null; }
    }
  }
  return { img: rec.ok ? rec.img : null, len: rec.len };
}
/** Krótkie nazwy klas w siatce panelu (kolumna ~120 px). */
const CONTACT_CLASS_SHORT = Object.freeze({ frachtowiec: 'frachtowiec', ciezki: 'ciężki frachtowiec' });
const C_TONE = Object.freeze({ hot: '#ff8f80', good: '#9ff5c4', '': 'rgba(170, 210, 255, 0.95)' });

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Pamięć napisu wiersza: `k` — klucz wartości, `t` — napis, `c` — barwa, `b` — pogrubienie, `on` — rysować. */
const slot = () => ({ k: NaN, t: '', c: C_TEXT, b: false, on: false });

/**
 * Nakładka strefy dla sektora `sector`. `draw(ctx, zm, o)` — o: { W, H (px CSS), dpr, gpuImage (obraz GPU pod
 * spodem — bez obrazu zastępczego), mouseX, mouseY, keys (etykiety klawiszy), view (widok obrazu WYPEŁNIONY W TEJ
 * KLATCE — `fillZoneViewState`; kamera i położenia flot nakładki z niego; null — ten sam wzór ze stanu) }. `pickSystem(zm, px, py)` — indeks
 * układu pod kursorem albo −1; `hit` — prostokąty klikalne ostatniej klatki (WYZNACZ KURS).
 */
export function createZoneOverlay(sector) {
  const S = sector.systems;
  // podpisy stałe: klasa gwiazdy (z towarzyszem) na układ, nazwy flot (zwykła / w pościgu) na flotę
  const classLabel = new Array(S.length).fill(null);
  const starClassLabel = (i) => {
    let t = classLabel[i];
    if (t === null) {
      const s = S[i];
      t = (STAR_CLASSES[s.star]?.label || s.star) + (s.companion ? ` + ${STAR_CLASSES[s.companion]?.label || s.companion}` : '');
      classLabel[i] = t;
    }
    return t;
  };
  const fleetLabels = new Map();
  const fleetLabel = (f, hunting) => {
    let l = fleetLabels.get(f);
    if (!l) { l = { plain: f.name, hunt: `${f.name} — pościg` }; fleetLabels.set(f, l); }
    return hunting ? l.hunt : l.plain;
  };
  // HUD lotu: wiersze stałe (pamięć napisu na wiersz)
  const H_FUEL = slot(), H_SPEED = slot(), H_COND = slot(), H_ROUTE = slot(), H_CHASE = slot(), H_NEAR = slot(), H_AUTO = slot(), H_TALK = slot(), H_HINT = slot();
  const HUD_ROWS = [H_FUEL, H_SPEED, H_COND, H_ROUTE, H_CHASE, H_NEAR, H_AUTO, H_TALK, H_HINT];
  // panel rozmowy z flotą: napisy pieczone przy zmianie treści (`c.rev`) i szerokości; prostokąty wyborów (mysz)
  const TALK = {
    c: null, rev: -1, w: 0, keys: '',
    head: '', sub: '', ships: '', lines: [], choices: [], cls: [], hint: '', headColor: C_TEXT, stanceColor: C_TEXT,
    hits: [{ x: 0, y: 0, w: 0, h: 0, on: false }, { x: 0, y: 0, w: 0, h: 0, on: false }, { x: 0, y: 0, w: 0, h: 0, on: false }, { x: 0, y: 0, w: 0, h: 0, on: false }]
  };
  // karta układu na mapie: do 8 wierszy, klucz całej karty
  const CARD = { k: NaN, rows: [slot(), slot(), slot(), slot(), slot(), slot(), slot(), slot()], n: 0, btn: '', btnRoute: false };
  const TITLE = { zone: '', system: '', k: '' };
  const route = { index: -1, id: '', dist: 0, time: 0, timeBurn: 0, fuel: 0, enough: true, noReturn: false, back: 0 };

  const ov = {
    sector,
    nebulaCanvas: null,
    _nebulaReady: false,
    tail: new Float32Array(TAIL_N * 2),
    tailN: 0,
    tailHead: 0,
    tailAcc: 0,
    hit: { route: { x: 0, y: 0, w: 0, h: 0, on: false } },
    /** Krycie warstwy podpisów (znaczniki, HUD, karta mapy, dziennik) w tej klatce: 1 − zakrycie przejścia. */
    _la: 1,
    _p: { x: 0, y: 0 },
    _q: { x: 0, y: 0 },
    _jp: { x: 0, y: 0 },
    /** Widok obrazu tej klatki (tylko w `draw`) i reszta kroku flot; położenia flot i kamera (bez alokacji). */
    _vw: null,
    _ext: 0,
    _fp: { x: 0, y: 0 },
    _tp: { x: 0, y: 0 },
    _cam: { x: 0, y: 0, z: 0 },
    /** Widok MAPY w px logicznych (jednostka ekranu `_mu`: kadr i zoom ÷ jednostka); HUD — skala napisów `_hs`. */
    view: { x: 0, y: 0, z: 190, W: 1280, H: 720 },
    _mu: 1,
    _hs: 1,

    /** Mgławice z gęstości rozgrywki (ta sama funkcja co HUD) — wypiek raz, ~10 ms. */
    bakeNebulae() {
      if (ov._nebulaReady) return ov.nebulaCanvas;
      const B = sector.bounds;
      const w = Math.ceil((B.x1 - B.x0) * NEBULA_PX_PER_LY);
      const h = Math.ceil((B.y1 - B.y0) * NEBULA_PX_PER_LY);
      const c = makeCanvas(w, h);
      const g = c.getContext('2d');
      const img = g.createImageData(w, h);
      const d = img.data;
      for (const n of sector.nebulae) {
        const col = NEBULA_COLORS[n.kind] || NEBULA_COLORS.emisyjna;
        const r = n.rx * 1.3;
        const x0 = Math.max(0, Math.floor((n.x - r - B.x0) * NEBULA_PX_PER_LY));
        const x1 = Math.min(w - 1, Math.ceil((n.x + r - B.x0) * NEBULA_PX_PER_LY));
        const y0 = Math.max(0, Math.floor((n.y - r - B.y0) * NEBULA_PX_PER_LY));
        const y1 = Math.min(h - 1, Math.ceil((n.y + r - B.y0) * NEBULA_PX_PER_LY));
        for (let py = y0; py <= y1; py++) {
          const wy = B.y0 + (py + 0.5) / NEBULA_PX_PER_LY;
          for (let px = x0; px <= x1; px++) {
            const wx = B.x0 + (px + 0.5) / NEBULA_PX_PER_LY;
            const dens = nebulaDensityAt(n, wx, wy);
            if (dens <= 0.01) continue;
            const i = (py * w + px) * 4;
            const a = Math.min(1, dens) * (n.kind === 'ciemna' ? 0.55 : 0.42);
            // mieszanie z tym, co już jest (mgławice się nakładają)
            const old = d[i + 3] / 255;
            const na = a + old * (1 - a);
            if (na <= 0) continue;
            d[i] = (col[0] * a + d[i] * old * (1 - a)) / na;
            d[i + 1] = (col[1] * a + d[i + 1] * old * (1 - a)) / na;
            d[i + 2] = (col[2] * a + d[i + 2] * old * (1 - a)) / na;
            d[i + 3] = na * 255;
          }
        }
      }
      g.putImageData(img, 0, 0);
      ov.nebulaCanvas = c;
      ov._nebulaReady = true;
      return c;
    },

    toScreen(x, y, out) {
      const v = ov.view;
      out.x = (x - v.x) * v.z + v.W / 2;
      out.y = (y - v.y) * v.z + v.H / 2;
      return out;
    },
    /** Punkt mapy [ly] pod pikselem ekranu (`px`, `py` — px CSS kanwy, jak mysz). */
    toWorld(px, py, out) {
      const v = ov.view;
      out.x = v.x + (px / ov._mu - v.W / 2) / v.z;
      out.y = v.y + (py / ov._mu - v.H / 2) / v.z;
      return out;
    },

    /** Układ pod kursorem (bez ukrytych) — indeks albo −1; `px`, `py` — px CSS, promień [px logiczne — × jednostka]. */
    pickSystem(zm, px, py, radius = 16) {
      px /= ov._mu;
      py /= ov._mu;
      const st = zm.state;
      let best = -1;
      let bd = radius * radius;
      for (let i = 0; i < S.length; i++) {
        if (st.exploration.level[i] === EXPLORE.HIDDEN) continue;
        ov.toScreen(S[i].x, S[i].y, ov._p);
        const d = (ov._p.x - px) ** 2 + (ov._p.y - py) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    },

    /** Klik w „WYZNACZ KURS” (prostokąt ostatniej klatki — w px HUD-u; `px`, `py` — px CSS). */
    hitRoute(px, py) {
      px /= ov._hs;
      py /= ov._hs;
      const r = ov.hit.route;
      return r.on && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
    },

    /**
     * Wybór rozmowy pod kursorem (prostokąty ostatniej klatki — px HUD-u; `px`, `py` — px CSS): indeks wyboru albo −1.
     */
    hitContact(px, py) {
      if (!TALK.c) return -1;
      px /= ov._hs;
      py /= ov._hs;
      for (let k = 0; k < TALK.hits.length; k++) {
        const r = TALK.hits[k];
        if (r.on && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return k;
      }
      return -1;
    },
    /** Prostokąty wyborów rozmowy ostatniej klatki w px CSS (narzędzia: klik przez CDP). */
    contactHitRects() {
      const s = ov._hs;
      return TALK.hits.filter((r) => r.on).map((r) => ({ x: r.x * s, y: r.y * s, w: r.w * s, h: r.h * s }));
    },

    /** Ogon Atlasa (obraz zastępczy): próbka co 0,06 s. */
    pushTail(x, y, dt) {
      ov.tailAcc += dt;
      if (ov.tailAcc < 0.06 && ov.tailN > 0) return;
      ov.tailAcc = 0;
      ov.tailHead = (ov.tailHead + 1) % TAIL_N;
      ov.tail[ov.tailHead * 2] = x;
      ov.tail[ov.tailHead * 2 + 1] = y;
      if (ov.tailN < TAIL_N) ov.tailN++;
    },
    resetTail() { ov.tailN = 0; },

    draw(ctx, zm, o) {
      const st = zm.state;
      if (!st) return;
      const W = o.W;
      const H = o.H;
      const dpr = o.dpr || 1;
      const v = ov.view;
      // kamera i floty z widoku obrazu tej klatki (te same liczby co obraz GPU), bez niego — tym samym wzorem
      const vw = o.view && o.view.fleetX ? o.view : null;
      ov._vw = vw;
      ov._ext = zoneFleetExtrap(st);
      if (vw) { v.x = vw.camX; v.y = vw.camY; v.z = vw.zoom; } else { zoneViewCamera(zm, ov._cam); v.x = ov._cam.x; v.y = ov._cam.y; v.z = ov._cam.z; }
      // JEDNOSTKA EKRANU STREFY (src/render/zoneScreen.js): mapa w px LOGICZNYCH (kadr i zoom ÷ jednostka, transformacja
      // × jednostka — gwiazdy, okręgi, linie, odstępy i promienie trafień rosną z oknem jak obraz GPU), napisy mapy —
      // skala tekstu (`mapFontsFor`); HUD lotu, karta mapy i dziennik — transformacja × skala tekstu
      const u = vw && vw.unit > 0 ? vw.unit : (zm.unit > 0 ? zm.unit : 1);
      const ts = zoneTextScale(H);
      ov._mu = u;
      ov._hs = ts;
      mapFontsFor(ts / u);
      v.z /= u;
      v.W = W / u; v.H = H / u;
      const MW = v.W, MH = v.H;
      ctx.save();
      ctx.setTransform(dpr * u, 0, 0, dpr * u, 0, 0);
      if (!o.gpuImage) drawBackdrop(ctx, zm, MW, MH);
      // podpisy gwiazd, flot i punktów skoku, HUD strefy, karta mapy i dziennik gasną z zakryciem bieżącego przejścia
      // (w `hold` niewidoczne, w `in` wchodzą razem z odsłanianym obrazem — `zoneHudAlpha`, nie nad błyskiem efektu);
      // obraz zastępczy wyżej to obraz, nie podpis — zostaje
      const la = zoneHudAlpha(zm.transition);
      ov._la = la;
      if (la > 0.002) {
        ctx.globalAlpha = la;
        drawMarks(ctx, zm, MW, MH);
        drawContactMap(ctx, zm, MW, MH);
        ctx.setTransform(dpr * ts, 0, 0, dpr * ts, 0, 0);
        for (let k = 0; k < TALK.hits.length; k++) TALK.hits[k].on = false;
        if (!zm.contact) TALK.c = null;
        if (zm.map.open) drawMapHud(ctx, zm, W / ts, H / ts, o);
        else if (zm.mode === 'zone' && zm.contact) drawContact(ctx, zm, W / ts, H / ts, o);
        else if (zm.mode === 'zone' && !zm.locked) drawHud(ctx, zm, W / ts, H / ts, o);
        drawLog(ctx, zm, W / ts, H / ts);
      }
      ctx.globalAlpha = 1;
      ov._la = 1;
      ov._vw = null;
      ctx.restore();
    }
  };

  const inView = (x, y, m, W, H) => {
    ov.toScreen(x, y, ov._p);
    return ov._p.x > -m && ov._p.x < W + m && ov._p.y > -m && ov._p.y < H + m;
  };
  /** Położenie floty `i` w obrazie tej klatki (ly): z widoku obrazu albo tym samym wzorem ze stanu. */
  const fleetAt = (st, i, out) => {
    const vw = ov._vw;
    if (vw && i < vw.fleetX.length) { out.x = vw.fleetX[i]; out.y = vw.fleetY[i]; return out; }
    return zoneFleetDrawPos(st.fleets.fleets[i], ov._ext, out);
  };
  const starSize = (cls) => zoneStarSize(ov.view.z) * (STAR_CLASSES[cls]?.mapSize || 1);
  const factionColor = (id) => FACTIONS[id]?.color || '#94a3b8';

  function drawBackdrop(ctx, zm, W, H) {
    const st = zm.state;
    const P = ov._p;
    const Q = ov._q;
    const z = ov.view.z;
    ctx.fillStyle = '#03050b';
    ctx.fillRect(0, 0, W, H);
    // mgławice (gęstość rozgrywki)
    const neb = ov.bakeNebulae();
    const B = sector.bounds;
    ov.toScreen(B.x0, B.y0, P);
    ov.toScreen(B.x1, B.y1, Q);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(neb, P.x, P.y, Q.x - P.x, Q.y - P.y);
    ctx.globalAlpha = 1;
    // brzeg sektora
    ctx.strokeStyle = 'rgb(120, 150, 210)';
    ctx.globalAlpha = 0.16;
    ctx.setLineDash(DASH_EDGE);
    ctx.lineWidth = 1;
    ctx.strokeRect(P.x, P.y, Q.x - P.x, Q.y - P.y);
    ctx.setLineDash(DASH_NONE);
    // szlaki handlowe
    ctx.strokeStyle = 'rgb(150, 175, 220)';
    ctx.globalAlpha = 0.10 + 0.08 * smooth01(10, 60, z);
    ctx.beginPath();
    const lanes = sector.lanes;
    for (let k = 0; k < lanes.length; k++) {
      const l = lanes[k];
      ov.toScreen(S[l[0]].x, S[l[0]].y, P);
      ov.toScreen(S[l[1]].x, S[l[1]].y, Q);
      ctx.moveTo(P.x, P.y);
      ctx.lineTo(Q.x, Q.y);
    }
    ctx.stroke();
    // gwiazdy układów
    for (let i = 0; i < S.length; i++) {
      const lv = st.exploration.level[i];
      if (lv === EXPLORE.HIDDEN) continue;
      const s = S[i];
      const r = starSize(s.star) * 0.42;
      if (!inView(s.x, s.y, r + 4, W, H)) continue;
      ctx.fillStyle = STAR_CLASSES[s.star]?.color || '#fff';
      ctx.globalAlpha = lv >= EXPLORE.SCANNED ? 1 : 0.7;
      ctx.beginPath();
      ctx.arc(P.x, P.y, r, 0, TAU);
      ctx.fill();
      if (r > 2.5) {
        ctx.globalAlpha *= 0.25;
        ctx.beginPath();
        ctx.arc(P.x, P.y, r * 2.4, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // floty (groty w barwie frakcji, piraci czerwoni)
    const sense = zm.mode === 'zone' ? st.ship.zone.sensorMul : 1;
    const fl = st.fleets.fleets;
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      if (!zoneFleetVisible(st, f, st.ship, sense)) continue;
      fleetAt(st, i, ov._fp);
      if (!inView(ov._fp.x, ov._fp.y, 20, W, H)) continue;
      const sz = (4 + 0.012 * Math.min(z, 190)) * zoneShipUp(z);
      const c = Math.cos(f.heading);
      const sn = Math.sin(f.heading);
      ctx.fillStyle = f.kind === 'pirate' ? '#ff6a5a' : factionColor(f.faction);
      ctx.beginPath();
      ctx.moveTo(P.x + c * sz, P.y + sn * sz);
      ctx.lineTo(P.x - c * sz * 0.7 - sn * sz * 0.55, P.y - sn * sz * 0.7 + c * sz * 0.55);
      ctx.lineTo(P.x - c * sz * 0.7 + sn * sz * 0.55, P.y - sn * sz * 0.7 - c * sz * 0.55);
      ctx.closePath();
      ctx.fill();
    }
    // Atlas z ogonem
    if (zm.mode === 'zone') {
      const sh = st.ship;
      if (ov.tailN > 1) {
        ctx.strokeStyle = 'rgb(90, 230, 255)';
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < ov.tailN; k++) {
          const j = (ov.tailHead - k + TAIL_N) % TAIL_N;
          ov.toScreen(ov.tail[j * 2], ov.tail[j * 2 + 1], P);
          if (k === 0) ctx.moveTo(P.x, P.y); else ctx.lineTo(P.x, P.y);
        }
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.globalAlpha = 1;
      }
      ov.toScreen(sh.x, sh.y, P);
      const c = Math.cos(sh.heading);
      const sn = Math.sin(sh.heading);
      const sz = 9 * zoneShipUp(z);
      ctx.fillStyle = '#7ff0ff';
      ctx.beginPath();
      ctx.moveTo(P.x + c * sz, P.y + sn * sz);
      ctx.lineTo(P.x - c * sz * 0.8 - sn * sz * 0.6, P.y - sn * sz * 0.8 + c * sz * 0.6);
      ctx.lineTo(P.x - c * sz * 0.4, P.y - sn * sz * 0.4);
      ctx.lineTo(P.x - c * sz * 0.8 + sn * sz * 0.6, P.y - sn * sz * 0.8 - c * sz * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawMarks(ctx, zm, W, H) {
    const st = zm.state;
    const P = ov._p;
    const Q = ov._q;
    const z = ov.view.z;
    const exp = st.exploration;
    // GRANICE UKŁADÓW (decyzja użytkownika 2026-11-25): PEŁNY okrąg `ZONE.jumpRadius` wokół każdej gwiazdy co najmniej
    // SEEN, przerywany i wyraźnie jaśniejszy od szlaków — wlot do środka = wejście do układu (bez klawisza). Przy statku
    // (najbliższy układ w odległości 1 ly od okręgu) i przy celu trasy — mocniej, z podpisem w punkcie okręgu najbliższym
    // statkowi. Promień ekranowy mniejszy niż poświata gwiazdy (mapa z daleka) — sam ZNAK: okrąg tuż za poświatą,
    // przygaszony; wyzwolenie zostaje na prawdziwym promieniu (statek na mapie z daleka i tak jest kropką).
    const r0 = ZONE.jumpRadius * z;
    const bRoute = zoneRouteIndex(st);
    const nearI = zm.mode === 'zone' && st.near.dist < ZONE.jumpRadius + 1 ? st.near.index : -1;
    ctx.setLineDash(DASH_BOUND);
    for (let i = 0; i < S.length; i++) {
      if (exp.level[i] < EXPLORE.SEEN) continue;
      const s = S[i];
      const glow = starSize(s.star) * 1.6 + 6;
      const sign = r0 < glow;
      const rr = sign ? glow : r0;
      if (!inView(s.x, s.y, rr + 40, W, H)) continue;
      const hot = i === nearI;
      const isRoute = i === bRoute;
      ctx.strokeStyle = hot || isRoute ? 'rgb(165, 240, 255)' : 'rgb(120, 200, 255)';
      ctx.globalAlpha = (sign ? 0.35 : hot ? 0.95 : isRoute ? 0.8 : 0.55) * ov._la;
      ctx.lineWidth = sign ? 1 : hot ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.arc(P.x, P.y, rr, 0, TAU);
      ctx.stroke();
      if (!sign && (hot || isRoute) && z >= 30) {
        const a = Math.atan2(st.ship.y - s.y, st.ship.x - s.x);
        ctx.setLineDash(DASH_NONE);
        ctx.font = MAP_FONT.f10;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgb(165, 235, 255)';
        ctx.globalAlpha = 0.95 * ov._la;
        ctx.fillText(hot ? 'GRANICA UKŁADU' : 'GRANICA · KURS', P.x + Math.cos(a) * (rr + 14), P.y + Math.sin(a) * (rr + 14) + 4 * MAP_FONT.k);
        ctx.setLineDash(DASH_BOUND);
      }
    }
    ctx.setLineDash(DASH_NONE);
    ctx.lineWidth = 1;
    ctx.globalAlpha = ov._la;
    // skan w toku: łuk wokół gwiazdy
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(150, 255, 200, 0.85)';
    for (let i = 0; i < S.length; i++) {
      if (exp.level[i] >= EXPLORE.SCANNED || exp.scan[i] <= 0) continue;
      const s = S[i];
      if (!inView(s.x, s.y, 40, W, H)) continue;
      const r = Math.max(10, 0.25 * z);
      ctx.beginPath();
      ctx.arc(P.x, P.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, exp.scan[i] / SECTOR_FLIGHT.scanTime));
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    // etykiety układów
    ctx.textAlign = 'left';
    const routeIdx = zoneRouteIndex(st);
    for (let i = 0; i < S.length; i++) {
      const lv = exp.level[i];
      if (lv === EXPLORE.HIDDEN) continue;
      const s = S[i];
      if (!inView(s.x, s.y, 80, W, H)) continue;
      const sel = i === zm.map.selected;
      const isRoute = i === routeIdx;
      const show = sel || isRoute || z >= 22 || (s.named && z >= 14) || s.id === 'sol' || i === zm.pageIndex;
      if (!show) continue;
      const off = starSize(s.star) * 1.3 + 6;
      const tk = MAP_FONT.k;   // odstępy wierszy napisów — w skali tekstu
      ctx.font = MAP_FONT.sys[(sel ? 2 : 0) + (s.named || sel ? 1 : 0)];
      ctx.globalAlpha = (lv >= EXPLORE.SCANNED ? 0.92 : 0.5) * ov._la;
      ctx.fillStyle = isRoute ? 'rgb(140, 240, 255)' : s.zone === 'core' ? 'rgb(225, 235, 255)' : 'rgb(200, 210, 230)';
      ctx.fillText(zoneSystemName(st, i), P.x + off, P.y - 2);
      ctx.globalAlpha = ov._la;
      let lineY = P.y + 11 * tk;
      if (z >= 70 && lv >= EXPLORE.SEEN) {
        ctx.font = MAP_FONT.f10;
        ctx.fillStyle = 'rgba(150, 165, 190, 0.8)';
        ctx.fillText(starClassLabel(i), P.x + off, lineY);
        lineY += 12 * tk;
      }
      if (z >= 70 && lv >= EXPLORE.SCANNED) {
        for (let k = 0; k < s.planets.length; k++) {
          ctx.fillStyle = PLANET_COLORS[s.planets[k].type] || '#999';
          ctx.beginPath();
          ctx.arc(P.x + off + (4 + k * 9) * tk, lineY - 3 * tk, 3 * tk, 0, TAU);
          ctx.fill();
        }
      }
      if (lv >= EXPLORE.VISITED) {
        if (s.faction && s.zone === 'core' && z >= 12) {
          ctx.strokeStyle = factionColor(s.faction);
          ctx.globalAlpha = (0.75) * ov._la;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(P.x, P.y, off - 2, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
          ctx.globalAlpha = ov._la;
          ctx.lineWidth = 1;
        }
        if (s.pirateBase) {
          ctx.strokeStyle = 'rgba(255, 90, 80, 0.9)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(P.x, P.y - off); ctx.lineTo(P.x + off, P.y); ctx.lineTo(P.x, P.y + off); ctx.lineTo(P.x - off, P.y);
          ctx.closePath();
          ctx.stroke();
          ctx.lineWidth = 1;
        }
      }
      if (sel || isRoute) {
        ctx.strokeStyle = isRoute ? 'rgba(140, 240, 255, 0.85)' : 'rgba(255, 255, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(P.x, P.y, off + 4, 0, TAU);
        ctx.stroke();
      }
      if (i === zm.pageIndex && zm.mode === 'system') {
        ctx.font = MAP_FONT.f10b;
        ctx.fillStyle = 'rgba(127, 240, 255, 0.9)';
        ctx.fillText('TU JESTEŚ', P.x + off, P.y - 16 * tk);
      }
    }
    // floty: kółko, pościg, nazwa (widoczne)
    const fl = st.fleets.fleets;
    const sense = zm.mode === 'zone' ? st.ship.zone.sensorMul : 1;
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      if (!zoneFleetVisible(st, f, st.ship, sense)) continue;
      fleetAt(st, i, ov._fp);
      if (!inView(ov._fp.x, ov._fp.y, 60, W, H)) continue;
      const hunting = f.mode === FLEET_MODE.HUNT;
      // kółko floty rośnie jak sylwetki GPU (do lotu jak dawniej, wyżej × (z / 190)^0,85 — bez sufitu)
      const r = zoneFleetCircleR(f, z);
      ctx.globalAlpha = (hunting ? 0.8 : 0.16 + 0.18 * smooth01(20, 90, z)) * ov._la;
      ctx.strokeStyle = f.kind === 'pirate' ? '#ff6a5a' : factionColor(f.faction);
      ctx.lineWidth = hunting ? 1.4 : 1;
      ctx.beginPath();
      ctx.arc(P.x, P.y, r, 0, TAU);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.globalAlpha = ov._la;
      if (hunting) {
        const onShip = f.target === -2;
        const tgt = onShip ? st.ship : f.target >= 0 ? fl[f.target] : null;
        if (tgt && (!onShip || zm.mode === 'zone')) {
          if (onShip) ov.toScreen(tgt.x, tgt.y, Q);
          else { fleetAt(st, f.target, ov._tp); ov.toScreen(ov._tp.x, ov._tp.y, Q); }
          ctx.strokeStyle = 'rgba(255, 110, 90, 0.55)';
          ctx.setLineDash(DASH_CHASE);
          ctx.beginPath();
          ctx.moveTo(P.x, P.y);
          ctx.lineTo(Q.x, Q.y);
          ctx.stroke();
          ctx.setLineDash(DASH_NONE);
        }
      }
      if (z >= 80) {
        ctx.font = MAP_FONT.f10;
        ctx.fillStyle = f.kind === 'pirate' ? 'rgba(255, 140, 125, 0.9)' : 'rgba(190, 205, 225, 0.75)';
        ctx.textAlign = 'center';
        ctx.fillText(fleetLabel(f, hunting), P.x, P.y - r - 5);
        ctx.textAlign = 'left';
      }
    }
    // trasa: linia do celu, wybrany układ, autopilot
    const from = st.ship;
    if (routeIdx >= 0) {
      const s = S[routeIdx];
      ov.toScreen(from.x, from.y, P);
      ov.toScreen(s.x, s.y, Q);
      ctx.strokeStyle = 'rgba(140, 240, 255, 0.45)';
      ctx.setLineDash(DASH_ROUTE);
      ctx.beginPath();
      ctx.moveTo(P.x, P.y);
      ctx.lineTo(Q.x, Q.y);
      ctx.stroke();
      ctx.setLineDash(DASH_NONE);
    }
    if (zm.map.selected >= 0 && zm.map.selected !== routeIdx) {
      const s = S[zm.map.selected];
      ov.toScreen(from.x, from.y, P);
      ov.toScreen(s.x, s.y, Q);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.setLineDash(DASH_ROUTE);
      ctx.beginPath();
      ctx.moveTo(P.x, P.y);
      ctx.lineTo(Q.x, Q.y);
      ctx.stroke();
      ctx.setLineDash(DASH_NONE);
    }
    if (zm.mode === 'zone' && st.autopilot) {
      ov.toScreen(st.autopilot.x, st.autopilot.y, Q);
      ctx.strokeStyle = 'rgba(140, 240, 255, 0.8)';
      ctx.beginPath();
      ctx.arc(Q.x, Q.y, 9, 0, TAU);
      ctx.stroke();
    }
    // zasięg czujników i paliwa, fala skanu, podpis Atlasa
    if (zm.mode === 'zone') {
      ov.toScreen(st.ship.x, st.ship.y, P);
      const sens = SECTOR_FLIGHT.sensorRange * st.ship.zone.sensorMul * z;
      if (z >= 25 && sens < Math.max(W, H) * 1.5) {
        ctx.strokeStyle = 'rgba(120, 220, 255, 0.12)';
        ctx.beginPath();
        ctx.arc(P.x, P.y, sens, 0, TAU);
        ctx.stroke();
      }
      const range = st.ship.fuel / SECTOR_FLIGHT.fuelPerLy * z;
      if (range > 20 && range < Math.max(W, H) * 3) {
        ctx.strokeStyle = st.ship.fuel < 25 ? 'rgba(255, 150, 90, 0.22)' : 'rgba(255, 220, 140, 0.10)';
        ctx.setLineDash(DASH_RANGE);
        ctx.beginPath();
        ctx.arc(P.x, P.y, range, 0, TAU);
        ctx.stroke();
        ctx.setLineDash(DASH_NONE);
      }
      const sp = st.scanPulse;
      const age = sp.t >= 0 ? st.clock - sp.t : Infinity;
      if (age < ZONE_STATE.scanWave) {
        const u = age / ZONE_STATE.scanWave;
        ov.toScreen(sp.x, sp.y, Q);
        const reach = SECTOR_FLIGHT.sensorRange * st.ship.zone.sensorMul * ZONE_STATE.scanReach * z;
        ctx.strokeStyle = 'rgb(150, 255, 200)';
        ctx.globalAlpha = (0.7 * (1 - u)) * ov._la;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(Q.x, Q.y, reach * Math.sqrt(u), 0, TAU);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.globalAlpha = ov._la;
      }
      ctx.font = MAP_FONT.atlas;
      ctx.fillStyle = 'rgba(200, 240, 255, 0.9)';
      ctx.textAlign = 'center';
      ctx.fillText('ATLAS', P.x, P.y + 22 * zoneShipUp(z));
      ctx.textAlign = 'left';
    }
  }

  /** Wiersze HUD-u (pamięci napisów) od (x, y), 16 px odstępu; zwraca y za ostatnim. */
  function drawRows(ctx, rows, n, x, y) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    let yy = y;
    for (let i = 0; i < n; i++) {
      const r = rows[i];
      if (!r.on) continue;
      ctx.fillStyle = r.c;
      ctx.font = r.b ? F_12B : F_12;
      ctx.fillText(r.t, x, yy);
      yy += 16;
    }
    ctx.shadowBlur = 0;
    return yy;
  }

  // HUD lotu przy kursorze (bez ramek): paliwo i zasięg, prędkość i napęd, warunki, cel trasy, alarm, punkt skoku.
  function drawHud(ctx, zm, W, H, o) {
    const st = zm.state;
    const sh = st.ship;
    const F = SECTOR_FLIGHT;
    const zs = sh.zone;
    // W, H, położenia — px HUD-u (transformacja × skala tekstu); mysz w px CSS
    const x = clamp((o.mouseX != null ? o.mouseX / ov._hs : W * 0.6) + 22, 12, W - 330);
    const y = clamp((o.mouseY != null ? o.mouseY / ov._hs : H * 0.6) + 26, 20, H - 190);
    // paliwo i zasięg
    let k = Math.round(sh.fuel);
    if (H_FUEL.k !== k) {
      H_FUEL.k = k;
      H_FUEL.t = `PALIWO ${k} / ${F.fuelMax} · zasięg ${Math.round(sh.fuel / F.fuelPerLy)} ly`;
      H_FUEL.c = sh.fuel < 25 ? '#ffae7a' : C_TEXT;
      H_FUEL.b = true;
    }
    H_FUEL.on = true;
    // prędkość, napęd, nurt, dryf
    k = Math.round(sh.speed * 100) * 1000 + Math.round(sh.drive * 100) * 4 + (sh.burn ? 2 : 0) + (sh.fuel <= 0 ? 1 : 0);
    if (H_SPEED.k !== k) {
      H_SPEED.k = k;
      H_SPEED.t = `${fmtNum(sh.speed, 2)} ly/s · napęd ${Math.round(sh.drive * 100)}%${sh.burn ? ' · NURT' : ''}${sh.fuel <= 0 ? ' · DRYF' : ''}`;
      H_SPEED.c = C_TEXT;
    }
    H_SPEED.on = true;
    // warunki: burza albo mgławica
    const storm = zs.storm > 0.05;
    const neb = !storm && zs.nebula > 0.05;
    k = storm ? 1e6 + Math.round(zs.storm * 100) * 1000 + Math.round(zs.fuelMul * 100)
      : neb ? 2e6 + Math.round(zs.nebula * 100) * 10000 + Math.round(zs.speedMul * 100) * 100 + Math.round(zs.sensorMul * 100) : 0;
    if (H_COND.k !== k) {
      H_COND.k = k;
      H_COND.t = storm ? `BURZA ${Math.round(zs.storm * 100)}% — wiatr, paliwo ×${fmtNum(zs.fuelMul, 2)}`
        : neb ? `chmura ${Math.round(zs.nebula * 100)}% — prędkość ×${fmtNum(zs.speedMul, 2)}, czujniki ×${fmtNum(zs.sensorMul, 2)}` : '';
      H_COND.c = storm ? '#ff8f8f' : '#e8c27a';
    }
    H_COND.on = storm || neb;
    // cel trasy
    const ri = zoneRouteIndex(st);
    H_ROUTE.on = ri >= 0;
    if (ri >= 0) {
      zoneRouteInfo(sector, sh.x, sh.y, sh.fuel, ri, route);
      k = ri * 1e7 + Math.round(route.dist * 10) * 1000 + Math.round(route.fuel) * 4 + (route.enough ? 0 : 2) + (route.noReturn ? 1 : 0)
        + st.exploration.level[ri] * 1e10;
      if (H_ROUTE.k !== k) {
        H_ROUTE.k = k;
        H_ROUTE.t = `KURS: ${zoneSystemName(st, ri)} · ${fmtNum(route.dist, 1)} ly · ${fmtZoneTime(route.time)} · paliwo ${Math.round(route.fuel)}${!route.enough ? ' — ZA MAŁO' : route.noReturn ? ' — BEZ POWROTU' : ''}`;
        H_ROUTE.c = !route.enough || route.noReturn ? '#ff9b7a' : '#8ff0ff';
      }
    }
    // pościg
    const p = st.pursuit;
    H_CHASE.on = !!p;
    if (p) {
      k = p.fleet * 1e7 + Math.round(p.dist * 100) * 1000 + (Number.isFinite(p.eta) ? Math.min(999, Math.max(1, Math.round(p.eta))) : 0);
      if (H_CHASE.k !== k) {
        H_CHASE.k = k;
        H_CHASE.t = `POŚCIG: ${p.name}, ${fmtNum(p.dist, 2)} ly${Number.isFinite(p.eta) ? `, kontakt za ~${Math.max(1, Math.round(p.eta))} s` : ' — uciekasz'}`;
        H_CHASE.c = '#ff6a5a';
        H_CHASE.b = true;
      }
    }
    // granica układu (okrąg przy statku — wlot do środka wyzwala przylot) albo najbliższy układ
    if (st.jumpActive) {
      k = -(1 + st.jump.index) - st.exploration.level[st.jump.index] * 1e6;
      if (H_NEAR.k !== k) {
        H_NEAR.k = k;
        H_NEAR.t = `GRANICA UKŁADU — ${zoneSystemName(st, st.jump.index)} · lot do środka: wejście`;
        H_NEAR.c = '#9ff5ff';
        H_NEAR.b = true;
      }
      H_NEAR.on = true;
    } else if (st.near.index >= 0) {
      k = st.near.index * 1e5 + Math.round(st.near.dist * 10) + st.exploration.level[st.near.index] * 1e9;
      if (H_NEAR.k !== k) {
        H_NEAR.k = k;
        H_NEAR.t = `najbliżej: ${zoneSystemName(st, st.near.index)} · ${fmtNum(st.near.dist, 1)} ly`;
        H_NEAR.c = 'rgba(170, 190, 215, 0.85)';
        H_NEAR.b = false;
      }
      H_NEAR.on = true;
    } else H_NEAR.on = false;
    // autopilot
    H_AUTO.on = !!st.autopilot;
    if (H_AUTO.on && H_AUTO.k !== 1) { H_AUTO.k = 1; H_AUTO.t = 'AUTOPILOT — W / S / A / D przejmuje stery'; H_AUTO.c = '#e8c27a'; }
    // flota w zasięgu kontaktu (spotkania flot): klawisz kontaktu i nazwa
    const ci = zm.contactNear;
    const cf = ci >= 0 ? st.fleets.fleets[ci] : null;
    H_TALK.on = !!cf;
    if (cf) {
      k = ci + 1;
      if (H_TALK.k !== k) {
        H_TALK.k = k;
        H_TALK.t = `${o.keys?.attack || 'F'}: KONTAKT — ${cf.name}`;
        H_TALK.c = cf.kind === 'pirate' ? '#ff9b8a' : '#9ff5ff';
        H_TALK.b = true;
      }
    }
    // podpowiedź klawiszy (ładowanie skanu)
    k = Math.ceil(st.scanCd);
    if (H_HINT.k !== k) {
      H_HINT.k = k;
      H_HINT.t = `${o.keys?.map || 'M'} mapa · ${o.keys?.scan || 'X'} skan${k > 0 ? ` (${k} s)` : ''} · ${o.keys?.attack || 'F'} kontakt z flotą · PPM autopilot`;
      H_HINT.c = C_MUTED;
    }
    H_HINT.on = true;
    drawRows(ctx, HUD_ROWS, HUD_ROWS.length, x, y);
  }

  /** Karta wybranego układu (napisy pieczone przy zmianie klucza karty). */
  function bakeCard(zm, i, lv, from, o) {
    const st = zm.state;
    const s = S[i];
    const showRoute = i !== zm.pageIndex || zm.mode === 'zone';
    if (showRoute) zoneRouteInfo(sector, from.x, from.y, from.fuel, i, route);
    const isRoute = zoneRouteIndex(st) === i;
    const key = (i + 1) * 1e9 + lv * 1e8 + (showRoute ? Math.round(route.dist * 10) * 1000 + Math.round(from.fuel) * 2 : 0)
      + (isRoute ? 1 : 0) + (zm.mode === 'zone' ? 5e8 : 0);
    if (CARD.k === key) return;
    CARD.k = key;
    let n = 0;
    const row = (t, c = C_TEXT, b = false) => { const r = CARD.rows[n++]; r.t = t; r.c = c; r.b = b; r.on = true; };
    row(`${zoneSystemName(st, i)} · ${EXPLORE_LABELS[lv]}`, C_TEXT, true);
    row(`${starClassLabel(i)} · ${s.zone === 'core' ? 'rdzeń' : 'pogranicze'}`, C_DIM);
    if (lv >= EXPLORE.VISITED && s.faction) row(`właściciel: ${FACTIONS[s.faction]?.name || s.faction}${s.pirateBase ? ' — kryjówka' : ''}`, factionColor(s.faction));
    if (lv >= EXPLORE.SCANNED) {
      let kinds = '';
      for (let k = 0; k < s.planets.length && k < 6; k++) kinds += (k ? ', ' : '') + (PLANET_TYPE_LABELS[s.planets[k].type] || s.planets[k].type);
      row(`planet ${s.planets.length}${s.belts.length ? ` · pasy ${s.belts.length}` : ''}${kinds ? ` · ${kinds}` : ''}`, C_DIM);
    } else row(`zawartość nieznana (skan ≤ ${fmtNum(SECTOR_FLIGHT.scanRange, 1)} ly)`, 'rgba(150, 160, 180, 0.8)');
    if (showRoute) {
      row(`${fmtNum(route.dist, 1)} ly · przelot ${fmtZoneTime(route.time)} · nurt ${fmtZoneTime(route.timeBurn)}`);
      row(`paliwo na lot ${Math.round(route.fuel)} z ${Math.round(from.fuel)}${!route.enough ? ' — ZA MAŁO PALIWA' : ''}`, !route.enough ? '#ff9b7a' : C_TEXT);
      if (route.enough && route.noReturn) row('BEZ POWROTU — po dolocie paliwa nie starczy do układu z tankowaniem', '#ff9b7a', true);
      else if (s.zone === 'core' && s.faction) row('tankowanie: pełny bak po przylocie', 'rgba(150, 230, 170, 0.85)');
    }
    for (let r = n; r < CARD.rows.length; r++) CARD.rows[r].on = false;
    CARD.n = n;
    CARD.btn = showRoute ? (isRoute ? 'KURS WYZNACZONY' : `WYZNACZ KURS  (${o.keys?.route || 'R'})`) : '';
    CARD.btnRoute = isRoute;
  }

  // Mapa gwiezdna (podgląd z układu albo mapa w strefie): karta wybranego układu przy nim, trasa, WYZNACZ KURS.
  function drawMapHud(ctx, zm, W, H, o) {
    const st = zm.state;
    const hit = ov.hit.route;
    hit.on = false;
    // tytuł (dwa warianty, pieczone raz)
    if (!TITLE.zone) {
      TITLE.zone = `MAPA GWIEZDNA · ${o.keys?.map || 'M'} — powrót do lotu · LPM — wybór układu · ${o.keys?.route || 'R'} — wyznacz kurs · ${o.keys?.autopilot || 'T'} — autopilot`;
      TITLE.system = `MAPA GWIEZDNA · ${o.keys?.map || 'M'} — powrót do gry · Tab — CIC · LPM — wybór układu · ${o.keys?.route || 'R'} — wyznacz kurs`;
    }
    ctx.font = F_13B;
    ctx.fillStyle = 'rgba(160, 220, 255, 0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(zm.mode === 'zone' ? TITLE.zone : TITLE.system, W / 2, 28);
    ctx.textAlign = 'left';
    const i = zm.map.selected;
    if (i < 0) return;
    const s = S[i];
    const lv = st.exploration.level[i];
    ov.toScreen(s.x, s.y, ov._p);
    // karta pod podpisem układu (nazwa, klasa, planety — do ~22 px pod gwiazdą); gwiazda w px logicznych mapy →
    // px HUD-u (× jednostka / skala tekstu)
    const m2h = ov._mu / ov._hs;
    const off = (starSize(s.star) * 1.3 + 6) * m2h;
    const x = clamp(ov._p.x * m2h + off, 12, W - 340);
    const y = clamp(ov._p.y * m2h + 44, 40, H - 220);
    bakeCard(zm, i, lv, st.ship, o);
    const yy = drawRows(ctx, CARD.rows, CARD.n, x, y);
    if (CARD.btn) {
      ctx.font = F_12B;
      const w = ctx.measureText(CARD.btn).width + 16;
      hit.x = x - 8; hit.y = yy - 4; hit.w = w; hit.h = 22; hit.on = !CARD.btnRoute;
      ctx.strokeStyle = CARD.btnRoute ? 'rgba(140, 240, 255, 0.4)' : 'rgba(140, 240, 255, 0.9)';
      ctx.strokeRect(hit.x, hit.y, hit.w, hit.h);
      ctx.fillStyle = CARD.btnRoute ? 'rgba(140, 240, 255, 0.6)' : '#9ff5ff';
      ctx.fillText(CARD.btn, x, yy + 11);
    }
  }

  /**
   * Warstwa mapy: znaczniki informacji z rozmów (romb + podpis, gasną z wiekiem) i — w rozmowie — linia Atlas ↔ flota z
   * okręgiem wokół floty rozmówcy.
   */
  function drawContactMap(ctx, zm, W, H) {
    const st = zm.state;
    const marks = st.contactMarks;
    const P = ov._p;
    const z = ov.view.z;
    if (marks && marks.length) {
      ctx.font = MAP_FONT.f10b;
      ctx.textAlign = 'center';
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i];
        if (!inView(m.x, m.y, 60, W, H)) continue;
        ov.toScreen(m.x, m.y, P);
        const age = st.clock - m.t;
        ctx.globalAlpha = ov._la * clamp(1 - (age - 400) / 200, 0.35, 1);
        const col = m.kind === 'band' || m.kind === 'hideout' ? '#ff9b8a' : '#9fe8c0';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(P.x, P.y - 7); ctx.lineTo(P.x + 7, P.y); ctx.lineTo(P.x, P.y + 7); ctx.lineTo(P.x - 7, P.y);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.fillText(m.label, P.x, P.y - 12);
      }
      ctx.globalAlpha = ov._la;
      ctx.textAlign = 'left';
    }
    const c = zm.contact;
    if (!c || zm.mode !== 'zone') return;
    const f = st.fleets.fleets[c.index];
    if (!f || f.id !== c.fleetId) return;
    fleetAt(st, c.index, ov._fp);
    ov.toScreen(ov._fp.x, ov._fp.y, P);
    ov.toScreen(st.ship.x, st.ship.y, ov._q);
    const col = c.stanceTone === 'hot' ? 'rgba(255, 120, 100, 0.85)' : c.stanceTone === 'good' ? 'rgba(150, 240, 190, 0.85)' : 'rgba(160, 210, 255, 0.85)';
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.2;
    ctx.setLineDash(DASH_CHASE);
    ctx.beginPath();
    ctx.moveTo(ov._q.x, ov._q.y);
    ctx.lineTo(P.x, P.y);
    ctx.stroke();
    ctx.setLineDash(DASH_NONE);
    ctx.beginPath();
    ctx.arc(P.x, P.y, zoneFleetCircleR(f, z) + 4, 0, TAU);   // wokół kółka floty (szyk ruchu okrętów), nie w nim
    ctx.stroke();
  }

  /** Napisy panelu rozmowy przy zmianie treści (`c.rev`), szerokości albo klawiszy — zawijanie po `measureText`. */
  function bakeContact(ctx, c, w, o) {
    const keysK = `${o.keys?.attack || 'F'}`;
    if (TALK.c === c && TALK.rev === c.rev && TALK.w === w && TALK.keys === keysK) return;
    TALK.c = c; TALK.rev = c.rev; TALK.w = w; TALK.keys = keysK;
    TALK.head = `KONTAKT · ${c.name}`;
    TALK.headColor = c.kind === 'pirate' ? '#ff9b8a' : c.kind === 'trade' ? '#9ff5c4' : (FACTIONS[c.faction]?.color || '#a8d8ff');
    TALK.sub = `${c.kindLabel}${c.factionName ? ` · ${c.factionName}` : ''} · nastawienie: ${c.stance}`;
    TALK.cls.length = 0;
    for (const g of c.classes) TALK.cls.push(`${g.n} × ${CONTACT_CLASS_SHORT[g.cls] || g.label}`);
    TALK.stanceColor = C_TONE[c.stanceTone] || C_TEXT;
    TALK.ships = `okrętów: ${c.ships} · odległość ${fmtNum(c.dist, 2)} ly`;
    // linie floty w cudzysłowie, zawijane do szerokości panelu
    ctx.font = F_13;
    TALK.lines.length = 0;
    for (const line of c.lines) {
      const words = String(line).split(' ');
      let cur = '';
      for (const wd of words) {
        const t = cur ? `${cur} ${wd}` : wd;
        if (cur && ctx.measureText(t).width > w) { TALK.lines.push(cur); cur = wd; } else cur = t;
      }
      if (cur) TALK.lines.push(cur);
    }
    if (TALK.lines.length) { TALK.lines[0] = `„${TALK.lines[0]}`; TALK.lines[TALK.lines.length - 1] += '”'; }
    TALK.choices.length = 0;
    for (let k = 0; k < c.choices.length; k++) {
      const ch = c.choices[k];
      TALK.choices.push({ t: `${k + 1}  ${ch.label}`, why: ch.why ? `(${ch.why})` : '', enabled: ch.enabled, tone: ch.tone });
    }
    const leave = c.choices.some((x) => x.id === 'leave' && x.enabled);
    TALK.hint = `${c.choices.length > 1 ? `1–${c.choices.length} albo ↑ ↓ i Enter` : 'Enter'}${leave ? ' · Esc — odleć' : ''} · pad: krzyżak, A${leave ? ', B' : ''}`;
  }

  /**
   * PANEL ROZMOWY z flotą (warstwa HUD — skala napisów): kto (nazwa, rodzaj, frakcja, nastawienie), skład w sylwetkach
   * klas, linie floty, wybory (cyfry / strzałki + Enter / mysz / pad), podpowiedź klawiszy. Prawa część kadru — kamera
   * trzyma Atlasa i flotę w lewej.
   */
  function drawContact(ctx, zm, W, H, o) {
    const c = zm.contact;
    const PW = 400;
    const pad = 16;
    const x = Math.max(12, W - PW - 28);
    let y = Math.max(46, H * 0.12);
    bakeContact(ctx, c, PW - 2 * pad, o);
    // wysokość panelu: nagłówek 2 wiersze, siatka sylwetek (3 kolumny, rząd 50 px), wiersz liczby okrętów, linie, wybory,
    // podpowiedź
    const COLS = 3;
    const colW = (PW - 2 * pad) / COLS;
    const rowsShips = Math.max(1, Math.ceil(c.classes.length / COLS));
    const hPanel = pad + 13 + 18 + 8 + rowsShips * 50 + 8 + 28 + TALK.lines.length * 18 + 10 + TALK.choices.length * 28 + 4 + pad;
    ctx.fillStyle = 'rgba(5, 10, 20, 0.84)';
    ctx.fillRect(x, y, PW, hPanel);
    ctx.strokeStyle = TALK.headColor;
    ctx.globalAlpha = ov._la * 0.55;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, PW - 1, hPanel - 1);
    ctx.globalAlpha = ov._la;
    let yy = y + pad + 13;
    const tx = x + pad;
    ctx.textAlign = 'left';
    ctx.font = F_15B;
    ctx.fillStyle = TALK.headColor;
    ctx.fillText(TALK.head, tx, yy);
    yy += 18;
    ctx.font = F_12;
    ctx.fillStyle = TALK.stanceColor;
    ctx.fillText(TALK.sub, tx, yy);
    yy += 8;
    // sylwetki klas w siatce: rysunek (długość ∝ klasa, w granicach kolumny) nad podpisem „N × klasa”
    for (let g = 0; g < c.classes.length; g++) {
      const cl = c.classes[g];
      const h = contactHullImage(c.kind, cl.cls);
      const L = Math.min(colW - 10, 30 + (h.len - 6) * 6);
      const sx = tx + (g % COLS) * colW;
      const top = yy + Math.floor(g / COLS) * 50;
      const cy = top + 16;
      if (h.img) {
        const ar = h.img.naturalHeight / Math.max(1, h.img.naturalWidth);
        const hh = Math.min(26, L * ar);
        ctx.drawImage(h.img, sx, cy - hh / 2, hh / ar, hh);
      } else {
        // znak zastępczy (rysunek się wczytuje): grot
        ctx.fillStyle = TALK.headColor;
        ctx.beginPath();
        ctx.moveTo(sx + L, cy); ctx.lineTo(sx, cy - L * 0.18); ctx.lineTo(sx + L * 0.12, cy); ctx.lineTo(sx, cy + L * 0.18);
        ctx.closePath();
        ctx.fill();
      }
      ctx.font = F_11;
      ctx.fillStyle = C_DIM;
      ctx.fillText(TALK.cls[g] || '', sx, top + 42);
    }
    yy += rowsShips * 50 + 8;
    ctx.font = F_11;
    ctx.fillStyle = C_MUTED;
    ctx.fillText(TALK.ships, tx, yy);
    yy += 28;
    // linie floty
    ctx.font = F_13;
    ctx.fillStyle = C_TEXT;
    for (let i = 0; i < TALK.lines.length; i++) { ctx.fillText(TALK.lines[i], tx, yy); yy += 18; }
    yy += 10;
    // wybory
    for (let k = 0; k < TALK.choices.length; k++) {
      const ch = TALK.choices[k];
      const hit = TALK.hits[k];
      if (!hit) break;
      hit.x = x + 8; hit.y = yy - 17; hit.w = PW - 16; hit.h = 24; hit.on = true;
      if (k === c.selected && ch.enabled) {
        ctx.fillStyle = 'rgba(120, 190, 255, 0.16)';
        ctx.fillRect(hit.x, hit.y, hit.w, hit.h);
        ctx.strokeStyle = 'rgba(150, 215, 255, 0.75)';
        ctx.strokeRect(hit.x + 0.5, hit.y + 0.5, hit.w - 1, hit.h - 1);
      }
      ctx.font = F_13B;
      ctx.fillStyle = !ch.enabled ? C_MUTED : ch.tone === 'hot' ? '#ffab9a' : C_TEXT;
      ctx.fillText(ch.t, tx, yy);
      if (ch.why) {
        const wT = ctx.measureText(ch.t).width;
        ctx.font = F_11;
        ctx.fillStyle = C_MUTED;
        ctx.fillText(ch.why, tx + wT + 8, yy);
      }
      yy += 28;
    }
    ctx.font = F_11;
    ctx.fillStyle = C_MUTED;
    ctx.fillText(TALK.hint, tx, yy + 2);
  }

  function drawLog(ctx, zm, W, H) {
    const st = zm.state;
    if (!st.log.length || !zm.showsZone) return;
    ctx.font = F_11;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 3;
    let y = H - 18;
    for (let k = st.log.length - 1, n = 0; k >= 0 && n < 6; k--, n++) {
      const l = st.log[k];
      // napis wpisu pieczony raz na wpis (zegar strefy + tekst)
      if (l._d === undefined) l._d = `${clock(l.t)}  ${l.text}`;
      const age = st.clock - l.t;
      ctx.globalAlpha = (clamp(1 - (age - 12) / 8, 0.25, 1)) * ov._la;
      ctx.fillStyle = l.cls === 'hot' ? '#ff8f80' : l.cls === 'disc' ? '#9fe8c0' : 'rgba(200, 215, 235, 0.9)';
      ctx.fillText(l._d, 16, y);
      y -= 15;
    }
    ctx.globalAlpha = ov._la;
    ctx.shadowBlur = 0;
  }

  return ov;
}

/** Zakrycie przejścia `fade` (czerń o alfie `cover`) — efekty z rejestru (etap 3) rysują własne. */
export function drawZoneTransitionCover(ctx, tr, W, H, dpr = 1) {
  if (!tr || !(tr.cover > 0.001) || tr.fx !== 'fade') return;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = tr.cover;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  if (tr.phase === 'hold' && tr.params?.targetName && tr.kind === 'arrive') {
    // napis pieczony raz na przejście
    if (tr._coverText === undefined) tr._coverText = `SKOK: ${String(tr.params.targetName).toUpperCase()}`;
    ctx.font = `600 ${Math.round(16 * zoneTextScale(H))}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(200, 230, 255, 0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(tr._coverText, W / 2, H / 2);
  }
  ctx.restore();
}

/** Margines przekaźników rdzenia (UI): flota w zasięgu przekaźników rdzenia. */
export const ZONE_RELAY_MARGIN = FLEET_DEFAULTS.relayMargin;
