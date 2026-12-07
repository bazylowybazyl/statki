// src/3d/warp/tunnelPath.js
//
// TUNEL WARPA — CZYSTE FUNKCJE (demo „Tunel”, 2026-12-04 — dema/warp-tunel.html; NIEWPIĘTE w grę). Obraz: tunnelFx.js.
//
// Rura wokół kursu w rzucie izometrycznym bez obrotu kadru: w próżni pełna ściana zakrywa świat, przy planetach (tam,
// gdzie skok i tak zwalnia — `warpFlybySlowdown` gry) rzednie i odsłania prawdziwą planetę w prawdziwej skali. Oś tunelu
// wije się szeroko i powoli; skok w grze jest linią prostą, więc zakręty to tylko obraz (statek może płynąć nimi obrazem
// modelu — fizyka idzie prosto).
//
// UKŁAD: s — droga wzdłuż kursu od statku [j. świata gry] (dodatnia przed dziobem), l — odległość w bok od kursu
// (dodatnia w prawo od kursu: n = (−uy, ux) w osiach gry, y w dół), z — wysokość nad płaszczyzną gry. Dwie jednostki
// z kadru (wygładzone — zmiana zoomu rozciąga tunel wokół statku zamiast go przewijać): `ref` — pół kadru wzdłuż kursu
// (zasięg rury, fazy wlotu / kopu / pęknięcia), `u` — pół MNIEJSZEGO wymiaru kadru w płaszczyźnie (wzór ściany, zakręty,
// przepływ: ten sam obraz w 16:9 i 32:9 i przy każdym kierunku kursu).
//
// Bez importu z src/game (szew renderu): funkcję zwolnienia gry podaje wołający (`slowdown` = warpFlybySlowdown).

const TAU = Math.PI * 2;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/** Strojenie (konsola dema: TunnelFx.tune). Długości w jednostkach `ref` (pół kadru wzdłuż kursu), czasy w s. */
export const TUNNEL_TUNE = {
  // przekrój: pół szerokości = max(pół kadru w poprzek kursu × widthFit, ref × widthMin); wysokość = szerokość × heightK;
  // superelipsa o wykładniku `profileP` (2 — elipsa, więcej — płaskie dno i strome ściany)
  widthFit: 1.12, widthMin: 0.55, heightK: 0.62, profileP: 2.6,
  // odstęp żył dookoła rury [u] (liczba linii = obwód / odstęp — tunnelAroundCells)
  veinSpacing: 0.34,
  // długość rury wokół statku [× zasięg kadru wzdłuż kursu]; wygładzenie skali za zoomem kamery [s]
  spanK: 1.55, scaleTau: 0.2,
  // przepływ widoczny [u / s] przy pełnej prędkości przelotowej (wzór ściany i zakręty płyną razem — ściana stoi w świecie)
  flow: 2.1,
  // zakręty: fala i amplitudy [u] — skos osi (i odchylenie obrazu statku) nie zależy od proporcji kadru; dwie
  // harmoniczne w bok, jedna w pionie (lekko góra / dół); wychylenie w bok najwyżej windCapW × pół szerokości rury.
  // Zakręt (pół fali) mija statek co windLam / (2 · flow) ≈ 1,4 s przy pełnej prędkości — szeroko i powoli
  windLam: 6.0, windLam2: 3.1, windAmp: 0.25, windAmp2: 0.025, windAmpZ: 0.05, windLamZ: 4.5, windCapW: 0.3,
  windRise: 1.1, windRiseDelay: 0.25,  // narost wychylenia po kopie [s]
  pinLen: 0.55,                        // tryb „statek prosto”: oś prostuje się przy statku na tej drodze [u]
  // obraz statku w trybie „płynie zakrętami”: przechył [rad] na krzywiznę, najwięcej; odchylenie kursu × skos osi
  bankK: 0.9, bankMax: 0.4, yawK: 1,
  // fazy: wlot przed dziobem w ładowaniu [ref od statku], domknięcie w kopie [s], pęknięcie w wyjściu [s]
  mouthAhead: 0.55, kickTime: 0.45, breakTime: 0.55, breakPow: 1.5, straightenLead: 0.25,
  // okna przy planetach: zwolnienie gry (1 − mnożnik) → otwarcie; ciało „w kadrze albo tuż obok” — zapas [× pół kadru]
  // + droga przelotu z bieżącą prędkością w tylu sekundach (okno otwiera się, zanim ciało wjedzie w kadr)
  winDepthFull: 0.6, winDepthStart: 0.12, winMargin: 0.3, winLead: 0.7,
  // ściana: „pełna z oknami”, „pełna bez okien”, „półprzezroczysta cały czas” — krycie bazy marmuru
  halfWall: 0.42
};

/** Mnożnik amplitudy zakrętów (czysta): wychylenie osi w bok ≤ windCapW · W (kurs w poprzek wąskiego kadru). */
export function tunnelWindScale(size, T = TUNNEL_TUNE) {
  const a = (T.windAmp + T.windAmp2) * size.u;
  return a > 0 ? Math.min(1, T.windCapW * size.W / a) : 1;
}

export const TUNNEL_WALL_MODES = Object.freeze(['okna', 'pelna', 'pol']);
export const TUNNEL_WIND_MODES = Object.freeze(['prosty', 'przypiety', 'plynie']);

/**
 * Rozmiar tunelu z kadru (czysta). Kadr w płaszczyźnie gry: hw — pół szerokości [j.], hh — pół wysokości [j.] (pion
 * ekranu / cos pochylenia), kurs (ux, uy). out: { ref — pół kadru wzdłuż kursu, perp — w poprzek, u — pół mniejszego
 * wymiaru kadru (jednostka wzoru i zakrętów), W — pół szerokości rury, H — pół wysokości, span — pół długości rury }.
 * Niezależne od znaku kursu (tylko |ux|, |uy|).
 */
export function tunnelSize(hw, hh, ux, uy, T = TUNNEL_TUNE, out = {}, ox = 0, oy = 0) {
  const ax = Math.abs(ux), ay = Math.abs(uy);
  const along = ax * hw + ay * hh;
  const perp = ay * hw + ax * hh;
  // środek kadru odsunięty od statku o (ox, oy) [j.] (kadr lotu) — rura sięga dalej w tę stronę
  const oa = Math.abs(ox * ux + oy * uy), op = Math.abs(oy * ux - ox * uy);
  out.ref = Math.max(1, along);
  out.perp = Math.max(1, perp);
  out.u = Math.max(1, Math.min(hw, hh));
  out.W = Math.max((out.perp + op) * T.widthFit, out.ref * T.widthMin);
  out.H = out.W * T.heightK;
  out.span = (out.ref + oa) * T.spanK + out.W * 0.9;
  return out;
}

/**
 * Obwiednia tunelu z fazy skoku (czysta). j: { mode: 'idle' | 'charge' | 'flight' | 'exit', charge01, kickAge, exitAge,
 * tBrake, speedFrac }. out [w jednostkach ref, od statku]:
 *   show    — tunel istnieje (0 / 1)
 *   sStart  — początek rury w prawdziwej drodze s (pierścień wlotu: ładowanie — przed dziobem, kop — przejeżdża przez
 *             statek za rufę kadru, domykając kadr od dziobu ku rufie)
 *   sEnd    — front pęknięcia w drodze RZUTOWANEJ na kadr (s + przesunięcie pochylenia z wysokości — tunnelFx): wyjście —
 *             od dziobu ku rufie, prosty front w kadrze
 *   open    — otwarcie wlotu (promień × open; ładowanie 0 → 1)
 *   back    — udział głębokiego tła (0 w ładowaniu, narasta w kopie, 1 w locie i wyjściu)
 *   wind    — udział zakrętów (0 przy kopie, rośnie w locie, 0 przed pęknięciem)
 *   flash   — błysk przylotu (1 w chwili pęknięcia, gaśnie)
 *   wave01  — wiek fali przylotu 0..1 (−1 — brak)
 *   rim     — jasność krawędzi wlotu / pęknięcia
 * `span` — pół długości rury [ref] (tunnelSize.span / ref); `mouthShift` [ref] — o ile pochylenie przesuwa w kadrze
 * pierścień przekroju wzdłuż kursu (tg pochylenia · wysokość rury · |pion kursu|; wlot musi leżeć w kadrze przed
 * dziobem także dnem), `bow` [ref] — dziób od środka statku (front pęknięcia startuje przy dziobie).
 */
export function tunnelEnvelope(j, span, T = TUNNEL_TUNE, out = {}, mouthShift = 0, bow = 0.06) {
  out.show = 0; out.sStart = -span; out.sEnd = span; out.open = 1; out.back = 0; out.wind = 0; out.flash = 0; out.wave01 = -1; out.rim = 0;
  if (!j) return out;
  const mode = j.mode;
  const mouth = T.mouthAhead + Math.max(0, mouthShift);
  if (mode === 'charge') {
    const c = clamp01(Number(j.charge01) || 0);
    out.show = c > 0.001 ? 1 : 0;
    out.open = smooth01(c / 0.85);
    out.sStart = mouth;
    out.rim = 0.35 + 0.65 * c;
    return out;
  }
  if (mode === 'flight') {
    const a = Math.max(0, Number(j.kickAge) || 0);
    const k = clamp01(a / T.kickTime);
    out.show = 1;
    // pierścień wlotu jedzie od miejsca wlotu za rufę kadru (domyka kadr od dziobu ku rufie; przyspiesza)
    const end = -span - Math.max(0, mouthShift);
    out.sStart = mouth + (end - mouth) * (k * k);
    out.back = smooth01(k);
    out.rim = 1 - k;
    out.wind = smooth01((a - T.kickTime - T.windRiseDelay) / T.windRise);
    return out;
  }
  if (mode === 'exit') {
    const age = Math.max(0, Number(j.exitAge) || 0);
    const tb = Math.max(0.05, Number(j.tBrake) || 1);
    out.back = 1;
    // prostowanie przed pęknięciem: wychylenie gaśnie do zera `straightenLead` s przed chwilą zatrzymania
    out.wind = 1 - smooth01(age / Math.max(0.05, tb - T.straightenLead));
    if (age < tb) {
      out.show = 1;
      return out;
    }
    const b = (age - tb) / T.breakTime;
    out.show = b < 1 ? 1 : 0;
    out.wind = 0;
    // pęknięcie frontem od dziobu ku rufie (w kadrze): przed dziobem świat od razu, front przyspiesza i wyjeżdża za kadr
    out.sEnd = bow + (-span - bow) * Math.pow(clamp01(b), T.breakPow);
    out.rim = b < 1 ? 1.4 * (1 - b) : 0;
    out.flash = Math.exp(-(age - tb) / 0.12);
    out.wave01 = (age - tb) < 0.9 ? (age - tb) / 0.9 : -1;
    return out;
  }
  return out;
}

/**
 * Stan zakrętów (CPU, całkowany): fazy w OKRESACH fali, nie czas × prędkość. st = { ph1, ph2, phZ, phPat } —
 * stepTunnelPhases przesuwa je o widoczną drogę / długość fali.
 */
export function createTunnelPhases(seed = 0) {
  return { ph1: 0.13 + seed * 0.37, ph2: 0.61 + seed * 0.11, phZ: 0.29 + seed * 0.23, phPat: 0 };
}

/**
 * Krok faz (czysta): widoczna droga dt · flow · speedFrac [u]. patLen — długość wzoru ściany [u] (faza wzoru w jego
 * okresach, zawijana do `patWrap`). Bez dt ani prędkości nic się nie rusza (pauza).
 */
export function stepTunnelPhases(st, dt, speedFrac, patLen, T = TUNNEL_TUNE, patWrap = 64) {
  const d = Math.max(0, dt) * T.flow * clamp01(Number(speedFrac) || 0);
  if (!(d > 0)) return st;
  // przepływ ku rufie: wzór i zakręty przesuwają się do −s, więc faza (s + faza) rośnie
  st.ph1 = (st.ph1 + d / T.windLam) % 1;
  st.ph2 = (st.ph2 + d / T.windLam2) % 1;
  st.phZ = (st.phZ + d / T.windLamZ) % 1;
  st.phPat = (st.phPat + d / Math.max(1e-6, patLen)) % patWrap;
  return st;
}

/**
 * Oś tunelu w punkcie s [u] (czysta, lustro shadera): out { l, z — przesunięcie osi w bok i w pionie [u],
 * dl — pochodna l po s (skos osi, bez wymiaru), ddl — druga pochodna [1 / u], zs — pochodna z po s }. amp — udział zakrętów (obwiednia ×
 * (1 − okno) × tunnelWindScale), pin — 1: oś prostuje się przy statku (tryb „statek prosto”), 0: nie.
 */
export function tunnelAxisAt(s, st, amp, pin, T = TUNNEL_TUNE, out = {}) {
  const k1 = TAU / T.windLam, k2 = TAU / T.windLam2, kz = TAU / T.windLamZ;
  const a1 = T.windAmp * amp, a2 = T.windAmp2 * amp, az = T.windAmpZ * amp;
  const p1 = k1 * s + TAU * st.ph1, p2 = k2 * s + TAU * st.ph2, pz = kz * s + TAU * st.phZ;
  let l = a1 * Math.sin(p1) + a2 * Math.sin(p2);
  let dl = a1 * k1 * Math.cos(p1) + a2 * k2 * Math.cos(p2);
  let ddl = -a1 * k1 * k1 * Math.sin(p1) - a2 * k2 * k2 * Math.sin(p2);
  let z = az * Math.sin(pz);
  let zs = az * kz * Math.cos(pz);
  if (pin > 0) {
    // g(s) = 1 − exp(−(s/L)²): przy statku oś i jej nachylenie = 0, dalej pełne zakręty
    const L = T.pinLen;
    const q = s / L;
    const e = Math.exp(-q * q);
    const g = 1 - pin * e;
    const dg = pin * e * 2 * q / L;
    const ddg = pin * e * (2 / (L * L)) * (1 - 2 * q * q);
    const l0 = l, dl0 = dl;
    l = l0 * g;
    dl = dl0 * g + l0 * dg;
    ddl = ddl * g + 2 * dl0 * dg + l0 * ddg;
    zs = zs * g + z * dg;
    z *= g;
  }
  out.l = l; out.z = z; out.dl = dl; out.ddl = ddl; out.zs = zs;
  return out;
}

const _ax = { l: 0, z: 0, dl: 0, ddl: 0 };
/**
 * Obraz statku w trybie „płynie zakrętami” (czysta): out { dl — przesunięcie w bok [j.], dz — w pionie [j.], yaw — odchylenie
 * kursu obrazu [rad] (dodatni w prawo od kursu), bank — przechył [rad] w zakręt (dodatni — prawa burta w dół), pitch —
 * pochylenie [rad] za osią w pionie (dodatni — dziób w dół: oś opada przed statkiem) }. Fizyka idzie prosto — to tylko obraz.
 * size — tunnelSize, amp — udział zakrętów (obwiednia × (1 − okno); mnożnik tunnelWindScale dokłada funkcja).
 */
export function tunnelShipImage(st, amp, size, T = TUNNEL_TUNE, out = {}) {
  tunnelAxisAt(0, st, amp * tunnelWindScale(size, T), 0, T, _ax);
  const u = size.u;
  out.dl = _ax.l * u;
  out.dz = _ax.z * u;
  // skos osi (bez wymiaru) → odchylenie; krzywizna [1/u] → przechył (oś skręca w prawo (ddl > 0) → prawa burta w dół)
  out.yaw = Math.atan(_ax.dl) * T.yawK;
  const b = Math.atan(_ax.ddl * T.bankK);
  out.bank = Math.max(-T.bankMax, Math.min(T.bankMax, b));
  out.pitch = -Math.atan(_ax.zs);
  return out;
}

/**
 * Otwarcie okna przy ciałach (czysta). Ta sama funkcja zwolnienia co gra (`slowdown(along, lateral, r, p, reach)` =
 * warpFlybySlowdown, `p` = WARP_FLYBY_DEFAULTS): głębia zwolnienia ciała (1 − mnożnik) → otwarcie 0..1
 * (winDepthStart … winDepthFull), tylko gdy ciało jest w kadrze albo tuż obok. Kadr: środek (cx, cy), pół wymiarów
 * w płaszczyźnie (hw, hh); statek (x, y), kurs (ux, uy), v — prędkość [j/s] (droga przelotu `winLead` s dokłada się
 * do zapasu: okno otwiera się, zanim ciało wjedzie w kadr). bodies [{ x, y, r, reach? }], n. out { open, body, depth,
 * inView } — największe otwarcie i jego ciało (indeks).
 */
export function tunnelWindowOpen(view, ship, bodies, n, slowdown, p, T = TUNNEL_TUNE, out = {}) {
  out.open = 0; out.body = -1; out.depth = 0; out.inView = 0;
  if (!bodies || typeof slowdown !== 'function') return out;
  const { cx, cy, hw, hh } = view;
  const { x, y, ux, uy } = ship;
  const v = Math.max(0, Number(ship.v) || 0);
  const lead = v * T.winLead;
  const marg = T.winMargin * Math.max(hw, hh);
  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    if (!b) continue;
    const ox = b.x - x, oy = b.y - y;
    const along = ox * ux + oy * uy;
    const lateral = oy * ux - ox * uy;
    const f = slowdown(along, lateral, b.r, p, b.reach || 0);
    const depth = 1 - f;
    let o = smooth01((depth - T.winDepthStart) / Math.max(1e-6, T.winDepthFull - T.winDepthStart));
    if (!(o > 0)) continue;
    // ciało w kadrze albo tuż obok: odległość tarczy od prostokąta kadru
    const dx = Math.max(0, Math.abs(b.x - cx) - hw);
    const dy = Math.max(0, Math.abs(b.y - cy) - hh);
    const gap = Math.max(0, Math.sqrt(dx * dx + dy * dy) - b.r);
    const inView = gap <= 0 ? 1 : 0;
    // ciało przed statkiem (nadlatuje) — zapas + droga przelotu; za statkiem (odlatuje) — sam zapas
    const reach = marg + (along > 0 ? lead : 0);
    const g = 1 - smooth01(gap / Math.max(1, reach));
    o *= g;
    if (o > out.open) { out.open = o; out.body = i; out.depth = depth; out.inView = inView; }
  }
  return out;
}

/**
 * Krycie ściany (czysta): tryb ściany ('okna' | 'pelna' | 'pol') i otwarcie okna → { base — krycie marmuru, veins —
 * krycie żył }. W oknie baza znika, zostają rzadkie smugi żył.
 */
export function tunnelWallAlpha(mode, open, T = TUNNEL_TUNE, out = {}) {
  const w = mode === 'okna' ? clamp01(open) : 0;
  const base = mode === 'pol' ? T.halfWall : 1;
  out.base = base * (1 - w);
  out.veins = mode === 'pol' ? 0.8 : 1 - 0.72 * w;
  out.window = w;
  return out;
}

/**
 * Profil przekroju (czysta, lustro shadera): parametr a ∈ [0, 1) dookoła (0 — dno, 0,25 — prawa ściana w poziomie
 * osi, 0,5 — strop, 0,75 — lewa), superelipsa o wykładniku P → out { x — w bok [× W], z — w pionie [× H] }.
 */
export function tunnelProfile(a, P = TUNNEL_TUNE.profileP, out = {}) {
  const t = TAU * a;
  const c = Math.sin(t);     // w bok (prawo dodatnie)
  const s = -Math.cos(t);    // w pionie (dno: −1)
  const e = 2 / P;
  out.x = Math.sign(c) * Math.pow(Math.abs(c), e);
  out.z = Math.sign(s) * Math.pow(Math.abs(s), e);
  return out;
}

/**
 * Przekrój rury PO DŁUGOŚCI ŁUKU (czysta): n + 1 punktów superelipsy (wykładnik P, wysokość / szerokość hk) równo co
 * obwód / n, od dna (a = 0) przez prawą ścianę, strop, lewą ścianę, z powrotem do dna. Parametr po kącie superelipsy
 * ma na dnie osobliwość (|sin|^(2/P), 2/P < 1): linie wzoru na środku dna rozjeżdżały się, a falowanie mocno je
 * przechylało (szeroka rura w 32:9). out { x, z — Float32Array [× W, × H], perim — obwód [× W] }.
 */
export function tunnelProfileTable(n, P = TUNNEL_TUNE.profileP, hk = TUNNEL_TUNE.heightK, samples = 8192) {
  const xs = new Float64Array(samples + 1), zs = new Float64Array(samples + 1), cum = new Float64Array(samples + 1);
  const p = {};
  for (let i = 0; i <= samples; i++) {
    tunnelProfile(i / samples, P, p);
    xs[i] = p.x; zs[i] = p.z;
    if (i > 0) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], (zs[i] - zs[i - 1]) * hk);
  }
  const total = cum[samples];
  const x = new Float32Array(n + 1), z = new Float32Array(n + 1);
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const target = total * k / n;
    while (j < samples - 1 && cum[j + 1] < target) j++;
    const seg = cum[j + 1] - cum[j];
    const f = seg > 0 ? Math.max(0, Math.min(1, (target - cum[j]) / seg)) : 0;
    x[k] = xs[j] + (xs[j + 1] - xs[j]) * f;
    z[k] = zs[j] + (zs[j + 1] - zs[j]) * f;
  }
  return { x, z, perim: total };
}

/**
 * Liczba komórek wzoru dookoła rury (czysta): obwód [j.] / odstęp linii (`veinSpacing` [ref]), wielokrotność 4 (okres
 * szumu × ½ i × 2 zostaje całkowity), najmniej 12. Stała przy stałym kadrze i kursie (zmienia się przy zmianie
 * proporcji kadru albo kierunku kursu).
 */
export function tunnelAroundCells(size, perimW, T = TUNNEL_TUNE) {
  const n = perimW * size.W / Math.max(1e-9, T.veinSpacing * size.u);
  return Math.max(12, 4 * Math.round(n / 4));
}

/** Wygładzenie skali kadru (czysta): wykładnicze, τ [s]; pierwsza wartość bez wygładzenia. */
export function smoothScale(prev, next, dt, tau = 0.6) {
  if (!(prev > 0)) return next;
  return prev + (next - prev) * (1 - Math.exp(-Math.max(0, dt) / Math.max(1e-3, tau)));
}
