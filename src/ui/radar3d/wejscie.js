// ============================================================
// RADAR 3D KOKPITU — WEJŚCIE OBRAZU, KADR I UKŁADY (moduł czysty: bez DOM, okna i three).
//
// W szybie wieżyczki (środek dołu ekranu) rysuje obraz z `obraz.js`; `we` wypełnia mu `RadarKokpitu` (`widok.js`) z danych
// wspólnych z tarczą 2D (`radarFeed.js`, `radarTracker.js`). Obraz to:
//   rysuj(ctx, we)           — cała klatka na płótnie Canvas 2D `we.kadr.W × we.kadr.H`. Płótna nikt wcześniej nie czyści:
//                              obraz kładzie też tło (całe płótno, ścięte rogi przycina CSS płótna)
//   wskaz(x, y, promien)     → ślad pod punktem płótna (px płótna) z OSTATNIEGO rysunku albo null; kontakt, który przyjmie
//                              namiar (`we.doNamierzenia`), wygrywa z tym, którego namierzyć się nie da
//   wskazania()              → tablica { slad, x, y, r } symboli ostatniego rysunku (px płótna; x, y — środek SYMBOLU,
//                              w który celuje mysz). Tablica i rekordy są trwałe — tylko odczyt (narzędzia, testy)
//   zmianaKadru()            — nowy rozmiar płótna (pamięć podręczna obrazów do wyrzucenia)
//
// ZASADY OBRAZU:
//  - tylko Canvas 2D (`ctx`), bez WebGL / WebGPU i bez three; stałe warstwy na płótnach pomocniczych (`dysk.js`);
//  - bez alokacji w `rysuj` i `wskaz` w stanie ustalonym (przy obrocie kamery rysuje się w KAŻDEJ klatce, do 240 Hz):
//    trwałe rekordy, `Math.sqrt` zamiast `Math.hypot`, barwy z `radarColor`, symbole ze stempli `stampRadarSymbol`,
//    napisy budowane tylko przy zmianie wartości;
//  - `we` i wszystko, co z niego wisi, jest TYLKO DO ODCZYTU i trwałe (te same obiekty co klatkę) — wartości trzeba
//    przepisać, jeśli mają przeżyć klatkę; własny stan śladu trzymaj w `WeakMap` po śladzie, nie na śladzie;
//  - bez `window`, stanu gry i DOM; losowość obrazu — `fxRandomGame`; czas — `we.czas` (stoi w pauzie) i `we.dt`;
//  - napis ≥ `we.kadr.czcionka`, bez ramek i tabliczek, z ciemnym obrysem (`drawRadarText` / `stampRadarText`),
//    jasna kreska z ciemną obwódką — kokpit bywa na tle białej tarczy Słońca.
//
// UKŁADY. Świat GRY: x na wschód, y w DÓŁ mapy (północ = −y), z = wysokość w górę [j.; 1 j. = 1 m]. Radar: `zRadaru`
// daje przestrzeń radaru wokół własnego okrętu — X w prawo, Y w przód (w głąb ekranu), Z w górę, dalej w jednostkach
// świata. Obrót `we.theta` uwzględnia wybraną orientację (kamera gry / dziób w górę / północ w górę).
//
// KADR (`we.kadr`, px płótna): płótno to szyba wieżyczki — trapez ze ściętymi górnymi rogami (`szyba`: połowy szerokości u góry,
// na wysokości ścięcia i u dołu, wysokość ścięcia). `srodek` — środek dysku, `dol` — dolna krawędź, `u` — px płótna na jednostkę
// projektu dysku (`DYSK` w `rzut.js`), `dpr` — gęstość ekranu.
//
// BARWY (`we.barwy`): 'r, g, b' na rolę — gra podaje barwy frakcji okrętu, domyślne są w `BARWY_RADARU`. Znaki stron są w każdej
// frakcji te same.
// ============================================================

import { naDysk, ustawRzut } from './rzut.js';

const _r = {}, _d = { X: 0, Y: 0 };

/**
 * Szyba wieżyczki w jednostkach pasa walki (`src/gra/interfejs/pas.js`): rozmiar, połowy szerokości (góra, ścięcie, dół), wysokość
 * ścięcia od góry; `u` — jednostki pasa na jednostkę projektu dysku, `srodek` — wysokość środka dysku od góry szyby.
 */
export const SZYBA = Object.freeze({ szer: 472, wys: 186, gora: 151, zlam: 194, dol: 236, yZlamu: 43, u: 1.64, srodek: 87.2 });

/** Barwy radaru ('r, g, b'): podstawowe, zanim gra poda swoje. */
export const BARWY_RADARU = Object.freeze({
  dysk: Object.freeze(['29, 16, 19', '15, 7, 9', '10, 4, 6']), bok: '60, 24, 32', okrag: '255, 240, 230', napis: '255, 240, 230', drugi: '201, 174, 164',
  wrog: '255, 81, 69', swoj: '79, 220, 140', neutralny: '98, 178, 255', wrak: '201, 195, 181', lup: '255, 168, 60', kapsula: '236, 232, 214',
  rakietaWroga: '255, 128, 64', rakietaSwoja: '120, 220, 255', okret: '255, 240, 230', kurs: '255, 125, 31', zasieg: '255, 125, 31', cel: '255, 184, 74', misja: '255, 92, 138',
  podroz: '255, 181, 94', skan: '255, 181, 94', cialo: '201, 174, 164', slonce: '255, 206, 132', skala: '201, 160, 130', budowla: '255, 181, 94', obwodka: '8, 2, 4'
});

/** Orientacje radaru 3D (pierwsza — domyślna) i ich nazwy; domyślna się nie przedstawia. */
export const ORIENTACJE = Object.freeze(['kamera', 'head', 'north']);
export const NAPIS_ORIENTACJI = Object.freeze({ kamera: '', head: 'dziób w górę', north: 'północ w górę' });

/** Puste wejście obrazu — obiekt trwały, wypełnia go `RadarKokpitu` (`widok.js`). */
export function utworzWejscie() {
  return {
    // --- czas ---
    czas: 0,              // s — zegar śledzenia (stoi w pauzie); z niego liczą się `slad.pingT`, `slad.newT`, `slad.paintT`
    teraz: 0,             // ms — zegar strony
    dt: 0,                // s od poprzedniego rysunku (0–0,1) — wygładzanie obrazu
    // --- własny okręt (środek radaru): pozycja z chwili kroku śledzenia, kurs z tej klatki ---
    okret: { x: 0, y: 0, z: 0, kurs: 0 },
    // --- orientacja ---
    theta: 0,             // rad — obrót świat → radar (`zRadaru`); kurs własny na radarze = okret.kurs + theta
    thetaKamery: 0,       // rad — obrót, przy którym prawo ekranu gry = prawo radaru
    // --- zasięg ---
    zasieg: 20000,        // j. — rysowany teraz (płynnie między ustawieniami)
    zasiegStaly: true,    // false w czasie przejścia do nowego zasięgu
    // --- kontakty (`radarTracker.js`): slad.sx, sy, sz — pozycja symbolu w świecie gry; kind, aff, cls, name, capital,
    //     classified, continuous, no (numer T07; 0 — jeszcze nieustalony), dist, locked, selected, objective, pingT, newT… ---
    slady: [],
    zestrzelone: [],      // { x, y, t, aff, no, capital, kind } — miejsca zniszczonych (gasną po `tune.killFade` s)
    tune: null,           // `RADAR_TUNE` — progi wspólne z tarczą 2D
    fala: null,           // skan X: { active, t0, x, y, r, prevR, max, speed, fade } — r rośnie; `czoloFali` daje r i alfę
    // --- wyróżnione (namierzony: `slad.locked`) ---
    celeFabuly: [],       // { slad (albo null), etykieta, x, y, z } — cele misji, także poza zasięgiem
    podroz: null,         // { x, y, label } — punkt trwającej podróży albo null
    zasiegBroni: 0,       // j. — zasięg broni w ręce (przerywany okrąg, gdy mieści się na dysku); 0 — bez okręgu
    barwy: BARWY_RADARU,
    /** Rysunek znaku okrętu z gry — ten sam, co w świecie: (ctx, strona, x, y, r, u, wypełnienie 0…1); null — symbol tarczy 2D. */
    znak: null,
    // --- podkład (świat gry, j.) ---
    teren: { kule: [], pierscienie: [], pasy: [] },   // `src/gra/interfejs/terenRadaru.js`:
    //   kule        { id, nazwa, rodzaj: 'slonce' | 'planeta', x, y, r } — środek na z = 0
    //   pierscienie { id, nazwa, x, y, rWew, rZew, kanal: { r, pol } | null } — ring wokół planety (kanał lotu: oś i połowa)
    //   pasy        { id, nazwa, x, y, rWew, rZew } — pas asteroid wokół Słońca
    // --- mysz i kadr ---
    kursor: null,         // { x, y } px płótna albo null (kursor poza radarem)
    doNamierzenia: (slad) => slad.kind !== 'missile',   // czy klik w ten kontakt da namiar; gra podstawia zasadę klawisza T
    kadr: { W: 0, H: 0, u: 1, dpr: 1, czcionka: 10, srodek: { x: 0, y: 0 }, szyba: { gora: 0, zlam: 0, dol: 0, y: 0 }, dol: 0, mierz: null }
  };
}

/** Kadr dla płótna W × H px przy gęstości ekranu `dpr` (czcionka ≥ 10 px CSS). `mierz(tekst)` — szerokość napisu [px], gdy jest płótno. */
export function ustawKadr(kadr, W, H, dpr = 1) {
  const k = W / SZYBA.szer;
  kadr.W = W;
  kadr.H = H;
  kadr.u = SZYBA.u * k;
  kadr.dpr = dpr;
  kadr.czcionka = Math.max(10 * dpr, 14 * k);
  kadr.srodek.x = W / 2;
  kadr.srodek.y = SZYBA.srodek * k;
  kadr.szyba.gora = SZYBA.gora * k; kadr.szyba.zlam = SZYBA.zlam * k; kadr.szyba.dol = SZYBA.dol * k; kadr.szyba.y = SZYBA.yZlamu * k;
  kadr.dol = H;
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

/** Odwrotność rysunku: piksel płótna → punkt świata gry na wysokości własnego okrętu (out.x, out.y) albo null poza dyskiem. */
export function zPunktu(we, px, py, out) {
  if (!naDysk(ustawRzut(we.kadr, _r), px, py, _d) || _d.X * _d.X + _d.Y * _d.Y > 1) return null;
  const c = Math.cos(we.theta), s = Math.sin(we.theta), X = _d.X * we.zasieg, W = -_d.Y * we.zasieg;
  out.x = we.okret.x + X * c + W * s; out.y = we.okret.y - X * s + W * c;
  return out;
}

/** Orientacja radaru: obrót świat → radar dla kierunku „w prawo” kamery gry w scenie (`t.cam.prawo`: X wschód, Y północ). */
export function thetaKamery(prawo) {
  const x = prawo[0], y = prawo[1];
  return x * x + y * y > 1e-9 ? Math.atan2(y, x) : 0;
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
