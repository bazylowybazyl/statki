// ============================================================
// NOWA GRA — KADR BITWY (moduł czysty: bez three, DOM i okna; bez alokacji w klatce).
//
// Zgłoszenie (2026-12-14, zasięgi ×4): wróg z AI trzyma ~6,3 tys. j., a kadr zablokowanej kamery przy domyślnym zoomie
// obejmuje ±3,1 tys. j. w pionie — wroga nie widać, tylko grot. Decyzja użytkownika: „tak kamera sama sie oddala.”
//
// Zablokowana kamera w walce przesuwa środek kadru między gracza a cele i oddala się tyle, żeby gracz i cele (całe
// sylwetki, z marginesem, poza kokpitem i panelami) zmieściły się w kadrze. Zasady wzięte z reżysera kadru starej gry
// (reguła `kamera`): oddalenie to CZŁON PRZEJŚCIOWY log(zoom) ≤ 0 nad zoomem gracza (`zoom gracza · e^log`), szybko
// na zewnątrz, z opóźnieniem i wolno do środka, granica oddalenia (Atlas czytelny), przesunięcie środka kadru przez rig
// (`biasX / biasY` — `src/game/cameraRig.js`), w skoku i hipercruisie gaśnie (kamera napędu ma pierwszeństwo).
//
// Dwie części:
//  - `dopasujKadr(we, wy)` — GEOMETRIA: najbliższy zoom (≤ zoom gracza, ≥ granica) i przesunięcie środka kadru, przy których
//    wszystkie punkty (kule: pozycja względem gracza + promień) mieszczą się w bezpiecznym prostokącie kadru i nie wchodzą
//    w strefy UI (kokpit, panele). Perspektywa pozy zablokowanej (az 0, pochylenie `tiltDeg` od pionu, FOV pionowy) — ten
//    sam rzut co `src/gra/kamera.js`. Gdy nie mieści się nawet na granicy — punkty (poza graczem) ściągane wspólną skalą
//    ku graczowi (`skala` < 1): kadr pochyla się ku celom, cel za granicą zostaje poza kadrem z grotem.
//  - `krokKadruBitwy(st, we)` — RUCH: sprężyny krytyczne (bez przeregulowania), histereza celu zoomu, opóźnienie powrotu,
//    kółko gracza (`zlozKadrBitwy`), wolna kamera (zamrożenie), blokada skoku.
// Wynik czyta `krokKamery` (`k.bitwa`): `log` (człon zoomu), `a` / `b` (przesunięcie środka kadru w bazie pozy — prawo /
// góra, j. świata), `w` (obecność 0–1: wyprzedzenie lotu riga gaśnie × (1 − w)).
// ============================================================

const DEG = Math.PI / 180;

/** Nastawy kadru (przełączniki w grze zmieniają `tryb` i `granica` przez `ustawNastawyKadru`). */
export const KADR_BITWY = {
  tryb: 'sam',              // 'sam' — sama oddala; 'stala' — kadr bitwy wyłączony (zachowanie sprzed zmiany)
  // GRANICA ODDALENIA: Atlas (długość obrysu, 1704 j.) nie mniejszy niż ułamek WYSOKOŚCI kadru (px CSS). Domyślna 0,10 —
  // 108 px przy 1080 wierszach, 144 px przy 1440 (domyślny zoom: 383 / 511 px); cel na północy mieści się do ~19 tys. j.
  // (skrót perspektywy 40°), na wschodzie / zachodzie do ~25 tys. j. przy 16:9 — z zapasem nad zasięgami broni ×4.
  granica: 0.10,
  granice: { blisko: 0.15, srednio: 0.10, daleko: 0.06 },
  // bezpieczny prostokąt (ułamki kadru): boki, góra, dół — poza kokpitem i panelami (strefy osobno)
  marginesX: 0.05, marginesGora: 0.07, marginesDol: 0.05,
  zapasKuli: 1.15,          // promień kuli punktu × zapas (sylwetka z marginesem)
  // cel za granicą oddalenia: kadr pochyla się ku niemu najwyżej o tę część przesunięcia, które oddaje rig (gracz nie
  // ląduje przy samej krawędzi, zapatrzony w pustkę — przy pełnym pochyleniu stał pod kartą celu)
  pochylenie: 0.6,
  // RUCH: sprężyny krytyczne log(zoom) [1/s] — na zewnątrz ~90% drogi w ~1,2 s, do środka wolniej
  omegaOut: 3.2, omegaIn: 1.5, omegaPrzes: 2.6,
  // histereza celu zoomu (log): na zewnątrz od razu przy przekroczeniu o `progOut`, do środka dopiero gdy wymagany zoom
  // bliższy o `progIn` przez `trzymajIn` s (cel wlatujący i wylatujący z zasięgu nie szarpie kadrem)
  progOut: 0.03, progIn: 0.12, trzymajIn: 1.2,
  opoznieniePowrotu: 2.5,   // s po końcu walki, zanim kadr wraca do zoomu gracza
  obecnoscWej: 1.0, obecnoscWyj: 2.5, // s — narastanie i zanik obecności (wyprzedzenie riga ↔ środek bitwy)
  blokadaOmega: 4,          // 1/s — wygaszenie kadru przy ładowaniu skoku / hipercruise'u
  iterSrodka: 3, iterZoom: 22, iterSkali: 18
};

/** Nastawy z przełączników: { tryb?: 'sam' | 'stala', granica?: 'blisko' | 'srednio' | 'daleko' | liczba }. */
export function ustawNastawyKadru(o = {}) {
  if (o.tryb === 'sam' || o.tryb === 'stala') KADR_BITWY.tryb = o.tryb;
  if (typeof o.granica === 'string' && KADR_BITWY.granice[o.granica] > 0) KADR_BITWY.granica = KADR_BITWY.granice[o.granica];
  else if (Number.isFinite(o.granica) && o.granica > 0) KADR_BITWY.granica = o.granica;
  return KADR_BITWY;
}

/** Wejście geometrii (obiekt trwały — wypełnia klej co klatkę). */
export function utworzWejscieKadru(maksPunktow = 16, maksStref = 8) {
  return {
    viewW: 1600, viewH: 900, fov: 50, tiltDeg: 40,
    zoomMax: 0.2,            // zoom gracza (kadr nigdy bliższy)
    zoomMin: 0.02,           // granica oddalenia (Atlas czytelny)
    // bezpieczny prostokąt [px CSS]
    x0: 0, y0: 0, x1: 1600, y1: 900,
    // największe przesunięcie środka kadru w px (rig trzyma środek okrętu `frameMargin` od krawędzi — kadr, którego rig
    // by nie oddał, nie mieści się)
    ofsMaxX: 1e9, ofsMaxY: 1e9,
    // punkty względem gracza (układ fizyki: X wschód, Y północ, Z w górę) i promienie; [0] — gracz (0, 0, 0)
    n: 0, px: new Float64Array(maksPunktow), py: new Float64Array(maksPunktow), pz: new Float64Array(maksPunktow),
    pr: new Float64Array(maksPunktow),
    // strefy UI (prostokąty px CSS), w które punkty nie wchodzą
    ns: 0, sx0: new Float64Array(maksStref), sy0: new Float64Array(maksStref), sx1: new Float64Array(maksStref), sy1: new Float64Array(maksStref)
  };
}

/** Wynik geometrii (obiekt trwały). */
export function utworzWynikKadru(maksPunktow = 16) {
  return {
    zoom: 0, a: 0, b: 0, skala: 1, miesci: true, iteracje: 0,
    // rzuty punktów w wyniku (px CSS, promień px) — narzędzia i testy
    sx: new Float64Array(maksPunktow), sy: new Float64Array(maksPunktow), sr: new Float64Array(maksPunktow),
    // obrys punktów na ekranie
    bx0: 0, by0: 0, bx1: 0, by1: 0
  };
}

// --- rzut pozy zablokowanej (az 0): prawo (1, 0, 0), góra (0, c, s), przód (0, s, −c); c = cos(tilt), s = sin(tilt).
// BEZ ALOKACJI: liczby między funkcjami idą przez bufor `_r` (argument i wynik double funkcji niewklejonej V8 pakuje w
// HeapNumber — przy ~100 rzutach na klatkę to ~1 kB śmieci): Z zoom, A / B środek, SK skala punktów, geometria kadru.
const Z = 0, A = 1, BB = 2, SK = 3, GC = 4, GS = 5, GT = 6, GASP = 7, BX0 = 8, BY0 = 9, BX1 = 10, BY1 = 11, OA = 12, OB = 13, LO = 14, HI = 15;
const _r = new Float64Array(16);
function ustawGeometrie(we) {
  _r[GC] = Math.cos(we.tiltDeg * DEG); _r[GS] = Math.sin(we.tiltDeg * DEG);
  _r[GT] = Math.tan(we.fov * DEG / 2); _r[GASP] = we.viewW / Math.max(1, we.viewH);
}

/** Rzut punktów (skala _r[SK] dla punktów ≠ gracz) przy zoomie _r[Z] i środku (_r[A], _r[BB]) → wy.sx / sy / sr, obrys w _r. */
function rzutuj(we, wy) {
  const W = we.viewW, H = we.viewH, z = _r[Z], a = _r[A], b = _r[BB], sk = _r[SK];
  const c = _r[GC], s = _r[GS], t = _r[GT], asp = _r[GASP], d = H / (2 * z * t), kr = KADR_BITWY.zapasKuli * (H / 2) / t;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (let i = 0; i < we.n; i++) {
    const m = i === 0 ? 1 : sk;
    // względem celu kamery: punkt − (a · prawo + b · góra)
    const rx = we.px[i] * m - a, ry = we.py[i] * m - b * c, rz = we.pz[i] * m - b * s;
    const g = Math.max(d * 0.05, d + ry * s - rz * c);   // głębia wzdłuż osi widoku (punkt nie za okiem)
    const yc = ry * c + rz * s;
    const X = W / 2 + (rx / (g * t * asp)) * W / 2;
    const Y = H / 2 - (yc / (g * t)) * H / 2;
    const R = we.pr[i] * kr / g;
    wy.sx[i] = X; wy.sy[i] = Y; wy.sr[i] = R;
    if (X - R < bx0) bx0 = X - R; if (X + R > bx1) bx1 = X + R;
    if (Y - R < by0) by0 = Y - R; if (Y + R > by1) by1 = Y + R;
  }
  _r[BX0] = bx0; _r[BY0] = by0; _r[BX1] = bx1; _r[BY1] = by1;
}

/** Czy rzuty (wy.sx…) mieszczą się w bezpiecznym prostokącie, omijają strefy UI, a rig odda przesunięcie środka. */
function miesciSie(we, wy) {
  const z = _r[Z];
  if (Math.abs(_r[A]) * z > we.ofsMaxX || Math.abs(_r[BB]) * z > we.ofsMaxY) return false;
  if (_r[BX0] < we.x0 || _r[BX1] > we.x1 || _r[BY0] < we.y0 || _r[BY1] > we.y1) return false;
  for (let i = 0; i < we.n; i++) {
    const X = wy.sx[i], Y = wy.sy[i], R = wy.sr[i];
    for (let q = 0; q < we.ns; q++) {
      if (X + R > we.sx0[q] && X - R < we.sx1[q] && Y + R > we.sy0[q] && Y - R < we.sy1[q]) return false;
    }
  }
  return true;
}

/**
 * Środek kadru (_r[A], _r[BB]) przy zoomie _r[Z]: obrys rzutów na środku bezpiecznego prostokąta (kilka przybliżeń), potem
 * zepchnięcie w pionie z nakładających się stref UI (kopuła kokpitu u dołu, panele u góry — obrys nie musi wtedy stać na
 * środku). → czy mieści się.
 */
function wysrodkuj(we, wy) {
  const z = _r[Z], cx = (we.x0 + we.x1) / 2, cy = (we.y0 + we.y1) / 2;
  for (let it = 0; it < KADR_BITWY.iterSrodka; it++) {
    rzutuj(we, wy);
    _r[A] += ((_r[BX0] + _r[BX1]) / 2 - cx) / z;
    _r[BB] += (cy - (_r[BY0] + _r[BY1]) / 2) / z;
  }
  rzutuj(we, wy);
  for (let it = 0; it < 2 && we.ns > 0; it++) {
    let gora = 0, dol = 0;   // o ile px obraz ma pójść w górę / w dół, żeby punkty wyszły ze stref
    for (let i = 0; i < we.n; i++) {
      const X = wy.sx[i], Y = wy.sy[i], R = wy.sr[i];
      for (let q = 0; q < we.ns; q++) {
        if (!(X + R > we.sx0[q] && X - R < we.sx1[q] && Y + R > we.sy0[q] && Y - R < we.sy1[q])) continue;
        if (Y < (we.sy0[q] + we.sy1[q]) / 2) gora = Math.max(gora, Y + R - we.sy0[q]);
        else dol = Math.max(dol, we.sy1[q] - (Y - R));
      }
    }
    if (gora > 0 && dol === 0) _r[BB] -= (gora + 1) / z;        // obraz w górę = kamera w dół
    else if (dol > 0 && gora === 0) _r[BB] += (dol + 1) / z;
    else break;
    rzutuj(we, wy);
  }
  return miesciSie(we, wy);
}

/** Najbliższy zoom w [zoomMin, zoomMax] (skala _r[SK]) → _r[Z], środek w _r[A] / _r[BB]; false — nie mieści się żaden. */
function najblizszyZoom(we, wy) {
  _r[Z] = we.zoomMax; _r[A] = 0; _r[BB] = 0;
  if (wysrodkuj(we, wy)) return true;
  _r[Z] = we.zoomMin; _r[A] = 0; _r[BB] = 0;
  if (!wysrodkuj(we, wy)) return false;
  // bisekcja w log(zoom): LO mieści, HI nie (start środka z ostatniego mieszczącego — ciągłość)
  _r[LO] = Math.log(we.zoomMin); _r[HI] = Math.log(we.zoomMax); _r[OA] = _r[A]; _r[OB] = _r[BB];
  for (let it = 0; it < KADR_BITWY.iterZoom; it++) {
    const m = (_r[LO] + _r[HI]) / 2;
    _r[Z] = Math.exp(m); _r[A] = _r[OA]; _r[BB] = _r[OB];
    if (wysrodkuj(we, wy)) { _r[LO] = m; _r[OA] = _r[A]; _r[OB] = _r[BB]; } else _r[HI] = m;
  }
  _r[Z] = Math.exp(_r[LO]); _r[A] = _r[OA]; _r[BB] = _r[OB];
  rzutuj(we, wy);
  return true;
}

function zapiszWynik(we, wy, miesci) {
  wy.zoom = _r[Z]; wy.a = _r[A]; wy.b = _r[BB]; wy.skala = _r[SK]; wy.miesci = miesci;
  wy.bx0 = _r[BX0]; wy.by0 = _r[BY0]; wy.bx1 = _r[BX1]; wy.by1 = _r[BY1];
  return wy;
}

/**
 * GEOMETRIA KADRU: wy.zoom (px / j. przy celu kamery), wy.a / wy.b (środek kadru względem gracza w bazie pozy — prawo / góra,
 * j. świata), wy.skala (1 — wszystko w kadrze; < 1 — punkty ściągnięte ku graczowi, cel za granicą oddalenia), wy.miesci.
 * Bez punktów poza graczem: zoom gracza, środek 0.
 */
export function dopasujKadr(we, wy) {
  ustawGeometrie(we);
  wy.iteracje++;
  _r[SK] = 1;
  if (we.n <= 1 || !(we.zoomMax > 0)) {
    _r[Z] = we.zoomMax; _r[A] = 0; _r[BB] = 0;
    if (we.n > 0) rzutuj(we, wy);
    return zapiszWynik(we, wy, true);
  }
  if (!(we.zoomMin > 0) || we.zoomMin > we.zoomMax) we.zoomMin = we.zoomMax;
  if (najblizszyZoom(we, wy)) return zapiszWynik(we, wy, true);
  // nie mieści się nawet na granicy: wspólna skala punktów ku graczowi (bisekcja) przy zoomie granicy, pochylenie kadru
  // ograniczone (`pochylenie` × przesunięcie riga)
  const oX = we.ofsMaxX, oY = we.ofsMaxY;
  we.ofsMaxX = oX * KADR_BITWY.pochylenie; we.ofsMaxY = oY * KADR_BITWY.pochylenie;
  _r[LO] = 0; _r[HI] = 1; _r[OA] = 0; _r[OB] = 0;
  for (let it = 0; it < KADR_BITWY.iterSkali; it++) {
    _r[SK] = (_r[LO] + _r[HI]) / 2; _r[Z] = we.zoomMin; _r[A] = _r[OA]; _r[BB] = _r[OB];
    if (wysrodkuj(we, wy)) { _r[LO] = _r[SK]; _r[OA] = _r[A]; _r[OB] = _r[BB]; } else _r[HI] = _r[SK];
  }
  we.ofsMaxX = oX; we.ofsMaxY = oY;
  _r[SK] = _r[LO]; _r[Z] = we.zoomMin; _r[A] = _r[OA]; _r[BB] = _r[OB];
  rzutuj(we, wy);
  return zapiszWynik(we, wy, false);
}

/** Granica oddalenia: zoom, przy którym okręt o długości `dlugosc` [j.] zajmuje `ulamek` wysokości kadru `viewH` [px]. */
export function zoomGranicy(dlugosc, viewH, ulamek = KADR_BITWY.granica) {
  return Math.max(1e-6, ulamek * viewH / Math.max(1, dlugosc));
}

// ============================================================
// RUCH
// ============================================================

/** Stan kadru (jeden na kamerę — `k.bitwa`). */
export function utworzKadrBitwy() {
  return {
    log: 0, vLog: 0,        // człon log(zoom) ≤ 0 i jego prędkość (sprężyna krytyczna)
    a: 0, va: 0, b: 0, vb: 0, // przesunięcie środka kadru [j. świata] w bazie pozy (prawo, góra)
    w: 0,                    // obecność 0–1 (smoothstep z `wRaw`)
    wRaw: 0,
    celLog: 0, celA: 0, celB: 0, // cele sprężyn (z histerezą)
    walka: false,            // bieżący stan walki (po opóźnieniu końca)
    poKoncu: 0,              // s od końca sygnału walki
    blizejT: 0,              // s, przez które wymagany zoom jest bliższy o ≥ progIn
    reka: false,             // gracz ruszył kółkiem w tej walce — automat nie zmienia zoomu do jej końca
    zamrozony: false, blokada: false,
    sp: new Float64Array(6),   // sprężyny [log, vLog, a, va, b, vb] — pola wyżej to ich kopia po kroku
    licz: { walki: 0, kolkaWWalce: 0 }
  };
}

// sprężyna krytyczna (rozwiązanie dokładne — ten sam ruch przy każdym FPS) na buforze stanu `st.sp` [x, v] × 3 (log, a, b);
// cel, omega, h w `_s` (bez pakowania liczb — wyżej)
const _s = new Float64Array(3);
function sprezyna(sp, i) {
  const cel = _s[0], omega = _s[1], h = _s[2];
  const x0 = sp[i] - cel, v0 = sp[i + 1];
  const e = Math.exp(-omega * h), k = v0 + omega * x0;
  sp[i] = cel + (x0 + k * h) * e;
  sp[i + 1] = (v0 - k * omega * h) * e;
}
const gladko = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * Krok kadru o `we.dt` s (czas gry — w pauzie stoi). we = {
 *   dt, walka (sygnał walki tej klatki: cel na namiarze albo wróg z AI w zasięgu), wynik (`dopasujKadr` tej klatki albo null),
 *   zoomGracza, blokada (skok / ładowanie / hipercruise), wolna (kamera wolna — kadr zamrożony) }.
 * Wynik w `st.log`, `st.a`, `st.b`, `st.w`.
 */
export function krokKadruBitwy(st, we) {
  const T = KADR_BITWY, h = Math.max(0, we.dt || 0);
  st.blokada = !!we.blokada; st.zamrozony = !!we.wolna;
  if (st.zamrozony) return st;                     // wolna kamera: kadr stoi (Alt w obie strony bez skoku)
  const wlaczony = T.tryb !== 'stala';
  if (!wlaczony || st.blokada) {
    // wygaszenie (skok, hipercruise, przełącznik „stała”): sprężyny do zera, walka i ręka zdjęte
    const om = st.blokada ? T.blokadaOmega : T.omegaIn;
    if (h > 0) {
      _s[0] = 0; _s[1] = om; _s[2] = h;
      sprezyna(st.sp, 0); sprezyna(st.sp, 2); sprezyna(st.sp, 4);
      st.wRaw = Math.max(0, st.wRaw - h / T.obecnoscWyj * (st.blokada ? 4 : 1));
    }
    st.w = gladko(st.wRaw);
    st.walka = false; st.reka = false; st.poKoncu = T.opoznieniePowrotu; st.celLog = 0; st.celA = 0; st.celB = 0;
    return kopiaSprezyn(st);
  }
  // --- stan walki z opóźnieniem końca
  if (we.walka) {
    if (!st.walka) { st.walka = true; st.licz.walki++; st.blizejT = 0; }
    st.poKoncu = 0;
  } else if (st.walka) {
    st.poKoncu += h;
    if (st.poKoncu >= T.opoznieniePowrotu) { st.walka = false; st.reka = false; }
  }
  // --- cele sprężyn
  const r = we.wynik;
  if (st.walka && we.walka && r && we.zoomGracza > 0) {
    const req = st.reka ? st.celLog : Math.min(0, Math.log(r.zoom / we.zoomGracza));
    if (!st.reka) {
      if (req < st.celLog - T.progOut) { st.celLog = req; st.blizejT = 0; }
      else if (req > st.celLog + T.progIn) { st.blizejT += h; if (st.blizejT >= T.trzymajIn) { st.celLog = req; st.blizejT = 0; } }
      else st.blizejT = 0;
    }
    st.celA = r.a; st.celB = r.b;
  } else if (!st.walka) {
    st.celLog = 0; st.celA = 0; st.celB = 0; st.blizejT = 0;
  }
  // (walka trwa, sygnał chwilowo zgasł — w opóźnieniu końca cele stoją)
  if (h > 0) {
    const sp = st.sp;
    _s[0] = st.celLog; _s[1] = st.celLog < sp[0] ? T.omegaOut : T.omegaIn; _s[2] = h;
    sprezyna(sp, 0);
    if (sp[0] > 0) { sp[0] = 0; if (sp[1] > 0) sp[1] = 0; }   // nigdy bliżej niż zoom gracza
    _s[1] = st.walka ? T.omegaPrzes : T.omegaIn;
    _s[0] = st.celA; sprezyna(sp, 2);
    _s[0] = st.celB; sprezyna(sp, 4);
    st.wRaw = st.walka ? Math.min(1, st.wRaw + h / T.obecnoscWej) : Math.max(0, st.wRaw - h / T.obecnoscWyj);
  }
  st.w = gladko(st.wRaw);
  return kopiaSprezyn(st);
}

/** Sprężyny → pola stanu (log dokładnie 0 po wygaśnięciu poza walką — zoom gracza bez śladu kadru). */
function kopiaSprezyn(st) {
  const sp = st.sp;
  if (!st.walka && Math.abs(sp[0]) < 1e-5 && Math.abs(sp[1]) < 1e-5) { sp[0] = 0; sp[1] = 0; }
  st.log = sp[0]; st.vLog = sp[1]; st.a = sp[2]; st.va = sp[3]; st.b = sp[4]; st.vb = sp[5];
  return st;
}

/**
 * KÓŁKO W WALCE (gracz ma ostatnie słowo): bieżące oddalenie automatu przechodzi do zoomu gracza (zwrot: mnożnik zoomu
 * gracza, 1 — nic), automat do końca tej walki nie zmienia zoomu (środek kadru dalej prowadzi). Kółko poza walką — 1.
 */
export function zlozKadrBitwy(st) {
  if (!st || (!st.walka && st.log === 0)) return 1;
  const m = Math.exp(st.log);
  st.sp[0] = 0; st.sp[1] = 0; st.log = 0; st.vLog = 0; st.celLog = 0; st.blizejT = 0;
  if (st.walka) { st.reka = true; st.licz.kolkaWWalce++; }
  return m;
}
