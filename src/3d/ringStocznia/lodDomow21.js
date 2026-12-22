// Poziomy szczegółowości domów miasta ringu Terra Novy: progi z WIELKOŚCI NA EKRANIE i płynne przenikanie poziomów.
//
// Zgłoszenie użytkownika 2026-12-21: „budynki lubią pop-inować i na oczach gracza mocno się LOD-ować, tracić na jakości,
// gdy gracz jest blisko”. Dawne progi były stałymi odległościami w metrach (pełny model do 217 m, bryła bez tekstury już
// od 1410 + 62 · wysokość) — przy 1440 wierszach dom zmieniał się w gołe pudełko, mając jeszcze 12–20 px wysokości,
// a każda zmiana poziomu wchodziła skokiem, falą co przebudowę list (183 m lotu).
//
// Dom ma cztery postacie: bryła bez tekstury (6 trójkątów, `sylwety21.js`) i trzy modele TN2 (32 / 120 / 1728).
//  - PRÓG to odległość oka, przy której postać ma na ekranie ustaloną wielkość (px na metr albo wysokość domu w px),
//    liczona z wysokości kadru i kąta widzenia kamery tej przebudowy (`progiLod`);
//  - w PASIE wokół progu (± `pas` odległości) dom jest w OBU sąsiednich listach, a karta co klatkę dzieli jego piksele
//    wzorem szumu między dwie postacie według bieżącej odległości oka — przejście jest ciągłe, choć listy powstają
//    skokami. Pas w listach jest szerszy o `zapas` (droga oka między przebudowami), żeby bliźniak był na miejscu, zanim
//    zacznie się przenikanie;
//  - koniec zasięgu brył (dalej zostaje płaski rzut ulic w nawierzchni) też jest przenikaniem — bryła nie wyskakuje.
//
// AGENT: wzory progów są w dwóch językach (JS dla list, TSL dla karty) — oba czytają liczby z `LOD_DOMOW` i tego samego
// uniformu `PROGI_LOD_DOMOW`. Karta przenika tylko dom, którego bliźniak NAPRAWDĘ jest w sąsiedniej liście (znacznik
// w danych egzemplarza, wpisywany przez `domTN`): dom bez bliźniaka (pełna lista, wymuszony poziom narzędzi) rysuje się
// cały. Nowy wyjątek w progach = nowy znacznik w danych, nie warunek tylko po jednej stronie.
import { Vector4 } from 'three/webgpu';
import { Discard, dot, float, floor, fract, length, max, min, mix, modelViewMatrix, screenCoordinate, smoothstep, step,
  uniform, vec2, vec4 } from 'three/tsl';

// DUŻE BUDYNKI z Blendera (wieże, pałace, pierzeje, skwery, pawilony) mają po dwa modele: daleki i pełny. Próg pary
// jest stały dla rodziny (metry przy kadrze 1080 wierszy, mnożone przez `q` z `progiLod` — ta sama wielkość na ekranie
// w każdym kadrze); w pasie wokół progu budynek stoi w OBU listach, a karta przenika modele tak samo jak postacie
// domów (`materialMetropolii.js`, wariant przenikania; próg i rola modelu w `userData` siatki).
export const progPary = (typ) => typ >= 300 ? 1160 : typ >= 290 ? 3620 : typ >= 280 ? 1710 : typ >= 270 ? 7200 : 4530;
/** Znacznik w polu skali egzemplarza dużego budynku: model daleki rysuje się cały (dla pełnego zabrakło miejsca). */
export const BEZ_PRZENIKANIA = .004;

export const LOD_DOMOW = Object.freeze({
  pxPelny: 3,        // pełny model (1728 trójkątów), gdy metr elewacji ma ≥ tyle px
  pxSredni: .75,     // model średni (120), gdy metr ma ≥ tyle px
  pxBryla: 8,        // model daleki z teksturą (32), póki dom ma ≥ tyle px wysokości; niżej — bryła bez tekstury
  granica: 9840,     // najdalszy model z teksturą [m]
  // Pary z przenikaniem (maska): 1 — model daleki / bryła, 2 — średni / daleki, 4 — pełny / średni. Para średni /
  // daleki przełącza się BEZ przenikania: obejmuje najwięcej domów średniej wielkości na ekranie, a ich shader
  // z odrzucaniem pikseli traci wczesny zapis głębi (pomiar 2026-12-22, kadr nad ulicami: z tą parą +0,4 ms karty,
  // bez niej pozostałe dwie +0,04 ms). Jej próg ma za to rozrzut na dom — przełączenia nie idą jedną falą.
  pary: 5,
  rozrzut: .1,       // rozrzut progu pary bez przenikania, ułamek progu (± wokół progu, z numeru domu)
  pas: .07,          // połowa pasa przenikania, ułamek odległości progu…
  pasMin: 90,        // …ale nie mniej niż tyle metrów (bliskie progi)
  zapas: 260,        // droga oka między przebudowami list [m]: przebudowa rusza po 183 m, a w porcjach kończy się
                     // najdalej 250 m od swojego startu (`POSPIECH_RUCH` w `metropolia21.js`) — zmieniaj oba razem
  // koniec zasięgu bryły [m]: dom min(max, a + b · wysokość), na dachu tarasu nie dalej niż `dach`, dominanta c · wysokość
  koniecA: 4230, koniecB: 213, koniecMax: 18300, koniecDach: 9650, koniecDominanty: 303,
  koniecPas: .06,    // długość zanikania przed końcem zasięgu, ułamek zasięgu
  wierszeMin: 900, wierszeMax: 1600,   // wysokość kadru brana do progów (px) — koszt nie rośnie bez końca z rozdzielczością
  wierszeDomyslne: 1080
});

/** Połowa pasa przenikania wokół progu `B` [m]. */
export const polPasa = (B) => Math.max(B * LOD_DOMOW.pas, LOD_DOMOW.pasMin);
/** Połowa pasa wokół progu `B`, w którym dom wchodzi do obu list. */
export const pasListy = (B) => polPasa(B) + LOD_DOMOW.zapas;

/** Progi tej przebudowy z wysokości kadru [px] i pionowego kąta widzenia [°]: b2 — pełny / średni, b1 — średni / daleki,
 *  k0 — metry odległości na metr wysokości domu przy progu bryły, b0min — najbliższy próg bryły: pasy list dwóch
 *  sąsiednich progów nie mogą na siebie zachodzić (dom stoi najwyżej w jednej parze). Wynik w `cel` (bez alokacji);
 *  `px` — nastawy narzędzi zamiast `LOD_DOMOW`. */
export function progiLod(cel, wiersze, fovDeg = 50, px = LOD_DOMOW) {
  const H = Math.min(LOD_DOMOW.wierszeMax, Math.max(LOD_DOMOW.wierszeMin, wiersze > 0 ? wiersze : LOD_DOMOW.wierszeDomyslne));
  const K = H / (2 * Math.tan((fovDeg > 0 ? fovDeg : 50) * Math.PI / 360));   // px na metr z odległości 1 m
  cel.b2 = K / px.pxPelny;
  cel.b1 = Math.max(K / px.pxSredni, cel.b2 + pasListy(cel.b2) + LOD_DOMOW.pasMin + LOD_DOMOW.zapas + 1);
  cel.k0 = K / px.pxBryla;
  cel.b0min = (cel.b1 + pasListy(cel.b1) + LOD_DOMOW.zapas + 1) / (1 - LOD_DOMOW.pas);
  // mnożnik progów par dużych budynków (`progPary` podaje metry dla kadru 1080 wierszy i kąta 50°)
  cel.q = K / (1080 / (2 * Math.tan(25 * Math.PI / 180)));
  return cel;
}
/** Próg model daleki / bryła dla domu o wysokości `wys` [m]. */
export const progBryly = (p, wys) => Math.max(p.b0min, Math.min(LOD_DOMOW.granica, p.k0 * wys));
/** Koniec zasięgu bryły domu [m] (ten sam wzór ma `zanikKonca`). */
export const koniecDomu = (wys) => Math.min(LOD_DOMOW.koniecMax, LOD_DOMOW.koniecA + wys * LOD_DOMOW.koniecB);
/** Odległość, od której bryła o końcu zasięgu `E` może już zanikać (z zapasem na drogę oka) — dalej idzie do listy
 *  przenikania. */
export const poczatekKonca = (E) => (E - LOD_DOMOW.zapas) * (1 - LOD_DOMOW.koniecPas) - LOD_DOMOW.zapas;

/** POSTAĆ DOMU o wysokości `wys` z odległości oka `dl` [m]: `cel.blizsza` — poziom (3 pełny, 2 średni, 1 daleki,
 *  0 bryła); w pasie progu `cel.dalsza` — poziom drugiej postaci pary (inaczej −1) i `cel.prog` — odległość progu. */
export function strefaDomu(cel, p, wys, dl) {
  const B0 = progBryly(p, wys);
  let poziom = 3, B = p.b2;
  if (dl >= p.b2 + pasListy(p.b2)) { poziom = 2; B = p.b1; }
  if (dl >= p.b1 + pasListy(p.b1)) { poziom = 1; B = B0; }
  if (dl >= B0 + pasListy(B0)) { cel.blizsza = 0; cel.dalsza = -1; cel.prog = B0; return cel; }
  cel.blizsza = poziom; cel.prog = B;
  cel.dalsza = dl > B - pasListy(B) ? poziom - 1 : -1;
  return cel;
}

// Progi list widocznych NA KARCIE (x: b2, y: b1, z: k0, w: b0min). `metropolia21.js` wpisuje je przy zatwierdzeniu
// przebudowy — karta i listy mają zawsze ten sam komplet. Nigdy same zera (pułapka 46 reguły `webgpu-tsl`).
const P0 = progiLod({}, LOD_DOMOW.wierszeDomyslne);
export const PROGI_LOD_DOMOW = uniform(new Vector4(P0.b2, P0.b1, P0.k0, P0.b0min)).setName('progiLodDomow21');

// ── TSL ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Odległość oka od środka egzemplarza (pozycja względem początku siatki; three składa macierz w double). */
export const odlegloscOka = (srodek) => length(modelViewMatrix.mul(vec4(srodek, 1)).xyz);
/** Postęp przenikania przez próg `B`: 0 — bliższa postać cała, 1 — dalsza cała. */
export function przenikanie(odl, B) {
  const w = max(B.mul(LOD_DOMOW.pas), LOD_DOMOW.pasMin);
  return smoothstep(B.sub(w), B.add(w), odl);
}
/** Próg model daleki / bryła (TSL), `wys` — wysokość domu. */
export const progBrylyTSL = (wys) => max(PROGI_LOD_DOMOW.w, min(float(LOD_DOMOW.granica), PROGI_LOD_DOMOW.z.mul(wys)));
/** Zanikanie bryły przed końcem zasięgu (TSL): 0 — cała, 1 — nie ma. `dach`, `dominanta` — znaczniki 0 / 1. */
export function zanikKonca(odl, wys, dach, dominanta) {
  const L = LOD_DOMOW;
  const dom = min(float(L.koniecMax), wys.mul(L.koniecB).add(L.koniecA));
  const E = mix(mix(dom, min(dom, float(L.koniecDach)), dach), wys.mul(L.koniecDominanty), dominanta).sub(L.zapas);
  return smoothstep(E.mul(1 - L.koniecPas), E, odl);
}
/** Para (od bliższej, od dalszej) → mnożnik bryły w wierzchołku: 0 zwija egzemplarz, którego nie widać wcale. */
export const widocznoscLod = (zanik) => step(.0005, zanik.x).mul(step(zanik.y, .9995));
/** Fragment: piksel należy do tej postaci, gdy szum piksela leży w [od dalszej, od bliższej). Wzór szumu jest wspólny
 *  dla obu postaci domu, więc razem pokrywają każdy piksel dokładnie raz. Wołać na początku `colorNode`. */
export function maskaLod(zanik) {
  const n = fract(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189));
  Discard(n.greaterThanEqual(zanik.x).or(n.lessThan(zanik.y)));
}
/** Znacznik z ujemnej wartości pola egzemplarza (bryły: szerokość — bliźniak TN2, głębokość — dominanta, wysokość — dach). */
export const ujemne = (v) => step(v, -1e-4);

// ── ZIELEŃ ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// Drzewa i trawniki kończą się bliżej niż domy (1,6–3 km). Zamiast wyskakiwać na końcu zasięgu, pojawiają się na
// ostatnich `pas` zasięgu: drzewo wzorem szumu (jego shader i tak odrzuca piksele listowia), trawnik rośnie od środka.
// Listy sięgają o `zapas` dalej niż zasięg widoczności (`zasiegListyZieleni`), żeby egzemplarz był w liście, zanim
// zacznie być widać. Zapas równa się drodze oka między przebudowami (`LOD_DOMOW.zapas`): przy połowie sprawdzian
// kroku przebudowy pokazywał znów wyskakujące kępy (0,7% pikseli kadru wobec 0,1%), a pełny zapas to ok. 10% czasu
// przebudowy list więcej (drzewa w pasie 260 m).
// Klasa nasadzenia jedzie w polu losu drzewa: los (< 19) + KLASA_DRZEWA · klasa.
export const ZIELEN_21 = Object.freeze({
  drzewa: Object.freeze([2590, 1630, 2190, 3040]),   // zasięg [m] według klasy: 0 skwer, 1 drzewa przy chodniku, 2 szpaler, 3 klin
  sad: 2030,        // drzewa posadzone na modelach (ogrody dachów, aleja pasażu) — los ujemny
  trawnik: 1860,
  pas: .12,
  zapas: 260
});
export const KLASA_DRZEWA = 32;
export const zasiegListyZieleni = (E) => E + ZIELEN_21.zapas;
/** Los drzewa bez klasy nasadzenia (TSL) — kształt korony zależy od niego, nie od klasy. */
export const losDrzewa = (aw) => aw.sub(floor(max(aw, 0).div(KLASA_DRZEWA)).mul(KLASA_DRZEWA));
/** Zanikanie drzewa przed końcem zasięgu (TSL, wierzchołek): 0 — całe, 1 — nie ma. `a` — pole `miejsceTN` egzemplarza. */
export function zanikDrzewa(a) {
  const Z = ZIELEN_21, k = floor(max(a.w, 0).div(KLASA_DRZEWA));
  const nasadzenie = float(Z.drzewa[0]).add(step(.5, k).mul(Z.drzewa[1] - Z.drzewa[0])).add(step(1.5, k).mul(Z.drzewa[2] - Z.drzewa[1]))
    .add(step(2.5, k).mul(Z.drzewa[3] - Z.drzewa[2]));
  const E = mix(nasadzenie, float(Z.sad), step(a.w, -.01));
  return smoothstep(E.mul(1 - Z.pas), E, odlegloscOka(a.xyz));
}
/** Zanikanie trawnika (TSL, wierzchołek): 0 — cały, 1 — zwinięty do środka. */
export const zanikTrawnika = (srodek) => smoothstep(ZIELEN_21.trawnik * (1 - ZIELEN_21.pas), ZIELEN_21.trawnik, odlegloscOka(srodek));
