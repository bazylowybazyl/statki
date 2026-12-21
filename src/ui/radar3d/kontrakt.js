// ============================================================
// RADAR 3D KOKPITU — KONTRAKT WARIANTU (moduł czysty: bez DOM, okna i three).
//
// W kopule kokpitu (środek dołu ekranu) rysuje jeden z wariantów obrazu — `a/` („dysk z nóżkami”), `b/` (drugi pomysł)
// albo dawna tarcza 2D (`src/ui/radar/radarDisplay.js`). Wybiera przełącznik w grze „Radar kokpitu” (F2,
// `src/gra/interfejs/radar3d.js`). Zbieranie danych (`radarFeed.js`) i śledzenie (`radarTracker.js`) są wspólne: wariant
// wymienia TYLKO obraz i wskazywanie kontaktu, a wszystkie warianty dostają to samo wejście `we`.
//
// WARIANT = fabryka `() => obraz`, a obraz to:
//   nazwa                    — krótki napis (narzędzia)
//   rysuj(ctx, we)           — cała klatka na płótnie Canvas 2D `we.kadr.W × we.kadr.H`. Płótna nikt wcześniej nie czyści:
//                              wariant kładzie też tło (całe płótno, przezroczyste rogi przycina CSS kopuły)
//   wskaz(x, y, promien)     → ślad pod punktem płótna (px płótna) z OSTATNIEGO rysunku albo null
//   wskazania()              → tablica { slad, x, y, r } symboli ostatniego rysunku (px płótna; x, y — środek SYMBOLU,
//                              w który celuje mysz). Tablica i rekordy są trwałe — tylko odczyt (narzędzia, testy)
//   zmianaKadru?.()          — nowy rozmiar płótna (pamięć podręczna obrazów do wyrzucenia); opcjonalne
//   zPochyleniem?: true      — obraz zależy od `we.pochylenieKamery`: samo pochylenie kamery też przerysowuje radar
//
// ZASADY WARIANTU:
//  - tylko Canvas 2D (`ctx`), bez WebGL / WebGPU, bez three; obrazy pomocnicze przez `nowePlotno` (w Node daje null —
//    wariant rysuje wtedy wprost);
//  - bez alokacji w `rysuj` i `wskaz` w stanie ustalonym (przy obrocie kamery rysuje się w KAŻDEJ klatce, do 240 Hz):
//    trwałe rekordy, `Math.sqrt` zamiast `Math.hypot`, barwy z `radarColor`, symbole ze stempli `stampRadarSymbol`,
//    napisy budowane tylko przy zmianie wartości;
//  - `we` i wszystko, co z niego wisi, jest TYLKO DO ODCZYTU i trwałe (te same obiekty co klatkę) — wartości trzeba
//    przepisać, jeśli mają przeżyć klatkę; własny stan śladu trzymaj w `WeakMap` / `Map` po śladzie albo we własnej puli,
//    nie na śladzie;
//  - bez `window`, stanu gry i DOM; losowość obrazu — `fxRandomGame`; czas — `we.czas` (stoi w pauzie) i `we.dt`;
//  - napis ≥ `we.kadr.czcionka`, bez ramek i tabliczek, z ciemnym obrysem (`drawRadarText` / `stampRadarText`),
//    jasna kreska z ciemną obwódką — kokpit bywa na tle białej tarczy Słońca.
//
// UKŁADY. Świat GRY: x na wschód, y w DÓŁ mapy (północ = −y), z = wysokość w górę [j.; 1 j. = 1 m]. Radar: `zRadaru`
// daje przestrzeń radaru wokół własnego okrętu — X w prawo, Y w przód (w głąb ekranu), Z w górę, dalej w jednostkach
// świata. Obrót `we.theta` uwzględnia wybraną orientację (kamera gry / dziób w górę / północ w górę).
//
// KADR (`we.kadr`, px płótna): płótno to kopuła bez rogów — koło `kolo` { x, y, r }, przycięte od dołu na `dol` (= H).
// U góry, do `gora`, na środku leżą napisy kokpitu (WRÓG n · zasięg · orientacja): tam obraz może iść, ale nie to, co ma
// być czytelne. `u` — px płótna na jednostkę projektu kokpitu (szerokość kopuły = 236 u), `dpr` — gęstość ekranu.
// ============================================================

/** Rozmiar płótna radaru 3D w jednostkach projektu kokpitu: szerokość, wysokość, koło kopuły, pas napisów u góry. */
export const KADR_KOPULY = Object.freeze({ szer: 236, wys: 130, r: 118, gora: 29 });

/** Orientacje radaru 3D i napisy przycisku kokpitu. */
export const ORIENTACJE = Object.freeze(['kamera', 'head', 'north']);
export const NAPIS_ORIENTACJI = Object.freeze({ kamera: 'KAMERA', head: 'H-UP', north: 'N-UP' });

/** Puste wejście wariantu — obiekt trwały, wypełnia go `RadarKokpitu` (`widok.js`). */
export function utworzWejscie() {
  return {
    // --- czas ---
    czas: 0,              // s — zegar śledzenia (stoi w pauzie); z niego liczą się `slad.pingT`, `slad.newT`, `slad.paintT`
    teraz: 0,             // ms — zegar strony
    dt: 0,                // s od poprzedniego rysunku (0–0,1) — wygładzanie obrazu
    pauza: false,
    // --- własny okręt (środek radaru): pozycja z chwili kroku śledzenia, kurs z tej klatki ---
    okret: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, kurs: 0, dlugosc: 0, szerokosc: 0 },
    // --- orientacja ---
    theta: 0,             // rad — obrót świat → radar (`zRadaru`); kurs własny na radarze = okret.kurs + theta
    thetaKamery: 0,       // rad — obrót, przy którym prawo ekranu gry = prawo radaru
    pochylenieKamery: 0.698,   // rad od pionu — 0: kamera gry patrzy prosto w dół, 40°: poza zablokowana, π/2: poziomo
    orientacja: 'kamera', // 'kamera' (domyślnie) | 'head' (dziób w górę) | 'north' (północ w górę)
    // --- zasięg ---
    zasieg: 20000,        // j. — rysowany teraz (płynnie między ustawieniami)
    zasiegCel: 20000,     // j. — wybrany (kółko nad radarem, przycisk)
    zasiegStaly: true,    // zasieg === zasiegCel
    // --- kontakty (`radarTracker.js`): slad.sx, sy, sz — pozycja symbolu w świecie gry; kind, aff, cls, name, capital,
    //     classified, continuous, no (numer T07; 0 — jeszcze nieustalony), dist, locked, selected, objective, pingT, newT… ---
    slady: [],
    zestrzelone: [],      // { x, y, t, aff, no, capital, kind } — miejsca zniszczonych (gasną po `tune.killFade` s)
    liczniki: null,       // { hostile, friendly, neutral, missiles, total } w zasięgu
    tune: null,           // `RADAR_TUNE` — progi wspólne z tarczą 2D
    fala: null,           // skan X: { active, t0, x, y, r, prevR, max, speed, fade } — r rośnie; `czoloFali` daje r i alfę
    falaZ: 0,             // j. — wysokość, z której wyszła fala
    // --- wyróżnione ---
    cel: null,            // ślad namierzony (T / Tab / klik) albo null
    celeFabuly: [],       // { encja, slad (albo null), etykieta, x, y, z } — cele misji, także poza zasięgiem
    podroz: null,         // { x, y, label } — punkt trwającej podróży albo null
    // --- podkład (świat gry, j.) ---
    teren: { kule: [], pierscienie: [], pasy: [] },   // `src/gra/interfejs/terenRadaru.js`:
    //   kule        { id, nazwa, rodzaj: 'slonce' | 'planeta', x, y, r } — środek na z = 0
    //   pierscienie { id, nazwa, x, y, rWew, rZew, kanal: { r, pol } | null } — ring wokół planety (kanał lotu: oś i połowa)
    //   pasy        { id, nazwa, x, y, rWew, rZew } — pas asteroid wokół Słońca
    // --- mysz i kadr ---
    kursor: null,         // { x, y } px płótna albo null (kursor poza radarem)
    kadr: { W: 0, H: 0, u: 1, dpr: 1, czcionka: 10, kolo: { x: 0, y: 0, r: 0 }, dol: 0, gora: 0 }
  };
}

/** Kadr kopuły dla płótna W × H px przy gęstości ekranu `dpr` (czcionka ≥ 10 px CSS — zasada kokpitu). */
export function ustawKadr(kadr, W, H, dpr = 1) {
  const u = W / KADR_KOPULY.szer;
  kadr.W = W;
  kadr.H = H;
  kadr.u = u;
  kadr.dpr = dpr;
  kadr.czcionka = Math.max(10 * dpr, 8.6 * u);
  kadr.kolo.x = W / 2;
  kadr.kolo.y = KADR_KOPULY.r * u;
  kadr.kolo.r = KADR_KOPULY.r * u;
  kadr.dol = H;
  kadr.gora = KADR_KOPULY.gora * u;
  return kadr;
}

/**
 * Przesunięcie w świecie gry (dx, dy, dz względem własnego okrętu) → przestrzeń radaru: out.X w prawo, out.Y w przód
 * (w głąb ekranu), out.Z w górę [j.]. `c`, `s` — cosinus i sinus `we.theta` (raz na klatkę u wołającego).
 */
export function zRadaru(dx, dy, dz, c, s, out) {
  out.X = dx * c - dy * s;
  out.Y = -(dx * s + dy * c);
  out.Z = dz;
  return out;
}

/** Odwrotność `zRadaru` w płaszczyźnie: przestrzeń radaru → przesunięcie w świecie gry (out.x, out.y). */
export function doSwiata(X, Y, c, s, out) {
  out.x = X * c - Y * s;
  out.y = -X * s - Y * c;
  return out;
}

/** Orientacja radaru: obrót świat → radar dla kierunku „w prawo” kamery gry w scenie (`t.cam.prawo`: X wschód, Y północ). */
export function thetaKamery(prawo) {
  const x = prawo[0], y = prawo[1];
  return x * x + y * y > 1e-9 ? Math.atan2(y, x) : 0;
}

/** Pochylenie kamery gry [rad od pionu] z kierunku patrzenia w scenie (`t.cam.przod`, Z w górę). */
export function pochylenieKamery(przod) {
  const c = -przod[2];
  return Math.acos(c > 1 ? 1 : c < -1 ? -1 : c);
}

/** Fala skanu X w tej chwili: out.r [j.] i out.alfa (0 — nie ma czego rysować). */
export function czoloFali(fala, out) {
  if (!fala || !fala.active) { out.r = 0; out.alfa = 0; return out; }
  out.r = Math.min(fala.r, fala.max);
  out.alfa = fala.r > fala.max ? Math.max(0, 1 - fala.fade / 0.45) : 1;
  return out;
}

/** Błysk kontaktu po dotarciu fali skanu: 1 w chwili dotarcia → 0 po `czas` s. */
export function blyskSkanu(slad, czasTeraz, czas = 0.7) {
  const wiek = czasTeraz - slad.pingT;
  return wiek >= 0 && wiek < czas ? 1 - wiek / czas : 0;
}

/** Ślad ustalony (ma numer albo jest śledzony stale)? Nieustalony rysuje się kwadratem pozyskiwania (kształt 'acq'). */
export const ustalony = (slad) => slad.no > 0 || slad.continuous;

/** Małe płótno pomocnicze (pamięć podręczna obrazu); w Node null — wariant rysuje wtedy wprost na `ctx`. */
export function nowePlotno(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Czy obiekt spełnia kontrakt wariantu? Zwraca listę braków ([] — w porządku). */
export function brakiWariantu(obraz) {
  const b = [];
  if (!obraz || typeof obraz !== 'object') return ['brak obiektu'];
  if (typeof obraz.nazwa !== 'string' || !obraz.nazwa) b.push('nazwa');
  for (const m of ['rysuj', 'wskaz', 'wskazania']) if (typeof obraz[m] !== 'function') b.push(`${m}()`);
  if (obraz.zmianaKadru !== undefined && typeof obraz.zmianaKadru !== 'function') b.push('zmianaKadru');
  if (obraz.zPochyleniem !== undefined && typeof obraz.zPochyleniem !== 'boolean') b.push('zPochyleniem');
  return b;
}
