// Generator statków 3D — fizyka okrętu: warstwa „CIAŁO OKRĘTU” (bez three, bez DOM; działa w przeglądarce i w Node).
//
// Okręt 3D liczy się płasko jak kadłub w grze: PRAWDZIWE `HullBodies` (`src/game/hullBodies.js`, silnik belek
// `src/game/destructorBeams3D.js`) na siatce z maski rzutu brył (`fizyka/siatka.js` — wariant „Am” próby fizyki).
// Ta warstwa tylko woła silnik tymi samymi wywołaniami co gra (sweep → impact z kraterem na miarę rany, rakieta przez
// `rocketCraterHit`, rzaz Hexlance'a `cutSegment` z pędem, krok jak `physicsStep`: gra całkuje encje, potem
// `HullBodies.step`) i oddaje STAN KOMÓREK do obrazu: która komórka żyje, do którego ciała należy (okręt albo wrak nr k),
// pozy ciał i wgniecenia. Obraz 3D (szkielet, systemy, płyty) jest przypięty do komórek (`fizyka/przypiecie.js`).
//
// API:
//   const c = utworzCialoOkretu({ x, y, kat })   // poza okrętu w świecie dema (X, Y; kat — rad, przeciwnie do zegara od +X)
//   c.traf(X, Y, bron, { kierunek: [dx, dy], sonda })  // trafienie w punkt świata; bron: 'yamato' | 'armata' | 'torpeda' |
//                                                //   'supernova' | id z MASTER_WEAPONS; kierunek lotu (domyślnie ku środkowi okrętu);
//                                                //   sonda — droga sondy przed punktem [j.] (domyślnie 600)
//   c.tnij(X0, Y0, X1, Y1, { polSzer: 35, ped: true })   // rzaz jak Hexlance (pas ± polSzer, z pędem)
//   c.krok(dt = 1/60)                            // krok fizyki 60 Hz (gra: PHYS_HZ) — tylko to ciało
//   krokCial([c1, c2], dt)                       // krok WSPÓLNY kilku okrętów (jeden HullBodies.step: styki i zgniot
//                                                //   ciało × ciało — taran); okręty sceny kroczą zawsze razem
//   c.stan()                                     // StanCiala (niżej) — te same tablice przy każdym wołaniu, bez alokacji
//   c.siatka, c.szablon                          // układ komórek i komórki nietkniętego kadłuba
//
// StanCiala (pola stałe; tablice typowane wypełniane w miejscu):
//   nx, ny, cs, X0, Y0      siatka w układzie OKRĘTU (siatka.js): komórka k = ix + iy·nx obejmuje
//                           x ∈ [X0 + ix·cs, +cs), y ∈ [Y0 + iy·cs, +cs)
//   skala                   wielkość okrętu (1 = pancernik); układ okrętu ciała jest w j. świata (= skala × model)
//   cialo   Int16Array(nx·ny)   −2 = poza szablonem (tu nigdy nie było węzła), −1 = martwa (zniszczona, odłamek, okruch
//                           rozpadu), 0 = okręt, k ≥ 1 = wrak nr k (numer stały przez życie wraku; numery po kolei powstania)
//   przesun Float32Array(nx·ny·2)   wgniecenie węzła komórki (x, y) w osiach OKRĘTU (węzeł − spoczynek), 0 dla martwych
//   ciala   [{ nr, zywe, wrak, c, s, tx, ty, x, y, kat, vx, vy, w }]   ciało nr = indeks tablicy (0 = okręt);
//           punkt okrętu (px, py, pz) ciała leży w świecie w (c·px − s·py + tx, s·px + c·py + ty, pz);
//           x, y, kat — kotwica encji gry w świecie dema, vx, vy [j/s], w [rad/s] (świat dema, przeciwnie do zegara);
//           zywe — żywe węzły (0 = ciało przestało istnieć)
//   liczbaCial              ile pozycji `ciala` jest ważnych
//   wersja                  rośnie, gdy zmieni się `cialo` (obraz przebudowuje przypisanie tylko wtedy)
//   krok                    licznik kroków
//   czas                    czas symulacji [s] = krok / 60 (zegar obrazu odłamków)
//   SMIERĆ KOMÓRKI (żywe zniszczenia — obraz rozrywa komórkę na kawałki zamiast ją chować):
//   smierc  Float32Array(nx·ny·4)   (czas śmierci [s], vx, vy, vz) — prędkość ŚWIATA dema ginącego węzła (silnik:
//                           prędkość ciała + ω × r + odrzut węzła; trafienie dokłada pęd broni — `impulsBroni`);
//                           czas −1e4 = komórka nigdy nie zginęła
//   smiercPoza Float32Array(nx·ny·4)  (c, s, tx, ty) — poza ciała-właściciela w chwili śmierci (punkt okrętu → świat)
//   przesunOst Float32Array(nx·ny·2)  ostatnie wgniecenie żywej komórki (martwa trzyma wartość sprzed śmierci)
//   noweSmierci, liczbaNowych   komórki zabite od poprzedniego `stan()` (lista bez alokacji)
//   ZŁOM (`fizyka/zlom.js` — co zostaje po zabitej komórce):
//   przyczyna Uint8Array(nx·ny)   0 — żyje / nigdy nie zginęła, 1 — ZGNIOT (śmierć w kroku fizyki przy styku ciał w
//                           ostatnich `STYK_PAMIEC` krokach), 2 — BROŃ (śmierć w `traf` / `tnij`), 3 — ROZDARCIE (śmierć w kroku
//                           bez styku: okruch rozpadu, zerwanie po trafieniu)
//   kop     Float32Array(nx·ny·3)  prędkość ginącego węzła WZGLĘDEM ruchu sztywnego ciała (świat dema; zgniot: kierunek
//                           wciskania), 0 bez zapisu haka
//   ped     Float32Array(nx·ny·3)  pęd broni dołożony komórce (`impulsBroni`; obraz), 0 poza trafieniem
//   wlasciciel Int16Array(nx·ny)   ciało komórki w chwili śmierci (−1 — żyje albo nigdy nie żyła)
//   odlam   Uint8Array(nx·ny)   1 — komórka zginęła jako DROBNICA ROZPADU (wyspa mniejsza niż próg odłamu silnika
//                           `splitMinNodes`; małe odłamy — `fizyka/styk.js`, `ustawMaleOdlamy`), prędkość z haka = ruch odłamu
//   GŁADKI OBRAZ (`fizyka/gladko.js`): cialaPrzed, cialaPrzed2 — pozy ciał (jak `ciala`) z końca kroków N−1 i N−2
//   (zapis przed każdym krokiem; nowy wrak dziedziczy historię rodzica); czasPrzed — czas pozy N−1 [s]. Z
//   `cialo.gladko = true` śmierć komórki dostaje czas t_{N−1} − 1/120 i pozę ½ (P_{N−1} + P_{N−2}) właściciela (zegar
//   obrazu strony); bez — czas `czas` i pozę z końca kroku (jak dawniej). Wspólne jądro obrazu (`cialo.gladkoSpline = true`,
//   `gladko.js`, tryb `spline`): czas t_{N−1} − 1/60 i poza ¼ P_{N−1} + ½ P_{N−2} + ¼ P_{N−3} (`cialaPrzed3`).
//   rodzicHistorii — [nr ciała] → nr ciała, od którego wrak dostał historię pozy (−1 — bez historii): filtr wgnieceń
//   (`HistoriaWgniecen`, tryb `spline`) trzyma komórkę, która przeszła do takiego wraku.
//   STOPNIE ZNISZCZENIA (`utworzCialoOkretu({ rany: true })`, `fizyka/rany.js`; bez opcji — dotychczasowy krater na wylot
//   co do bitu): pola `tablicaRan` (rana, stopien, tStopnia, zerwanie, zerwaniePoza, ranaPoza, ranaV, noweRany,
//   ranyStare, liczbaNowychRan, wersjaRan). `traf` broni z kraterem dokłada komórkom w promieniu krateru głębokość z
//   profilu broni; ginie (krater rdzenia `HullBodies.impact` z mniejszym promieniem + pojedyncze komórki tym samym API)
//   tylko komórka, której głębokość doszła do stopnia 3. KAŻDE takie trafienie (także bez zabitej komórki) daje
//   kadłubowi pęd i wgniecenie: uderzenie bez krateru silnika (`HullBodies.impact` z `noCrater`, wgniecenie do
//   `WGNIECENIE_RANY` komórki) po kraterach. Wynik `traf` ma wtedy `stopnie` [n1, n2, n3] — komórki zasięgu
//   tego trafienia w stopniu 1 i 2 (żywe) i zabite tym trafieniem — oraz `promien` (R krateru broni).
import { HullBodies, hullSpriteRotation } from '../../../src/game/hullBodies.js';
import { computeStoreInertia } from '../../../src/game/beamBody3D.js';
import { craterOptsFor, rocketCraterHit, rocketHullContact } from '../../../src/game/hullCraters.js';
import { CZAS_BEZ_RANY, glebokoscTrafienia, profilRany, stopienZGlebokosci, tablicaRan, zasiegRany } from './rany.js';
import { MASTER_WEAPONS } from '../../../src/data/weapons.js';
import { masyPancernika, wRzucieMasy } from '../gen/forma/masy.js';
import { normalizujSpec } from '../gen/kontrakt.js';
import { KOMORKA_PX, OBRYS_ZDERZEN, maskaRzutu, oknoMaski, obrysZderzen, ukladSiatki } from './siatka.js';
import { POL_KROKU, OPOZNIENIE_SPLINE, kopiujPoze, mieszajPoze, pozaStartuObrazu, rekordPozy } from './gladko.js';

/** Bronie z wyników próby fizyki (`.tmp/statki-3d/fizyka/siatka/proba.mjs`). */
export const BRONIE = Object.freeze({
  yamato: 'special_yamato_cannon',   // krater 60 j. (wzorzec stempla)
  armata: 'armata_mk1',              // ciężkie działo, krater 24,7 j.
  torpeda: 'aerial_torpedo',         // rocketCraterHit, krater 18,9 j.
  supernova: 'supernova_missile',    // rocketCraterHit, krater 36 j.
});
/** Rzaz Hexlance'a w grze (`src/game/superweapon.js`: cutSegment(…, 35, { push: true })). */
export const HEXLANCE = Object.freeze({ polSzer: 35, ped: true });
/** Masa gry pancernika (SHIPS.battleship.stats.mass) i profil pancerza (src/data/hullArmor.js: 3). */
export const MASA_GRY = 50000;
export const PROFIL = 'terran_battleship';
/** Droga sondy pocisku przed punktem i za nim [j.] (jak próba fizyki). */
const SONDA_PRZED = 600, SONDA_ZA = 80;

/**
 * Beczki silników MAIN pancernika w rzucie z góry (j. okrętu, prostokąty x0, x1, y0, y1 — lewa burta; prawa = lustro):
 * pudła XY obiektu `systemy__silniki-dzialo-kopuly` modelu GLB z Blendera (`.tmp/blender/pancernik-tn/eksport/`,
 * pomiar `.tmp/statki-3d/taran/silniki.mjs`). Bryły generatora ich nie mają — bez nich silniki nie miały komórek.
 */
export const SILNIKI_RZUT = Object.freeze([
  Object.freeze([-288.4, -214, 91.5, 140.5]),
  Object.freeze([-310.4, -234, 36.5, 87.5]),
]);
const wSilniku = (x, y) => {
  const ay = y < 0 ? -y : y;
  for (const r of SILNIKI_RZUT) if (x >= r[0] && x <= r[1] && ay >= r[2] && ay <= r[3]) return true;
  return false;
};
const _maskiPancernika = new Map();
let _masyPancernika = null;
/**
 * Maska ZDERZEŃ pancernika TN w skali `skala` (raz na skalę i proces): rzut 62 brył (rowy to też bryły) i beczek
 * silników (`SILNIKI_RZUT`) domknięty i
 * poszerzony o okap (`OBRYS_ZDERZEN`, promienie × skala), w oknie `oknoMaski(skala)` — 1 px = 1 j. świata.
 */
export function maskaPancernika(skala = 1) {
  const k = skala > 0 ? skala : 1;
  if (_maskiPancernika.has(k)) return _maskiPancernika.get(k);
  if (!_masyPancernika) _masyPancernika = masyPancernika(normalizujSpec()).masy;
  const masy = _masyPancernika;
  const wRzucie = (x, y) => { if (wSilniku(x, y)) return true; for (const m of masy) if (wRzucieMasy(m, x, y)) return true; return false; };
  const maska = obrysZderzen(maskaRzutu(wRzucie, oknoMaski(k), k), OBRYS_ZDERZEN.domkniecie * k, OBRYS_ZDERZEN.okap * k);
  _maskiPancernika.set(k, maska);
  return maska;
}
const _maskiPancernikaOkna = new Map();
/**
 * Maska zderzeń pancernika TN w skali 1 w PODANYM oknie (1 px = 1 j.; scena `frachtowiec` — wspólne okno dwóch okrętów,
 * `fizyka/maskaModelu.js`, `oknoWspolne`): ten sam rzut, domknięcie i okap co `maskaPancernika(1)`. Okno o liniach
 * siatki w miejscach okna pancernika daje te same komórki (próbkowanie komórki czyta tylko jej piksele).
 */
export function maskaPancernikaWOknie(okno) {
  const klucz = `${okno.x0},${okno.yGora},${okno.szer},${okno.wys}`;
  if (_maskiPancernikaOkna.has(klucz)) return _maskiPancernikaOkna.get(klucz);
  if (!_masyPancernika) _masyPancernika = masyPancernika(normalizujSpec()).masy;
  const masy = _masyPancernika;
  const wRzucie = (x, y) => { if (wSilniku(x, y)) return true; for (const m of masy) if (wRzucieMasy(m, x, y)) return true; return false; };
  const maska = obrysZderzen(maskaRzutu(wRzucie, okno, 1), OBRYS_ZDERZEN.domkniecie, OBRYS_ZDERZEN.okap);
  _maskiPancernikaOkna.set(klucz, maska);
  return maska;
}

// Wraki rozpadu przychodzą przez JEDEN hak silnika (HullBodies.onWreckSpawned) — rozdzielane po encji-rodzicu.
const _wlasciciel = new WeakMap();      // encja (okręt, wrak) → instancja
let _hakPoprzedni = null, _hakNasz = null;
function podepnijHak() {
  if (_hakNasz && HullBodies.onWreckSpawned === _hakNasz) return;
  _hakPoprzedni = HullBodies.onWreckSpawned;
  _hakNasz = (wrak, rodzic, cialoRodzica) => {
    const c = rodzic ? _wlasciciel.get(rodzic) : null;
    if (c) c._nowyWrak(wrak, rodzic);
    else if (typeof _hakPoprzedni === 'function') _hakPoprzedni(wrak, rodzic, cialoRodzica);
  };
  HullBodies.onWreckSpawned = _hakNasz;
}

// Śmierć węzła: hak silnika `onNodeDebris` (body, i, świat, prędkość) — opakowany RAZ (oryginał gry woła się dalej), żeby
// obraz wiedział, z jaką prędkością odleciał metal komórki. Węzeł → instancja przez encję ciała (`_wlasciciel`).
let _hakSmierci = null;
// DROBNICA ROZPADU (małe odłamy — `fizyka/styk.js`, `ustawMaleOdlamy`): silnik zwiększa licznik `perf.splitDestroyedSmall`
// o liczność wyspy TUŻ PRZED zniszczeniem jej węzłów (`processSplits`) — licznik dostaje akcesor, a tyle następnych
// śmierci węzłów to komórki tej wyspy. Wyspa co najmniej tak duża jak najmniejszy odłam GRY (`_splitMinNodesGry` —
// próg sprzed podniesienia, zwykle 4) byłaby bez podniesionego progu wrakiem: jej komórki to ODŁAM (`StanCiala.odlam`);
// mniejsze (okruchy, pojedyncze węzły zgniotu — zgniot zabija węzły przez zerwane belki i rozpad wysp) — jak dotąd.
// Sam odczyt: przebieg silnika bez zmian.
let _odlamZostalo = 0, _odlamTak = false, _wOdlamie = false;
function podepnijLicznikOdlamow(D) {
  const perf = D && D.perf;
  if (!perf) return;
  const d = Object.getOwnPropertyDescriptor(perf, 'splitDestroyedSmall');
  if (!d || d.get) return;
  let v = Number(d.value) || 0;
  Object.defineProperty(perf, 'splitDestroyedSmall', {
    configurable: true, enumerable: true,
    get() { return v; },
    set(n) {
      const d = n - v;
      v = n;
      const prog = Number(D.config && D.config._splitMinNodesGry) || 4;
      _odlamZostalo = d > 0 ? d : 0; _odlamTak = d >= prog;
    },
  });
}
function podepnijHakSmierci() {
  const D = HullBodies.engine;
  podepnijLicznikOdlamow(D);
  if (!D || (_hakSmierci && D.onNodeDebris === _hakSmierci)) return;
  const oryginal = D.onNodeDebris;
  _hakSmierci = function hakSmierciKomorki(body, i, wx, wy, wz, vx, vy, vz) {
    const e = body && body.hull ? body.hull.entity : null;
    const c = e ? _wlasciciel.get(e) : null;
    _wOdlamie = _odlamZostalo > 0 && _odlamTak;
    if (_odlamZostalo > 0) _odlamZostalo--;
    if (c) c._smiercWezla(body, i, vx, vy, vz, wx, wy, wz);
    _wOdlamie = false;
    if (typeof oryginal === 'function') return oryginal.call(this, body, i, wx, wy, wz, vx, vy, vz);
    return undefined;
  };
  D.onNodeDebris = _hakSmierci;
}

/**
 * Inne ciała dema (bryła 3D pionowego okrętu — `fizyka/bryla.js`) przez te same haki silnika: encja → instancja z
 * metodami `_nowyWrak(wrak)` (hak wraków) i `_smiercWezla(body, i, vx, vy, vz)` (hak śmierci węzła).
 */
export function zarejestrujWlasciciela(encja, instancja) {
  HullBodies.init();
  podepnijHak();
  podepnijHakSmierci();
  _wlasciciel.set(encja, instancja);
}

/** Hasz komórki → [0, 1) (bez Math.random — rozrzut kawałków powtarzalny). */
function hasz(k, s) {
  let h = (k * 374761393 + s * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Pęd broni dla komórek zabitych trafieniem (świat dema, j/s) — obraz kawałków; fizyki nie zmienia.
 *  - ciężki pocisk (kinetyczny): metal idzie WZDŁUŻ toru (przebicie), trochę na boki od krateru, mało w górę;
 *  - torpeda / rakieta (wybuch): promieniście od środka krateru, mocno w górę, część wstecz ku strzelcowi;
 *  - cięcie: na boki od linii rzazu (brzegi rozchodzą się), wzdłuż toru pęd daje już silnik (`push`).
 * `rodzaj`: 'pocisk' | 'wybuch' | 'ciecie'; (X, Y) — punkt trafienia / punkt na linii, (dx, dy) — kierunek toru.
 */
export function impulsBroni(rodzaj, X, Y, dx, dy, cx, cy, k, out) {
  let rx = cx - X, ry = cy - Y;
  const r = Math.sqrt(rx * rx + ry * ry) || 1;
  rx /= r; ry /= r;
  const h1 = hasz(k, 11), h2 = hasz(k, 23), h3 = hasz(k, 37);
  if (rodzaj === 'wybuch') {
    const v = 140 + 220 * h1;
    out[0] = rx * v - dx * 50 * h2; out[1] = ry * v - dy * 50 * h2;
    out[2] = 60 + 170 * h3;
  } else if (rodzaj === 'ciecie') {
    // normalna do linii rzazu po stronie komórki
    let nx = -dy, ny = dx;
    if ((cx - X) * nx + (cy - Y) * ny < 0) { nx = -nx; ny = -ny; }
    const v = 50 + 110 * h1;
    out[0] = nx * v + dx * 60 * (h2 - 0.3); out[1] = ny * v + dy * 60 * (h2 - 0.3);
    out[2] = 15 + 60 * h3;
  } else {
    const v = 120 + 200 * h1, b = 40 + 70 * h2;
    out[0] = dx * v + rx * b; out[1] = dy * v + ry * b;
    out[2] = -20 + 70 * h3;
  }
  return out;
}

/** Ile kroków po ostatnim styku ciał śmierć komórki w kroku liczy się jako ZGNIOT (dalej — rozdarcie). */
export const STYK_PAMIEC = 30;
/** Przyczyny śmierci komórki (`StanCiala.przyczyna`). */
export const PRZYCZYNA = Object.freeze({ BRAK: 0, ZGNIOT: 1, BRON: 2, ROZDARCIE: 3 });

const _sonda = { t: 0, x: 0, y: 0 };
const _vel = { x: 0, y: 0 };
const _ciec = { push: true };
const _imp = [0, 0, 0];
const _sr = [0, 0];
const CZAS_NIGDY = -1e4;
// stopnie zniszczenia: opcje kraterów rdzenia i pojedynczych komórek (własne obiekty — `craterOptsFor` oddaje wspólny)
const _optsRdzen = { craterRadius: 0, radius: 0 };
const _optsKom = { craterRadius: 0, radius: 1 };
// Pęd i wgniecenie trafienia ze stopniami (uderzenie bez krateru, `HullBodies.impact` z `noCrater`): `dent` — mnożnik
// głębokości wgniecenia silnika (pełne w środku = impactPush · min(3, obrażenia / 200) · komórka: armata ~10 j.,
// torpeda i yamato ~40 j.), liczony na trafienie z `WGNIECENIE_RANY`; pęd silnika bez zmian (obrażenia × noCraterPushPerDamage).
const _optsPed = { noCrater: true, dent: 1, push: 1 };
/**
 * Najgłębsze wgniecenie trafienia ze stopniami w środku [× bok komórki] — sufit mnożnika `dent`. Pełne wgniecenie
 * silnika torpedy (2,7 komórki) zrywało przy pierwszym trafieniu ~40 belek i zostawiało dół ~30 j.; przy 0,8 komórki
 * zostaje trwałe wgniecenie ~3 j. i kilka zerwanych belek, armata (0,68 komórki) wgniata pełnym wzorem silnika.
 */
export const WGNIECENIE_RANY = 0.8;
/** Obrażenia trafienia zabijającego POJEDYNCZĄ komórkę (stopień 3 z sumy trafień): mały odrzut wgniecenia sąsiadów. */
export const DMG_KOMORKI = 30;
/** Promień krateru pojedynczej komórki [× bok] — tylko jej węzeł (sąsiedzi o bok dalej). */
export const KRATER_KOMORKI = 0.45;
/** Krater rdzenia: promień = najbliższa ocalała komórka − tyle [× bok] (najdalsza ginąca + tyle). */
export const ZAPAS_RDZENIA = 0.35;

/**
 * Nowe ciało okrętu (pancernik TN) w świecie dema.
 * @param {{ x?: number, y?: number, kat?: number, skala?: number, profil?: string, masaGry?: number, obraz?: object,
 *   siatkaMaski?: object }} [o]
 *   x, y — początek układu okrętu w świecie dema, kat — kurs [rad]; skala — wielkość okrętu (1 = pancernik 612 j.;
 *   maska i siatka w tej skali przy tej samej komórce 15 j. — punkty „układu okrętu” tego ciała są w j. świata, czyli
 *   skala × punkt modelu); profil — pancerz zderzeń (`src/data/hullArmor.js`, domyślnie pancernik TN: 3); masaGry —
 *   masa encji gry (ciąg; zderzenia liczy masa z powierzchni); obraz + siatkaMaski — własna maska (domyślnie pancernik);
 *   rany — STOPNIE ZNISZCZENIA komórek (`fizyka/rany.js`); bez — trafienie to krater na wylot jak w grze (co do bitu);
 *   ped — z ranami: pęd i wgniecenie każdego trafienia (uderzenie bez krateru; domyślnie tak, false — bez, A/B)
 */
export function utworzCialoOkretu(o = {}) {
  HullBodies.init();
  podepnijHak();
  podepnijHakSmierci();
  const skala = Number(o.skala) > 0 ? Number(o.skala) : 1;
  const maska = o.siatkaMaski || oknoMaski(skala);
  const obraz = o.obraz || maskaPancernika(skala);
  const siatka = ukladSiatki(maska, KOMORKA_PX);
  const kat = Number(o.kat) || 0, c0 = Math.cos(kat), s0 = Math.sin(kat);
  const ox = Number(o.x) || 0, oy = Number(o.y) || 0;
  // kotwica encji gry = środek obrazu maski; gra: y w dół, kąt zgodnie z zegarem (θ silnika = −kąt)
  const ax = ox + c0 * siatka.kotwicaX - s0 * siatka.kotwicaY;
  const ay = oy + s0 * siatka.kotwicaX + c0 * siatka.kotwicaY;
  const profil = o.profil || PROFIL;
  const masaGry = Number(o.masaGry) > 0 ? Number(o.masaGry) : MASA_GRY;
  const okret = { x: ax, y: -ay, vx: 0, vy: 0, angle: -kat, angVel: 0, mass: masaGry, type: 'battleship', name: 'pancernik-tn' };
  const hull = HullBodies.createHull(okret, obraz, { hullProfileId: profil });
  if (!hull) throw new Error('fizyka okrętu: createHull nie zbudował kadłuba z maski');
  const b = hull.body;
  if (b.cellSize !== siatka.cs || b.dims.x !== siatka.nx || b.dims.y !== siatka.ny || b.dims.z !== 1) {
    throw new Error(`fizyka okrętu: siatka silnika ${b.dims.x}×${b.dims.y}×${b.dims.z} (${b.cellSize}) ≠ układ ${siatka.nx}×${siatka.ny} (${siatka.cs})`);
  }
  const N = siatka.nx * siatka.ny;
  const szablon = new Uint8Array(N);
  { const s = b.nodeStore; for (let i = 0; i < s.count; i++) if (s.active[i] && s.iz[i] === 0) szablon[s.ix[i] + s.iy[i] * siatka.nx] = 1; }

  const st = {
    nx: siatka.nx, ny: siatka.ny, cs: siatka.cs, X0: siatka.X0, Y0: siatka.Y0, skala,
    cialo: new Int16Array(N), przesun: new Float32Array(N * 2),
    ciala: [], liczbaCial: 0, wersja: 0, krok: 0, czas: 0,
    smierc: new Float32Array(N * 4).fill(0), smiercPoza: new Float32Array(N * 4), przesunOst: new Float32Array(N * 2),
    noweSmierci: new Int32Array(N), liczbaNowych: 0,
    cialaPrzed: [], cialaPrzed2: [], cialaPrzed3: [], rodzicHistorii: [-1], czasPrzed: 0,
    odlam: new Uint8Array(N),
    przyczyna: new Uint8Array(N), kop: new Float32Array(N * 3), ped: new Float32Array(N * 3), wlasciciel: new Int16Array(N).fill(-1),
  };
  for (let k = 0; k < N; k++) { st.smierc[k * 4] = CZAS_NIGDY; st.smiercPoza[k * 4] = 1; }
  // STOPNIE ZNISZCZENIA (`fizyka/rany.js`): pola stanu tylko z opcją — bez niej stan i trafienia jak dotąd
  const ranyWl = o.rany === true;
  const pedRan = ranyWl && o.ped !== false;
  if (ranyWl) Object.assign(st, tablicaRan(N));
  // zmiany stopni od poprzedniego stan() (lista, stopień sprzed pierwszej zmiany, znacznik „na liście”)
  const _ranyLista = ranyWl ? new Int32Array(N) : null, _ranyPrzed = ranyWl ? new Uint8Array(N) : null, _ranyZnak = ranyWl ? new Uint8Array(N) : null;
  let _ranyIle = 0;
  // trafienie z ranami: węzeł komórki ciała trafionego (−1 — brak), komórki zasięgu i ich odległości, lista zabijanych
  const _wezelKom = ranyWl ? new Int32Array(N).fill(-1) : null;
  const _zasKom = ranyWl ? new Int32Array(N) : null, _zasR = ranyWl ? new Float32Array(N) : null;
  const _ginie = ranyWl ? new Uint8Array(N) : null, _ginieLista = ranyWl ? new Int32Array(N) : null;
  // przyczyna śmierci: broń (wywołanie traf / tnij trwa albo jego śmierci czekają na stan()), krok ze stykiem (zgniot)
  let _wBroni = false, _bronCzeka = false, _ostatniStyk = -1e9, _krokOd = 0;
  // prędkość z haka silnika od poprzedniego stan(): 1 — komórka ma zapis w `smierc` (lista `_hakLista`)
  const _hak = new Uint8Array(N);
  const _hakLista = new Int32Array(N);
  let _hakIle = 0;
  const encje = [okret];                 // indeks = nr ciała w stanie (0 = okręt, dalej wraki w kolejności powstania)
  const zywe = [okret];                  // encje z żywym ciałem (lista kroku silnika)
  const cialo = {
    siatka, szablon, okret, encje, zywe, skala, profil,
    /** Stopnie zniszczenia komórek (`fizyka/rany.js`) — opcja `rany` przy tworzeniu. */
    rany: ranyWl,
    perf: { silnikMs: 0, stanMs: 0 },
    /** Gładki obraz (`fizyka/gladko.js`): czas i poza śmierci komórek w bazie zegara obrazu strony. */
    gladko: false,
    /** …i wspólne jądro obrazu (`gladko.js`, tryb `spline`; ma sens z `gladko`). */
    gladkoSpline: false,

    _nowyWrak(w, rodzic) {
      _wlasciciel.set(w, cialo);
      // historia pozy wraku = historia rodzica (w chwili oddzielenia komórki mają tę samą pozę co u rodzica)
      const nr = encje.length, r = rodzic ? encje.indexOf(rodzic) : -1;
      dopiszHistorie(nr);
      st.rodzicHistorii[nr] = -1;
      if (r >= 0 && st.cialaPrzed[r].zywe) {
        kopiujPoze(st.cialaPrzed[r], st.cialaPrzed[nr]); st.cialaPrzed[nr].zywe = 1;
        kopiujPoze(st.cialaPrzed2[r], st.cialaPrzed2[nr]); st.cialaPrzed2[nr].zywe = st.cialaPrzed2[r].zywe;
        kopiujPoze(st.cialaPrzed3[r], st.cialaPrzed3[nr]); st.cialaPrzed3[nr].zywe = st.cialaPrzed3[r].zywe;
        st.rodzicHistorii[nr] = r;
      }
      encje.push(w);
      zywe.push(w);
    },

    /** Hak silnika: ginący węzeł (warstwa iz = 0) z prędkością świata gry → zapis komórki (świat dema: vy = −vy gry). */
    _smiercWezla(body, i, vx, vy, vz, wx, wy, wz) {
      const s = body.nodeStore;
      if (s.iz[i] !== 0) return;
      const k = s.ix[i] + s.iy[i] * siatka.nx;
      if (k < 0 || k >= N) return;
      // silnik woła hak w swoim układzie świata (X = x gry, Y = −y gry) — to już układ świata dema
      const v0 = Number.isFinite(vx) ? vx : 0, v1 = Number.isFinite(vy) ? vy : 0;
      st.smierc[k * 4 + 1] = v0;
      st.smierc[k * 4 + 2] = v1;
      st.smierc[k * 4 + 3] = 0;
      // prędkość węzła względem ruchu sztywnego ciała w tym punkcie (zgniot: kierunek wciskania metalu)
      let kx = 0, ky = 0;
      if (Number.isFinite(wx) && Number.isFinite(wy) && body.pos && body.vel) {
        const rx = wx - body.pos.x, ry = wy - body.pos.y, rz = (Number(wz) || 0) - (body.pos.z || 0), w = body.angVel || null;
        const sx = body.vel.x + (w ? w.y * rz - w.z * ry : 0), sy = body.vel.y + (w ? w.z * rx - w.x * rz : 0);
        kx = v0 - sx; ky = v1 - sy;
      }
      st.kop[k * 3] = Number.isFinite(kx) ? kx : 0; st.kop[k * 3 + 1] = Number.isFinite(ky) ? ky : 0; st.kop[k * 3 + 2] = 0;
      st.ped[k * 3] = 0; st.ped[k * 3 + 1] = 0; st.ped[k * 3 + 2] = 0;
      st.przyczyna[k] = _wBroni ? PRZYCZYNA.BRON : PRZYCZYNA.ZGNIOT;   // krok bez styku → ROZDARCIE w `_poKroku`
      st.odlam[k] = _wOdlamie ? 1 : 0;
      if (!_hak[k]) { _hak[k] = 1; _hakLista[_hakIle++] = k; }
    },

    /** Pęd broni (obraz) dla komórek zapisanych hakiem od indeksu `od` listy haka (komórki zabite tym wywołaniem). */
    _dolozImpuls(od, rodzaj, X, Y, dx, dy) {
      for (let j = od; j < _hakIle; j++) {
        const k = _hakLista[j];
        srodekWSwiecie(k);
        impulsBroni(rodzaj, X, Y, dx, dy, _sr[0], _sr[1], k, _imp);
        st.smierc[k * 4 + 1] += _imp[0];
        st.smierc[k * 4 + 2] += _imp[1];
        st.smierc[k * 4 + 3] += _imp[2];
        st.ped[k * 3] += _imp[0]; st.ped[k * 3 + 1] += _imp[1]; st.ped[k * 3 + 2] += _imp[2];
      }
    },

    /** Przed krokiem wspólnym: gra całkuje encje (pozycja, kąt), lista kroku silnika do `lista`. */
    _przedKrokiem(dt, lista) {
      zapiszHistorie();
      _krokOd = _hakIle;
      for (let k = 0; k < zywe.length; k++) {
        const e = zywe[k];
        e.x += e.vx * dt; e.y += e.vy * dt; e.angle += (e.angVel || 0) * dt;
        lista.push(e);
      }
    },

    /** Po kroku wspólnym: ciała, które przestały istnieć, wypadają z listy kroku; licznik kroków. */
    _poKroku() {
      // przyczyna śmierci w tym kroku: styk ciał teraz albo niedawno — zgniot; inaczej rozdarcie
      if ((HullBodies.perf && HullBodies.perf.lastContacts) > 0) _ostatniStyk = st.krok + 1;
      if (st.krok + 1 - _ostatniStyk > STYK_PAMIEC) {
        for (let q = _krokOd; q < _hakIle; q++) { const k = _hakLista[q]; if (st.przyczyna[k] === PRZYCZYNA.ZGNIOT) st.przyczyna[k] = PRZYCZYNA.ROZDARCIE; }
      }
      _krokOd = _hakIle;
      let j = 0;
      for (let k = 0; k < zywe.length; k++) {
        const h = zywe[k].beamHull;
        if (h && h.body && !h.body.dead && h.body.activeNodes > 0) zywe[j++] = zywe[k];
      }
      zywe.length = j;
      st.krok++;
      st.czas = st.krok / 60;
    },

    /** Ciało nr k (encja gry) albo null. */
    encja(k) { return encje[k] || null; },

    /** Zwalnia ciała okrętu i wraków w silniku (okręt przestaje istnieć dla kroków i trafień). */
    zwolnij() {
      for (const e of encje) if (e.beamHull) HullBodies.release(e);
      zywe.length = 0;
    },

    /**
     * Trafienie pociskiem albo rakietą w punkt świata (X, Y): pierwszy żywy węzeł na torze (ze wszystkich ciał) i krater
     * jak w grze. Zwraca { nr, zabite, x, y, krater } (nr −1 — chybienie).
     */
    traf(X, Y, bron = 'yamato', opc = {}) {
      const w = MASTER_WEAPONS[BRONIE[bron] || bron];
      if (!w) throw new Error(`fizyka okrętu: nieznana broń „${bron}”`);
      let dx, dy;
      if (opc.kierunek) { dx = opc.kierunek[0]; dy = opc.kierunek[1]; }
      else { dx = okret.x - X; dy = -okret.y - Y; }
      const dl = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= dl; dy /= dl;
      // gra: y w dół
      const gx = X, gy = -Y, gdx = dx, gdy = -dy;
      // sonda: droga przed punktem [j.]; krótka (np. 10) = trafienie TAM, gdzie wskazano (strzał „z góry” w demie),
      // domyślna 600 = pocisk lecący w płaszczyźnie gry trafia pierwszy węzeł na torze
      const przed = Number(opc.sonda) > 0 ? Number(opc.sonda) : SONDA_PRZED;
      let best = null, bt = Infinity;
      for (const e of zywe) {
        const r = HullBodies.sweep(e, gx - gdx * przed, gy - gdy * przed, gx + gdx * SONDA_ZA, gy + gdy * SONDA_ZA, 0);
        if (r && r.t < bt) { bt = r.t; best = e; _sonda.t = r.t; _sonda.x = r.worldX; _sonda.y = r.worldY; }
      }
      const wynik = { nr: -1, zabite: 0, x: X, y: Y, krater: 0 };
      if (!best) return wynik;
      const dmg = w.baseDamage, v = w.baseSpeed;
      _vel.x = gdx * v; _vel.y = gdy * v;
      const od = _hakIle;
      const wybuch = w.category === 'rocket' || w.category === 'torpedo';
      if (ranyWl) {
        // STOPNIE ZNISZCZENIA: broń z kraterem na miarę rany — profil głębokości zamiast dziury na wylot
        const R = craterOptsFor(w, 'impact', dmg).craterRadius;
        if (R > 0) return cialo._trafRany(best, w, bron, R, dmg, gdx, gdy, dx, dy, wybuch, od, wynik);
      }
      _wBroni = true; _bronCzeka = true;
      try {
        if (wybuch) {
          const krok = v / 60;
          wynik.zabite = rocketCraterHit(HullBodies, best, _sonda.x - gdx * krok, _sonda.y - gdy * krok, _sonda.x, _sonda.y, dmg, w, _vel);
        } else {
          HullBodies.impact(best, _sonda.x, _sonda.y, dmg, _vel, craterOptsFor(w, 'impact', dmg));
          wynik.zabite = HullBodies.impactResult.killed;
        }
      } finally { _wBroni = false; }
      cialo._dolozImpuls(od, wybuch ? 'wybuch' : 'pocisk', _sonda.x, -_sonda.y, dx, dy);
      wynik.nr = encje.indexOf(best);
      wynik.x = _sonda.x; wynik.y = -_sonda.y;
      wynik.krater = HullBodies.impactResult.crater;
      return wynik;
    },

    /**
     * Trafienie ze STOPNIAMI ZNISZCZENIA (`fizyka/rany.js`; wołane z `traf` przy `rany: true` i kraterze R > 0): punkt
     * trafienia jak w grze (pocisk — punkt sondy, wybuch — styk głowicy z poszyciem jak `rocketCraterHit`); każda żywa
     * komórka trafionego ciała w zasięgu profilu dostaje głębokość; stopień 3 — śmierć przez `HullBodies.impact`: krater
     * rdzenia (promień do najbliższej ocalałej komórki) i pojedyncze komórki, których rdzeń nie objął (mały krater w
     * miejscu ich węzła). Komórki w stopniu 1–2 żyją. Zmiany stopni → lista `noweRany` (stan()), zerwanie pancerza →
     * czas, prędkość i poza płyt (obraz: kawałki). Alokuje tylko wynik.
     */
    _trafRany(best, w, bron, R, dmg, gdx, gdy, dx, dy, wybuch, od, wynik) {
      let hx = _sonda.x, hy = _sonda.y;
      if (wybuch) {
        const krok = w.baseSpeed / 60;
        const c = rocketHullContact(HullBodies, best, _sonda.x - gdx * krok, _sonda.y - gdy * krok, _sonda.x, _sonda.y, _vel.x, _vel.y);
        if (!c.valid) { wynik.nr = encje.indexOf(best); wynik.x = _sonda.x; wynik.y = -_sonda.y; return wynik; }
        hx = c.x; hy = c.y;
      }
      const nr = encje.indexOf(best);
      const h = best.beamHull, b = h.body, s = b.nodeStore;
      const cs = siatka.cs, nx = siatka.nx;
      const prof = profilRany(bron);
      // poza ciała teraz (punkt okrętu → świat dema) i punkt trafienia w układzie okrętu
      pozaCiala(h, best, siatka, _pzT);
      const X = hx, Y = -hy;
      const qx = X - _pzT.tx, qy = Y - _pzT.ty;
      const px = _pzT.c * qx + _pzT.s * qy, py = -_pzT.s * qx + _pzT.c * qy;
      // chwila i poza zdarzenia — jak śmierć komórki w stan() (gładki obraz: czas pozy S_{N−1} i ½ (P_{N−1} + P_{N−2}))
      const tNow = cialo.gladko ? st.czasPrzed - (cialo.gladkoSpline ? OPOZNIENIE_SPLINE : POL_KROKU) : st.czas;
      let pz = _pzT;
      if (cialo.gladko && nr >= 0 && nr < st.cialaPrzed.length) {
        const a = st.cialaPrzed[nr], bb = st.cialaPrzed2[nr];
        if (a && a.zywe) pz = cialo.gladkoSpline ? pozaStartuObrazu(a, bb, st.cialaPrzed3[nr], _pzR) : mieszajPoze(a, 0.5, bb && bb.zywe ? bb : a, 0.5, _pzR);
      }
      // komórki trafionego ciała (węzeł warstwy 0) w zasięgu profilu
      const zas = zasiegRany(prof, R, cs), zas2 = zas * zas;
      let nZas = 0;
      for (let i = 0; i < s.count; i++) {
        if (!s.active[i] || s.iz[i] !== 0) continue;
        const k = s.ix[i] + s.iy[i] * nx;
        if (k < 0 || k >= N) continue;
        const ix = s.ix[i], iy = s.iy[i];
        const ex = siatka.X0 + (ix + 0.5) * cs - px, ey = siatka.Y0 + (iy + 0.5) * cs - py;
        const r2 = ex * ex + ey * ey;
        if (r2 > zas2) continue;
        _wezelKom[k] = i;
        _zasKom[nZas] = k; _zasR[nZas] = Math.sqrt(r2); nZas++;
      }
      let nGinie = 0, n1 = 0, n2 = 0;
      const vb = st.ciala[nr] && nr < st.liczbaCial ? st.ciala[nr] : null;
      for (let j = 0; j < nZas; j++) {
        const k = _zasKom[j], r = _zasR[j];
        const add = glebokoscTrafienia(prof, r, R, cs);
        if (!(add > 0)) continue;
        st.rana[k] += add;
        const s0 = st.stopien[k], sN = stopienZGlebokosci(st.rana[k]);
        if (sN >= 3) { _ginie[k] = 1; _ginieLista[nGinie++] = k; continue; }   // stopień sprzed śmierci zostaje
        if (sN <= s0) continue;
        // zmiana stopnia 1–2: lista iskier, czas (żar), poza i prędkość komórki
        if (!_ranyZnak[k]) { _ranyZnak[k] = 1; _ranyPrzed[k] = s0; _ranyLista[_ranyIle++] = k; }
        st.stopien[k] = sN;
        st.tStopnia[k] = tNow;
        const ix = k % nx, iy = (k - ix) / nx;
        const cx = siatka.X0 + (ix + 0.5) * cs, cy = siatka.Y0 + (iy + 0.5) * cs;
        const wx = pz.c * cx - pz.s * cy + pz.tx, wy = pz.s * cx + pz.c * cy + pz.ty;
        // ruch sztywny ciała w punkcie + wyrzut płyt: od środka krateru, w górę, trochę wzdłuż toru (pocisk) / wstecz (wybuch)
        let bvx = 0, bvy = 0;
        if (vb) { bvx = vb.vx - vb.w * (wy - vb.y); bvy = vb.vy + vb.w * (wx - vb.x); }
        let rx = wx - X, ry = wy - Y;
        const rl = Math.sqrt(rx * rx + ry * ry);
        if (rl > 1e-6) { rx /= rl; ry /= rl; } else { rx = 0; ry = 0; }
        const h1 = hasz(k, 61), h2 = hasz(k, 73), h3 = hasz(k, 89);
        const vr = 35 + 70 * h1, vt = wybuch ? -25 * h2 : 45 * h2, vz = (wybuch ? 70 : 45) + 90 * h3;
        const vx = bvx + rx * vr + dx * vt, vy = bvy + ry * vr + dy * vt;
        const o4 = k * 4;
        st.ranaPoza[o4] = pz.c; st.ranaPoza[o4 + 1] = pz.s; st.ranaPoza[o4 + 2] = pz.tx; st.ranaPoza[o4 + 3] = pz.ty;
        st.ranaV[k * 3] = vx; st.ranaV[k * 3 + 1] = vy; st.ranaV[k * 3 + 2] = vz;
        if (s0 === 0) {
          // ZERWANIE pancerza: płyty odlatują (kopia odłamków) — czas, prędkość i poza z tej chwili
          st.zerwanie[o4] = tNow; st.zerwanie[o4 + 1] = vx; st.zerwanie[o4 + 2] = vy; st.zerwanie[o4 + 3] = vz;
          st.zerwaniePoza[o4] = pz.c; st.zerwaniePoza[o4 + 1] = pz.s; st.zerwaniePoza[o4 + 2] = pz.tx; st.zerwaniePoza[o4 + 3] = pz.ty;
        }
      }
      // ŚMIERĆ komórek w stopniu 3: krater rdzenia (wszystkie węzły bliżej niż najbliższa ocalała komórka) i pojedyncze
      let krater = 0;
      const przed = b.activeNodes;
      if (nGinie > 0) {
        let rIn = Infinity, rMax = 0;
        for (let j = 0; j < nZas; j++) {
          const k = _zasKom[j], r = _zasR[j];
          if (_ginie[k]) { if (r > rMax) rMax = r; } else if (r < rIn) rIn = r;
        }
        const kR = Math.min(rIn - ZAPAS_RDZENIA * cs, rMax + ZAPAS_RDZENIA * cs);
        _wBroni = true; _bronCzeka = true;
        try {
          if (kR >= 0.3 * cs) {
            _optsRdzen.craterRadius = kR;
            if (HullBodies.impact(best, hx, hy, dmg, _vel, _optsRdzen)) krater = HullBodies.impactResult.crater;
          }
          _optsKom.craterRadius = KRATER_KOMORKI * cs;
          for (let j = 0; j < nGinie; j++) {
            const i = _wezelKom[_ginieLista[j]];
            if (i < 0 || !s.active[i] || b.dead) continue;
            const p = HullBodies.nodeWorld(h, i, _nwR);
            if (HullBodies.impact(best, p.x, p.y, DMG_KOMORKI, _vel, _optsKom) && HullBodies.impactResult.crater > krater) krater = HullBodies.impactResult.crater;
          }
        } finally { _wBroni = false; }
      }
      // PĘD I WGNIECENIE trafienia (także bez żadnej zabitej komórki): uderzenie bez krateru (`opts.noCrater` silnika)
      // PO kraterach — giną dokładnie komórki stopnia 3, a pęd idzie raz na trafienie (krater kadłubowi pędu nie daje)
      if (pedRan && !b.dead && b.activeNodes > 0) {
        const pelne = HullBodies.engine.config.impactPush * Math.min(3, dmg / 200);
        _optsPed.dent = pelne > WGNIECENIE_RANY ? WGNIECENIE_RANY / pelne : 1;
        _wBroni = true; _bronCzeka = true;
        try { HullBodies.impact(best, hx, hy, dmg, _vel, _optsPed); } finally { _wBroni = false; }
      }
      // podsumowanie zasięgu: żywe w stopniu 1 / 2, zabite tym trafieniem (także przez krater rdzenia spoza listy)
      let n3 = 0;
      for (let j = 0; j < nZas; j++) {
        const k = _zasKom[j], i = _wezelKom[k];
        if (i >= 0 && !s.active[i]) n3++;
        else if (st.stopien[k] === 1) n1++;
        else if (st.stopien[k] === 2) n2++;
        _wezelKom[k] = -1; _ginie[k] = 0;
      }
      if (nZas > 0) st.wersjaRan++;
      wynik.zabite = przed - b.activeNodes;
      cialo._dolozImpuls(od, wybuch ? 'wybuch' : 'pocisk', hx, -hy, dx, dy);
      wynik.nr = nr;
      wynik.x = hx; wynik.y = -hy;
      wynik.krater = krater;
      wynik.promien = R;
      wynik.stopnie = [n1, n2, n3];
      return wynik;
    },

    /** Rzaz (Hexlance) odcinkiem świata (X0, Y0) → (X1, Y1) przez wszystkie ciała. Zwraca liczbę zabitych węzłów. */
    tnij(X0, Y0, X1, Y1, opc = {}) {
      const polSzer = Number(opc.polSzer) > 0 ? Number(opc.polSzer) : HEXLANCE.polSzer;
      _ciec.push = opc.ped !== false;
      let zabite = 0;
      const od = _hakIle;
      _wBroni = true; _bronCzeka = true;
      try {
        for (let k = 0, n = zywe.length; k < n; k++) zabite += HullBodies.cutSegment(zywe[k], X0, -Y0, X1, -Y1, polSzer, _ciec) || 0;
      } finally { _wBroni = false; }
      let dx = X1 - X0, dy = Y1 - Y0;
      const dl = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= dl; dy /= dl;
      cialo._dolozImpuls(od, 'ciecie', X0, Y0, dx, dy);
      return zabite;
    },

    /** Krok fizyki jak `physicsStep` gry: gra całkuje encje (pozycja, kąt), potem silnik (syncIn → krok → syncOut). */
    krok(dt = 1 / 60) {
      const t0 = now();
      _lista.length = 0;
      cialo._przedKrokiem(dt, _lista);
      HullBodies.step(dt, _lista);
      // ciała, które przestały istnieć (okruchy rozpadu, wrak bez węzłów), wypadają z listy kroku
      cialo._poKroku();
      cialo.perf.silnikMs = now() - t0;
    },

    /** Stan komórek i ciał (te same tablice przy każdym wołaniu). */
    stan() {
      const t0 = now();
      const { nx } = siatka, N = nx * siatka.ny;
      const mapa = st.cialo, prz = st.przesun;
      // poprzednia mapa do wykrycia zmiany; martwe = −1, poza szablonem = −2, potem nadpisanie żywymi
      let zmiana = false;
      const ost = st.przesunOst;
      for (let k = 0; k < N; k++) {
        _stare[k] = mapa[k];
        if (mapa[k] >= 0) { ost[k * 2] = prz[k * 2]; ost[k * 2 + 1] = prz[k * 2 + 1]; }
        mapa[k] = szablon[k] ? -1 : -2;
        prz[k * 2] = 0; prz[k * 2 + 1] = 0;
      }
      while (st.ciala.length < encje.length) st.ciala.push({ nr: st.ciala.length, zywe: 0, wrak: false, c: 1, s: 0, tx: 0, ty: 0, x: 0, y: 0, kat: 0, vx: 0, vy: 0, w: 0 });
      for (let nr = 0; nr < encje.length; nr++) {
        const e = encje[nr], r = st.ciala[nr];
        const h = e.beamHull;
        r.wrak = nr > 0;
        if (!h || h.entity !== e || !h.body || h.body.dead || h.body.activeNodes <= 0) { r.zywe = 0; continue; }
        const b = h.body, s = b.nodeStore;
        pozaCiala(h, e, siatka, r);
        let n = 0;
        for (let i = 0; i < s.count; i++) {
          if (!s.active[i] || s.iz[i] !== 0) continue;
          const k = s.ix[i] + s.iy[i] * nx;
          mapa[k] = nr;
          prz[k * 2] = s.x[i] - s.ox[i];
          prz[k * 2 + 1] = s.y[i] - s.oy[i];
          n++;
        }
        r.zywe = n;
      }
      for (let k = 0; k < N; k++) if (mapa[k] !== _stare[k]) { zmiana = true; break; }
      if (zmiana) st.wersja++;
      st.liczbaCial = encje.length;
      // śmierci od poprzedniego stan(): komórka żywa (ciało ≥ 0) → martwa. Poza = poza dawnego właściciela (bieżąca, gdy
      // ciało żyje; inaczej z poprzedniego stan()), prędkość z haka silnika, a bez zapisu haka — ruch sztywny ciała.
      st.liczbaNowych = 0;
      if (zmiana) {
        for (let k = 0; k < N; k++) {
          const stary = _stare[k];
          if (stary < 0 || mapa[k] !== -1) continue;
          const r = st.ciala[stary];
          const o = k * 4;
          st.smierc[o] = st.czas;
          let pz = r;
          if (cialo.gladko) {
            // zegar obrazu (`fizyka/gladko.js`): czas pozy S_{N−1} = ½ (P_{N−1} + P_{N−2}) właściciela
            // (wspólne jądro: czas t_{N−1} − 1/60 i poza ¼ P_{N−1} + ½ P_{N−2} + ¼ P_{N−3} — obraz w chwili α = 0)
            st.smierc[o] = st.czasPrzed - (cialo.gladkoSpline ? OPOZNIENIE_SPLINE : POL_KROKU);
            const a = st.cialaPrzed[stary], b = st.cialaPrzed2[stary];
            if (a && a.zywe) pz = cialo.gladkoSpline ? pozaStartuObrazu(a, b, st.cialaPrzed3[stary], _pzS) : mieszajPoze(a, 0.5, b && b.zywe ? b : a, 0.5, _pzS);
          }
          st.smiercPoza[o] = pz.c; st.smiercPoza[o + 1] = pz.s; st.smiercPoza[o + 2] = pz.tx; st.smiercPoza[o + 3] = pz.ty;
          st.wlasciciel[k] = stary;
          if (!_hak[k]) {
            srodekWSwiecie(k, stary);
            st.smierc[o + 1] = r.vx - r.w * (_sr[1] - r.y);
            st.smierc[o + 2] = r.vy + r.w * (_sr[0] - r.x);
            st.smierc[o + 3] = 0;
            st.kop[k * 3] = 0; st.kop[k * 3 + 1] = 0; st.kop[k * 3 + 2] = 0;
            st.ped[k * 3] = 0; st.ped[k * 3 + 1] = 0; st.ped[k * 3 + 2] = 0;
            st.odlam[k] = 0;
            st.przyczyna[k] = _bronCzeka ? PRZYCZYNA.BRON : (st.krok - _ostatniStyk <= STYK_PAMIEC ? PRZYCZYNA.ZGNIOT : PRZYCZYNA.ROZDARCIE);
          }
          st.noweSmierci[st.liczbaNowych++] = k;
        }
      }
      for (let j = 0; j < _hakIle; j++) _hak[_hakLista[j]] = 0;
      _hakIle = 0;
      _krokOd = 0;
      _bronCzeka = false;
      // stopnie zniszczenia: zmiany od poprzedniego stan() (iskry, obraz)
      if (ranyWl) {
        st.liczbaNowychRan = _ranyIle;
        for (let j = 0; j < _ranyIle; j++) { const k = _ranyLista[j]; st.noweRany[j] = k; st.ranyStare[j] = _ranyPrzed[k]; _ranyZnak[k] = 0; }
        _ranyIle = 0;
      }
      cialo.perf.stanMs = now() - t0;
      return st;
    },

    /** Punkt okrętu (px, py) ciała nr k → świat dema; out [X, Y]. */
    naSwiat(k, px, py, out = [0, 0]) {
      const r = st.ciala[k];
      out[0] = r.c * px - r.s * py + r.tx;
      out[1] = r.s * px + r.c * py + r.ty;
      return out;
    },
  };
  const _stare = new Int16Array(N).fill(-3);
  const _lista = [];
  const _pzS = rekordPozy();
  const _pzT = rekordPozy(), _pzR = rekordPozy(), _nwR = { x: 0, y: 0, z: 0 };
  function dopiszHistorie(nr) {
    while (st.cialaPrzed.length <= nr) { st.cialaPrzed.push(rekordPozy()); st.cialaPrzed2.push(rekordPozy()); st.cialaPrzed3.push(rekordPozy()); }
    while (st.rodzicHistorii.length <= nr) st.rodzicHistorii.push(-1);
  }
  /** Przed krokiem: P_{N−3} ← P_{N−2}, P_{N−2} ← P_{N−1}, P_{N−1} ← poza z końca poprzedniego kroku (encje przed całkowaniem). */
  function zapiszHistorie() {
    dopiszHistorie(encje.length - 1);
    for (let nr = 0; nr < encje.length; nr++) {
      const e = encje[nr], h = e.beamHull, a = st.cialaPrzed[nr], b = st.cialaPrzed2[nr], b3 = st.cialaPrzed3[nr];
      if (!h || h.entity !== e || !h.body || h.body.dead || h.body.activeNodes <= 0) { a.zywe = 0; b.zywe = 0; b3.zywe = 0; continue; }
      if (b.zywe) { kopiujPoze(b, b3); b3.zywe = 1; }
      if (a.zywe) { kopiujPoze(a, b); b.zywe = 1; }
      pozaCiala(h, e, siatka, a);
      a.zywe = 1;
      if (!b.zywe) { kopiujPoze(a, b); b.zywe = 1; }
      if (!b3.zywe) { kopiujPoze(b, b3); b3.zywe = 1; }
    }
    st.czasPrzed = st.czas;
  }
  /** Środek komórki k (+ wgniecenie) w świecie dema przy pozie ciała `nr` (domyślnie bieżący właściciel) → `_sr`. */
  function srodekWSwiecie(k, nr = st.cialo[k]) {
    const ix = k % siatka.nx, iy = (k - ix) / siatka.nx;
    const px = siatka.X0 + (ix + 0.5) * siatka.cs + st.przesunOst[k * 2];
    const py = siatka.Y0 + (iy + 0.5) * siatka.cs + st.przesunOst[k * 2 + 1];
    const r = st.ciala[nr >= 0 && nr < st.ciala.length ? nr : 0];
    _sr[0] = r.c * px - r.s * py + r.tx;
    _sr[1] = r.s * px + r.c * py + r.ty;
    return _sr;
  }
  _wlasciciel.set(okret, cialo);
  cialo.stan();
  zapiszHistorie();                 // historia póz od pozy startowej (bez kroków: P_{N−1} = P_{N−2} = P_N)
  return cialo;
}

/**
 * CIĘŻAR ŁADUNKU (ładunek rudy, `dema/statki-3d/ladunek/`; przełącznik strony „ciężar rudy”): masa węzłów komórek
 * okrętu (ciało 0, przed pierwszym krokiem) × `mnoznik[k]` (Float32Array na komórkę siatki, 1 — bez zmiany), potem masa,
 * odwrotność masy i tensor bezwładności ciała z magazynu (`computeStoreInertia`) i początek układu ciała przesunięty do
 * nowego środka masy — ten sam wzór co odrost kadłuba w grze (`finishRegrow` / `shiftBodyOrigin` w `hullBodies.js`):
 * magazyn i `latticeMin` razem, kotwica sprite'a i encja zostają, ciało bierze pozę od encji. Silnik bez zmian — demo
 * pisze tylko pola ciała. Zwraca { przed, po } masę zderzeń ciała albo null (brak ciała).
 */
export function dociazKomorki(cialo, mnoznik) {
  const e = cialo.encje[0], h = e && e.beamHull, b = h && h.body;
  if (!b || !mnoznik) return null;
  const s = b.nodeStore, nx = cialo.siatka.nx, N = mnoznik.length, przed = b.mass;
  for (let i = 0; i < s.count; i++) {
    if (!s.active[i] || s.iz[i] !== 0) continue;
    const k = s.ix[i] + s.iy[i] * nx;
    if (k >= 0 && k < N && mnoznik[k] > 0 && mnoznik[k] !== 1) s.mass[i] *= mnoznik[k];
  }
  const info = computeStoreInertia(s, b.cellSize);
  if (!info) return null;
  const D = HullBodies.engine, c = info.com;
  if (c.x || c.y || c.z) {
    D._shiftStore(s, c.x, c.y, c.z);
    b.latticeMin.x -= c.x; b.latticeMin.y -= c.y; b.latticeMin.z -= c.z;
    if (b._region) b._region.dirtyAll = true;
    s.shapeVersion++;
    b._hashTick = -1;
    D._touchGeometry(b);
  }
  b.mass = Math.max(1, info.mass);
  if (!b.static && !b.anchored) b.invMass = 1 / b.mass;
  b.invInertiaLocal = info.invInertia;
  return { przed, po: b.mass };
}

const _wspolna = [];
/**
 * Krok fizyki KILKU okrętów naraz (taran okręt × okręt): wszystkie encje w JEDNYM `HullBodies.step` — silnik liczy
 * styki i zgniot między ciałami z listy (jak `physicsStep` gry z wieloma kadłubami). Krok pojedynczego ciała
 * (`cialo.krok`) między nimi nie widzi kolizji.
 */
export function krokCial(ciala, dt = 1 / 60) {
  const t0 = now();
  _wspolna.length = 0;
  for (let i = 0; i < ciala.length; i++) ciala[i]._przedKrokiem(dt, _wspolna);
  HullBodies.step(dt, _wspolna);
  for (let i = 0; i < ciala.length; i++) ciala[i]._poKroku();
  const ms = now() - t0;
  for (let i = 0; i < ciala.length; i++) ciala[i].perf.silnikMs = ms / ciala.length;
  return ms;
}

/**
 * Poza ciała: przekształcenie punktu okrętu (układ maski) → świat dema dla ciała `h` encji `e`. Ten sam wzór co
 * `HullBodies.nodeWorld` (kotwica encji, θ = −(kąt + obrót sprite'a)) na spoczynku komórki: punkt p leży w układzie
 * ciała w latticeMin + (p − (X0, Y0)).
 */
export function pozaCiala(h, e, siatka, r) {
  const b = h.body;
  const th = -((Number(e.angle) || 0) + hullSpriteRotation(e));
  const c = Math.cos(th), s = Math.sin(th);
  const ax = h.anchorMode === 'com' ? 0 : b.latticeMin.x + h.anchorDX;
  const ay = h.anchorMode === 'com' ? 0 : b.latticeMin.y + h.anchorDY;
  const lx = b.latticeMin.x - siatka.X0 - ax, ly = b.latticeMin.y - siatka.Y0 - ay;
  const ex = Number(e.x) || 0, ey = -(Number(e.y) || 0);
  r.c = c; r.s = s;
  r.tx = ex + c * lx - s * ly;
  r.ty = ey + s * lx + c * ly;
  r.x = ex; r.y = ey; r.kat = th;
  r.vx = Number(e.vx) || 0; r.vy = -(Number(e.vy) || 0); r.w = -(Number(e.angVel) || 0);
  return r;
}

function now() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}
