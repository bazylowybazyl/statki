// Suchy dok floty — STELAŻE i wyrzut przez otwarte plecy (propozycja 2026-11-22, druga wersja; ocena czeka).
// Szkic użytkownika: kręgosłup z parami ramion pod ~45° i pancernikami po obu stronach; „w razie wojny lub ataku dok
// otwiera swoje plecy i wyrzuca statki z wewnątrz”. Uwaga do pierwszej wersji (jeden stelaż z pasami wyrzutu przez cały
// dok): „myślałem, żeby wystrzeliwać stelaż, a potem statki — dzięki temu masz więcej miejsca i możesz zrobić kilka
// stelaży; teraz jeden stelaż zajmuje ci cały środek”.
// Czysty moduł (bez three i DOM): jedno źródło układu i ruchu dla podglądu 2D (`dema/suchy-dok-stelaze.html`), testu
// (`tests/stelazeFloty.test.mjs`) i — po akceptacji — brył i ruchu w demach portu i ringu.
//
// UKŁAD LOKALNY doku: x — w poprzek (ku +s, w prawo na ekranie), y — od ringu w przestrzeń (oś doku = promień przez
// środek wylotu na drogę; na osi y = v). Kurs h: kierunek (cos h, sin h) w (x, y); w układzie kompleksu H = h − φ.
//
// STELAŻ = rama na własnej szynie w dnie doku, stojąca rufami okrętów ku hali przyjęć, dziobami ku wrotom:
//  • JODEŁKA (szkic): kręgosłup z obrotnicami i pary ramion pod θ = 45°; ramiona jednej strony równoległe, odstęp
//    węzłów z szerokości kadłubów — przy zwolnieniu każdy okręt zjeżdża z ramienia po swojej prostej;
//  • KOLUMNY: okręty prosto, jeden za drugim (nosiciele, Atlas — pod 45° zajmowałyby za dużo miejsca).
// Stelaże stoją obok siebie, ciasno — w doku nie potrzeba pustych pasów, bo okręty zwalniają się dopiero za wrotami.
// PARKOWANIE: okręt wlatuje sam wylotem z drogi do hali przyjęć, przesuwa się bokiem nad kołyskę głowicy swojego
// stelaża i siada; dalej wózek po stelażu (`yardSleds.js`): kręgosłup → obrotnica (stop, obrót o θ, stop) → ramię,
// albo prosto w dół kolumny. Ramię z kilkoma kadłubami i kolumna zapełniają się od wrót.
// WYRZUT (2026-11-23): POLE SIŁOWE w plecach doku gaśnie (połowy zasłony chowają się do emiterów przy ścianach
// bocznych), stelaże PRZYPIĘTE do doku wysuwają się po szynach za plecy doku, wypuszczają okręty falami (większe
// kadłuby pierwsze) i wracają; na końcu pole wraca. Symulacja (`verifyFleetRacks`) pilnuje, żeby nikt się nie spotkał,
// nie trafił w pole ani w emiter, w cudzy stelaż i nie wjechał w cudzy płomień; parametry wyrzutu wybrane
// przeszukaniem tak, że zmiana każdego o krok w obie strony też przechodzi.
import { K7_ATLAS } from '../../src/3d/haloRing/haloPortK7Layout.js';
import { trafficHullRenderSize } from '../../src/data/trafficHulls.js';
// AGENT: layout.js importuje ten moduł (basen z wrotami i stanowiska stelaży), a ten — layout.js: cykl importów.
// Wartości z layout.js czytaj dopiero W FUNKCJACH (np. `const R0 = YARD_R0` w buildFleetRacks), nigdy na poziomie
// modułu — przy wejściu przez layout.js ten moduł wykonuje się pierwszy i stałe layout.js nie są jeszcze gotowe.
import { YARD_R0, YARD_RING, yardPoint } from './layout.js';
import { SLED_MOTION, createTrackLeg, rectsOverlap, speedAt, speedProfile, wrapPi } from './yardSleds.js';
import { dutyPose, planDutyLaunch } from './fleetDuty.js';

const HALF_PI = Math.PI / 2;
const DEG = Math.PI / 180;

const hullSize = (id) => {
  const z = trafficHullRenderSize(id);
  return { len: z.w, beam: z.h };
};

/**
 * Klasy okrętów floty w doku: wymiary obrazu (ruch v2; Atlas — K-7) i lot po zwolnieniu: ciąg silników [j./s²],
 * największa prędkość kątowa [°/s] i prędkość, powyżej której silniki już nie dokładają ciągu [j./s] (nie hamują).
 */
export const FLEET_CLASSES = Object.freeze({
  frigate: Object.freeze({ id: 'frigate', hullId: 'terran_frigate', ...hullSize('terran_frigate'), label: 'fregata', engine: 95, turn: 40, vcap: 1300 }),
  destroyer: Object.freeze({ id: 'destroyer', hullId: 'terran_destroyer', ...hullSize('terran_destroyer'), label: 'niszczyciel', engine: 80, turn: 30, vcap: 1200 }),
  battleship: Object.freeze({ id: 'battleship', hullId: 'terran_battleship', ...hullSize('terran_battleship'), label: 'pancernik', engine: 60, turn: 18, vcap: 1100 }),
  carrier: Object.freeze({ id: 'carrier', hullId: 'terran_carrier', ...hullSize('terran_carrier'), label: 'nosiciel', engine: 42, turn: 12, vcap: 1000 }),
  atlas: Object.freeze({ id: 'atlas', hullId: 'atlas', len: K7_ATLAS.w, beam: K7_ATLAS.h, label: 'Atlas', engine: 38, turn: 10, vcap: 1000 })
});

export const FLEET_RACK = Object.freeze({
  angle: Math.PI / 4,   // ramiona jodełki od osi stelaża ku wrotom (szkic użytkownika: ~45°)
  gap: 100,             // prześwit prostopadły między sąsiednimi ramionami jednej strony
  colGap: 120,          // odstęp kadłubów w kolumnie (rufa → dziób) i na ramieniu z kilkoma kadłubami
  colPad: 150,          // odstęp kolumn obok siebie w jednym stelażu
  corridorPad: 90,      // korytarz kręgosłupa: pół-szerokość przejeżdżającego kadłuba + zapas
  discPad: 70,          // zapas koła obrotu na obrotnicy
  rackPad: 70,          // rama stelaża wystaje za obrys kadłubów
  rackGap: 160,         // odstęp ram sąsiednich stelaży w doku
  backIn: 8900,         // lico wewnętrzne pasa pola siłowego w osi [v] — w miejscu dawnej ściany tylnej z dokami
  doorT: 300,           // pas pola siłowego w plecach doku (lico zewnętrzne v 9 200 = dawna ściana tylna; dok nie rośnie)
  doorPad: 260,         // przód ramy stelaża od lica wewnętrznego zamkniętych wrót
  wallPad: 120,         // rama stelaża od lica ściany bocznej
  headPad: 160,         // rufa kadłuba na kołysce głowicy od lica belki przy drodze
  hallPad: 120,         // prześwit między pasem hali przyjęć (jazda bokiem na głowicę) a ramami stelaży
  doorTime: 1.6,        // pole siłowe gaśnie (zasłona chowa się do emiterów) i wraca [s]
  // --- wyrzut z przypiętych stelaży (decyzja użytkownika 2026-11-23)
  extend: 2600,         // wysuw stelaża po jego szynach za plecy doku (za pas pola) [j.]
  attach: 300,          // tył wysuniętego stelaża zostaje w doku co najmniej tyle przed licem wewnętrznym pasa pola
  extendV: 560,         // wysuw i powrót: przelot [j./s] i największe przyspieszenie [j./s²] (rusza i staje łagodnie)
  extendA: 200,
  sideShift: 720,       // nosiciele 2 × 2: dolna para rozjeżdża się na boki o tyle (wysuwane poprzecznice)
  sideV: 320,           //   przelot [j./s] i przyspieszenie [j./s²] rozsuwu
  sideA: 220,
  sideClear: 60,        //   rozsuw rusza, gdy rufa dolnego nosiciela minie lico zewnętrzne pasa pola o tyle
  waveDelay: 2,         // następna fala (jodełki) rusza z wysuwem tyle po zwolnieniu okrętów poprzedniej [s]
  hold: 1.5,            // stelaż (i poprzecznice) wraca tyle po zwolnieniu swojego ostatniego okrętu [s]
  closeGap: 2,          // pole wraca tyle po powrocie ostatniego stelaża (i po odlocie okrętów z zasięgu zasłony)
  hingeR: 250,          // emiter pola w narożu ściany bocznej (sprawdzanie)
  push: 260,            // pchnięcie okrętu przy zwolnieniu [j./s]: kolumny — prosto, jodełka — wzdłuż ramienia
  igniteBig: 1.5,       // fala 1 (Atlas, nosiciele): zapłon po zwolnieniu [s]
  turnBig: 3,           // nosiciele dolnej pary: skręt o colFan na boki po tylu sekundach
  colFan: 5 * DEG,      //   dolna para nosicieli odchodzi na boki o tyle
  innerDelay: 8.5,      // jodełki: ramiona zewnętrzne startują razem, wewnętrzne (ku osi doku) później — lewej po tylu
                        //   sekundach, prawej po dwóch takich odstępach (ich tory krzyżują się przed stelażem Atlasa)
  igniteArm: 2,         // jodełka: zapłon po zwolnieniu [s] (płomień wzdłuż własnego toru — sąsiedzi na równoległych)
  plume: 0.7,           // płomień za rufą: długość = plume × długość kadłuba (sprawdzanie)
  flyOut: 9000,         // za plecami doku: dystans do zaniku okrętu [j.]
  dt: 0.05              // krok całkowania lotu po zwolnieniu [s]
});

const B1 = Object.freeze({ cls: 'battleship', n: 1 });
/**
 * Obsada: stelaże od lewej do prawej i FALE wyrzutu (decyzja użytkownika 2026-11-23: „wpierw większe hulle — środkowy
 * oraz dwa boczne”, „potem cofasz racki większych hulli i wysuwasz battleshipy”). Atlas w środku, pod wylotem na
 * drogę — gracz wlatuje do domu prosto.
 */
export const FLEET_RACK_PLAN = Object.freeze({
  racks: Object.freeze([
    Object.freeze({ id: 'NL', type: 'columns', cls: 'carrier', cols: 2, rows: 2, label: 'nosiciele' }),
    Object.freeze({ id: 'PL', type: 'chevron', lines: Object.freeze([B1, B1, B1]), label: 'pancerniki' }),
    Object.freeze({ id: 'A', type: 'columns', cls: 'atlas', cols: 1, rows: 1, label: 'Atlas', home: true }),
    Object.freeze({ id: 'PP', type: 'chevron', lines: Object.freeze([B1, B1, B1]), label: 'pancerniki' }),
    Object.freeze({ id: 'NP', type: 'columns', cls: 'carrier', cols: 2, rows: 2, label: 'nosiciele' })
  ]),
  waves: Object.freeze([Object.freeze(['A', 'NL', 'NP']), Object.freeze(['PL', 'PP'])])
});

// ---------------------------------------------------------------------------
// Narzędzia płaskie

/** Odległość punktu od prostokąta (środek, kurs, pół-długość, pół-szerokość); 0 — punkt w środku. */
export function pointRectDist(px, py, cx, cy, h, hl, hw) {
  const c = Math.cos(h);
  const s = Math.sin(h);
  const dx = px - cx;
  const dy = py - cy;
  const a = Math.max(0, Math.abs(dx * c + dy * s) - hl);
  const b = Math.max(0, Math.abs(-dx * s + dy * c) - hw);
  return Math.sqrt(a * a + b * b);
}

/** Prostokąt (środek, kurs, pół-długość, pół-szerokość) nachodzi na wielokąt wypukły [[x, y] × n] — osie rozdzielające. */
export function rectPolyOverlap(cx, cy, h, hl, hw, poly) {
  const rc = rectCorners(cx, cy, h, hl, hw);
  for (const pts of [rc, poly]) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const ax = -(b[1] - a[1]);
      const ay = b[0] - a[0];
      let a0 = Infinity;
      let a1 = -Infinity;
      let b0 = Infinity;
      let b1 = -Infinity;
      for (const [x, y] of rc) { const d = x * ax + y * ay; if (d < a0) a0 = d; if (d > a1) a1 = d; }
      for (const [x, y] of poly) { const d = x * ax + y * ay; if (d < b0) b0 = d; if (d > b1) b1 = d; }
      if (a1 < b0 || b1 < a0) return false;
    }
  }
  return true;
}

/** Narożniki prostokąta [[x, y] × 4]. */
export function rectCorners(cx, cy, h, hl, hw) {
  const c = Math.cos(h);
  const s = Math.sin(h);
  return [
    [cx + c * hl - s * hw, cy + s * hl + c * hw],
    [cx - c * hl - s * hw, cy - s * hl + c * hw],
    [cx - c * hl + s * hw, cy - s * hl - c * hw],
    [cx + c * hl + s * hw, cy + s * hl - c * hw]
  ];
}

const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : (1 - Math.cos(Math.PI * u)) / 2);

// ---------------------------------------------------------------------------
// Przejazd wózka z postojami (parkowanie): odcinki z hamowaniem do zera NA KAŻDYM końcu (także ostatnim — kadłub
// staje na stanowisku), obroty w miejscu między odcinkami — profil jak `planSled` stoczni (yardSleds.js).

const MOVE = 0;
const TURN = 1;

export function planRide(points, len, beam, motion = SLED_MOTION) {
  const legs = points.map((pts) => createTrackLeg(pts));
  const T90 = motion.turnBase + motion.turnPerLen * len;
  const phases = [];
  let t = 0;
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const prof = speedProfile(leg.len, motion.vmax, motion.accel, true);
    phases.push({ kind: MOVE, t0: t, T: prof.T, leg, prof });
    t += prof.T;
    if (i === legs.length - 1) break;
    const dh = wrapPi(legs[i + 1].h0 - leg.h1);
    if (Math.abs(dh) < 1e-4) continue;
    const Tr = (T90 * Math.abs(dh)) / HALF_PI;
    phases.push({ kind: TURN, t0: t, T: 2 * motion.dwell + Tr, x: leg.x1, y: leg.z1, h0: leg.h1, dh, Tr, dwell: motion.dwell });
    t += 2 * motion.dwell + Tr;
  }
  return { legs, phases, T: t, len, beam };
}

const _sp = { d: 0, v: 0 };
const _lp = { x: 0, z: 0 };
/** Poza w chwili τ od wyjazdu: out.x, out.y, out.h, out.v, out.turning. */
export function ridePose(plan, tau, out) {
  const ph = plan.phases;
  let i = 0;
  while (i + 1 < ph.length && tau >= ph[i + 1].t0) i++;
  const p = ph[i];
  if (p.kind === TURN) {
    out.x = p.x;
    out.y = p.y;
    out.v = 0;
    out.turning = true;
    const u = tau - p.t0 - p.dwell;
    out.h = p.h0 + p.dh * ease(u / p.Tr);
    return out;
  }
  out.turning = false;
  speedAt(p.prof, Math.max(0, tau - p.t0), _sp);
  p.leg.at(_sp.d, _lp);
  out.x = _lp.x;
  out.y = _lp.z;
  out.h = p.leg.h0;
  out.v = _sp.v;
  return out;
}

// ---------------------------------------------------------------------------
// Wnętrze stelaży (współrzędne doku z osią stelaża w x = 0; przesunięcie na miejsce — później)

/** Jodełka: węzły na kręgosłupie, ramiona pod θ, kadłuby (rufa przy kręgosłupie) tak, żeby górne stały od `yTop`. */
function buildChevron(spec, cfg, yTop, headY) {
  const th = cfg.angle;
  const sn = Math.sin(th);
  const cs = Math.cos(th);
  const lines = spec.lines.map((d, k) => ({ k, C: FLEET_CLASSES[d.cls], n: d.n }));
  const spacing = (a, b) => ((a.beam + b.beam) / 2 + cfg.gap) / sn;
  const place = (y1) => {
    let y0 = y1;
    lines.forEach((ln, k) => {
      if (k > 0) y0 += spacing(lines[k - 1].C, ln.C);
      ln.y0 = y0;
    });
    const D = lines.map((ln) => ({ y: ln.y0, r: 0.5 * Math.hypot(ln.C.len, ln.C.beam) + cfg.discPad }));
    // korytarz: kadłub jedzie kręgosłupem z kołyski głowicy do swojego węzła
    const S = lines.map((ln) => {
      const yh = headY(ln.C);
      return { y: (yh + ln.y0) / 2, hl: (ln.y0 - yh) / 2 + ln.C.len / 2, hw: ln.C.beam / 2 + cfg.corridorPad };
    });
    for (const ln of lines) {
      const C = ln.C;
      ln.arms = [-1, 1].map((sg) => {
        const dx = sg * sn;
        const dy = cs;
        const h = Math.atan2(dy, dx);
        const clear = (t) => {
          for (let j = 0; j < ln.n; j++) {
            const c = t + C.len / 2 + j * (C.len + cfg.colGap);
            const x = dx * c;
            const y = ln.y0 + dy * c;
            for (const q of S) if (rectsOverlap(x, y, h, C.len / 2, C.beam / 2, 0, q.y, HALF_PI, q.hl, q.hw)) return false;
            for (const q of D) if (pointRectDist(0, q.y, x, y, h, C.len / 2, C.beam / 2) < q.r) return false;
          }
          return true;
        };
        let t = 0;
        while (!clear(t) && t < 6000) t += 10;
        const slots = [];
        for (let j = 0; j < ln.n; j++) {
          const c = t + C.len / 2 + j * (C.len + cfg.colGap);
          slots.push({ c, x: dx * c, y: ln.y0 + dy * c });
        }
        return { side: sg, dir: [dx, dy], h, t, slots };
      });
    }
    let top = Infinity;
    for (const ln of lines) {
      for (const arm of ln.arms) {
        for (const s of arm.slots) for (const [, y] of rectCorners(s.x, s.y, arm.h, ln.C.len / 2, ln.C.beam / 2)) top = Math.min(top, y);
      }
    }
    return top;
  };
  let y1 = yTop + 400;
  for (let it = 0; it < 6; it++) {
    const top = place(y1);
    if (Math.abs(top - (yTop + cfg.rackPad)) < 0.5) break;
    y1 += yTop + cfg.rackPad - top;
  }
  // obrys: kadłuby + rama
  let maxX = 0;
  let maxY = -Infinity;
  for (const ln of lines) {
    for (const arm of ln.arms) {
      for (const s of arm.slots) {
        for (const [x, y] of rectCorners(s.x, s.y, arm.h, ln.C.len / 2, ln.C.beam / 2)) {
          maxX = Math.max(maxX, Math.abs(x));
          maxY = Math.max(maxY, y);
        }
      }
    }
  }
  return { lines, halfW: maxX + cfg.rackPad, yBot: maxY + cfg.rackPad };
}

/** Kolumny: okręty prosto, dziobem do wrót; `cols` obok siebie, `rows` jeden za drugim od `yTop`. */
function buildColumns(spec, cfg, yTop) {
  const C = FLEET_CLASSES[spec.cls];
  const cols = [];
  for (let j = 0; j < spec.cols; j++) {
    const x = (j - (spec.cols - 1) / 2) * (C.beam + cfg.colPad);
    const slots = [];
    for (let r = 0; r < spec.rows; r++) slots.push({ r, x, y: yTop + cfg.rackPad + C.len / 2 + r * (C.len + cfg.colGap) });
    cols.push({ j, x, slots });
  }
  const halfW = ((spec.cols - 1) / 2) * (C.beam + cfg.colPad) + C.beam / 2 + cfg.rackPad;
  const yBot = yTop + cfg.rackPad + spec.rows * C.len + (spec.rows - 1) * cfg.colGap + cfg.rackPad;
  return { C, cols, halfW, yBot };
}

// ---------------------------------------------------------------------------
// Układ

export function buildFleetRacks({ plan = FLEET_RACK_PLAN, cfg = FLEET_RACK } = {}) {
  const R0 = YARD_R0;
  const Y = YARD_RING;
  const Bz = Y.basin;
  const vRoad = Y.innerT + Y.roadW;               // 3 600 — lico rzędu zewnętrznego od strony drogi
  const front1 = vRoad + Bz.front;                // 4 300 — lico belki przy drodze od strony basenu
  const in0 = Bz.s0 + Bz.side;
  const in1 = Bz.s1 - Bz.side;
  const mouthC = (in0 + in1) / 2;
  const phi = mouthC / R0;
  const O = yardPoint(mouthC, 0);
  const rx = Math.sin(phi);
  const rz = Math.cos(phi);
  const tx = Math.cos(phi);
  const tz = -Math.sin(phi);
  const at = (x, y, out = [0, 0]) => {
    out[0] = O[0] + rx * y + tx * x;
    out[1] = O[1] + rz * y + tz * x;
    return out;
  };
  const toLocal = (px, pz, out = {}) => {
    const dx = px - O[0];
    const dz = pz - O[1];
    out.x = dx * tx + dz * tz;
    out.y = dx * rx + dz * rz;
    return out;
  };
  const arcLocal = (s, v) => {
    const p = yardPoint(s, v);
    return toLocal(p[0], p[1], {});
  };
  const wallQuad = (a, b) => [arcLocal(a, vRoad), arcLocal(b, vRoad), arcLocal(b, cfg.backIn + cfg.doorT), arcLocal(a, cfg.backIn + cfg.doorT)].map((q) => [q.x, q.y]);
  const tanW = Math.tan((in1 - mouthC) / R0);
  /** x lica wewnętrznego prawej ściany bocznej na głębokości y (lewa: −). */
  const wallX = (y) => (R0 + y) * tanW;
  const vOut = cfg.backIn + cfg.doorT;
  const problems = [];

  // --- POLE SIŁOWE w plecach doku (decyzja użytkownika 2026-11-23: „zamiast otwierać bramy — zrób pole siłowe”, wzór —
  // pola sił bram hali K-7): dwie połowy zasłony od EMITERÓW w zewnętrznych narożach ścian bocznych do osi doku, w pasie
  // dawnych skrzydeł wrót (lico zewnętrzne = koniec ścian bocznych, grubość pasa `doorT`). Zamknięte pole to przegroda
  // jak dawne wrota (bryły kolizji 'door' — do doku wlatuje się tylko od drogi); na alarm połowy chowają się do emiterów
  // (`doorTime`), po wyrzucie wracają od emiterów ku osi. AGENT: nazwy `doors` / `leaves` / `pin` / `doorU` zostały
  // z czasów skrzydeł (`pin` = emiter, „otwarcie” u = ile zasłony schowane).
  const tip = arcLocal(mouthC, vOut);
  const leaves = [-1, 1].map((sg) => {
    const pin = arcLocal(sg > 0 ? in1 : in0, vOut);
    const dx = tip.x - pin.x;
    const dy = tip.y - pin.y;
    const len = Math.hypot(dx, dy);
    const a0 = Math.atan2(dy, dx);
    return { sg, pin: [pin.x, pin.y], len, a0, T: cfg.doorT };
  });
  /**
   * Poza połowy pola przy „otwarciu” u ∈ [0, 1] (0 — zasłona do osi doku, 1 — schowana w emiterze): długość, wielokąt
   * [[x, y] × 4], prostokąt do kolizji (środek, kurs, pół-długość, pół-szerokość).
   */
  const leafPose = (leaf, u, out = {}) => {
    const a = leaf.a0;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const nx = leaf.sg > 0 ? -uy : uy;
    const ny = leaf.sg > 0 ? ux : -ux;
    const L = Math.max(1, leaf.len * (1 - ease(u)));
    const [px, py] = leaf.pin;
    out.angle = a;
    out.len = L;
    out.k = L / leaf.len;
    out.poly = [
      [px, py],
      [px + ux * L, py + uy * L],
      [px + ux * L + nx * leaf.T, py + uy * L + ny * leaf.T],
      [px + nx * leaf.T, py + ny * leaf.T]
    ];
    out.cx = px + (ux * L + nx * leaf.T) / 2;
    out.cy = py + (uy * L + ny * leaf.T) / 2;
    out.h = a;
    out.hl = L / 2;
    out.hw = leaf.T / 2;
    out.inner = [px + nx * leaf.T, py + ny * leaf.T];
    out.ux = ux;
    out.uy = uy;
    return out;
  };
  const closed = leaves.map((lf) => leafPose(lf, 0));
  const doorInnerY = (x) => {
    const L = closed[x >= 0 ? 1 : 0];
    const [qx, qy] = L.inner;
    return qy + ((x - qx) * L.uy) / L.ux;
  };
  const doorOuterY = (x) => {
    const L = closed[x >= 0 ? 1 : 0];
    const [qx, qy] = L.poly[0];
    return qy + ((x - qx) * L.uy) / L.ux;
  };
  const inside = (x, y, pad = 0) => y >= front1 + pad && Math.abs(x) <= wallX(y) - pad && y <= doorInnerY(x) - pad;
  const headY = (C) => front1 + cfg.headPad + C.len / 2;

  // --- stelaże: wnętrze (oś w x = 0), szerokości, miejsca obok siebie, hala przyjęć
  const build = (spec, yTop) => (spec.type === 'chevron' ? { type: 'chevron', ...buildChevron(spec, cfg, yTop, headY) } : { type: 'columns', ...buildColumns(spec, cfg, yTop) });
  let inner = plan.racks.map((spec) => build(spec, 0));
  const widths = inner.map((b) => 2 * b.halfW);
  const total = widths.reduce((a, w) => a + w, 0) + cfg.rackGap * (widths.length - 1);
  const xs = [];
  let cur = -total / 2;
  for (const w of widths) {
    xs.push(cur + w / 2);
    cur += w + cfg.rackGap;
  }
  // hala: pas, którym kadłuby jadą bokiem z osi wylotu na głowice stelaży (Atlas w osi nie jedzie bokiem)
  let strafeLen = 0;
  plan.racks.forEach((spec, i) => {
    const b = inner[i];
    const heads = b.type === 'chevron' ? [xs[i]] : b.cols.map((c) => xs[i] + c.x);
    const lens = b.type === 'chevron' ? b.lines.map((ln) => ln.C.len) : [b.C.len];
    if (heads.some((x) => Math.abs(x) > 1)) strafeLen = Math.max(strafeLen, ...lens);
  });
  const hallBottom = front1 + cfg.headPad + strafeLen + cfg.hallPad;
  inner = plan.racks.map((spec) => build(spec, hallBottom));

  const racks = [];
  const slots = [];
  plan.racks.forEach((spec, i) => {
    const b = inner[i];
    const x0 = xs[i];
    const rack = {
      id: spec.id, type: b.type, spec, label: spec.label, x: x0, yTop: hallBottom, yBot: b.yBot, halfW: b.halfW,
      len: b.yBot - hallBottom, home: !!spec.home, slots: [], rails: [], lines: null, cols: null
    };
    rack.yc = (rack.yTop + rack.yBot) / 2;
    if (b.type === 'chevron') {
      rack.lines = b.lines.map((ln) => ({ k: ln.k, C: ln.C, n: ln.n, y0: ln.y0, arms: ln.arms.map((arm) => ({ ...arm })) }));
      rack.spine = { x: x0, y0: headY(b.lines[0].C), y1: Math.max(...b.lines.map((ln) => ln.y0)) + 200 };
      for (const ln of rack.lines) {
        for (const arm of ln.arms) {
          const tag = arm.side < 0 ? 'L' : 'P';
          const last = arm.slots[arm.slots.length - 1];
          arm.end = [x0 + arm.dir[0] * (last.c + ln.C.len / 2 + 40), ln.y0 + arm.dir[1] * (last.c + ln.C.len / 2 + 40)];
          arm.node = [x0, ln.y0];
          arm.slots.forEach((s, j) => {
            const slot = {
              id: `${spec.id}-${ln.k + 1}${tag}${ln.n > 1 ? j + 1 : ''}`, kind: 'arm', rack, cls: ln.C.id, C: ln.C, hullId: ln.C.hullId,
              side: arm.side, line: ln.k, arm, order: ln.n - 1 - j, x: x0 + s.x, y: s.y, h: arm.h, len: ln.C.len, beam: ln.C.beam,
              home: false
            };
            rack.slots.push(slot);
            slots.push(slot);
          });
        }
      }
    } else {
      rack.cols = b.cols.map((c) => ({ j: c.j, x: x0 + c.x, y0: headY(b.C), y1: rack.yBot - cfg.rackPad, slots: [] }));
      for (const col of rack.cols) {
        const src = b.cols[col.j];
        src.slots.forEach((s) => {
          const slot = {
            id: `${spec.id}${b.cols.length > 1 ? col.j + 1 : ''}${spec.rows > 1 ? '-' + (s.r + 1) : ''}`, kind: 'col', rack, col, cls: b.C.id, C: b.C,
            hullId: b.C.hullId, side: b.cols.length > 1 ? (col.j < (b.cols.length - 1) / 2 ? -1 : 1) : 0, order: spec.rows - 1 - s.r,
            row: s.r, x: col.x, y: s.y, h: HALF_PI, len: b.C.len, beam: b.C.beam, home: !!spec.home
          };
          rack.slots.push(slot);
          col.slots.push(slot);
          slots.push(slot);
        });
      }
    }
    // położenie kadłuba względem środka stelaża w jego ramie (w przód, w prawo) i kurs względem stelaża
    for (const s of rack.slots) {
      s.fwd = s.y - rack.yc;
      s.right = s.x - rack.x;
      s.hRel = s.h - HALF_PI;
    }
    racks.push(rack);
  });
  const rackById = new Map(racks.map((r) => [r.id, r]));

  // stelaże mieszczą się w doku (narożniki ram)
  for (const r of racks) {
    for (const [x, y] of rectCorners(r.x, r.yc, HALF_PI, r.len / 2, r.halfW)) {
      if (!inside(x, y, 0)) { problems.push(`stelaż ${r.id}: rama wystaje poza dok (${Math.round(x)}, ${Math.round(y)})`); break; }
    }
    if (r.yBot > doorInnerY(r.x + Math.sign(r.x || 1) * r.halfW) - cfg.doorPad) problems.push(`stelaż ${r.id}: za blisko wrót`);
  }

  // --- kołyski głowic i przejazdy wózków na stanowiska
  const cradle = (slot) => (slot.kind === 'col' ? { x: slot.col.x, y: headY(slot.C) } : { x: slot.rack.x, y: headY(slot.C) });
  const rideOf = (slot) => {
    const c = cradle(slot);
    if (slot.kind === 'col') return planRide([[[c.x, c.y], [slot.x, Math.max(slot.y, c.y + 1)]]], slot.len, slot.beam);
    const ln = slot.rack.lines[slot.line];
    return planRide([[[c.x, c.y], [c.x, ln.y0]], [[c.x, ln.y0], [slot.x, slot.y]]], slot.len, slot.beam);
  };

  // --- WYRZUT Z PRZYPIĘTYCH STELAŻY (decyzja użytkownika 2026-11-23, po obejrzeniu 3D: „nie wyrzucasz całych racków,
  // one mają być przymocowane do hali, wyjeżdżać z niej trochę i statki wtedy wylatują”; „wpierw większe hulle —
  // środkowy oraz dwa boczne”; „potem cofasz racki większych hulli i wysuwasz battleshipy”). Stelaż jedzie po swoich
  // szynach o `extend` za wrota (tył zostaje w doku ≥ `attach` przed licem wewnętrznym wrót), wypuszcza okręty i wraca.
  // FALA 1 — Atlas i nosiciele, wszystkie okręty naraz; nosiciele 2 × 2 („podczas jazdy w dół te dwa idą na boki, żeby
  // te górne wystrzelić w dół”): w końcówce wysuwu dolna para — już za wrotami — rozjeżdża się na boki po wysuwanych
  // poprzecznicach, górna para startuje prosto środkiem. FALA 2 — jodełki, gdy stelaże fali 1 się cofają: pancerniki
  // zjeżdżają wzdłuż ramion i lecą dalej pod 45° (równolegle do otwartych skrzydeł, każdy własnym torem): najpierw ramiona
  // zewnętrzne obu jodełek, potem wewnętrzne lewej, na końcu wewnętrzne prawej — te tory krzyżują się przed stelażem
  // Atlasa. Na końcu, gdy stelaże wróciły, a okręty odleciały spod skrzydeł, wrota się zamykają.
  const nWaves = plan.waves.length;
  const waveOf = new Map();
  plan.waves.forEach((g, gi) => g.forEach((id) => waveOf.set(id, gi)));
  const sideProf = speedProfile(cfg.sideShift, cfg.sideV, cfg.sideA, true);
  const _sa = { d: 0, v: 0 };
  /** Chwila, w której droga profilu osiąga d (bisekcja po odwracalnym profilu). */
  const timeAt = (prof, d) => {
    if (d <= 0) return 0;
    if (d >= prof.L) return prof.T;
    let a = 0;
    let b = prof.T;
    for (let i = 0; i < 48; i++) {
      const m = (a + b) / 2;
      speedAt(prof, m, _sa);
      if (_sa.d < d) a = m; else b = m;
    }
    return b;
  };
  const outerFace = (x0, x1) => Math.max(doorOuterY(x0), doorOuterY(x1), doorOuterY((x0 + x1) / 2));
  for (const r of racks) {
    let inner = Infinity;
    for (const x of [r.x - r.halfW, r.x, r.x + r.halfW]) inner = Math.min(inner, doorInnerY(x));
    const E = Math.min(cfg.extend, inner - cfg.attach - r.yTop);
    if (E < cfg.extend - 0.5) problems.push(`stelaż ${r.id}: wysuw skrócony do ${Math.round(E)} (tył musi zostać w doku)`);
    const prof = speedProfile(E, cfg.extendV, cfg.extendA, true);
    r.launch = { wave: waveOf.get(r.id) ?? 0, E, prof, Te: prof.T, t0: 0, ready: prof.T, release: 0, releaseLast: 0, sideBack: null, back0: 0, back1: 0 };
    // dolna para kolumn podwójnych: rozsuw na boki, gdy rufa minie lico zewnętrzne wrót (jeszcze w czasie wysuwu)
    if (r.type === 'columns' && r.cols.length === 2 && r.spec.rows >= 2) {
      for (const s of r.slots) {
        if (s.order !== 0) continue;
        const need = outerFace(s.x - s.beam / 2, s.x + s.beam / 2) + cfg.sideClear - (s.y - s.len / 2);
        if (need > E) problems.push(`${s.id}: przy wysuwie ${Math.round(E)} rufa nie wychodzi za wrota`);
        s.shift = { tStart: timeAt(prof, need) };
      }
    }
  }
  // rozkład fal: wysuw → (rozsuw) → zwolnienie → powrót; następna fala rusza `waveDelay` po zwolnieniu poprzedniej
  const waves = [];
  let tWave = 0;
  for (let w = 0; w < nWaves; w++) {
    const list = racks.filter((r) => r.launch.wave === w);
    let ready = 0;
    for (const r of list) {
      const L = r.launch;
      L.t0 = tWave;
      L.ready = tWave + L.Te;
      for (const s of r.slots) if (s.shift) L.ready = Math.max(L.ready, tWave + s.shift.tStart + sideProf.T);
      ready = Math.max(ready, L.ready);
    }
    let last = ready;
    for (const r of list) {
      const L = r.launch;
      L.release = ready;                                       // cała fala naraz
      L.releaseLast = ready + (r.type === 'chevron' ? (r.x < 0 ? 1 : 2) * cfg.innerDelay : 0);
      last = Math.max(last, L.releaseLast);
    }
    const shifts = list.some((r) => r.slots.some((s) => s.shift));
    const back0 = last + cfg.hold + (shifts ? sideProf.T : 0);
    for (const r of list) {
      const L = r.launch;
      if (r.slots.some((s) => s.shift)) L.sideBack = last + cfg.hold;
      L.back0 = back0;
      L.back1 = back0 + L.Te;
    }
    waves.push({ ids: list.map((r) => r.id), t0: tWave, release: ready, releaseLast: last, back0, back1: back0 + Math.max(0, ...list.map((r) => r.launch.Te)) });
    tWave = ready + cfg.waveDelay;
  }
  const _rs = { s: 0, v: 0, phase: 'park' };
  /** Droga wysuwu stelaża w chwili τ od startu wyrzutu: out.s, out.v, out.phase ('park' | 'extend' | 'out' | 'retract' | 'home'). */
  const rackS = (r, t, out) => {
    const L = r.launch;
    if (t <= L.t0) { out.s = 0; out.v = 0; out.phase = 'park'; return out; }
    if (t < L.t0 + L.Te) { speedAt(L.prof, t - L.t0, _sa); out.s = _sa.d; out.v = _sa.v; out.phase = 'extend'; return out; }
    if (t < L.back0) { out.s = L.E; out.v = 0; out.phase = 'out'; return out; }
    if (t < L.back1) { speedAt(L.prof, t - L.back0, _sa); out.s = L.E - _sa.d; out.v = -_sa.v; out.phase = 'retract'; return out; }
    out.s = 0;
    out.v = 0;
    out.phase = 'home';
    return out;
  };
  /** Stan stelaża w chwili τ od startu wyrzutu: out.x, out.y (środek), out.h (zawsze prosto), out.s, out.v, out.phase. */
  const rackPose = (r, tau, out = {}) => {
    rackS(r, tau, out);
    out.x = r.x;
    out.y = r.yc + out.s;
    out.h = HALF_PI;
    out.vh = HALF_PI;
    return out;
  };
  /** Przesunięcie boczne dolnego nosiciela (wysuwane poprzecznice) w chwili τ. */
  const shiftAt = (s, t) => {
    const sh = s.shift;
    if (!sh) return 0;
    const L = s.rack.launch;
    const a = L.t0 + sh.tStart;
    if (t <= a) return 0;
    if (L.sideBack == null || t < L.sideBack) return s.side * speedAt(sideProf, t - a, _sa).d;
    return s.side * (cfg.sideShift - speedAt(sideProf, t - L.sideBack, _sa).d);
  };
  /** Wózek stanowiska w chwili τ (stelaż wysunięty, dolny nosiciel rozsunięty): out.x, out.y, out.h. */
  const sledPose = (s, tau, out = {}) => {
    rackS(s.rack, tau, _rs);
    out.x = s.x + shiftAt(s, tau);
    out.y = s.y + _rs.s;
    out.h = s.h;
    return out;
  };
  /** Kadłub sztywno na stelażu w pozie stelaża `p` (stelaż jedzie prosto — bez obrotu). */
  const onRack = (slot, p, out) => {
    out.x = slot.x + (p.x - slot.rack.x);
    out.y = slot.y + (p.y - slot.rack.yc);
    out.h = slot.h;
    return out;
  };

  // --- zwolnienie i lot okrętów (całkowanie: ciąg wzdłuż dziobu po zapłonie, skręt dyszami manewrowymi do kursu)
  const _sp2 = {};
  for (const r of racks) {
    const L = r.launch;
    const rackSide = Math.sign(r.x) || 1;
    for (const slot of r.slots) {
      const chev = r.type === 'chevron';
      // jodełka: każdy pancernik leci wzdłuż swojego ramienia (ramiona jednej strony równoległe — osobne tory, płomień
      // wzdłuż własnego toru); ramiona wewnętrzne obu jodełek krzyżują się w osi doku — startują po kolei
      const inner = chev && slot.side === -rackSide;
      const tRel = chev ? L.release + (inner ? (rackSide < 0 ? 1 : 2) * cfg.innerDelay : 0) : L.release;
      const hT = chev ? slot.h : (slot.shift ? HALF_PI - slot.side * cfg.colFan : HALF_PI);
      const tTurn = chev ? Infinity : (slot.shift ? cfg.turnBig : Infinity);
      const tIgn = chev ? cfg.igniteArm : cfg.igniteBig;
      sledPose(slot, tRel, _sp2);
      let vx = Math.cos(slot.h) * cfg.push;
      let vy = Math.sin(slot.h) * cfg.push;
      const C = slot.C;
      const dt = cfg.dt;
      const xs2 = [];
      const ys2 = [];
      const hs = [];
      const th = [];
      let x = _sp2.x;
      let y = _sp2.y;
      let h = slot.h;
      let t = 0;
      const back = R0 + vOut;
      for (let k = 0; k < 3000; k++) {
        xs2.push(x);
        ys2.push(y);
        hs.push(h);
        const thr = t < tIgn ? 0 : Math.min(1, (t - tIgn) / 0.8);
        th.push(thr);
        if (Math.hypot(x, y + R0) - back > cfg.flyOut + 600) break;
        if (t >= tTurn) {
          const w = C.turn * DEG * Math.min(1, (t - tTurn) / 1.0);
          const dh = wrapPi(hT - h);
          h += Math.max(-w * dt, Math.min(w * dt, dh));
        }
        // ciąg wzdłuż dziobu, póki prędkość nie przekroczy vcap (silnik nie hamuje okrętu)
        if (thr > 0 && Math.hypot(vx, vy) < C.vcap) {
          vx += Math.cos(h) * C.engine * thr * dt;
          vy += Math.sin(h) * C.engine * thr * dt;
        }
        x += vx * dt;
        y += vy * dt;
        t += dt;
      }
      slot.flight = { tRel, tIgn, hT, inner, xs: Float64Array.from(xs2), ys: Float64Array.from(ys2), hs: Float64Array.from(hs), th: Float32Array.from(th) };
    }
  }

  /**
   * Stan okrętu w chwili τ od startu wyrzutu: out.x, out.y, out.h, out.phase ('park' | 'rack' | 'free' | 'burn' |
   * 'gone'), out.throttle (0…1), out.fade, out.attached (na stelażu).
   */
  const shipPose = (slot, tau, out = {}) => {
    const F = slot.flight;
    out.fade = 1;
    out.throttle = 0;
    if (tau < F.tRel) {
      sledPose(slot, Math.max(0, tau), out);
      out.phase = tau <= 0 ? 'park' : 'rack';
      out.attached = true;
      return out;
    }
    out.attached = false;
    const u = (tau - F.tRel) / cfg.dt;
    const n = F.xs.length;
    if (u >= n - 1) {
      out.x = F.xs[n - 1];
      out.y = F.ys[n - 1];
      out.h = F.hs[n - 1];
      out.phase = 'gone';
      out.fade = 0;
      return out;
    }
    const k = Math.floor(u);
    const f = u - k;
    out.x = F.xs[k] + (F.xs[k + 1] - F.xs[k]) * f;
    out.y = F.ys[k] + (F.ys[k + 1] - F.ys[k]) * f;
    out.h = F.hs[k] + wrapPi(F.hs[k + 1] - F.hs[k]) * f;
    out.throttle = F.th[k];
    out.phase = out.throttle > 0 ? 'burn' : 'free';
    const beyond = Math.hypot(out.x, out.y + R0) - (R0 + vOut);
    if (beyond > cfg.flyOut) { out.fade = 0; out.phase = 'gone'; } else if (beyond > cfg.flyOut - 1500) out.fade = (cfg.flyOut - beyond) / 1500;
    return out;
  };

  // --- powrót pola: po powrocie ostatniego stelaża i gdy żaden okręt nie jest już w zasięgu zasłony (od emiterów)
  let span = 0;
  for (const s of slots) span = Math.max(span, s.flight.tRel + (s.flight.xs.length - 1) * cfg.dt);
  const sweepR = Math.max(...leaves.map((lf) => Math.hypot(lf.len, lf.T))) + 300;
  let clear = 0;
  for (const s of slots) {
    const F = s.flight;
    for (let k = F.xs.length - 1; k >= 0; k--) {
      const near = leaves.some((lf) => Math.hypot(F.xs[k] - lf.pin[0], F.ys[k] - lf.pin[1]) < sweepR);
      const beyond = Math.hypot(F.xs[k], F.ys[k] + R0) - (R0 + vOut);
      if (near && beyond < cfg.flyOut) { clear = Math.max(clear, F.tRel + (k + 1) * cfg.dt); break; }
    }
  }
  const backAll = Math.max(...waves.map((w) => w.back1));
  const closeStart = Math.max(backAll + cfg.closeGap, clear);
  const timeline = { waves, span, backAll, shipsClear: clear, closeStart, closeEnd: closeStart + cfg.doorTime, end: Math.max(span, closeStart + cfg.doorTime) };
  /** „Otwarcie” pola w chwili τ od startu wyrzutu: 1 — zasłona schowana (przed startem już schowana — gasi ją przebieg doku). */
  const doorU = (tau) => (tau < closeStart ? 1 : Math.max(0, 1 - (tau - closeStart) / cfg.doorTime));

  return {
    cfg, plan, problems,
    frame: { O, phi, rx, rz, tx, tz, at, toLocal, arcLocal, headingToWorld: (h) => h - phi, mouthC, in0, in1 },
    v: { road: vRoad, front1, backIn: cfg.backIn, out: vOut },
    wallX, doorInnerY, doorOuterY, inside,
    hall: { y0: front1, y1: hallBottom },
    mouth: { x0: -Bz.mouthHalf, x1: Bz.mouthHalf },
    racks, rackById, slots,
    doors: { leaves, time: cfg.doorTime, pose: leafPose },
    /** Ściany boczne doku (wielokąty w układzie doku) — sprawdzanie lotu. */
    walls: [wallQuad(Bz.s0, in0), wallQuad(in1, Bz.s1)],
    cradle, rideOf, rackPose, shipPose, sledPose, shiftAt, onRack, headY, doorU, timeline, sideProf,
    /** Czas do zniknięcia ostatniego okrętu po starcie wyrzutu [s]. */
    launchSpan: () => span
  };
}

// ---------------------------------------------------------------------------
// Sprawdzenie (test i podgląd): stelaże w doku, kadłuby bez nachodzenia, parkowanie wolne, wyrzut bez spotkań

export function verifyFleetRacks(R, { dt = 0.05, margin = 30 } = {}) {
  const out = [...R.problems];
  const { slots, racks, cfg } = R;
  const m = margin / 2;
  // stelaże bez nachodzenia (ramy), kadłuby bez nachodzenia
  for (let i = 0; i < racks.length; i++) {
    for (let j = i + 1; j < racks.length; j++) {
      const a = racks[i];
      const b = racks[j];
      if (rectsOverlap(a.x, a.yc, Math.PI / 2, a.len / 2, a.halfW, b.x, b.yc, Math.PI / 2, b.len / 2, b.halfW)) out.push(`stelaże ${a.id} i ${b.id} nachodzą`);
    }
  }
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (rectsOverlap(a.x, a.y, a.h, a.len / 2 + m, a.beam / 2 + m, b.x, b.y, b.h, b.len / 2 + m, b.beam / 2 + m)) out.push(`${a.id} nachodzi na ${b.id}`);
    }
  }
  // parkowanie: przejazd wózka z kołyski na stanowisko wśród zaparkowanych (ramię i kolumna zapełniają się od wrót)
  const o = {};
  for (const s of slots) {
    const ride = R.rideOf(s);
    const sameTrack = (q) => (s.kind === 'col' ? q.col === s.col : q.kind === 'arm' && q.rack === s.rack && q.line === s.line && q.side === s.side);
    for (let t = 0; t <= ride.T; t += 0.25) {
      ridePose(ride, t, o);
      let hit = null;
      for (const q of slots) {
        if (q === s || (sameTrack(q) && q.order > s.order)) continue;
        if (rectsOverlap(o.x, o.y, o.h, s.len / 2 + m, s.beam / 2 + m, q.x, q.y, q.h, q.len / 2 + m, q.beam / 2 + m)) { hit = q; break; }
      }
      if (hit) { out.push(`parkowanie ${s.id}: zahacza o ${hit.id} (t ${t.toFixed(1)} s)`); break; }
    }
  }
  // wyrzut: stelaże przypięte (przy pełnym wysuwie tył zostaje w doku), ramy bez spotkań i bez pola; okręty bez
  // spotkań ze sobą, ze ścianami doku, z emiterami i z zasłoną pola (także gdy wraca na końcu); płomień nie liże
  // cudzych kadłubów. Okręt nad cudzym stelażem nie koliduje (stelaże leżą pod stępką).
  for (const r of racks) {
    const rear = r.yTop + r.launch.E;
    for (const x of [r.x - r.halfW, r.x, r.x + r.halfW]) {
      if (rear > R.doorInnerY(x) - cfg.attach + 0.5) { out.push(`stelaż ${r.id}: przy wysuwie tył wychodzi z doku`); break; }
    }
  }
  const span = R.timeline.end;
  const hits = new Set();
  const note = (key, text) => { if (!hits.has(key)) { hits.add(key); out.push(text); } };
  const rp = racks.map(() => ({}));
  const sp = slots.map(() => ({}));
  const lp = R.doors.leaves.map(() => ({}));
  for (let t = 0; t <= span + 1e-9; t += dt) {
    const u = R.doorU(t);
    R.doors.leaves.forEach((lf, i) => R.doors.pose(lf, u, lp[i]));
    racks.forEach((r, i) => R.rackPose(r, t, rp[i]));
    slots.forEach((s, i) => R.shipPose(s, t, sp[i]));
    for (let i = 0; i < racks.length; i++) {
      const a = racks[i];
      const p = rp[i];
      for (const L of lp) {
        if (rectsOverlap(p.x, p.y, p.h, a.len / 2, a.halfW, L.cx, L.cy, L.h, L.hl, L.hw)) note(`${a.id}|skrzydło`, `wyrzut: stelaż ${a.id} trafia w pole siłowe (t ${t.toFixed(1)} s)`);
      }
      for (let j = i + 1; j < racks.length; j++) {
        const q = rp[j];
        const b = racks[j];
        if (rectsOverlap(p.x, p.y, p.h, a.len / 2, a.halfW, q.x, q.y, q.h, b.len / 2, b.halfW)) note(`${a.id}|${b.id}`, `wyrzut: stelaże ${a.id} i ${b.id} spotykają się (t ${t.toFixed(1)} s)`);
      }
    }
    for (let i = 0; i < slots.length; i++) {
      const p = sp[i];
      if (p.phase === 'gone') continue;
      const a = slots[i];
      for (const L of lp) {
        if (rectsOverlap(p.x, p.y, p.h, a.len / 2 + m, a.beam / 2 + m, L.cx, L.cy, L.h, L.hl, L.hw)) note(`${a.id}|skrzydło`, `wyrzut: ${a.id} trafia w pole siłowe (t ${t.toFixed(1)} s)`);
      }
      for (const w of R.walls) {
        if (rectPolyOverlap(p.x, p.y, p.h, a.len / 2 + m, a.beam / 2 + m, w)) note(`${a.id}|ściana`, `wyrzut: ${a.id} trafia w ścianę doku (t ${t.toFixed(1)} s)`);
      }
      for (const lf of R.doors.leaves) {
        if (pointRectDist(lf.pin[0], lf.pin[1], p.x, p.y, p.h, a.len / 2, a.beam / 2) < cfg.hingeR) note(`${a.id}|zawias`, `wyrzut: ${a.id} trafia w emiter pola (t ${t.toFixed(1)} s)`);
      }
      for (let j = i + 1; j < slots.length; j++) {
        const q = sp[j];
        if (q.phase === 'gone') continue;
        const b = slots[j];
        if (p.attached && q.attached && a.rack === b.rack) continue;
        if (rectsOverlap(p.x, p.y, p.h, a.len / 2 + m, a.beam / 2 + m, q.x, q.y, q.h, b.len / 2 + m, b.beam / 2 + m)) note(`${a.id}|${b.id}`, `wyrzut: ${a.id} spotyka ${b.id} (t ${t.toFixed(1)} s)`);
      }
      // płomień za rufą nie liże innych kadłubów
      if (p.throttle > 0.2) {
        const pl = a.len * cfg.plume;
        const c = Math.cos(p.h);
        const sn = Math.sin(p.h);
        const px = p.x - c * (a.len / 2 + pl / 2);
        const py = p.y - sn * (a.len / 2 + pl / 2);
        for (let j = 0; j < slots.length; j++) {
          const q = sp[j];
          if (j === i || q.phase === 'gone') continue;
          const b = slots[j];
          if (rectsOverlap(px, py, p.h, pl / 2, (a.beam * 0.7) / 2, q.x, q.y, q.h, b.len / 2, b.beam / 2)) note(`płomień ${a.id}|${b.id}`, `wyrzut: płomień ${a.id} liże ${b.id} (t ${t.toFixed(1)} s)`);
        }
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Przylot okrętu na stanowisko (podgląd 2D i dema 3D): pas drogi ku +s → skręt w prawo w wylot → hala przyjęć →
// (bokiem, na dyszach) nad kołyskę głowicy swojego stelaża → klamry → wózek po stelażu na stanowisko.

export const FLEET_ARRIVAL = Object.freeze({
  laneOff: 650,      // pas drogi od strony przestrzeni (ruch ku +s): tyle od osi drogi
  run: 7200,         // wejście na pas tyle przed osią wylotu [j.]
  turnR: 1000,       // promień skrętu w wylot
  step: 120,         // gęstość łamanej toru
  cruise: 230,       // prędkość przelotu [j./s]
  brake: 1700,       // droga hamowania do zera nad kołyską [j.]
  strafeV: 220,      // przesuw bokiem w hali: prędkość [j./s] i przyspieszenie [j./s²]
  strafeA: 45,
  clamp: 1.4,        // klamry kołyski [s]
  sledLead: 0.8,     // pusty wózek staje na kołysce tyle przed klamrami [s]
  fadeIn: 1.0        // pojawienie się okrętu na pasie [s]
});

/** Przelot ze stałą prędkością v0 i hamowaniem po kosinusie na ostatnich `Dd` j. (zero w punkcie końcowym). */
function cruiseStop(L, v0, Dd) {
  const d = Math.min(Dd, L * 0.6);
  const Td = (2 * d) / v0;
  const t1 = (L - d) / v0;
  return {
    T: t1 + Td,
    at(t, o) {
      if (t <= t1) { o.d = v0 * t; o.v = v0; return o; }
      const u = Math.min(Td, t - t1);
      o.d = L - d + (v0 / 2) * (u + (Td / Math.PI) * Math.sin((Math.PI * u) / Td));
      o.v = (v0 * (1 + Math.cos((Math.PI * u) / Td))) / 2;
      return o;
    }
  };
}

/** Plan przylotu na stanowisko `slot`: fazy 'fly' → ('strafe') → 'clamp' → 'ride', czas od wejścia na pas drogi. */
export function planArrival(R, slot, A = FLEET_ARRIVAL) {
  const Y = YARD_RING;
  const F = R.frame;
  const cr = R.cradle(slot);
  const hallY = cr.y;
  const vLane = Y.innerT + Y.roadW / 2 + A.laneOff;
  const kLane = (YARD_R0 + vLane) / YARD_R0;
  const sTurn = F.mouthC - A.turnR / kLane;
  const sStart = F.mouthC - A.run / kLane;
  const pts = [];
  for (let s = sStart; s < sTurn; s += A.step / kLane) { const p = F.arcLocal(s, vLane); pts.push([p.x, p.y]); }
  const p1 = F.arcLocal(sTurn, vLane);
  for (let i = 0; i <= 30; i++) {
    const a = -HALF_PI + (i / 30) * HALF_PI;
    pts.push([p1.x + A.turnR * Math.cos(a), p1.y + A.turnR + A.turnR * Math.sin(a)]);
  }
  const x0 = p1.x + A.turnR;
  const y0 = p1.y + A.turnR;
  for (let y = y0 + A.step; y < hallY; y += A.step) pts.push([x0 * (1 - (y - y0) / (hallY - y0)), y]);
  pts.push([0, hallY]);
  const leg = createTrackLeg(pts);
  const prof = cruiseStop(leg.len, A.cruise, A.brake);
  const phases = [{ kind: 'fly', T: prof.T, leg, prof }];
  if (Math.abs(cr.x) > 1) {
    const sp = speedProfile(Math.abs(cr.x), A.strafeV, A.strafeA, true);
    phases.push({ kind: 'strafe', T: sp.T, prof: sp, x0: 0, x1: cr.x, y: hallY });
  }
  phases.push({ kind: 'clamp', T: A.clamp, x: cr.x, y: hallY });
  const ride = R.rideOf(slot);
  phases.push({ kind: 'ride', T: ride.T, ride });
  let t = 0;
  for (const p of phases) { p.t0 = t; t += p.T; }
  const clamp = phases.find((p) => p.kind === 'clamp');
  return { slot, phases, T: t, C: slot.C, ride, clampT0: clamp.t0, A };
}

const _ao = { d: 0, v: 0 };
const _ap = { x: 0, z: 0 };
const _aq = { x: 0, z: 0 };
const _aa = { x: 0, z: 0 };
/**
 * Poza przylotu w chwili t (układ doku): out.x, out.y, out.h, out.vx, out.vy, out.phase, out.throttle, out.strafe
 * (−1 / 0 / 1 — dysze boczne), out.sled (0…1 — okręt siada na wózku), out.clamp (0…1), out.turning, out.fade.
 */
export function arrivalPose(P, t, out) {
  let ph = P.phases[0];
  for (const p of P.phases) if (t >= p.t0) ph = p;
  const u = Math.min(ph.T, Math.max(0, t - ph.t0));
  out.phase = ph.kind;
  out.sled = 0;
  out.throttle = 0;
  out.strafe = 0;
  out.clamp = 0;
  out.turning = false;
  out.vx = 0;
  out.vy = 0;
  out.fade = Math.min(1, Math.max(0, t / P.A.fadeIn));
  if (ph.kind === 'fly') {
    ph.prof.at(u, _ao);
    ph.leg.at(_ao.d, _ap);
    ph.leg.at(Math.max(0, _ao.d - 60), _aq);
    ph.leg.at(Math.min(ph.leg.len, _ao.d + 60), _aa);
    out.x = _ap.x;
    out.y = _ap.z;
    out.h = Math.atan2(_aa.z - _aq.z, _aa.x - _aq.x);
    out.vx = Math.cos(out.h) * _ao.v;
    out.vy = Math.sin(out.h) * _ao.v;
    out.throttle = 0.25 + 0.35 * (_ao.v / P.A.cruise);
    return out;
  }
  if (ph.kind === 'strafe') {
    speedAt(ph.prof, u, _ao);
    const sg = Math.sign(ph.x1 - ph.x0);
    out.x = ph.x0 + sg * _ao.d;
    out.y = ph.y;
    out.h = HALF_PI;
    out.vx = sg * _ao.v;
    out.strafe = _ao.v > 1 ? sg : 0;
    return out;
  }
  if (ph.kind === 'clamp') {
    out.x = ph.x;
    out.y = ph.y;
    out.h = HALF_PI;
    out.sled = Math.min(1, u / 0.6);
    out.clamp = u / ph.T;
    return out;
  }
  ridePose(ph.ride, u, out);
  out.vx = Math.cos(out.h) * out.v;
  out.vy = Math.sin(out.h) * out.v;
  out.sled = 1;
  out.phase = 'ride';
  return out;
}

/** Pusty wózek przed przylotem: jedzie ze stanowiska na kołyskę (trasa wózka wstecz), staje tam `sledLead` s przed klamrami. */
export function arrivalSledPose(P, t, out) {
  if (t >= P.clampT0) return arrivalPose(P, t, out);
  const rev = P.clampT0 - P.A.sledLead - t;
  if (rev >= P.ride.T) {
    out.x = P.slot.x;
    out.y = P.slot.y;
    out.h = P.slot.h;
    out.turning = false;
    return out;
  }
  return ridePose(P.ride, Math.max(0, rev), out);
}

// ---------------------------------------------------------------------------
// Przebieg doku (dema 3D i podgląd): obsada, ALARM i PRZYLOT. Stan wynika z czasu — `step(dt)`, potem pozy w układzie
// doku (x w poprzek, y w przestrzeń, kurs h); do układu kompleksu przez `R.frame` (`at`, `headingToWorld`).

export const FLEET_DOCK = Object.freeze({
  open0: 0.4,        // pole siłowe zaczyna gasnąć tyle po sygnale alarmu [s]
  launchGap: 0.6,    // pierwsza fala stelaży rusza tyle po zgaszeniu pola [s]
  hold: 1            // koniec przebiegu tyle po zamknięciu wrót [s]
});

/**
 * Przebieg suchego doku floty: obsada stanowisk (`empty` — id pustych na starcie), alarm (pole siłowe gaśnie → fala 1:
 * stelaże Atlasa i nosicieli wysuwają się za plecy doku i wypuszczają okręty naraz → wracają, a wysuwają się jodełki i
 * wypuszczają pancerniki → wracają → pole wraca) i przylot okrętu na wolne stanowisko (ramię i kolumna
 * zapełniają się od wrót). `duty` — rząd dyżurny z układu (`layout.basin.duty`, fleetDuty.js): na sygnał alarmu
 * fregaty i niszczyciele wylatują drogą ringu przez pas wyjazdu K-7 (plan `dock.dutyPlan`, pozy `dock.dutyPose`).
 */
export function createFleetDock(R, { empty = [], cfg = FLEET_DOCK, duty = null, dutyCfg = undefined } = {}) {
  const slotById = new Map(R.slots.map((s) => [s.id, s]));
  const launch0 = cfg.open0 + R.doors.time + cfg.launchGap;
  const TL = R.timeline;
  const DP = duty ? planDutyLaunch(R, duty, dutyCfg) : null;
  const T = {
    open0: cfg.open0, launch0, span: TL.span, waves: TL.waves.map((w) => ({ ...w, t0: launch0 + w.t0, release: launch0 + w.release, releaseLast: launch0 + w.releaseLast, back0: launch0 + w.back0, back1: launch0 + w.back1 })),
    closeStart: launch0 + TL.closeStart, closeEnd: launch0 + TL.closeEnd, end: Math.max(launch0 + TL.end, DP ? DP.times.end : 0) + cfg.hold,
    duty: DP ? { ...DP.times } : null
  };
  const emptySet = new Set(empty);
  const S = { occ: new Set(), dutyOcc: new Set(), alarm: null, parking: null };
  const sameTrack = (a, b) => (a.kind === 'col' ? b.col === a.col : b.kind === 'arm' && b.arm === a.arm);
  const _q = {};
  const dock = {
    R, S, T, cfg, slotById,
    /** Rząd dyżurny: plan wylotu (fleetDuty.js — `planDutyLaunch`) i okręty (stanowiska z układu). */
    dutyPlan: DP,
    duty: DP ? DP.ships : [],
    reset() {
      S.occ = new Set(R.slots.filter((s) => !emptySet.has(s.id)).map((s) => s.id));
      S.dutyOcc = new Set(DP ? DP.ships.filter((s) => !emptySet.has(s.id)).map((s) => s.id) : []);
      S.alarm = null;
      S.parking = null;
    },
    /**
     * Okręt rzędu dyżurnego (układ doku): out.x, out.y, out.h, out.vx, out.vy, out.throttle, out.fade, out.phase
     * ('park' | 'out' | 'road' | 'gate' | 'space'). Zwraca false, gdy stanowisko puste albo okręt już odleciał.
     */
    dutyPose(ship, out = {}) {
      if (!DP || !S.dutyOcc.has(ship.id)) return false;
      out.strafe = 0;
      return dutyPose(DP, ship, S.alarm ? S.alarm.t : 0, out);
    },
    /** Okręty dyżurne w ruchu (wyjazd, droga, skręt w pas, przestrzeń) i stojące w wnękach. */
    dutyCounts() {
      let park = 0;
      let moving = 0;
      const o = {};
      for (const s of dock.duty) {
        if (!dock.dutyPose(s, o)) continue;
        if (o.phase === 'park') park++; else moving++;
      }
      return { park, moving };
    },
    /** Sygnał alarmu: przerywa przylot, pole siłowe gaśnie po `open0` s. */
    alarm() {
      if (S.alarm) return false;
      S.parking = null;
      S.alarm = { t: 0 };
      return true;
    },
    /** Na stanowisko da się wjechać: wolne, bez alarmu i przylotu, a stanowiska bliżej hali na tym samym torze też wolne. */
    canPark(slot) {
      if (S.alarm || S.parking || S.occ.has(slot.id)) return false;
      for (const q of R.slots) if (q !== slot && sameTrack(slot, q) && q.order > slot.order && S.occ.has(q.id)) return false;
      return true;
    },
    /** Przylot: `which` — id stanowiska albo klasa okrętu (najgłębsze wolne). Zwraca stanowisko albo null. */
    park(which) {
      let slot = slotById.get(which) || null;
      if (slot && !dock.canPark(slot)) slot = null;
      if (!slot && !slotById.has(which)) {
        const list = R.slots.filter((s) => s.cls === which && dock.canPark(s)).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
        slot = list[0] || null;
      }
      if (!slot) return null;
      S.parking = { slot, plan: planArrival(R, slot), t: 0 };
      return slot;
    },
    step(dt) {
      if (S.alarm) S.alarm.t = Math.min(T.end, S.alarm.t + dt);
      if (S.parking) {
        S.parking.t += dt;
        if (S.parking.t >= S.parking.plan.T) {
          S.occ.add(S.parking.slot.id);
          S.parking = null;
        }
      }
    },
    /** Chwila alarmu [s] (−1 bez alarmu) i chwila od salwy stelaży (−1 przed alarmem). */
    get alarmT() { return S.alarm ? S.alarm.t : -1; },
    get tau() { return S.alarm ? S.alarm.t - launch0 : -1; },
    get done() { return !!S.alarm && S.alarm.t >= T.end; },
    /** „Otwarcie” pola 0…1 (poza połowy zasłony: `R.doors.pose(leaf, u)`): gaśnie, zgaszone w czasie fal, wraca. */
    doorU() {
      if (!S.alarm) return 0;
      const t = S.alarm.t;
      if (t < cfg.open0 + R.doors.time) return Math.min(1, Math.max(0, (t - cfg.open0) / R.doors.time));
      return R.doorU(t - launch0);
    },
    /** Stelaż: out.x, out.y (środek), out.h (kurs ramy — zawsze prosto), out.s (wysuw), out.v, out.phase, out.sink (0). */
    rackPose(r, out = {}) {
      R.rackPose(r, Math.max(0, dock.tau), out);
      out.sink = 0;
      return out;
    },
    /** Wózek stanowiska: out.x, out.y, out.h, out.sink (0), out.loaded (okręt na wózku). */
    sledPose(slot, out = {}) {
      out.sink = 0;
      const P = S.parking;
      if (P && P.slot === slot) {
        arrivalSledPose(P.plan, P.t, out);
        out.loaded = P.t >= P.plan.clampT0;
        return out;
      }
      const tau = dock.tau;
      if (tau > 0) {
        R.sledPose(slot, tau, out);
        out.loaded = S.occ.has(slot.id) && R.shipPose(slot, tau, _q).attached;
        return out;
      }
      out.x = slot.x;
      out.y = slot.y;
      out.h = slot.h;
      out.loaded = S.occ.has(slot.id);
      return out;
    },
    /**
     * Okręt stanowiska (zajętego albo w przylocie): out.x, out.y, out.h, out.vx, out.vy, out.throttle, out.fade,
     * out.phase, out.strafe. Zwraca false, gdy okrętu nie ma (stanowisko puste albo okręt już odleciał).
     */
    shipPose(slot, out = {}) {
      const P = S.parking;
      if (P && P.slot === slot) {
        arrivalPose(P.plan, P.t, out);
        return true;
      }
      if (!S.occ.has(slot.id)) return false;
      out.strafe = 0;
      const tau = dock.tau;
      if (tau > 0) {
        R.shipPose(slot, tau, out);
        if (out.phase === 'gone' || out.fade <= 0.001) return false;
        R.shipPose(slot, Math.max(0, tau - 0.05), _q);
        out.vx = (out.x - _q.x) / 0.05;
        out.vy = (out.y - _q.y) / 0.05;
        return true;
      }
      out.x = slot.x;
      out.y = slot.y;
      out.h = slot.h;
      out.vx = 0;
      out.vy = 0;
      out.throttle = 0;
      out.fade = 1;
      out.phase = 'park';
      return true;
    }
  };
  dock.reset();
  return dock;
}

/** Faza alarmu po polsku (HUD dem i podglądu) albo null, gdy alarmu nie ma. Rząd dyżurny — dopisek, póki wylatuje. */
export function fleetAlarmPhase(dock) {
  const S = dock.S;
  if (!S.alarm) return null;
  const at = S.alarm.t;
  const T = dock.T;
  const [w1, w2] = T.waves;
  let text;
  if (at < T.open0) text = 'sygnał alarmu';
  else if (dock.tau < 0) text = `pole siłowe gaśnie ${Math.round(dock.doorU() * 100)}%`;
  else if (at < w1.release) text = 'fala 1: wysuw stelaży Atlasa i nosicieli';
  else if (!w2 || at < w2.t0) text = 'fala 1: start';
  else if (at < w2.release) text = at < w1.back0 ? 'fala 1 odchodzi, jodełki się wysuwają' : 'fala 1 wraca, jodełki się wysuwają';
  else if (at < w2.releaseLast + 1) text = 'fala 2: pancerniki wzdłuż ramion';
  else if (at < T.closeStart) text = 'stelaże wracają';
  else if (at < T.closeEnd) text = `pole siłowe wraca ${Math.round((1 - dock.doorU()) * 100)}%`;
  else text = 'flota wyszła, dok zamknięty';
  if (dock.duty && dock.duty.length) {
    const c = dock.dutyCounts();
    if (c.moving + c.park > 0) text += ` · dyżurne przez wyjazd K-7: ${c.moving} w drodze${c.park ? `, ${c.park} czeka` : ''}`;
  }
  return text;
}
