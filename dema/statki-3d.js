// ============================================================
// Demo WebGPU: GENERATOR STATKÓW 3D (strona dema/statki-3d.html, Vite).
//
// Strona: własny WebGPURenderer (tylko tu — nie Core3D, nie w src/), scena i światło z obraz/scena.js, kamera
// ortograficzna pochylona (obraz/kamera.js), materiały TSL — jeden graf na rodzaj (obraz/materialy.js), siatki z danych
// generatora (obraz/okret.js). Post jak w grze: pass sceny (MSAA 4, HalfFloat) → siatka HDR → bloom gry → ACES gry
// → sRGB (src/3d/tsl/postGry.js, kolorGry.js), outputColorTransform = false.
//
// Generator jest czysty (dema/statki-3d/gen/, warianty w dema/statki-3d/warianty/<nazwa>/index.js): strona woła
// zbudujOkret(normalizujSpec(…)) → wypieczAO → OkretObraz.zbuduj. Układ: okręt +X dziób, +Y lewa burta, +Z góra;
// świat = płaszczyzna gry XY, Z w górę; okręt obraca się wokół Z o kurs.
//
// Adres: ?wariant=<nazwa> (bez parametru: gen/okret.js, a gdy go nie ma — wariant „zero”), ?kat= ?obrot= ?zoom=
//        ?ziarno= ?rozbior= ?az= ?el= (słońce) ?panel=0 (bez panelu — zrzuty) ?dpr= (sufit 2) ?cien=<rozmiar mapy>
//        ?eksp= ?bloom=0 ?ao=0 ?aoWatek=0 (AO na wątku strony zamiast w workerze) ?dwustronne=1 (diagnostyka nawinięcia)
//        ?cienAuto=1 (mapa cienia co klatkę — A/B).
//        ?fizyka=1 — okręt na żywo: trafienia, cięcie i taran na silniku belek gry, obraz przypięty do komórek i żywy
//        (wgniecenia, fałd, zawias brzegu dziury, kawałki zabitych komórek — opis niżej, przy FIZYKA); ?okrety=1 — bez
//        drugiego pancernika; ?fizykaCiecie=1 — geometria pocięta liniami siatki komórek (bez kawałków); ?zlom=0 — dawny
//        obraz zabitych komórek (płatki, które gasną) zamiast złomu przy ranie i brył-wraków (opis przy ZLOM); ?zlom=1 —
//        złom i bryły rundy 1, ?zlom=2…5 — rundy 2–5 (domyślnie ?zlom=6 — złom w pełnym 3D, opis przy ZLOM_STYL);
//        ?zar=1 — dawny żar ran (domyślnie nowy: biały rdzeń → wiśnia, opis przy ZAR_DAWNY); ?iskry=0 — bez iskier
//        (opis przy ISKRY); ?fizykaZiarno=<n> — fizyka powtarzalna
//        (ten sam przebieg akcji = to samo zdarzenie co do komórki; A/B wyglądów);
//        ?scena=masy — okręt 1 (ster) w skali 1,968 z masą i pancerzem Atlasa względem okrętu 2 = pancernik (Bellator)
//        w skali 1; ?scena=masy2 — okręt 1 = pancernik w skali 1, okręt 2 = mały okręt (skala 0,41, masa 1/6, pancerz
//        niszczyciela) — taran zależny od masy (opis przy SCENY_MAS); ?scena=pion — okręt 2 postawiony w PIONIE jako bryła 3D
//        silnika gry (opis przy SCENA_PION; ?wieza=lekka, ?zawies=1; T / Shift+T / Y — taran 300 / 800 / 1500 j/s,
//        B — kadr z boku); ?scena=frachtowiec — okręt 2 = długi FRACHTOWIEC z własnego GLB (Blender,
//        `.tmp/blender/frachtowiec-tn/eksport/`), własne ciało fizyki z rzutu z góry jego geometrii, pancerz zderzeń
//        frachtowca gry (long_haul_freighter 0,75), taran w połowę długości — zginanie i łamanie kadłuba (opis przy
//        SCENA_FRACHT; ?frachtowiec=s|m|l — klasa, domyślnie m; ?frachtowiecGlb=<adres> — inny plik).
//        ?glb=<adres pliku> — zamiast wariantu generatora model GLB (okręt z Blendera) puszczony tym samym torem:
//        AO, siatki, warstwy, rozbiór (adapter i jego parametry ?glbPodzial= ?glbUklad= ?glbFaza= ?glbDwustronne=
//        ?glbLampy= ?glbNaklejki= ?glbBez= ?glbSzkielet= — obraz/modelGlb.js),
//        np. ?glb=/.tmp/blender/pancernik-tn/eksport/pancernik-tn.glb
//        ?o1=<id>&o2=<id> — TRYB PARY: dwa okręty z modeli Blendera (katalog `dema/statki-3d/okrety.js`: flagowiec,
//        citadella, pancernik, niszczyciel, fregata, niszczyciel-piraci, frachtowiec-s / -m / -l) i ich zderzenia; adres ustawiają PRZYCISKI panelu („Okręt 1”,
//        „Okręt 2”, „Wczytaj”), sam włącza fizykę i zastępuje ?fizyka= ?scena= ?glb= ?frachtowiec= (opis przy PARA).
//        ?filtr= ?maleOdlamy= ?kozly= ?odbicia= (=1 / =0) — przełączniki ODŁAMKÓW dla narzędzi (w panelu: grupa „Odłamki”;
//        domyślnie włączone w trybie pary, wyłączone w dawnych scenach — opis przy ODLAMKI).
//        ?ladunek=pusty|ruda ?ruda=<id rudy> ?ciezar=1 — ŁADUNEK RUDY frachtowca (panel: grupa „Ładunek”; opis przy LADUNEK);
//        ?styk=bezOdbicia — wariant styku bez odbicia w zgniocie (przycisk „bez odbicia”).
//        ?slonceMoc= ?wypelnienie= ?otoczenie= (moce świateł — diagnostyka), ?m_<nastawa>=<liczba> (nastawy materiału,
//        np. ?m_zuzycie=0&m_linie=0), ?s_<nastawa>=<liczba albo a,b,c> (nastawy światła i nieba z NASTAWY_SCENY).
// Hak narzędzi (BRIEF § 6): window.__statki3d = { ready, error, setView(v), runFrames(n), stats(), bounds }.
// Sterowanie: kółko — zoom do miejsca pod kursorem, przeciąganie — przesuw, A / D — obrót okrętu, F / dwuklik — cały
// okręt, V — obraz-wzór użytkownika w rogu, H — panel.
// ============================================================
import * as THREE from 'three/webgpu';
import '../src/3d/three/zgodnosc.js';
import { dot, float, fract, max, nodeObject, pass, screenCoordinate, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { BloomGry, hdrBezpieczny } from '../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../src/3d/bloomConfig.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import * as KONTRAKT from './statki-3d/gen/kontrakt.js';
import { utworzScene, NASTAWY_SCENY } from './statki-3d/obraz/scena.js';
import { KameraOkretu } from './statki-3d/obraz/kamera.js';
import { utworzMaterialy, utworzMaterialyBryly, NASTAWY_ZYWE, BRYLY_NA_OKRET, KOMOREK_MAX } from './statki-3d/obraz/materialy.js';
import { OkretObraz, ustawKolejnosc } from './statki-3d/obraz/okret.js';
import { ZlomOkretu, LOS } from './statki-3d/fizyka/zlom.js';
import { IskryObraz, iskryZeSmierci, iskryZeZgniotu, iskryZRan } from './statki-3d/obraz/iskry.js';
import { KOLEJNOSC_OKRETOW, OKRETY_DEMA, adresPary, lotOkretu, paraZAdresu, wyborPoczatkowy } from './statki-3d/okrety.js';
import { LadunekRudy, PulaZiaren, bilansRudy } from './statki-3d/ladunek/ruda.js';
import { ZiarnaObraz } from './statki-3d/ladunek/obraz.js';
import { PulaPylu } from './statki-3d/ladunek/pyl.js';
import { PylObraz } from './statki-3d/ladunek/pylObraz.js';

// Generatory znane serwerowi Vite (lista z dysku — brak pliku nie daje żądania 404 w konsoli).
const WARIANTY = import.meta.glob('./statki-3d/warianty/*/index.js');
const DOCELOWY = import.meta.glob('./statki-3d/gen/okret.js');
const MODUL_AO = import.meta.glob('./statki-3d/gen/ao.js');

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const DEG = Math.PI / 180;
const WZOR_URL = '/.tmp/statki-3d/wzor-pancernik-tn.jpg';
const STALA_DOJSCIA = 0.09;          // s — kurs i rozbiór dochodzą do wartości zadanych
const OBROT_KLAWISZY = 50;           // °/s pod A / D
const KLATKI_POD_KURTYNA = 3;        // quad postu z bloomem i pass mapy cienia kompilują się przy pierwszym rysunku
const KLATKI_POMIJANIA = 60;         // rysunek pomijany dłużej (i dłużej niż CZAS_POMIJANIA_MS) = błąd z nazwą siatki
const CZAS_POMIJANIA_MS = 2500;      // …przy 240 kl/s sama liczba klatek to ćwierć sekundy — za mało na wolną kompilację w tle

const liczba = (nazwa, domyslna) => {
  const v = params.get(nazwa);
  if (v === null || v === '') return domyslna;
  const n = Number(v);
  return Number.isFinite(n) ? n : domyslna;
};
const ogranicz = (v, a, b) => (v < a ? a : v > b ? b : v);
const mod360 = (v) => ((v % 360) + 360) % 360;
const NAZWY_WARSTW = { rdzen: 'rdzeń', szkielet: 'szkielet', systemy: 'systemy', pancerz: 'pancerz', detal: 'detal', emisja: 'światła' };

// ---------------------------------------------------------------------------------------------------- stan i hak

const S = {
  // widok zadany (kamera ma własne wartości bieżące)
  kat: ogranicz(liczba('kat', 40), 0, 85),
  obrot: mod360(liczba('obrot', 35)), obrotTeraz: 0,
  rozbior: ogranicz(liczba('rozbior', 0), 0, 1), rozbiorTeraz: 0,
  az: liczba('az', NASTAWY_SCENY.az), el: liczba('el', NASTAWY_SCENY.el),
  dopasowany: false,               // kadr „cały okręt” — trzymany przy zmianie rozmiaru okna
  // wejście
  klawiszA: false, klawiszD: false, ciag: false, px: 0, py: 0, uiBrudne: false,
  // pętla
  ostatnia: 0, klatki: 0, cienKlatki: 8, czekajacy: [], bledyKlatki: 0,
  fps: 0, fpsKlatki: 0, fpsCzas: 0, rysunkiKlatki: 0, trojkatyKlatki: 0,
  // wyniki
  wariant: '', spec: null, czasBudowyMs: 0, czasGeneratoraMs: 0, czasAoMs: 0, czasSiatekMs: 0, czasRozgrzewkiMs: 0,
  bledy: [], uwagi: [], odsloniete: false, pipelineSync: 0, pipelineSyncNazwy: [], pominieteRysunki: 0,
  pominieteNazwy: [], pominieteStale: [],
  aoWWatku: false,
  wzor: ''                          // '' — nie próbowano, 'jest', 'brak'
};

const hak = window.__statki3d = {
  ready: false,
  error: null,
  bounds: null,
  setView() { return null; },
  runFrames() { return Promise.resolve(false); },
  stats() { return { trojkaty: 0, rysunki: 0, wierzcholki: 0, czasBudowyMs: 0, bledy: S.bledy.slice(), uwagi: S.uwagi.slice() }; }
};

const bledyEl = $('errors');
function zglos(tekst) {
  const t = String(tekst);
  if (S.bledy.length < 40) S.bledy.push(t);
  if (!hak.ready && !hak.error) hak.error = t;
  bledyEl.style.display = 'block';
  if (bledyEl.textContent.length < 6000) bledyEl.textContent += `${t}\n`;
  console.error(t);
}
function uwaga(tekst) {
  if (S.uwagi.length < 40 && !S.uwagi.includes(tekst)) S.uwagi.push(tekst);
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));

// FIZYKA OKRĘTU NA ŻYWO (?fizyka=1, dema/statki-3d/fizyka/): płaski kadłub silnika belek gry (HullBodies z src/game, bez
// globali gry) z maski rzutu brył pancernika; geometria okrętu przypięta do komórek (aKomorka — przypnijCzesc) i podzielona
// na KAWAŁKI (kawalkiCzesci); ?fizykaCiecie=1 — geometria pocięta liniami siatki (przytnijDoSiatki, bez kawałków).
// ŻYWE ZNISZCZENIA (materialy.js, wezlyZywe; stan komórek: fizyka/zgniot.js): geometria idzie za węzłami silnika
// (wgniecenia, fałd w pionie ze ściśnięcia, normalne z jakobianu), płyty przy dziurze odginają się na zawiasie, brzeg
// rany jest poszarpany, osmalony i krótko się żarzy, a zabita komórka rozpada się na kawałki (płyty, belki, rury osobno),
// które lecą z pędem śmierci (silnik + pęd broni), koziołkują i gasną w 1–2,5 s.
// DWA OKRĘTY: drugi pancernik (ta sama geometria, własny stan) stoi obok; okrętem 1 steruje się W / S (ciąg) i A / D
// (obrót) z osiągami pancernika z gry (shipFlightSpecs: 643 j/s, 325 j/s², hamowanie 400, obrót 30°/s, 34°/s²); T — taran
// od nowa (okręt 1 rozpędzony 300 j/s w burtę okrętu 2; Shift+T — 800 j/s); zderzenie liczy silnik (prawo kontaktu v2
// gry, `HullBodies.init`). Klik w okręt = strzał wybraną bronią w punkt pod kursorem (1 ciężki pocisk, 2 torpeda,
// 3 armata), C — rzaz w poprzek okrętu przez punkt pod kursorem, R — nowe okręty. Kurs (suwak) obraca tylko kadr.
// Fizyka kroczy 60 Hz w pętli strony (oba okręty w jednym kroku silnika); obraz w RAMIE: świat dema przesunięty do
// okrętu 1 (kamera idzie za nim; taran — rama startuje w miejscu zderzenia i jedzie za środkiem obu okrętów, więc
// sklejone okręty nie wyjeżdżają z kadru).
// Hak: __statki3d.fizyka = { traf(x, y, bron, opc), tnij(x0, y0, x1, y1, opc), reset(), kroki(n), stan(), auto(wl),
// strzal(px, py, bron), taran(v, opc), ster(ciag, obrot), okret(i), rama(tryb), sprawdz() → Promise,
// odlamki({ filtr, male, kozly, odbicia }) → stan przełączników, ladunek({ ruda, ciezar, pyl }) → stan i bilans ziaren,
// klatki240(n, opc) — pomiar płynności } — punkty
// w układzie okrętu (ciało 0) okrętu `opc.okret` (domyślnie ostatnio wybranego — `okret(i)`, 0 = okręt 1);
// traf / tnij / reset / kroki / taran przejmują zegar fizyki (krok tylko przez kroki(n)).
/**
 * PARA OKRĘTÓW (?o1=<id>&o2=<id>, `dema/statki-3d/okrety.js`): tryb do prób zderzeń — okręt 1 (ster) i okręt 2 to dowolne
 * dwa modele z katalogu (pancernik, niszczyciel, fregata, frachtowiec S / M / L), każdy z własnym ciałem fizyki. Parę
 * wybiera się PRZYCISKAMI panelu (wiersz „Okręt 1 / Okręt 2”, potem „Wczytaj” — strona przeładowuje się z nową parą);
 * adres z `o1` / `o2` sam włącza fizykę, a `fizyka`, `scena`, `glb`, `frachtowiec` nie są wtedy czytane.
 * Fizyka jak w scenie frachtowiec, dla dowolnej pary: oba okręty liczą się na WSPÓLNYM OKNIE maski (shader zna jedną
 * siatkę komórek; z pancernikiem — okno pancernika poszerzone o drugi okręt, `oknoWspolne`; bez niego — `oknoPudel`),
 * maska pancernika z rzutu brył (`maskaPancernikaWOknie` — komórki jak we wszystkich wcześniejszych scenach), pozostałych
 * z rzutu z góry trójkątów modelu (`maskaModelu`); pancerz zderzeń, masa encji i osiągi lotu (ster, pilot NPC) z danych
 * gry. Dwa razy ten sam model — jedna geometria na GPU, dwa stany. Para pancernik + frachtowiec M liczy się co do
 * komórki jak `?scena=frachtowiec`.
 */
const PARA = paraZAdresu(params);
const FIZYKA = params.get('fizyka') === '1' || !!PARA;
/**
 * Pojemność buforów stanu komórek shadera [komórek obu okrętów razem] (`utworzMaterialy`, opis przy `KOMOREK_MAX`):
 * tryb pary — 2 × limit jednego okrętu (dwa duże okręty: flagowiec 108 × 36 komórek okna), inne sceny — jak dotąd.
 */
const KOMOREK_BUFORA = PARA ? 2 * KOMOREK_MAX : KOMOREK_MAX;
const FIZYKA_HZ = 60;
const FIZYKA_KROKI_MAX = 5;          // kroków fizyki na klatkę (dogonienie po przycięciu karty)
/**
 * GŁADKI OBRAZ (`fizyka/gladko.js`): fizyka kroczy 60 Hz, obraz w takcie monitora. Pozy ciał (okręty, wraki, bryła —
 * kwaternion) i rama obrazu są interpolowane między krokami (α = akumulator · 60, jak render(alpha) gry) po filtrze FIR2
 * (drgania póz w styku), wgniecenia — po filtrze FIR3 (naprzemienne drganie węzłów frontu w styku nie idzie do obrazu);
 * JEDEN zegar obrazu dla ramy, póz, kawałków i cienia. ?gladko=0 — dawny obraz (pozy z ostatniego kroku) do A/B.
 */
const GLADKO = params.get('gladko') !== '0';
/**
 * ODŁAMKI (zadanie „odłamki i drgania”, 2026-12-03) — cztery przełączniki panelu (grupa „Odłamki”, hak
 * `__statki3d.fizyka.odlamki({ … })`); domyślnie WŁĄCZONE w trybie pary (?o1=&o2=), wyłączone w dawnych scenach (te
 * zostają co do bitu); flaga adresu (=1 / =0) nadpisuje domyślne — dla narzędzi:
 *  - filtr (?filtr=) — WSPÓLNE JĄDRO OBRAZU (`fizyka/gladko.js`, tryb `spline`): pozy ciał i wgniecenia przez ten sam filtr
 *    (FIR2 + kwadratowy B-spline), jedno opóźnienie obrazu (1 krok w chwili α = 0) dla ramy, póz, wgnieceń, czasu i pozy
 *    śmierci komórki, złomu przy ścianie, bryły sceny pion i cienia; komórka w wraku dziedziczącym historię pozy nie skacze
 *    przy rozpadzie. Działa z gładkim obrazem (bez ?gladko=0);
 *  - male (?maleOdlamy=) — MAŁE ODŁAMY JAKO KAWAŁKI 3D (`fizyka/styk.js`, `ustawMaleOdlamy`; `fizyka/zlom.js`, styl 6):
 *    odłam silnika mniejszy niż `PROG_ODLAMU` komórek nie zostaje słupem na całą wysokość okrętu — silnik go rozbija, a jego
 *    komórki lecą kawałkami złomu 3D (góra / dół / wnętrze) z prędkością odłamu; kawałki 3D z mocniejszym pionem
 *    i szybszym koziołkowaniem (czytelne pod kątem 40°);
 *  - kozly (?kozly=) — KOZIOŁKOWANIE ŚREDNICH ODŁAMÓW W OBRAZIE (`obraz/okret.js`, `fizyka/koziol.js`): wrak od progu małych
 *    do `KOZIOL_MAX` komórek obraca się w obrazie wokół osi w płaszczyźnie gry i dryfuje w pionie (od zera w chwili
 *    oderwania); fizyka zostaje płaska;
 *  - odbicia (?odbicia=) — KAWAŁKI 3D ODBIJAJĄ SIĘ OD OKRĘTÓW (`fizyka/odbicia.js`): raz na krok test kawałków z tabeli
 *    brył przeciw żywym kadłubom (mapa wysokości + żywe komórki), odbicie ze stratą energii, tor ciągły w położeniu.
 */
/**
 * ŁADUNEK RUDY (`dema/statki-3d/ladunek/`, zadanie „ładunek rudy”, 2026-12-04): frachtowiec (S / M / L) wiezie rudę
 * z „fizycznej rudy” huty (`dema/ring-dzielnice/huta/ruda/rudy.js` — pięć rud) w kontenerach modelu (`ladownie` z adaptera
 * GLB); ruda jest zapasem komórek, a gdy komórka ginie (albo pęka obok niej kadłub) ziarna wysypują się i lecą w próżni
 * (tor w shaderze — `ladunek/obraz.js`, odbicia od kadłubów raz na krok, budżet puli). Panel: grupa „Ładunek” (pusty / ruda
 * i rodzaj rudy, „ciężar rudy”); hak `__statki3d.fizyka.ladunek({ ruda, ciezar })`. Domyślnie: w trybie pary RUDA ŻELAZA
 * u każdego okrętu z kontenerami (frachtowce), dawne sceny — bez ładunku (bez siatki ziaren). ?ladunek=pusty|ruda,
 * ?ruda=<id rudy> (zelazo, miedz, glin, tytan, weglista), ?ciezar=1 — CIĘŻAR RUDY: masa węzłów komórek z ładunkiem ×
 * (1 + zapas / największy zapas komórki), środek masy i bezwładność od nowa (`fizyka/cialo.js`, `dociazKomorki`); domyślnie
 * wyłączony — zmienia wynik zderzenia (liczby w raporcie zadania).
 */
const LADUNEK = {
  wl: !!PARA && params.get('ladunek') !== 'pusty',
  ruda: ['zelazo', 'miedz', 'glin', 'tytan', 'weglista'].includes(params.get('ruda')) ? params.get('ruda') : 'zelazo',
  ciezar: params.get('ciezar') === '1',
  // PYŁ z rozerwanych kontenerów (`ladunek/pyl.js`, `ladunek/pylObraz.js`): kłęby w barwie rudy z każdego wysypu;
  // ?pyl=0 — bez pyłu (obraz i liczby jak przed pyłem)
  pyl: params.get('pyl') !== '0',
};
const przelacznikOdlamkow = (nazwa) => (params.get(nazwa) === '1' ? true : params.get(nazwa) === '0' ? false : !!PARA);
const ODLAMKI = {
  filtr: GLADKO && przelacznikOdlamkow('filtr'),
  male: przelacznikOdlamkow('maleOdlamy'),
  kozly: przelacznikOdlamkow('kozly'),
  odbicia: przelacznikOdlamkow('odbicia'),
};
/**
 * STYK (`fizyka/styk.js`): wariant prawa kontaktu — nastawy silnika podane przez demo (gra bez zmian): gra | miekki (bez
 * odbicia: okręty po zderzeniu zostają przy sobie) | taran (głębszy zgniot przy prędkościach lotu) | banan | bezOdbicia (jak
 * gra, w zgniocie `restitution` 0 — taranowany okręt nie drga co krok). K — następny wariant.
 */
const STYK_START = ['gra', 'miekki', 'taran', 'banan', 'bezOdbicia'].includes(params.get('styk')) ? params.get('styk') : 'gra';
/**
 * PILOT NPC (`fizyka/styk.js`, `pilotNpc`): okręt bez steru hamuje dryf i obrót jak NPC bez rozkazu w grze (regulator
 * prędkości lotu: do 400 j/s², 34°/s²) — po zderzeniu nie odpływa bez końca; taranujący trzyma prędkość do styku.
 * Okręt 1 po użyciu steru (W / S / A / D) — bez pilota. ?pilot=0 — wył.
 */
const PILOT = params.get('pilot') !== '0';
/**
 * ZŁOM, KTÓRY ZOSTAJE (`fizyka/zlom.js`): zgnieciona komórka zostaje przy ranie jako sprasowany, pogięty złom przyparty
 * do żywego kadłubu (stos rośnie przed czołem tarana), a broń i rozdarcie odrywają BRYŁY-WRAKI po kilka komórek, które
 * lecą balistycznie i nie znikają (budżet: najstarsze, tylko poza kadrem). Płatki zostają jako krótki dodatek przy
 * trafieniu (brzeg krateru). ?zlom=0 — dawny obraz: każda zabita komórka rozpada się na płatki, które gasną w 1–2,5 s.
 */
const ZLOM = params.get('zlom') !== '0';
/**
 * STYL ZŁOMU: ?zlom=1 — wygląd rundy 1 (liczby jak w rundzie 1: bryły na całą wysokość kadłuba, złom z obrotem kawałków);
 * ?zlom=2 — runda 2 (co do bitu): bryły dzielone po wysokości i warstwie (górna płyta z pasem kratownicy, dolna płyta,
 * wnętrze jako złom przy ścianie krateru), odrzut i rozchylenie od klatki trafienia, goły metal zamiast czerni na spodzie,
 * złom jako harmonijka (spójne pole fałdy, stos o ograniczonej grubości), przejścia warstw z ciągłą prędkością;
 * domyślnie (?zlom=3) — runda 3: sterta tarana ZA ścianą, po stronie ofiary (do 2 boków głębokości, wznos ponad pokład
 * z liczby warstw, arkusz pokładu na wierzchu i zawinięty na czole i bokach, wnętrze schowane), płaty pokładu odgięte przy
 * ścianie krateru, wnętrze przy ścianie z gołego metalu, światło otoczenia na złomie i bryłach, żebra na spodzie płyt,
 * dolne bryły odlatują w bok, pas kratownicy komórek bez płyt pokładu nie leci, budżet brył 900 komórek;
 * ?zlom=3 — runda 3 (co do bitu); ?zlom=4 — runda 4: sterta tarana z GRUBYCH PŁYT (pokład każdej zgniecionej
 * komórki w naturalnej skali na grubej płycie z krawędzią cięcia i spodem z gołego metalu, pochylonej 25–75°, z jednym
 * załamaniem; najnowsza wstaje z pokładu przy czole, starsze idą w głąb i toną pod stertę; reszta komórki — niski rdzeń
 * z gołego metalu pod płytami), nadmiar pełnych kolumn odlatuje jako bryły wzdłuż czoła styku, światło otoczenia złomu
 * i brył o połowę słabsze; domyślnie (?zlom=5) — runda 5: sterta z DUŻYCH POGIĘTYCH ARKUSZY (2–6 sąsiednich zgniecionych
 * komórek = jeden arkusz, pokład ciągły przez granice komórek, 1–2 załamania, skręcenie, poszarpany obrys, jasna krawędź
 * cięcia; arkusze zachodzą na siebie jak kra — najnowszy przy czole, starsze głębiej i stromiej), nadmiar odlatuje jako
 * te same arkusze w układzie ofiary (idzie za jej raną): 20–60 j/s w bok wzdłuż czoła, gaśnie, chmura kończy się
 * 100–250 j. od rany (`fizyka/zlom.js`, STYL 5); ?zlom=5 — runda 5 (co do bitu); domyślnie (?zlom=6) — ZŁOM W PEŁNYM 3D:
 * wszystko jak w stylu 5, ale to, co się odrywa (bryły broni i rozdarcia, stosy bez podpory, arkusze nadmiaru), leci jak
 * w próżni — prędkość komórki w chwili oderwania + wyrzut od miejsca zderzenia w pełnej bryle kąta (wyraźnie w górę i w
 * dół od płaszczyzny gry, z przewagą „na zewnątrz od żywej masy” i kierunku uderzenia), wielkość z energii zderzenia
 * i odwrotnie do masy kawałka, koziołkowanie wokół trzech osi (∝ 1 / rozmiar), stała prędkość liniowa i kątowa — bez
 * gaśnięcia i bez „opadania” (`fizyka/zlom.js`, STYL 6). Sterta przy ranie bez zmian.
 */
const ZLOM_STYL = params.get('zlom') === '1' ? 1 : params.get('zlom') === '2' ? 2 : params.get('zlom') === '3' ? 3 : params.get('zlom') === '4' ? 4 : params.get('zlom') === '5' ? 5 : 6;
/**
 * ŻAR RAN (`obraz/materialy.js`, nastawy `zar*` w NASTAWY_ZYWE): domyślnie NOWY — brzeg rany to rozgrzany metal (biały
 * rdzeń z bloomem, stygnie przez żółć i pomarańcz do wiśni w kilka sekund, nierówny: plamy, żyłki, migotanie; przekrój
 * w plamach; słabszy żar rozdartych krawędzi odłamków i arkuszy); ?zar=1 — dawny żar (jedna pomarańczowa barwa, gaśnie
 * w ~1 s). Jeden graf, wybór uniformem `zarNowy`.
 */
const ZAR_DAWNY = params.get('zar') === '1';
/**
 * ISKRY (`obraz/iskry.js`, tryb fizyki): snopy iskier z komórek, które giną — zgniot w styku (wzdłuż linii styku, w górę
 * i w dół; gęściej i szybciej przy większej prędkości zderzenia), trafienie, cięcie, pęknięcie. Próżnia: prędkość komórki
 * + wyrzut, lot po prostej, 0,3–1,5 s. Jedna partia instancji (pierścień 12 288). ?iskry=0 — bez iskier.
 */
const ISKRY = params.get('iskry') !== '0';
/**
 * STOPNIE ZNISZCZENIA KOMÓRKI (`fizyka/rany.js`, tryb fizyki; domyślnie włączone, ?rany=0 — dotychczasowy krater na
 * wylot co do bitu): trafienie bronią z kraterem dokłada komórkom głębokość rany z profilu broni (środek głęboko,
 * obrzeże płytko; kolejne trafienia sumują się). Stopień 1 — zerwany pancerz (płyty odlatują, widać kratownicę i
 * systemy), 2 — wypalone wnętrze (zostaje kratownica), 3 — dziura na wylot (komórka ginie w fizyce jak dotąd). Komórki
 * w stopniu 1–2 żyją. Taran, zgniot i cięcie (C) — bez zmian; scena pion — bez zmian. Każde trafienie ze stopniami
 * pcha i wgniata kadłub (uderzenie bez krateru silnika — także bez zabitej komórki); ?ped=0 — bez tego (A/B).
 */
const RANY = params.get('rany') !== '0';
const PED_RAN = params.get('ped') !== '0';
/**
 * FIZYKA POWTARZALNA (?fizykaZiarno=<liczba>): silnik gry losuje (`Math.random` w src/game/hullBodies.js — rozrzut
 * odłamków, obrót wraków); na czas kroków, trafień, cięć i tworzenia ciał strona podmienia `Math.random` na generator
 * z ziarnem (od nowa przy każdym resecie i taranie) — ten sam przebieg akcji daje to samo zdarzenie co do komórki, więc
 * A/B dwóch wyglądów (?zlom=1 kontra domyślny) porównuje to samo zniszczenie. Bez parametru — jak dotąd.
 */
const ZIARNO_FIZYKI = params.has('fizykaZiarno') && Number.isFinite(Number(params.get('fizykaZiarno'))) ? Number(params.get('fizykaZiarno')) >>> 0 : null;
const _losFizyki = { a: ZIARNO_FIZYKI || 0 };
const _mathRandom = Math.random;
const _losZZiarnem = () => {
  let t = (_losFizyki.a = (_losFizyki.a + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** `fn()` z losowaniem fizyki z ziarnem (bez ?fizykaZiarno — zwykłe wołanie). Akcje (trafienie, cięcie, nowe ciała). */
function zLosemFizyki(fn) {
  if (ZIARNO_FIZYKI === null) return fn();
  Math.random = _losZZiarnem;
  try { return fn(); } finally { Math.random = _mathRandom; }
}
/** Krok fizyki bez domknięcia (pętla klatki): włącz / wyłącz losowanie z ziarnem. */
function losFizykiWl() { if (ZIARNO_FIZYKI !== null) Math.random = _losZZiarnem; }
function losFizykiWyl() { if (ZIARNO_FIZYKI !== null) Math.random = _mathRandom; }
/** Nowa sekwencja losowań fizyki (reset sceny, taran) — każdy scenariusz od resetu jest powtarzalny. */
function ziarnoOdNowa() { if (ZIARNO_FIZYKI !== null) _losFizyki.a = ZIARNO_FIZYKI; }
const OKRETY = !PARA && FIZYKA && params.get('okrety') === '1' ? 1 : 2;
/**
 * SCENY MAS (?scena=…): okręty o różnej wielkości i masie (każdy okręt własna skala — maska fizyki w tej skali przy tej
 * samej komórce 15 j., masa zderzeń z powierzchni jak w grze; `fizyka/skala.js` tłumaczy stan na obraz przypięty raz).
 * Liczby z pomiaru kadłubów gry w Node (`.tmp/statki-3d/taran/krok1-gra.mjs`): masa zderzeń Atlasa 799 tys., Bellatora
 * 207 tys. (3,87 : 1), pancerz zderzeń Atlas 16, pancernik 3, niszczyciel 1,5 (`src/data/hullArmor.js`).
 *  - masy:  okręt 1 = dubler Atlasa z modelu pancernika: skala 1,968 (masa 866 tys. = 3,87 × pancernik dema w skali 1,
 *           224 tys.), pancerz Atlasa; okręt 2 = pancernik (Bellator) w skali 1;
 *  - masy2: okręt 1 = pancernik w skali 1; okręt 2 = mały okręt w skali 0,41 (masa 37 tys. = 1/6), pancerz niszczyciela.
 * Bez parametru: dwa równe pancerniki (skala 1, pancerz pancernika) — jak dotąd.
 */
const SCENY_MAS = Object.freeze({
  masy: Object.freeze([{ skala: 1.968, profil: 'atlas', masaGry: 800000, nazwa: 'dubler Atlasa' }, { skala: 1, nazwa: 'pancernik' }]),
  masy2: Object.freeze([{ skala: 1, nazwa: 'pancernik' }, { skala: 0.41, profil: 'terran_destroyer', masaGry: 9000, nazwa: 'mały okręt' }]),
});
const SCENA = FIZYKA && !PARA ? (params.get('scena') || '') : '';
/**
 * SCENA FRACHTOWIEC (?scena=frachtowiec): okręt 1 = pancernik (`?glb=` jak dotąd), okręt 2 = długi frachtowiec TN z
 * własnego GLB (`FRACHTOWCE`, ?frachtowiec=s|m|l, domyślnie m; ?frachtowiecGlb=<adres> — inny plik). Shader żywych
 * zniszczeń zna jedną siatkę komórek, więc oba okręty liczą się na WSPÓLNYM OKNIE maski (`fizyka/maskaModelu.js`,
 * `oknoWspolne`: okno pancernika poszerzone o obrys frachtowca, linie siatki na swoich miejscach — pancernik ma te same
 * komórki co w innych scenach); każdy okręt — własna maska w tym oknie (frachtowiec: rzut z góry wszystkich trójkątów
 * jego geometrii, `maskaModelu`), własne przypięcie obrazu, złom i mapa wysokości. Masa zderzeń z powierzchni jak dla
 * każdego okrętu dema, pancerz zderzeń frachtowca gry (`long_haul_freighter` — 0,75, `src/data/hullArmor.js`; kadłub
 * gry o tej długości). Taran (T / Shift+T) trafia frachtowiec w połowę długości szablonu pod kątem prostym; Z — taranuje
 * frachtowiec (dziobem w połowę burty pancernika).
 */
const SCENA_FRACHT = SCENA === 'frachtowiec';
const FRACHTOWCE = Object.freeze({
  s: '/.tmp/blender/frachtowiec-tn/eksport/s/frachtowiec-tn-s.glb',
  m: '/.tmp/blender/frachtowiec-tn/eksport/frachtowiec-tn.glb',
  l: '/.tmp/blender/frachtowiec-tn/eksport/l/frachtowiec-tn-l.glb',
});
const KLASA_FRACHTOWCA = Object.hasOwn(FRACHTOWCE, params.get('frachtowiec') || '') ? params.get('frachtowiec') : 'm';
const GLB_FRACHTOWCA = params.get('frachtowiecGlb') || FRACHTOWCE[KLASA_FRACHTOWCA];
/** Pancerz zderzeń frachtowca (profil gry) i masa encji gry (ciąg — zderzenia liczy masa z powierzchni). */
const PROFIL_FRACHTOWCA = 'long_haul_freighter';
// okręty sceny frachtowiec i pary: okno i maski dopisuje `przygotujFizyke` (zależą od obrysu modelu)
const OKRETY_SCENY = PARA
  ? [PARA.o1, PARA.o2].map((id) => {
    const w = OKRETY_DEMA[id];
    return { skala: 1, profil: w.profil, ...(w.masaGry > 0 ? { masaGry: w.masaGry } : {}), nazwa: w.nazwa };
  })
  : SCENA_FRACHT
  ? [{ skala: 1, nazwa: 'pancernik' }, { skala: 1, profil: PROFIL_FRACHTOWCA, nazwa: `frachtowiec ${KLASA_FRACHTOWCA.toUpperCase()}` }]
  : SCENY_MAS[SCENA] || [{ skala: 1 }, { skala: 1 }];
/** Nazwy okrętów 1 i 2 w napisach panelu (tryb pary — z katalogu; dawne sceny — „okręt 1 / 2”). */
const NAZWY_OKRETOW = PARA ? [OKRETY_DEMA[PARA.o1].nazwa, OKRETY_DEMA[PARA.o2].nazwa] : ['okręt 1', 'okręt 2'];
/**
 * SCENA PION (?scena=pion): okręt 2 to ten sam pancernik POSTAWIONY W PIONIE (oś długości wzdłuż Z świata, płaszczyzna
 * gry przecina go w połowie długości, pokład ku +Y — ku okrętowi 1) jako BRYŁA 3D silnika gry (`fizyka/bryla.js`,
 * `HullBodies.createSolid`), obraz z tej samej geometrii (`obraz/bryla.js`). Ciało swobodne, bez grawitacji.
 * ?wieza=lekka — bryła o ¼ masy i pancerzu zderzeń 1 (pancernik: 3) — wariant, w którym taran przebija;
 * ?zawies=1 — „zawieszenie” po stronie dema: po każdym kroku bryła (ciało 0) wraca na swoje z, bez prędkości pionowej
 * i obrotu poza osią Z świata (silnik wypycha bryłę z płata okrętu płaskiego w pionie — reguła pary mieszanej).
 */
const SCENA_PION = SCENA === 'pion';
const WIEZE = Object.freeze({ pelna: Object.freeze({ masa: 1, pancerz: 0 }), lekka: Object.freeze({ masa: 0.25, pancerz: 1 }) });
const WIEZA = SCENA_PION ? (WIEZE[params.get('wieza')] || WIEZE.pelna) : null;
const ZAWIES = SCENA_PION && params.get('zawies') === '1';
/** Prędkości tarana sceny pion: T, Shift+T, Y [j/s]. */
const TARAN_PION = Object.freeze({ KeyT: 300, ShiftKeyT: 800, KeyY: 1500 });
/**
 * Drugi okręt „stoi obok”: prawa burta okrętu 1, odstęp ~60 j. między oknami masek (skala 1: y = −480). Tryb pary:
 * `przygotujFizyke` podmienia pozę na liczoną z SZABLONÓW obu okrętów (60 j. między burtami).
 */
let POZA_OKRETU_2 = SCENA_PION
  ? Object.freeze({ x: 0, y: -330, kat: 0 })        // bryła: pokład (y + 60) ~60 j. od prawej burty okrętu 1 (y −210)
  : SCENA_FRACHT
    // frachtowiec (burta szablonu ±60 j., klasa L ±105) ~60 j. od prawej burty pancernika
    ? Object.freeze({ x: 0, y: -(210 + 60 + (KLASA_FRACHTOWCA === 'l' ? 105 : 60)), kat: 0 })
  : Object.freeze({ x: 0, y: -(210 * ((OKRETY_SCENY[0].skala || 1) + (OKRETY_SCENY[1].skala || 1)) + 60), kat: 0 });
/** Osiągi pancernika z gry (src/data/shipFlightSpecs.js, klasa battleship); tryb pary — osiągi okrętu 1 z katalogu. */
const LOT = PARA ? lotOkretu(PARA.o1) : Object.freeze({ maxSpeed: 643, accel: 325, decel: 400, turnRate: 30 * Math.PI / 180, turnAccel: 34 * Math.PI / 180 });
/** Tryb pary: osiągi pilota NPC każdego okrętu (hamowanie dryfu i obrotu jak NPC tej klasy w grze, `fizyka/styk.js`). */
const LOTY_PILOTA = PARA
  ? [PARA.o1, PARA.o2].map((id) => { const L = lotOkretu(id); return Object.freeze({ decel: L.decel, turnAccel: L.turnAccel, tau: 0.3 }); })
  : null;
const opcjePilota = (nr, o = {}) => (LOTY_PILOTA && LOTY_PILOTA[nr] ? { ...o, lot: LOTY_PILOTA[nr] } : o);
/** Bronie klawiszy 1–3 (klucze `BRONIE` z fizyka/cialo.js) i cięcie. */
const BRONIE_DEMA = Object.freeze({ Digit1: 'yamato', Digit2: 'torpeda', Digit3: 'armata', KeyC: 'ciecie' });
const SONDA_KLIKU = 12;              // j. — sonda strzału z kliku: trafienie tam, gdzie wskazano (nie pierwszy węzeł na torze)
const KLIK_PX = 5, KLIK_MS = 450;    // klik = puszczenie bliżej niż 5 px od wciśnięcia i szybciej niż 0,45 s

// tryb pary: kurtyna mówi, która para się wczytuje
const kurtynaTekst = (t) => { $('kurtyna-tekst').textContent = PARA ? `${NAZWY_OKRETOW[0]} + ${NAZWY_OKRETOW[1]} — ${t}` : t; };
if (params.get('panel') === '0') document.body.classList.add('czysto');

// ------------------------------------------------------------------------------------- panel: wybór pary okrętów

/**
 * Przyciski „Okręt 1” i „Okręt 2” (katalog `statki-3d/okrety.js`): klik zaznacza wybór (obwódka przerywana), „Wczytaj”
 * przeładowuje stronę z parą w adresie (?o1=&o2= — `adresPary` zdejmuje parametry dawnych scen). Wczytana para ma
 * przyciski wypełnione. Podpięte PRZED startem strony, więc działają także, gdy wczytanie modelu się nie powiedzie
 * (kurtyna z błędem zostaje pod panelem — klasa `blad-startu`).
 */
function panelPary() {
  const wczytaj = $('b-wczytaj'), rzedy = [$('w-o1'), $('w-o2')];
  if (!wczytaj || !rzedy[0] || !rzedy[1]) return;
  const start = wyborPoczatkowy(params);
  const wybrane = [start.o1, start.o2];
  const wczytane = start.wczytana ? [start.o1, start.o2] : [null, null];
  const przyciski = [[], []];
  const odswiez = () => {
    for (let i = 0; i < 2; i++) {
      for (const b of przyciski[i]) {
        const id = b.dataset.okret;
        b.classList.toggle('wl', id === wczytane[i]);
        b.classList.toggle('wybrany', id === wybrane[i] && id !== wczytane[i]);
      }
    }
    wczytaj.classList.toggle('trzeba', wybrane[0] !== wczytane[0] || wybrane[1] !== wczytane[1]);
    wczytaj.textContent = `Wczytaj: ${OKRETY_DEMA[wybrane[0]].nazwa} + ${OKRETY_DEMA[wybrane[1]].nazwa}`;
  };
  for (let i = 0; i < 2; i++) {
    for (const id of KOLEJNOSC_OKRETOW) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.okret = id;
      b.textContent = OKRETY_DEMA[id].nazwa;
      b.title = `${OKRETY_DEMA[id].opis} — okręt ${i + 1}${i === 0 ? ' (ster W / S / A / D)' : ''}`;
      b.addEventListener('click', () => { wybrane[i] = id; odswiez(); b.blur(); });
      rzedy[i].appendChild(b);
      przyciski[i].push(b);
    }
  }
  wczytaj.addEventListener('click', () => { location.search = adresPary(location.search, wybrane[0], wybrane[1]); });
  odswiez();
}
panelPary();

// ------------------------------------------------------------------------------------------------- generator okrętu

async function wczytajGenerator() {
  // tryb pary: okręt 1 z katalogu (adres pliku z `okrety.js`), inaczej ?glb= albo wariant generatora
  const glb = PARA ? OKRETY_DEMA[PARA.o1].glb : params.get('glb');
  if (glb) {
    // model z pliku GLB zamiast wariantu: adapter oddaje „moduł” o kształcie wariantu (zbudujOkret → OkretDane)
    const { generatorZGlb } = await import('./statki-3d/obraz/modelGlb.js');
    return generatorZGlb(glb, params, kurtynaTekst, PARA ? { skala: OKRETY_DEMA[PARA.o1].skala } : {});
  }
  const nazwa = params.get('wariant');
  const znane = Object.keys(WARIANTY).map((k) => k.split('/').slice(-2, -1)[0]).sort();
  if (nazwa) {
    const laduj = WARIANTY[`./statki-3d/warianty/${nazwa}/index.js`];
    if (!laduj) throw new Error(`nie ma wariantu „${nazwa}” (dema/statki-3d/warianty/${nazwa}/index.js); są: ${znane.join(', ') || 'żadne'}`);
    return { nazwa, modul: await laduj() };
  }
  const docelowy = DOCELOWY['./statki-3d/gen/okret.js'];
  if (docelowy) return { nazwa: 'docelowy', modul: await docelowy() };
  const zero = WARIANTY['./statki-3d/warianty/zero/index.js'];
  if (zero) return { nazwa: 'zero', modul: await zero() };
  throw new Error(`brak generatora: nie ma dema/statki-3d/gen/okret.js ani wariantu „zero” (warianty: ${znane.join(', ') || 'żadne'})`);
}

/**
 * Wypiek AO w wątku (dema/statki-3d/ao.worker.js): części idą kopią, wraca AO per wierzchołek i trafia do `dane.y`.
 * Odrzuca przy błędzie wątku, złej odpowiedzi albo po 120 s — wołający liczy wtedy na wątku strony.
 */
function wypieczAOWWatku(dane) {
  return new Promise((ok, zle) => {
    let w = null, zegar = 0;
    const koniec = (f, v) => { clearTimeout(zegar); try { w?.terminate(); } catch { /* już zamknięty */ } f(v); };
    try {
      w = new Worker(new URL('./statki-3d/ao.worker.js', import.meta.url), { type: 'module' });
    } catch (e) { zle(e); return; }
    zegar = setTimeout(() => koniec(zle, new Error('brak odpowiedzi w 120 s')), 120000);
    w.onerror = (e) => { e.preventDefault?.(); koniec(zle, new Error(e.message || 'błąd wątku')); };
    w.onmessageerror = () => koniec(zle, new Error('odpowiedź wątku nie dała się odczytać'));
    w.onmessage = (e) => {
      const m = e.data;
      if (!m || m.blad || !Array.isArray(m.ao) || m.ao.length !== dane.czesci.length) { koniec(zle, new Error(m?.blad || 'zła odpowiedź wątku')); return; }
      for (let i = 0; i < m.ao.length; i++) {
        if (!(m.ao[i] instanceof Float32Array) || m.ao[i].length * 4 !== dane.czesci[i].dane.length) { koniec(zle, new Error(`zła długość AO części ${i}`)); return; }
      }
      for (let i = 0; i < m.ao.length; i++) {
        const a = m.ao[i], d = dane.czesci[i].dane;
        for (let v = 0; v < a.length; v++) d[v * 4 + 1] = a[v];
      }
      koniec(ok, m.statystyki);
    };
    w.postMessage({ czesci: dane.czesci.map((c) => ({ warstwa: c.warstwa, pos: c.pos, nor: c.nor, idx: c.idx, dane: c.dane })) });
  });
}

/** zbudujOkret(normalizujSpec(…)) → wypieczAO. Zwraca OkretDane; czasy w S. */
async function zbudujDane(gen) {
  const zbuduj = gen.modul.zbudujOkret;
  if (typeof zbuduj !== 'function') throw new Error(`generator „${gen.nazwa}” nie eksportuje zbudujOkret(spec)`);
  const normalizuj = gen.modul.normalizujSpec || KONTRAKT.normalizujSpec || ((s) => s);
  const we = { ...(gen.modul.SPEC || {}) };
  const ziarno = params.get('ziarno');
  if (ziarno !== null && ziarno !== '') we.ziarno = Number.isFinite(Number(ziarno)) ? Number(ziarno) : ziarno;
  const przesada = liczba('przesada', NaN);
  if (przesada > 0) we.przesadaStopni = przesada;

  const t0 = performance.now();
  const spec = normalizuj(we);
  let dane = zbuduj(spec);
  if (dane && typeof dane.then === 'function') dane = await dane;
  if (!dane || !Array.isArray(dane.czesci)) throw new Error(`generator „${gen.nazwa}”: zbudujOkret nie zwrócił OkretDane (brak czesci[])`);
  const t1 = performance.now();

  S.aoWWatku = false;
  if (params.get('ao') === '0') {
    uwaga('AO wyłączone parametrem ?ao=0');
  } else if (!MODUL_AO['./statki-3d/gen/ao.js']) {
    uwaga('brak dema/statki-3d/gen/ao.js (wypieczAO) — AO z danych wariantu albo 1');
  } else {
    // Wypiek w wątku (ok. 4 µs na wierzchołek — przy okręcie docelowym sekundy): wątek strony nie stoi pod kurtyną.
    // Gdy wątek nie wstanie albo się pomyli — ten sam kod na wątku strony (?aoWatek=0 wymusza to do porównań).
    if (params.get('aoWatek') !== '0' && typeof Worker === 'function') {
      kurtynaTekst('wypiek AO…');
      try {
        await wypieczAOWWatku(dane);
        S.aoWWatku = true;
      } catch (e) {
        uwaga(`AO w wątku nie powiodło się (${e?.message || e}) — policzone na wątku strony`);
      }
    }
    if (!S.aoWWatku) {
      const ao = await MODUL_AO['./statki-3d/gen/ao.js']();
      if (typeof ao.wypieczAO === 'function') {
        const w = ao.wypieczAO(dane);
        if (w && Array.isArray(w.czesci)) dane = w;
      } else {
        uwaga('dema/statki-3d/gen/ao.js nie eksportuje wypieczAO — AO z danych wariantu albo 1');
      }
    }
  }
  const t2 = performance.now();
  S.spec = dane.spec || spec;
  S.czasGeneratoraMs = Math.round(t1 - t0);
  S.czasAoMs = Math.round(t2 - t1);
  return dane;
}

/**
 * Fizyka okrętu (?fizyka=1): ciało okrętu (silnik belek gry), przypięcie części do komórek (pole `komorka` na
 * wierzchołek, w miejscu — części dostają nowe tablice), mapa wysokości do celowania. Zwraca stan trybu na żywo.
 */
async function przygotujFizyke(dane, daneDrugiego = null) {
  kurtynaTekst('fizyka okrętu…');
  const t0 = performance.now();
  const [{ utworzCialoOkretu: utworzCialoSilnika, krokCial, maskaPancernikaWOknie, dociazKomorki }, { indeksNajblizszych, MASKA_PANCERNIKA }, P, { MapaWysokosci }, { StanObrazuSkali }, G, STYKM, { KozlyOkretu }] = await Promise.all([
    import('./statki-3d/fizyka/cialo.js'), import('./statki-3d/fizyka/siatka.js'),
    import('./statki-3d/fizyka/przypiecie.js'), import('./statki-3d/fizyka/obrazStanu.js'), import('./statki-3d/fizyka/skala.js'),
    import('./statki-3d/fizyka/gladko.js'), import('./statki-3d/fizyka/styk.js'), import('./statki-3d/fizyka/koziol.js')
  ]);
  const { OdbiciaKawalkow } = await import('./statki-3d/fizyka/odbicia.js');
  STYKM.ustawStyk(STYK_START);
  // stopnie zniszczenia komórek (opis przy RANY): każdy okręt sceny z tą samą opcją
  const utworzCialoOkretu = (o = {}) => utworzCialoSilnika({ rany: RANY, ped: PED_RAN, ...o });
  // scena frachtowiec i tryb pary: wspólne okno maski obu okrętów i maski w nim (opis przy SCENA_FRACHT i PARA);
  // `daneDrugiego` — geometria okrętu 2, gdy to inny model niż okręt 1 (null — ten sam model, jedna geometria)
  let MM = null, infoFrachtowca = null, infoPary = null;
  if (PARA) {
    MM = await import('./statki-3d/fizyka/maskaModelu.js');
    const tm = performance.now();
    const modele = [dane, daneDrugiego || dane];
    const rodzaj = [OKRETY_DEMA[PARA.o1].maska, OKRETY_DEMA[PARA.o2].maska];
    // z pancernikiem: jego okno poszerzone o drugi okręt (komórki pancernika jak w innych scenach); bez — okno z pudeł
    let okno;
    if (rodzaj.includes('masy')) {
      okno = MASKA_PANCERNIKA;
      for (let i = 0; i < 2; i++) if (rodzaj[i] !== 'masy') okno = MM.oknoWspolne(okno, modele[i].bounds, 30);
    } else {
      okno = MM.oknoPudel([modele[0].bounds, modele[1].bounds], 30);
    }
    const maski = [];
    for (let i = 0; i < 2; i++) {
      maski[i] = i === 1 && !daneDrugiego ? maski[0]
        : rodzaj[i] === 'masy' ? maskaPancernikaWOknie(okno) : MM.maskaModelu(modele[i], okno);
      Object.assign(OKRETY_SCENY[i], { siatkaMaski: okno, obraz: maski[i] });
    }
    infoPary = {
      o1: PARA.o1, o2: PARA.o2, okno, wspolnaGeometria: !daneDrugiego,
      pikseleRzutu: maski.map((m) => (Number.isFinite(m.pikseleRzutu) ? m.pikseleRzutu : null)), maskaMs: Math.round(performance.now() - tm),
    };
  } else if (daneDrugiego) {
    const daneFrachtowca = daneDrugiego;
    MM = await import('./statki-3d/fizyka/maskaModelu.js');
    const tm = performance.now();
    const okno = MM.oknoWspolne(MASKA_PANCERNIKA, daneFrachtowca.bounds, 30);
    const maskaF = MM.maskaModelu(daneFrachtowca, okno);
    Object.assign(OKRETY_SCENY[0], { siatkaMaski: okno, obraz: maskaPancernikaWOknie(okno) });
    Object.assign(OKRETY_SCENY[1], { siatkaMaski: okno, obraz: maskaF });
    infoFrachtowca = { glb: GLB_FRACHTOWCA, klasa: KLASA_FRACHTOWCA, profil: PROFIL_FRACHTOWCA, okno, pikseleRzutu: maskaF.pikseleRzutu, maskaMs: Math.round(performance.now() - tm) };
  }
  const cialo = utworzCialoOkretu(OKRETY_SCENY[0]);
  // SIATKA OBRAZU = siatka okrętu w skali 1 (geometria przypięta raz); okręt 1 w innej skali — siatkę daje ciało w skali 1
  // zbudowane tylko po szablon (zwolnione od razu)
  let wzorObrazu = cialo;
  if (cialo.skala !== 1) { wzorObrazu = utworzCialoOkretu(); wzorObrazu.zwolnij(); }
  const t1 = performance.now();
  const s = wzorObrazu.siatka, ind = indeksNajblizszych(s, wzorObrazu.szablon), szablonObrazu = wzorObrazu.szablon;
  const ciecie = params.get('fizykaCiecie') === '1';
  let trPrzed = 0, trPo = 0, wPrzed = 0, wPo = 0, powielone = 0, kawalki = 0, powieloneKawalki = 0, kawalkiMs = 0;
  /**
   * Geometria okrętu na siatce obrazu `s`: przypięcie części do komórek (`ind` — tabela najbliższych komórek szablonu
   * TEGO okrętu), kawałki, mapa wysokości, miary złomu na komórkę. Zwraca { ind, mapa, trKom, zMinKom, zMaxKom, zPokladu,
   * zDna, pokrycie }. Scena frachtowiec woła ją dwa razy (pancernik, frachtowiec); inne sceny — raz.
   */
  const przypnijGeometrie = (dane, ind) => {
    for (const c of dane.czesci) {
      if (!c || !(c.pos instanceof Float32Array) || !c.idx || c.idx.length === 0) continue;
      trPrzed += c.idx.length / 3; wPrzed += c.pos.length / 3;
      let r;
      if (ciecie) {
        let dn = c.dane;
        if (!(dn instanceof Float32Array)) { dn = new Float32Array((c.pos.length / 3) * 4); for (let i = 1; i < dn.length; i += 4) dn[i] = 1; }
        r = P.przytnijDoSiatki({ pos: c.pos, nor: c.nor, idx: c.idx, dane: dn, dane2: c.dane2 || null }, s, ind);
      } else {
        r = P.przypnijCzesc(c, s, ind);
        powielone += r.powielone;
        // kawałki komórki (żywe zniszczenia): spójne części trójkątów, duże — na ćwiartki komórki i pasy wysokości
        const tk = performance.now();
        r = P.kawalkiCzesci({ ...r, komorka: r.komorka }, s);
        kawalkiMs += performance.now() - tk;
        kawalki += r.liczbaKawalkow; powieloneKawalki += r.powieloneKawalki;
        c.kawalek = r.kawalek;
      }
      c.pos = r.pos; c.nor = r.nor; c.idx = r.idx; c.komorka = r.komorka;
      if (r.dane) c.dane = r.dane;
      c.dane2 = r.dane2 || undefined;
      trPo += c.idx.length / 3; wPo += c.pos.length / 3;
    }
    const b = dane.bounds && Array.isArray(dane.bounds.min) ? dane.bounds : { min: [-320, -200, -60], max: [320, 200, 120] };
    const mapa = new MapaWysokosci(b, 4);
    for (const c of dane.czesci) if (c && c.komorka) mapa.dodaj(c.pos, c.idx);
    // złom: trójkąty i zakres wysokości geometrii nad każdą komórką obrazu (środek i promień bryły, miara „co zostaje”)
    const NK = s.nx * s.ny;
    const trKom = new Float64Array(NK), zMinKom = new Float32Array(NK).fill(Infinity), zMaxKom = new Float32Array(NK).fill(-Infinity);
    // styl 2 złomu: najwyższy i najniższy środek trójkąta PANCERZA nad komórką (pokład i dno — podział bryły po wysokości)
    const zPokladu = new Float32Array(NK).fill(NaN), zDna = new Float32Array(NK).fill(NaN);
    for (const c of dane.czesci) {
      if (!c || !c.komorka || !c.idx) continue;
      const K = c.komorka, I = c.idx, P2 = c.pos, pancerz = c.warstwa === 'pancerz';
      for (let t = 0; t + 2 < I.length; t += 3) {
        const k = Math.round(K[I[t]]);
        if (!(k >= 0 && k < NK)) continue;
        trKom[k]++;
        for (let j = 0; j < 3; j++) { const z = P2[I[t + j] * 3 + 2]; if (z < zMinKom[k]) zMinKom[k] = z; if (z > zMaxKom[k]) zMaxKom[k] = z; }
        if (pancerz) {
          const zc = (P2[I[t] * 3 + 2] + P2[I[t + 1] * 3 + 2] + P2[I[t + 2] * 3 + 2]) / 3;
          if (!(zc <= zPokladu[k])) zPokladu[k] = zc;
          if (!(zc >= zDna[k])) zDna[k] = zc;
        }
      }
    }
    // styl 3 złomu: POKRYCIE komórki płytami pokładu (rzut z góry ścian pancerza zwróconych w górę, przy wysokości pokładu,
    // / bok²) — komórka prawie bez płyt nie wysyła pasa kratownicy w bryle (pusta rama z cienkich linii)
    const pokrycie = new Float32Array(NK);
    for (const c of dane.czesci) {
      if (!c || !c.komorka || !c.idx || c.warstwa !== 'pancerz') continue;
      const K = c.komorka, I = c.idx, P2 = c.pos;
      for (let t = 0; t + 2 < I.length; t += 3) {
        const k = Math.round(K[I[t]]);
        if (!(k >= 0 && k < NK) || !Number.isFinite(zPokladu[k])) continue;
        const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
        if ((P2[a + 2] + P2[b + 2] + P2[d + 2]) / 3 < zPokladu[k] - 10) continue;
        const az = ((P2[b] - P2[a]) * (P2[d + 1] - P2[a + 1]) - (P2[d] - P2[a]) * (P2[b + 1] - P2[a + 1])) * 0.5;
        if (az > 0) pokrycie[k] += az;
      }
    }
    for (let k = 0; k < NK; k++) pokrycie[k] = Math.min(1, pokrycie[k] / (s.cs * s.cs));
    return { ind, mapa, trKom, zMinKom, zMaxKom, zPokladu, zDna, pokrycie, zSrodek: (b.min[2] + b.max[2]) / 2, ladownie: dane.raport && Array.isArray(dane.raport.ladownie) ? dane.raport.ladownie : [] };
  };
  const geom0 = przypnijGeometrie(dane, ind);
  const { mapa, trKom } = geom0;
  /** Geometria okrętu sceny `nr` (scena frachtowiec — własna dla okrętu 2; inne sceny — wspólna). */
  const geometrie = [geom0];
  let indObrazu = ind;
  if (daneDrugiego || PARA) {
    const scena = PARA ? 'para okrętów' : 'scena frachtowiec';
    // szablon okrętu 2 na siatce obrazu (ciało próbne, zwolnione od razu) — przypięcie jego geometrii do jego komórek;
    // ten sam model dwa razy (para bez `daneDrugiego`) — szablon i przypięcie okrętu 1
    let wzorF = cialo;
    if (daneDrugiego) { wzorF = utworzCialoOkretu(OKRETY_SCENY[1]); wzorF.zwolnij(); }
    const sf = wzorF.siatka;
    if (sf.nx !== s.nx || sf.ny !== s.ny || sf.X0 !== s.X0 || sf.Y0 !== s.Y0 || sf.cs !== s.cs) {
      throw new Error(`${scena}: siatka okrętu 2 ${sf.nx}×${sf.ny} (${sf.X0}, ${sf.Y0}) ≠ siatka obrazu ${s.nx}×${s.ny} (${s.X0}, ${s.Y0})`);
    }
    if (s.nx * s.ny > KOMOREK_MAX) throw new Error(`${scena}: okno ${s.nx}×${s.ny} komórek > limit komórek jednego okrętu (${KOMOREK_MAX}) — para za duża na jedno okno`);
    if (2 * s.nx * s.ny > KOMOREK_BUFORA) throw new Error(`${scena}: 2 × ${s.nx}×${s.ny} komórek > bufor stanu shadera (${KOMOREK_BUFORA})`);
    const zapas = MM.zapasTabeli(s, KOMOREK_MAX);
    if (zapas < 0) throw new Error(`${scena}: tabela najbliższych komórek ${s.nx}×${s.ny} nie mieści się w buforze shadera (${KOMOREK_MAX})`);
    if (daneDrugiego) {
      const indF = indeksNajblizszych(s, wzorF.szablon);
      geometrie[1] = przypnijGeometrie(daneDrugiego, indF);
      // tabela najbliższych komórek SHADERA (jedna dla obu okrętów): z sumy szablonów, zapas mieszczący się w buforze
      const unia = new Uint8Array(s.nx * s.ny);
      for (let k = 0; k < unia.length; k++) unia[k] = szablonObrazu[k] | wzorF.szablon[k];
      indObrazu = indeksNajblizszych(s, unia, zapas);
    } else if (zapas < ind.zapas) {
      // ten sam model: tabela shadera z szablonu okrętu 1, zapas mieszczący się w buforze (długie okno frachtowca)
      indObrazu = indeksNajblizszych(s, szablonObrazu, zapas);
    }
    const zf = MM.zasiegSzablonu(wzorF);
    const opis = { komorki: wzorF.szablon.reduce((a, v) => a + v, 0), zasieg: zf, siatka: { nx: s.nx, ny: s.ny, X0: s.X0, Y0: s.Y0 }, zapasTabeli: zapas };
    if (infoFrachtowca) Object.assign(infoFrachtowca, opis);
    if (infoPary) {
      // okręt 2 obok okrętu 1: 60 j. między burtami SZABLONÓW (prawa burta okrętu 1, lewa okrętu 2)
      const z1 = MM.zasiegSzablonu(cialo);
      POZA_OKRETU_2 = Object.freeze({ x: 0, y: z1.y0 - 60 - zf.y1, kat: 0 });
      Object.assign(infoPary, {
        komorki: [szablonObrazu.reduce((a, v) => a + v, 0), opis.komorki], zasieg: [z1, zf], siatka: opis.siatka, zapasTabeli: zapas,
        pozaOkretu2: POZA_OKRETU_2,
      });
    }
  }
  const t2 = performance.now();
  /**
   * Okręt sceny: ciało, stan fizyki `st`, stan OBRAZU `sto` (okręt w skali ≠ 1 — tłumacz `StanObrazuSkali`), złom
   * (`zlom` — istniejący przy nowym ciele tego samego okrętu: reset; `nr` — numer okrętu, pozycje w tabeli brył).
   */
  /** Ciężar rudy (opis przy LADUNEK): mnożnik masy węzłów komórek z zapasem — 1 + zapas / największy zapas komórki. */
  const dociazLadunkiem = (c, l) => {
    let zmax = 0;
    for (let k = 0; k < l.N; k++) if (l.zapas[k] > zmax) zmax = l.zapas[k];
    if (!(zmax > 0)) return null;
    const m = new Float32Array(l.N);
    for (let k = 0; k < l.N; k++) m[k] = 1 + l.zapas[k] / zmax;
    return dociazKomorki(c, m);
  };
  const okretSceny = (c, nr = 0, zlom = null) => {
    c.gladko = GLADKO;
    c.gladkoSpline = GLADKO && ODLAMKI.filtr;
    const o = { cialo: c, st: c.stan(), sto: null, tlumacz: c.skala !== 1 ? new StanObrazuSkali(s, szablonObrazu, c) : null, obraz: null };
    o.sto = o.tlumacz ? o.tlumacz.przelicz(o.st) : o.st;
    // geometria okrętu: mapa wysokości i tabela kotwic do celowania, miary złomu (scena frachtowiec — własne okrętu 2)
    const g = o.geom = geometrie[nr] || geom0;
    o.zlom = zlom || new ZlomOkretu({ siatka: s, trojkaty: g.trKom, zMin: g.zMinKom, zMax: g.zMaxKom, zPokladu: g.zPokladu, zDna: g.zDna, pokrycie: g.pokrycie, bazaBryl: nr * BRYLY_NA_OKRET, wlaczony: ZLOM, styl: ZLOM_STYL, obrazC1: GLADKO && ZLOM && ZLOM_STYL >= 2, obrazSpline: GLADKO && ODLAMKI.filtr, maleOdlamy: ODLAMKI.male });
    if (zlom) zlom.reset();
    o.zlom.obrazSpline = GLADKO && ODLAMKI.filtr;
    o.zlom.maleOdlamy = ODLAMKI.male;
    o.sto.zlom = o.zlom;
    // gładki obraz: pozy obrazu ciał (rekordy dopisywane raz), historia wgnieceń obrazu (FIR3) i pole obrazu
    o.pozy = { liczbaCial: 0, ciala: [] };
    // styl 2 złomu: pole wgnieceń obrazu gładkie w prędkości (front zgniotu i złom bez załamań co krok przy 240 Hz)
    const c1 = ZLOM && ZLOM_STYL >= 2;
    // (wspólne jądro — `ODLAMKI.filtr`: przełączane w biegu polem `spline`)
    o.hist = GLADKO ? new G.HistoriaWgniecen(s.nx * s.ny, 2, { c1, spline: ODLAMKI.filtr }) : null;
    o.wgn = GLADKO ? new Float32Array(s.nx * s.ny * 2) : null;
    o.pilot = STYKM.pilotNpc(c, opcjePilota(nr));
    // koziołkowanie średnich odłamów w obrazie (opis przy ODLAMKI; `fizyka/koziol.js`) — stan od zera z każdym ciałem
    o.kozly = new KozlyOkretu({ szablon: o.st.cialo.map((v) => (v >= 0 ? 1 : 0)), zSrodek: g.zSrodek, ziarno: nr });
    // ładunek rudy (opis przy LADUNEK): okręt z kontenerami w modelu (skala 1 — tryb pary)
    o.ladunek = PARA && !o.tlumacz && g.ladownie && g.ladownie.length
      ? new LadunekRudy({ siatka: s, ladownie: g.ladownie, szablon: o.st.cialo.map((v) => (v >= 0 ? 1 : 0)), ruda: LADUNEK.ruda, ziarno: nr })
      : null;
    if (o.ladunek) {
      if (!LADUNEK.wl) o.ladunek.napelnij(false);
      o.masaLadunku = LADUNEK.wl && LADUNEK.ciezar ? dociazLadunkiem(c, o.ladunek) : null;
    }
    return o;
  };
  return {
    utworzCialoOkretu, krokCial, s, ind, mapa, okretSceny, G, STYKM, styk: STYKM.biezacyStyk(),
    // odbicia kawałków 3D od okrętów (opis przy ODLAMKI; `fizyka/odbicia.js`): liczniki i czasy w `odbicia.licz`
    odbicia: new OdbiciaKawalkow(), _zlomy: [], _kadluby: [],
    // tabela najbliższych komórek dla shadera (scena frachtowiec — z sumy szablonów obu okrętów; inne sceny — `ind`)
    indObrazu, zasiegSzablonu: MM ? MM.zasiegSzablonu : null,
    // okręty: { cialo, st, sto, tlumacz, obraz } — obraz dokłada strona po zbudowaniu siatek
    okrety: [okretSceny(cialo)],
    get cialo() { return this.okrety[0].cialo; },
    get st() { return this.okrety[0].st; },
    cel: 0,                                       // okręt akcji haka bez `opc.okret`
    rama: { c: 1, s: 0, tx: 0, ty: 0 }, sledz: true,
    // kula cienia w ramie obrazu (środek (0, 0, z), promień r) — bryły poza nią nie odświeżają mapy cienia
    kulaCienia: { z: 0, r: 1e5 },
    // złom: trójkąty geometrii nad komórką obrazu (miara „co zostaje”)
    trKom,
    // rama jadąca za ŚRODKIEM okrętów 1 i 2 (taran): { x0, y0 } — punkt świata w środku ramy przy starcie, { mx, my } —
    // środek okrętów w tej chwili (NaN = weź z pierwszego stanu); null — rama stoi albo idzie za okrętem 1 (`sledz`)
    srodek: null,
    ster: { ciag: 0, obrot: 0, aktywny: false },
    auto: true, akum: 0, bron: 'yamato', kursor: null, taranuje: 0,
    // pilot NPC włączony (przełącznik panelu; start z ?pilot=0 — wyłączony)
    pilotWl: PILOT,
    perf: { kroki: 0, silnikMs: 0, stanMs: 0, obrazMs: 0, klatki: 0, obrazMaxMs: 0, maxKrokMs: 0, rudaMs: 0, rudaMaxMs: 0 },
    info: {
      sposob: ciecie ? 'cięcie liniami siatki' : 'komórka pod środkiem trójkąta (powielone wierzchołki) + kawałki',
      cialoMs: Math.round(t1 - t0), przypiecieMs: Math.round(t2 - t1), kawalkiMs: Math.round(kawalkiMs),
      trojkatyPrzed: trPrzed, trojkatyPo: trPo, wierzcholkiPrzed: wPrzed, wierzcholkiPo: wPo, powielone,
      kawalki, powieloneKawalki,
      komorki: s.nx * s.ny, szablon: szablonObrazu.reduce((a, v) => a + v, 0), scena: PARA ? 'para' : SCENA || 'rowne',
      ...(infoFrachtowca ? { frachtowiec: infoFrachtowca } : {}),
      ...(infoPary ? { para: infoPary } : {})
    }
  };
}

// -------------------------------------------------------------------------------------------------------------- start

function brakWebGPU(szczegol) {
  kurtynaTekst(`Demo wymaga przeglądarki z WebGPU. ${szczegol || ''}`);
  zglos(`WebGPU niedostępne: ${szczegol || ''}`);
}

async function main() {
  if (!('gpu' in navigator)) { brakWebGPU('navigator.gpu nie istnieje.'); return; }
  // bez powerPreference: Chrome na Windows ignoruje tę opcję i wypisuje ostrzeżenie (crbug 369219127) — konsola ma być czysta
  const adapter = await navigator.gpu.requestAdapter().catch(() => null);
  if (!adapter) { brakWebGPU('Brak adaptera (requestAdapter zwrócił null).'); return; }
  const requiredLimits = {};
  for (const k of ['maxBufferSize', 'maxTextureDimension2D', 'maxVertexAttributes', 'maxStorageBufferBindingSize']) {
    if (Number.isFinite(adapter.limits[k])) requiredLimits[k] = adapter.limits[k];
  }

  // — renderer (kanwa bez MSAA: próbki są na passie sceny; ton i sRGB w poście)
  const renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, requiredLimits });
  const wybierzDpr = () => ogranicz(liczba('dpr', window.devicePixelRatio || 1), 0.5, 2);
  let dpr = wybierzDpr();
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;                 // przed pierwszą kompilacją; potem bez zmian (klucz materiałów)
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('root').appendChild(renderer.domElement);
  await renderer.init();
  if (renderer.backend.isWebGPUBackend !== true) { brakWebGPU('WebGPURenderer przełączył się na WebGL2.'); return; }
  const device = renderer.backend.device;
  device.addEventListener('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));

  // Osłona jak Core3D._guardPendingPipelines: three wkłada pipeline z compileAsync do pamięci, zanim GPU go odda.
  // Rysunek z pipeline'em „w budowie” czeka klatkę, dwie. Gdy three połknie błąd tworzenia pipeline'u, siatka byłaby
  // pomijana NA STAŁE i po cichu — dlatego ten sam rysunek pomijany dłużej niż KLATKI_POMIJANIA klatek z rzędu
  // (i dłużej niż CZAS_POMIJANIA_MS) jest zgłaszany jako błąd z nazwą siatki (zrzuty: przebieg nieudany; skrypt zrzutów
  // uznaje za błąd także KAŻDY rysunek pominięty w trakcie kadrów).
  {
    const backend = renderer.backend;
    const draw = backend.draw;
    const pomijane = new Map();          // obiekt renderu → { od, ostatnia, zgloszony } (puste, gdy wszystko się rysuje)
    const nazwaRysunku = (ro) => `${ro?.material?.name || ro?.material?.type || '?'} @ ${ro?.object?.name || ro?.object?.type || '?'}`;
    backend.draw = function rysujGdyPipelineGotowy(renderObject, info) {
      const data = this.get(renderObject.pipeline);
      if (data.pipeline === undefined && data.error !== true) {
        S.pominieteRysunki++;
        let p = pomijane.get(renderObject);
        if (!p || S.klatki - p.ostatnia > 1) { p = { od: S.klatki, ostatnia: S.klatki, czas: performance.now(), zgloszony: false }; pomijane.set(renderObject, p); }
        p.ostatnia = S.klatki;
        if (S.pominieteNazwy.length < 12) { const n = nazwaRysunku(renderObject); if (!S.pominieteNazwy.includes(n)) S.pominieteNazwy.push(n); }
        if (!p.zgloszony && S.klatki - p.od > KLATKI_POMIJANIA && performance.now() - p.czas > CZAS_POMIJANIA_MS) {
          p.zgloszony = true;
          const n = nazwaRysunku(renderObject);
          if (S.pominieteStale.length < 12) S.pominieteStale.push(n);
          zglos(`Rysunek pomijany od ${S.klatki - p.od} klatek — pipeline nie powstał (three połyka błąd tworzenia pipeline'u): ${n}`);
        }
        return undefined;
      }
      if (pomijane.size > 0) pomijane.delete(renderObject);
      return draw.call(this, renderObject, info);
    };
    // Pipeline'y tworzone synchronicznie w zwykłym rysunku — po odsłonięciu ma być 0.
    const pu = backend.pipelineUtils;
    if (pu && typeof pu.createRenderPipeline === 'function') {
      const orig = pu.createRenderPipeline;
      pu.createRenderPipeline = function (ro, promises) {
        if (!promises && S.odsloniete) {
          S.pipelineSync++;
          if (S.pipelineSyncNazwy.length < 12) S.pipelineSyncNazwy.push(`${ro?.material?.name || ro?.material?.type} @ ${ro?.object?.name || ro?.object?.type}`);
        }
        return orig.call(this, ro, promises);
      };
    }
  }

  // — scena: światła i mapa otoczenia stoją PRZED pierwszą kompilacją
  kurtynaTekst('scena i mapa otoczenia…');
  // diagnostyka światła (A/B na zrzutach): ?s_<nastawa>=<liczba albo a,b,c>, np. ?s_nieboZenit=0.3,0.29,0.27&s_slonceMoc=2.8
  const nastawySceny = {};
  for (const [nazwa, wzor] of Object.entries(NASTAWY_SCENY)) {
    const v = params.get(`s_${nazwa}`);
    if (v === null || v === '') continue;
    nastawySceny[nazwa] = Array.isArray(wzor) ? v.split(',').map(Number) : Number(v);
  }
  const scena = utworzScene({ mapaCienia: liczba('cien', 4096), az: S.az, el: S.el, nastawy: nastawySceny });
  scena.ustawDpr(dpr);
  if (!scena.zbudujOtoczenie(renderer)) for (const u of scena.stan.uwagi) uwaga(u);
  if (params.get('cienAuto') === '1') scena.slonce.shadow.autoUpdate = true;
  // diagnostyka światła (A/B na zrzutach): moc słońca, wypełnienia i otoczenia — same uniformy, bez przebudowy
  if (params.has('slonceMoc')) scena.slonce.intensity = Math.max(0, liczba('slonceMoc', NASTAWY_SCENY.slonceMoc));
  if (params.has('wypelnienie')) scena.wypelnienie.intensity = Math.max(0, liczba('wypelnienie', NASTAWY_SCENY.wypelnienieMoc));
  if (params.has('otoczenie')) scena.scena.environmentIntensity = Math.max(0, liczba('otoczenie', NASTAWY_SCENY.otoczenieMoc));

  const materialy = utworzMaterialy(KONTRAKT.MATERIALY, { dwustronne: params.get('dwustronne') === '1', komorek: KOMOREK_BUFORA });
  // zwykły uniform: oba style w jednym grafie (bez nowych pipeline'ów); bez fizyki i przy ?zlom=0 — gałęzie rundy 1
  // (obraz co do bitu jak dotąd)
  materialy.zlomStyl.value = FIZYKA && ZLOM ? ZLOM_STYL : 1;
  // diagnostyka materiału (A/B na zrzutach): ?m_<nastawa>=<liczba>, np. ?m_zuzycie=0&m_linie=0 — same uniformy
  for (const [nazwa, u] of Object.entries(materialy.nastawy)) {
    if (typeof u.value === 'number' && params.has(`m_${nazwa}`)) u.value = liczba(`m_${nazwa}`, u.value);
  }
  // …i żywych zniszczeń / złomu: ?z_<nastawa>=<liczba> (NASTAWY_ZYWE, np. ?z_osmalenie=0&z_zlomFalda=0.3)
  materialy.nastawyZywe.zarNowy.value = ZAR_DAWNY ? 0 : 1;
  for (const [nazwa, u] of Object.entries(materialy.nastawyZywe)) {
    if (typeof u.value === 'number' && params.has(`z_${nazwa}`)) u.value = liczba(`z_${nazwa}`, u.value);
  }
  const okret = new OkretObraz({ materialy, warstwy: KONTRAKT.WARSTWY });
  scena.scena.add(okret.grupa);
  const kam = new KameraOkretu();
  kam.ustawOkno(innerWidth, innerHeight);
  const _kula = { x: 0, y: 0, z: 0 };
  const _obrys = { min: [0, 0, 0], max: [0, 0, 0] };

  // — okręt z generatora
  kurtynaTekst('budowa okrętu…');
  const gen = await wczytajGenerator();
  S.wariant = gen.nazwa;
  $('p-wariant').textContent = PARA ? `${NAZWY_OKRETOW[0]} + ${NAZWY_OKRETOW[1]}`
    : gen.nazwa === 'docelowy' ? 'okręt docelowy' : `wariant: ${gen.nazwa}`;
  const dane = await zbudujDane(gen);
  // scena frachtowiec i para dwóch RÓŻNYCH modeli: drugi model (własny GLB) tym samym torem — adapter, wypiek AO
  // (czasy i specyfikacja zostają okrętu 1); para z dwóch takich samych okrętów dzieli geometrię okrętu 1
  let daneFrachtowca = null;
  const glbDrugiego = PARA ? (PARA.o2 !== PARA.o1 ? OKRETY_DEMA[PARA.o2].glb : '') : (FIZYKA && SCENA_FRACHT && OKRETY > 1 ? GLB_FRACHTOWCA : '');
  if (glbDrugiego) {
    kurtynaTekst(PARA ? `${NAZWY_OKRETOW[1]}…` : 'frachtowiec…');
    const { generatorZGlb } = await import('./statki-3d/obraz/modelGlb.js');
    const zapis = { spec: S.spec, g: S.czasGeneratoraMs, a: S.czasAoMs, w: S.aoWWatku };
    const tF = performance.now();
    daneFrachtowca = await zbudujDane(generatorZGlb(glbDrugiego, params, kurtynaTekst, PARA ? { skala: OKRETY_DEMA[PARA.o2].skala } : {}));
    S.czasFrachtowcaMs = Math.round(performance.now() - tF);
    S.spec = zapis.spec; S.czasGeneratoraMs = zapis.g; S.czasAoMs = zapis.a; S.aoWWatku = zapis.w;
  }
  const fiz = FIZYKA ? await przygotujFizyke(dane, daneFrachtowca) : null;
  const tS = performance.now();
  okret.zbuduj(dane, fiz ? { siatka: fiz.s } : {});
  /** Obrazy okrętów (drugi pancernik w trybie fizyki dzieli geometrię z pierwszym). */
  const obrazy = [okret];
  if (fiz) {
    fiz.okrety[0].obraz = okret;
    if (OKRETY > 1 && SCENA_PION) {
      // okręt 2 = bryła 3D (pionowy pancernik): fizyka `fizyka/bryla.js`, obraz z tej samej geometrii (`obraz/bryla.js`)
      kurtynaTekst('bryła 3D okrętu…');
      const [B, { BrylaObraz }] = await Promise.all([import('./statki-3d/fizyka/bryla.js'), import('./statki-3d/obraz/bryla.js')]);
      const tB = performance.now();
      const S3 = B.strukturaBryly();
      fiz.B = B;
      fiz.ind3 = B.indeksNajblizszych3(S3.siatka3, S3.szablon3);
      fiz.okretBryly = (p) => {
        const c = B.utworzBryleOkretu({ x: p.x, y: p.y, masa: S3.masaPlaska * WIEZA.masa, pancerz: WIEZA.pancerz || undefined });
        c.zawieszenie = ZAWIES;
        c.gladko = GLADKO;
        c.gladkoSpline = GLADKO && ODLAMKI.filtr;
        const st = c.stan();
        // bryłę całkuje silnik (encja jest lustrem) — bez pilota NPC; wgniecenia bez filtru (bufor 3D)
        return { cialo: c, st, sto: st, tlumacz: null, obraz: null, bryla: true, pozy: { liczbaCial: 0, ciala: [] }, hist: null, wgn: null, pilot: null };
      };
      const materialyBryly = utworzMaterialyBryly(materialy);
      materialyBryly.ustawSiatke(S3.siatka3, fiz.ind3);
      const okret2 = new BrylaObraz({ materialy, materialyBryly, warstwy: KONTRAKT.WARSTWY, nazwa: 'okręt 2 (pion)' });
      okret2.zbudujZ(okret);
      scena.scena.add(okret2.grupa);
      obrazy.push(okret2);
      const o2 = fiz.okretBryly(POZA_OKRETU_2);
      o2.obraz = okret2;
      fiz.okrety.push(o2);
      // przekrój bryły w pasie broni (świeża bryła w (0, 0)) — miejsce tarana
      const proba = B.utworzBryleOkretu({ x: 0, y: 0 });
      fiz.przekrojPion = proba.przekrojWPasie();
      proba.zwolnij();
      fiz.info.pion = {
        wezly: S3.wezly, belki: S3.belki, kratownica: { ...S3.siatka3 }, mostki: S3.mostki, budowaMs: Math.round(S3.budowaMs),
        masa: Math.round(S3.masaPlaska * WIEZA.masa), pancerz: WIEZA.pancerz || S3.pancerz, wieza: params.get('wieza') || 'pelna',
        zawieszenie: ZAWIES, wPasie: fiz.przekrojPion.wPasie, przekroj: { y0: fiz.przekrojPion.y0, y1: fiz.przekrojPion.y1, x0: fiz.przekrojPion.x0, x1: fiz.przekrojPion.x1 },
        bryleMs: Math.round(performance.now() - tB)
      };
    } else if (OKRETY > 1 && daneFrachtowca) {
      // okręt 2 = frachtowiec: WŁASNA geometria (przypięta do jego komórek siatki obrazu), druga połowa bufora stanu
      const nazwa2 = PARA ? NAZWY_OKRETOW[1] : 'frachtowiec';
      kurtynaTekst(PARA ? `siatki: ${nazwa2}…` : 'siatki frachtowca…');
      const N = fiz.s.nx * fiz.s.ny;
      const okret2 = new OkretObraz({ materialy, warstwy: KONTRAKT.WARSTWY, baza: N, nazwa: nazwa2 });
      okret2.zbuduj(daneFrachtowca, { siatka: fiz.s });
      for (const u of okret2.statystyki().uwagi) uwaga(`${nazwa2}: ${u}`);
      scena.scena.add(okret2.grupa);
      obrazy.push(okret2);
      const o2 = fiz.okretSceny(fiz.utworzCialoOkretu({ ...OKRETY_SCENY[1], ...POZA_OKRETU_2 }), 1);
      o2.obraz = okret2;
      fiz.okrety.push(o2);
      const info2 = fiz.info.frachtowiec || fiz.info.para;
      info2.masa = Math.round(o2.cialo.okret.beamHull.body.mass);
      info2.trojkaty = okret2.statystyki().trojkaty;
      info2.czasMs = S.czasFrachtowcaMs;
      if (!PARA) $('p-wariant').textContent += ` + frachtowiec ${KLASA_FRACHTOWCA.toUpperCase()}`;
    } else if (OKRETY > 1) {
      const N = fiz.s.nx * fiz.s.ny;
      const okret2 = new OkretObraz({ materialy, warstwy: KONTRAKT.WARSTWY, baza: N, nazwa: 'okręt 2' });
      okret2.zbudujZ(okret);
      scena.scena.add(okret2.grupa);
      obrazy.push(okret2);
      const o2 = fiz.okretSceny(fiz.utworzCialoOkretu({ ...OKRETY_SCENY[1], ...POZA_OKRETU_2 }), 1);
      o2.obraz = okret2;
      fiz.okrety.push(o2);
    }
    if (GLADKO) for (const o of fiz.okrety) (o.bryla ? fiz.G.pozyGladkieBryly(o.st, 1, o.pozy, true, ODLAMKI.filtr) : fiz.G.pozyGladkie(o.st, 1, o.cialo.skala, o.pozy, true, ODLAMKI.filtr));
    for (const o of fiz.okrety) o.obraz.ustawStan(o.sto, fiz.rama, GLADKO ? o.pozy : undefined);
    // żywe zniszczenia: siatka komórek w uniformach materiałów (bez niej obraz jak bez fizyki)
    materialy.ustawSiatkeKomorek(fiz.s, fiz.indObrazu);
  }
  S.czasSiatekMs = Math.round(performance.now() - tS);
  S.czasBudowyMs = S.czasGeneratoraMs + S.czasAoMs + S.czasSiatekMs;
  hak.bounds = { min: okret.bounds.min.slice(), max: okret.bounds.max.slice() };
  hak.semantyka = dane.semantyka || null;
  hak.model = dane.raport || null;          // raport adaptera modelu GLB (mapowanie materiałów, trójkąty przed i po podziale)
  // — iskry (tryb fizyki, opis przy ISKRY): jedna partia instancji w grupie okrętu 1 (obrót kursu kadru), przesunięcie
  //   ramy obrazu i zegar co klatkę (`pozyFizyki`); w scenie przed kompilacją (pipeline gotowy przed pierwszą iskrą)
  const iskry = fiz && ISKRY ? new IskryObraz() : null;
  if (iskry) { okret.grupa.add(iskry.siatka); iskry.ustawRame(fiz.rama); }
  // — ładunek rudy (opis przy LADUNEK): jedna pula ziaren w locie i jedna partia rysunku w grupie okrętu 1 (jak iskry),
  //   w scenie przed kompilacją; tylko gdy któryś okręt ma kontenery
  const rudaPula = fiz && fiz.okrety.some((o) => o.ladunek) ? new PulaZiaren() : null;
  const rudaObraz = rudaPula ? new ZiarnaObraz({ pula: rudaPula, ruda: LADUNEK.ruda }) : null;
  if (rudaObraz) { okret.grupa.add(rudaObraz.siatka); rudaObraz.ustawRame(fiz.rama); }
  // pył z wysypów (opis przy LADUNEK): jedna partia kłębów, w scenie przed kompilacją
  const rudaPyl = rudaPula ? new PulaPylu() : null;
  const pylObraz = rudaPyl ? new PylObraz({ pula: rudaPyl, ruda: LADUNEK.ruda }) : null;
  if (pylObraz) { rudaPyl.wlaczony = LADUNEK.wl && LADUNEK.pyl; okret.grupa.add(pylObraz.siatka); pylObraz.ustawRame(fiz.rama); }
  const _kierSlonca = new THREE.Vector3();
  /** Pył: rama, słońce sceny (kierunek ku słońcu w świecie, barwa × moc) i zegar obrazu — co klatkę. */
  function pylKlatki(czas) {
    if (!pylObraz) return;
    pylObraz.ustawRame(fiz.rama);
    _kierSlonca.copy(scena.slonce.position).sub(scena.slonce.target.position);
    pylObraz.ustawSlonce(_kierSlonca, scena.slonce.color, scena.slonce.intensity);
    pylObraz.aktualizuj(czas);
  }
  /**
   * Iskry okrętu o (wołać zaraz po `stan()` / przeliczeniu skali): z komórek, które zginęły od poprzedniego `stan()`,
   * a w kroku fizyki (`krok` — gładki obraz: stan po każdym kroku) także ze zgniotu bez śmierci (fałdowanie w styku).
   */
  function iskryOkretu(o, krok = false) {
    if (!iskry || o.bryla || !o.sto) return;
    const g = o.geom;
    if (o.sto.liczbaNowych > 0) iskryZeSmierci(iskry.pula, o.sto, g ? g.zMinKom : null, g ? g.zMaxKom : null);
    // stopnie zniszczenia: snop przy każdej zmianie stopnia (zerwany pancerz, wypalone wnętrze)
    if (o.sto.liczbaNowychRan > 0) iskryZRan(iskry.pula, o.sto, g ? g.zMinKom : null, g ? g.zMaxKom : null);
    if (krok && o.sto.przesun) {
      if (!o.iskryPrev) o.iskryPrev = new Float32Array(o.sto.nx * o.sto.ny * 2).fill(NaN);
      iskryZeZgniotu(iskry.pula, o.sto, o.iskryPrev, g ? g.zMinKom : null, g ? g.zMaxKom : null, o.st.czasPrzed - fiz.G.opoznienieObrazu(ODLAMKI.filtr), 1 / FIZYKA_HZ);
    }
  }

  // — post: pass (MSAA 4) → siatka HDR → bloom gry → ACES gry → sRGB (+ dither ±0,5 / 255 przeciw pasmom na płytach)
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scena.scena, kam.kamera, { samples: 4 });
  const kolorSceny = hdrBezpieczny(scenePass.getTextureNode('output'));
  const bloom = nodeObject(new BloomGry(kolorSceny, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  const uBloom = uniform(params.get('bloom') === '0' ? 0 : 1);
  const uEkspozycja = uniform(ogranicz(liczba('eksp', 1), 0.05, 8));
  const uDither = uniform(params.get('dither') === '0' ? 0 : 1);
  const liniowo = max(kolorSceny.rgb.add(bloom.rgb.mul(uBloom)), vec3(0.0)).mul(uEkspozycja);
  const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
  pipeline.outputNode = vec4(linearDoSrgb(acesGry(liniowo)).add(ign.sub(0.5).mul(uDither).div(255.0)), 1.0);
  pipeline.outputColorTransform = false;

  // ------------------------------------------------------------------------------------------------ widok i panel

  function wstawki() {
    const panel = $('panel');
    // panel ma position: fixed — jego offsetParent jest zawsze null (dawny warunek dawał wstawkę 0 i okręt pod panelem)
    const widac = !document.body.classList.contains('czysto') && getComputedStyle(panel).display !== 'none';
    return { gora: widac ? Math.ceil(panel.getBoundingClientRect().bottom) + 4 : 0, margines: 0.06 };
  }
  /** Tryb fizyki: obrys wszystkich ciał obu okrętów w ramie obrazu (z wysokością z obrysu okrętu przy rozbiorze). */
  function obrysFizyki(out, rozbior) {
    okret.obrys(out, rozbior);
    const z0 = out.min[2], z1 = out.max[2];
    out.min[0] = out.min[1] = Infinity; out.max[0] = out.max[1] = -Infinity;
    for (const o of obrazy) o.obrysCial(out, fiz.rama);
    if (!(out.max[0] > out.min[0])) okret.obrys(out, rozbior);
    out.min[2] = Math.min(out.min[2], z0); out.max[2] = Math.max(out.max[2], z1);
    return out;
  }
  const kulaZObrysu = (o) => {
    const rx = Math.max(Math.abs(o.min[0]), Math.abs(o.max[0])), ry = Math.max(Math.abs(o.min[1]), Math.abs(o.max[1]));
    const hz = (o.max[2] - o.min[2]) / 2;
    _kula.x = 0; _kula.y = 0; _kula.z = (o.min[2] + o.max[2]) / 2;
    return Math.sqrt(rx * rx + ry * ry + hz * hz);
  };
  /**
   * Kula okrętu: cień (ciała okrętów i wraków — bryły-wraki odlatujące daleko nie rozmywają mapy cienia) i głębia kamery
   * (do tego kule żywych brył: odlatujące w górę nie wychodzą poza bryłę głębi).
   */
  function kulaOkretu(rozbior) {
    let r;
    if (fiz) {
      const o = obrysFizyki(_obrys, rozbior);
      r = kulaZObrysu(o);
      scena.dopasujCien(_kula.z, r);
      fiz.kulaCienia.z = _kula.z; fiz.kulaCienia.r = r;
      for (const ob of obrazy) ob.kulaCienia = fiz.kulaCienia;
      for (const ob of obrazy) if (ob.obrysBryl) ob.obrysBryl(o, fiz.rama, materialy.czas.value);
      r = kulaZObrysu(o);
      kam.ustawKule(_kula.z, r);
      return;
    }
    r = okret.kula(_kula, rozbior);
    kam.ustawKule(_kula.z, r);
    scena.dopasujCien(_kula.z, r);
  }
  /**
   * Punkt świata dema (X, Y, Z) z promieniem R [j.] w kadrze kamery? (budżet brył: znikają tylko te poza kadrem).
   * Bez alokacji.
   */
  const _pk2 = new THREE.Vector3();
  function wKadrzeSwiata(X, Y, Z, R) {
    const r = fiz.rama;
    _pk2.set(r.c * X - r.s * Y + r.tx, r.s * X + r.c * Y + r.ty, Z).applyMatrix4(okret.grupa.matrixWorld).project(kam.kamera);
    const mx = (R * kam.zoom * 2) / Math.max(1, innerWidth), my = (R * kam.zoom * 2) / Math.max(1, innerHeight);
    return Math.abs(_pk2.x) < 1 + mx && Math.abs(_pk2.y) < 1 + my;
  }
  /** Cały okręt w kadrze przy zadanym kursie, kącie i rozbiorze (tryb fizyki — oba okręty i wszystkie wraki). */
  function dopasuj(plynnie) {
    if (fiz) obrysFizyki(_obrys, S.rozbior);
    else okret.obrys(_obrys, S.rozbior);
    kam.dopasuj(_obrys, S.obrot * DEG, wstawki(), plynnie);
    S.dopasowany = true;
  }

  const ui = {
    kat: $('s-kat'), obrot: $('s-obrot'), rozbior: $('s-rozbior'), az: $('s-slonce'), el: $('s-slonce-el'),
    oKat: $('o-kat'), oObrot: $('o-obrot'), oRozbior: $('o-rozbior'), oAz: $('o-slonce'), oEl: $('o-slonce-el'),
    warstwy: {}
  };
  function uiZeStanu() {
    ui.kat.value = String(Math.round(S.kat)); ui.oKat.textContent = `${Math.round(S.kat)}°`;
    ui.obrot.value = String(Math.round(S.obrot)); ui.oObrot.textContent = `${Math.round(S.obrot)}°`;
    ui.rozbior.value = String(S.rozbior); ui.oRozbior.textContent = S.rozbior.toFixed(2);
    ui.az.value = String(Math.round(mod360(S.az))); ui.oAz.textContent = `${Math.round(mod360(S.az))}°`;
    ui.el.value = String(Math.round(S.el)); ui.oEl.textContent = `${Math.round(S.el)}°`;
    for (const w of KONTRAKT.WARSTWY) if (ui.warstwy[w]) ui.warstwy[w].checked = okret.warstwaWidoczna(w);
  }

  /**
   * Hak: setView({ kat, obrot, zoom, dopasuj, cel: [x, y, z] (układ okrętu), warstwy: { … }, rozbior, slonce: { az, el } }).
   * Pola opcjonalne; stan skacze od razu (zrzuty nie czekają na dojście). `plynnie: true` — z dojściem jak z panelu.
   */
  function ustawWidok(v = {}) {
    if (!v || typeof v !== 'object') return null;
    const plynnie = v.plynnie === true;
    if (Number.isFinite(v.kat)) S.kat = ogranicz(v.kat, 0, 85);
    if (Number.isFinite(v.obrot)) S.obrot = mod360(v.obrot);
    if (Number.isFinite(v.rozbior)) S.rozbior = ogranicz(v.rozbior, 0, 1);
    if (v.warstwy && typeof v.warstwy === 'object') {
      for (const w of KONTRAKT.WARSTWY) if (w in v.warstwy) for (const o of obrazy) o.ustawWarstwe(w, !!v.warstwy[w]);
    }
    if (v.slonce && typeof v.slonce === 'object') {
      if (Number.isFinite(v.slonce.az)) S.az = v.slonce.az;
      if (Number.isFinite(v.slonce.el)) S.el = ogranicz(v.slonce.el, 3, 89);
      scena.ustawSlonce(S.az, S.el);
    }
    if (!plynnie) { S.obrotTeraz = S.obrot; S.rozbiorTeraz = S.rozbior; }
    kulaOkretu(Math.max(S.rozbior, S.rozbiorTeraz));
    kam.ustaw({ kat: S.kat }, plynnie);
    if (v.dopasuj === true) {
      dopasuj(plynnie);
    } else {
      const maCel = Array.isArray(v.cel) || ArrayBuffer.isView(v.cel);
      if (Number.isFinite(v.zoom) || maCel) {
        kam.ustaw({ zoom: v.zoom, cel: maCel ? v.cel : undefined }, plynnie);
        S.dopasowany = false;
      }
    }
    S.cienKlatki = Math.max(S.cienKlatki, 2);
    uiZeStanu();
    return null;
  }

  // suwaki
  // kadr „cały okręt” trzyma się przy zmianie kąta i rozbioru (rozsunięte warstwy nie wchodzą pod panel)
  ui.kat.addEventListener('input', () => { S.kat = Number(ui.kat.value); kam.ustaw({ kat: S.kat }); ui.oKat.textContent = `${S.kat}°`; if (S.dopasowany) dopasuj(true); });
  ui.obrot.addEventListener('input', () => { S.obrot = mod360(Number(ui.obrot.value)); ui.oObrot.textContent = `${Math.round(S.obrot)}°`; });
  ui.rozbior.addEventListener('input', () => {
    S.rozbior = Number(ui.rozbior.value); ui.oRozbior.textContent = S.rozbior.toFixed(2);
    if (S.dopasowany) { kulaOkretu(Math.max(S.rozbior, S.rozbiorTeraz)); dopasuj(true); }
  });
  const sloncePanelu = () => {
    S.az = Number(ui.az.value); S.el = Number(ui.el.value);
    scena.ustawSlonce(S.az, S.el);
    ui.oAz.textContent = `${S.az}°`; ui.oEl.textContent = `${S.el}°`;
  };
  ui.az.addEventListener('input', sloncePanelu);
  ui.el.addEventListener('input', sloncePanelu);
  // przełączniki warstw
  for (const w of KONTRAKT.WARSTWY) {
    const l = document.createElement('label');
    const c = document.createElement('input');
    c.type = 'checkbox'; c.checked = true;
    c.addEventListener('change', () => { for (const o of obrazy) o.ustawWarstwe(w, c.checked); scena.odswiezCien(); });
    l.append(c, document.createTextNode(NAZWY_WARSTW[w] || w));
    $('warstwy').appendChild(l);
    ui.warstwy[w] = c;
  }
  $('b-dopasuj').addEventListener('click', () => dopasuj(true));

  // mysz: kółko — zoom do miejsca pod kursorem, przeciąganie — przesuw
  const kanwa = renderer.domElement;
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('wheel', (e) => {
    e.preventDefault();
    const krok = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    kam.zoomWPunkcie(Math.exp(-ogranicz(krok, -600, 600) * 0.0015), e.clientX, e.clientY);
    S.dopasowany = false;
  }, { passive: false });
  // klik bez przeciągnięcia (tryb fizyki) = strzał: puszczenie blisko miejsca wciśnięcia i szybko
  const klik = { x: 0, y: 0, t: 0, droga: 0, wl: false };
  kanwa.addEventListener('pointerdown', (e) => {
    kanwa.setPointerCapture(e.pointerId);
    S.ciag = true; S.px = e.clientX; S.py = e.clientY;
    klik.x = e.clientX; klik.y = e.clientY; klik.t = performance.now(); klik.droga = 0; klik.wl = e.button === 0;
    kanwa.classList.add('ciagnie');
  });
  kanwa.addEventListener('pointermove', (e) => {
    if (fiz) { fiz.kursorX = e.clientX; fiz.kursorY = e.clientY; fiz.kursor = true; }
    if (!S.ciag) return;
    const dx = e.clientX - S.px, dy = e.clientY - S.py;
    S.px = e.clientX; S.py = e.clientY;
    klik.droga += Math.abs(dx) + Math.abs(dy);
    if (dx !== 0 || dy !== 0) { kam.przesun(dx, dy); S.dopasowany = false; }
  });
  const koniecCiagu = () => { S.ciag = false; kanwa.classList.remove('ciagnie'); };
  kanwa.addEventListener('pointerup', (e) => {
    const byl = S.ciag;
    koniecCiagu();
    if (!fiz || !byl || !klik.wl) return;
    if (klik.droga < KLIK_PX && Math.hypot(e.clientX - klik.x, e.clientY - klik.y) < KLIK_PX && performance.now() - klik.t < KLIK_MS) {
      strzalWPiksel(e.clientX, e.clientY, fiz.bron);
    }
  });
  kanwa.addEventListener('pointercancel', koniecCiagu);
  kanwa.addEventListener('pointerleave', () => { if (fiz) fiz.kursor = false; });
  // dwuklik = cały okręt; w trybie fizyki dwuklik to dwa strzały — tam tylko F / przycisk
  kanwa.addEventListener('dblclick', () => { if (!fiz) dopasuj(true); });

  // ------------------------------------------------------------------------------------------- fizyka: akcje i hak
  const _o = new THREE.Vector3(), _k = new THREE.Vector3(), _mOdw = new THREE.Matrix4();
  const _ro = [0, 0, 0], _rd = [0, 0, 0], _traf = { k: -1, x: 0, y: 0, z: 0, t: 0 }, _trafN = { k: -1, x: 0, y: 0, z: 0, t: 0 }, _sw = [0, 0];
  let _celOkret = 0;
  const _ciala = [];                 // lista ciał okrętów do kroku wspólnego (bez alokacji w klatce)
  function listaCial() {
    _ciala.length = 0;
    for (const o of fiz.okrety) _ciala.push(o.cialo);
  }
  /** Piksel okna → pierwszy punkt któregoś okrętu pod nim (`_traf`: ciało, punkt w jego układzie; `_celOkret`) albo false. */
  function celPiksela(px, py) {
    const r = kanwa.getBoundingClientRect();
    const nx = ((px - r.left) / Math.max(1, r.width)) * 2 - 1, ny = -(((py - r.top) / Math.max(1, r.height)) * 2 - 1);
    kam.kamera.updateMatrixWorld();
    okret.grupa.updateMatrixWorld();
    _mOdw.copy(okret.grupa.matrixWorld).invert();
    _o.set(nx, ny, -1).unproject(kam.kamera).applyMatrix4(_mOdw);
    _k.set(nx, ny, 1).unproject(kam.kamera).applyMatrix4(_mOdw).sub(_o).normalize();
    _ro[0] = _o.x; _ro[1] = _o.y; _ro[2] = _o.z; _rd[0] = _k.x; _rd[1] = _k.y; _rd[2] = _k.z;
    let jest = false, bt = Infinity;
    for (let i = 0; i < fiz.okrety.length; i++) {
      const o = fiz.okrety[i];
      const ok = o.bryla
        ? fiz.B.trafPromienBryly(_ro, _rd, o.st, _trafN, 2, fiz.rama)
        : fiz.trafPromien(_ro, _rd, (o.geom || fiz).mapa, o.sto, fiz.s, (o.geom || fiz).ind, _trafN, 1, fiz.rama);
      if (!ok || !(_trafN.t < bt)) continue;
      bt = _trafN.t; jest = true; _celOkret = i;
      _traf.k = _trafN.k; _traf.x = _trafN.x; _traf.y = _trafN.y; _traf.z = _trafN.z; _traf.t = _trafN.t;
    }
    return jest;
  }
  /**
   * Rama obrazu idzie za okrętem 1 (przesunięcie; obrót kadru robi kurs) albo — po taranie (`fiz.srodek`) — za środkiem
   * obu okrętów: punkt zderzenia zostaje w kadrze, gdy sklejone okręty dryfują razem.
   */
  /** Poza ciała 0 okrętu i do ramy: poza OBRAZU (gładki obraz — interpolowana) albo z ostatniego kroku. */
  const pozaRamy = (i) => (GLADKO ? fiz.okrety[i].pozy.ciala[0] : fiz.okrety[i].st.ciala[0]);
  function aktualizujRame() {
    const sr = fiz.srodek;
    if (sr && !fiz.sledz && fiz.okrety.length > 1) {
      const a = pozaRamy(0), b = pozaRamy(1);
      if (!a || !b || !a.zywe || !b.zywe) return;
      const mx = (a.tx + b.tx) * 0.5, my = (a.ty + b.ty) * 0.5;
      if (!Number.isFinite(sr.mx)) { sr.mx = mx; sr.my = my; }
      fiz.rama.c = 1; fiz.rama.s = 0;
      fiz.rama.tx = -(sr.x0 + mx - sr.mx); fiz.rama.ty = -(sr.y0 + my - sr.my);
      return;
    }
    if (!fiz.sledz) return;
    const r = pozaRamy(0);
    if (r && r.zywe) { fiz.rama.c = 1; fiz.rama.s = 0; fiz.rama.tx = -r.tx; fiz.rama.ty = -r.ty; }
  }
  /** α obrazu między krokami: pętla — akumulator · 60, hak (kroki(n)) — 1 (obraz = ostatni krok). */
  const alfaObrazu = () => (fiz.auto ? ogranicz(fiz.akum * FIZYKA_HZ, 0, 1) : 1);
  /** Pozy OBRAZU wszystkich ciał w chwili α (`fizyka/gladko.js`). */
  function pozyObrazu(alfa) {
    for (const o of fiz.okrety) {
      if (o.bryla) fiz.G.pozyGladkieBryly(o.st, alfa, o.pozy, true, ODLAMKI.filtr);
      else fiz.G.pozyGladkie(o.st, alfa, o.cialo.skala, o.pozy, true, ODLAMKI.filtr);
    }
  }
  /**
   * Zegar obrazu [s]: czas pozy S_{N−1} + α kroku (bez kroku od startu — czas stanu − ½ kroku); wspólne jądro
   * (`ODLAMKI.filtr`) — t_{N−1} − 1/60 + α kroku.
   */
  function zegarObrazu(alfa) {
    const st = fiz.okrety[0].st;
    return st.czasPrzed - fiz.G.opoznienieObrazu(ODLAMKI.filtr) + alfa * (st.czas - st.czasPrzed);
  }
  /** Pozy siatek w ramie i zegar obrazu (co klatkę: kawałki lecą także między krokami fizyki). */
  function pozyFizyki() {
    if (!GLADKO) {
      aktualizujRame();
      const czas = fiz.okrety[0].st.czas + (fiz.auto ? fiz.akum : 0);
      materialy.czas.value = czas;
      if (iskry) { iskry.ustawRame(fiz.rama); iskry.aktualizuj(czas); }
      if (rudaObraz) { rudaObraz.ustawRame(fiz.rama); rudaObraz.aktualizuj(czas); }
      pylKlatki(czas);
      let zm = false;
      for (const o of fiz.okrety) if (o.zlom) o.zlom.budzet(czas, wKadrzeSwiata);
      for (const o of fiz.okrety) if (o.obraz.ustawPozy(fiz.rama, czas)) zm = true;
      return zm;
    }
    const alfa = alfaObrazu();
    pozyObrazu(alfa);
    aktualizujRame();
    const czas = zegarObrazu(alfa);
    materialy.czas.value = czas;
    if (iskry) { iskry.ustawRame(fiz.rama); iskry.aktualizuj(czas); }
    if (rudaObraz) { rudaObraz.ustawRame(fiz.rama); rudaObraz.aktualizuj(czas); }
    pylKlatki(czas);
    let zm = false;
    // budżet brył-wraków: ponad budżetem znikają najstarsze, tylko poza kadrem
    for (const o of fiz.okrety) if (o.zlom) o.zlom.budzet(czas, wKadrzeSwiata);
    for (const o of fiz.okrety) {
      // wgniecenia w ruchu (historia nie stoi): pole obrazu co klatkę
      if (o.hist && o.hist.ruch) { o.hist.mieszaj(alfa, o.wgn, o.sto); o.obraz.ustawWgniecenia(o.wgn); zm = true; }
      if (o.obraz.ustawPozy(fiz.rama, czas, o.pozy)) zm = true;
    }
    return zm;
  }
  /** Stan fizyki → obraz (po krokach i po akcjach). */
  function stanDoObrazu() {
    const t0 = performance.now();
    for (const o of fiz.okrety) {
      o.st = o.cialo.stan(); o.sto = o.tlumacz ? o.tlumacz.przelicz(o.st) : o.st;
      iskryOkretu(o);
      // złom: losy komórek zabitych od poprzedniego stan(); przejścia od pola wgnieceń obrazu ostatniej klatki
      if (o.zlom) o.zlom.aktualizuj(o.sto, o.hist ? o.wgn : null, materialy.czas.value);
      if (o.hist) o.hist.zapisz(o.sto, false);     // akcja bez kroku: podmiana ostatniego wpisu historii
    }
    // ładunek rudy: śmierci z akcji (trafienie, cięcie) — wysyp bez kroku (struga rusza w następnych krokach)
    if (rudaPula) rudaKroku(kadlubyKroku(), false);
    const alfa = GLADKO ? alfaObrazu() : 1;
    if (GLADKO) pozyObrazu(alfa);
    aktualizujRame();
    for (const o of fiz.okrety) {
      if (!GLADKO) { o.obraz.ustawStan(o.sto, fiz.rama); continue; }
      if (o.hist) o.hist.mieszaj(alfa, o.wgn, o.sto);
      o.obraz.ustawStan(o.sto, fiz.rama, o.pozy, o.hist ? o.wgn : undefined);
    }
    pozyFizyki();
    scena.odswiezCien();
    kulaOkretu(Math.max(S.rozbior, S.rozbiorTeraz));
    const ms = performance.now() - t0;
    fiz.perf.obrazMs += ms; fiz.perf.klatki++;
    if (ms > fiz.perf.obrazMaxMs) fiz.perf.obrazMaxMs = ms;
  }
  /** Ster okrętu 1 (osiągi pancernika z gry): ciąg wzdłuż dziobu do limitu, hamowanie, obrót z przyspieszeniem kątowym. */
  function steruj(e, dt) {
    const st = fiz.ster;
    // gra: kąt zgodnie z zegarem, y w dół — dziób = (cos a, sin a); A (w lewo, przeciwnie do zegara w świecie dema) = −ω gry
    const cel = -st.obrot * LOT.turnRate;
    const w = Number(e.angVel) || 0, dw = cel - w, mx = LOT.turnAccel * dt;
    e.angVel = w + (dw > mx ? mx : dw < -mx ? -mx : dw);
    const hx = Math.cos(e.angle), hy = Math.sin(e.angle);
    if (st.ciag > 0) {
      const wzdluz = e.vx * hx + e.vy * hy;
      if (wzdluz < LOT.maxSpeed) { const d = Math.min(LOT.accel * st.ciag * dt, LOT.maxSpeed - wzdluz); e.vx += hx * d; e.vy += hy * d; }
    } else if (st.ciag < 0) {
      const v = Math.sqrt(e.vx * e.vx + e.vy * e.vy);
      if (v > 1e-6) { const k = Math.max(0, v - LOT.decel * -st.ciag * dt) / v; e.vx *= k; e.vy *= k; }
    }
  }
  /** Jeden krok fizyki obu okrętów (ster okrętu 1 przed krokiem, jak wejście gry). */
  function krokFizyki() {
    const dt = 1 / FIZYKA_HZ;
    if (fiz.ster.aktywny) steruj(fiz.okrety[0].cialo.okret, dt);
    // pilot NPC (okręt bez steru hamuje dryf i obrót; taranujący — dopiero po końcu styku, `poStyku`) i klej styku wariantu „miękki”
    if (fiz.pilotWl) {
      const styk = fiz.STYKM.kontaktyKroku() > 0;
      for (let i = 0; i < fiz.okrety.length; i++) {
        const o = fiz.okrety[i];
        if (!o.pilot || (i === 0 && fiz.ster.aktywny)) continue;
        o.pilot.krok(dt, styk);
      }
    }
    const klej = fiz.STYKM.WARIANTY_STYKU[fiz.styk].klej || 0;
    if (klej > 0 && fiz.okrety.length > 1 && !fiz.okrety[1].bryla) fiz.STYKM.klejStyku(fiz.okrety[0].cialo, fiz.okrety[1].cialo, dt, klej);
    // wariant „taran”: niższa granica plastyczności tylko przy szybkim zbliżaniu (taran), wolne pchanie — jak w grze
    if (fiz.okrety.length > 1 && !fiz.okrety[1].bryla) fiz.STYKM.zgniotSzybki(fiz.okrety[0].cialo, fiz.okrety[1].cialo);
    let ms;
    losFizykiWl();
    try { ms = fiz.krokCial(_ciala, dt); } finally { losFizykiWyl(); }
    // złom stylu 6: energia styku = prędkość względna okrętów (ciała 0) w styku, szczyt gasnący ~1 s
    if (ZLOM_STYL === 6 && fiz.okrety.length > 1) {
      const styk = fiz.STYKM.kontaktyKroku() > 0, ka = Math.exp(-dt / 1.0);
      let rel = 0;
      const a = fiz.okrety[0].cialo.okret, b = fiz.okrety[1].cialo.okret;
      if (styk && a && b) {
        const dx = (Number(a.vx) || 0) - (Number(b.vx) || 0), dy = (Number(a.vy) || 0) - (Number(b.vy) || 0);
        rel = Math.sqrt(dx * dx + dy * dy);
      }
      for (const o of fiz.okrety) if (o.zlom) o.zlom.energiaStyku = Math.max(o.zlom.energiaStyku * ka, rel);
    }
    fiz.perf.kroki++; fiz.perf.silnikMs += ms;
    if (ms > fiz.perf.maxKrokMs) fiz.perf.maxKrokMs = ms;
    // gładki obraz: stan i historia wgnieceń po KAŻDYM kroku (także kilku na klatkę); śmierci komórek w czasie tego kroku
    if (GLADKO) {
      for (const o of fiz.okrety) {
        o.st = o.cialo.stan(); o.sto = o.tlumacz ? o.tlumacz.przelicz(o.st) : o.st;
        iskryOkretu(o, true);
        if (o.zlom) o.zlom.aktualizuj(o.sto, o.hist ? o.wgn : null, materialy.czas.value);
        if (o.hist) o.hist.zapisz(o.sto, true);
      }
    }
    if (ODLAMKI.kozly) kozlyKroku();
    if (ODLAMKI.odbicia || rudaPula) {
      const tZ = kadlubyKroku();
      if (rudaPula) rudaKroku(tZ, true);
      if (ODLAMKI.odbicia) fiz.odbicia.krok(fiz._zlomy, fiz._kadluby, tZ);
    }
  }
  /**
   * Ładunek rudy (opis przy LADUNEK): wysyp z komórek zabitych od poprzedniego `stan()` (i struga rozerwanych), a po
   * kroku (`krok`) — odbicia ziaren od kadłubów (pozy obrazu w chwili tZ, co drugie ziarno na krok przy dużej puli)
   * i budżet puli (najstarsze poza kadrem, odlot).
   */
  function rudaKroku(tZ, krok) {
    const t0 = performance.now();
    for (const o of fiz.okrety) {
      if (!o.ladunek) continue;
      if (!o._opcRudy) o._opcRudy = { energia: 0, pozy: null, tZ: 0 };
      o.ladunek.pyl = rudaPyl;
      const q = o._opcRudy;
      q.energia = o.zlom ? o.zlom.energiaStyku : 0; q.pozy = GLADKO ? o._pozy0 : null; q.tZ = tZ;
      o.ladunek.aktualizuj(o.sto, rudaPula, q);
    }
    if (krok && rudaPula.zywe > 0) {
      const co = rudaPula.zywe > 9000 ? 3 : rudaPula.zywe > 3000 ? 2 : 1;
      fiz._fazaRudy = (fiz._fazaRudy | 0) + 1;
      rudaPula.odbijZiarna(fiz._kadluby, tZ, co, fiz._fazaRudy);
      if (!fiz._srodekRudy) fiz._srodekRudy = [0, 0];
      fiz._srodekRudy[0] = -fiz.rama.tx; fiz._srodekRudy[1] = -fiz.rama.ty;
      rudaPula.budzet(tZ, wKadrzeSwiata, fiz._srodekRudy);
    }
    const ms = performance.now() - t0;
    fiz.perf.rudaMs += ms; if (ms > fiz.perf.rudaMaxMs) fiz.perf.rudaMaxMs = ms;
  }
  /**
   * Kadłuby do odbić (kawałki złomu — opis przy ODLAMKI — i ziarna rudy): po kroku listy złomów i kadłubów w pozach OBRAZU
   * w chwili α = 0 nowego kroku (kawałek, ziarno i kadłub z jednego zegara). Zwraca tę chwilę. Bez alokacji w kroku.
   */
  function kadlubyKroku() {
    const zl = fiz._zlomy, kd = fiz._kadluby;
    zl.length = 0;
    let n = 0;
    for (const o of fiz.okrety) {
      if (o.bryla || o.tlumacz || !o.zlom) continue;
      zl.push(o.zlom);
      if (!o._pozy0) o._pozy0 = { liczbaCial: 0, ciala: [] };
      if (GLADKO) fiz.G.pozyGladkie(o.st, 0, o.cialo.skala, o._pozy0, true, ODLAMKI.filtr);
      const g = o.geom || fiz;
      if (!kd[n]) kd[n] = { st: null, pozy: null, mapa: null, zMin: null };
      const h = kd[n++];
      h.st = o.st; h.pozy = GLADKO ? o._pozy0 : null; h.mapa = g.mapa; h.zMin = g.zMinKom || null;
    }
    kd.length = n;
    const st = fiz.okrety[0].st;
    return GLADKO ? st.czasPrzed - fiz.G.opoznienieObrazu(ODLAMKI.filtr) : st.czas;
  }
  /**
   * Koziołkowanie odłamów (opis przy ODLAMKI): po kroku — styki ciał, start i pauza kozłów (`fizyka/koziol.js`). Chwila
   * zdarzeń = obraz w chwili α = 0 nowego kroku.
   */
  function kozlyKroku() {
    for (const o of fiz.okrety) {
      if (!o.kozly || o.bryla || o.tlumacz) continue;
      if (!GLADKO) o.st = o.cialo.stan();
      const tZ = o.st.czasPrzed - (GLADKO ? fiz.G.opoznienieObrazu(ODLAMKI.filtr) : 0);
      if (!o._maStyk) o._maStyk = (nr) => fiz.STYKM.maStykCiala(o.cialo, nr, _ciala);
      o.kozly.krok(o.st, tZ, o._maStyk);
    }
  }
  /** Rzaz w poprzek ciała k okrętu i (wzdłuż osi Y jego układu okrętu) przez punkt x jego układu (fizyki — j. świata). */
  function rzazPrzez(i, k, x, opc) {
    const c = fiz.okrety[i].cialo;
    const s = c.siatka, y0 = s.Y0 - 4 * s.cs, y1 = s.Y0 + (s.ny + 4) * s.cs;
    const a = c.naSwiat(k, x, y0, [0, 0]), b = c.naSwiat(k, x, y1, [0, 0]);
    return c.tnij(a[0], a[1], b[0], b[1], opc);
  }
  const _sw3 = [0, 0, 0];
  function strzalWPiksel(px, py, bron) {
    fiz.ruszyla = true;
    if (!celPiksela(px, py)) return null;
    const i = _celOkret, k = _traf.k;
    if (fiz.okrety[i].bryla) {
      // bryła: broń leci w płaszczyźnie gry — punkt nad / pod pasem broni jest poza zasięgiem (wynik `poza`);
      // cięcie = rzaz przeciągnięty przez cały przekrój bryły w pasie
      const c = fiz.okrety[i].cialo;
      let wynik;
      if (bron === 'ciecie') { const r = zLosemFizyki(() => c.tnijPrzekroj()); wynik = { ciecie: true, zabite: r.zabite, przejscia: r.przejscia }; }
      else { c.naSwiat(k, _traf.x, _traf.y, _traf.z, _sw3); wynik = zLosemFizyki(() => c.traf(_sw3[0], _sw3[1], bron, { sonda: SONDA_KLIKU, z: _sw3[2] })); }
      fiz.ostatni = { bron, okret: i, cialo: k, x: Math.round(_traf.x), y: Math.round(_traf.y), z: Math.round(_traf.z), zSwiata: Math.round(_sw3[2]), zabite: wynik.zabite, poza: !!wynik.poza };
      stanDoObrazu();
      return wynik;
    }
    // punkt modelu (obraz) → układ okrętu ciała fizyki (× skala okrętu)
    const sk = fiz.okrety[i].cialo.skala, x = _traf.x * sk, y = _traf.y * sk;
    let wynik;
    if (bron === 'ciecie') wynik = { ciecie: true, zabite: zLosemFizyki(() => rzazPrzez(i, k, x)) };
    else { fiz.okrety[i].cialo.naSwiat(k, x, y, _sw); wynik = zLosemFizyki(() => fiz.okrety[i].cialo.traf(_sw[0], _sw[1], bron, { sonda: SONDA_KLIKU * sk })); }
    fiz.ostatni = { bron, okret: i, cialo: k, x: Math.round(x), y: Math.round(y), zabite: wynik.zabite, ...(wynik.stopnie ? { stopnie: wynik.stopnie } : {}) };
    stanDoObrazu();
    return wynik;
  }
  /** Nowe okręty: okręt 1 w (0, 0), okręt 2 obok (`POZA_OKRETU_2`) albo — `pozy` — w podanych pozach. */
  function noweOkrety(pozy) {
    ziarnoOdNowa();
    fiz.ruszyla = true;
    for (let i = 0; i < fiz.okrety.length; i++) {
      const p = pozy ? pozy[i] : (i === 0 ? { x: 0, y: 0, kat: 0 } : POZA_OKRETU_2);
      const o = fiz.okrety[i];
      zLosemFizyki(() => o.cialo.zwolnij());
      const n = zLosemFizyki(() => (o.bryla ? fiz.okretBryly(p) : fiz.okretSceny(fiz.utworzCialoOkretu({ ...OKRETY_SCENY[i], ...p }), i, o.zlom)));
      o.cialo = n.cialo; o.st = n.st; o.sto = n.sto; o.tlumacz = n.tlumacz; o.pilot = n.pilot;
      o.ladunek = n.ladunek; o.masaLadunku = n.masaLadunku;
      if (n.kozly) { o.kozly = n.kozly; if (o.obraz) o.obraz.kozly = ODLAMKI.kozly ? o.kozly : null; }
      if (o.hist) o.hist.ile = 0;                     // nowe ciało: historia wgnieceń od zera
    }
    listaCial();
    if (iskry) iskry.wyczysc();
    if (rudaPula) rudaPula.wyczysc();
    if (rudaPyl) rudaPyl.wyczysc();
    for (const o of fiz.okrety) { if (o.zlom) o.zlom.energiaStyku = 0; if (o.iskryPrev) o.iskryPrev.fill(NaN); }
    fiz.akum = 0;
    fiz.ster.ciag = 0; fiz.ster.obrot = 0; fiz.ster.aktywny = false;
  }
  function resetFizyki() {
    noweOkrety(null);
    fiz.rama.c = 1; fiz.rama.s = 0; fiz.rama.tx = 0; fiz.rama.ty = 0; fiz.sledz = true; fiz.srodek = null;
    stanDoObrazu();
  }
  /**
   * TARAN od nowa: okręt celu w (0, 0) kursem +X, okręt taranujący nad nim kursem −Y (dziobem w lewą burtę celu),
   * `odstep` j. od styku okien masek, z prędkością `v` [j/s]. Taranuje okręt 1 (ster), a po zamianie ról (Z, `opc.taranuje`)
   * — okręt 2. Rama obrazu staje w punkcie zderzenia. Zwraca opis (kroki do styku).
   */
  function taran(v = 300, opc = {}) {
    if (fiz.okrety.length < 2) return null;
    if (SCENA_PION) return taranPion(v, opc);
    const a = Number.isInteger(opc.taranuje) ? (opc.taranuje ? 1 : 0) : fiz.taranuje, c = 1 - a;
    // okna masek fizyki obu okrętów (każdy w swojej skali): burta celu (+Y), dziób taranującego (+X)
    const sa = fiz.okrety[a].cialo.siatka, sc = fiz.okrety[c].cialo.siatka;
    const odstep = Number.isFinite(opc.odstep) ? opc.odstep : 3;
    let burta = sc.Y0 + sc.ny * sc.cs, dziob = sa.X0 + sa.nx * sa.cs;
    let x1 = Number.isFinite(opc.x) ? opc.x : 0;
    if ((SCENA_FRACHT || PARA) && fiz.zasiegSzablonu) {
      // wspólne okno masek jest dużo szersze od okrętów: burta celu i dziób taranującego z SZABLONÓW, tor w połowę
      // długości szablonu celu (dziób taranującego na osi y = 0 jego układu — oba okręty są symetryczne)
      const za = fiz.zasiegSzablonu(fiz.okrety[a].cialo), zc = fiz.zasiegSzablonu(fiz.okrety[c].cialo);
      burta = zc.y1; dziob = za.x1;
      if (!Number.isFinite(opc.x)) x1 = (zc.x0 + zc.x1) / 2;
    }
    const pozy = [];
    pozy[a] = { x: x1, y: burta + dziob + odstep, kat: -Math.PI / 2 };
    pozy[c] = { x: 0, y: 0, kat: 0 };
    noweOkrety(pozy);
    fiz.okrety[a].cialo.okret.vy = v;          // gra: y w dół — +vy gry = ku −Y świata dema
    fiz.okrety[a].pilot = fiz.STYKM.pilotNpc(fiz.okrety[a].cialo, opcjePilota(a, { poStyku: true }));
    fiz.rama.c = 1; fiz.rama.s = 0; fiz.rama.tx = -x1; fiz.rama.ty = -burta; fiz.sledz = false;
    fiz.srodek = opc.ramaStoi ? null : { x0: x1, y0: burta, mx: NaN, my: NaN };
    stanDoObrazu();
    fiz.ostatni = { taran: v, odstep, taranuje: a + 1 };
    fiz.taranV = v;
    return { v, odstep, taranuje: a + 1, krokiDoStyku: Math.ceil(odstep / (v / FIZYKA_HZ)) };
  }
  /**
   * TARAN SCENY PION: bryła (okręt 2) w (0, 0) — oś długości w pionie, pokład ku +Y; okręt 1 (płaski) nad nią kursem −Y
   * (dziobem w pokład, przez środek przekroju), `odstep` j. od najwyższego węzła bryły w pasie broni, z prędkością `v`.
   * `opc.x` — przesunięcie toru w X. Rama obrazu staje w punkcie zderzenia i jedzie za środkiem obu okrętów.
   */
  function taranPion(v, opc) {
    const odstep = Number.isFinite(opc.odstep) ? opc.odstep : 3;
    const x1 = Number.isFinite(opc.x) ? opc.x : 0;
    const sa = fiz.okrety[0].cialo.siatka;
    const dziob = sa.X0 + sa.nx * sa.cs;
    const yTop = fiz.przekrojPion.y1 + fiz.s.cs * 0.5;
    noweOkrety([{ x: x1, y: yTop + dziob + odstep, kat: -Math.PI / 2 }, { x: 0, y: 0 }]);
    fiz.okrety[0].cialo.okret.vy = v;
    if (fiz.okrety[0].pilot) fiz.okrety[0].pilot = fiz.STYKM.pilotNpc(fiz.okrety[0].cialo, { poStyku: true });
    fiz.rama.c = 1; fiz.rama.s = 0; fiz.rama.tx = -x1; fiz.rama.ty = -yTop; fiz.sledz = false;
    fiz.srodek = opc.ramaStoi ? null : { x0: x1, y0: yTop, mx: NaN, my: NaN };
    stanDoObrazu();
    fiz.ostatni = { taran: v, odstep, taranuje: 1, pion: true };
    return { v, odstep, taranuje: 1, pion: true, krokiDoStyku: Math.ceil(odstep / (v / FIZYKA_HZ)) };
  }
  /** Zamiana ról w taranie (Z): kto taranuje — okręt 1 (ster) albo okręt 2. Zwraca numer taranującego (1 / 2). */
  function zamienRole() {
    fiz.taranuje = fiz.taranuje ? 0 : 1;
    napisTaranujacego();
    return fiz.taranuje + 1;
  }
  /** Napis „kto taranuje” w panelu (tryb pary — z nazwą okrętu i celu). */
  function napisTaranujacego() {
    const el = $('o-taranuje');
    if (!el) return;
    const a = fiz.taranuje ? 1 : 0;
    el.textContent = PARA ? `taranuje ${NAZWY_OKRETOW[a]} (okręt ${a + 1}) → ${NAZWY_OKRETOW[1 - a]}` : `taranuje okręt ${a + 1}`;
  }
  // — pomiar płynności (hak klatki240): pozycja ekranowa punktu siatki / kawałka [px CSS]
  const _pk = new THREE.Vector3();
  function naPiksel(v) {
    v.project(kam.kamera);
    return [Math.round(((v.x + 1) / 2) * innerWidth * 1000) / 1000, Math.round(((1 - v.y) / 2) * innerHeight * 1000) / 1000];
  }
  function pikselPunktu(m, x, y, z) {
    _pk.set(x, y, z).applyMatrix4(m.matrixWorld);
    return naPiksel(_pk);
  }
  /** Środek kawałka komórki k okrętu o (wzór toru z `materialy.js`, gałąź odłamków, bez haszu kawałka). */
  function pikselKawalka(o, k) {
    const st = o.sto, Z = NASTAWY_ZYWE;
    const t = materialy.czas.value - st.smierc[k * 4];
    if (!(t >= -1e-3 && t < Z.zycieMin)) return null;
    const tt = Math.max(0, t), op = Math.max(Z.opor, 1e-3);
    const sTor = (1 - Math.exp(-tt * Z.opor)) / op * (tt / (tt + 0.06));
    const ix = k % st.nx, iy = (k - ix) / st.nx;
    const ox = st.X0 + (ix + 0.5) * st.cs + st.przesunOst[k * 2], oy = st.Y0 + (iy + 0.5) * st.cs + st.przesunOst[k * 2 + 1];
    const c = st.smiercPoza[k * 4], s = st.smiercPoza[k * 4 + 1];
    const X = c * ox - s * oy + st.smiercPoza[k * 4 + 2] + st.smierc[k * 4 + 1] * sTor;
    const Y = s * ox + c * oy + st.smiercPoza[k * 4 + 3] + st.smierc[k * 4 + 2] * sTor;
    const sk = st.skala > 0 ? st.skala : 1;
    const Zw = 40 * sk + st.smierc[k * 4 + 3] * sTor;
    const r = fiz.rama;
    _pk.set(r.c * X - r.s * Y + r.tx, r.s * X + r.c * Y + r.ty, Zw).applyMatrix4(o.obraz.grupa.matrixWorld);
    return naPiksel(_pk);
  }
  const _pb = [0, 0, 0], _pzl = { c: 1, s: 0, tx: 0, ty: 0 };
  /** Środek bryły-wraku i okrętu o (wzór z `ZlomOkretu.pozycjaBryly` = gałąź brył shadera) [px]. */
  function pikselBryly(o, i) {
    const zl = o.zlom;
    if (!zl || !zl.b.zywa[i]) return null;
    zl.pozycjaBryly(i, materialy.czas.value, _pb);
    const r = fiz.rama;
    _pk.set(r.c * _pb[0] - r.s * _pb[1] + r.tx, r.s * _pb[0] + r.c * _pb[1] + r.ty, _pb[2]).applyMatrix4(o.obraz.grupa.matrixWorld);
    return naPiksel(_pk);
  }
  /**
   * Środek warstwy złomu komórki k okrętu o (wzór gałęzi złomu shadera: podpora + jej wgniecenie w obrazie − d · odstęp
   * stosu + przejście Δ) w pozie OBRAZU ciała podpory [px].
   */
  const _pz4 = [0, 0, 0, 0];
  /** `sciana` — sam środek ściany podpory z jej wgnieceniem w obrazie (bez stosu i przejścia): ruch, za którym idzie złom. */
  function pikselZlomu(o, k, sciana = false) {
    const zl = o.zlom, st = o.sto;
    if (!zl || !zl.wStosie(k)) return null;
    const s = zl.podpora[k], nr = st.cialo[s];
    if (nr < 0) return null;
    const prz = o.hist && GLADKO ? o.wgn : st.przesun;
    let x, y;
    if (sciana) {
      x = zl._sx(s) + prz[s * 2]; y = zl._sy(s) + prz[s * 2 + 1];
    } else if (zl.styl === 5 && zl.los[k] === LOS.ZLOM && zl.lider[k] >= 0 && zl.lider[k] !== k) {
      // styl 5, członek arkusza: miejsce lidera + (środek komórki − środek lidera) + własne przejście (wzór `ramaKomorki5`, a = 0)
      const L = zl.lider[k], t = materialy.czas.value;
      zl.miejsceWarstwy2(L, prz[s * 2], prz[s * 2 + 1], t, _pz4);
      x = _pz4[0] + zl._sx(k) - zl._sx(L); y = _pz4[1] + zl._sy(k) - zl._sy(L);
      zl.miejsceWarstwy2(k, prz[s * 2], prz[s * 2 + 1], t, _pz4);
      zl.srodekWarstwy(k, prz[s * 2], prz[s * 2 + 1], _pb);
      x += _pz4[0] - _pb[0]; y += _pz4[1] - _pb[1];
    } else if (zl.styl >= 2) {
      // styl 2: przejście Hermite'a (ten sam wzór co shader, `przejscie2`)
      zl.miejsceWarstwy2(k, prz[s * 2], prz[s * 2 + 1], materialy.czas.value, _pz4);
      x = _pz4[0]; y = _pz4[1];
    } else {
      zl.srodekWarstwy(k, prz[s * 2], prz[s * 2 + 1], _pb);
      const t = (materialy.czas.value - zl.tR[k]) / NASTAWY_ZYWE.zlomPrzesun, b = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
      x = _pb[0] + zl.dX[k] * (1 - b); y = _pb[1] + zl.dY[k] * (1 - b);
    }
    if (!fiz.pozaWRamie(GLADKO ? o.pozy : st, nr, fiz.rama, _pzl)) return null;
    const sk = st.skala > 0 ? st.skala : 1;
    _pk.set(_pzl.c * x - _pzl.s * y + _pzl.tx, _pzl.s * x + _pzl.c * y + _pzl.ty, 30 * sk).applyMatrix4(o.obraz.grupa.matrixWorld);
    return naPiksel(_pk);
  }
  /**
   * Styl 4: punkt PŁYTY sterty komórki k okrętu o (środek dalekiej krawędzi wierzchu — `ZlomOkretu.punktPlyty4`, wzór
   * `ramaPlyty` shadera; wgniecenia podpory i komórki w z — z bufora stanu shadera) w pozie OBRAZU ciała podpory [px].
   */
  const _pp = [0, 0, 0];
  /** Punkt płyty (styl 4) / arkusza (styl 5 — lider komórki k, środek dalekiej krawędzi) w układzie okrętu → `_pp`; false — brak. */
  function punktSterty(o, k, sFr = 1, wFr = 0) {
    const zl = o.zlom, st = o.sto;
    if (!zl || zl.los[k] !== LOS.ZLOM || (zl.styl !== 4 && zl.styl !== 5)) return false;
    const L = zl.styl === 5 ? zl.lider[k] : k;
    if (L < 0) return false;
    const s = zl.podpora[L];
    if (s < 0 || st.cialo[s] < 0) return false;
    const prz = o.hist && GLADKO ? o.wgn : st.przesun;
    const T = materialy.stanKomorek.tablica, b = o.obraz.baza || 0, NZ = materialy.nastawyZywe;
    if (zl.styl === 5) zl.punktArkusza5(L, materialy.czas.value, prz[s * 2], prz[s * 2 + 1], T[(b + L) * 16 + 3],
      { plytaWstaje5: NZ.plytaWstaje5.value, arkuszWznos: NZ.arkuszWznos.value }, _pp, sFr, wFr);
    else zl.punktPlyty4(k, materialy.czas.value, prz[s * 2], prz[s * 2 + 1], T[(b + s) * 16 + 3], T[(b + k) * 16 + 3],
      { plytaWstaje: NZ.plytaWstaje.value, plytaWznos: NZ.plytaWznos.value }, _pp);
    return true;
  }
  function pikselPlyty(o, k) {
    const zl = o.zlom, st = o.sto;
    if (!punktSterty(o, k)) return null;
    const nr = st.cialo[zl.podpora[zl.styl === 5 ? zl.lider[k] : k]];
    if (!fiz.pozaWRamie(GLADKO ? o.pozy : st, nr, fiz.rama, _pzl)) return null;
    const sk = st.skala > 0 ? st.skala : 1;
    _pk.set(_pzl.c * _pp[0] - _pzl.s * _pp[1] + _pzl.tx, _pzl.s * _pp[0] + _pzl.c * _pp[1] + _pzl.ty, _pp[2] * sk).applyMatrix4(o.obraz.grupa.matrixWorld);
    return naPiksel(_pk);
  }
  /**
   * Punkt komórki k Z WGNIECENIEM okrętu o po pełnym torze obrazu: poza OBRAZU jej ciała × (spoczynek + wgniecenie
   * OBRAZU — pole `o.wgn`, które dostał shader) na wysokości 30 j. [px]; martwa — null.
   */
  function pikselWgniecenia(o, k) {
    const st = o.sto, nr = st.cialo[k];
    if (nr < 0) return null;
    const prz = o.hist && GLADKO ? o.wgn : st.przesun;
    const ix = k % st.nx, iy = (k - ix) / st.nx;
    const x = st.X0 + (ix + 0.5) * st.cs + prz[k * 2], y = st.Y0 + (iy + 0.5) * st.cs + prz[k * 2 + 1];
    if (!fiz.pozaWRamie(GLADKO ? o.pozy : st, nr, fiz.rama, _pzl)) return null;
    const sk = st.skala > 0 ? st.skala : 1;
    _pk.set(_pzl.c * x - _pzl.s * y + _pzl.tx, _pzl.s * x + _pzl.c * y + _pzl.ty, 30 * sk).applyMatrix4(o.obraz.grupa.matrixWorld);
    return naPiksel(_pk);
  }
  /**
   * ZAŁAMANIA CO KROK: średnia druga różnica serii [px] w klatkach przy kroku fizyki (krok między klatką i − 1 a i albo
   * i a i + 1 — `kroki`) i w pozostałych; stosunek ≈ 1 — obraz bez załamań prędkości na granicy kroków.
   */
  function zalamania(v, kroki) {
    let a = 0, na = 0, b = 0, nb = 0;
    for (let i = 1; i < v.length - 1; i++) {
      const p = v[i - 1], q = v[i], r = v[i + 1];
      if (!p || !q || !r) continue;
      const dx = r[0] - 2 * q[0] + p[0], dy = r[1] - 2 * q[1] + p[1], d = Math.sqrt(dx * dx + dy * dy);
      if (kroki[i] || kroki[i + 1]) { a += d; na++; } else { b += d; nb++; }
    }
    const sa = na ? a / na : 0, sb = nb ? b / nb : 0;
    return { przyKroku: Math.round(sa * 1000) / 1000, miedzy: Math.round(sb * 1000) / 1000, stosunek: sb > 0 ? Math.round((sa / sb) * 100) / 100 : null };
  }
  /** Największa druga różnica serii punktów [px] (null — przerwa w serii). */
  function drugaRoznica(v) {
    let max = 0, n = 0, suma = 0;
    for (let i = 1; i < v.length - 1; i++) {
      const a = v[i - 1], b = v[i], c = v[i + 1];
      if (!a || !b || !c) continue;
      const dx = c[0] - 2 * b[0] + a[0], dy = c[1] - 2 * b[1] + a[1], d = Math.sqrt(dx * dx + dy * dy);
      if (d > max) max = d;
      suma += d; n++;
    }
    return { max: Math.round(max * 1000) / 1000, srednia: n ? Math.round((suma / n) * 1000) / 1000 : null, probki: n };
  }
  /** Wariant styku (`fizyka/styk.js`): nazwa albo następny z kolejki (K). Nazwa w linii podpowiedzi. */
  function przelaczStyk(nazwa) {
    const K = fiz.STYKM.KOLEJNOSC_STYKU;
    const nowy = nazwa && fiz.STYKM.WARIANTY_STYKU[nazwa] ? nazwa : K[(K.indexOf(fiz.styk) + 1) % K.length];
    fiz.styk = fiz.STYKM.ustawStyk(nowy);
    for (const o of fiz.okrety) if (!o.bryla) fiz.STYKM.pancerzCiala(o.cialo, fiz.styk);
    oznaczStyk();
    return fiz.styk;
  }
  /** Przyciski wariantu styku w panelu: wypełniony = wariant działający w silniku. */
  function oznaczStyk() {
    for (const b of document.querySelectorAll('button[data-styk]')) b.classList.toggle('wl', b.dataset.styk === fiz.styk);
  }
  /**
   * PRZEŁĄCZNIKI ODŁAMKÓW (opis przy ODLAMKI): `o` — { filtr, male, kozly, odbicia } (pola pominięte bez zmian).
   * Zmiana działa od razu na wszystkich okrętach (filtr: obraz przelicza się w tej klatce — możliwy jeden skok obrazu;
   * małe odłamy: próg silnika od następnego kroku). Zwraca bieżący stan.
   */
  function ustawOdlamki(o = {}) {
    if (typeof o.filtr === 'boolean') {
      ODLAMKI.filtr = GLADKO && o.filtr;
      for (const q of fiz.okrety) {
        q.cialo.gladkoSpline = ODLAMKI.filtr;
        if (q.hist) q.hist.spline = ODLAMKI.filtr;
        if (q.zlom) q.zlom.obrazSpline = ODLAMKI.filtr;
      }
    }
    if (typeof o.male === 'boolean') { ODLAMKI.male = o.male; ustawMale(); }
    if (typeof o.kozly === 'boolean') {
      ODLAMKI.kozly = o.kozly;
      // stan kozłów od zera (wyłączone — macierze kopii wracają do póz płaskich w tej klatce)
      for (const q of fiz.okrety) if (q.kozly) { q.kozly.reset(); if (q.obraz) q.obraz.kozly = ODLAMKI.kozly ? q.kozly : null; }
    }
    if (typeof o.odbicia === 'boolean') ODLAMKI.odbicia = o.odbicia;
    for (const [k, id] of [['filtr', 'c-filtr'], ['male', 'c-male'], ['kozly', 'c-kozly'], ['odbicia', 'c-odbicia']]) {
      const c = $(id);
      if (c) c.checked = ODLAMKI[k];
    }
    stanDoObrazu();
    return { ...ODLAMKI };
  }
  /**
   * ŁADUNEK (opis przy LADUNEK): `o.ruda` — 'pusty' albo id rudy (paleta i wielkość ziarna od razu; pusty → zapas i pula
   * zerowane; z pustego → ładunek wraca do żywych komórek), `o.ciezar` — ciężar rudy (od następnego resetu / tarana).
   * Zwraca stan i bilans ziaren.
   */
  function ustawLadunek(o = {}) {
    if (!rudaPula) return null;
    if (typeof o.ruda === 'string') {
      if (o.ruda === 'pusty') {
        LADUNEK.wl = false;
        for (const q of fiz.okrety) if (q.ladunek) q.ladunek.napelnij(false);
        rudaPula.wyczysc();
      } else if (['zelazo', 'miedz', 'glin', 'tytan', 'weglista'].includes(o.ruda)) {
        const byl = LADUNEK.wl;
        LADUNEK.wl = true; LADUNEK.ruda = o.ruda;
        rudaObraz.ustawRude(o.ruda);
        if (pylObraz) pylObraz.ustawRude(o.ruda);
        if (!byl) for (const q of fiz.okrety) if (q.ladunek) q.ladunek.napelnijZywe(q.sto);
      }
    }
    if (typeof o.ciezar === 'boolean') LADUNEK.ciezar = o.ciezar;
    if (typeof o.pyl === 'boolean') LADUNEK.pyl = o.pyl;
    if (rudaPyl) { rudaPyl.wlaczony = LADUNEK.wl && LADUNEK.pyl; if (!rudaPyl.wlaczony) rudaPyl.wyczysc(); }
    oznaczLadunek();
    return stanLadunku();
  }
  function oznaczLadunek() {
    for (const b of document.querySelectorAll('button[data-ruda]')) b.classList.toggle('wl', LADUNEK.wl ? b.dataset.ruda === LADUNEK.ruda : b.dataset.ruda === 'pusty');
    const c = $('c-ciezar');
    if (c) c.checked = LADUNEK.ciezar;
    const cp = $('c-pyl');
    if (cp) cp.checked = LADUNEK.pyl;
  }
  /** Stan ładunku do haka i podsumowania: ruda, bilans ziaren, pula, okręty (zapas, komórki z ładunkiem, masa). */
  function stanLadunku() {
    if (!rudaPula) return null;
    const lad = fiz.okrety.map((q) => q.ladunek);
    const b = bilansRudy(lad, rudaPula), L = rudaPula.licz;
    return {
      wl: LADUNEK.wl, ruda: LADUNEK.ruda, ciezar: LADUNEK.ciezar, bilans: b,
      pyl: rudaPyl ? { wl: LADUNEK.pyl, zywe: rudaPyl.zywe(materialy.czas.value), ...rudaPyl.licz } : null,
      pula: { max: rudaPula.max, uzyte: rudaPula.uzyte, zywe: rudaPula.zywe, narodzone: L.narodzone, usuniete: L.usuniete, przepadle: L.przepadle, budzet: L.budzet, odbicia: L.odbicia, testy: L.testy,
        odbiciaSrMs: L.odbiciaKroki ? +(L.odbiciaMs / L.odbiciaKroki).toFixed(4) : 0, odbiciaMaxMs: +L.odbiciaMsMax.toFixed(3) },
      okrety: fiz.okrety.map((q) => (q.ladunek ? { komorki: q.ladunek.komorkiLadunku, start: q.ladunek.start, zapas: q.ladunek.zapasRazem(), masa: q.masaLadunku ? { przed: Math.round(q.masaLadunku.przed), po: Math.round(q.masaLadunku.po) } : null } : null)),
      trojkaty: rudaObraz ? rudaObraz.trojkaty() : 0,
    };
  }
  /** Małe odłamy (opis przy ODLAMKI): próg silnika i styl kawałków 3D złomu. */
  function ustawMale() {
    fiz.STYKM.ustawMaleOdlamy(ODLAMKI.male);
    for (const q of fiz.okrety) if (q.zlom) q.zlom.maleOdlamy = ODLAMKI.male;
  }
  function wybierzBron(b) {
    fiz.bron = b;
    for (const el of document.querySelectorAll('input[name="bron"]')) el.checked = el.value === b;
  }
  if (fiz) {
    { const OS = await import('./statki-3d/fizyka/obrazStanu.js'); fiz.trafPromien = OS.trafPromien; fiz.pozaWRamie = OS.pozaWRamie; }
    listaCial();
    document.body.classList.add('fizyka');
    if (fiz.okrety.length > 1) document.body.classList.add('dwa-okrety');
    if (SCENA_PION) document.body.classList.add('pion');
    for (const el of document.querySelectorAll('input[name="bron"]')) el.addEventListener('change', () => { if (el.checked) fiz.bron = el.value; });
    // przyciski panelu zamiast parametrów adresu: prędkość tarana, zamiana ról, wariant styku, pilot NPC
    // (po kliku przycisk oddaje fokus — spacja i Enter nie powtarzają akcji, klawisze steru idą do okrętu)
    $('b-reset').addEventListener('click', (e) => { resetFizyki(); e.currentTarget.blur(); });
    for (const b of document.querySelectorAll('button[data-taran]')) {
      b.addEventListener('click', () => { taran(Number(b.dataset.taran) || 300); b.blur(); });
    }
    $('b-zamien')?.addEventListener('click', (e) => { zamienRole(); e.currentTarget.blur(); });
    napisTaranujacego();
    for (const b of document.querySelectorAll('button[data-styk]')) {
      b.addEventListener('click', () => { przelaczStyk(b.dataset.styk); b.blur(); });
    }
    oznaczStyk();
    {
      const c = $('c-pilot');
      if (c) { c.checked = fiz.pilotWl; c.addEventListener('change', () => { fiz.pilotWl = c.checked; c.blur(); }); }
    }
    // przełączniki odłamków (opis przy ODLAMKI); filtr bez gładkiego obrazu (?gladko=0) — nieczynny
    for (const [k, id] of [['filtr', 'c-filtr'], ['male', 'c-male'], ['kozly', 'c-kozly'], ['odbicia', 'c-odbicia']]) {
      const c = $(id);
      if (!c) continue;
      c.checked = ODLAMKI[k];
      if (k === 'filtr' && !GLADKO) c.disabled = true;
      c.addEventListener('change', () => { ustawOdlamki({ [k]: c.checked }); c.blur(); });
    }
    ustawMale();
    for (const q of fiz.okrety) if (q.kozly && q.obraz) q.obraz.kozly = ODLAMKI.kozly ? q.kozly : null;
    // ładunek rudy (opis przy LADUNEK): grupa panelu tylko z okrętem, który ma kontenery
    if (rudaPula) {
      document.body.classList.add('ladunek');
      for (const b of document.querySelectorAll('button[data-ruda]')) b.addEventListener('click', () => { ustawLadunek({ ruda: b.dataset.ruda }); b.blur(); });
      const c = $('c-ciezar');
      if (c) c.addEventListener('change', () => { ustawLadunek({ ciezar: c.checked }); c.blur(); });
      const cp = $('c-pyl');
      if (cp) cp.addEventListener('change', () => { ustawLadunek({ pyl: cp.checked }); cp.blur(); });
      oznaczLadunek();
    }
    const klawiszeSteru = { KeyW: 0, KeyS: 0, KeyA: 0, KeyD: 0 };
    const ster = () => {
      fiz.ster.ciag = klawiszeSteru.KeyW - klawiszeSteru.KeyS;
      fiz.ster.obrot = klawiszeSteru.KeyA - klawiszeSteru.KeyD;
      if (fiz.ster.ciag || fiz.ster.obrot) { fiz.ster.aktywny = true; if (!fiz.sledz) fiz.sledz = true; }
    };
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.code in klawiszeSteru) { klawiszeSteru[e.code] = 1; fiz.ruszyla = true; ster(); return; }
      if (e.repeat) return;
      if (e.code === 'KeyR') { resetFizyki(); return; }
      if (e.code === 'KeyT') { taran(SCENA_PION ? (e.shiftKey ? TARAN_PION.ShiftKeyT : TARAN_PION.KeyT) : (e.shiftKey ? 800 : 300)); return; }
      if (SCENA_PION && e.code === 'KeyY') { taran(TARAN_PION.KeyY); return; }
      if (SCENA_PION && e.code === 'KeyB') { ustawWidok({ kat: 85, obrot: 90, dopasuj: true, plynnie: true }); return; }
      if (e.code === 'KeyZ') { if (!SCENA_PION) zamienRole(); return; }
      if (e.code === 'KeyK') { przelaczStyk(); return; }
      if (e.code === 'KeyC') { if (fiz.kursor) strzalWPiksel(fiz.kursorX, fiz.kursorY, 'ciecie'); return; }
      const b = BRONIE_DEMA[e.code];
      if (b) wybierzBron(b);
    });
    window.addEventListener('keyup', (e) => { if (e.code in klawiszeSteru) { klawiszeSteru[e.code] = 0; ster(); } });
    window.addEventListener('blur', () => { for (const k in klawiszeSteru) klawiszeSteru[k] = 0; ster(); });
    // Hak (zrzuty, testy): punkty w układzie okrętu ciała 0 okrętu `opc.okret` (domyślnie `fiz.cel`); zegar fizyki
    // przechodzi na kroki(n)
    const nrOkretu = (opc) => {
      const i = opc && Number.isInteger(opc.okret) ? opc.okret : fiz.cel;
      return i >= 0 && i < fiz.okrety.length ? i : 0;
    };
    hak.fizyka = {
      traf(x, y, bron = 'yamato', opc = {}) {
        fiz.auto = false;
        const i = nrOkretu(opc), c = fiz.okrety[i].cialo;
        if (fiz.okrety[i].bryla) {
          // bryła: (x, y, opc.z) — punkt MODELU ciała 0 (z wysokość w modelu); kierunek w świecie XY
          const p = c.naSwiat(0, x, y, Number(opc.z) || 0, [0, 0, 0]);
          const w = zLosemFizyki(() => c.traf(p[0], p[1], bron, { ...opc, z: p[2] }));
          stanDoObrazu();
          return { okret: i, nr: w.nr, zabite: w.zabite, krater: Math.round(w.krater * 10) / 10, poza: w.poza, zCelu: Math.round(p[2] * 10) / 10, zTrafienia: Math.round(w.z * 10) / 10, swiat: [Math.round(p[0]), Math.round(p[1])] };
        }
        const p = c.naSwiat(0, x, y, [0, 0]);
        const o = { ...opc };
        if (Array.isArray(opc.kierunek)) {            // kierunek w układzie okrętu → świat
          const r0 = fiz.okrety[i].st.ciala[0];
          o.kierunek = [r0.c * opc.kierunek[0] - r0.s * opc.kierunek[1], r0.s * opc.kierunek[0] + r0.c * opc.kierunek[1]];
        }
        const w = zLosemFizyki(() => c.traf(p[0], p[1], bron, o));
        stanDoObrazu();
        const r = { okret: i, nr: w.nr, zabite: w.zabite, krater: Math.round(w.krater * 10) / 10 };
        if (w.stopnie) { r.stopnie = w.stopnie; r.promien = Math.round(w.promien * 10) / 10; }
        return r;
      },
      tnij(x0, y0, x1, y1, opc = {}) {
        fiz.auto = false;
        const i = nrOkretu(opc), c = fiz.okrety[i].cialo;
        if (fiz.okrety[i].bryla) {                    // bryła: odcinek w ŚWIECIE XY (płaszczyzna gry)
          const z = zLosemFizyki(() => c.tnij(x0, y0, x1, y1, opc));
          stanDoObrazu();
          return z;
        }
        const a = c.naSwiat(0, x0, y0, [0, 0]), b = c.naSwiat(0, x1, y1, [0, 0]);
        const z = zLosemFizyki(() => c.tnij(a[0], a[1], b[0], b[1], opc));
        stanDoObrazu();
        return z;
      },
      reset() { fiz.auto = false; resetFizyki(); return true; },
      kroki(n = 1) {
        fiz.auto = false; fiz.ruszyla = true;
        for (let i = 0; i < Math.max(0, n | 0); i++) krokFizyki();
        stanDoObrazu();
        return fiz.okrety[0].st.krok;
      },
      auto(wl = true) { fiz.auto = !!wl; fiz.akum = 0; return fiz.auto; },
      stan() { return podsumowanieFizyki(); },
      strzal(px, py, bron) { return strzalWPiksel(px, py, bron || fiz.bron); },
      taran(v = 300, opc = {}) { fiz.auto = false; return taran(v, opc); },
      /** Zamiana ról tarana (kto taranuje: okręt 1 albo 2) — jak klawisz Z. */
      zamien() { return zamienRole(); },
      /** Wariant styku: 'gra' | 'miekki' | 'taran' (bez argumentu — następny, jak klawisz K). */
      styk(nazwa) { return przelaczStyk(nazwa); },
      /** Przełączniki odłamków (jak panel, opis przy ODLAMKI): { filtr, male, kozly, odbicia } → bieżący stan. */
      odlamki(o = {}) { return ustawOdlamki(o || {}); },
      /** Ładunek rudy (jak panel, opis przy LADUNEK): { ruda: 'pusty' | id rudy, ciezar, pyl } → stan i bilans ziaren. */
      ladunek(o = {}) { return ustawLadunek(o || {}); },
      /** Pilot NPC (jak przełącznik panelu): okręt bez steru hamuje dryf i obrót; false — dryf bez końca. */
      pilot(wl = true) { fiz.pilotWl = !!wl; const c = $('c-pilot'); if (c) c.checked = fiz.pilotWl; return fiz.pilotWl; },
      /**
       * POMIAR PŁYNNOŚCI (D1): `n` klatek obrazu po 1 / hz s (domyślnie 240 Hz) — zegar przesuwany tak jak w pętli strony
       * (`petlaFizyki`: akumulator, kroki 60 Hz, stan → obraz, pozy), bez rysowania. W każdej klatce pozycja EKRANOWA [px]
       * punktów: okręt 1, okręt 2, wrak (pierwszy żywy), kawałek (komórka zabita najpóźniej — wzór toru z shadera bez
       * haszu kawałka). Zwraca serie i miarę: największa druga różnica |p(i+1) − 2 p(i) + p(i−1)| [px] (ruch gładki — 0).
       * `opc.taran` — [v, opc] tarana przed pomiarem, `opc.przed` — klatki rozbiegu przed zapisem, `opc.ster` — [ciąg, obrót].
       * WGNIECENIA (punkt 0 zadania „odłamki”): `opc.wgnPunkty` (domyślnie 6) komórek z największym wgnieceniem (> 2 j.)
       * w chwili pierwszej klatki, w której są — stałe przez serię; pozycja ekranowa po pełnym torze obrazu (poza obrazu
       * ciała × (spoczynek + wgniecenie obrazu)) → `serie.wgn` / `miara.wgn` (na punkt i razem) i `zalamania` (druga
       * różnica przy klatkach z krokiem fizyki / w pozostałych, dla okrętów i wgnieceń: stosunek ≈ 1 — bez załamań co krok).
       */
      klatki240(n = 120, opc = {}) {
        const hz = Number(opc.hz) > 0 ? Number(opc.hz) : 240;
        if (Array.isArray(opc.taran)) taran(opc.taran[0], opc.taran[1] || {});
        if (Array.isArray(opc.ster)) { fiz.ster.ciag = opc.ster[0]; fiz.ster.obrot = opc.ster[1] || 0; fiz.ster.aktywny = true; }
        const autoPrzed = fiz.auto;
        fiz.auto = true;
        if (!opc.bezZerowania) fiz.akum = 0;
        for (let i = 0; i < (opc.przed | 0); i++) petlaFizyki(1 / hz);
        const serie = { okret1: [], okret2: [], wrak: [], kawalek: [], bryla: [], zlom: [], sciana: [], plyta: [], nadmiar: [] };
        const serieWgn = [], kroki = [];
        let wgK = null;
        const wybierzWgn = () => {
          const kand = [];
          for (let oi = 0; oi < fiz.okrety.length; oi++) {
            const o = fiz.okrety[oi];
            if (o.bryla) continue;
            const st = o.sto, prz = st.przesun;
            for (let k = 0; k < st.cialo.length; k++) {
              if (st.cialo[k] < 0) continue;
              const m = Math.sqrt(prz[k * 2] * prz[k * 2] + prz[k * 2 + 1] * prz[k * 2 + 1]);
              if (m > 2) kand.push([m, oi, k]);
            }
          }
          if (!kand.length) return;
          kand.sort((a, b) => b[0] - a[0]);
          wgK = kand.slice(0, Number(opc.wgnPunkty) > 0 ? Number(opc.wgnPunkty) : 6).map(([m, oi, k]) => ({ oi, k, m: Math.round(m * 10) / 10 }));
          for (let j = 0; j < wgK.length; j++) serieWgn.push(new Array(kroki.length).fill(null));
        };
        // styl 5: arkusz nadmiaru w odlocie (najpóźniej wypuszczony; wybór przy pierwszej klatce, w której jest)
        let ndOk = -1, ndL = -1;
        let wrakNr = -1, wrakOk = -1, wrakPkt = null, kawK = -1, kawOk = -1;
        // bryła-wrak: najmłodsza żywa bryła (stała przez serię); złom: warstwa zgniecionej komórki z najpóźniejszym przeniesieniem
        // (wybór przy pierwszej klatce, w której są — w taranie złom powstaje w trakcie serii)
        let brOk = -1, brI = -1, zlOk = -1, zlK = -1;
        const wybierzZlom = () => {
          let nrMax = -1, tMax = -1e9;
          for (let oi = 0; oi < fiz.okrety.length; oi++) {
            const zl = fiz.okrety[oi].zlom;
            if (!zl || fiz.okrety[oi].bryla) continue;
            if (brI < 0) for (let i = 0; i < zl.M; i++) if (zl.b.zywa[i] && zl.b.nr[i] > nrMax) { nrMax = zl.b.nr[i]; brOk = oi; brI = i; }
            if (zlK < 0) for (let k = 0; k < zl.N; k++) if (zl.los[k] === LOS.ZLOM && zl.tR[k] > tMax) { tMax = zl.tR[k]; zlOk = oi; zlK = k; }
          }
        };
        let msPetli = 0, msMax = 0;
        for (let i = 0; i < n; i++) {
          const t0 = performance.now();
          kroki.push(petlaFizyki(1 / hz) > 0);
          const ms = performance.now() - t0;
          msPetli += ms; if (ms > msMax) msMax = ms;
          kam.kamera.updateMatrixWorld();
          for (const ob of obrazy) ob.grupa.updateMatrixWorld(true);
          serie.okret1.push(pikselPunktu(fiz.okrety[0].obraz.siatki[0], 100, 40, 40));
          serie.okret2.push(fiz.okrety.length > 1 ? pikselPunktu(fiz.okrety[1].obraz.siatki[0], 100, 40, 40) : null);
          if (!wgK) wybierzWgn();
          if (wgK) for (let j = 0; j < wgK.length; j++) serieWgn[j].push(pikselWgniecenia(fiz.okrety[wgK[j].oi], wgK[j].k));
          // wrak: pierwsza widoczna kopia (stały okręt i ciało przez serię), punkt = środek jego komórki
          if (wrakNr < 0) {
            for (let oi = 0; oi < fiz.okrety.length && wrakNr < 0; oi++) {
              const ob = fiz.okrety[oi].obraz;
              const k = ob.kopie.find((m) => m.visible);
              if (!k) continue;
              const nr = k.userData.s3dCialo, st = fiz.okrety[oi].sto;
              const c = st.cialo.findIndex((v) => v === nr);
              if (c < 0) continue;
              const ix = c % st.nx, iy = (c - ix) / st.nx;
              wrakNr = nr; wrakOk = oi; wrakPkt = { kopia: k, x: st.X0 + (ix + 0.5) * st.cs, y: st.Y0 + (iy + 0.5) * st.cs };
            }
          }
          serie.wrak.push(wrakPkt && wrakPkt.kopia.visible && wrakPkt.kopia.userData.s3dCialo === wrakNr ? pikselPunktu(wrakPkt.kopia, wrakPkt.x, wrakPkt.y, 40) : null);
          // kawałek: komórka zabita najpóźniej (stała przez serię, dopóki żyje kawałek)
          if (kawK < 0) {
            let tMax = -1e9;
            for (let oi = 0; oi < fiz.okrety.length; oi++) {
              const st = fiz.okrety[oi].sto;
              if (fiz.okrety[oi].bryla) continue;
              for (let c = 0; c < st.cialo.length; c++) if (st.cialo[c] === -1 && st.smierc[c * 4] > tMax) { tMax = st.smierc[c * 4]; kawK = c; kawOk = oi; }
            }
            if (!(materialy.czas.value - tMax < 0.5)) kawK = -1;
          }
          serie.kawalek.push(kawK >= 0 ? pikselKawalka(fiz.okrety[kawOk], kawK) : null);
          if (brI < 0 || zlK < 0) wybierzZlom();
          serie.bryla.push(brI >= 0 ? pikselBryly(fiz.okrety[brOk], brI) : null);
          serie.zlom.push(zlK >= 0 ? pikselZlomu(fiz.okrety[zlOk], zlK) : null);
          serie.sciana.push(zlK >= 0 ? pikselZlomu(fiz.okrety[zlOk], zlK, true) : null);
          // styl 4: płyta tej samej komórki (wstaje z pokładu w pierwszych ~0,25 s serii, potem jedzie w stercie)
          serie.plyta.push(zlK >= 0 ? pikselPlyty(fiz.okrety[zlOk], zlK) : null);
          // ślad diagnostyczny (opc.slad): stan lidera arkusza komórki zlK w tej klatce
          if (opc.slad && zlK >= 0) {
            const zl = fiz.okrety[zlOk].zlom, L = zl.lider ? zl.lider[zlK] : -1;
            (serie.slad || (serie.slad = [])).push(L < 0 ? null : {
              t: Math.round(materialy.czas.value * 1e4) / 1e4, L, sK: zl.podpora[zlK], sL: zl.podpora[L], tS: zl.tStart[L], R: Array.from(zl.prost.subarray(L * 4, L * 4 + 4)).map((v) => Math.round(v * 100) / 100),
              off: Math.round(zl.odstep[L] * 100) / 100, eo: Math.round(zl.eOff[L] * 100) / 100, dX: Math.round(zl.dX[L] * 100) / 100, dY: Math.round(zl.dY[L] * 100) / 100, tR: zl.tR[L], w: Math.round(zl.warstwa[L] * 100) / 100, nd: zl.nadm5[L], los: zl.los[zlK], kier: [zl.kierX[L], zl.kierY[L]],
              ...(() => {
                const o = fiz.okrety[zlOk], st = o.sto, s = zl.podpora[L], nr = s >= 0 ? st.cialo[s] : -1, R2 = (v) => Math.round(v * 1000) / 1000;
                const P = (p) => (p ? [R2(p.tx), R2(p.ty), R2(p.c), R2(p.s), p.zywe] : null);
                return nr < 0 ? { nr } : { nr, pz: P(o.pozy && o.pozy.ciala[nr]), pf: P(st.ciala[nr]), p1: P(st.cialaPrzed && st.cialaPrzed[nr]), p2: P(st.cialaPrzed2 && st.cialaPrzed2[nr]),
                  wg: o.wgn ? [R2(o.wgn[s * 2]), R2(o.wgn[s * 2 + 1])] : null, pr: [R2(st.przesun[s * 2]), R2(st.przesun[s * 2 + 1])], krok: st.krok };
              })()
            });
          }
          if (ndL < 0) {
            let tMax = -1e9;
            for (let oi = 0; oi < fiz.okrety.length; oi++) {
              const zl = fiz.okrety[oi].zlom;
              if (!zl || zl.styl !== 5 || fiz.okrety[oi].bryla) continue;
              for (let k = 0; k < zl.N; k++) if (zl.nadm5[k] && zl.lider[k] === k && zl.los[k] === LOS.ZLOM && zl.lot[k * 8 + 7] > tMax) { tMax = zl.lot[k * 8 + 7]; ndOk = oi; ndL = k; }
            }
          }
          serie.nadmiar.push(ndL >= 0 ? pikselPlyty(fiz.okrety[ndOk], ndL) : null);
          if (opc.slad && ndL >= 0) {
            const o = fiz.okrety[ndOk], zl = o.zlom, s = zl.podpora[ndL], nr = s >= 0 ? o.sto.cialo[s] : -9, LT = zl.lot, lo = ndL * 8;
            (serie.sladN || (serie.sladN = [])).push({ t: Math.round(materialy.czas.value * 1e4) / 1e4, ok: ndOk, s, nr, tR: zl.tR[ndL], off: Math.round(zl.odstep[ndL] * 100) / 100, eo: Math.round(zl.eOff[ndL] * 100) / 100,
              dX: Math.round(zl.dX[ndL] * 100) / 100, dY: Math.round(zl.dY[ndL] * 100) / 100, vX: Math.round(zl.vX[ndL] * 100) / 100, w: Math.round(zl.warstwa[ndL] * 100) / 100, tS: zl.tStart[ndL], lot: Array.from(LT.subarray(lo, lo + 8)).map((v) => Math.round(v * 1000) / 1000),
              sc: s >= 0 ? pikselZlomu(o, ndL, true) : null });
          }
        }
        fiz.auto = autoPrzed;
        const miara = {};
        for (const [k, v] of Object.entries(serie)) miara[k] = drugaRoznica(v);
        // wgniecenia: na punkt i razem (średnia ze średnich, największe maksimum); załamania co krok
        const mw = serieWgn.map((v) => drugaRoznica(v));
        miara.wgn = { punkty: mw, max: mw.reduce((a, q) => Math.max(a, q.max), 0), srednia: mw.length ? Math.round((mw.reduce((a, q) => a + (q.srednia || 0), 0) / mw.length) * 1000) / 1000 : null };
        const zal = { okret1: zalamania(serie.okret1, kroki), okret2: zalamania(serie.okret2, kroki), wgn: serieWgn.map((v) => zalamania(v, kroki)) };
        if (opc.serie) serie.wgn = serieWgn;
        return { hz, n, gladko: GLADKO, filtr: ODLAMKI.filtr, wgnPunkty: wgK, zalamania: zal, styk: fiz.styk, zoom: kam.zoom, msNaKlatke: Math.round((msPetli / n) * 1000) / 1000, msMax: Math.round(msMax * 100) / 100, krok: fiz.okrety[0].st.krok, miara, serie: opc.serie ? serie : undefined, wrak: wrakNr, kawalek: kawK, bryla: brI, zlom: zlK, nadmiar: ndL };
      },
      /**
       * ZŁOM (`fizyka/zlom.js`): podsumowanie losów (bryły, złom, płatki, usunięte) i MIARA „CO ZOSTAJE” — trójkąty
       * komórek zabitych i ich część rysowana teraz (złom przy ranie, żywe bryły, płatki w życiu) na okręt i razem.
       */
      zlom() {
        const okrety = [];
        let zabite = 0, rysowane = 0;
        for (let i = 0; i < fiz.okrety.length; i++) {
          const o = fiz.okrety[i];
          if (!o.zlom || o.bryla) { okrety.push(null); continue; }
          const m = o.obraz.miaraZlomu((o.geom || fiz).trKom, materialy.czas.value);
          zabite += m.zabite; rysowane += m.rysowane;
          okrety.push({ ...o.zlom.podsumowanie(), miara: m });
        }
        return { wlaczony: ZLOM, styl: ZLOM_STYL, czas: Math.round(materialy.czas.value * 1000) / 1000, zabite, rysowane, udzial: zabite ? Math.round((rysowane / zabite) * 1000) / 1000 : null, okrety };
      },
      /**
       * MASKA POMIAROWA: 1 — materiały rysują kolor klasy zamiast obrazu (bryły fiolet, złom zieleń, nietknięty pokład
       * błękit, reszta czerń; `materialy.js`, `kolorMaski`), 0 — obraz. Zwykły uniform: kadr z maską i bez niej to ta sama
       * klatka (zegar stoi, gdy hak kroczy sam).
       */
      maska(wl = 1) { materialy.maska.value = wl === 2 ? 2 : wl ? 1 : 0; return materialy.maska.value; },
      /**
       * Lista komórek ZŁOMU (los ZLOM — zgniecione taranem; styl 4 — także komórki, które odleciały jako bryły nadmiaru
       * sterty, `zNadmiaru`) na okręt: [[komórki okrętu 1], [okrętu 2]]. Strona pamięta
       * ją (`oznacz()` bez argumentu bierze ostatnią) — miara „powierzchnia złomu względem powierzchni przed zderzeniem”.
       */
      listaZlomu() {
        const w = fiz.okrety.map((o) => {
          const zl = o.zlom, l = [];
          if (zl && !o.bryla) for (let k = 0; k < zl.N; k++) if (zl.los[k] === LOS.ZLOM || (zl.zNadmiaru && zl.zNadmiaru[k])) l.push(k);
          return l;
        });
        fiz.ostatniaListaZlomu = w;
        return w.map((l) => l.length);
      },
      /**
       * STERTA (miary rundy 5; style 4–5): płyty (styl 4) / arkusze (styl 5, liderzy, którzy wstali) złomu — ile ich jest,
       * ile WIDAĆ w kadrze (środek w kadrze kamery i nie schowane pod stertą: δ ≤ stos + ¾ boku; nadmiar zawsze), ile
       * odlatuje (styl 5 — arkusze nadmiaru, styl 4 — bryły nadmiaru, liczone osobno), średnia powierzchnia arkusza
       * [komórki]: członkowie i obrys prostokąta.
       */
      sterta() {
        const w = { styl: ZLOM_STYL, arkusze: 0, widac: 0, schowane: 0, nadmiar: 0, nadmiarWidac: 0, komorek: 0, obrys: 0 };
        kam.kamera.updateMatrixWorld();
        const wKadrze = (o, x, y, z, nr) => {
          const st = o.sto;
          if (!fiz.pozaWRamie(GLADKO ? o.pozy : st, nr, fiz.rama, _pzl)) return false;
          const sk = st.skala > 0 ? st.skala : 1;
          _pk.set(_pzl.c * x - _pzl.s * y + _pzl.tx, _pzl.s * x + _pzl.c * y + _pzl.ty, z * sk).applyMatrix4(o.obraz.grupa.matrixWorld).project(kam.kamera);
          return Math.abs(_pk.x) <= 1 && Math.abs(_pk.y) <= 1 && Math.abs(_pk.z) <= 1;
        };
        for (const o of fiz.okrety) {
          const zl = o.zlom, st = o.sto;
          if (!zl || o.bryla || zl.styl < 4) continue;
          o.obraz.grupa.updateMatrixWorld(true);
          const cs = zl.cs, D = (zl.styl === 5 ? zl.n.stos5 : zl.n.stos4) * cs + 0.75 * cs;
          const prz = o.hist && GLADKO ? o.wgn : st.przesun;
          for (let k = 0; k < zl.N; k++) {
            if (zl.los[k] !== LOS.ZLOM || zl.podpora[k] < 0) continue;
            if (zl.styl === 5 && (zl.lider[k] !== k || zl.tStart[k] > 1e8)) continue;
            w.arkusze++;
            if (zl.styl === 5) {
              for (let j = 0; j < zl.N; j++) if (zl.lider[j] === k && zl.los[j] === LOS.ZLOM) w.komorek++;
              w.obrys += Math.round(((zl.prost[k * 4 + 1] - zl.prost[k * 4]) * (zl.prost[k * 4 + 3] - zl.prost[k * 4 + 2])) / (cs * cs));
            } else { w.komorek++; w.obrys++; }
            const s = zl.podpora[k], nad = zl.styl === 5 && zl.nadm5[k] === 1;
            if (!nad && zl.glebokoscSterty(k, materialy.czas.value, prz[s * 2], prz[s * 2 + 1]) > D) { w.schowane++; continue; }
            if (nad) w.nadmiar++;
            if (punktSterty(o, k, 0.5) && wKadrze(o, _pp[0], _pp[1], _pp[2], st.cialo[s])) { w.widac++; if (nad) w.nadmiarWidac++; }
          }
          // bryły nadmiaru (styl 4 — `_brylaNadmiaru`; styl 5 — arkusz nadmiaru, który odpadł jako bryła)
          for (let i = 0; i < zl.M; i++) {
            if (!zl.b.zywa[i] || zl.b.dolna[i]) continue;
            let jest = false;
            for (let k = 0; k < zl.N && !jest; k++) if (zl.bryla[k] === i && zl.zNadmiaru[k]) jest = true;
            if (!jest) continue;
            w.nadmiar++; w.brylyNadmiaru = (w.brylyNadmiaru || 0) + 1;
            zl.pozycjaBryly(i, materialy.czas.value, _pb);
            const r = fiz.rama;
            _pk.set(r.c * _pb[0] - r.s * _pb[1] + r.tx, r.s * _pb[0] + r.c * _pb[1] + r.ty, _pb[2]).applyMatrix4(o.obraz.grupa.matrixWorld).project(kam.kamera);
            if (Math.abs(_pk.x) <= 1 && Math.abs(_pk.y) <= 1 && Math.abs(_pk.z) <= 1) { w.widac++; w.nadmiarWidac++; }
          }
        }
        w.sredniaKomorek = w.arkusze ? Math.round((w.komorek / w.arkusze) * 100) / 100 : 0;
        w.sredniObrys = w.arkusze ? Math.round((w.obrys / w.arkusze) * 100) / 100 : 0;
        return w;
      },
      /**
       * CHMURA NADMIARU (miary rundy 5; style 4–5): kawałki nadmiaru (styl 5 — arkusze nadmiaru, styl 4 — bryły nadmiaru;
       * środek) w świecie; ile leży nad ŻYWYM pokładem drugiego okrętu (rzut na jego ciała, komórka żywa tego ciała); rana
       * = komórki zgniecione taranem (los ZLOM, nadmiar, stosy-bryły) okrętu, który ma ich najwięcej, w pozie jego
       * największego ciała: środek, rozpiętość wzdłuż osi głównej (`dl`) i w poprzek (`szer`) [j.]; środek chmury i jego
       * odległość od środka rany [j.] i w rozpiętościach rany (`wDl` = odległość / max(dl, szer)).
       */
      chmura(opc = {}) {
        const r = fiz.rama, czas = materialy.czas.value;
        const swiat = [];   // [oi, X, Y, Z]
        const _inv = new THREE.Matrix4(), _q = new THREE.Vector3();
        // AGENT: krytyk rundy 5 — `{ sterta: true }` liczy też arkusze STERTY (nie tylko nadmiar), w trzech punktach arkusza
        // (sFr 0 / 0,5 / 1): czy arkusz sterty ofiary nie leży nad żywym pokładem taranującego. Domyślnie jak dawniej.
        const fr = opc.sterta ? [0, 0.5, 1] : [0.5], wfr = opc.sterta ? [-0.5, 0, 0.5] : [0];
        for (let oi = 0; oi < fiz.okrety.length; oi++) {
          const o = fiz.okrety[oi], zl = o.zlom, st = o.sto;
          if (!zl || o.bryla || zl.styl < 4) continue;
          o.obraz.grupa.updateMatrixWorld(true);
          const sk = st.skala > 0 ? st.skala : 1;
          if (zl.styl === 5) for (let k = 0; k < zl.N; k++) {
            if (zl.los[k] !== LOS.ZLOM || zl.lider[k] !== k || (!zl.nadm5[k] && !opc.sterta)) continue;
            for (const f of fr) for (const g of wfr) {
              if (!punktSterty(o, k, f, g)) continue;
              const nr = st.cialo[zl.podpora[k]];
              if (!fiz.pozaWRamie(GLADKO ? o.pozy : st, nr, r, _pzl)) continue;
              _pk.set(_pzl.c * _pp[0] - _pzl.s * _pp[1] + _pzl.tx, _pzl.s * _pp[0] + _pzl.c * _pp[1] + _pzl.ty, _pp[2] * sk).applyMatrix4(o.obraz.grupa.matrixWorld);
              swiat.push([oi, _pk.x, _pk.y, _pk.z, nr, k]);
            }
          }
          for (let i = 0; i < zl.M; i++) {
            if (!zl.b.zywa[i] || zl.b.dolna[i]) continue;
            let jest = false;
            for (let k = 0; k < zl.N && !jest; k++) if (zl.bryla[k] === i && zl.zNadmiaru[k]) jest = true;
            if (!jest) continue;
            zl.pozycjaBryly(i, czas, _pb);
            _pk.set(r.c * _pb[0] - r.s * _pb[1] + r.tx, r.s * _pb[0] + r.c * _pb[1] + r.ty, _pb[2]).applyMatrix4(o.obraz.grupa.matrixWorld);
            swiat.push([oi, _pk.x, _pk.y, _pk.z, -1]);
          }
        }
        // nad żywym pokładem drugiego okrętu
        let nad = 0, nadBryl = 0;
        const nadLista = [];   // liderzy arkuszy nad pokładem drugiego okrętu (diagnoza)
        for (const [oi, X, Y, Z, p4, p5] of swiat) {
          let jest = false;
          for (let oj = 0; oj < fiz.okrety.length && !jest; oj++) {
            if (oj === oi) continue;
            const o2 = fiz.okrety[oj], st2 = o2.sto;
            if (o2.bryla) continue;
            _inv.copy(o2.obraz.grupa.matrixWorld).invert();
            _q.set(X, Y, Z).applyMatrix4(_inv);
            for (let nr = 0; nr < st2.liczbaCial && !jest; nr++) {
              if (!fiz.pozaWRamie(GLADKO ? o2.pozy : st2, nr, r, _pzl)) continue;
              const k2 = _pzl.c * _pzl.c + _pzl.s * _pzl.s || 1;
              const dx = _q.x - _pzl.tx, dy = _q.y - _pzl.ty;
              const x = (_pzl.c * dx + _pzl.s * dy) / k2, y = (-_pzl.s * dx + _pzl.c * dy) / k2;
              const sg = o2.cialo.siatka, ix = Math.floor((x - sg.X0) / sg.cs), iy = Math.floor((y - sg.Y0) / sg.cs);
              if (ix < 0 || iy < 0 || ix >= sg.nx || iy >= sg.ny) continue;
              if (st2.cialo[ix + iy * sg.nx] === nr) jest = true;
            }
          }
          if (jest) { nad++; if (p4 < 0) nadBryl++; else if (p5 !== undefined) {
            const zq = fiz.okrety[oi].zlom, O = zq.lot, sq = fiz.okrety[oi].sto;
            nadLista.push({ L: p5, t0: +O[p5 * 8 + 7].toFixed(2), v: [+O[p5 * 8].toFixed(1), +O[p5 * 8 + 1].toFixed(1), +O[p5 * 8 + 2].toFixed(1)], kier: [zq.kierX[p5], zq.kierY[p5]], nr: sq.cialo[zq.podpora[p5]], z: Math.round(Z), komorek: Math.round((zq.prost[p5 * 4 + 1] - zq.prost[p5 * 4]) * (zq.prost[p5 * 4 + 3] - zq.prost[p5 * 4 + 2]) / (zq.cs * zq.cs)) });
          } }
        }
        // rana: okręt z największą liczbą komórek zgniecionych taranem
        let ofiara = -1, ileMax = 0;
        fiz.okrety.forEach((o, i) => {
          const zl = o.zlom;
          if (!zl || o.bryla) return;
          let n = 0;
          for (let k = 0; k < zl.N; k++) if (zl.los[k] === LOS.ZLOM || zl.zNadmiaru[k] || zl.los[k] === LOS.BRYLA_ZE_ZLOMU) n++;
          if (n > ileMax) { ileMax = n; ofiara = i; }
        });
        const wynik = { styl: ZLOM_STYL, czas: Math.round(czas * 100) / 100, kawalki: swiat.length, nadPokladem: nad, nadPoklademBryl: nadBryl, nadLista, bryl: swiat.filter((p) => p[4] < 0).length, udzialNad: swiat.length ? Math.round((nad / swiat.length) * 1000) / 1000 : 0, ofiara };
        if (ofiara >= 0) {
          const o = fiz.okrety[ofiara], zl = o.zlom, st = o.sto;
          let nrG = 0, zyweMax = -1;
          for (let nr = 0; nr < st.liczbaCial; nr++) if (st.ciala[nr] && st.ciala[nr].zywe > zyweMax) { zyweMax = st.ciala[nr].zywe; nrG = nr; }
          const pts = [];
          if (fiz.pozaWRamie(GLADKO ? o.pozy : st, nrG, r, _pzl)) {
            const sk = st.skala > 0 ? st.skala : 1;
            for (let k = 0; k < zl.N; k++) {
              if (!(zl.los[k] === LOS.ZLOM || zl.zNadmiaru[k] || zl.los[k] === LOS.BRYLA_ZE_ZLOMU)) continue;
              const x = zl._sx(k), y = zl._sy(k);
              _pk.set(_pzl.c * x - _pzl.s * y + _pzl.tx, _pzl.s * x + _pzl.c * y + _pzl.ty, 30 * sk).applyMatrix4(o.obraz.grupa.matrixWorld);
              pts.push([_pk.x, _pk.y]);
            }
          }
          if (pts.length) {
            let mx = 0, my = 0;
            for (const p of pts) { mx += p[0]; my += p[1]; }
            mx /= pts.length; my /= pts.length;
            let sxx = 0, syy = 0, sxy = 0;
            for (const p of pts) { const dx = p[0] - mx, dy = p[1] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
            const kat = 0.5 * Math.atan2(2 * sxy, sxx - syy), ax = Math.cos(kat), ay = Math.sin(kat);
            let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
            for (const p of pts) {
              const dx = p[0] - mx, dy = p[1] - my, a = dx * ax + dy * ay, b = -dx * ay + dy * ax;
              a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
            }
            const cs = zl.cs * (st.skala > 0 ? st.skala : 1);
            wynik.rana = { x: Math.round(mx), y: Math.round(my), dl: Math.round(a1 - a0 + cs), szer: Math.round(b1 - b0 + cs), komorek: pts.length };
            // rana na KAŻDYM kawałku ofiary: środek komórek rany (układ okrętu) w pozie każdego żywego ciała; arkusz — rana
            // ciała swojej podpory (odłamana część kadłuba niesie swój złom), bryła — najbliższa
            if (swiat.length) {
              let sx = 0, sy = 0, n = 0;
              for (let k = 0; k < zl.N; k++) if (zl.los[k] === LOS.ZLOM || zl.zNadmiaru[k] || zl.los[k] === LOS.BRYLA_ZE_ZLOMU) { sx += zl._sx(k); sy += zl._sy(k); n++; }
              sx /= n; sy /= n;
              const sk = st.skala > 0 ? st.skala : 1, rany = [];
              for (let nr = 0; nr < st.liczbaCial; nr++) {
                if (!fiz.pozaWRamie(GLADKO ? o.pozy : st, nr, r, _pzl)) { rany.push(null); continue; }
                _pk.set(_pzl.c * sx - _pzl.s * sy + _pzl.tx, _pzl.s * sx + _pzl.c * sy + _pzl.ty, 30 * sk).applyMatrix4(o.obraz.grupa.matrixWorld);
                rany.push([_pk.x, _pk.y]);
              }
              let ox = 0, oy = 0, oMax = 0, naOdlamku = 0, ileB = 0;
              for (const p of swiat) {
                if (p[0] !== ofiara) continue;
                let rr = p[4] >= 0 ? rany[p[4]] : null;
                if (p[4] >= 0 && p[4] !== nrG) naOdlamku++;
                if (!rr) { let dBest = Infinity; for (const q of rany) if (q) { const d = Math.hypot(p[1] - q[0], p[2] - q[1]); if (d < dBest) { dBest = d; rr = q; } } }
                if (!rr) continue;
                ox += p[1] - rr[0]; oy += p[2] - rr[1]; ileB++;
                oMax = Math.max(oMax, Math.hypot(p[1] - rr[0], p[2] - rr[1]));
              }
              if (ileB) {
                const roz = Math.max(wynik.rana.dl, wynik.rana.szer), d = Math.hypot(ox / ileB, oy / ileB);
                wynik.wlasnaRana = { odl: Math.round(d), wDl: Math.round((d / roz) * 100) / 100, odlMax: Math.round(oMax), naOdlamku };
              }
            }
            if (swiat.length) {
              let cx = 0, cy = 0, dMax = 0;
              for (const p of swiat) { cx += p[1]; cy += p[2]; dMax = Math.max(dMax, Math.hypot(p[1] - mx, p[2] - my)); }
              cx /= swiat.length; cy /= swiat.length;
              const d = Math.hypot(cx - mx, cy - my), roz = Math.max(wynik.rana.dl, wynik.rana.szer);
              wynik.srodekChmury = { x: Math.round(cx), y: Math.round(cy) };
              wynik.odlRany = Math.round(d); wynik.wDl = Math.round((d / roz) * 100) / 100; wynik.odlMax = Math.round(dMax);
            }
          }
        }
        return wynik;
      },
      /**
       * Znacznik maski komórek (maska pomiarowa 2 — zieleń nad komórkami ze znacznikiem w kopii ciała): `listy` —
       * [[komórki okrętu 1], …]; bez argumentu — ostatnia `listaZlomu()`.
       */
      oznacz(listy) {
        const L = listy || fiz.ostatniaListaZlomu || [];
        let n = 0;
        fiz.okrety.forEach((o, i) => { if (o.zlom && !o.bryla) { o.zlom.oznacz(L[i] || []); n += (L[i] || []).length; } });
        stanDoObrazu();
        return n;
      },
      /**
       * KOSZT GPU sceny (pomiar A/B wyglądów): `n` rysunków samej sceny (bez postu, bez kroków) jeden za drugim, potem
       * czekanie na kolejkę GPU — średni czas ściany na rysunek [ms] (CPU three i GPU razem; GPU dominuje przy milionach
       * trójkątów). Karta jest wspólna z innymi programami — porównywać przebiegi naprzemienne.
       */
      /**
       * Kolejność rysowania warstw okrętów (2026-12-08): 'warstwy' (domyślna — wnętrze po pancerzu, zasłonięte wnętrze
       * odpada przed cieniowaniem) albo 'dawna' (wszystkie siatki warstw w jednej grupie kolejności). Obraz ten sam.
       */
      kolejnosc(tryb = 'warstwy') { return ustawKolejnosc(tryb, scena.scena); },
      async gpuCzas(n = 40) {
        const dev = renderer.backend && renderer.backend.device;
        if (!dev) return null;
        const sc = scena.scena, cam = kam.kamera;
        // własny cel jak cel passa sceny postu (rozmiar, HalfFloat, 4 próbki, głębia) — te same klucze pipeline'ów co
        // zwykła klatka; rysunek do celu passa wprost gryzie się z węzłami, które go czytają
        const rt = scenePass.renderTarget;
        if (!fiz.celGpu || fiz.celGpu.width !== rt.width || fiz.celGpu.height !== rt.height) {
          if (fiz.celGpu) fiz.celGpu.dispose();
          fiz.celGpu = new THREE.RenderTarget(rt.width, rt.height, { type: rt.texture.type, samples: rt.samples, depthBuffer: true });
          if (rt.depthTexture) { fiz.celGpu.depthTexture = new THREE.DepthTexture(rt.width, rt.height); fiz.celGpu.depthTexture.type = rt.depthTexture.type; }
        }
        const prev = renderer.getRenderTarget();
        renderer.setRenderTarget(fiz.celGpu);
        try {
          renderer.render(sc, cam);
          await dev.queue.onSubmittedWorkDone();
          const t0 = performance.now();
          for (let i = 0; i < n; i++) renderer.render(sc, cam);
          const t1 = performance.now();
          await dev.queue.onSubmittedWorkDone();
          const t2 = performance.now();
          return { n, msNaRysunek: +((t2 - t0) / n).toFixed(3), cpuMs: +((t1 - t0) / n).toFixed(3) };
        } finally { renderer.setRenderTarget(prev); }
      },
      /** Diagnostyka: wartości nastaw żywych zniszczeń, stylu złomu i siatki komórek w uniformach materiałów. */
      nastawy() {
        const z = {};
        for (const [k, u] of Object.entries(materialy.nastawyZywe)) z[k] = u.value;
        return { zywe: z, styl: materialy.zlomStyl.value, maska: materialy.maska.value };
      },
      /** Ster okrętu 1 (−1…1): ciąg W / S, obrót A / D (+ = w lewo). Działa w krokach (kroki(n) albo auto). */
      ster(ciag = 0, obrot = 0) {
        fiz.ster.ciag = Math.max(-1, Math.min(1, Number(ciag) || 0));
        fiz.ster.obrot = Math.max(-1, Math.min(1, Number(obrot) || 0));
        fiz.ster.aktywny = true;
        return { ...fiz.ster };
      },
      /** Okręt akcji haka bez `opc.okret` (0 = okręt 1). */
      okret(i = 0) { fiz.cel = Math.max(0, Math.min(fiz.okrety.length - 1, i | 0)); return fiz.cel; },
      /**
       * Rama obrazu: 'sledz' — za okrętem 1; [x, y] — stoi w punkcie świata dema; 'srodek' — od dziś jedzie za środkiem
       * okrętów 1 i 2 (jak po taranie). Taran ustawia 'srodek' sam (opc.ramaStoi — rama stoi w punkcie zderzenia).
       */
      rama(tryb = 'sledz') {
        if (Array.isArray(tryb)) { fiz.sledz = false; fiz.srodek = null; fiz.rama.c = 1; fiz.rama.s = 0; fiz.rama.tx = -tryb[0]; fiz.rama.ty = -tryb[1]; }
        else if (tryb === 'srodek') { fiz.sledz = false; fiz.srodek = { x0: -fiz.rama.tx, y0: -fiz.rama.ty, mx: NaN, my: NaN }; }
        else { fiz.sledz = true; fiz.srodek = null; }
        stanDoObrazu();
        return { sledz: fiz.sledz, srodek: !!fiz.srodek, tx: fiz.rama.tx, ty: fiz.rama.ty };
      },
      // Weryfikacja (harness): niezależne przeliczenie maski shadera i póz obrazu z danych siatek i węzłów silnika.
      async sprawdz() {
        const [{ sprawdzPrzypiecie }, { HullBodies }, { kotwicaPunktu, komorkaPod }] = await Promise.all([
          import('./statki-3d/fizyka/sprawdz.js'), import('../src/game/hullBodies.js'), import('./statki-3d/fizyka/siatka.js')
        ]);
        const KROK_BUF = 19;
        const opis = (m, zrodlo, cialo) => {
          const arr = m.geometry.attributes.position.data.array;
          return {
            zrodlo, cialo, widoczna: m.visible, idx: m.geometry.index.array, macierz: Array.from(m.matrix.elements),
            pos: (v) => [arr[v * KROK_BUF], arr[v * KROK_BUF + 1], arr[v * KROK_BUF + 2]],
            kom: (v) => arr[v * KROK_BUF + 14],
          };
        };
        const wyniki = [];
        for (const o of fiz.okrety) {
          // okręt w skali ≠ 1: obraz liczony z tłumacza stanu (komórki obrazu ≠ węzły silnika) — tu bez sprawdzenia
          if (o.tlumacz) { wyniki.push({ pominiety: `skala ${o.cialo.skala}`, komorkiCial: komorkiCial(o.sto) }); continue; }
          if (o.bryla) { const w = await sprawdzBryleOkretu(o); w.komorkiCial = komorkiCial(o.st); wyniki.push(w); continue; }
          const ob = o.obraz;
          const siatki = ob.siatki.map((m, i) => opis(m, i, 0));
          for (const k of ob.kopie) siatki.push(opis(k, ob.siatki.indexOf(k.userData.oryginal), k.userData.s3dCialo));
          const ciala = [];
          for (let nr = 0; nr < o.st.liczbaCial; nr++) {
            const e = o.cialo.encja(nr), h = e && e.beamHull;
            if (!h || h.entity !== e || !h.body || h.body.dead) continue;
            ciala.push({ nr, wezly(cb) {
              const s = h.body.nodeStore;
              for (let i = 0; i < s.count; i++) {
                if (!s.active[i] || s.iz[i] !== 0) continue;
                const w = HullBodies.nodeWorld(h, i, { x: 0, y: 0, z: 0 });
                cb(s.ix[i], s.iy[i], w.x, -w.y);
              }
            } });
          }
          const w = sprawdzPrzypiecie({ st: o.st, siatki, tablica: materialy.stanKomorek.tablica, baza: ob.baza, rama: fiz.rama, s: fiz.s, ind: (o.geom || fiz).ind, ciala, kotwicaPunktu, komorkaPod });
          w.komorkiCial = komorkiCial(o.st);
          wyniki.push(w);
        }
        const wynik = { ...wyniki[0], okrety: wyniki };
        wynik.pipelineSync = S.pipelineSync; wynik.bledy = S.bledy.length;
        return wynik;
      },
      /** Bryła (scena pion): rzaz przeciągnięty przez cały przekrój w pasie broni (jak C nad bryłą). */
      tnijPrzekroj(opc = {}) {
        fiz.auto = false;
        const o = fiz.okrety.find((q) => q.bryla);
        if (!o) return null;
        const r = o.cialo.tnijPrzekroj(opc);
        stanDoObrazu();
        return r;
      },
      /** Pomiary sceny (bez zmiany stanu): przenikanie, ciała bryły, okręt płaski, liczniki broni. */
      pomiar() { return pomiarFizyki(); },
    };
  }
  /** Sprawdzenie obrazu bryły (fizyka/sprawdzBryla.js) z danych siatek i węzłów silnika. */
  async function sprawdzBryleOkretu(o) {
    const [{ sprawdzBryly }, { HullBodies }] = await Promise.all([import('./statki-3d/fizyka/sprawdzBryla.js'), import('../src/game/hullBodies.js')]);
    const KROK_BUF = 19;
    const ob = o.obraz;
    const opis = (m, zrodlo, cialo) => {
      const arr = m.geometry.attributes.position.data.array, dr = m.geometry.drawRange;
      return {
        zrodlo, cialo, widoczna: m.visible && !!m.parent?.visible, idx: m.geometry.index.array, start: dr.start, count: dr.count,
        macierz: Array.from(m.matrix.elements),
        pos: (v) => [arr[v * KROK_BUF], arr[v * KROK_BUF + 1], arr[v * KROK_BUF + 2]],
        kaw: (v) => [arr[v * KROK_BUF + 15], arr[v * KROK_BUF + 16], arr[v * KROK_BUF + 17]],
        kom: (v) => arr[v * KROK_BUF + 14],
      };
    };
    const siatki = ob.siatki.map((m, i) => opis(m, i, 0));
    for (const k of ob.kopie) siatki.push(opis(k, ob.siatki.indexOf(k.userData.oryginal), k.userData.s3dCialo));
    const ciala = [];
    for (let nr = 0; nr < o.st.liczbaCial; nr++) {
      const e = o.cialo.encja(nr), h = e && e.beamHull;
      if (!h || h.entity !== e || !h.body || h.body.dead) continue;
      ciala.push({ nr, wezly(cb) {
        const s = h.body.nodeStore;
        for (let i = 0; i < s.count; i++) {
          if (!s.active[i]) continue;
          const w = HullBodies.nodeWorld(h, i, { x: 0, y: 0, z: 0 });
          cb(s.ix[i], s.iy[i], s.iz[i], w.x, -w.y, w.z || 0);
        }
      } });
    }
    return sprawdzBryly({ st: o.st, siatki, tablica: ob.m3.stanKomorek.tablica, ind: fiz.ind3, kotwicaWierzcholka3: fiz.B.kotwicaWierzcholka3, komorka3: fiz.B.komorka3, rama: fiz.rama, ciala });
  }
  /**
   * Pomiary sceny: okręt płaski (komórki, prędkość, wraki), bryła (ciała: komórki, z, pochylenie, prędkości), PRZENIKANIE
   * węzłów bryły w pasie broni w okręt płaski (węzeł bryły w kwadracie żywej komórki okrętu płaskiego — głębokość od
   * brzegu komórki ku jej środkowi, j.), najmniejsza odległość węzłów w XY, liczniki broni bryły.
   */
  function pomiarFizyki() {
    const wynik = { krok: fiz.okrety[0].st.krok, okrety: [] };
    const plaski = fiz.okrety.find((q) => !q.bryla), bryla = fiz.okrety.find((q) => q.bryla);
    for (const o of fiz.okrety) {
      const st = o.st, ciala = [];
      for (let k = 0; k < st.liczbaCial; k++) {
        const r = st.ciala[k];
        if (!r.zywe) continue;
        const c = { nr: k, zywe: r.zywe, x: Math.round(r.x), y: Math.round(r.y), v: Math.round(Math.sqrt(r.vx * r.vx + r.vy * r.vy + (r.vz || 0) ** 2)) };
        if (o.bryla) { c.z = Math.round(r.z); c.pochylenie = Math.round(r.pochylenie * 10) / 10; c.vz = Math.round(r.vz); }
        ciala.push(c);
      }
      let martwe = 0;
      for (const v of st.cialo) if (v === -1) martwe++;
      wynik.okrety.push({ bryla: !!o.bryla, martwe, ciala, licz: o.bryla ? { ...o.cialo.licz } : undefined });
    }
    if (plaski && bryla) {
      const sp = plaski.st, sb = bryla.st, cs = sp.cs;
      let ile = 0, glMax = 0, dMin = Infinity;
      const _w = [0, 0, 0];
      // węzły płaskie (środki żywych komórek) w świecie
      const pl = [];
      for (let k = 0; k < sp.cialo.length; k++) {
        const nr = sp.cialo[k];
        if (nr < 0) continue;
        const r = sp.ciala[nr], ix = k % sp.nx, iy = (k - ix) / sp.nx;
        const px = sp.X0 + (ix + 0.5) * cs + sp.przesun[k * 2], py = sp.Y0 + (iy + 0.5) * cs + sp.przesun[k * 2 + 1];
        pl.push(nr, r.c * px - r.s * py + r.tx, r.s * px + r.c * py + r.ty, px, py);
      }
      const nxy = sb.nx * sb.ny;
      for (let k = 0; k < sb.cialo.length; k++) {
        const nr = sb.cialo[k];
        if (nr < 0) continue;
        const iz = Math.floor(k / nxy), rr = k - iz * nxy, iy = Math.floor(rr / sb.nx), ix = rr - iy * sb.nx;
        bryla.cialo.naSwiat(nr, sb.X0 + (ix + 0.5) * sb.cs + sb.przesun[k * 3], sb.Y0 + (iy + 0.5) * sb.cs + sb.przesun[k * 3 + 1], sb.Z0 + (iz + 0.5) * sb.cs + sb.przesun[k * 3 + 2], _w);
        if (Math.abs(_w[2]) > 70 + cs * 0.5) continue;
        let gl = 0;
        for (let j = 0; j < pl.length; j += 5) {
          const dx = _w[0] - pl[j + 1], dy = _w[1] - pl[j + 2], d = Math.sqrt(dx * dx + dy * dy);
          if (d < dMin) dMin = d;
          // w kwadracie komórki płaskiej (układ okrętu płaskiego): głębokość od brzegu
          const r = sp.ciala[pl[j]];
          const qx = _w[0] - r.tx, qy = _w[1] - r.ty;
          const lx = r.c * qx + r.s * qy - pl[j + 3], ly = -r.s * qx + r.c * qy - pl[j + 4];
          const g = cs * 0.5 - Math.max(Math.abs(lx), Math.abs(ly));
          if (g > gl) gl = g;
        }
        if (gl > 0) { ile++; if (gl > glMax) glMax = gl; }
      }
      wynik.przenikanie = { wezlyBrylyWKomorkach: ile, glebokoscMax: Math.round(glMax * 10) / 10, odlegloscMinXY: Number.isFinite(dMin) ? Math.round(dMin * 10) / 10 : null };
    }
    return wynik;
  }
  function komorkiCial(st) {
    const m = {};
    for (const v of st.cialo) if (v >= 0) m[v] = (m[v] || 0) + 1;
    return m;
  }
  function podsumowanieFizyki() {
    if (!fiz) return null;
    const okrety = fiz.okrety.map((o, i) => {
      const st = o.st, ciala = [];
      for (let k = 0; k < st.liczbaCial; k++) {
        const r = st.ciala[k];
        const c = { nr: k, zywe: r.zywe, x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, katSt: Math.round((r.kat * 180 / Math.PI) * 10) / 10, v: Math.round(Math.sqrt(r.vx * r.vx + r.vy * r.vy)) };
        if (o.bryla) { c.z = Math.round(r.z * 10) / 10; c.vz = Math.round(r.vz); c.pochylenie = Math.round(r.pochylenie * 10) / 10; }
        ciala.push(c);
      }
      let martwe = 0;
      for (const v of st.cialo) if (v === -1) martwe++;
      // stopnie zniszczenia: żywe komórki w stopniu 1 i 2 (martwe — stopień 3)
      let rany = null;
      if (st.stopien) { rany = { s1: 0, s2: 0 }; for (let k = 0; k < st.cialo.length; k++) if (st.cialo[k] >= 0) { if (st.stopien[k] === 1) rany.s1++; else if (st.stopien[k] === 2) rany.s2++; } }
      const ost = o.obraz.statystyki();
      const b0 = o.cialo.okret.beamHull?.body;
      return {
        okret: i + 1, bryla: !!o.bryla, zawieszenie: o.bryla ? !!o.cialo.zawieszenie : undefined, licz: o.bryla ? { ...o.cialo.licz } : undefined,
        skala: o.cialo.skala, profil: o.cialo.profil, masa: b0 ? Math.round(b0.mass) : null, szablon: o.cialo.szablon.reduce((p, q) => p + q, 0),
        krok: st.krok, wersja: st.wersja, liczbaCial: st.liczbaCial, komorkiCial: komorkiCial(st), martwe, rany, ciala,
        zgniotMax: Math.round(o.obraz.gMax * 1000) / 1000,
        kopieWrakow: ost.kopieWrakow, kopieWidoczne: ost.kopieWidoczne, wrakiWidoczne: ost.wrakiWidoczne, wrakiBezSlotu: ost.wrakiBezSlotu,
        rysowane: ost.rysowane, zlom: o.zlom && !o.bryla ? o.zlom.podsumowanie() : null
      };
    });
    const p = fiz.perf;
    const o0 = okrety[0];
    return {
      stan: 'ok', ...fiz.info, krok: o0.krok, czas: Math.round(fiz.okrety[0].st.czas * 1000) / 1000, wersja: o0.wersja,
      liczbaCial: o0.liczbaCial, komorkiCial: o0.komorkiCial, ciala: o0.ciala, okrety,
      auto: fiz.auto, bron: fiz.bron, cel: fiz.cel, ostatni: fiz.ostatni || null, taranuje: fiz.taranuje + 1,
      gladko: GLADKO, pilot: PILOT, odlamki: { ...ODLAMKI }, ladunek: stanLadunku(), zlomWlaczony: ZLOM, zlomStyl: ZLOM_STYL, zarNowy: materialy.nastawyZywe.zarNowy.value, rany: RANY,
      iskry: iskry ? { emitowane: iskry.pula.licz.emitowane, instancje: iskry.siatka.geometry.instanceCount } : null, styk: fiz.styk, stykNazwa: fiz.STYKM.WARIANTY_STYKU[fiz.styk].nazwa,
      etykietaStyku: (document.querySelector('button[data-styk].wl') || {}).textContent || null,
      rama: { sledz: fiz.sledz, srodek: !!fiz.srodek, x: -fiz.rama.tx, y: -fiz.rama.ty }, ster: { ...fiz.ster },
      kopieWrakow: o0.kopieWrakow, kopieWidoczne: o0.kopieWidoczne, wrakiWidoczne: o0.wrakiWidoczne, wrakiBezSlotu: o0.wrakiBezSlotu,
      klatka: { rysunki: S.rysunkiKlatki, trojkaty: S.trojkatyKlatki },
      perf: {
        kroki: p.kroki, sredniKrokMs: p.kroki ? +(p.silnikMs / p.kroki).toFixed(4) : 0, maxKrokMs: +p.maxKrokMs.toFixed(3),
        sredniObrazMs: p.klatki ? +(p.obrazMs / p.klatki).toFixed(4) : 0, maxObrazMs: +p.obrazMaxMs.toFixed(3), klatki: p.klatki,
        odbicia: (() => { const L = fiz.odbicia.licz; return { kroki: L.kroki, odbicia: L.odbicia, wKadlubie: L.wKadlubie, testy: L.testy, sredniMs: L.kroki ? +(L.msSuma / L.kroki).toFixed(4) : 0, maxMs: +L.msMax.toFixed(3), krokMax: L.krokMax, odbiciaWMax: L.odbiciaWMax }; })(),
        kozly: fiz.okrety.map((o) => (o.kozly ? o.kozly.aktywne() : 0)),
        sredniRudaMs: p.kroki ? +(p.rudaMs / p.kroki).toFixed(4) : 0, maxRudaMs: +p.rudaMaxMs.toFixed(3)
      }
    };
  }

  // klawisze
  function przelaczWzor() {
    const img = $('wzor');
    if (S.wzor === 'brak') return;
    if (S.wzor === '') {
      S.wzor = 'czeka';
      img.onload = () => { S.wzor = 'jest'; };
      img.onerror = () => { S.wzor = 'brak'; img.style.display = 'none'; img.removeAttribute('src'); };
      img.src = WZOR_URL;
    }
    img.style.display = img.style.display === 'block' ? 'none' : 'block';
  }
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'KeyA') S.klawiszA = true;
    else if (e.code === 'KeyD') S.klawiszD = true;
    else if (e.repeat) return;
    else if (e.code === 'KeyF') dopasuj(true);
    else if (e.code === 'KeyV') przelaczWzor();
    else if (e.code === 'KeyH') { document.body.classList.toggle('czysto'); if (S.dopasowany) dopasuj(true); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyA') S.klawiszA = false;
    else if (e.code === 'KeyD') S.klawiszD = false;
  });
  window.addEventListener('blur', () => { S.klawiszA = S.klawiszD = false; koniecCiagu(); if (fiz) fiz.kursor = false; });

  window.addEventListener('resize', () => {
    dpr = wybierzDpr();
    renderer.setPixelRatio(dpr);
    renderer.setSize(innerWidth, innerHeight);
    scena.ustawDpr(dpr);
    kam.ustawOkno(innerWidth, innerHeight);
    if (S.dopasowany) dopasuj(false);
  });

  // widok startowy: parametry adresu; bez ?zoom — cały okręt (scena pion bez ?kat / ?obrot: ukos od strony pokładu
  // pionowego okrętu, okręt 1 z boku)
  if (SCENA_PION && !params.has('kat')) S.kat = 50;
  if (SCENA_PION && !params.has('obrot')) S.obrot = 125;
  {
    const zoom = liczba('zoom', NaN);
    const widoczne = params.get('warstwy');
    const warstwy = {};
    if (widoczne) for (const w of KONTRAKT.WARSTWY) warstwy[w] = widoczne.split(',').includes(w);
    ustawWidok({ kat: S.kat, obrot: S.obrot, rozbior: S.rozbior, slonce: { az: S.az, el: S.el }, warstwy, zoom: zoom > 0 ? zoom : undefined, dopasuj: !(zoom > 0) });
  }

  // ------------------------------------------------------------------------------------------------------- klatka

  const statEl = $('p-stat');
  /** Kroki fizyki 60 Hz z zegara klatek: akumulator (najwyżej FIZYKA_KROKI_MAX kroków na klatkę), potem stan → obraz. */
  function petlaKrokow(dt) {
    const h = 1 / FIZYKA_HZ;
    // fizyka powtarzalna (?fizykaZiarno): bez kroków przed pierwszą akcją — licznik kroków silnika (`_tick` w
    // src/game/destructorBeams3D.js: co ile kroków sprawdza rozpad ciał) nie dostaje fazy od liczby klatek rozruchu
    if (ZIARNO_FIZYKI !== null && !fiz.ruszyla) { fiz.akum = 0; return 0; }
    fiz.akum = Math.min(fiz.akum + dt, FIZYKA_KROKI_MAX * h);
    let n = 0;
    while (fiz.akum >= h - 1e-9 && n < FIZYKA_KROKI_MAX) {
      krokFizyki();
      fiz.akum = Math.max(0, fiz.akum - h); n++;
    }
    if (n > 0) stanDoObrazu();
    return n;
  }
  /** Klatka fizyki strony bez rysowania (hak klatki240): kroki jak w pętli i pozy obrazu w chwili klatki. */
  function petlaFizyki(dt) {
    const n = petlaKrokow(dt);
    pozyFizyki();
    return n;
  }
  function klatka(teraz) {
    const dt = S.ostatnia > 0 ? ogranicz((teraz - S.ostatnia) / 1000, 0, 0.1) : 1 / 60;
    S.ostatnia = teraz;

    // A / D: obrót okrętu (tryb fizyki: A / D sterują okrętem 1, kadr obraca suwak kursu)
    if (!fiz && S.klawiszA !== S.klawiszD) {
      S.obrot = mod360(S.obrot + (S.klawiszA ? OBROT_KLAWISZY : -OBROT_KLAWISZY) * dt);
      S.uiBrudne = true;
    }
    const k = 1 - Math.exp(-dt / STALA_DOJSCIA);
    if (S.obrotTeraz !== S.obrot) {
      const d = ((((S.obrot - S.obrotTeraz) % 360) + 540) % 360) - 180;      // najkrótsza droga
      S.obrotTeraz = Math.abs(d) < 0.02 ? S.obrot : mod360(S.obrotTeraz + d * k);
    }
    if (S.rozbiorTeraz !== S.rozbior) {
      const d = S.rozbior - S.rozbiorTeraz;
      S.rozbiorTeraz = Math.abs(d) < 0.001 ? S.rozbior : S.rozbiorTeraz + d * k;
    }
    // fizyka okrętu: kroki 60 Hz z zegara klatek (hak zrzutów przełącza na kroki(n))
    if (fiz && fiz.auto) petlaKrokow(dt);
    const obrotRad = S.obrotTeraz * DEG;
    let cien = false;
    for (const o of obrazy) if (o.ustawKurs(obrotRad)) cien = true;
    let rozb = false;
    for (const o of obrazy) if (o.ustawRozbior(S.rozbiorTeraz)) rozb = true;
    if (rozb) { cien = true; kulaOkretu(S.rozbiorTeraz); }
    if (fiz && pozyFizyki()) cien = true;            // kawałki w locie, wraki w ruchu
    if (S.cienKlatki > 0) { S.cienKlatki--; cien = true; }
    if (cien) scena.odswiezCien();
    kam.aktualizuj(dt, obrotRad);

    pipeline.render();
    S.klatki++;
    S.rysunkiKlatki = renderer.info.render.drawCalls;
    S.trojkatyKlatki = renderer.info.render.triangles;

    if (S.uiBrudne) {
      S.uiBrudne = false;
      ui.obrot.value = String(Math.round(S.obrot));
      ui.oObrot.textContent = `${Math.round(S.obrot)}°`;
    }
    // licznik w panelu — dwa razy na sekundę
    S.fpsKlatki++;
    if (teraz - S.fpsCzas >= 500) {
      S.fps = (S.fpsKlatki * 1000) / Math.max(1, teraz - S.fpsCzas);
      S.fpsKlatki = 0; S.fpsCzas = teraz;
      if (S.odsloniete && !document.body.classList.contains('czysto')) {
        const st = okret.statystyki();
        statEl.textContent = `${st.trojkatyWidoczne.toLocaleString('pl-PL')} tr. · ${st.rysunki} rys. · ${S.fps.toFixed(0)} kl/s`;
      }
    }
    // runFrames: klatka narysowana w pętli rAF renderera (pass sceny rysuje raz na klatkę rAF)
    const cz = S.czekajacy;
    for (let i = cz.length - 1; i >= 0; i--) {
      if (--cz[i].n > 0) continue;
      const ok = cz[i].ok;
      cz.splice(i, 1);
      device.queue.onSubmittedWorkDone().then(ok, ok);
    }
  }
  function bezpiecznaKlatka(teraz) {
    try {
      klatka(teraz);
      S.bledyKlatki = 0;
    } catch (e) {
      zglos(`Klatka: ${e?.stack || e}`);
      if (++S.bledyKlatki > 20) {
        renderer.setAnimationLoop(null);
        zglos('Pętla zatrzymana po powtarzających się błędach.');
        for (const c of S.czekajacy.splice(0)) c.ok(false);
      }
    }
  }
  const czekajKlatek = (n = 1) => new Promise((ok) => { S.czekajacy.push({ n: Math.max(1, n | 0), ok: () => ok(true) }); });

  // ---------------------------------------------------------------------------------------------------- rozgrzewka

  kurtynaTekst('kompilacja shaderów…');
  const tR = performance.now();
  kam.aktualizuj(0, S.obrotTeraz * DEG);
  for (const o of obrazy) { o.ustawKurs(S.obrotTeraz * DEG); o.ustawRozbior(S.rozbiorTeraz); }
  scena.scena.updateMatrixWorld(true);
  // Kompilacja W CELU PASSA (klucz pipeline'u = graf + układ atrybutów + cel + światła + stan), wszystkie warstwy
  // widoczne na czas kompilacji; kompilacja przed pierwszym renderem strony → licznik renderów ≥ 1 (pułapka 45).
  // Kopie BRYŁ-WRAKÓW widoczne od kompilacji do końca klatek pod kurtyną (pipeline'y kopii — także gdyby bryły dostały własny materiał).
  for (const o of obrazy) if (o.rozgrzewka) o.rozgrzewka(true);
  {
    const ukryte = KONTRAKT.WARSTWY.filter((w) => !okret.warstwaWidoczna(w));
    for (const w of ukryte) for (const o of obrazy) o.ustawWarstwe(w, true);
    if (renderer.info.calls === 0) renderer.info.calls = 1;
    const poprzedni = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(scenePass.renderTarget);
      await compileAsyncNaCelu(renderer, scena.scena, kam.kamera);
    } finally {
      renderer.setRenderTarget(poprzedni);
      for (const w of ukryte) for (const o of obrazy) o.ustawWarstwe(w, false);
    }
  }
  // Klatki pod kurtyną: quad postu (passy bloomu) i pass mapy cienia budują pipeline'y przy pierwszym rysunku.
  renderer.setAnimationLoop(bezpiecznaKlatka);
  await czekajKlatek(KLATKI_POD_KURTYNA);
  for (const o of obrazy) if (o.rozgrzewka) o.rozgrzewka(false);
  if (rudaObraz) { rudaObraz.zawszeWidoczna = false; rudaObraz.aktualizuj(materialy.czas.value); }
  if (pylObraz) { pylObraz.zawszeWidoczna = false; pylKlatki(materialy.czas.value); }
  S.czasRozgrzewkiMs = Math.round(performance.now() - tR);
  for (const u of okret.statystyki().uwagi) uwaga(u);

  // ------------------------------------------------------------------------------------------------- hak narzędzi

  hak.setView = ustawWidok;
  hak.runFrames = (n = 1) => czekajKlatek(n);
  hak.stats = () => {
    const st = okret.statystyki();
    return {
      trojkaty: st.trojkaty, rysunki: st.rysunki, wierzcholki: st.wierzcholki, czasBudowyMs: S.czasBudowyMs,
      bledy: S.bledy.slice(),
      uwagi: S.uwagi.concat(S.pipelineSync ? [`pipeline'y synchroniczne po odsłonięciu: ${S.pipelineSync} (${S.pipelineSyncNazwy.join('; ')})`] : []),
      wariant: S.wariant, ziarno: S.spec?.ziarno ?? null, model: hak.model,
      bounds: hak.bounds, siatki: st.siatki, czesci: st.czesci, warstwy: st.warstwy, trojkatyWidoczne: st.trojkatyWidoczne,
      czasy: { generatorMs: S.czasGeneratoraMs, aoMs: S.czasAoMs, aoWWatku: S.aoWWatku, siatkiMs: S.czasSiatekMs, rozgrzewkaMs: S.czasRozgrzewkiMs },
      klatka: { rysunki: S.rysunkiKlatki, trojkaty: S.trojkatyKlatki, numer: S.klatki, fps: Math.round(S.fps) },
      pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(),
      pominieteRysunki: S.pominieteRysunki, pominieteNazwy: S.pominieteNazwy.slice(), pominieteStale: S.pominieteStale.slice(),
      // poziomy okrętu ze specyfikacji (cele kadrów zbliżeń w skrypcie zrzutów)
      poziomy: S.spec && Number.isFinite(S.spec.zPoklad) ? {
        zKil: S.spec.zKil, zPoklad: S.spec.zPoklad,
        zDno: Number.isFinite(S.spec.glebokoscRowu) ? S.spec.zPoklad - S.spec.glebokoscRowu : null
      } : null,
      widok: { kat: kam.kat, obrot: S.obrotTeraz, zoom: kam.zoom, cel: [kam.cel.x, kam.cel.y, kam.cel.z], rozbior: S.rozbiorTeraz, slonce: { az: S.az, el: S.el } },
      okno: { szer: innerWidth, wys: innerHeight, dpr, mapaCienia: scena.slonce.shadow.mapSize.x, tekselCienia: scena.stan.teksel },
      fizyka: podsumowanieFizyki()
    };
  };
  // dla sesji scalającej i konsoli: żywe obiekty (poza kontraktem haka)
  hak.wnetrze = { renderer, scena, okret, kam, materialy, pipeline, nastawy: { bloom: uBloom, ekspozycja: uEkspozycja, dither: uDither }, S };

  S.odsloniete = true;
  $('kurtyna').classList.add('gotowe');
  if (!hak.error) hak.ready = true;
}

main().catch((e) => {
  kurtynaTekst('Błąd startu — szczegóły na dole strony.');
  // panel nad kurtyną: przyciski wyboru pary działają dalej (np. brak pliku modelu — można wczytać inną parę)
  document.body.classList.add('blad-startu');
  zglos(`Start: ${e?.stack || e}`);
});
