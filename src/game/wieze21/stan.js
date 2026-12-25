// STAN WIEŻ LEWEJ STRONY RINGU (czysty: bez three, DOM i okna): w którą stronę patrzy każda kula w tej chwili gry. Górna, dolna, kula w ścianie i działka
// ruszają się niezależnie: patrolują niebo, a gdy w zasięgu jest wróg, prowadzą go i trzymają na celu. Wieże jeszcze nie strzelają. Umowa:
// docs/nowa-gra/KONTRAKT-ksztalt-lewej-strony.md, punkty 3.3 i 4.3. Miejsca, maski i pole ostrzału: `src/game/ringStocznia/wieze21.js`.
//
//   const S = utworzStanWiez21(wiezeOrbity21(orbita));
//   S.krok(czas, CELE, ile, okoS)        // jeden krok gry (60 Hz), po `liczMaski`; CELE: po 8 liczb: id, s, bok, z, vs, vbok, vz, waga
//   S.KAT[nr], S.POCHYL[nr]              // α, ε [rad] w osiach ringu, jak w `wieze21.js`; KAT0, POCHYL0 z początku kroku
//   S.TRYB[nr], S.CEL[nr]                // 0 śpi, 1 patroluje, 2 naprowadza, 3 na celu; id celu albo −1
//
// Strzelanie ma wziąć stąd `TRYB = 3` i `wylot`, a z `wieze21.js` `wolno`, bez zmiany formatu. Wynik zależy tylko od czasu gry, celów i drogi oka: ten sam
// przebieg daje te same kąty. Do CELE wolno wpisać wyłącznie okręt, dla którego `jestCelem21` jest prawdą, więc gracza i sojuszników kule nie śledzą nigdy.
import { KLIN_KULI, SEKTOROW_MASKI } from '../ringStocznia/wieze21.js';

export const TRYB_WIEZY = Object.freeze({ spi: 0, patrol: 1, naprowadza: 2, naCelu: 3 });
/** Liczb na cel w CELE. */
export const LICZB_CELU = 8;
/** Czy wieże mają śledzić ten okręt: `strona` jak w interfejsie (`stronaInterfejsu`), `dziala` — nie jest wrakiem. */
export const jestCelem21 = (strona, dziala = true) => strona === 'wrog' && dziala === true;

const KAT_ = Math.PI / 180, TAU = 2 * Math.PI, SEKTOR = TAU / SEKTOROW_MASKI;
/** Ruch kul: obrót i podnoszenie najwyżej [°/s], czas dojścia do pełnej prędkości [s]. Klucz: promień kuli, a dla kuli w ścianie i działka ich nazwa. */
export const RUCH_KUL = Object.freeze({ 450: [8, 6, 1.5], 250: [12, 9, 1.5], 130: [18, 14, 1.5], sciana: [14, 12, 1], dzialko: [60, 60, .25] });
/** Wieże dalej od oka śpią [m]; cel brany jest już trochę przed zasięgiem; ile kula trzyma cel, zanim weźmie lepszy, i ile czeka na cel w martwym polu [s]. */
const CZUWANIE = 60000, PRZED_ZASIEGIEM = 1.25, TRZYMA = 3, CZEKA = 1, LEPSZY = .8, NA_CELU = .5 * KAT_;
/** Co tyle kroków kula rozgląda się za celem, a śpiąca bierze nową pozę; numer kuli rozkłada to na kroki. */
const CO_KROK = 30, CO_KROK_SPI = 60;
/** Patrol: okres [s], część odcinka na postój, największe wychylenie i szerokość pasa podniesienia [rad], udział największej prędkości. */
const PATROL = Object.freeze({ okres: [40, 70], postoj: .3, wychyl: 80 * KAT_, pas: 26 * KAT_, zapas: 2 * KAT_, tempo: .6 });

/** Kąt w zakresie ±180°. W pętli kroku rozpisany w miejscu, bo wynik zwykłej funkcji ląduje na stercie. */
const wKolo = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);
const skrot = (a, b) => { let h = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) ^ Math.imul(b + 0x9e3779b9 | 0, 0x297a2d39); h = Math.imul(h ^ (h >>> 13), 0x7feb352d); return ((h ^ (h >>> 16)) & 0xffffff) / 0x1000000; };

export function utworzStanWiez21(W, { dt = 1 / 60 } = {}) {
  const { wieze, kule } = W, n = kule.length, KAT = new Float32Array(n), POCHYL = new Float32Array(n), KAT0 = new Float32Array(n), POCHYL0 = new Float32Array(n), CEL = new Int32Array(n).fill(-1), TRYB = new Uint8Array(n);
  /** Dokładne kąty i prędkości kątowe; do tablic dla obrazu idą po zaokrągleniu. */
  const A = new Float64Array(n), E = new Float64Array(n), VA = new Float64Array(n), VE = new Float64Array(n), S = Float64Array.from(kule, (k) => k.s), B = Float64Array.from(kule, (k) => k.bok), Z = Float64Array.from(kule, (k) => k.z), KURS = Float64Array.from(kule, (k) => wKolo(k.kurs));
  const ruch = kule.map((k) => RUCH_KUL[k.strona === 'sciana' ? 'sciana' : k.model === 'dzialko' ? 'dzialko' : k.R]), MA = Float64Array.from(ruch, (r) => r[0] * KAT_), ME = Float64Array.from(ruch, (r) => r[1] * KAT_), PA = Float64Array.from(ruch, (r) => r[0] * KAT_ / r[2]), PE = Float64Array.from(ruch, (r) => r[1] * KAT_ / r[2]);
  /** +1 górna kula, −1 dolna, 0 w ścianie: dokąd ucieka z podniesieniem przy zamkniętym kierunku i po której stronie patroluje. */
  const STRONA = Int8Array.from(kule, (k) => (k.strona === 'gora' ? 1 : k.strona === 'dol' ? -1 : 0)), SCIANA = Uint8Array.from(kule, (k) => (k.strona === 'sciana' ? 1 : 0)), WIEZA = new Int32Array(n); wieze.forEach((w, i) => { for (const nr of w.kule) WIEZA[nr] = i; });
  const INDEKS = new Int32Array(n).fill(-1), TRZYMANY = new Float64Array(n), ZGUBIONY = new Float64Array(n), STRONA_OBROTU = new Int8Array(n), NA_PATROLU = new Uint8Array(n), CZUWA = new Uint8Array(wieze.length), M = W.maska;
  // Patrol: środek i wychylenie w poziomie, środek i wychylenie w podniesieniu; liczy się raz, gdy maska jest gotowa.
  const PAT = new Float64Array(4 * n), JEST = new Uint8Array(n), OKRES = Float64Array.from(kule, (k) => PATROL.okres[0] + (PATROL.okres[1] - PATROL.okres[0]) * skrot(k.nr, 3)), FAZA = Float64Array.from(kule, (k) => skrot(k.nr, 11)), LOS = Float64Array.from({ length: 8 * n }, (_, i) => skrot(i, 29));
  // Liczby między funkcjami kroku idą tablicami: ułamek w argumencie albo w wyniku zostawia śmieci. `_t`: [czas, czas kroku wcześniej, ocena celu].
  const _w = new Float64Array(2), _g = new Float64Array(2), _sila = new Float64Array(5), _t = new Float64Array(3), WE = W.WE, GR = W.GR; let nrKroku = 0, ostatni = NaN;

  const sektorOd = (a) => { const i = Math.round(a / SEKTOR) % SEKTOROW_MASKI; return i < 0 ? i + SEKTOROW_MASKI : i; };
  /** Dozwolone podniesienie w kierunku sektora `i` → `_g` [rad]. Zamknięty kierunek kula mija z podniesieniem do końca: górna w górę, dolna w dół. */
  function pasSektora(nr, i) {
    const m = M(nr); let a = m === null ? 1 : m[3 * i] - 90, b = m === null ? 0 : m[3 * i + 1] - 90;
    if (a > b) { GR[2] = i * SEKTOR; W.graniceKuli(nr); a = GR[0]; b = GR[1]; if (a > b) return false; if (STRONA[nr] < 0) b = a + 2; else a = b - 2; }
    _g[0] = a * KAT_; _g[1] = b * KAT_; return true;
  }

  // ── Patrol ──
  /** Prostokąt kierunków, w którym nigdzie nie ma zakazu: od czoła wieży w obie strony, dopóki zostaje wspólny pas podniesienia. Droga między dwoma punktami prostokąta też jest wtedy dozwolona. */
  function ustalPatrol(nr) {
    const m = M(nr); if (m === null) return false;
    const c0 = sektorOd(KURS[nr]), SZER = 10; let c = -1; for (let d = 0; d < SEKTOROW_MASKI / 2 && c < 0; d++) for (const zn of [1, -1]) { const i = (c0 + zn * d + SEKTOROW_MASKI) % SEKTOROW_MASKI; if (m[3 * i + 1] - m[3 * i] >= SZER) { c = i; break; } }
    JEST[nr] = 1; if (c < 0) { PAT[4 * nr] = KURS[nr]; PAT[4 * nr + 2] = STRONA[nr] * 60 * KAT_; return true; }      // wszędzie zamknięta: stoi
    let lo = m[3 * c], hi = m[3 * c + 1], lewy = 0, prawy = 0; const najdalej = Math.round(PATROL.wychyl / SEKTOR);
    // pas podniesienia przy horyzoncie, od którego kula ma patrzeć: górna tuż nad granicą, dolna tuż pod nią, w ścianie na wprost
    const pas = (a, b) => (STRONA[nr] > 0 ? [Math.max(a, 90), b] : STRONA[nr] < 0 ? [a, Math.min(b, 90)] : [a, b]);
    { const [a, b] = pas(lo, hi); if (b - a >= SZER) { lo = a; hi = b; } }
    for (let jest = true; jest && Math.max(lewy, prawy) < najdalej;) { jest = false; for (const zn of [1, -1]) { const d = (zn > 0 ? prawy : lewy) + 1, i = (c + zn * d + SEKTOROW_MASKI) % SEKTOROW_MASKI, a = Math.max(lo, m[3 * i]), b = Math.min(hi, m[3 * i + 1]); if (b - a < SZER || (zn > 0 ? prawy : lewy) >= najdalej || lewy + prawy >= SEKTOROW_MASKI - 2) continue; lo = a; hi = b; if (zn > 0) prawy++; else lewy++; jest = true; } }
    let a = (lo - 90) * KAT_ + PATROL.zapas, b = (hi - 90) * KAT_ - PATROL.zapas; if (b - a > PATROL.pas) { if (STRONA[nr] > 0) b = a + PATROL.pas; else if (STRONA[nr] < 0) a = b - PATROL.pas; else { const s = Math.max(a + PATROL.pas / 2, Math.min(b - PATROL.pas / 2, 0)); a = s - PATROL.pas / 2; b = s + PATROL.pas / 2; } }
    // tyle, ile kula zdąży przejść w jednej z czterech części okresu z zapasem prędkości; wygładzony ruch ma w środku 1,5 średniej prędkości
    const czas = OKRES[nr] / 4 * (1 - PATROL.postoj), doA = MA[nr] * PATROL.tempo / 1.5 * czas, doE = ME[nr] * PATROL.tempo / 1.5 * czas;
    PAT[4 * nr] = c * SEKTOR + (prawy - lewy) / 2 * SEKTOR; PAT[4 * nr + 1] = Math.min(doA, (prawy + lewy) / 2 * SEKTOR); PAT[4 * nr + 2] = (a + b) / 2; PAT[4 * nr + 3] = Math.min(doE / 2, (b - a) / 2); return true;
  }
  /** Poza patrolu kuli `nr` w chwili `czas` → wy = [α, ε]; wprost z czasu, więc śpiąca wieża po obudzeniu jest dokładnie tam, gdzie powinna. */
  function spoczynek(nr, czas, wy) {
    _t[1] = czas; pozaPatrolu(nr); wy[0] = _w[0]; wy[1] = _w[1]; return wy; }
  function pozaPatrolu(nr) {      // chwila `_t[1]` → `_w`
    if (JEST[nr] === 0 && (M(nr) === null || !ustalPatrol(nr))) { _w[0] = KURS[nr]; _w[1] = STRONA[nr] * 8 * KAT_; return; }
    const f = _t[1] / OKRES[nr] + FAZA[nr], u = (f - Math.floor(f)) * 4, i = u | 0, j = (i + 1) & 3, t = (u - i - PATROL.postoj) / (1 - PATROL.postoj), w = t <= 0 ? 0 : t * t * (3 - 2 * t), L = 8 * nr, P = 4 * nr;
    // cztery postoje: jeden skraj, środek, drugi skraj, środek; w pionie za każdym razem inaczej
    const ax = i === 0 ? -.75 - .25 * LOS[L] : i === 2 ? .75 + .25 * LOS[L + 2] : .3 * (LOS[L + i] - .5), bx = j === 0 ? -.75 - .25 * LOS[L] : j === 2 ? .75 + .25 * LOS[L + 2] : .3 * (LOS[L + j] - .5), ay = 2 * LOS[L + 4 + i] - 1, by = 2 * LOS[L + 4 + j] - 1;
    const kat = PAT[P] + PAT[P + 1] * (ax + (bx - ax) * w); _w[0] = kat - TAU * Math.floor((kat + Math.PI) / TAU); _w[1] = PAT[P + 2] + PAT[P + 3] * (ay + (by - ay) * w);
  }

  // ── Napęd ──
  /** Prędkość, która doprowadzi do celu bez przelotu: `_sila` = [błąd, prędkość celu, prędkość kuli, największa, przyspieszenie]; nowa prędkość w `_sila[2]`. */
  function naped() {
    const blad = _sila[0], ff = _sila[1], v = _sila[2], vmax = _sila[3], a = _sila[4], m = blad < 0 ? -blad : blad; let c = Math.min(vmax, Math.sqrt(1.6 * a * m), m / dt); if (blad < 0) c = -c; c += ff; if (c > vmax) c = vmax; else if (c < -vmax) c = -vmax;
    const d = c - v, k = a * dt; _sila[2] = d > k ? v + k : d < -k ? v - k : c;
  }

  /** Ocena celu `j` dla kuli `nr` → `_t[2]`: droga do niego przez wagę; Infinity, gdy go nie sięga. */
  function ocena(nr, CELE, j) {
    const p = LICZB_CELU * j, waga = CELE[p + 7]; _t[2] = Infinity; if (!(waga > 0)) return;
    WE[0] = CELE[p + 1]; WE[1] = CELE[p + 2]; WE[2] = CELE[p + 3]; WE[3] = PRZED_ZASIEGIEM; if (!W.siega(nr)) return;
    const a = CELE[p + 1] - S[nr], b = CELE[p + 2] - B[nr], c = CELE[p + 3] - Z[nr]; _t[2] = Math.sqrt(a * a + b * b + c * c) / waga;
  }
  function wybierz(nr, CELE, ile) {
    let naj = Infinity, k = -1; for (let j = 0; j < ile; j++) { ocena(nr, CELE, j); if (_t[2] < naj) { naj = _t[2]; k = j; } }
    if (k < 0) return; const teraz = INDEKS[nr], czas = _t[0];
    if (teraz >= 0 && (k === teraz || czas - TRZYMANY[nr] < TRZYMA)) return;
    if (teraz >= 0 && ZGUBIONY[nr] < 0) { ocena(nr, CELE, teraz); if (naj > LEPSZY * _t[2]) return; }      // nowy musi być wyraźnie bliżej, inaczej kula skakałaby między dwoma
    CEL[nr] = CELE[LICZB_CELU * k]; INDEKS[nr] = k; TRZYMANY[nr] = czas; ZGUBIONY[nr] = -1; STRONA_OBROTU[nr] = 0; NA_PATROLU[nr] = 0;
  }
  const puszcza = (nr) => { CEL[nr] = -1; INDEKS[nr] = -1; ZGUBIONY[nr] = -1; STRONA_OBROTU[nr] = 0; };

  /** Ile kierunków po drodze o `droga` radianów od `a` jest zamkniętych. */
  function zamkniete(nr, a, droga) { const zn = droga < 0 ? -1 : 1, m = M(nr); let ile = 0; if (m === null) return 0; for (let d = SEKTOR; d < zn * droga; d += SEKTOR) { const i = sektorOd(a + zn * d); if (m[3 * i] > m[3 * i + 1]) ile++; } return ile; }

  /** Obraca kulę ku (ca, ce), które ucieka z prędkością (va, ve). `wprost`: cel stoi bliżej niż przeszkoda, więc przy nim maska nie ogranicza podniesienia. */
  const _ku = new Float64Array(4);
  function obroc(nr, wprost) {
    const ca = _ku[0], va = _ku[2], ve = _ku[3], a = A[nr]; let ce = _ku[1], bl;
    if (SCIANA[nr] === 1) { const p = ca - KURS[nr], q = a - KURS[nr]; bl = p - q - TAU * (Math.floor((p + Math.PI) / TAU) - Math.floor((q + Math.PI) / TAU)); }      // w ścianie bez przejścia tyłem
    else {
      bl = ca - a; bl -= TAU * Math.floor((bl + Math.PI) / TAU);
      if (bl > Math.PI / 2 || bl < -Math.PI / 2) {      // duży obrót: strona wybrana raz, ta z mniejszą liczbą zamkniętych kierunków
        if (STRONA_OBROTU[nr] === 0) { const druga = bl > 0 ? bl - TAU : bl + TAU, z = zamkniete(nr, a, bl) - zamkniete(nr, a, druga); STRONA_OBROTU[nr] = z > 0 ? Math.sign(druga) : Math.sign(bl); }
        if (Math.sign(bl) !== STRONA_OBROTU[nr]) bl += TAU * STRONA_OBROTU[nr];
      } else STRONA_OBROTU[nr] = 0;
    }
    // Podniesienie: tyle, ile wolno w tym i w następnym kierunku. Dopóki kula nie jest na wysokości następnego, staje przed jego granicą.
    const i0 = Math.round(a / SEKTOR) | 0, i = i0 < 0 ? i0 + SEKTOROW_MASKI : i0 % SEKTOROW_MASKI, c0 = Math.round(ca / SEKTOR) | 0, celI = c0 < 0 ? c0 + SEKTOROW_MASKI : c0 % SEKTOROW_MASKI, zn = bl < 0 ? -1 : 1, przyCelu = wprost && ((i - celI + 1 + SEKTOROW_MASKI) % SEKTOROW_MASKI) < 3; let lo = -Infinity, hi = Infinity;
    if (!przyCelu && pasSektora(nr, i)) { lo = _g[0]; hi = _g[1]; }
    if (!przyCelu && celI !== i) {
      const j = (i + zn + SEKTOROW_MASKI) % SEKTOROW_MASKI;
      if (pasSektora(nr, j)) {
        const l2 = _g[0], h2 = _g[1], e = E[nr], gr = i * SEKTOR + zn * SEKTOR / 2 - a, granica = (gr - TAU * Math.floor((gr + Math.PI) / TAU)) * zn; if (l2 > hi || h2 < lo) { lo = l2; hi = h2; } else { if (l2 > lo) lo = l2; if (h2 < hi) hi = h2; }
        if (e < l2 - 1e-4 || e > h2 + 1e-4) { const stop = Math.max(0, granica - .004); if (bl * zn > stop) bl = stop * zn; }
      }
    }
    if (ce < lo) ce = lo; else if (ce > hi) ce = hi;
    GR[2] = a; W.graniceKuli(nr); if (GR[0] <= GR[1]) { if (ce < GR[0] * KAT_) ce = GR[0] * KAT_; else if (ce > GR[1] * KAT_) ce = GR[1] * KAT_; }
    _sila[0] = bl - va * dt; _sila[1] = va; _sila[2] = VA[nr]; _sila[3] = MA[nr]; _sila[4] = PA[nr]; naped(); VA[nr] = _sila[2]; { const x = a + VA[nr] * dt; A[nr] = x - TAU * Math.floor((x + Math.PI) / TAU); }
    _sila[0] = ce - E[nr] - ve * dt; _sila[1] = ve; _sila[2] = VE[nr]; _sila[3] = ME[nr]; _sila[4] = PE[nr]; naped(); VE[nr] = _sila[2]; E[nr] += VE[nr] * dt;
  }

  function naCelu(nr, CELE, p) { WE[0] = CELE[p + 1]; WE[1] = CELE[p + 2]; WE[2] = CELE[p + 3]; WE[3] = 1; return W.siega(nr); }
  /** Kula czuwającej wieży: prowadzi cel albo patroluje. */
  function krokKuli(nr, CELE, ile) {
    const czas = _t[0];
    if (INDEKS[nr] >= 0) {      // cel mógł zmienić miejsce na liście albo zniknąć
      let j = INDEKS[nr]; if (j >= ile || CELE[LICZB_CELU * j] !== CEL[nr]) { j = -1; for (let i = 0; i < ile; i++) if (CELE[LICZB_CELU * i] === CEL[nr]) { j = i; break; } }
      if (j < 0) puszcza(nr); else INDEKS[nr] = j;
    }
    if (ile > 0 && (nrKroku + nr) % CO_KROK === 0 && M(nr) !== null) wybierz(nr, CELE, ile);
    if (INDEKS[nr] >= 0) {
      const p = LICZB_CELU * INDEKS[nr], ds = CELE[p + 1] - S[nr], db = CELE[p + 2] - B[nr], dz = CELE[p + 3] - Z[nr], h2 = ds * ds + db * db + 1, h = Math.sqrt(h2), d2 = h2 + dz * dz; WE[0] = CELE[p + 1]; WE[1] = CELE[p + 2]; WE[2] = CELE[p + 3]; WE[3] = PRZED_ZASIEGIEM; const widac = W.siega(nr);
      if (widac) ZGUBIONY[nr] = -1; else if (ZGUBIONY[nr] < 0) ZGUBIONY[nr] = czas; else if (czas - ZGUBIONY[nr] > CZEKA) puszcza(nr);
      if (INDEKS[nr] >= 0) {
        const ca = Math.atan2(ds, db), ce = Math.atan2(dz, h), vs = CELE[p + 4], vb = CELE[p + 5], vz = CELE[p + 6];
        _ku[0] = ca; _ku[1] = ce; _ku[2] = widac ? (db * vs - ds * vb) / h2 : 0; _ku[3] = widac ? (h * vz - dz * (ds * vs + db * vb) / h) / d2 : 0; obroc(nr, widac);
        const r = ca - A[nr], ea = (r - TAU * Math.floor((r + Math.PI) / TAU)) * Math.cos(ce), ee = ce - E[nr]; TRYB[nr] = widac && ea * ea + ee * ee < NA_CELU * NA_CELU && naCelu(nr, CELE, p) ? 3 : 2; return;
      }
    }
    if (JEST[nr] === 0 && M(nr) !== null && ustalPatrol(nr)) NA_PATROLU[nr] = 0;      // maska właśnie gotowa: na patrol kula dojeżdża własnym napędem
    TRYB[nr] = 1; _t[1] = czas; pozaPatrolu(nr);
    if (NA_PATROLU[nr] === 1) { A[nr] = _w[0]; E[nr] = _w[1]; return; }
    const ja = _w[0], je = _w[1]; _t[1] = czas - dt; pozaPatrolu(nr); _ku[0] = ja; _ku[1] = je; { const x = ja - _w[0]; _ku[2] = (x - TAU * Math.floor((x + Math.PI) / TAU)) / dt; } _ku[3] = (je - _w[1]) / dt; obroc(nr, false);
    const r0 = ja - A[nr], ra = r0 - TAU * Math.floor((r0 + Math.PI) / TAU), re = je - E[nr]; if (JEST[nr] === 1 && ra * ra + re * re < 1e-6) { NA_PATROLU[nr] = 1; VA[nr] = VE[nr] = 0; }
  }

  /** Jeden krok gry w chwili `czas` [s]. `okoS` — miejsce oka na ringu: wieże dalej niż 60 km śpią. Cofnięcie czasu (F9) zaczyna patrol od nowa. */
  function krok(czas, CELE, ile, okoS) {
    if (!(czas >= ostatni - dt)) { for (let nr = 0; nr < n; nr++) { puszcza(nr); NA_PATROLU[nr] = 1; VA[nr] = VE[nr] = 0; TRYB[nr] = 0; spoczynek(nr, czas, _w); KAT0[nr] = KAT[nr] = A[nr] = _w[0]; POCHYL0[nr] = POCHYL[nr] = E[nr] = _w[1]; } CZUWA.fill(0); }
    ostatni = czas; _t[0] = czas; nrKroku++; const obwod = W.obwod;
    for (let w = 0; w < wieze.length; w++) {
      const T = wieze[w]; let d = T.s - okoS; d -= obwod * Math.round(d / obwod); const czuwa = d < CZUWANIE && d > -CZUWANIE, K = T.kule;
      for (let i = 0; i < K.length; i++) {
        const nr = K[i];
        if (!czuwa) {
          if (CZUWA[w] === 0 && (nrKroku + nr) % CO_KROK_SPI !== 0) { KAT0[nr] = KAT[nr]; POCHYL0[nr] = POCHYL[nr]; continue; }
          if (INDEKS[nr] >= 0) puszcza(nr); _t[1] = czas; pozaPatrolu(nr); A[nr] = _w[0]; E[nr] = _w[1]; VA[nr] = VE[nr] = 0; TRYB[nr] = 0; NA_PATROLU[nr] = JEST[nr]; KAT0[nr] = KAT[nr] = A[nr]; POCHYL0[nr] = POCHYL[nr] = E[nr]; continue;
        }
        if (CZUWA[w] === 0 && NA_PATROLU[nr] === 1) { _t[1] = czas - dt; pozaPatrolu(nr); A[nr] = KAT[nr] = _w[0]; E[nr] = POCHYL[nr] = _w[1]; }      // obudzona: poza sprzed sekundy dogania patrol
        const a0 = A[nr]; krokKuli(nr, CELE, ile);
        // po przejściu przez ±180° początek kroku dostaje ten sam obrót co koniec, żeby obraz nie mieszał przez całe koło
        let p = a0; if (A[nr] - a0 > Math.PI) p += TAU; else if (a0 - A[nr] > Math.PI) p -= TAU; KAT0[nr] = p; POCHYL0[nr] = POCHYL[nr]; KAT[nr] = A[nr]; POCHYL[nr] = E[nr];
      }
      CZUWA[w] = czuwa ? 1 : 0;
    }
  }

  /** Czoło szczeliny i kierunek wiązki kuli `nr` → wy = [s, bok, z, ds, dbok, dz]. */
  function wylot(nr, wy) { const a = KAT[nr], e = POCHYL[nr], c = Math.cos(e), x = Math.sin(a) * c, y = Math.cos(a) * c, z = Math.sin(e), r = kule[nr].R * KLIN_KULI; wy[0] = S[nr] + r * x; wy[1] = B[nr] + r * y; wy[2] = Z[nr] + r * z; wy[3] = x; wy[4] = y; wy[5] = z; return wy; }

  return { KAT, POCHYL, KAT0, POCHYL0, CEL, TRYB, krok, spoczynek, wylot };
}
