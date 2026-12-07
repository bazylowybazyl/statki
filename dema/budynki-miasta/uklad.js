// Budynki miasta — UKŁAD MIASTA Z BRYŁ (krok 3a): gdzie stoi który klocek. Czysty JS (przeglądarka i Node), bez three
// i bez Math.random — wynik jest funkcją rekordu miasta i jego celów oblężenia.
//
// Wejście: rekord miasta jak z `planetCities` (`src/3d/planetGen/planetGenCities.js`: `radiusKm`, `sea` — jednostkowy
// [wschód, północ] ku morzu, `rot` — kąt głównej siatki ulic [rad], `seed` 0…1000, `style` ziemski | neon | monument,
// `capital`) i cele z `cityTargets([rekord], rKm)` (`planetGenSiege.js`: `local` [km], `radiusKm`, `rot`, `kind`).
// Wyjście w METRACH w płaszczyźnie stycznej w środku miasta: x = wschód, y = północ (= świat dema: X, Y, Z w górę).
//
// Zasady układu (miasto z OSIEDLI, nie z pojedynczych klocków):
//  - siatka ulic obrócona o `rot`, oczko = kwartał 224 × 154 m + ulica (`ULICA`); długi bok kwartału wzdłuż osi u;
//    oczka łączą się w BLOKI 3 × 3 (krata bloków: środek bloku = oczko (3a, 3b)); blok mieści jeden kompleks
//    (płyta 720 × 516 m), jedną arkologię albo osiedle kwartałów;
//  - DZIELNICE: komórki Voronoia wokół punktów z haszu ziarna (krata ~3 × 2,6 km z przesunięciem), blok należy do
//    dzielnicy najbliższego punktu. Dzielnica ma swój zestaw kształtów: jedną odmianę kompleksu (w śródmieściu czasem
//    drugą), dwie odmiany kwartału i odmianę arkologii (obrót 0 / π kompleksu, zespołu i osiedla kwartałów —
//    z haszu bloku / pola / grupy, arkologii — dzielnicy) — sąsiednie dzielnice dostają inne odmiany
//    kompleksu i kwartału (wybór z pominięciem odmian sąsiadów). Zespół 2 × 2 ma kształt kompleksu dzielnicy;
//  - ALEJE między dzielnicami: na granicy dwóch dzielnic dalsza od środka (większe ρ) oddaje skrajny rząd oczek
//    bloku — zostaje pusty pas (aleja) szerszy niż zwykła ulica;
//  - typ dzielnicy z ρ jej środka (odległość w promieniach obrysu) i stylu (`STYLE_UKLADU`): śródmieście — kompleksy
//    gęsto, arkologia w bloku najbliżej punktu dzielnicy; mieszkaniowa — osiedla kwartałów i dominanta: zespół
//    kompleksów wokół bloku najbliżej środka dzielnicy albo (`domZespol`) zespół 2 × 2; obrzeża — same osiedla
//    kwartałów (najmniejszy wzór 3 × 2), rzadko puste bloki (zieleń);
//  - osiedle kwartałów = blok w jednym z wzorów (pełny 3 × 3, pierścień wokół placu, 3 × 2 / 2 × 3 z pasem zieleni),
//    jedna odmiana i obrót na cały blok;
//  - bloki niepełne (pole celu, brzeg, aleja, obrys): wolne oczka idą do puli dzielnicy; z puli ZESPOŁY 2 × 2
//    (płyta 470 × 336 m, 3–5 wież kształtu kompleksu dzielnicy) na jednej kracie 2 × 2 dzielnicy — przy kapitolu
//    zawsze, przy celach w śródmieściu zawsze, poza tym z prawdopodobieństwem stylu; reszta puli — spójne grupy
//    kwartałów jednej odmiany, oczko samotne puste. POJEDYNCZYCH WIEŻ w układzie nie ma;
//  - obwiednia wysokości: kompleks / zespół dostaje mnożnik k wysokości nad podium (najwyższy przy środku dzielnicy,
//    niższy ku skrajom, `WYSOKOSC`), reszta klocków 1;
//  - zapas bez modeli kompleksów / zespołów (`opcje.kompleksy` / `opcje.zespoly = false`): 4–5 / 3–4 wieże tej samej
//    odmiany na oczkach bloku;
//  - od strony morza brzeg = cięciwa koła miasta w odległości `brzeg.d` od środka (za najdalszym ku morzu celem); wzdłuż
//    niego pas nabrzeży (płyta 140 × 300 m, przód +X modelu ku morzu), pas oczek przy brzegu wolny;
//  - pod celami oblężenia wolne pole o promieniu celu; cele w swoich `local` z obrotem `rot`;
//  - monument: szeroka aleja od kapitolu (wprost od jego przodu +X, przez siatkę; oczka, które jej dotykają, puste),
//    punkty dzielnic odbite lustrzanie względem osi alei, decyzje bloków z haszu bloku-odbicia (zabudowa prawie
//    symetryczna), pełne bloki wzdłuż alei (do `pasAlei` od osi) — kompleksy po obu stronach;
//  - ziarno świateł z haszu oczka / bloku i ziarna miasta;
//  - tryb `lz` (`opcje.lz`, budowle łączone z kupionego generatora): przetworzenie gotowych pozycji na końcu —
//    kwartały, zespoły 2 × 2, kompleksy i arkologie (bloki 3 × 3) → budowle 1 × 1, 2 × 1, 2 × 2 oczka (`LZ`,
//    `budowleLaczone`); reszta układu bez zmian.

/** Kwartał (rzut modelu `kwartal-*`): długość wzdłuż X modelu, głębokość wzdłuż Y. */
export const KWARTAL = Object.freeze({ dl: 224, gl: 154 });
/** Szerokość ulicy między oczkami [m]. */
export const ULICA = 26;
/** Oczko siatki [m]: wzdłuż osi u (długi bok kwartału) i v. */
export const OCZKO = Object.freeze([KWARTAL.dl + ULICA, KWARTAL.gl + ULICA]);
/** Nabrzeże: płyta (głębokość ku morzu × długość wzdłuż brzegu), odstęp między płytami. Początek modelu = środek płyty. */
export const NABRZEZE = Object.freeze({ gl: 140, dl: 300, odstep: 14 });
/** Arkologia i kompleks zajmują blok oczek (u × v). */
export const BLOK_ARKOLOGII = Object.freeze([3, 3]);
export const BLOK = 3;
/** Rzut kompleksu (płyta modelu `kompleks-*`): długość wzdłuż X modelu (= u), głębokość wzdłuż Y (= v) [m]. */
export const RZUT_KOMPLEKSU = Object.freeze({ dl: 720, gl: 516 });
/** Rzut zespołu (płyta modelu `zespol-*`, blok 2 × 2 oczka 500 × 360 m) [m]. */
export const RZUT_ZESPOLU = Object.freeze({ dl: 470, gl: 336 });
/** Rzut płyty rodzajów trafianych wg rzutu (`szkodaKlocka`). */
export const RZUT_RODZAJU = Object.freeze({ kompleks: RZUT_KOMPLEKSU, zespol: RZUT_ZESPOLU });
/**
 * Obwiednia wysokości dzielnicy (mnożnik k wysokości nad podium 16 m — materiał partii): kompleks / zespół przy środku
 * dzielnicy `max`, na jej skraju `max − spadek`, rozrzut z haszu ±`rozrzut`, w granicach `min`…`max`.
 */
export const WYSOKOSC = Object.freeze({ min: 0.78, max: 1.0, spadek: 0.22, rozrzut: 0.04, podium: 16 });
/** Promień „zasięgu” klocka [m] (trafienia: odległość środka − ½ promienia; kompleks — rzut, `miasto.js`). */
export const PROMIEN_RODZAJU = Object.freeze({ wieza: 75, kwartal: 135, arkologia: 250, nabrzeze: 165, kompleks: 442, zespol: 289, ccg: 90 });
/** Rodzaje klocków (nazwy plików `<rodzaj>[-<zestaw>]-NN`; `lz` — budowla łączona, plik z pola `model`). */
export const RODZAJE_KLOCKOW = Object.freeze(['wieza', 'arkologia', 'kwartal', 'nabrzeze', 'kompleks', 'zespol', 'ccg', 'lz']);
/**
 * Tryb `lz` — BUDOWLE ŁĄCZONE z kupionego generatora (umowa `ccg-2`, `opcje.lz = { modele }` ze spisu
 * `lz/spis.json`): pozycje `kwartal`, `zespol`, `kompleks`, `arkologia` zastąpione budowlami na oczkach siatki.
 * Rodzaje budowli (`rodzaj` i `oczka` [u, v] modelu): `kwartal` i `landmark` [1, 1], `megabudynek` [2, 1] albo [2, 2],
 * `centrum` [2, 2]. Prawdopodobieństwa: `landmarkS` — kwartał śródmieścia jako landmark; `centrum` — pole 2 × 2
 * (zespół, narożnik bloku) jako centrum wg położenia; `zespol` — wagi wariantów pola 2 × 2 poza centrum
 * (megabudynek 2 × 2, dwa 2 × 1, 2 × 1 + dwa kwartały, cztery kwartały); `blok` — wagi wzorów bloku 3 × 3 kompleksu
 * (a: 2 × 2 w narożniku + 2 × 1 + trzy kwartały, b: landmark w środku + osiem kwartałów, c: dwa 2 × 1 + pięć
 * kwartałów), `arkologia` — to samo dla arkologii.
 */
export const LZ = Object.freeze({
  landmarkS: 0.012,
  centrum: Object.freeze({ kapitol: 0.6, srodmiescie: 0.45, mieszkaniowa: 0.08, obrzeza: 0.03 }),
  zespol: Object.freeze([0.3, 0.15, 0.3, 0.25]),
  blok: Object.freeze([0.5, 0.1, 0.4]),
  arkologia: Object.freeze([0.75, 0.25, 0])
});
/**
 * PRÓBA wież z kupionego generatora (`ccg.js`, `?ccg=1|2`): siatka wież w polu płyty zespołu (4 × 3, krok 117 × 112 m)
 * i — w trybie 2 — kompleksu (6 × 4, krok 117 × 125 m), w układzie bloku z jego obrotem; odmiana 1…`odmian`, obrót
 * własny 0 / 90 / 180 / 270° i ziarno — z haszu położenia. Trafienie: jak klocek o promieniu `PROMIEN_RODZAJU.ccg`
 * (odległość środka − 45 m).
 */
export const CCG = Object.freeze({ odmian: 5, zespol: { n: [4, 3], krok: [117, 112] }, kompleks: { n: [6, 4], krok: [117, 125] } });
export const ODMIAN = 8;
/** Krata punktów dzielnic [m] (wzdłuż, w poprzek osi kraty) i rozrzut punktu (ułamek kroku). */
export const DZIELNICA = Object.freeze({ krokA: 3000, krokB: 2600, rozrzut: 0.34 });

/**
 * Styl miasta. Strefy w promieniach obrysu ρ: `srodek` (śródmieście), `pas` (koniec dzielnic mieszkaniowych).
 * Prawdopodobieństwa na blok: `arko` — arkologia jako środek dzielnicy śródmiejskiej, `kompS` — kompleks
 * w pełnym bloku śródmieścia, `kompMaks` — największy zespół kompleksów wokół dominanty dzielnicy mieszkaniowej
 * (zespół 2…kompMaks), `drugiKompleks` — dzielnica śródmiejska
 * z drugą odmianą kompleksu, `domZespol` — dominanta dzielnicy mieszkaniowej jako zespół 2 × 2 zamiast zespołu
 * kompleksów, `zespS` / `zespM` — pole 2 × 2 z puli bloków niepełnych jako zespół w śródmieściu / dzielnicy
 * mieszkaniowej, `zespKapitol` — pola 2 × 2 do tej odległości od pola kapitolu zawsze zespołami [m], `zielenS` / `zielenM` — pusty blok
 * (park), `zielenBrzeg` — pusty blok na skraju obrysu (rośnie liniowo od `pas` do 1), `aleja` — szerokość alei od
 * kapitolu [m] (0 — bez alei), `pasAlei` — kompleksy wzdłuż alei do tej odległości od osi [m].
 */
export const STYLE_UKLADU = Object.freeze({
  neon: { srodek: 0.45, pas: 0.75, arko: 0.75, kompS: 0.85, kompMaks: 6, drugiKompleks: 0.5, domZespol: 0.2, zespS: 1, zespM: 0.3, zespKapitol: 1200, zielenS: 0.03, zielenM: 0.06, zielenBrzeg: 0.22, aleja: 0, pasAlei: 0 },
  ziemski: { srodek: 0.25, pas: 0.62, arko: 0.35, kompS: 0.45, kompMaks: 3, drugiKompleks: 0.2, domZespol: 0.4, zespS: 0.8, zespM: 0.12, zespKapitol: 1000, zielenS: 0.08, zielenM: 0.1, zielenBrzeg: 0.28, aleja: 0, pasAlei: 0 },
  monument: { srodek: 0.24, pas: 0.62, arko: 0.25, kompS: 0.35, kompMaks: 3, drugiKompleks: 0, domZespol: 0.4, zespS: 0.8, zespM: 0.12, zespKapitol: 1000, zielenS: 0.1, zielenM: 0.1, zielenBrzeg: 0.26, aleja: 320, pasAlei: 1400 }
});

import { osSiatki, ZAPAS_NABRZEZNEJ } from '../../src/game/cityPlan/siatkaMiasta.js';
import { zabudujStrefe, KATALOG_STREF } from '../../src/game/cityPlan/zabudowaStrefy.js';
import { zabudujStrefeLukami } from '../../src/game/cityPlan/zabudowaLukow.js';
import { ramkaKsztaltu } from '../../src/game/cityPlan/ksztalty.js';
import { POZIOMY_ZABUDOWY, ODMIANY_KWARTALU, poziomMiejsca, parametryPoziomu, szablonKwartalu } from '../../src/game/cityPlan/poziomyZabudowy.js';

/**
 * PIERZEJA GIĘTA (zabudowa łukami, `src/game/cityPlan/zabudowaLukow.js`): elementy `pierzeja` ze spisu `lz` (umowa
 * `ccg-2`, pole `luk`: { yF, xMin, xMax }, `klasa` n / w / h) → katalog { klocek, klasa, dl, gl, yF, xMin, xMax, idx }.
 * Spis bez elementów → [] (zabudowa łukami wyłączona — strefy jak dotąd).
 */
export function katalogPierzei(modele) {
  const out = [];
  (Array.isArray(modele) ? modele : []).forEach((m, idx) => {
    if (m?.rodzaj !== 'pierzeja' || !m.luk || !Array.isArray(m.rzut)) return;
    out.push({ klocek: m.nazwa, klasa: m.klasa || 'n', dl: Number(m.rzut[0]), gl: Number(m.rzut[1]), yF: Number(m.luk.yF), xMin: Number(m.luk.xMin), xMax: Number(m.luk.xMax), idx });
  });
  return out.filter((e) => e.dl > 0 && e.gl > 0 && Number.isFinite(e.yF) && e.xMax > e.xMin);
}
/** Rekord pozycji elementu pierzei giętej z budynku `zabudujStrefeLukami` (bez losowego obrotu — front patrzy na ulicę). */
function pozycjaPierzei(b, kat, ziarno, dzielnica, strefa) {
  const hx = Math.round(b.x), hy = Math.round(b.y);
  const e = kat.find((q) => q.klocek === b.klocek);
  return {
    rodzaj: 'lz', lz: 'pierzeja', model: b.klocek, odmiana: (e ? e.idx : 0) + 1, x: b.x, y: b.y, obrot: b.obrot,
    ziarno: +h01(ziarno, 37, hx, hy).toFixed(5), r: Math.round(0.5 * Math.hypot(b.dl, b.gl)), dzielnica, k: 1,
    rzut: [b.dl, b.gl], oczka: [0, 0], pierzeja: true, strefa, rola: b.rola, luk: b.luk
  };
}
/** Rekord pozycji elementu z szablonu kwartału (układ oczka) postawionego w (cx, cy) z obrotem `ob`. */
function pozycjaZSzablonu(q, cx, cy, ob, dzielnica, ziarno) {
  const c = Math.cos(ob), s = Math.sin(ob);
  const x = cx + q.x * c - q.y * s, y = cy + q.x * s + q.y * c;
  const hx = Math.round(x), hy = Math.round(y);
  return {
    rodzaj: 'lz', lz: 'pierzeja', model: q.klocek, odmiana: (q.idx ?? 0) + 1, x: +x.toFixed(2), y: +y.toFixed(2), obrot: +(q.obrot + ob).toFixed(5),
    ziarno: +h01(ziarno, 37, hx, hy).toFixed(5), r: Math.round(0.5 * Math.hypot(q.dl, q.gl)), dzielnica, k: 1,
    rzut: [q.dl, q.gl], oczka: [0, 0], pierzeja: true, rola: q.rola, luk: q.luk
  };
}
/** Klucz szablonu kwartału z elementów (`szablonKwartalu` — poziom i odmiana modulo `ODMIANY_KWARTALU`). */
const kluczSzablonu = (lv, odmiana) => `${lv}|${((odmiana % ODMIANY_KWARTALU) + ODMIANY_KWARTALU) % ODMIANY_KWARTALU}`;
/** Czy strefa leży przy rondzie planu (ramka reszty bliżej środka ronda niż jego większa półoś + `zapas`). */
export function strefaPrzyRondzie(ksztalt, ronda, zapas = 80) {
  if (!ronda?.length) return false;
  const r = ramkaKsztaltu(ksztalt);
  for (const q of ronda) {
    const dx = Math.max(r.x0 - q.x, 0, q.x - r.x1), dy = Math.max(r.y0 - q.y, 0, q.y - r.y1);
    if (dx * dx + dy * dy < (Math.max(q.a, q.b) + zapas) ** 2) return true;
  }
  return false;
}
/**
 * Czy strefa leży przy ŁUKU planu, po którym idzie zabudowa łukami: rondo (`strefaPrzyRondzie`), koło węzła
 * wielopoziomowego (promień rzutu + pół autostrady + `zapas`) albo pierścień placu centralnego (droga placu + `zapas`).
 */
export function strefaPrzyLuku(ksztalt, plan, zapas = 80) {
  if (strefaPrzyRondzie(ksztalt, plan?.ronda, zapas)) return true;
  const r = ramkaKsztaltu(ksztalt);
  const odl = (x, y) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));
  for (const w of plan?.wezly || []) if (odl(w.x, w.y) < w.r + 45 + zapas) return true;
  const pl = plan?.plac;
  if (pl && Number.isFinite(pl.rDrogi) && odl(pl.x, pl.y) < pl.rDrogi + zapas) return true;
  return false;
}

// ------------------------------------------------------------------------------------------------ hasze

/** Hasz 32-bitowy z liczb całkowitych (bez Math.random). */
function h32(a, b = 0, c = 0, d = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h ^ (b | 0), 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h ^ (c | 0), 0x27d4eb2f);
  h ^= h >>> 15; h = Math.imul(h ^ (d | 0), 0x165667b1);
  h ^= h >>> 16;
  return h >>> 0;
}
/** Hasz 0…1. */
const h01 = (a, b, c, d) => h32(a, b, c, d) / 4294967296;

/** Odmiana 1…8 z haszu `h`, inna niż w zbiorze `zakazane` (gdy się nie da — pierwsza z haszu). */
function odmianaBez(h, zakazane) {
  const s = Math.floor(h * ODMIAN) % ODMIAN;
  for (let k = 0; k < ODMIAN; k++) {
    const o = 1 + (s + k * 3) % ODMIAN;          // krok 3 (względnie pierwszy z 8) — permutacja odmian
    if (!zakazane.has(o)) return o;
  }
  return 1 + s;
}

/** Wzory osiedla kwartałów w bloku: lista oczek (du, dv ∈ −1…1). */
const WSZYSTKIE = [];
for (let du = -1; du <= 1; du++) for (let dv = -1; dv <= 1; dv++) WSZYSTKIE.push([du, dv]);
const WZORY_OSIEDLA = Object.freeze([
  WSZYSTKIE,                                              // pełny 3 × 3
  WSZYSTKIE.filter(([u, v]) => u || v),                   // pierścień wokół placu
  WSZYSTKIE.filter(([, v]) => v !== 1),                   // 3 × 2 + pas zieleni
  WSZYSTKIE.filter(([, v]) => v !== -1),
  WSZYSTKIE.filter(([u]) => u !== 1),                     // 2 × 3 + pas zieleni
  WSZYSTKIE.filter(([u]) => u !== -1)
]);
const WZORY_OBRZEZY = Object.freeze([                    // najmniejszy wzór 3 × 2 / 2 × 3 (zwarte przedmieścia)
  WSZYSTKIE.filter(([, v]) => v !== 1),
  WSZYSTKIE.filter(([, v]) => v !== -1),
  WSZYSTKIE.filter(([u]) => u !== 1),
  WSZYSTKIE.filter(([u]) => u !== -1),
  WSZYSTKIE
]);

// ------------------------------------------------------------------------------------------------ układ

/**
 * Układ miasta. `miasto` — rekord miasta, `cele` — `cityTargets` tego miasta (pole `city` pomijane: wszystkie cele
 * z listy należą do miasta), `opcje.kompleksy` / `opcje.zespoly` — false: bez modeli kompleksów / zespołów (zapas:
 * grupa wież). Wynik:
 * {
 *   R,                          promień zabudowy [m]
 *   obrys: Float32Array(64),    promień obrysu [m] w kącie 2πk / 64 (od osi x)
 *   brzeg: { s: [sx, sy], d },  kierunek ku morzu i odległość linii brzegu od środka [m] (ląd: x·s < d)
 *   siatka: { u: [ux, uy], v: [vx, vy], oczko: [ou, ov] },
 *   pozycje: [{ rodzaj, odmiana 1…8, x, y, obrot [rad], ziarno 0…1, r [m], dzielnica (id; nabrzeże −1),
 *               k — mnożnik wysokości nad podium (kompleks, zespół 0,78…1; reszta 1) }],
 *   dzielnice: [{ id, typ: 'srodmiescie' | 'mieszkaniowa' | 'obrzeza', x, y, rho, obrot, kompleks: [odmiany],
 *                 kwartal: [odmiany], arkologia, bloki }],
 *   aleje: [[x, y], …]          środki oczek alei między dzielnicami — tylko w zabudowie (zajęte oczko w sąsiedztwie 8)
 *   cele: [{ id, kind, x, y, obrot, r, shield [m] }],
 *   aleja: null | { x0, y0, dx, dy, szer }   (monument)
 *   liczby: { wieza, arkologia, kwartal, nabrzeze, kompleks, zespol, puste, aleje, oczka, dzielnice
 *             [, ccg] [, lz: { razem, rodzaje: { kwartal, landmark, megabudynek, centrum }, modele: { nazwa: n } }] }
 *   [lzUwaga]                   tryb lz: null albo powód wyłączenia (brak kwartałów w tabeli)
 * }
 * `opcje.lz = { modele }` (spis umowy `ccg-2`): tryb budowli łączonych — pozycje `kwartal` / `zespol` / `kompleks` /
 * `arkologia` zastąpione pozycjami `rodzaj: 'lz'` ({ lz: rodzaj modelu, model: nazwa, odmiana: indeks w tabeli + 1,
 * rzut [dl, gl], oczka [nu, nv], k 1 }); `ccg` wtedy pomijane. Bez `opcje.lz` wynik bez zmian.
 * `opcje.plan` (wynik `planMiasta`, src/game/cityPlan/): zabudowa tylko na oczkach planu „zabudowa”. Bez niego wynik bez zmian.
 */
export function ukladMiasta(miasto, cele = [], opcje = {}) {
  const kompleksy = opcje.kompleksy !== false;
  const zespoly = opcje.zespoly !== false;
  const R = Math.max(500, (Number(miasto.radiusKm) || 9) * 1000);
  const styl = STYLE_UKLADU[miasto.style] ? miasto.style : 'neon';
  const P = STYLE_UKLADU[styl];
  const ziarno = Math.round((Number(miasto.seed) || 0) * 100) >>> 0;
  const sl = Math.hypot(miasto.sea?.[0] || 0, miasto.sea?.[1] || 0) || 1;
  const sx = (miasto.sea?.[0] ?? 1) / sl, sy = (miasto.sea?.[1] ?? 0) / sl;
  const rot = Number(miasto.rot) || 0;
  const ux = Math.cos(rot), uy = Math.sin(rot), vx = -uy, vy = ux;
  // — PLAN MIASTA (`opcje.plan`, wynik `planMiasta` z src/game/cityPlan/ dla tego samego rekordu i celów): oczko
  //   zabudowuje się tylko, gdy plan ma w nim użycie „zabudowa” (kod 1 w `UZYCIA` planu) — drogi szerokie, koła
  //   węzłów, działki, plac i woda planu zostają puste; bloki z takim oczkiem są niepełne jak przy polu celu. Bez
  //   `opcje.plan` wynik bez zmian (strażnik tests/ukladPlan.test.mjs). Plan musi stać na tej samej siatce.
  // AGENT: dopisane przez sesję gruntu i dróg (2026-12-03, na zgodę użytkownika) — przy zmianach reguł oczek tutaj
  //   ta sama zmiana w `src/game/cityPlan/siatkaMiasta.js` (reguła `plan-miasta`).
  const planOczka = opcje.plan ? opcje.plan.oczka : null;
  if (planOczka) {
    const [pu0, pu1] = opcje.plan.siatka.u;
    if (Math.abs(pu0 - ux) > 1e-9 || Math.abs(pu1 - uy) > 1e-9) throw new Error('ukladMiasta: plan z inną siatką (inny rekord miasta)');
  }
  const PLAN_ZABUDOWA = 1;
  const planZabudowa = (i, j) => {
    const { N: pn, W: pw, uzycie } = planOczka;
    if (i < -pn || i > pn || j < -pn || j > pn) return false;
    return uzycie[(i + pn) * pw + (j + pn)] === PLAN_ZABUDOWA;
  };
  const [OU, OV] = OCZKO;
  // — SIATKA GĘSTA planu (`plan.siatka.linie`): linie między blokami o szerokości drogi (`osSiatki`), oczka w ich
  //   położeniach; dzielnice z położeń siatki stałej, bez oddawania rzędu oczek pod aleję (aleja leży na linii), pas
  //   brzegu do drogi nabrzeżnej — krok w krok jak `siatkaMiasta(…, { linie })`. Zabudowa gęsta: bez pustych bloków,
  //   wzorów z pasem zieleni i samotnych pustych oczek (zieleń — nazwane parki planu), działki z zabudową zastępczą.
  const gesta = !!(planOczka && opcje.plan.siatka.linie);
  const osU = osSiatki(OU, gesta ? opcje.plan.siatka.linie.u : []), osV = osSiatki(OV, gesta ? opcje.plan.siatka.linie.v : []);
  const mU = osU.m, mV = osV.m;

  // — obrys: koło z łagodnymi płatami (dwie harmoniczne z ziarna)
  const obrys = new Float32Array(64);
  const f1 = h01(ziarno, 11) * Math.PI * 2, f2 = h01(ziarno, 12) * Math.PI * 2, f3 = h01(ziarno, 13) * Math.PI * 2;
  for (let k = 0; k < 64; k++) {
    const t = (k / 64) * Math.PI * 2;
    obrys[k] = R * (0.93 + 0.05 * Math.sin(2 * t + f1) + 0.03 * Math.sin(3 * t + f2) + 0.02 * Math.sin(5 * t + f3));
  }
  const promienObrysu = (x, y) => {
    let t = Math.atan2(y, x) / (Math.PI * 2);
    t = (t - Math.floor(t)) * 64;
    const k0 = Math.floor(t) % 64, k1 = (k0 + 1) % 64, f = t - Math.floor(t);
    return obrys[k0] * (1 - f) + obrys[k1] * f;
  };

  // — cele w metrach
  const celeM = cele.map((t, i) => ({
    id: Number.isFinite(t.id) ? t.id : i, kind: t.kind,
    x: t.local[0] * 1000, y: t.local[1] * 1000, obrot: Number(t.rot) || 0,
    r: (Number(t.radiusKm) || 0.3) * 1000, shield: (Number(t.shieldKm) || 0) * 1000
  }));

  // — brzeg: za najdalszym ku morzu celem (z pasem nabrzeży), w granicach 0,55…0,92 promienia
  let dBrzeg = 0.55 * R;
  for (const c of celeM) dBrzeg = Math.max(dBrzeg, c.x * sx + c.y * sy + c.r + NABRZEZE.gl + 60);
  dBrzeg = Math.min(dBrzeg, 0.92 * R);
  if (planOczka && opcje.plan.brzeg && !opcje.plan.brzeg.morze) dBrzeg = Infinity;     // plan miasta bez morza: bez brzegu
  const lad = (x, y, zapas) => x * sx + y * sy < dBrzeg - zapas;

  // — aleja monumentu: od kapitolu wprost od jego przodu (+X budowli), szerokość `P.aleja` [m]
  let aleja = null;
  const kapitol = celeM.find((c) => c.kind === 'kapitol');
  if (P.aleja > 0 && kapitol) aleja = { x0: kapitol.x, y0: kapitol.y, dx: Math.cos(kapitol.obrot), dy: Math.sin(kapitol.obrot), szer: P.aleja };
  // oczko (środek x, y) dotyka alei: odległość od osi alei minus rzut połowy oczka na poprzek alei
  const naAlei = (x, y) => {
    if (!aleja) return false;
    const ax = x - aleja.x0, ay = y - aleja.y0;
    const nx = -aleja.dy, ny = aleja.dx;
    const wzdluz = ax * aleja.dx + ay * aleja.dy;
    const wpoprz = Math.abs(ax * nx + ay * ny);
    const rzut = (OU / 2 - ULICA / 2) * Math.abs(ux * nx + uy * ny) + (OV / 2 - ULICA / 2) * Math.abs(vx * nx + vy * ny);
    return wzdluz > 0 && wpoprz - rzut < aleja.szer / 2;
  };

  // — oczko: środek, rogi; wolne, gdy na lądzie z pasem nabrzeży, w obrysie, poza polem celów i aleją
  const srodekOczka = (i, j) => [mU(i) * ux + mV(j) * vx, mU(i) * uy + mV(j) * vy];
  const srodekStaly = (i, j) => [i * OU * ux + j * OV * vx, i * OU * uy + j * OV * vy];
  const polowaU = OU / 2, polowaV = OV / 2;
  // odległość punktu (px, py) od prostokąta oczka (i, j) w układzie siatki
  const odlOdOczka = (i, j, px, py) => {
    const lu = px * ux + py * uy - mU(i), lv = px * vx + py * vy - mV(j);
    const du = Math.max(0, Math.abs(lu) - polowaU + ULICA / 2), dv = Math.max(0, Math.abs(lv) - polowaV + ULICA / 2);
    return Math.hypot(du, dv);
  };
  const zasiegBrzegu = gesta
    ? Math.abs(KWARTAL.dl / 2 * (ux * sx + uy * sy)) + Math.abs(KWARTAL.gl / 2 * (vx * sx + vy * sy)) + ZAPAS_NABRZEZNEJ - NABRZEZE.gl - 24
    : Math.abs(polowaU * (ux * sx + uy * sy)) + Math.abs(polowaV * (vx * sx + vy * sy));
  const N = Math.ceil(R / Math.min(OU, OV)) + 2;
  const stanOczka = new Map();          // klucz i,j → { ok, rho, x, y } (ok = można zabudować)
  const klucz = (i, j) => `${i},${j}`;
  let oczka = 0;
  for (let i = -N; i <= N; i++) {
    for (let j = -N; j <= N; j++) {
      const [x, y] = srodekOczka(i, j);
      const rb = promienObrysu(x, y);
      const d = Math.hypot(x, y);
      if (d > rb + 0.5 * OU) continue;
      const rho = d / rb;
      let ok = rho <= 1;
      if (ok && !lad(x, y, zasiegBrzegu + NABRZEZE.gl + 24)) ok = false;
      if (ok) for (const c of celeM) if (odlOdOczka(i, j, c.x, c.y) < c.r + 18) { ok = false; break; }
      if (ok && naAlei(x, y)) ok = false;
      if (ok && planOczka && !gesta && !planZabudowa(i, j)) ok = false;
      if (ok) oczka++;
      stanOczka.set(klucz(i, j), { ok, rho, x, y });
    }
  }

  // — bloki 3 × 3: środek w oczku (3a, 3b); tylko bloki z co najmniej jednym wolnym oczkiem
  const A = Math.ceil(N / BLOK) + 1;
  const bloki = [];
  const blokWg = new Map();
  for (let a = -A; a <= A; a++) {
    for (let b = -A; b <= A; b++) {
      const oc = [];
      let wolnych = 0;
      for (const [du, dv] of WSZYSTKIE) {
        const i = a * BLOK + du, j = b * BLOK + dv;
        const s = stanOczka.get(klucz(i, j));
        const ok = !!(s && s.ok);
        if (ok) wolnych++;
        oc.push({ du, dv, i, j, s, ok });
      }
      if (!wolnych) continue;
      const [x, y] = srodekOczka(a * BLOK, b * BLOK);
      const [xs, ys] = srodekStaly(a * BLOK, b * BLOK);
      const blok = { a, b, x, y, xs, ys, oc, d: -1, ka: a, kb: b };
      bloki.push(blok);
      blokWg.set(klucz(a, b), blok);
    }
  }

  // — punkty dzielnic: krata w układzie (e1, e2) z przesunięciem co drugi rząd i rozrzutem z haszu; monument —
  //   układ alei (e1 wzdłuż osi), punkty po jednej stronie i ich odbicia (bliźniaki)
  const lustro = !!aleja;
  const o0 = lustro ? [aleja.x0, aleja.y0] : [0, 0];
  const e1 = lustro ? [aleja.dx, aleja.dy] : [ux, uy];
  const e2 = [-e1[1], e1[0]];
  const { krokA, krokB, rozrzut } = DZIELNICA;
  const punkty = [];
  const zasiegP = R * 1.35 + Math.hypot(o0[0], o0[1]);
  const MA = Math.ceil(zasiegP / krokA) + 1, MB = Math.ceil(zasiegP / krokB) + 1;
  for (let m = -MA; m <= MA; m++) {
    for (let n = lustro ? 0 : -MB; n <= MB; n++) {
      const ja = (h01(ziarno, 41, m, n) - 0.5) * 2 * rozrzut, jb = (h01(ziarno, 42, m, n) - 0.5) * 2 * rozrzut;
      const pa = (m + 0.5 * (n & 1) + ja) * krokA;
      const pb = lustro ? (n + 0.5 + jb * 0.7) * krokB : (n + jb) * krokB;
      for (const zn of lustro ? [1, -1] : [1]) {
        const x = o0[0] + e1[0] * pa + e2[0] * pb * zn, y = o0[1] + e1[1] * pa + e2[1] * pb * zn;
        if (Math.hypot(x, y) > R * 1.3) continue;
        punkty.push({ x, y, m, n, zn });
      }
    }
  }
  for (const bl of bloki) {
    let best = Infinity;
    for (let k = 0; k < punkty.length; k++) {
      const dd = (punkty[k].x - bl.xs) ** 2 + (punkty[k].y - bl.ys) ** 2;
      if (dd < best) { best = dd; bl.d = k; }
    }
  }
  // dzielnice: punkty z co najmniej jednym blokiem; id w kolejności punktów
  const dzielnice = [];
  const dzWg = new Map();
  for (const bl of bloki) {
    if (!dzWg.has(bl.d)) dzWg.set(bl.d, { pk: bl.d, bloki: [] });
    dzWg.get(bl.d).bloki.push(bl);
  }
  for (const pk of [...dzWg.keys()].sort((p, q) => p - q)) {
    const g = dzWg.get(pk), pt = punkty[pk];
    let cx = 0, cy = 0, w = 0;
    for (const bl of g.bloki) {
      const n = bl.oc.reduce((s, o) => s + (o.ok ? 1 : 0), 0);
      cx += bl.x * n; cy += bl.y * n; w += n;
    }
    cx /= w; cy /= w;
    const rho = Math.hypot(cx, cy) / promienObrysu(cx, cy);
    const typ = rho <= P.srodek ? 'srodmiescie' : rho <= P.pas ? 'mieszkaniowa' : 'obrzeza';
    const dz = { id: dzielnice.length, pk, m: pt.m, n: pt.n, zn: pt.zn, px: pt.x, py: pt.y, x: cx, y: cy, rho, typ, bloki: g.bloki, sasiedzi: new Set() };
    dzielnice.push(dz);
    g.dz = dz;
  }
  for (const bl of bloki) bl.dz = dzWg.get(bl.d).dz;
  // bliźniak (monument): dzielnica z odbitego punktu
  const dzPunktu = new Map(dzielnice.map((dz) => [`${dz.m},${dz.n},${dz.zn}`, dz]));
  for (const dz of dzielnice) dz.blizniak = lustro ? dzPunktu.get(`${dz.m},${dz.n},${-dz.zn}`) || null : null;
  // sąsiedztwo dzielnic przez bloki (4 kierunki)
  const SASIEDZI = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const bl of bloki) {
    for (const [da, db] of SASIEDZI) {
      const n = blokWg.get(klucz(bl.a + da, bl.b + db));
      if (n && n.dz !== bl.dz) { bl.dz.sasiedzi.add(n.dz); n.dz.sasiedzi.add(bl.dz); }
    }
  }

  // — zestaw kształtów dzielnicy: odmiany inne niż u sąsiadów (bliźniak monumentu dostaje to samo)
  for (const dz of dzielnice) {
    if (dz.kompleks) continue;
    const grupa = dz.blizniak ? [dz, dz.blizniak] : [dz];
    const zakazK = new Set(), zakazQ = new Set();
    for (const g of grupa) for (const s of g.sasiedzi) {
      if (grupa.includes(s) || !s.kompleks) continue;
      for (const o of s.kompleks) zakazK.add(o);
      zakazQ.add(s.kwartal[0]);
    }
    const hm = dz.m, hn = dz.n * (lustro ? 1 : 1);
    const kA = odmianaBez(h01(ziarno, 51, hm, hn), zakazK);
    const kompleks = [kA];
    if (dz.typ === 'srodmiescie' && h01(ziarno, 52, hm, hn) < P.drugiKompleks) kompleks.push(odmianaBez(h01(ziarno, 53, hm, hn), new Set([...zakazK, kA])));
    const q1 = odmianaBez(h01(ziarno, 54, hm, hn), zakazQ);
    const q2 = odmianaBez(h01(ziarno, 55, hm, hn), new Set([q1]));
    const arkologia = 1 + Math.floor(h01(ziarno, 56, hm, hn) * ODMIAN) % ODMIAN;
    const obrot = rot + (h01(ziarno, 57, hm, hn) < 0.5 ? 0 : Math.PI);
    for (const g of grupa) Object.assign(g, { kompleks, kwartal: [q1, q2], arkologia, obrot });
  }

  // — aleje między dzielnicami: dzielnica dalsza od środka oddaje skrajny rząd oczek bloku przy granicy
  const oddaje = (p, q) => (p.rho !== q.rho ? p.rho > q.rho : p.id > q.id);
  const aleje = [];
  let oczekAlei = 0;
  for (const bl of bloki) {
    for (const [da, db] of SASIEDZI) {
      const n = blokWg.get(klucz(bl.a + da, bl.b + db));
      if (!n || n.dz === bl.dz || !oddaje(bl.dz, n.dz) || gesta) continue;
      for (const o of bl.oc) {
        if ((da && o.du === da) || (db && o.dv === db)) {
          if (o.ok) { oczekAlei++; aleje.push([+o.s.x.toFixed(1), +o.s.y.toFixed(1), o.i, o.j]); }
          o.ok = false; o.aleja = true;
        }
      }
    }
  }

  // — klucz haszu bloku: monument — mniejszy z (blok, blok odbity względem osi alei), więc obie strony decydują tak samo
  if (lustro) {
    for (const bl of bloki) {
      const ax = bl.x - aleja.x0, ay = bl.y - aleja.y0;
      const w = ax * aleja.dx + ay * aleja.dy, p = ax * -aleja.dy + ay * aleja.dx;
      const rx = aleja.x0 + aleja.dx * w + aleja.dy * p, ry = aleja.y0 + aleja.dy * w - aleja.dx * p;
      const a2 = Math.round((rx * ux + ry * uy) / OU / BLOK), b2 = Math.round((rx * vx + ry * vy) / OV / BLOK);
      if (a2 < bl.a || (a2 === bl.a && b2 < bl.b)) { bl.ka = a2; bl.kb = b2; }
      bl.wzdluz = w; bl.wpoprz = Math.abs(p);
    }
  }

  // — siatka gęsta: zabudowa tylko na oczkach planu „zabudowa” (dzielnice policzone jak w planie, przed filtrem)
  if (gesta) for (const bl of bloki) for (const o of bl.oc) if (o.ok && !planZabudowa(o.i, o.j)) o.ok = false;
  // — bloki pełne; arkologia (śródmieście) i dominanta (mieszkaniowa) w pełnym bloku najbliżej punktu / środka dzielnicy
  for (const bl of bloki) bl.pelny = bl.oc.every((o) => o.ok);
  for (const dz of dzielnice) {
    const [tx, ty] = dz.typ === 'srodmiescie' ? [dz.px, dz.py] : [dz.x, dz.y];
    let best = Infinity;
    dz.srodkowy = null;
    for (const bl of dz.bloki) {
      if (!bl.pelny) continue;
      const dd = (bl.x - tx) ** 2 + (bl.y - ty) ** 2;
      if (dd < best) { best = dd; dz.srodkowy = bl; }
    }
  }

  // — zespoły kompleksów: kompleksy stoją na wspólnej kracie bloków (sąsiad dokładnie o 3 oczka = 750 m w u albo
  //   540 m w v, obrót dzielnicy 0 / π), więc kładki na poziomie podium łączą sąsiadów mostami nad ulicą w jedno
  //   osiedle. Śródmieście: pełny blok z prawdopodobieństwem `kompS` (gęsto — zespoły wychodzą same); mieszkaniowa:
  //   zespół 2…`kompMaks` pełnych bloków wokół dominanty (przeszukanie wszerz po blokach dzielnicy); monument: pełne
  //   bloki wzdłuż alei. Odmiana jedna na zespół (spójną grupę kompleksów dzielnicy).
  for (const bl of bloki) {
    const dz = bl.dz;
    // (siatka gęsta: bez arkologii — kwadrat 438 m na płycie bloku 720 × 516 zostawia pas pustej płyty; blok bierze kompleks)
    bl.arko = !gesta && bl.pelny && bl === dz.srodkowy && dz.typ === 'srodmiescie' && h01(ziarno, 58, dz.m, dz.n) < P.arko;
    const wzdluzAlei = lustro && P.pasAlei > 0 && bl.wzdluz > 0 && bl.wzdluz < 0.8 * R && bl.wpoprz < P.pasAlei;
    // przy kapitolu (do `zespKapitol` od krawędzi jego pola) pełny blok poza obrzeżami — zawsze kompleks (wysokie śródmieście)
    const przyKapitolu = kapitol && dz.typ !== 'obrzeza' && Math.hypot(bl.x - kapitol.x, bl.y - kapitol.y) - kapitol.r < P.zespKapitol;
    bl.komp = bl.pelny && !bl.arko && (wzdluzAlei || przyKapitolu || (dz.typ === 'srodmiescie' && h01(ziarno, 62, bl.ka, bl.kb) < P.kompS));
  }
  for (const dz of dzielnice) {
    if (dz.typ !== 'mieszkaniowa') continue;
    // dominanta-zespół 2 × 2 zamiast zespołu kompleksów: z prawdopodobieństwem `domZespol` albo gdy nie ma pełnego bloku
    dz.domZespol = !dz.srodkowy || h01(ziarno, 60, dz.m, dz.n) < P.domZespol;
    if (dz.domZespol) { if (dz.srodkowy) dz.srodkowy.doPuli = true; continue; }
    const K = Math.min(P.kompMaks, 2 + Math.floor(h01(ziarno, 59, dz.m, dz.n) * Math.max(1, P.kompMaks - 1)));
    const kolej = [dz.srodkowy], byly = new Set([dz.srodkowy]);
    let n = 0;
    for (let t = 0; t < kolej.length && n < K; t++) {
      const bl = kolej[t];
      bl.komp = true; n++;
      for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const s = blokWg.get(klucz(bl.a + da, bl.b + db));
        if (s && s.dz === dz && s.pelny && !s.arko && !byly.has(s)) { byly.add(s); kolej.push(s); }
      }
    }
  }
  for (const bl of bloki) {
    if (!bl.komp || bl.odmK) continue;
    const zespol = [bl];
    bl.odmK = -1;
    for (let t = 0; t < zespol.length; t++) {
      for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const s = blokWg.get(klucz(zespol[t].a + da, zespol[t].b + db));
        if (s && s.komp && !s.odmK && s.dz === bl.dz) { s.odmK = -1; zespol.push(s); }
      }
    }
    let k0 = zespol[0];
    for (const s of zespol) if (s.ka < k0.ka || (s.ka === k0.ka && s.kb < k0.kb)) k0 = s;
    const ks = bl.dz.kompleks;
    const odm = ks.length > 1 && h01(ziarno, 63, k0.ka, k0.kb) < 0.4 ? ks[1] : ks[0];
    for (const s of zespol) { s.odmK = odm; s.zespol = zespol.length; }
  }

  // — mnożnik wysokości (obwiednia dzielnicy): kompleks / zespół najwyższy przy środku dzielnicy, niższy ku skrajom,
  //   drobny rozrzut z haszu; reszta klocków 1
  for (const dz of dzielnice) {
    dz.rMax = 1;
    for (const bl of dz.bloki) dz.rMax = Math.max(dz.rMax, Math.hypot(bl.x - dz.x, bl.y - dz.y) + 0.5 * BLOK * OU);
  }
  const mnoznikWysokosci = (dz, x, y, h) => {
    const t = Math.min(1, Math.hypot(x - dz.x, y - dz.y) / dz.rMax);
    return Math.min(WYSOKOSC.max, Math.max(WYSOKOSC.min, WYSOKOSC.max - WYSOKOSC.spadek * t + (h - 0.5) * 2 * WYSOKOSC.rozrzut));
  };

  const pozycje = [];
  const liczby = { wieza: 0, arkologia: 0, kwartal: 0, nabrzeze: 0, kompleks: 0, zespol: 0, puste: 0, aleje: oczekAlei, oczka, dzielnice: dzielnice.length };
  const dodaj = (rodzaj, odmiana, x, y, obrot, hB, dz, k = 1) => {
    pozycje.push({ rodzaj, odmiana, x: +x.toFixed(2), y: +y.toFixed(2), obrot: +obrot.toFixed(5), ziarno: +hB.toFixed(5), r: PROMIEN_RODZAJU[rodzaj], dzielnica: dz, k: +k.toFixed(4) });
    liczby[rodzaj]++;
  };
  const puste = (n) => { liczby.puste += n; };
  // wolne oczka bloków niepełnych (i bloku dominanty-zespołu) — po dzielnicach; rozdział niżej (zespoły 2 × 2, kwartały)
  const pula = new Map(dzielnice.map((dz) => [dz, new Map()]));

  const kolejnosc = bloki.slice().sort((p, q) => p.a - q.a || p.b - q.b);
  for (const bl of kolejnosc) {
    const dz = bl.dz, { ka, kb } = bl;
    const h = (k) => h01(ziarno, k, ka, kb);
    const typ = dz.typ;
    // obrót 0 / π z haszu BLOKU (kompleks, osiedle kwartałów) — kładki kompleksu są symetryczne, styki zostają
    const obrotBloku = rot + (h(75) < 0.5 ? 0 : Math.PI);
    if (bl.pelny && !bl.doPuli) {
      if (bl.arko) {
        dodaj('arkologia', dz.arkologia, bl.x, bl.y, dz.obrot, h(61), dz.id);
        continue;
      }
      if (bl.komp) {
        const odm = bl.odmK;
        // ziarno egzemplarza z bloku (a, b), nie z klucza odbicia monumentu — każdy egzemplarz inny
        if (kompleksy) dodaj('kompleks', odm, bl.x, bl.y, obrotBloku, h01(ziarno, 64, bl.a, bl.b), dz.id, mnoznikWysokosci(dz, bl.x, bl.y, h(65)));
        else {
          // zapas bez modeli kompleksów: 4–5 wież tej samej odmiany w rogach bloku (+ środek)
          for (const o of bl.oc) {
            const rog = o.du !== 0 && o.dv !== 0, srodek = o.du === 0 && o.dv === 0;
            if (rog || (srodek && h(65) < 0.5)) dodaj('wieza', odm, o.s.x, o.s.y, obrotBloku, h01(ziarno, 66, o.i, o.j), dz.id);
            else puste(1);
          }
        }
        continue;
      }
      const zielen = typ === 'srodmiescie' ? P.zielenS : typ === 'mieszkaniowa' ? P.zielenM
        : P.zielenM + (P.zielenBrzeg - P.zielenM) * Math.min(1, Math.max(0, (dz.rho - P.pas) / Math.max(1e-3, 1 - P.pas)));
      if (!gesta && h(67) < zielen) { puste(9); continue; }
      const wzory = gesta ? [WSZYSTKIE] : typ === 'obrzeza' ? WZORY_OBRZEZY : WZORY_OSIEDLA;
      const wzor = wzory[Math.floor(h(68) * wzory.length) % wzory.length];
      const q = h(69) < 0.3 ? dz.kwartal[1] : dz.kwartal[0];
      const wz = new Set(wzor.map(([u, v]) => `${u},${v}`));
      for (const o of bl.oc) {
        if (wz.has(`${o.du},${o.dv}`)) dodaj('kwartal', q, o.s.x, o.s.y, obrotBloku, h01(ziarno, 37, o.i, o.j), dz.id);
        else puste(1);
      }
      continue;
    }
    // blok niepełny (pole celu, brzeg, aleja, obrys) albo dominanta-zespół: wolne oczka do puli dzielnicy
    for (const o of bl.oc) if (o.ok) pula.get(dz).set(klucz(o.i, o.j), o);
  }

  // — ZESPOŁY 2 × 2 i KWARTAŁY z puli dzielnicy. Zespoły dzielnicy stoją na jednej kracie 2 × 2 (parzystość oczek
  //   wybrana tak, żeby zmieściło się najwięcej pól) — sąsiednie zespoły są dokładnie o 500 m w u albo 360 m w v
  //   i stykają się kładkami. Pole 2 × 2 → zespół: przy kapitolu (do `zespKapitol` od krawędzi jego pola) zawsze
  //   (poza obrzeżami), przy innych celach w śródmieściu zawsze, poza tym z prawdopodobieństwem `zespS` / `zespM`;
  //   dominanta-zespół dzielnicy mieszkaniowej — pole najbliżej środka dzielnicy. Reszta puli: spójne grupy oczek
  //   (4-sąsiedztwo, także przez granice bloków) → kwartały jednej odmiany; grupa z jednego oczka — pusta (zieleń).
  for (const dz of dzielnice) {
    const pl = pula.get(dz);
    if (!pl.size) continue;
    const pola = (pi, pj) => {
      const lista = [];
      for (const o of pl.values()) {
        if (((o.i - pi) % 2 + 2) % 2 || ((o.j - pj) % 2 + 2) % 2) continue;
        if (gesta && (Math.round(o.i / BLOK) !== Math.round((o.i + 1) / BLOK) || Math.round(o.j / BLOK) !== Math.round((o.j + 1) / BLOK))) continue;
        const cz = [o, pl.get(klucz(o.i + 1, o.j)), pl.get(klucz(o.i, o.j + 1)), pl.get(klucz(o.i + 1, o.j + 1))];
        if (cz.every(Boolean)) lista.push(cz);
      }
      return lista;
    };
    let najlepsze = [], parz = 0;
    const PARZ = [[0, 0], [1, 0], [0, 1], [1, 1]];
    for (let t = 0; t < 4; t++) {
      const l = pola(...PARZ[t]);
      if (l.length > najlepsze.length) { najlepsze = l; parz = t; }
    }
    najlepsze.sort((p, q) => p[0].i - q[0].i || p[0].j - q[0].j);
    const typ = dz.typ;
    const pZ = typ === 'srodmiescie' ? P.zespS : typ === 'mieszkaniowa' ? P.zespM : 0;
    let dominanta = null;
    if (dz.domZespol && najlepsze.length) {
      let bd = Infinity;
      for (const cz of najlepsze) {
        const x = (cz[0].s.x + cz[3].s.x) / 2, y = (cz[0].s.y + cz[3].s.y) / 2;
        const d = Math.hypot(x - dz.x, y - dz.y);
        if (d < bd) { bd = d; dominanta = cz; }
      }
    }
    // zespoły dzielnicy (róg i, j): pole innej parzystości nie może dotykać postawionego (bez wspólnej kraty kładki
    // by się rozjechały) — |Δi| ≤ 2 i |Δj| ≤ 2 przy nieparzystym przesunięciu
    const postawione = [];
    const koliduje = (cz) => postawione.some(([i, j]) => {
      const di = cz[0].i - i, dj = cz[0].j - j;
      return Math.abs(di) <= 2 && Math.abs(dj) <= 2 && ((di & 1) || (dj & 1));
    });
    // przebieg 1: krata dzielnicy; przebieg 2: pola innych parzystości z resztek puli (wąskie pasy przy celach)
    const kolejka = najlepsze.slice();
    for (let t = 0; t < 4; t++) if (t !== parz) kolejka.push(null, ...pola(...PARZ[t]).sort((p, q) => p[0].i - q[0].i || p[0].j - q[0].j));
    let drugi = false;
    for (const cz of kolejka) {
      if (cz === null) { drugi = true; continue; }
      if (drugi && (!cz.every((o) => pl.has(klucz(o.i, o.j))) || koliduje(cz))) continue;
      const x = (cz[0].s.x + cz[3].s.x) / 2, y = (cz[0].s.y + cz[3].s.y) / 2;
      const hz = h01(ziarno, 72, cz[0].i, cz[0].j);
      let tak = cz === dominanta || hz < pZ;
      if (!tak && typ !== 'obrzeza') {
        for (const c of celeM) {
          const d = Math.hypot(x - c.x, y - c.y) - c.r;
          if ((c.kind === 'kapitol' && d < P.zespKapitol) || (typ === 'srodmiescie' && d < 600)) { tak = true; break; }
        }
      }
      if (!tak) continue;
      for (const o of cz) pl.delete(klucz(o.i, o.j));
      postawione.push([cz[0].i, cz[0].j]);
      const odm = dz.kompleks[0];
      const obrotPola = rot + (h01(ziarno, 76, cz[0].i, cz[0].j) < 0.5 ? 0 : Math.PI);
      if (zespoly) dodaj('zespol', odm, x, y, obrotPola, h01(ziarno, 73, cz[0].i, cz[0].j), dz.id, mnoznikWysokosci(dz, x, y, h01(ziarno, 74, cz[0].i, cz[0].j)));
      else {
        // zapas bez modeli zespołów: 3–4 wieże tej samej odmiany na oczkach pola
        for (let t = 0; t < 4; t++) {
          if (t === 3 && hz < 0.5) { puste(1); continue; }
          dodaj('wieza', odm, cz[t].s.x, cz[t].s.y, obrotPola, h01(ziarno, 35, cz[t].i, cz[t].j), dz.id);
        }
      }
    }
    // reszta puli: spójne grupy → kwartały (odmiana na grupę), pojedyncze oczka puste
    const widziane = new Set();
    const klucze = [...pl.keys()].sort();
    for (const k0 of klucze) {
      if (widziane.has(k0)) continue;
      const g = [pl.get(k0)];
      widziane.add(k0);
      for (let t = 0; t < g.length; t++) {
        for (const [da, db] of SASIEDZI) {
          const kk = klucz(g[t].i + da, g[t].j + db);
          if (!widziane.has(kk) && pl.has(kk)) { widziane.add(kk); g.push(pl.get(kk)); }
        }
      }
      if (g.length < 2 && !gesta) { puste(1); continue; }
      const q = h01(ziarno, 69, g[0].i, g[0].j) < 0.3 ? dz.kwartal[1] : dz.kwartal[0];
      const obrotGrupy = rot + (h01(ziarno, 77, g[0].i, g[0].j) < 0.5 ? 0 : Math.PI);
      for (const o of g) dodaj('kwartal', q, o.s.x, o.s.y, obrotGrupy, h01(ziarno, 37, o.i, o.j), dz.id);
    }
  }

  // — POZIOMY ZABUDOWY (`opcje.poziomy !== false`, tryb `lz` ze spisem z elementami pierzei klas n i w; prośba
  //   użytkownika 2026-12-06: „level 1 — niska, level 2 — średnia, level 3 — wysoka, level 4 — MEGA”): poziom miejsca
  //   maleje od środka: MEGA 4 — centrum (koło placu planu do `rCentrum`, bez planu — kapitol + zapas zespołów) i śródmieście,
  //   wysoka 3 — mieszkaniowa, średnia 2 — obrzeża do połowy pasa obrzeży (`rho` ≤ (pas + 1) / 2), niska 1 — skraj miasta. Pełne oczka poziomów 1–2 — kwartały z elementów (`szablonKwartalu`), budowle wielkie tylko
  //   na poziomie 4 (`budowleLaczone`), strefy nieregularne — łuki z klasami poziomu (niżej)
  const katPoziomow = opcje.lz && opcje.poziomy !== false ? katalogPierzei(opcje.lz.modele) : [];
  const poziomyMiasta = katPoziomow.some((e) => e.klasa === 'n') && katPoziomow.some((e) => e.klasa === 'w') ? (() => {
    const pl = opcje.plan?.plac;
    const centrum = pl && Number.isFinite(pl.rCentrum) ? { x: pl.x, y: pl.y, r: pl.rCentrum }
      : kapitol ? { x: kapitol.x, y: kapitol.y, r: kapitol.r + P.zespKapitol } : null;
    const kw = KATALOG_STREF.find((q) => q.siatka);
    const rhoSrednia = (P.pas + 1) / 2;
    return {
      centrum, rhoSrednia,
      poziom: (x, y, dzId) => poziomMiejsca(dzielnice[dzId], x, y, { centrum, rhoSrednia }),
      szablon: (lv, h) => szablonKwartalu(lv, h, katPoziomow, { dl: kw.dl, gl: kw.gl }),
      kwartal: { dl: kw.dl, gl: kw.gl }
    };
  })() : null;
  // WYPEŁNIENIA (`wypelnienia.js`): kwartały z szablonów (klucz szablonu → elementy w układzie oczka), strefy łuków
  const kwartalyElementow = [], strefyLukow = [], szablonyKwartalow = {};

  // — siatka gęsta: ZABUDOWA ZASTĘPCZA działek budowli szczególnych (do czasu modeli z Blendera) — kwartał dzielnicy
  //   na każdym oczku działki poza węzłem, kosmodromem (płyta lądowisk), placem i parkiem (pozycja z polem
  //   `zastepczy` = rodzaj działki); PIERZEJE planu — kwartał dzielnicy na gnieździe wzdłuż drogi poza siatką
  //   (`pierzeja: true`, obrót z gniazda)
  if (gesta) {
    const POMIN = new Set(['wezel', 'kosmodrom', 'plac', 'park']);
    const PLAN_DZIALKA = 4;
    const { N: pn, W: pw, uzycie, dzialka } = planOczka;
    liczby.zastepcze = {};
    liczby.pierzeje = 0;
    for (let i = -pn; i <= pn; i++) for (let j = -pn; j <= pn; j++) {
      const k = (i + pn) * pw + (j + pn);
      const d = dzialka[k];
      if (d < 0 || uzycie[k] !== PLAN_DZIALKA) continue;
      const dp = opcje.plan.dzialki[d];
      if (!dp || POMIN.has(dp.rodzaj)) continue;
      const bl = blokWg.get(klucz(Math.round(i / BLOK), Math.round(j / BLOK)));
      if (!bl) continue;
      const dz = bl.dz;
      const [x, y] = srodekOczka(i, j);
      const q = h01(ziarno, 69, i, j) < 0.3 ? dz.kwartal[1] : dz.kwartal[0];
      dodaj('kwartal', q, x, y, rot + (h01(ziarno, 77, i, j) < 0.5 ? 0 : Math.PI), h01(ziarno, 37, i, j), dz.id);
      pozycje[pozycje.length - 1].zastepczy = dp.rodzaj;
      liczby.zastepcze[dp.rodzaj] = (liczby.zastepcze[dp.rodzaj] || 0) + 1;
    }
    // gniazda wież w klinach (`rozmiar: 'wieza'`): w trybie budowli łączonych (`opcje.lz`) wieża kupionego
    // generatora `ccg` (odmiana i obrót 0 / π z haszu położenia; `opcje.kliny === false` — bez wież), w innych
    // trybach puste (bruk warstwy gruntu)
    const wiezeKlinow = !!opcje.lz && opcje.kliny !== false;
    liczby.wiezeKlinow = 0;
    // STREFY NIEREGULARNE planu (`plan.strefyZabudowy`, `strefyZabudowy.js`): ziemia bloku przecięta drogą ukośną, łukiem,
    // rondem, rzeką albo polem celu. Kwartały oczek zabudowy stawia siatka wyżej; reszta strefy (strefa minus komórki
    // tych oczek) zabudowuje się po krawędzi — `zabudujStrefe`: pierzeja styczna do łuku, narożniki, rzędy w głąb,
    // wieże w środku. Kwartał wchodzi tam, gdzie mieści się cały prostokąt, wieże kupionego generatora (`ccg`) —
    // przy `wiezeKlinow`; resztę strefy kryje płyta warstwy gruntu.
    const katalogStref = wiezeKlinow ? KATALOG_STREF : KATALOG_STREF.filter((k) => k.siatka);
    // ZABUDOWA ŁUKAMI (`opcje.luki !== false`, spis `lz` z elementami `pierzeja`): strefy PRZY RONDACH planu dostają pierzeję
    // giętą po łuku ronda i zaokrąglonych narożnikach, pierścień wewnętrzny i wieże w środku (`zabudowaLukow.js`);
    // pozostałe strefy nieregularne — jak dotąd (`zabudujStrefe`)
    const pierzejeLuku = opcje.lz && opcje.luki !== false ? katalogPierzei(opcje.lz.modele) : [];
    const wiezeLuku = wiezeKlinow ? KATALOG_STREF.filter((k) => !k.siatka) : [];
    liczby.strefy = { nieregularne: 0, budynki: 0, kwartaly: 0, wieze: 0, luki: 0, giete: 0 };
    // AGENT: WYPEŁNIENIA (`src/game/cityPlan/wypelnienia.js`): strefy zabudowane łukami i kwartały z szablonów idą do
    // wyniku (`wypelnienia`) — place, chodniki, trawa i place zabaw między budynkami liczą się z nich po układzie
    // POZIOMY ZABUDOWY (`poziomyMiasta`): KAŻDA strefa nieregularna zabudowuje się łukami według poziomu swojego miejsca
    // (klasy elementów z `POZIOMY_ZABUDOWY`, wieże tylko od poziomu wysokiego); bez poziomów — łuki tylko przy łukach planu
    for (const z of opcje.plan.strefyZabudowy || []) {
      if (z.regularna) continue;
      const dz = dzielnice[z.dzielnica] || dzielnice[0];
      if (!dz) continue;
      // reszta strefy z planu (strefa ∩ komórki oczek bez kwartału; komórki oczek zabudowy zajmuje siatka)
      const reszta = z.reszta;
      if (!reszta) continue;
      let lvStrefy = 0;
      if (poziomyMiasta) { const rr = ramkaKsztaltu(reszta); lvStrefy = poziomyMiasta.poziom((rr.x0 + rr.x1) / 2, (rr.y0 + rr.y1) / 2, dz.id); }
      if (pierzejeLuku.length && (lvStrefy || strefaPrzyLuku(reszta, opcje.plan))) {
        const opcjeLuku = lvStrefy
          ? { parametry: parametryPoziomu(lvStrefy), wieze: POZIOMY_ZABUDOWY[lvStrefy].wieze ? wiezeLuku : [] }
          : { wieze: wiezeLuku };
        const wl = zabudujStrefeLukami({ id: z.id, ksztalt: reszta }, { ziarno, pierzeje: pierzejeLuku, ...opcjeLuku, liczby: false });
        strefyLukow.push({ id: z.id, ksztalt: reszta, poziom: lvStrefy });
        liczby.strefy.nieregularne++; liczby.strefy.luki++;
        if (lvStrefy) liczby.strefy.poziomy = (liczby.strefy.poziomy || 0) + 1;
        for (const b of wl.budynki) {
          const hx = Math.round(b.x), hy = Math.round(b.y);
          if (b.luk) { pozycje.push(pozycjaPierzei(b, pierzejeLuku, ziarno, dz.id, z.id)); liczby.strefy.giete++; }
          else {
            pozycje.push({
              rodzaj: 'ccg', odmiana: Number(/(\d+)$/.exec(b.klocek)?.[1]) || 1, x: b.x, y: b.y, obrot: +(b.obrot + (h01(ziarno, 82, hx, hy) < 0.5 ? 0 : Math.PI)).toFixed(5),
              ziarno: +h01(ziarno, 83, hx, hy).toFixed(5), r: PROMIEN_RODZAJU.ccg, dzielnica: dz.id, k: 1, pierzeja: true, rola: b.rola
            });
            liczby.strefy.wieze++; liczby.wiezeKlinow++;
          }
          liczby.strefy.budynki++;
        }
        continue;
      }
      const w = zabudujStrefe({ id: z.id, ksztalt: reszta }, { ziarno, katalog: katalogStref, liczby: false });
      liczby.strefy.nieregularne++;
      for (const b of w.budynki) {
        const hx = Math.round(b.x), hy = Math.round(b.y);
        if (b.klocek === 'kwartal') {
          const q = h01(ziarno, 69, hx, hy) < 0.3 ? dz.kwartal[1] : dz.kwartal[0];
          dodaj('kwartal', q, b.x, b.y, b.obrot + (h01(ziarno, 77, hx, hy) < 0.5 ? 0 : Math.PI), h01(ziarno, 37, hx, hy), dz.id);
          pozycje[pozycje.length - 1].pierzeja = true;
          liczby.strefy.kwartaly++;
        } else {
          const odm = Number(/(\d+)$/.exec(b.klocek)?.[1]) || 1;
          pozycje.push({
            rodzaj: 'ccg', odmiana: odm, x: b.x, y: b.y, obrot: +(b.obrot + (h01(ziarno, 82, hx, hy) < 0.5 ? 0 : Math.PI)).toFixed(5),
            ziarno: +h01(ziarno, 83, hx, hy).toFixed(5), r: PROMIEN_RODZAJU.ccg, dzielnica: dz.id, k: 1, pierzeja: true, rola: b.rola
          });
          liczby.strefy.wieze++;
          liczby.wiezeKlinow++;
        }
        liczby.strefy.budynki++;
      }
    }
    // (dawne gniazda pierzei planu — plan bez `strefyZabudowy`)
    for (const g of opcje.plan.strefyZabudowy ? [] : opcje.plan.pierzeje || []) {
      const dz = dzielnice[g.dzielnica] || dzielnice[0];
      if (!dz) continue;
      const hx = Math.round(g.x), hy = Math.round(g.y);
      if (g.rozmiar === 'wieza') {
        if (!wiezeKlinow) continue;
        pozycje.push({
          rodzaj: 'ccg', odmiana: 1 + Math.floor(h01(ziarno, 81, hx, hy) * CCG.odmian) % CCG.odmian, x: g.x, y: g.y,
          obrot: +(g.obrot + (h01(ziarno, 82, hx, hy) < 0.5 ? 0 : Math.PI)).toFixed(5), ziarno: +h01(ziarno, 83, hx, hy).toFixed(5),
          r: PROMIEN_RODZAJU.ccg, dzielnica: dz.id, k: 1, pierzeja: true
        });
        liczby.wiezeKlinow++;
        continue;
      }
      const q = h01(ziarno, 69, hx, hy) < 0.3 ? dz.kwartal[1] : dz.kwartal[0];
      dodaj('kwartal', q, g.x, g.y, g.obrot + (h01(ziarno, 77, hx, hy) < 0.5 ? 0 : Math.PI), h01(ziarno, 37, hx, hy), dz.id);
      pozycje[pozycje.length - 1].pierzeja = true;
      liczby.pierzeje++;
    }
  }

  // — nabrzeża wzdłuż cięciwy brzegu: środek płyty o pół głębokości za linią brzegu, przód +X ku morzu
  const tx = -sy, ty = sx;
  const obrotNab = Math.atan2(sy, sx);
  const krok = NABRZEZE.dl + NABRZEZE.odstep;
  const dNab = dBrzeg - NABRZEZE.gl / 2;
  // odcinki nabrzeży jednej odmiany: odmiana zmienia się co 3–5 płyt
  let odmNab = 0, doZmiany = 0;
  for (let k = -Math.ceil(R / krok); k <= Math.ceil(R / krok) && Number.isFinite(dBrzeg); k++) {
    const a = k * krok;
    const x = sx * dNab + tx * a, y = sy * dNab + ty * a;
    // oba końce płyty w obrysie
    let wObrysie = true;
    for (const e of [-1, 1]) {
      const ex = x + tx * e * NABRZEZE.dl / 2, ey = y + ty * e * NABRZEZE.dl / 2;
      if (Math.hypot(ex, ey) > promienObrysu(ex, ey)) wObrysie = false;
    }
    if (!wObrysie) continue;
    let wolne = true;
    for (const c of celeM) if (Math.hypot(x - c.x, y - c.y) < c.r + PROMIEN_RODZAJU.nabrzeze) { wolne = false; break; }
    if (!wolne) { doZmiany = 0; continue; }
    if (doZmiany <= 0) {
      odmNab = odmianaBez(h01(ziarno, 43, k, 0), new Set([odmNab]));
      doZmiany = 3 + Math.floor(h01(ziarno, 44, k, 0) * 3);
    }
    doZmiany--;
    dodaj('nabrzeze', odmNab, x, y, obrotNab, h01(ziarno, 42, k, 0), -1);
  }

  // — pas alei tylko w zabudowie: oczko alei z co najmniej jednym zajętym oczkiem w sąsiedztwie 8 (klocek albo pole
  //   celu) — bez „ogonów” w pustym polu i za obrysem zabudowy
  const zajete = new Set();
  const oznacz = (i, j) => zajete.add(klucz(i, j));
  for (const p of pozycje) {
    const a = (p.x * ux + p.y * uy) / OU, b = (p.x * vx + p.y * vy) / OV;
    if (p.rodzaj === 'kompleks' || p.rodzaj === 'arkologia') {
      for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) oznacz(Math.round(a) + da, Math.round(b) + db);
    } else if (p.rodzaj === 'zespol') {
      for (let da = 0; da <= 1; da++) for (let db = 0; db <= 1; db++) oznacz(Math.floor(a) + da, Math.floor(b) + db);
    } else oznacz(Math.round(a), Math.round(b));
  }
  for (const [k, st] of stanOczka) {
    for (const c of celeM) if (Math.hypot(st.x - c.x, st.y - c.y) < c.r + 0.5 * OU) { zajete.add(k); break; }
  }
  const alejeWZabudowie = aleje.filter(([, , i, j]) => {
    for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) if ((da || db) && zajete.has(klucz(i + da, j + db))) return true;
    return false;
  }).map(([x, y]) => [x, y]);

  // — tryb `lz` (budowle łączone, umowa `ccg-2`): kwartały, zespoły, kompleksy i arkologie zastąpione budowlami
  //   na oczkach; bez kwartałów w tabeli tryb wyłączony (`lzUwaga`). Z `lz` próba `ccg` nie działa.
  let pozycjeWynik = pozycje;
  let lzUwaga = null;
  let lzAktywny = false;
  if (opcje.lz) {
    const kat = kategorieLz(opcje.lz.modele);
    if (!kat.K.length) lzUwaga = 'tryb lz: w spisie brak modeli rodzaju kwartal [1, 1] — tryb wyłączony';
    else {
      lzAktywny = true;
      pozycjeWynik = budowleLaczone(pozycje, kat, { ziarno, rot, ux, uy, vx, vy, OU, OV, mU, mV, tU: osU.t, tV: osV.t, dzielnice, kapitol, zespKapitol: P.zespKapitol, liczby, kwartalyElementow, szablonyKwartalow, ...(poziomyMiasta ? { poziom: poziomyMiasta.poziom, szablon: poziomyMiasta.szablon, kwartal: poziomyMiasta.kwartal } : {}) });
      // elementy pierzei giętej (zabudowa łukami przy rondach) przechodzą bez zmian — tu tylko liczby
      for (const p of pozycjeWynik) {
        if (p.lz !== 'pierzeja') continue;
        liczby.lz.razem++;
        liczby.lz.rodzaje.pierzeja = (liczby.lz.rodzaje.pierzeja || 0) + 1;
        liczby.lz.modele[p.model] = (liczby.lz.modele[p.model] || 0) + 1;
      }
    }
  }

  // — próba `ccg`: zespoły (tryb 1) i kompleksy (tryb 2) zastąpione siatką wież generatora
  const trybCcg = lzAktywny ? 0 : opcje.ccg | 0;
  if (trybCcg > 0) {
    pozycjeWynik = [];
    liczby.ccg = 0;
    for (const p of pozycje) {
      const siatka = p.rodzaj === 'zespol' ? CCG.zespol : p.rodzaj === 'kompleks' && trybCcg >= 2 ? CCG.kompleks : null;
      if (!siatka) { pozycjeWynik.push(p); continue; }
      liczby[p.rodzaj]--;
      const c = Math.cos(p.obrot), s = Math.sin(p.obrot);
      const [nu, nv] = siatka.n, [ku, kv] = siatka.krok;
      for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
        const lu = (a - (nu - 1) / 2) * ku, lv = (b - (nv - 1) / 2) * kv;
        const x = p.x + c * lu - s * lv, y = p.y + s * lu + c * lv;
        const hx = Math.round(x), hy = Math.round(y);
        pozycjeWynik.push({
          rodzaj: 'ccg', odmiana: 1 + Math.floor(h01(ziarno, 81, hx, hy) * CCG.odmian) % CCG.odmian,
          x: +x.toFixed(2), y: +y.toFixed(2), obrot: +(p.obrot + Math.floor(h01(ziarno, 82, hx, hy) * 4) * Math.PI / 2).toFixed(5),
          ziarno: +h01(ziarno, 83, hx, hy).toFixed(5), r: PROMIEN_RODZAJU.ccg, dzielnica: p.dzielnica, k: 1
        });
        liczby.ccg++;
      }
    }
  }

  return {
    R, styl, obrys,
    brzeg: { s: [sx, sy], d: +dBrzeg.toFixed(2) },
    siatka: { u: [ux, uy], v: [vx, vy], oczko: [OU, OV] },
    pozycje: pozycjeWynik,
    dzielnice: dzielnice.map((dz) => ({
      id: dz.id, typ: dz.typ, x: Math.round(dz.x), y: Math.round(dz.y), rho: +dz.rho.toFixed(3), obrot: +dz.obrot.toFixed(5),
      kompleks: dz.kompleks.slice(), kwartal: dz.kwartal.slice(), arkologia: dz.arkologia, bloki: dz.bloki.length, rMax: Math.round(dz.rMax),
      sasiedzi: [...dz.sasiedzi].map((s) => s.id).sort((p, q) => p - q)
    })),
    aleje: alejeWZabudowie,
    cele: celeM,
    aleja,
    liczby,
    ...(opcje.lz ? { lzUwaga } : {}),
    ...(poziomyMiasta ? { poziomy: { centrum: poziomyMiasta.centrum, rhoSrednia: poziomyMiasta.rhoSrednia } } : {}),
    ...(kwartalyElementow.length || strefyLukow.length ? { wypelnienia: { kwartaly: kwartalyElementow, strefy: strefyLukow, szablony: szablonyKwartalow } } : {})
  };
}

// ------------------------------------------------------------------------------------------------ tryb lz

/**
 * Tabela modeli `lz` → kategorie: K — kwartał [1, 1], L — landmark [1, 1], M21 — megabudynek [2, 1], M22 —
 * megabudynek [2, 2], C22 — centrum [2, 2]. Wpis: { nazwa, rodzaj, idx (pozycja w tabeli), rzut [dl, gl], oczka }.
 * Wpisy bez nazwy, rzutu albo o innym rodzaju / rozmiarze — pominięte.
 */
export function kategorieLz(modele) {
  const kat = { K: [], L: [], M21: [], M22: [], C22: [] };
  (Array.isArray(modele) ? modele : []).forEach((m, idx) => {
    if (!m || typeof m.nazwa !== 'string' || !Array.isArray(m.rzut) || !Array.isArray(m.oczka)) return;
    const nu = m.oczka[0] | 0, nv = m.oczka[1] | 0;
    const dl = Number(m.rzut[0]), gl = Number(m.rzut[1]);
    if (!(dl > 0 && gl > 0)) return;
    const wpis = { nazwa: m.nazwa, rodzaj: m.rodzaj, idx, rzut: [dl, gl], oczka: [nu, nv] };
    let lista = null;
    if (nu === 1 && nv === 1) lista = m.rodzaj === 'kwartal' ? kat.K : m.rodzaj === 'landmark' ? kat.L : null;
    else if (nu === 2 && nv === 1) lista = m.rodzaj === 'megabudynek' ? kat.M21 : null;
    else if (nu === 2 && nv === 2) lista = m.rodzaj === 'centrum' ? kat.C22 : m.rodzaj === 'megabudynek' ? kat.M22 : null;
    if (lista) lista.push(wpis);
  });
  return kat;
}

/** Indeks wagi z haszu `h` 0…1 (wagi nieujemne; suma 0 → 0). */
function wybierzWage(h, wagi) {
  let s = 0;
  for (const w of wagi) s += w;
  if (s <= 0) return 0;
  let t = h * s;
  for (let k = 0; k < wagi.length; k++) { t -= wagi[k]; if (t < 0) return k; }
  return wagi.length - 1;
}

/**
 * Podmiana pozycji na budowle łączone. Pozycje na oczkach (i, j) siatki — budowla zajmuje prostokąt nu × nv oczek,
 * środek w środku prostokąta; płyta modelu (rzut) mieści się w oczkach z ulicą. Kategoria bez modeli → jej oczka
 * wypełniają kwartały. Kwartały: model z haszu oczka, inny niż u sąsiadów w u i v (zachłannie po oczkach w kolejności
 * (i, j) — 12 odmian i ≤ 4 sąsiadów: zawsze się da, przy mniejszej tabeli — o ile się da); landmark nie obok landmarku.
 * Zmienia `k.liczby` (zastąpione rodzaje odjęte, `liczby.lz`). Zwraca nową listę pozycji (reszta bez zmian, potem lz).
 */
function budowleLaczone(pozycje, kat, k) {
  const { ziarno, rot, ux, uy, vx, vy, OU, OV, dzielnice, kapitol, zespKapitol, liczby } = k;
  // osie siatki (siatka gęsta planu: linie między blokami o szerokości drogi); bez nich — siatka stała
  const mU = k.mU || ((t) => t * OU), mV = k.mV || ((t) => t * OV), tU = k.tU || ((m) => m / OU), tV = k.tV || ((m) => m / OV);
  const pierzeje = [];
  const ZASTEPOWANE = { kwartal: 1, zespol: 1, kompleks: 1, arkologia: 1 };
  const bud = [];        // { kat, a0, b0, nu, nv, dz, ob, kandL }
  const nowa = [];
  const pC = (x, y, dz) => {
    if (kapitol && Math.hypot(x - kapitol.x, y - kapitol.y) - kapitol.r < zespKapitol) return LZ.centrum.kapitol;
    return LZ.centrum[dzielnice[dz]?.typ] ?? LZ.centrum.obrzeza;
  };
  // POZIOMY ZABUDOWY (`k.poziom(x, y, dz)` → 1…4; bez niego — jak dotąd): budowle wielkie (centrum, megabudynek, landmark)
  // tylko na poziomie MEGA, kwartały poziomów 1–2 — z elementów pierzei (`k.szablon`)
  const poziomy = typeof k.poziom === 'function';
  let lvBiez = 0;
  /** Budowla nu × nv oczek od rogu (a0, b0); kategoria bez modeli (albo poniżej poziomu MEGA) → kwartały. */
  const dodaj = (kt, a0, b0, nu, nv, dz, ob) => {
    if (kt !== 'K' && (!kat[kt].length || (poziomy && lvBiez < 4))) {
      for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) bud.push({ kat: 'K', a0: a0 + a, b0: b0 + b, nu: 1, nv: 1, dz, ob, kandL: false, lv: lvBiez });
      return;
    }
    bud.push({ kat: kt, a0, b0, nu, nv, dz, ob, kandL: false, lv: lvBiez });
  };
  for (const p of pozycje) {
    if (!ZASTEPOWANE[p.rodzaj]) { nowa.push(p); continue; }
    liczby[p.rodzaj]--;
    if (p.pierzeja) { pierzeje.push(p); continue; }
    const A = tU(p.x * ux + p.y * uy), B = tV(p.x * vx + p.y * vy);
    const dz = p.dzielnica;
    lvBiez = poziomy ? k.poziom(p.x, p.y, dz) : 0;
    if (p.rodzaj === 'kwartal') {
      const i = Math.round(A), j = Math.round(B);
      const kandL = (poziomy ? lvBiez >= 4 : dzielnice[dz]?.typ === 'srodmiescie') && h01(ziarno, 97, i, j) < LZ.landmarkS;
      bud.push({ kat: 'K', a0: i, b0: j, nu: 1, nv: 1, dz, ob: p.obrot, kandL, lv: lvBiez });
      continue;
    }
    if (p.rodzaj === 'zespol') {
      // pole 2 × 2: róg (i0, j0)
      const i0 = Math.round(A - 0.5), j0 = Math.round(B - 0.5);
      if (h01(ziarno, 95, i0, j0) < pC(p.x, p.y, dz)) { dodaj('C22', i0, j0, 2, 2, dz, p.obrot); continue; }
      const w = wybierzWage(h01(ziarno, 96, i0, j0), LZ.zespol);
      if (w === 0) dodaj('M22', i0, j0, 2, 2, dz, p.obrot);
      else if (w === 1) { dodaj('M21', i0, j0, 2, 1, dz, p.obrot); dodaj('M21', i0, j0 + 1, 2, 1, dz, p.obrot); }
      else if (w === 2) {
        const r = h01(ziarno, 94, i0, j0) < 0.5 ? 0 : 1;
        dodaj('M21', i0, j0 + r, 2, 1, dz, p.obrot);
        dodaj('K', i0, j0 + 1 - r, 1, 1, dz, p.obrot); dodaj('K', i0 + 1, j0 + 1 - r, 1, 1, dz, p.obrot);
      } else for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) dodaj('K', i0 + a, j0 + b, 1, 1, dz, p.obrot);
      continue;
    }
    // kompleks / arkologia: blok 3 × 3 wokół oczka (ic, jc), wzór w układzie bloku (obrót 0 / π względem siatki)
    const ic = Math.round(A), jc = Math.round(B);
    const sg = Math.cos(p.obrot - rot) >= 0 ? 1 : -1;
    // prostokąt lokalny (du0…du0+nu−1, dv0…dv0+nv−1) → róg w oczkach siatki
    const lok = (kt, du0, dv0, nu, nv) => {
      const a0 = sg > 0 ? ic + du0 : ic - (du0 + nu - 1);
      const b0 = sg > 0 ? jc + dv0 : jc - (dv0 + nv - 1);
      dodaj(kt, a0, b0, nu, nv, dz, p.obrot);
    };
    const wagi = p.rodzaj === 'arkologia' ? LZ.arkologia : LZ.blok;
    const wz = wybierzWage(h01(ziarno, 92, ic, jc), wagi);
    if (wz === 0) {
      lok(h01(ziarno, 95, ic, jc) < pC(p.x, p.y, dz) ? 'C22' : 'M22', -1, -1, 2, 2);
      lok('M21', -1, 1, 2, 1);
      for (let dv = -1; dv <= 1; dv++) lok('K', 1, dv, 1, 1);
    } else if (wz === 1) {
      lok('L', 0, 0, 1, 1);
      for (let du = -1; du <= 1; du++) for (let dv = -1; dv <= 1; dv++) if (du || dv) lok('K', du, dv, 1, 1);
    } else {
      lok('M21', -1, -1, 2, 1);
      lok('M21', 0, 1, 2, 1);
      for (const [du, dv] of [[1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1]]) lok('K', du, dv, 1, 1);
    }
  }

  // — modele kwartałów i landmarków: po oczkach w kolejności (i, j); sąsiad w u / v z tym samym modelem — unikany
  const kl = (i, j) => `${i},${j}`;
  const przydzial = new Map();           // oczko → 'L' albo indeks w kat.K
  const male = bud.filter((b) => b.kat === 'K' || b.kat === 'L').sort((p, q) => p.a0 - q.a0 || p.b0 - q.b0);
  const SAS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const nK = kat.K.length;
  for (const b of male) {
    const sasiedzi = SAS.map(([da, db]) => przydzial.get(kl(b.a0 + da, b.b0 + db)));
    if ((b.kat === 'L' || b.kandL) && kat.L.length && !sasiedzi.includes('L')) { b.kat = 'L'; przydzial.set(kl(b.a0, b.b0), 'L'); continue; }
    b.kat = 'K';
    const s = Math.floor(h01(ziarno, 98, b.a0, b.b0) * nK) % nK;
    let wyb = s;
    for (let t = 0; t < nK; t++) {
      const o = (s + t) % nK;
      if (!sasiedzi.includes(o)) { wyb = o; break; }
    }
    b.model = kat.K[wyb];
    przydzial.set(kl(b.a0, b.b0), wyb);
  }

  // — modele dużych budowli (megabudynek 2 × 1 / 2 × 2, centrum): po oczkach w kolejności (a0, b0); model z haszu
  //   środka, ale inny niż u budowli tej samej kategorii stykającej się bokiem (o ile tabela ma więcej niż jeden)
  const duzeOczka = new Map();           // oczko → { kat, idx (w liście kategorii) }
  const duze = bud.filter((b) => b.kat !== 'K' && b.kat !== 'L').sort((p, q) => p.a0 - q.a0 || p.b0 - q.b0);
  for (const b of duze) {
    const lista = kat[b.kat];
    const uSasiada = new Set();
    const dotyk = (a, c) => { const o = duzeOczka.get(kl(a, c)); if (o && o.kat === b.kat) uSasiada.add(o.idx); };
    for (let a = b.a0; a < b.a0 + b.nu; a++) { dotyk(a, b.b0 - 1); dotyk(a, b.b0 + b.nv); }
    for (let c = b.b0; c < b.b0 + b.nv; c++) { dotyk(b.a0 - 1, c); dotyk(b.a0 + b.nu, c); }
    const ha = Math.round((b.a0 + (b.nu - 1) / 2) * 2), hb = Math.round((b.b0 + (b.nv - 1) / 2) * 2);
    const s = Math.floor(h01(ziarno, 99, ha, hb) * lista.length) % lista.length;
    let wyb = s;
    for (let t = 0; t < lista.length; t++) {
      const o = (s + t) % lista.length;
      if (!uSasiada.has(o)) { wyb = o; break; }
    }
    b.model = lista[wyb];
    for (let a = b.a0; a < b.a0 + b.nu; a++) for (let c = b.b0; c < b.b0 + b.nv; c++) duzeOczka.set(kl(a, c), { kat: b.kat, idx: wyb });
  }

  // — rekordy
  const lz = { razem: 0, rodzaje: { kwartal: 0, landmark: 0, megabudynek: 0, centrum: 0 }, modele: {} };
  for (const b of bud) {
    const ca = b.a0 + (b.nu - 1) / 2, cb = b.b0 + (b.nv - 1) / 2;
    const ha = Math.round(ca * 2), hb = Math.round(cb * 2);
    let m = b.model;
    if (!m) {
      const lista = kat[b.kat];
      m = lista[Math.floor(h01(ziarno, 99, ha, hb) * lista.length) % lista.length];
    }
    const x = mU(ca) * ux + mV(cb) * vx, y = mU(ca) * uy + mV(cb) * vy;
    const obrot = b.ob + (h01(ziarno, 100, ha, hb) < 0.5 ? 0 : Math.PI);
    // poziomy 1–2: kwartał z elementów pierzei (szablon poziomu, odmiana z haszu oczka) zamiast kwartału wieżowego
    if (poziomy && b.kat === 'K' && b.lv <= 2 && k.szablon) {
      const odmiana = Math.floor(h01(ziarno, 102, ha, hb) * 1e6);
      const kawalki = k.szablon(b.lv, odmiana);
      if (kawalki.length) {
        const szablon = kluczSzablonu(b.lv, odmiana);
        if (k.szablonyKwartalow && !k.szablonyKwartalow[szablon]) k.szablonyKwartalow[szablon] = kawalki;
        k.kwartalyElementow?.push({ x: +x.toFixed(2), y: +y.toFixed(2), obrot: +obrot.toFixed(5), poziom: b.lv, odmiana, szablon, ...(k.kwartal ? { dl: k.kwartal.dl, gl: k.kwartal.gl } : {}) });
        for (const q of kawalki) {
          const p = pozycjaZSzablonu(q, x, y, obrot, b.dz, ziarno);
          nowa.push(p);
          lz.razem++; lz.rodzaje.pierzeja = (lz.rodzaje.pierzeja || 0) + 1; lz.modele[p.model] = (lz.modele[p.model] || 0) + 1;
        }
        continue;
      }
    }
    nowa.push({
      rodzaj: 'lz', lz: m.rodzaj, model: m.nazwa, odmiana: m.idx + 1,
      x: +x.toFixed(2), y: +y.toFixed(2), obrot: +obrot.toFixed(5), ziarno: +h01(ziarno, 101, ha, hb).toFixed(5),
      r: Math.round(0.5 * Math.hypot(m.rzut[0], m.rzut[1])), dzielnica: b.dz, k: 1,
      rzut: m.rzut.slice(), oczka: [b.nu, b.nv]
    });
    lz.razem++;
    lz.rodzaje[m.rodzaj] = (lz.rodzaje[m.rodzaj] || 0) + 1;
    lz.modele[m.nazwa] = (lz.modele[m.nazwa] || 0) + 1;
  }
  // pierzeje planu (kwartały wzdłuż dróg poza siatką): model kwartału z haszu położenia, obrót z gniazda
  for (const p of pierzeje) {
    const hx = Math.round(p.x), hy = Math.round(p.y);
    const m = kat.K[Math.floor(h01(ziarno, 98, hx, hy) * kat.K.length) % kat.K.length];
    nowa.push({
      rodzaj: 'lz', lz: m.rodzaj, model: m.nazwa, odmiana: m.idx + 1, x: p.x, y: p.y, obrot: p.obrot, ziarno: p.ziarno,
      r: Math.round(0.5 * Math.hypot(m.rzut[0], m.rzut[1])), dzielnica: p.dzielnica, k: 1, rzut: m.rzut.slice(), oczka: [1, 1], pierzeja: true
    });
    lz.razem++;
    lz.rodzaje[m.rodzaj] = (lz.rodzaje[m.rodzaj] || 0) + 1;
    lz.modele[m.nazwa] = (lz.modele[m.nazwa] || 0) + 1;
  }
  liczby.lz = lz;
  return nowa;
}

/** Promień obrysu [m] w kierunku punktu (x, y) — z tablicy `uklad.obrys`. */
/**
 * UKŁAD PLANSZY STREF (widok „Plansza kształtów” strony złożonej): każda strefa `{ id, ksztalt, siatka? }`
 * (`src/game/cityPlan/planszaStref.js`) wypełniona `zabudujStrefe` — kwartał jako budowla łączona `lz` (model z haszu
 * położenia, jak kwartały stref planu; bez `lz` — kwartał starych osiedli), wieże `ccg-wieza-NN` jako `ccg`. Wynik
 * w kształcie `ukladMiasta` (bez celów, brzegu, alei) — wejście `zbudujMiasto({ uklad })`.
 */
export function ukladPlanszy(strefy, { ziarno = 1, lz = null, kliny = true, luki = true, poziom = 0 } = {}) {
  const kat = lz ? kategorieLz(lz.modele) : null;
  const zLz = !!kat?.K.length;
  const katalog = zLz && kliny ? KATALOG_STREF : KATALOG_STREF.filter((k) => k.siatka);
  // zabudowa łukami (`luki`, spis z elementami `pierzeja`): każda strefa planszy — pierzeja gięta, pierścienie, wieże w środku
  const pierzejeLuku = zLz && luki ? katalogPierzei(lz.modele) : [];
  const pozycje = [];
  const liczby = { strefy: strefy.length, budynki: 0, kwartaly: 0, wieze: 0, ...(zLz ? { lz: { razem: 0, rodzaje: { kwartal: 0 }, modele: {} } } : {}), ...(pierzejeLuku.length ? { giete: 0 } : {}) };
  // POZIOM ZABUDOWY strefy (`s.poziom` — plansza poziomów — albo `poziom` całej planszy; 0 — bez poziomu, mieszanka klas):
  // klasy elementów łuków z `POZIOMY_ZABUDOWY`, wieże od poziomu wysokiego, pełne oczka poziomów 1–2 — kwartał z elementów
  // (`szablonKwartalu`), poziomu MEGA — co trzecie landmark
  const kwSiatki = katalog.find((k) => k.siatka);
  const kwartalyElementow = [], strefyLukow = [], szablonyKwartalow = {};       // WYPEŁNIENIA (`wypelnienia.js`) — jak w `ukladMiasta`
  for (const s of strefy) {
    const lv = pierzejeLuku.length ? (s.poziom || poziom || 0) : 0;
    const P = lv ? POZIOMY_ZABUDOWY[lv] : null;
    const w = pierzejeLuku.length
      ? zabudujStrefeLukami(s, { ziarno, pierzeje: pierzejeLuku, wieze: !P || P.wieze ? katalog.filter((k) => !k.siatka) : [], kwartal: kwSiatki, ...(P ? { parametry: parametryPoziomu(lv) } : {}), liczby: false })
      : zabudujStrefe(s, { ziarno, katalog, liczby: false });
    if (P) liczby.poziomy = { ...(liczby.poziomy || {}), [lv]: ((liczby.poziomy || {})[lv] || 0) + 1 };
    if (pierzejeLuku.length) strefyLukow.push({ id: s.id, ksztalt: s.ksztalt, poziom: lv });
    for (const b of w.budynki) {
      if (b.luk) {
        pozycje.push(pozycjaPierzei(b, pierzejeLuku, ziarno, 0, s.id));
        liczby.lz.razem++; liczby.lz.rodzaje.pierzeja = (liczby.lz.rodzaje.pierzeja || 0) + 1; liczby.lz.modele[b.klocek] = (liczby.lz.modele[b.klocek] || 0) + 1;
        liczby.giete++; liczby.budynki++;
        continue;
      }
      const hx = Math.round(b.x), hy = Math.round(b.y);
      if (b.klocek === 'kwartal') {
        const obrot = b.obrot + (h01(ziarno, 77, hx, hy) < 0.5 ? 0 : Math.PI);
        if (P && P.oczka === 'pierzeja') {
          // kwartał z elementów pierzei poziomu (odmiana z haszu oczka)
          const odmiana = Math.floor(h01(ziarno, 102, hx, hy) * 1e6);
          const szablon = kluczSzablonu(lv, odmiana);
          const kawalki = szablonKwartalu(lv, odmiana, pierzejeLuku, { dl: kwSiatki.dl, gl: kwSiatki.gl });
          if (!szablonyKwartalow[szablon]) szablonyKwartalow[szablon] = kawalki;
          kwartalyElementow.push({ x: +b.x.toFixed(2), y: +b.y.toFixed(2), obrot: +obrot.toFixed(5), poziom: lv, odmiana, szablon, dl: kwSiatki.dl, gl: kwSiatki.gl, strefa: s.id });
          for (const q of kawalki) {
            const p = pozycjaZSzablonu(q, b.x, b.y, obrot, 0, ziarno);
            p.strefa = s.id;
            pozycje.push(p);
            liczby.lz.razem++; liczby.lz.rodzaje.pierzeja = (liczby.lz.rodzaje.pierzeja || 0) + 1; liczby.lz.modele[p.model] = (liczby.lz.modele[p.model] || 0) + 1;
            liczby.giete++; liczby.budynki++;
          }
          liczby.kwartaly++;
          continue;
        }
        if (zLz) {
          const listaK = P?.wielkie && kat.L.length && h01(ziarno, 97, hx, hy) < 0.34 ? kat.L : kat.K;
          const m = listaK[Math.floor(h01(ziarno, 98, hx, hy) * listaK.length) % listaK.length];
          pozycje.push({
            rodzaj: 'lz', lz: m.rodzaj, model: m.nazwa, odmiana: m.idx + 1, x: +b.x.toFixed(2), y: +b.y.toFixed(2), obrot: +obrot.toFixed(5),
            ziarno: +h01(ziarno, 37, hx, hy).toFixed(5), r: Math.round(0.5 * Math.hypot(m.rzut[0], m.rzut[1])), dzielnica: 0, k: 1,
            rzut: m.rzut.slice(), oczka: [1, 1], pierzeja: true, strefa: s.id, rola: b.rola
          });
          liczby.lz.razem++; liczby.lz.rodzaje[m.rodzaj] = (liczby.lz.rodzaje[m.rodzaj] || 0) + 1; liczby.lz.modele[m.nazwa] = (liczby.lz.modele[m.nazwa] || 0) + 1;
        } else {
          pozycje.push({
            rodzaj: 'kwartal', odmiana: 1 + (Math.floor(h01(ziarno, 69, hx, hy) * 4) % 4), x: +b.x.toFixed(2), y: +b.y.toFixed(2), obrot: +obrot.toFixed(5),
            ziarno: +h01(ziarno, 37, hx, hy).toFixed(5), r: PROMIEN_RODZAJU.kwartal, dzielnica: 0, k: 1, pierzeja: true, strefa: s.id, rola: b.rola
          });
        }
        liczby.kwartaly++;
      } else {
        pozycje.push({
          rodzaj: 'ccg', odmiana: Number(/(\d+)$/.exec(b.klocek)?.[1]) || 1, x: +b.x.toFixed(2), y: +b.y.toFixed(2),
          obrot: +(b.obrot + (h01(ziarno, 82, hx, hy) < 0.5 ? 0 : Math.PI)).toFixed(5), ziarno: +h01(ziarno, 83, hx, hy).toFixed(5),
          r: PROMIEN_RODZAJU.ccg, dzielnica: 0, k: 1, pierzeja: true, strefa: s.id, rola: b.rola
        });
        liczby.wieze++;
      }
      liczby.budynki++;
    }
  }
  const R = 2200;
  return {
    R, styl: 'plansza', obrys: new Array(64).fill(R),
    brzeg: { s: [1, 0], d: 1e6 },
    siatka: { u: [1, 0], v: [0, 1], oczko: [250, 180] },
    pozycje,
    dzielnice: [{ id: 0, typ: 'srodmiescie', x: 0, y: 0, rho: 0, obrot: 0, kompleks: [1], kwartal: [1, 2], arkologia: 1, bloki: 0, rMax: R, sasiedzi: [] }],
    aleje: [], cele: [], aleja: null,
    liczby,
    ...(lz ? { lzUwaga: zLz ? null : 'tryb lz: w spisie brak modeli rodzaju kwartal [1, 1] — tryb wyłączony' } : {}),
    ...(kwartalyElementow.length || strefyLukow.length ? { wypelnienia: { kwartaly: kwartalyElementow, strefy: strefyLukow, szablony: szablonyKwartalow } } : {})
  };
}

export function promienObrysuUkladu(uklad, x, y) {
  let t = Math.atan2(y, x) / (Math.PI * 2);
  t = (t - Math.floor(t)) * 64;
  const k0 = Math.floor(t) % 64, k1 = (k0 + 1) % 64, f = t - Math.floor(t);
  return uklad.obrys[k0] * (1 - f) + uklad.obrys[k1] * f;
}

/**
 * Szkoda klocka od trafienia w (x, y) [m]: 2 zniszczony, 1 uszkodzony, 0 bez szkód. `r2` — promień krateru,
 * `r1` — zasięg uszkodzeń [m]. Klocki małe (wieża, kwartał, nabrzeże, arkologia): odległość środka − ½ promienia
 * rodzaju (< r2 → 2, < r1 → 1). Kompleks (płyta 720 × 516 m) i zespół (470 × 336 m) — wg rzutu: zniszczony, gdy
 * krater sięga WEWNĘTRZNEJ połowy płyty (360 × 258 / 235 × 168 m wokół środka — tam stoją wieże; trafienie w środek
 * zawsze niszczy), uszkodzony, gdy zasięg uszkodzeń sięga płyty; dalej niż r1 od krawędzi płyty — bez szkód.
 */
export function szkodaKlocka(p, x, y, r2, r1) {
  const dx = x - p.x, dy = y - p.y;
  // budowla łączona (`lz`): rzut płyty z rekordu (z tabeli modeli) — reguła jak kompleks / zespół
  const rz = p.rzut ? null : RZUT_RODZAJU[p.rodzaj];
  if (!rz && !p.rzut) {
    const d = Math.hypot(dx, dy) - p.r * 0.5;
    return d < r2 ? 2 : d < r1 ? 1 : 0;
  }
  const c = Math.cos(p.obrot), s = Math.sin(p.obrot);
  const lu = Math.abs(dx * c + dy * s), lv = Math.abs(-dx * s + dy * c);
  const hu = (rz ? rz.dl : p.rzut[0]) / 2, hv = (rz ? rz.gl : p.rzut[1]) / 2;
  const dPol = Math.hypot(Math.max(0, lu - hu / 2), Math.max(0, lv - hv / 2));
  const dRzut = Math.hypot(Math.max(0, lu - hu), Math.max(0, lv - hv));
  return dPol < r2 ? 2 : dRzut < r1 ? 1 : 0;
}

/**
 * Flaga umowy 1.2 w rekordzie instancji (`iBmB.w`): 1 — osiedle (`kompleks`, `zespol`) z raportem z polem `wieze`
 * (numer wieży w `COLOR_0.A`, sylwetka / odcień / neony z ziarna egzemplarza), 0 — reszta (A = ziarno światła).
 */
export function flagaUmowy(rodzaj, raport) {
  return (rodzaj === 'kompleks' || rodzaj === 'zespol') && Array.isArray(raport?.wieze) && raport.wieze.length > 0 ? 1 : 0;
}

/** Nazwa pliku klocka: `<rodzaj>-NN` (zestaw neon) albo `<rodzaj>-<zestaw>-NN`. */
export function plikKlocka(rodzaj, odmiana, zestaw) {
  const nn = String(odmiana).padStart(2, '0');
  if (rodzaj === 'ccg') return `ccg-wieza-${nn}`;           // próba: jeden zestaw (katalog `ccg/`)
  // (`lz` — nazwa pliku z pola `model` pozycji, nie z odmiany)
  return zestaw === 'neon' ? `${rodzaj}-${nn}` : `${rodzaj}-${zestaw}-${nn}`;
}
/** Nazwa pliku celu: `<cel>-01` (neon) albo `<cel>-<zestaw>-01`. */
export function plikCeluZestawu(cel, zestaw) {
  return zestaw === 'neon' ? `${cel}-01` : `${cel}-${zestaw}-01`;
}

/** Zestaw brył dla frakcji gry (domyślne mapowanie; frakcja spoza tabeli — `neon`). */
export const ZESTAW_FRAKCJI = Object.freeze({ terra_nova: 'terra', mars: 'mars', belt_union: 'zlom', pirates: 'zlom' });
export const zestawDlaFrakcji = (frakcja) => ZESTAW_FRAKCJI[frakcja] || 'neon';
