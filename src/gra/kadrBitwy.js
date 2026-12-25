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
// Trzy części:
//  - `wybierzCeleKadru(sel, wej, we)` — CELE: namiar T, wrogowie z AI w zasięgu (histereza, odwrót), grupa, najwyżej 4.
//  - `dopasujKadr(we, wy)` — GEOMETRIA: najbliższy zoom (≤ zoom gracza, ≥ granica) i przesunięcie środka kadru, przy których
//    wszystkie punkty (kule: pozycja względem gracza + promień) mieszczą się w bezpiecznym prostokącie kadru i nie wchodzą
//    w strefy UI (kokpit, panele). Perspektywa pozy zablokowanej (az 0, pochylenie `tiltDeg` od pionu, FOV pionowy) — ten
//    sam rzut co `src/gra/kamera.js`. Gdy nie mieści się nawet na granicy — punkty (poza graczem) ściągane wspólną skalą
//    ku graczowi (`skala` < 1): kadr pochyla się ku celom, cel za granicą zostaje poza kadrem z grotem.
//  - `krokKadruBitwy(st, we)` — RUCH: sprężyny krytyczne (bez przeregulowania), histereza celu zoomu, opóźnienie powrotu,
//    kółko w walce (`kolkoKadru` — człon za ręką do końca walki, potem powrót do zoomu sprzed walki), wolna kamera
//    (zamrożenie), blokada napędu (`skladanieWBlokadzie` — człon w zoomie gracza na czas skoku).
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
  blokadaOmega: 4,          // 1/s — wygaszenie przesunięcia środka przy ładowaniu skoku / hipercruise'u
  omegaReka: 10,            // 1/s — człon zoomu za kółkiem w walce (jak sprężyna zoomu gracza, `KAMERA_GRY.zoomOmega`)
  iterSrodka: 3, iterZoom: 22, iterSkali: 18,
  // CELE KADRU (`wybierzCeleKadru`): wróg z AI w zasięgu walki — wejście przy 1,0 × zasięg, wyjście przy 1,2 × (histereza na
  // okręt); wróg w ODWROCIE (tryb AI „odwrót” — tarcza słaba, wraca po odbudowie) trzyma walkę do 2,0 × zasięg (kadr nie
  // pompuje w takt odwrotu); kilku wrogów: nie dalej niż max(najbliższy × 1,3; najbliższy + 3000 j.), najwyżej 4
  // CELE WSKAZANE (kierowanie ogniem — lista automatu `ctx.celeWalki`): każdy wskazany okręt (także neutralny, bez AI) jest
  // celem kadru, ale tylko w zasięgu walki z tą samą histerezą (1,0 / 1,2 × zasięg) — wskazany daleko (próg wskazania
  // ~86 tys. j.) nie trzyma kadru na granicy oddalenia; poza filtrem grupy i limitem 4 (jawny wybór gracza)
  zasiegWej: 1.0, zasiegWyj: 1.2, zasiegWyjOdwrot: 2.0, grupaMnoz: 1.3, grupaPlus: 3000, maksWrogow: 4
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
// OMX / OMY — bieżący limit przesunięcia środka kadru [px] (rig: `ofsMaxX / Y`; za granicą oddalenia mniejszy — pochylenie)
const OMX = 16, OMY = 17;
const _r = new Float64Array(20);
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
  if (Math.abs(_r[A]) * z > _r[OMX] + 1e-6 || Math.abs(_r[BB]) * z > _r[OMY] + 1e-6) return false;
  if (_r[BX0] < we.x0 || _r[BX1] > we.x1 || _r[BY0] < we.y0 || _r[BY1] > we.y1) return false;
  for (let i = 0; i < we.n; i++) {
    const X = wy.sx[i], Y = wy.sy[i], R = wy.sr[i];
    for (let q = 0; q < we.ns; q++) {
      if (X + R > we.sx0[q] && X - R < we.sx1[q] && Y + R > we.sy0[q] && Y - R < we.sy1[q]) return false;
    }
  }
  return true;
}

/** Przesunięcie środka przycięte do limitu riga (`_r[OMX] / OMY` px) — nie odrzucane: niesymetryczny kadr też się mieści. */
function przytnijSrodek() {
  const z = _r[Z], la = _r[OMX] / z, lb = _r[OMY] / z;
  if (_r[A] > la) _r[A] = la; else if (_r[A] < -la) _r[A] = -la;
  if (_r[BB] > lb) _r[BB] = lb; else if (_r[BB] < -lb) _r[BB] = -lb;
}

/**
 * Środek kadru (_r[A], _r[BB]) przy zoomie _r[Z]: obrys rzutów na środku bezpiecznego prostokąta (kilka przybliżeń,
 * przesunięcie przycinane do limitu riga), potem zepchnięcie w pionie z nakładających się stref UI (strefa przy dolnej
 * krawędzi kadru — kopuła kokpitu — spycha obraz w górę, przy górnej — w dół, strefa w środku — ku bliższemu brzegowi;
 * obrys nie musi wtedy stać na środku). → czy mieści się.
 */
function wysrodkuj(we, wy) {
  const z = _r[Z], cx = (we.x0 + we.x1) / 2, cy = (we.y0 + we.y1) / 2;
  for (let it = 0; it < KADR_BITWY.iterSrodka; it++) {
    rzutuj(we, wy);
    _r[A] += ((_r[BX0] + _r[BX1]) / 2 - cx) / z;
    _r[BB] += (cy - (_r[BY0] + _r[BY1]) / 2) / z;
    przytnijSrodek();
  }
  rzutuj(we, wy);
  for (let it = 0; it < 2 && we.ns > 0; it++) {
    let gora = 0, dol = 0;   // o ile px obraz ma pójść w górę / w dół, żeby punkty wyszły ze stref
    for (let i = 0; i < we.n; i++) {
      const X = wy.sx[i], Y = wy.sy[i], R = wy.sr[i];
      for (let q = 0; q < we.ns; q++) {
        if (!(X + R > we.sx0[q] && X - R < we.sx1[q] && Y + R > we.sy0[q] && Y - R < we.sy1[q])) continue;
        const przyDole = we.sy1[q] >= we.viewH - 1, przyGorze = we.sy0[q] <= 1;
        const wGore = przyDole && !przyGorze ? true : przyGorze && !przyDole ? false : Y < (we.sy0[q] + we.sy1[q]) / 2;
        if (wGore) gora = Math.max(gora, Y + R - we.sy0[q]);
        else dol = Math.max(dol, we.sy1[q] - (Y - R));
      }
    }
    if (gora > 0 && dol === 0) _r[BB] -= (gora + 1) / z;        // obraz w górę = kamera w dół
    else if (dol > 0 && gora === 0) _r[BB] += (dol + 1) / z;
    else break;
    przytnijSrodek();
    rzutuj(we, wy);
  }
  return miesciSie(we, wy);
}

/** Najbliższy zoom w [zoomMin, zoomMax] (skala _r[SK]) → _r[Z], środek w _r[A] / _r[BB]; false — nie mieści się żaden. */
function najblizszyZoom(we, wy) {
  _r[OMX] = we.ofsMaxX; _r[OMY] = we.ofsMaxY;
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
  // nie mieści się nawet na granicy: wspólna skala punktów ku graczowi (bisekcja) przy zoomie granicy; pochylenie kadru
  // maleje ze skalą: limit przesunięcia = przesunięcie riga × (p + (1 − p) · skala) — przy skali → 1 pełne (jak w kadrze,
  // który się mieści: przejście przez granicę bez skoku środka), przy celu daleko → p (`pochylenie`)
  const p = KADR_BITWY.pochylenie;
  _r[LO] = 0; _r[HI] = 1; _r[OA] = 0; _r[OB] = 0;
  for (let it = 0; it < KADR_BITWY.iterSkali; it++) {
    _r[SK] = (_r[LO] + _r[HI]) / 2; _r[Z] = we.zoomMin; _r[A] = _r[OA]; _r[BB] = _r[OB];
    const k = p + (1 - p) * _r[SK];
    _r[OMX] = we.ofsMaxX * k; _r[OMY] = we.ofsMaxY * k;
    if (wysrodkuj(we, wy)) { _r[LO] = _r[SK]; _r[OA] = _r[A]; _r[OB] = _r[BB]; } else _r[HI] = _r[SK];
  }
  _r[SK] = _r[LO]; _r[Z] = we.zoomMin; _r[A] = _r[OA]; _r[BB] = _r[OB];
  rzutuj(we, wy);
  return zapiszWynik(we, wy, false);
}

/** Granica oddalenia: zoom, przy którym okręt o długości `dlugosc` [j.] zajmuje `ulamek` wysokości kadru `viewH` [px]. */
export function zoomGranicy(dlugosc, viewH, ulamek = KADR_BITWY.granica) {
  return Math.max(1e-6, ulamek * viewH / Math.max(1, dlugosc));
}

// ============================================================
// CELE KADRU (czyste — klej `src/gra/kadr/modul.js` wypełnia rekordy z lustra i interfejsu)
// ============================================================

/** Punkt kadru względem gracza (układ fizyki) z promieniem; liczby nieskończone / NaN pomijane. → czy dodany. */
export function dodajPunktKadru(we, dx, dy, dz, r) {
  if (we.n >= we.px.length || !Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dz) || !Number.isFinite(r)) return false;
  we.px[we.n] = dx; we.py[we.n] = dy; we.pz[we.n] = dz; we.pr[we.n] = r; we.n++;
  return true;
}

/** Stan wyboru celów (histereza zasięgu na okręt — WeakMap: okręty sprzed resetu odchodzą same; bufory sortowania). */
export function utworzWyborCelow(maks = 64) {
  return { wZasiegu: new WeakMap(), kand: new Array(maks).fill(null), odl: new Float64Array(maks), n: 0 };
}

/**
 * Rekord okrętu-kandydata (trwały, wypełnia klej co klatkę): ref — okręt lustra (klucz histerezy), dx / dy / dz — pozycja
 * względem gracza (fizyka), r — promień sylwetki, wrogAi — wrogi, z włączonym AI, działający; odwrot — AI w trybie odwrotu,
 * zasieg — najdalsza broń okrętu po nastawach [j.], wskazany — na liście celów wskazanych (kierowanie ogniem; nie wrak).
 */
export function utworzKandydata() {
  return { ref: null, dx: 0, dy: 0, dz: 0, r: 0, wrogAi: false, odwrot: false, zasieg: 0, wskazany: false };
}

/**
 * CELE KADRU tej klatki → `we` (punkt 0 — gracz). wej = { rg (promień gracza), nasz (najdalsza grupa broni gracza [j.]),
 * namiar: { jest, ref, dx, dy, dz, r } (cel na namiarze T — klej pomija wraki i martwe), okrety: [rekordy], n }.
 * → true, gdy jest walka (jakikolwiek cel poza graczem).
 */
export function wybierzCeleKadru(sel, wej, we) {
  const T = KADR_BITWY;
  we.n = 0;
  dodajPunktKadru(we, 0, 0, 0, wej.rg);
  const nm = wej.namiar, nmRef = nm && nm.jest ? nm.ref : null;
  if (nm && nm.jest) dodajPunktKadru(we, nm.dx, nm.dy, nm.dz, nm.r);
  sel.n = 0;
  const K = sel.kand, O = sel.odl;
  for (let i = 0; i < wej.n; i++) {
    const o = wej.okrety[i];
    if (!o.wrogAi && !o.wskazany) { if (o.ref) sel.wZasiegu.delete(o.ref); continue; }
    const d = Math.sqrt(o.dx * o.dx + o.dy * o.dy + o.dz * o.dz);
    if (!Number.isFinite(d)) continue;
    const R = Math.max(wej.nasz || 0, o.zasieg || 0);
    const by = sel.wZasiegu.get(o.ref) === true;
    const jest = R > 0 && d <= R * (by ? (o.odwrot ? T.zasiegWyjOdwrot : T.zasiegWyj) : T.zasiegWej);
    if (jest !== by) sel.wZasiegu.set(o.ref, jest);
    if (!jest || (nmRef !== null && o.ref === nmRef)) continue;   // cel namiaru już w punktach
    if (o.wskazany) { dodajPunktKadru(we, o.dx, o.dy, o.dz, o.r); continue; }   // wskazany — poza grupą i limitem
    if (sel.n >= O.length) continue;
    let j = sel.n++;
    while (j > 0 && O[j - 1] > d) { K[j] = K[j - 1]; O[j] = O[j - 1]; j--; }
    K[j] = o; O[j] = d;
  }
  if (sel.n > 0) {
    const d0 = O[0], dMaks = Math.max(d0 * T.grupaMnoz, d0 + T.grupaPlus);
    for (let j = 0; j < sel.n && j < T.maksWrogow; j++) {
      if (O[j] > dMaks) break;
      const o = K[j];
      dodajPunktKadru(we, o.dx, o.dy, o.dz, o.r);
    }
  }
  for (let j = 0; j < sel.n; j++) K[j] = null;
  return we.n > 1;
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
    rekaCel: 0,              // człon zoomu wybrany kółkiem w walce (log; może być > 0 — bliżej niż zoom gracza)
    zlozone: 1,              // człon złożony w zoom gracza na czas blokady napędu (mnożnik; 1 — nic) — `skladanieWBlokadzie`
    zamrozony: false, blokada: false,
    cele: null,              // cele kadru tej klatki (wejście geometrii) albo null — dla reżysera kadru w ringu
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
// człon za kółkiem w walce: pierwszego rzędu jak sprężyna zoomu gracza (`krokKamery`) — kółko działa od pierwszej klatki
function zaReka(st, h) {
  const sp = st.sp;
  sp[0] += (st.rekaCel - sp[0]) * (1 - Math.exp(-KADR_BITWY.omegaReka * h));
  sp[1] = 0;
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
  if (st.zamrozony) {
    // wolna kamera: kadr stoi (Alt w obie strony bez skoku); człon zoomu prowadzi tylko kółko w walce
    if (st.reka && h > 0) zaReka(st, h);
    return kopiaSprezyn(st);
  }
  const wlaczony = T.tryb !== 'stala';
  if (!wlaczony || st.blokada) {
    // wygaszenie (skok, hipercruise, przełącznik „stała”): walka i ręka zdjęte, przesunięcie środka do zera; człon zoomu —
    // przy „stała” sprężyną do zera, w blokadzie napędu stoi (kamera składa go na ten czas w zoom gracza —
    // `skladanieWBlokadzie`: napęd liczy kadr skoku od zoomu na ekranie, oddalenie skoku idzie od bieżącego obrazu)
    const om = st.blokada ? T.blokadaOmega : T.omegaIn;
    if (h > 0) {
      _s[0] = 0; _s[1] = om; _s[2] = h;
      if (!st.blokada) sprezyna(st.sp, 0);
      sprezyna(st.sp, 2); sprezyna(st.sp, 4);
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
  if (st.reka) st.celLog = st.rekaCel;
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
    if (st.reka) zaReka(st, h);
    else { _s[0] = st.celLog; _s[1] = st.celLog < sp[0] ? T.omegaOut : T.omegaIn; _s[2] = h; sprezyna(sp, 0); }
    if (sp[0] > 0 && !st.reka) { sp[0] = 0; if (sp[1] > 0) sp[1] = 0; }   // automat nigdy bliżej niż zoom gracza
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
  if (!st.walka && !st.reka && Math.abs(sp[0]) < 1e-4 && Math.abs(sp[1]) < 1e-4) { sp[0] = 0; sp[1] = 0; }   // 0,01% zoomu
  st.log = sp[0]; st.vLog = sp[1]; st.a = sp[2]; st.va = sp[3]; st.b = sp[4]; st.vb = sp[5];
  return st;
}

/**
 * KÓŁKO W WALCE (rozstrzygnięcie prowadzącej 2026-12-14): w walce kółko zmienia od razu ZOOM NA EKRANIE przez człon kadru
 * (`rekaCel` += Δlog, w granicach zoomu kamery `zMin…zMax`) i trzyma ten wybór do końca walki — automat nie rusza zoomu;
 * po walce człon wraca do zera, czyli do zoomu gracza SPRZED walki (oddalenie automatu nie zostaje w zoomie gracza).
 * Poza walką (także w powrocie po walce i w blokadzie napędu) → false: kółko zmienia zoom gracza, powrót kadru leci dalej.
 * dLog — zmiana log(zoom) z kółka, zg — zoom gracza.
 */
export function kolkoKadru(st, dLog, zg, zMin, zMax) {
  if (!st || !st.walka || st.blokada || !(zg > 0)) return false;
  if (!st.reka) { st.reka = true; st.rekaCel = st.sp[0]; st.blizejT = 0; st.licz.kolkaWWalce++; }
  let c = st.rekaCel + dLog;
  const lo = Math.log(zMin / zg), hi = Math.log(zMax / zg);
  if (c < lo) c = lo; else if (c > hi) c = hi;
  st.rekaCel = c; st.celLog = c;
  return true;
}

/**
 * BLOKADA NAPĘDU (skok, hipercruise): na czas blokady człon kadru przechodzi do zoomu gracza (`k.zoom`, `k.zoomCel` × e^log —
 * obraz bez skoku, napęd liczy kadr skoku i kilwater od zoomu na ekranie, oddalenie skoku idzie dalej od bieżącego obrazu);
 * po blokadzie wraca do członu (zoom gracza ÷ ten sam mnożnik — kółko w trakcie zostaje jako zmiana zoomu gracza), a człon
 * sprężyną do zera — do zoomu gracza sprzed walki. Raz na klatkę (`krokKamery`). k = { zoom, zoomCel }.
 */
export function skladanieWBlokadzie(st, k) {
  if (!st || !k) return;
  if (st.blokada) {
    if (st.zlozone === 1 && st.sp[0] !== 0) {
      const f = Math.exp(st.sp[0]);
      k.zoom *= f; k.zoomCel *= f; st.zlozone = f;
      st.sp[0] = 0; st.sp[1] = 0; st.log = 0; st.vLog = 0; st.celLog = 0;
    }
  } else if (st.zlozone !== 1) {
    const f = st.zlozone;
    k.zoom /= f; k.zoomCel /= f; st.zlozone = 1;
    st.sp[0] = Math.log(f); st.sp[1] = 0; st.log = st.sp[0]; st.vLog = 0;
  }
}
