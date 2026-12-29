// BUDOWA MIASTA — etap 1 city buildera (demo, niewpięte; strona `dema/budowa-miasta.html`): z czterech bram cytadeli
// (cokół z portalami, z każdego wychodzi krótki początek drogi) gracz rysuje drogi (prosta, łuk, krzywa; dojazd / ulica /
// aleja / arteria), stawia ronda, maluje strefy (mieszkaniowa,
// handlowa, przemysłowa, biurowa) i od razu widzi na nich budynki. Logika: czysty moduł `src/game/cityBuilder/`
// (stan, polecenia, strefy z dróg, zabudowa, lista zmian); obraz przebudowuje tylko zmienione kawałki gruntu i strefy.
// Obraz jak strona złożona miasta (`drogi-miasta.js`, tryb razem): scena dema statków (słońce, wypełnienie, otoczenie
// PMREM), grunt i drogi z `gruntMiasta` (plan ręczny city buildera), budynki z kupionego generatora i starego zestawu,
// kamera ortograficzna pochylona 40° (północ u góry), post jak w grze (bloom, ACES, sRGB). Własny WebGPURenderer (demo).
//
// Sterowanie: przyciski panelu (narzędzia), LPM — narzędzie, PPM / środkowy przycisk — przesuw widoku (bez narzędzia —
// też LPM), kółko — zoom do kursora, strzałki / WASD — przesuw względem ekranu, Q / E (i przyciski) — obrót widoku
// o 90°, Esc — koniec drogi / bez narzędzia, Ctrl + Z — cofnij, M / N — poziom drogi wyżej / niżej (mosty, tunele),
// P — dzień / noc, K — kamera swobodna 3D / gry (`budowa-miasta/kamera3D.js`; w 3D PPM obraca i pochyla, ŚPM przesuwa,
// Q / E obracają płynnie), Home — cytadela. Narzędzia nie mają
// parametrów adresu (`?panel=0` — bez panelu, harness).
// Hak narzędzi: window.__budowa = { ready, error, wykonaj(polecenie) → Promise<pomiar>, stats(), setView({ x, y, zoom,
// kurs, pora, kamera: 'swobodna' | 'gra', el, d, plynnie }), obroc(±1), runFrames(n), pomiary, miasto, zapisz(), wczytaj(dane), ekran(x, y), bliska('nowe' | 'dawne'),
// bloomDzien('gra' | 'slabszy'), wymusPoziom('bliska' | 'skorupa' | null) i gpuOdNowa() — pomiar; stopniowy wzrost: czas({ predkosc }),
// przewin(s), wzrost('stopniowy' | 'odrazu'), dziennik(n) — CPU klatek przy zdarzeniach druku }.
// BUDYNKI Z BLISKA (próba 2026-12-08, `dema/budowa-miasta/bliska3D.js`): od ~2,5 px/m element z modelem „z bliska”
// (`MODELE_Z_BLISKA` katalogu) rysuje się modelem z prawdziwą geometrią; przyciski „Budynki z bliska: nowe / dawne” i „Bloom
// w dzień: jak w grze / słabszy” (za dnia próg bloomu 2,0). Pomiar: `?gpuCzas=1` (stats().gpu), `?albedoBliska=bc1`.
// ZESTAW STREFY MIESZKANIOWEJ (2026-12-08, `ZESTAWY_STREF` katalogu): przycisk „Mieszkaniowa: Terra Nova / megamiasto”
// (hak `zestaw(nazwa)`) — elementy n i w stref mieszkaniowych rysują się blokami Terra Novy z naszego generatora, h — wieżą-żaglem
// (`tn-pz-…`, ten sam rzut) albo dawnymi kamienicami i wieżami; domyślnie Terra Nova.
import * as THREE from 'three/webgpu';
import '../src/3d/three/zgodnosc.js';
import { abs, attribute, dot, float, fract, max, mix, nodeObject, pass, screenCoordinate, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { BloomGry, hdrBezpieczny } from '../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../src/3d/bloomConfig.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import { odczytajLadowisko } from './budowa-miasta/ladowisko.js';
import { gruntMiasta, KAWALEK } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { RODZAJE } from '../src/game/cityPlan/grunt/przekroje.js';
import { jestParkiem, utworzParki } from './budowa-miasta/parkiObraz.js';
import { utworzMaterialGruntu } from '../src/3d/miasto/gruntMiasta3D.js';
import { ULICA_U, wczytajUlice } from '../src/3d/miasto/ulica.tsl.js';
import { utworzScene } from './statki-3d/obraz/scena.js';
import { utworzMaterialy } from './budynki-miasta/material.js';
import { latarnieUlic } from '../src/game/cityBuilder/latarnieUlic.js';
import {
  utworzMiasto, wykonaj, planGruntu, terenJakoLaka, gruntStrefy, strefaMiasta, liczbyMiasta, lamanaDrogi, zapiszMiasto,
  wczytajMiasto, przelicz, komorkiPolecenia, stronaKomorek, STREFY_BUDOWY, kawalkiRamki
} from '../src/game/cityBuilder/miastoBudowy.js';
import { najblizszaKrawedz, lancuchKrawedzi, najblizszyWezel, sasiedztwoStanu } from '../src/game/cityBuilder/grafBudowy.js';
import { dodatkiDrog } from '../src/game/cityBuilder/dodatkiDrog.js';
import { BUDZET, utworzBudzet, stac, pobierz, zwrot, kosztDrogi, wartoscDrog, zapiszBudzet, wczytajBudzet } from '../src/game/cityBuilder/budzetBudowy.js';
import { brakiPoziomu, krokGospodarki, naladowanie, podsumowanie, przygotujGospodarke, szczegolyBudynku, utworzGospodarke, wczytajGospodarke, wolnoPoziom, stanPolaczen, zapiszGospodarke, zapowiedzBudowli, zapowiedzStrefy } from '../src/game/cityBuilder/gospodarkaBudowy.js';
import { GOSPODARKA } from '../src/game/cityBuilder/gospodarkaLiczby.js';
import { stanBudowli } from '../src/game/cityBuilder/stanyBudowli.js';
import { danePanelu, odwolajImpreze, opisZdarzenia, prognozaImprezy, przeszkoda, ustawCene, ustawLimit, zamowImpreze } from '../src/game/cityBuilder/rozrywkaPanel.js';
import { nakladkaWartosci, opisWartosci } from '../src/game/cityBuilder/gospodarkaWartosc.js';
import { ustawPatrycjuszy } from '../src/game/cityBuilder/gospodarkaGrupy.js';
import { odpowiedzPrzywilej } from '../src/game/cityBuilder/gospodarkaPrzywileje.js';
import { bankObudzony, daneBanku, splacPozyczke, wezPozyczke } from '../src/game/cityBuilder/bankPanel.js';
import { bilansMiasta, danePodatkow, krokBudzetu, prognozaPodatkow, sciagnijDanine, zatwierdzPodatki } from '../src/game/cityBuilder/podatkiBudzetu.js';
import { przejsciaStanu } from '../src/game/cityBuilder/przejsciaDrog.js';
import { rondaStanu } from '../src/game/cityBuilder/rondaDrog.js';
import { celPunktu, wezelSiatki, prowadniceOdstepu } from '../src/game/cityBuilder/siatkaBudowy.js';
import { utworzSiatke } from './budowa-miasta/siatka3D.js';
import { KATALOG_BUDOWY, MODELE_Z_BLISKA, ZESTAWY_STREF, ZABUDOWA_DOMYSLNA, GLEBOKIE_TN, PIERZEJE_TN, GLEBOKIE_HANDLU_TN, PIERZEJE_HANDLU_TN, BLOKI_HANDLU_TN, GLEBOKIE_PRZEMYSLU_TN, GLEBOKIE_BIUR_TN, rezydencjaNaDzialke, RONDA_BUDOWY, CYTADELA, SIATKA, polSzerokosci } from '../src/game/cityBuilder/katalogBudowy.js';
import { utworzGrunt } from './budowa-miasta/grunt3D.js';
import { utworzBudynki } from './budowa-miasta/budynki3D.js';
import { utworzNakladki } from './budowa-miasta/nakladki3D.js';
import { utworzKomorki } from './budowa-miasta/komorki3D.js';
import { utworzCytadele } from './budowa-miasta/cytadela3D.js';
import { SWIATLO_MIASTA } from './budowa-miasta/otoczenieMiasta.js';
import { utworzMosty } from './budowa-miasta/mosty3D.js';
import { POZIOMY, zPoziomu, poziomZ, widokGruntu, widokNaWysokosci, drogiPodPromieniem, maPoziomy, zLamanej, rodzajeKrawedzi, nachylenieKlasy, zW } from '../src/game/cityBuilder/poziomyDrog.js';
import { dlugoscKikuta } from '../src/game/cityBuilder/grafBudowy.js';
import { KAMERA3D, ZBOCZE_DACHU, utworzKamere3D, utworzNiebo, utworzDalekiGrunt, utworzWysokosci } from './budowa-miasta/kamera3D.js';
import { utworzPowietrze } from './budowa-miasta/powietrze3D.js';
import { ustawPokrycie } from '../src/3d/miasto/gruntMiasta3D.js';
import {
  WZROST, utworzWzrost, zastosujZmiany, krok as krokWzrostu, budynkiPoziomu, budynkiPoBudowli, poziomDocelowy, drukBudynku, opisDruku, liczbyWzrostu, wczytajWzrost, poprzedniaStrefa,
  rusztowaniaWzrostu, placeWzrostu, muryWzrostu, ustawWysokoscWzrostu, ustawObrysyDruku, uzgodnijStrefy
} from '../src/game/cityBuilder/wzrostBudowy.js';
import { ramkaStrefy } from '../src/game/cityBuilder/miastoBudowy.js';
import { BUDOWLE, RODZAJE_BUDOWLI, MODELE_BUDOWLI, dopasujBudowle, problemBudowli, rogiBudowli, budowlaPod, naSwiat } from '../src/game/cityBuilder/budowleBudowy.js';
import { utworzDrukarki } from './budowa-miasta/drukarki3D.js';
import { utworzCiagStrony } from './budowa-miasta/ciagStrony.js';
import { utworzDuchaDrog } from './budowa-miasta/duchDrogi3D.js';
import { utworzCokoly } from './budowa-miasta/cokoly3D.js';
import { utworzRuchUlic } from './budowa-miasta/ruchUlic3D.js';
import { utworzRobotyBudowli } from './budowa-miasta/robotyBudowli.js';
import { polaczZestawy, utworzPojazdy, wczytajModele } from './pojazdy-miasta/pojazdy3D.js';
import { utworzPieszych3D, wczytajPostacie } from './budowa-miasta/piesi3D.js';
import { utworzAgentow, krokAgentow } from '../src/game/cityBuilder/agenciMiasta.js';
import { opisAgenta } from '../src/game/cityBuilder/agenciOpis.js';
import { drogiOsiedla, siecOsiedla, wersjaDrog } from '../src/game/cityBuilder/drogiOsiedli.js';
import { pozaSchodami, siatkaStrefy } from '../src/game/cityBuilder/osiedleSiatka.js';
import { podlogaBudynku, schodyDomow } from '../src/game/cityBuilder/podlogaBudynku.js';
import { muryDzialki } from '../src/game/cityBuilder/muryDzialek.js';
import { utworzOgienMiasta } from './budowa-miasta/ogienMiasta.js';
import { wczytajOgien } from './budowa-miasta/ogienObraz.js';
import { krokiTarasow } from '../src/game/cityBuilder/tarasyOsiedla.js';
import { odlKsztaltu } from '../src/game/cityPlan/ksztalty.js';
import { utworzWartosc3D } from './budowa-miasta/wartosc3D.js';
import { utworzPolaczenia3D } from './budowa-miasta/polaczenia3D.js';
import { utworzSiec3D } from './budowa-miasta/siec3D.js';
import { NIEBA, NIEBO_DOMYSLNE } from '../src/game/cityBuilder/nieboNocy.js';
import { widokSieci } from '../src/game/cityBuilder/widokSieci.js';
import { POLACZENIA, dlugoscPolaczenia, dopasujKoniec, kosztPolaczenia, polaczeniePod, problemPolaczenia } from '../src/game/cityBuilder/polaczeniaBudowy.js';
import { dlugosciTrasy, geometriaTrasy, nitkaTrasy, punktTrasy } from '../src/game/cityBuilder/trasaPolaczen.js';
import { MODELE_SIECI, modeleTrasy, scenaSieci, stykiTrasy } from '../src/game/cityBuilder/modeleSieci.js';
import { nadLasem } from './budowa-miasta/nadLasem.js';
import { mostyNadWoda, wysokoscDzialki } from '../src/game/cityBuilder/terenBudowy.js';
import { bezTuneli } from '../src/game/cityBuilder/tunelePlanety.js';
import { terenTrasy, trasaPrzezWzgorze } from '../src/game/cityBuilder/miastoBudowy.js';
import { BUDOWA_DROG, frontZadania, utworzBudoweDrog, dodajZadanie, zmienZadanie, usunZadanie, krokBudowyDrog, tPolozenia, liczbyBudowyDrog, drogaNaLamanej, dopasujZadanie, stanObrazuDrog, zadanieRonda, skosyKoncow } from '../src/game/cityBuilder/budowaDrog.js';
import { utworzSiatkiBudowy } from '../src/game/cityBuilder/siatkiBudowyDrog.js';
import { skladowePoziomow, obrazSkladowej } from '../src/game/cityBuilder/obrazPoziomow.js';
import { ustawCzasWzrostuTn } from './budowa-miasta/materialTn.js';
import { drukLinia } from '../src/game/cityBuilder/glowicaDruku.js';
import { ustawSlonceSzkla } from './budowa-miasta/szkloMiasta.js';
import { FAKTURA_U, przygotujFakture } from './budowa-miasta/fakturaTn.js';
import { utworzStadiony } from './budowa-miasta/stadionTn.js';
import { krokZegara, napisGodziny, utworzZegar, wczytajZegar, zapiszZegar } from '../src/game/cityBuilder/zegarMiasta.js';
import { danePozarow, opisPozaru, pilnyPozar, ustawPozary } from '../src/game/cityBuilder/pozaryPanel.js';
import { obrzezaBudowli } from '../src/game/cityBuilder/obrzezaBudowli.js';
import { stanStadionu } from '../src/game/cityBuilder/rozrywkaImprezy.js';
import { stanMiejsca } from '../src/game/cityBuilder/rozrywkaMiasta.js';
import { DRUK_BUDOWLI, RUCH_TN, fazaRuchuTn, krokRuchuTn, ustawSlonceRuchuTn } from './budowa-miasta/ruchTn.js';
/**
 * STOPNIOWY WZROST ZABUDOWY (etap P1, 2026-12-09; przyciski „Czas: pauza / 1× / 3×” i „Wzrost: stopniowy / od razu (dawne)”,
 * logika `wzrostBudowy.js`, obraz `budowa-miasta/drukarki3D.js`): nowa strefa zaczyna od placów budowy na działkach układu
 * poziomu 1 (klasa drogi — sufit), drukarki z doków cytadeli drukują budynki działka po działce (materiał tn-1 w wariancie
 * „druk” — linia druku, świeży materiał, cień rośnie z budynkiem; dawne zestawy pojawiają się po wydrukowaniu). Stan wzrostu
 * w stanie miasta (`stan.wzrost` — zapis wersji 6). „Od razu (dawne)” — ścieżka sprzed wzrostu: zabudowa poziomu drogi od
 * razu, bez drukarek i placów (strefy przelewają się przy przełączeniu; gotowe strefy wyglądają w obu trybach tak samo).
 * Hak: `czas({ predkosc })`, `przewin(s)`, `wzrost('stopniowy' | 'odrazu')`, `stats().wzrost`.
 */
const WZ_CIEN_S = 0.2;        // co tyle s ściany mapa cienia od nowa, gdy coś się drukuje (cień rośnie z budynkiem)
/**
 * LAS I WYPEŁNIENIA (2026-12-09; przycisk „Las i wypełnienia: tak / bez (dawne)”, `?las=0` — dawny wygląd bit w bit: ten
 * sam kod co przed lasem): wolna ziemia wokół miasta porośnięta lasem gatunków (`dema/budynki-miasta/lasy3D.js`, mapa
 * z wymiennej funkcji pokrycia terenu — `src/game/cityBuilder/lasBudowy.js`), las wypierany przez drogi, strefy, mosty
 * i wykopy tuneli (maska zabudowy; cofnięcie przywraca), w strefach mieszkaniowych, handlowych i biurowych wypełnienia
 * jak w mieście złożonym (nawierzchnie, propy z Blendera, drzewa gatunków — `wypelnienia3D.js`). Las jest tylko obrazem.
 * Moduły lasu i propów wczytują się dynamicznie tylko przy włączonym lesie.
 */

const $ = (id) => document.getElementById(id);
const P = new URLSearchParams(location.search);
const LAS_ON = P.get('las') !== '0';
/**
 * DRZEWA Z KARTEK (domyślnie przy lesie, prośba użytkownika 2026-12-12 „wgraj do dema nowe drzewa - różnokolorowe”;
 * `budynki-miasta/drzewaLiscie3D.js`): drzewa lasu i stref (dąb, buk, brzoza, topola, świerk, sosna) rysują się jako buki
 * z kartek z teksturą liści (z bliska kartki, z daleka obrazki); liściaste w barwach palety koron
 * (`src/3d/miasto/barwyKoron.js` — także barwa koron z daleka na gruncie), świerki i sosny — w stałej zieleni boru. Suche,
 * krzewy, podszyt i runo — dawne modele `lasy3D`. Moja decyzja (nie użytkownika): iglaste też z kartek — dawne bryły LOD2
 * (stożki, kule na pniach) obok koron z teksturą wyglądały jak z innej gry. Przycisk „Drzewa: z kartek / dawne”
 * przeładowuje stronę z `?drzewa=dawne` — ścieżka kodu sprzed drzew z kartek (moduł się nie wczytuje, grunt bez barw).
 */
const DRZEWA_KARTKI = LAS_ON && P.get('drzewa') !== 'dawne';
/** Gatunki lasu rysowane drzewami z kartek. */
const GATUNKI_KARTEK = new Set(['dab', 'buk', 'brzoza', 'topola', 'swierk', 'sosna', 'krzew', 'podszyt']);
/**
 * START Z ORBITY (domyślny, 2026-12-10; `budowa-miasta/startZOrbity.js`): planeta z generatora na tym samym rendererze,
 * wybór miejsca, zejście i lądowanie cytadeli, budowa na terenie miejsca, powrót na orbitę ze śladem miasta. Przycisk
 * „Start: z orbity / od razu (dawne)” przeładowuje stronę z `?start=dawny` — dawny start na płaskim poligonie, ścieżka
 * kodu sprzed zmiany (moduły planety się nie wczytują, materiał gruntu bez owinięcia).
 */
const startZOrbity = () => P.get('start') !== 'dawny';
/**
 * CYTADELA Z MODELU (start z orbity, 2026-12-11; `budowa-miasta/cytadelaModel3D.js` — Iglica B z Blendera): statek
 * ląduje na cokole (fazy 6–8, `ladowanieModelu.js`), drukarki startują z doków modelu. Przycisk „Cytadela: model / dawna
 * bryła” przeładowuje stronę z `?cytadela=dawna` (dawna bryła i dawne lądowanie wieży). Dawny start — zawsze dawna bryła.
 */
const cytadelaZModelu = () => P.get('cytadela') !== 'dawna';
const ogranicz = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Odmiana „komórka” po liczbie (1 komórka, 2–4 komórki, 5 komórek, 22 komórki, 12 komórek). */
const komorekSlowo = (n) => (n === 1 ? 'komórka' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'komórki' : 'komórek');
const DEG = Math.PI / 180;
/** Zasięg terenu wokół cytadeli [m] (kawałki 1 km) i granice kamery. */
const R_TERENU = 6000;
const ZOOM = Object.freeze({ min: 0.16, max: 9, start: 0.75 });
const NOC_RAZEM = Object.freeze({ ksiezycBarwa: [0.55, 0.68, 1.0], ksiezycMoc: 0.5, wypelnienieMoc: 0.014, otoczenieMoc: 0.1, tlo: [0.006, 0.007, 0.009] });
const TLO_DNIA = [0.09, 0.092, 0.085];
/** Barwy podglądu (liniowo, krycie). */
/** Podgląd działki budowli osobnej: można stawiać / kolizja. */
const B_BUDOWLA = [0.3, 0.9, 0.45, 0.42], B_BUDOWLA_BLAD = [1.0, 0.3, 0.2, 0.42];
const B_DROGA = [0.35, 0.85, 1.0, 0.42], B_BLAD = [1.0, 0.3, 0.2, 0.45], B_ZNACZNIK = [1.0, 0.85, 0.4, 0.8], B_BULDOZER = [1.0, 0.25, 0.15, 0.4];
const B_SIATKA = [0.9, 0.95, 1.0, 0.7];
/** Prowadnica odstępu standardowego: w pobliżu, przyciągnięta. */
const B_PROWADNICA = [0.4, 0.95, 0.8, 0.4], B_PROWADNICA_TU = [0.45, 1.0, 0.85, 0.85];
/**
 * POZIOMY DRÓG (mosty i tunele) — skróty w jednej tabeli (zmiana klawisza = jedna linia): M / N — poziom drogi wyżej /
 * niżej (decyzja 2026-12-08: N zawsze obniża poziom, „dzień / noc” na P), Shift przy buldożerze i zmianie klasy — droga
 * niżej (pod mostem, tunel).
 */
const SKROTY_POZIOMU = Object.freeze({ wyzej: 'KeyM', nizej: 'KeyN', nizejWskaz: 'Shift', pora: 'KeyP' });
/** Obrys tunelu pod ziemią (przy narzędziach dróg). */
const B_TUNEL = [0.72, 0.6, 1.0, 0.6];
/** Duch drogi (`duchDrogi3D.js`): podgląd narzędzia, za stromo, droga zamówiona (czeka na drony / w budowie). */
const B_DUCH = [0.35, 0.85, 1.0, 0.55], B_DUCH_BLAD = [1.0, 0.3, 0.2, 0.6], B_DUCH_ZAMOWIONA = [0.55, 0.95, 1.0, 0.42];
/** Nakładki nocą: mnożniki [barwy, krycia] (siatka budowy, komórki stref, podgląd narzędzia) i czas przejścia pory [s]. */
const NAKLADKI_NOC = Object.freeze({ siatka: [0.22, 0.7], komorki: [0.22, 0.6], podglad: [0.55, 0.9], s: 0.4 });

const S = {
  narzedzie: 'droga', klasa: 'ulica', ksztalt: 'prosta', poziom: 0, nizej: false, promien: null, wskazana: null, rondo: 'kolo', strefa: 'mieszkaniowa', pora: 'dzien', siatka: true,
  wzrost: 'stopniowy', predkosc: 1, cienDruku: 0, ulepszenie: 'rusztowanie', drogi: 'drony', animacja: 'nowa', duchPodglad: [],
  klatki: 0, czekajacy: [], kolejka: [], klikPotem: null, bledy: [], uwagi: [], pipelineSync: 0, pipelineSyncNazwy: [], pominiete: 0, odsloniete: false, cienKlatki: 3,
  kursor: null, start: null, koniec: null, slad: null, zajety: false, pomiary: [], komunikat: '', blad: false, budowla: 'stacja-mediow'
};
const uwaga = (t) => { if (S.uwagi.length < 40 && !S.uwagi.includes(t)) S.uwagi.push(t); };
const hak = window.__budowa = { ready: false, error: null, stats() { return { bledy: S.bledy.slice() }; } };
export function zglos(t) {
  t = String(t);
  if (S.bledy.length < 40) S.bledy.push(t);
  if (!hak.ready && !hak.error) hak.error = t;
  const el = $('errors');
  if (el) el.style.display = 'block';
  if (el && el.textContent.length < 6000) el.textContent += `${t}\n`;
  console.error(t);
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
const kurtyna = (t) => { hak.postep = t; $('kurtyna-tekst').textContent = t; };
if (P.get('panel') === '0') document.body.classList.add('czysto');

/**
 * Strona budowy. Bez argumentu ma własny renderer i własny teren: start skrócony (`#skrocone`) i dawny poligon. `G` —
 * gospodarz z `budowa-miasta/naPlanecie.js`: miasto rusza w scenie lądowania, na prawdziwej planecie i wspólnym Core3D.
 * Wtedy niebo, grunt, las i mgła należą do planety, a pętlę klatek prowadzi strona lądowania (`hak.klatka`).
 */
export async function uruchomBudowe(G = null) {
  const START_ORBITA = !G && startZOrbity(), CYT_MODEL = START_ORBITA && cytadelaZModelu();
  /** Światło dobrane pod planetę (start z orbity i prawdziwa planeta), nie pod dawny poligon. */
  const SWIATLO_PLANETY = START_ORBITA || !!G;
  const KADR_STARTU = SWIATLO_PLANETY ? KAMERA3D : { ...KAMERA3D, d: 1150, celStartu: 300, elMin: 15 };
  if (!('gpu' in navigator)) { kurtyna('Demo wymaga przeglądarki z WebGPU.'); zglos('WebGPU niedostępne'); return; }
  const adapter = G ? null : await navigator.gpu.requestAdapter().catch(() => null);
  if (!G && !adapter) { kurtyna('Demo wymaga przeglądarki z WebGPU.'); zglos('Brak adaptera WebGPU'); return; }
  const T_START = performance.now();

  // — renderer (osłona rysunku z pipeline'em w budowie i licznik pipeline'ów tworzonych w klatce — ma być 0)
  const requiredLimits = {};
  if (!G) for (const k of ['maxBufferSize', 'maxStorageBufferBindingSize', 'maxInterStageShaderVariables']) if (Number.isFinite(adapter.limits[k])) requiredLimits[k] = adapter.limits[k];
  // ?gpuCzas=1 (pomiar narzędzi): znaczniki czasu GPU — stats().gpu (ms na klatkę, p50 / p95 z ostatnich 60)
  const GPU_CZAS = P.get('gpuCzas') === '1';
  const gpuR = new Float64Array(60);
  let gpuN = 0;
  const kompilacjeMiasta = [];
  let rozgrzewamPass = false;
  const renderer = G ? G.renderer : new THREE.WebGPURenderer({ antialias: false, alpha: false, requiredLimits, znacznikiCzasu: GPU_CZAS });
  const dpr = G ? renderer.getPixelRatio() : ogranicz(window.devicePixelRatio || 1, 0.5, 2);
  if (!G) {
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('root').appendChild(renderer.domElement);
  await renderer.init();
  if (renderer.backend.isWebGPUBackend !== true) { zglos('WebGPURenderer przełączył się na WebGL2'); return; }
  renderer.backend.device.addEventListener('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  {
    const be = renderer.backend, draw = be.draw;
    be.draw = function (ro, info) {
      const d = this.get(ro.pipeline);
      if (d.pipeline === undefined && d.error !== true) { S.pominiete++; return undefined; }
      return draw.call(this, ro, info);
    };
    const pu = be.pipelineUtils;
    if (pu && typeof pu.createRenderPipeline === 'function') {
      const orig = pu.createRenderPipeline;
      pu.createRenderPipeline = function (ro, obietnice) {
        // Warianty cienia i końcowy post ujawniają się dopiero przy renderze. Pod planetą
        // zleć je tą samą drogą async co compileAsync. Osłona draw wyżej pomija oczekujące.
        if (!obietnice && rozgrzewamPass) return orig.call(this, ro, kompilacjeMiasta);
        if (!obietnice && (S.odsloniete || S.planetaWidoczna)) { S.pipelineSync++; if (S.pipelineSyncNazwy.length < 60) S.pipelineSyncNazwy.push(`${ro?.material?.name} @ ${ro?.object?.name}`); }
        return orig.call(this, ro, obietnice);
      };
    }
  }
  }

  // — START Z ORBITY: planeta pierwsza (widać ją, zanim strona budowy się skompiluje — kurtyna znika), reszta strony
  //   buduje się pod nią; kontekst `ctx` dostaje obiekty strony po rozgrzewce (`ORB.miastoGotowe`)
  const MOD_ORB = START_ORBITA ? await Promise.all([import('./budowa-miasta/startZOrbity.js'), import('./budowa-miasta/terenMiejsca3D.js'), import('./budowa-miasta/ladowanie3D.js')]) : null;
  const ctxOrb = START_ORBITA ? { renderer, dpr, kurtyna, zglos, uwaga, pomiarGPU,
    ladowisko: odczytajLadowisko(location.hash), padla: (e, gdzie) => orbitaPadla(e, gdzie) } : null;
  let ORB = null, TM = null, LAD = null, CM = null, HAM = null, ATM = null, FALA = null;
  /**
   * BŁĄD W STARCIE Z ORBITY: niesprawdzona ścieżka domyślna nie wywraca strony — przebieg się zamyka (warstwy DOM orbity,
   * worker, pętla planety), strona idzie DAWNYM STARTEM (płaski poligon, łąka, cytadela na cokole, kamera w granicach);
   * jedna linia w pasku (bez nakładki błędów), szczegóły w konsoli. Przed odsłonięciem strony wraca kurtyna — rozgrzewka
   * miasta kończy się jak dawniej.
   */
  function orbitaPadla(e, gdzie) {
    console.error(`[start z orbity] ${gdzie}:`, e);
    if (S.orbitaBlad) return;
    S.orbitaBlad = `Start z orbity nie zadziałał (${gdzie}: ${e?.message || e}) — budowa na płaskim terenie, jak w dawnym starcie.`;
    const o = ORB;
    ORB = null;
    S.planetaWidoczna = false;
    S.kameraLotu = false;
    try { o?.zamknij(); } catch (e2) { console.error('[start z orbity] zamknięcie:', e2); }
    // (także gdy przebieg padł w trakcie tworzenia — warstwy DOM orbity już stały, kontrolera jeszcze nie było)
    document.body.classList.remove('tryb-orbita', 'tryb-lot');
    for (const id of ['orbita-wejscie', 'orbita-miejsca', 'orbita-mgielka', 'orbita-stan', 'orbita-panel']) document.getElementById(id)?.remove();
    try { TM?.wlacz(false); TM?.ukryjPoczatki(0, 0, 0, false); LAD?.zakoncz(); } catch (e2) { console.error('[start z orbity] teren / lądowanie:', e2); }
    if (!S.odsloniete) { $('kurtyna').classList.remove('gotowe'); kurtyna('budowa miasta (dawny start)…'); return; }
    try {
      drk.grupa.visible = S.wzrost === 'stopniowy';
      if (S.narzedzie === 'widok') ustawNarzedzie('droga', { klasa: 'ulica', ksztalt: 'prosta' });
      ustawKamere();
      pokazStan(S.orbitaBlad, true);
    } catch (e2) { console.error('[start z orbity] powrót strony:', e2); }
  }
  /** Wywołanie przebiegu z osłoną (wyjątek → `orbitaPadla`). */
  const zOrbity = (fn, gdzie) => { if (!ORB) return undefined; try { return fn(ORB); } catch (e) { orbitaPadla(e, gdzie); return undefined; } };

  // — scena dema statków (jak strona złożona miasta): słońce z cieniem, wypełnienie, otoczenie PMREM — przed kompilacją
  const opcjeSceny = { mapaCienia: 8192, nastawy: SWIATLO_PLANETY ? SWIATLO_MIASTA : undefined };
  const scenaApi = G ? G.scenaApi(opcjeSceny) : utworzScene(opcjeSceny);
  scenaApi.ustawDpr(dpr);
  if (!G && !scenaApi.zbudujOtoczenie(renderer)) for (const u of scenaApi.stan.uwagi) uwaga(u);
  // u gospodarza światła są opisem: Słońce planety przestawia `G.klatka`, a miasto wisi w grupie jego sceny
  const scena = G ? G.grupa : scenaApi.scena, slonce = scenaApi.slonce;
  const uTlo = uniform(new THREE.Color().setRGB(...TLO_DNIA));
  // SWOBODNA KAMERA 3D (`kamera3D.js`): tło i mgła — węzły budowane raz; kamera gry ma tło `uTlo` wprost i mgłę × 0
  const niebo = utworzNiebo({ uTlo, kierunekSlonca: scenaApi.kierunek, zPogoda: START_ORBITA });
  if (niebo.pogoda) slonce.shadow.filterNode = niebo.pogoda.filtr;
  scena.backgroundNode = niebo.backgroundNode;
  scena.fogNode = niebo.fogNode;
  const dzien ={ slonceBarwa: slonce.color.clone(), slonceMoc: slonce.intensity, wypelnienieMoc: scenaApi.wypelnienie.intensity, otoczenieMoc: scena.environmentIntensity };
  // start z orbity: planeta PO otoczeniu PMREM sceny miasta (jego pipeline'y powstają synchronicznie — pod kurtyną, nie pod
  // widoczną planetą); pierwsze klatki planety też pod kurtyną (`utworzStartZOrbity`)
  if (MOD_ORB) {
    try {
      ORB = await MOD_ORB[0].utworzStartZOrbity(ctxOrb);
      if (ORB && !ctxOrb.ladowisko) { S.planetaWidoczna = true; $('kurtyna').classList.add('gotowe'); }
    } catch (e) { orbitaPadla(e, 'planeta'); }
  }

  // — miasto (logika) i grunt startowy: teren ±R_TERENU, cytadela
  kurtyna('cytadela i teren…');
  // styl zabudowy od startu z domyślnego zestawu (mieszkaniowa: „Terra Nova — nowe” — rząd frontowy, elementy głębokie, szeregowce)
  let miasto = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA, teren: G?.teren, osiedla: true });
  // BUDŻET (pasek budowy, etap 2): drogi kosztują — `polecenie()` pobiera przyrost wartości sieci dróg, „cofnij” zwraca
  // całość, czas gry (× prędkość) co miesiąc dopisuje bilans; księga ma tyle wpisów co `miasto.historia`
  let budzet = utworzBudzet();
  // GOSPODARKA (`gospodarkaBudowy.js`): mieszkańcy, praca, prąd, woda, zadowolenie i renoma; decyduje, kiedy strefa rośnie
  let gosp = utworzGospodarke();
  let zegar = utworzZegar();                       // jedna godzina dla nieba, prądu, imprez i ruchu
  /** Stadiony: scena, tłum i dach z rozgrywki (`stadionTn.js`); po druku budowli dach się zamyka. */
  const energiaMagazynu = (id) => naladowanie(gosp, id);
  const stadiony = utworzStadiony({ stan: (id) => stanStadionu(gosp, id), ustaw: (id, st) => budynki.ustawStan(id, st), wBudowie: (id) => drukBudowli.has(id) });
  const zdarzeniaGospodarki = [];
  const kr = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  // stopniowy wzrost (domyślnie): stan wzrostu w stanie miasta (zapis) — drukarki w dokach cytadeli
  // (model cytadeli: drukarki w dokach modelu — `doki` w stanie wzrostu; dawne zapisy bez doków — dawne miejsca)
  const nowyWzrost = () => {
    const W = utworzWzrost({ cytadela: miasto.stan.cytadela, ziarno: miasto.stan.ziarno, ...(CM ? { doki: CM.dysze.doki } : {}) });
    W.oslona = S.ulepszenie !== 'rozbiorka';
    if (S.animacja === 'dawna') W.styl = 'dawny';
    return W;
  };
  if (S.wzrost === 'stopniowy') miasto.stan.wzrost = nowyWzrost();
  // wysokość terenu pod domami: funkcja strony (na planecie), nie trafia do zapisu
  const wzrostW = () => (S.wzrost === 'stopniowy' ? ustawObrysyDruku(ustawWysokoscWzrostu(miasto.stan.wzrost || null, G ? G.wysokosc : null), budynki ? budynki.obrysDruku : null) : null);
  // las: materiał gruntu z mapą pokrycia (ściółka pod lasem z bliska, barwa koron z daleka) — tylko przy włączonym lesie
  // (drzewa z kartek: korony liściaste z daleka w barwach palety drzew — `barwyKoron`)
  const teksturyUlicy = await wczytajUlice(renderer).catch((e) => { uwaga(`tekstury ulicy: ${e.message}`); return null; });
  const { material: matGruntu, U: UG } = utworzMaterialGruntu({ rodzaje: RODZAJE, pozycja: G?.pozycja, ulica: teksturyUlicy, ...(LAS_ON && !G ? { pokrycie: true, ...(DRZEWA_KARTKI ? { barwyKoron: true } : {}) } : {}) });
  // start z orbity: teren miejsca planety na rodzaju `teren` (owinięcie grafu przed kompilacją; do lądowania — łąka strony)
  if (ORB) { try { TM = MOD_ORB[1].utworzTerenMiejsca({ material: matGruntu, UG, rodzaje: RODZAJE, niebo }); } catch (e) { orbitaPadla(e, 'teren miejsca'); } }
  // MIASTO NA ZBOCZU: na planecie wszystko stoi na wysokości miasta `wys` (`wysokoscMiasta.js`), na płaskiej stronie na zerze
  const wys = G ? G.wysokosc : () => 0;
  const grunt = utworzGrunt({ material: matGruntu, wysokosc: G ? wys : null });
  scena.add(grunt.grupa);
  if (TM) scena.add(TM.trawa.mesh);
  const mosty = utworzMosty({ grunt, R: R_TERENU, teren: () => miasto.teren, wysokosc: G ? wys : null });
  const wszystkieKawalki = kawalkiRamki({ x0: -R_TERENU, y0: -R_TERENU, x1: R_TERENU - 1, y1: R_TERENU - 1 });
  const tG0 = performance.now();
  {
    const okno = { x0: -R_TERENU, y0: -R_TERENU, x1: R_TERENU, y1: R_TERENU };
    const przejscia = przejsciaStanu(miasto.stan), ronda = rondaStanu(miasto.stan);
    const dane = terenJakoLaka(gruntMiasta(planGruntu(miasto, { R: R_TERENU, przejscia, ronda }), { okno, bezTerenu: !!G }));
    grunt.ustawDrogi([...dane.kawalki, ...dodatkiDrog(miasto.stan, { okno, przejscia, ronda }).kawalki], wszystkieKawalki);
    grunt.przebuduj(wszystkieKawalki);
  }
  const tGruntuStart = performance.now() - tG0;
  // daleki grunt trybu 3D: rama do 60 km na materiale gruntu, atrybuty łąki z narożnego kawałka terenu (bez dróg)
  const dalekiGrunt = G ? { visible: false } : (() => {
    const g = grunt.siatki.get(`grunt|${-R_TERENU / KAWALEK},${-R_TERENU / KAWALEK}`)?.geometry;
    const wzor = g ? { pow: Array.from(g.getAttribute('pow').array.slice(0, 4)), noc: Array.from(g.getAttribute('noc').array.slice(0, 4)) } : { pow: [0, 0, 0, 0], noc: [0, 0, 0, 0] };
    const m = utworzDalekiGrunt({ material: matGruntu, R: R_TERENU, wzor });
    scena.add(m);
    return m;
  })();

  // — budynki (modele katalogu city buildera) i cytadela
  kurtyna('budynki…');
  const mat = utworzMaterialy({ partia: true, podnies: !!G });
  if (SWIATLO_PLANETY) mat.U.nieboMiasta = niebo.U;
  if (G) mat.U.widokNieba = G.swiatloMiasta.odbiorcy.miasto.niebo;
  mat.U.szkloMiasta = { niebo: niebo.U, ...G?.szklo };   // co odbijają okna i w czym stoją szyby (`szkloMiasta.js`)
  mat.U.uBrud.value = 1;
  if (G) mat.U.uOkna = uniform(0);   // na planecie okna zapalają się po kolei (`zapalanie.tsl.js`); przed pierwszym materiałem
  let budynki = null, ogien = null;
  const slonceOgnia = new THREE.Vector3(), MGLA_OGNIA = [0.42, 0.55, 0.74, 2.6e-5];      // powietrze między okiem a ogniem: barwa i gęstość na metr
  try {
    // poziom „z bliska” (`bliska3D.js`): element z modelem „z bliska” przełącza się zoomem; tylko pomiar: `?albedoBliska=bc1`
    // — A/B formatu albedo (BC1 zamiast BC7), `?bliska=0` — bez modeli z bliska (start jak przed próbą)
    const tB0 = performance.now();
    przygotujFakture(renderer).catch((e) => uwaga(e.message));      // tablica faktur liczy się w tle, materiał czeka na nią z obojętną
    // zestawy obrazu stref (`ZESTAWY_STREF`: mieszkaniowa — Terra Nova / megamiasto, przycisk „Mieszkaniowa”); typ strefy budynku z pamięci miasta;
    // tylko pomiar: `?zestawy=0` — bez zestawów (start jak przed Terra Novą)
    const bezBliska = P.get('bliska') === '0';
    const zestawy = P.get('zestawy') === '0' ? {} : Object.fromEntries(Object.entries(ZESTAWY_STREF).map(([t, zt]) => [t, Object.fromEntries(Object.entries(zt).map(([k, z]) => [k, bezBliska ? { ...z, bliska: null } : z]))]));
    budynki = await utworzBudynki({ mat, renderer, katalog: KATALOG_BUDOWY, bliska: bezBliska ? {} : MODELE_Z_BLISKA, opcjeBliska: { albedo: P.get('albedoBliska') === 'bc1' ? 'bc1' : 'bc7' },
      zestawy, typStrefy: (b) => strefaMiasta(miasto, b.strefa)?.strefa?.typ ?? null, uwaga, kurtyna, druk: true, szklo: true, poZapisie: G?.swiatloMiasta.partia, wysokosc: G ? wys : null,
      // bryły zastępcze elementów bez modelu (głębokie i szeregowce Terra Novy — `terranova-nowe`, do czasu budowli z generatora)
      zastepcze: [...Object.values(GLEBOKIE_TN), ...PIERZEJE_TN.map((e) => ({ ...e, typ: e.klasa.startsWith('g') ? 'pg' : 'sz' })),
        // handel Terra Novy (umowa § 9c) do czasu budowli z generatora: bloki handlowe, sklepiki, pawilony, supermarket, galeria, wieża, centrum
        ...BLOKI_HANDLU_TN, ...PIERZEJE_HANDLU_TN.map((e) => ({ ...e, typ: 'hs' })), ...Object.values(GLEBOKIE_HANDLU_TN),
        // fabryki Terra Novy (umowa § 10) do czasu wczytania budowli w tle: plac, hala, komin
        ...Object.values(GLEBOKIE_PRZEMYSLU_TN),
        // biura Terra Novy: także gdy strefa ma jeszcze ich klocki, a wybrany jest już dawny zestaw z neonami
        ...Object.values(GLEBOKIE_BIUR_TN)] });
    S.budynkiMs = performance.now() - tB0;
    scena.add(budynki.grupa);
    // Pożary budynków: płomienie z okien i dachów, iskry, dym i osmalenie. Co i jak mocno się pali, mówi gospodarka (`gosp.pozary`).
    if (G) {
      const zapis = await wczytajOgien().catch((e) => { uwaga(`ogień: ${e?.message || e}`); return null; });
      if (zapis) { ogien = utworzOgienMiasta({ atlasy: zapis, partie: budynki.partie, podloga: (b, P) => (P.podnies || 0) + podlogaBudynku(b, wys), osmal: budynki.ustawPozar, wysokosc: wys }); scena.add(ogien.grupa); hak.ogien = ogien; }
    }
    // BUDOWLE OSOBNE (usługi i media, `budowleBudowy.js`): modele `tn-bo-*` z paczki modelarza (`tn2/spis-osobne.json`) —
    // ten sam materiał tn-1 i układ atrybutów co fabryki (nowe partie bez nowego pipeline'u)
    try { kurtyna('budowle osobne…'); S.budowleModele = await budynki.dolozBudowleTn([...MODELE_BUDOWLI]); }
    catch (e) { uwaga(`budowle osobne: ${e?.message || e}`); S.budowleModele = []; }
    if (S.budowleModele.length < MODELE_BUDOWLI.length) uwaga(`budowle osobne: wczytane ${S.budowleModele.length} z ${MODELE_BUDOWLI.length} modeli (brak plików w tn2/)`);
  } catch (e) { zglos(`Budynki: ${e?.stack || e}`); }
  /** Szerokości portali cokołu z klas początków dróg (pas początku + 6 m). */
  const szerBram = () => {
    const out = {};
    for (const k of miasto.stan.krawedzie) if (k.brama) out[k.brama] = Math.max(out[k.brama] || 0, 2 * polSzerokosci(k.klasa) + 6);
    return out;
  };
  const cyt = utworzCytadele({ U: mat.U, c: miasto.stan.cytadela, wysokosc: CYTADELA.wysokosc, szer: szerBram() });
  scena.add(cyt.mesh);
  // drukarki z cytadeli, wiązki druku i place budowy (stopniowy wzrost)
  /** Latarnie ulic jako [[x, y], …], z ostatniego ułożenia. */
  let slupyZ = null, slupyL = [];
  function slupyUlic() { const l = L?.propyStref.get('latarnie-ulic') ?? null; if (l !== slupyZ) { slupyZ = l; slupyL = (l || []).map((p) => [p.x, p.y]); } return slupyL; }
  // CIĄG BUDOWY jednego domu (druk, kontener, drony, próba prądu): przełącznik „Budowa domów” w panelu Wygląd, czeka na ocenę użytkownika
  const ciagB = budynki ? utworzCiagStrony({ U: mat.U, budynki, pojazdy: () => pojazdy, siec: () => agenci?.S, ruch: () => (agenci?.zamkniete ? agenci : null), slupy: slupyUlic, wzrost: () => wzrostW(), wysokosc: wys, srodek: () => [widok.x, widok.y], uwaga,
    ludzie: (id) => { const b = gosp?.B[gosp.mapa.get(id)]; return b && b.m > 0 && !b.plac ? b.mieszka / b.m : null; } }) : null;
  if (ciagB) scena.add(ciagB.grupa);
  const drk = utworzDrukarki({ U: mat.U, n: WZROST.drukarki, cytadela: miasto.stan.cytadela, wysokosc: wys });
  scena.add(drk.grupa);
  // start z orbity: lądowanie cytadeli (płomień silników, pył; wieża opada na cokół)
  if (ORB) { try { LAD = MOD_ORB[2].utworzLadowanie({ c: miasto.stan.cytadela, wieza: cyt.wieza, hCokolu: CYTADELA.wysokosc }); scena.add(LAD.grupa); } catch (e) { orbitaPadla(e, 'lądowanie'); } }
  // model cytadeli (statek): zamiast dawnej bryły; silniki hamujące i pył lądowania; doki drukarek z modelu
  if (ORB && CYT_MODEL) {
    try {
      kurtyna('model cytadeli…');
      // (wejście w atmosferę — `atmosfera3D.js` — odłożone decyzją użytkownika 2026-12-11; strona go nie ładuje)
      const [MC, MH, MF, { scalKadlub }] = await Promise.all([import('./budowa-miasta/cytadelaModel3D.js'), import('./budowa-miasta/hamowanie3D.js'),
        import('./budowa-miasta/falaUderzeniowa.js'), import('./ladowanie-cytadeli/scalKadlub.js')]);
      CM = await MC.utworzCytadeleModel({ c: miasto.stan.cytadela, uNoc: mat.U.uNoc });
      scalKadlub(CM);
      HAM = MH.utworzHamowanie({ dysze: CM.dysze, c: miasto.stan.cytadela });
      // fala uderzeniowa przyziemienia (refrakcja w poście)
      FALA = MF.utworzFale();
      CM.grupa.add(HAM.statek);
      scena.add(CM.grupa, HAM.ziemia);
      cyt.mesh.visible = false;
      const dokiDawne = drk.grupa.getObjectByName('budowa: doki drukarek');
      if (dokiDawne) dokiDawne.visible = false;
      if (S.wzrost === 'stopniowy' && !miasto.stan.strefy.length) miasto.stan.wzrost = nowyWzrost();
    } catch (e) { uwaga(`model cytadeli: ${e?.message || e}`); console.error('[model cytadeli]', e); if (CM) scena.remove(CM.grupa); CM = null; HAM = null; ATM = null; FALA = null; cyt.mesh.visible = true; }
  }
  // na planecie cytadela stoi od lądowania — miasto bierze jej doki i bramy
  if (G) {
    CM = G.model;
    G.swiatloMiasta.bryla('cytadela', miasto.stan.cytadela.x, miasto.stan.cytadela.y, 62, 250);      // Iglica zasłania niebo i światło sąsiadów
    cyt.mesh.visible = false;
    const dokiDawne = drk.grupa.getObjectByName('budowa: doki drukarek');
    if (dokiDawne) dokiDawne.visible = false;
    if (S.wzrost === 'stopniowy') miasto.stan.wzrost = nowyWzrost();
  }
  // cokoły budynków, które stoją na pochyłej ulicy
  const cokoly = G ? utworzCokoly({ U: mat.U }) : null;
  if (cokoly) scena.add(cokoly.grupa);
  const nakl = utworzNakladki({ wysokosc: G ? wys : null });
  scena.add(nakl.grupa);
  // AGENCI (`agenciMiasta.js`): mieszkańcy jeżdżą do pracy po prawdziwych pasach. Obraz bierze ich z bufora (`ruchUlic3D.js`)
  const nowiAgenci = () => utworzAgentow({ czas: gosp.czas, siecOsiedla: siecStrefy, podloga: (b) => podlogaBudynku(b, wys) + (budynki?.partie.get(GLEBOKIE_PRZEMYSLU_TN[b.klocek]?.modele[b.wariant])?.podnies || 0), wysokosc: G ? (x, y) => (miasto.teren ? miasto.teren.baza(x, y) : 0) : null, dach: (b) => wys(b.x, b.y) + ((budynki && budynki.wysokosc(b)) || 24),
    // płyty stacji aut latających leżą na wysokości budowli, nie gołego terenu
    ladowiska: (b, plyty) => { const o = (miasto.stan.budowle || []).find((q) => q.id === b.id)?.obrot || 0, c = Math.cos(o), s = Math.sin(o), z = wys(b.x, b.y); return plyty.map(([x, y, h]) => [b.x + x * c - y * s, b.y + x * s + y * c, z + h]); } });
  let agenci = nowiAgenci(), pojazdy = null, ruchUlic = null, wBudowlach = null;
  try {
    kurtyna('pojazdy…');
    pojazdy = utworzPojazdy({ modele: polaczZestawy(...await Promise.all([wczytajModele(), wczytajModele(undefined, 'roboty')])), pojemnosc: 5000 });
    scena.add(pojazdy.grupa);
    ruchUlic = utworzRuchUlic({ poj: pojazdy, wysokosc: wys });
    // roboty na półkach, przy stanowiskach i w windach: miejsca niesie model budowli (`roboty` w jego JSON-ie)
    if (budynki) wBudowlach = utworzRobotyBudowli({ poj: pojazdy, partie: budynki.partie });
  } catch (e) { uwaga(`pojazdy: ${e?.message || e}`); }
  // PIESI (`piesi3D.js`): agenci klasy „pieszy” z tego samego bufora
  let piesi = null;
  try {
    piesi = utworzPieszych3D({ postacie: await wczytajPostacie(), wysokosc: wys });
    scena.add(piesi.grupa);
  } catch (e) { uwaga(`piesi: ${e?.message || e}`); }
  // DUCH DROGI (podgląd narzędzia na prawdziwej wysokości, drogi zamówione) i BUDOWA DRÓG DRONAMI (2026-12-11)
  const duch = utworzDuchaDrog({ U: mat.U, materialGruntu: matGruntu, wysokosc: G ? wys : null });
  scena.add(duch.grupa);
  const nowaBudowaDrog = () => utworzBudoweDrog({ cytadela: miasto.stan.cytadela, wysokosc: G ? wys : null, styl: S.animacja === 'dawna' ? 'dawny' : 'nowy' });
  let BD = nowaBudowaDrog();
  /** Mosty i tunele planu `stan` w oknie (siatka drogi w budowie); składowa liczy się raz na podpis. */
  const pamiecMostow = new Map();
  function kawalkiMostow(stan, o) {
    const out = [];
    // na planecie tunel rysuje osobny moduł z prawdziwego gruntu (`G.tunele`), gotowy na końcu zadania
    if (G) stan = bezTuneli(stan);
    for (const s of skladowePoziomow(stan)) {
      let k = pamiecMostow.get(s.podpis);
      if (!k) {
        k = obrazSkladowej(stan, s, { R: R_TERENU, teren: miasto.teren || null, wysokosc: G ? wys : null }).kawalki;
        if (miasto.teren) for (const q of k) q.bezwzgledne = true;
        if (pamiecMostow.size > 24) pamiecMostow.delete(pamiecMostow.keys().next().value);
        pamiecMostow.set(s.podpis, k);
      }
      out.push(...k);
    }
    return out;
  }
  /** Siatki dróg w budowie: grunt planu z drogą minus bez niej — te same kawałki, które potem rysuje grunt. */
  const siatkiDrog = utworzSiatkiBudowy({
    wysokosc: G ? wys : null,
    kawalki: (stan, okno) => {
      const sG = widokGruntu(stan), przejscia = przejsciaStanu(sG), ronda = rondaStanu(sG);
      return [...gruntMiasta(planGruntu(miasto, { R: R_TERENU, okno, przejscia, ronda, stan: sG }), { okno, bezTerenu: true }).kawalki, ...dodatkiDrog(sG, { okno, przejscia, ronda }).kawalki, ...kawalkiMostow(stan, okno)];
    }
  });
  /** Zadania budowy dróg po stronie strony: id → { kr: Set(indeksów krawędzi planu), p (oś 3D), pol }. */
  const zadaniaDrog = new Map();
  // komórki zabudowy przy drogach (widoczne przy narzędziach drogi, ronda i stref)
  const kom3D = utworzKomorki({ wysokosc: G ? wys : null });
  scena.add(kom3D.grupa);
  const wszystkieKomorki = () => { kom3D.wyczysc(); for (const S of miasto.komorki.strony) kom3D.dodajStrone(S.obraz, S); };
  wszystkieKomorki();
  // siatka budowy (widoczna przy narzędziach drogi i ronda; przy rozgrzewce — też, żeby materiał się skompilował)
  const siatka3D = utworzSiatke({ R: R_TERENU, pozycja: G?.pozycja, grunt: G ? (x, y) => Math.max(wys(x, y), miasto.teren ? miasto.teren.wysokoscMiasta.grunt(x, y) : 0) : null, las: (x, y) => (G?.odZabudowy ? ogranicz(G.odZabudowy(x, y) / 8, 0, 1) : 1) });
  if (G) { for (const m of [siatka3D.mesh.material, kom3D.material]) nadLasem(m, attribute('las', 'float')); nadLasem(nakl.material); }
  siatka3D.ustaw(miasto.stan.siatka, SIATKA.gruba);
  scena.add(siatka3D.mesh);
  // swobodna kamera 3D: nakładki gasną z odległością (kamera gry: × 1 — bez zmian)
  // mapa wartości miejsca (włącza ją panel ludności)
  const gruntNakladek = (x, y) => Math.max(wys(x, y), miasto.teren ? miasto.teren.wysokoscMiasta.grunt(x, y) : 0);
  const wartosc3D = utworzWartosc3D({ wysokosc: gruntNakladek, las: G ? (x, y) => (G.odZabudowy ? ogranicz(G.odZabudowy(x, y) / 8, 0, 1) : 1) : null });
  scena.add(wartosc3D.siatka);
  // LINIE I RURY poza ulicami: kształt z trasy i terenu (`trasaPolaczen.js`), obraz `polaczenia3D.js`, przepływy liczy gospodarka
  // grunt, który widać: `wys` daleko od miasta to wygładzony teren, a linia idzie przez dziki las, gdzie nikt ziemi nie równa
  const gruntTrasy = G?.wysokoscGruntu ? (x, y) => G.wysokoscGruntu(x, y) : wys;
  const pol3D = utworzPolaczenia3D({ uNoc: mat.U.uNoc }), podpisyPol = new Map();
  scena.add(pol3D.grupa);
  // WIDOK SIECI: włącza go pasek, gdy otwarta jest grupa Prąd albo Woda (`hak.siec`)
  const siec3D = utworzSiec3D({ wysokosc: (x, y) => Math.max(wys(x, y), miasto.teren ? miasto.teren.wysokoscMiasta.grunt(x, y) : 0), uOko: pol3D.U.uOko, uPx: pol3D.U.uPx }), nitkiPol = new Map();
  scena.add(siec3D.grupa);
  function odswiezSiec() {
    S.siecOd = performance.now();
    if (!S.siec) return;
    const W = widokSieci(gosp, miasto.stan, S.siec);
    S.siecOpis = W.opis; siec3D.ustaw(W, (id) => nitkiPol.get(id), `${S.siec}${S.siecWersja || 0}`);
  }
  function pokazSiec(co) { co = co === 'prad' || co === 'woda' ? co : null; if (co === (S.siec || null)) return; S.siec = co; siec3D.pokaz(co); if (co) odswiezSiec(); }
  /** Połączenia w budowie: id → { nr (zadanie dronów), BD, L }. */
  const zadaniaPol = new Map();
  /** Kształt połączeń po poleceniu: słupy stoją na gruncie po robotach, a rura schodzi pod nową ulicę, więc zmienić się może każde. */
  function odswiezPolaczenia() {
    const lista = miasto.stan.polaczenia || [];
    S.terenPol = null; S.siecWersja = (S.siecWersja || 0) + 1; S.siecOd = 0;
    for (const id of pol3D.lista()) if (!lista.some((q) => q.id === id)) { pol3D.usun(id); podpisyPol.delete(id); ustawModelePol(id, []); S.cienKlatki = Math.max(S.cienKlatki, 2); }
    for (const [id, q] of zadaniaPol) if (!pol3D.ma(id)) { usunZadanie(q.BD, q.nr); zadaniaPol.delete(id); }
    if (!lista.length) return;
    if (S.modeleSieci === undefined && budynki) {      // modele słupów i rur wczytują się przy pierwszym połączeniu; do tej chwili stoją proste
      S.modeleSieci = false;
      budynki.dolozBudowleTn([...MODELE_SIECI]).then((l) => { S.modeleSieci = l.length === MODELE_SIECI.length; if (S.modeleSieci) odswiezPolaczenia(); else uwaga(`modele sieci: ${l.length} z ${MODELE_SIECI.length}`); }, (e) => zglos(`Modele sieci: ${e?.message || e}`));
    }
    const teren = terenTrasy(miasto, gruntTrasy);
    for (const q of lista) {
      const g = geometriaTrasy({ ...q, styk: stykiTrasy(miasto.stan, q) }, teren), modele = S.modeleSieci === true ? modeleTrasy(miasto.stan, q, g, teren) : [], podpis = JSON.stringify([g.slupy, g.podpory, g.odcinki, modele]);
      if (podpisyPol.get(q.id) === podpis) continue;
      podpisyPol.set(q.id, podpis); pol3D.ustaw(q.id, g, modele.length > 0); ustawModelePol(q.id, modele); nitkiPol.set(q.id, nitkaTrasy(g, q.p, gruntTrasy)); S.cienKlatki = Math.max(S.cienKlatki, 2);
    }
  }
  /**
   * MODELE SIECI (słupy, podpory, stacje) to budowle miasta o id `siec/<połączenie>/<nr>`: `modelePol` — wszystkie, `stojaPol` — już postawione,
   * `drukPol` — w druku. W budowie model staje, gdy dojadą do niego drony.
   */
  const modelePol = new Map(), stojaPol = new Set(), drukPol = new Map();
  const scenaPol = (id) => scenaSieci(stanPolaczen(gosp).find((q) => q.id === id));
  const lampki = (r, scena) => { if (!r.model.includes('podpora')) budynki.ustawStan(r.id, { scena, dach: r.dach || 0 }); };
  function postawPol(l, scena, druk) {
    for (const r of l) { stojaPol.add(r.id); lampki(r, scena); }      // stan przed postawieniem: partia przepisuje się raz
    budynki.zmien(l, []);
    const W = druk ? wzrostW() : null;
    if (W) { for (const r of l) if (budynki.drukWidac(r)) { budynki.drukuj(r, Object.assign(drukLinia((budynki.wysokoscDla(r) || 8) + 1), { t0: W.czas, tempo: 1 / DRUK_BUDOWLI_S })); drukPol.set(r.id, { r, koniec: W.czas + DRUK_BUDOWLI_S + DRUK_BUDOWLI.zapas }); } budynki.zmien([], []); }
  }
  function ustawModelePol(id, l) {
    if (!budynki) return;
    const stare = (modelePol.get(id) || []).filter((r) => stojaPol.has(r.id));
    if (stare.length) { for (const r of stare) { stojaPol.delete(r.id); drukPol.delete(r.id); budynki.drukuj(r, null); } budynki.zmien([], stare); for (const r of stare) budynki.ustawStan(r.id, null); }
    if (!l.length) { modelePol.delete(id); return; }
    modelePol.set(id, l); const z = zadaniaPol.get(id);
    postawPol(z ? l.filter((r) => r.s <= z.czolo) : l, scenaPol(id), false);
  }
  /** Lampki co sekundę: czynna, przeciążona, urwana. */
  function odswiezLampkiPol() {
    if (!modelePol.size || !budynki) return;
    for (const q of stanPolaczen(gosp)) { const s = scenaSieci(q); for (const r of modelePol.get(q.id) || []) if (stojaPol.has(r.id)) lampki(r, s); }
  }
  /** Nowe połączenie stawiają drony, jak drogę: lecą na wysokości przewodów albo rury. */
  function budujPolaczenie(q) {
    if (!dronyDrog()) return;
    const c = dlugosciTrasy(q.p), L = c[c.length - 1], n = Math.max(1, Math.ceil(L / 40)), h = q.rodzaj === 'linia' ? 20 : 2.4, p = [];
    for (let i = 0; i <= n; i++) { const [x, y] = punktTrasy(q.p, c, (L * i) / n); p.push([x, y, h]); }
    zadaniaPol.set(q.id, { nr: dodajZadanie(BD, { p, pol: q.rodzaj === 'linia' ? 4 : 1.6 }), BD, L, czolo: 0 });
    pol3D.ustawFront(q.id, 0);
    const l = modelePol.get(q.id); if (l) ustawModelePol(q.id, l);      // jeszcze nic nie stoi: modele dojdą za dronami
  }
  /** Front budowy w klatce; zadania już nie ma (skończone albo budowa „od razu”) — połączenie gotowe. */
  function klatkaPolaczen(czas, dt) {
    const zapas = S.modeleSieci === true ? BUDOWA_DROG.v * DRUK_BUDOWLI_S : 0;      // przewód wchodzi na słup, gdy ten jest już wydrukowany
    for (const [id, q] of zadaniaPol) {
      const z = q.BD === BD && BD.zadania.find((o) => o.id === q.nr), odRazu = q.BD !== BD;
      q.czolo = odRazu ? Infinity : z ? Math.max(q.czolo, (frontZadania(z, BD.czas) / (z.L || 1)) * q.L) : q.czolo + BUDOWA_DROG.v * dt * S.predkosc;
      const nowe = (modelePol.get(id) || []).filter((r) => r.s <= q.czolo && !stojaPol.has(r.id));
      if (nowe.length) postawPol(nowe, scenaPol(id), !odRazu);
      if (q.czolo >= q.L + 40 + zapas) { pol3D.ustawFront(id, null); zadaniaPol.delete(id); S.cienKlatki = Math.max(S.cienKlatki, 2); } else pol3D.ustawFront(id, Math.max(0, q.czolo - zapas));
    }
    if (drukPol.size) { const W = wzrostW(); let gotowe = 0; for (const [id, d] of drukPol) if (!W || W.czas >= d.koniec) { drukPol.delete(id); budynki.drukuj(d.r, null); gotowe++; } if (gotowe) { budynki.zmien([], []); S.cienKlatki = Math.max(S.cienKlatki, 1); } }
    if (tryb3D()) { const k = k3.kam; _okoPol.copy(k.position); pol3D.klatka({ czas, oko: _okoPol, px: (2 * Math.tan((k.fov * Math.PI) / 360)) / (innerHeight * (k.zoom || 1)) }); } else pol3D.klatka({ czas });
  }
  const _okoPol = new THREE.Vector3();
  let mapaWartosci;
  /** Nakładka wartości: dane co pół sekundy, siatka tylko po zmianie obszaru miasta albo gruntu. */
  function odswiezWartosc(grunt = false) { if (wartosc3D.widoczna) { mapaWartosci = nakladkaWartosci(gosp, mapaWartosci); wartosc3D.ustaw(mapaWartosci, grunt); } }
  function pokazWartosc(tak) { wartosc3D.pokaz(tak); odswiezWartosc(true); odswiezPodglad(); return wartosc3D.widoczna; }
  for (const m of [siatka3D.mesh.material, kom3D.material, nakl.material, wartosc3D.material]) m.opacityNode = m.opacityNode.mul(niebo.widocznosc);
  // NAKŁADKI NOCĄ (2026-12-08): siatka i komórki stref przygaszone (barwa i krycie), podgląd narzędzia słabiej — dalej
  // widać, gdzie budować, ale światła okien zostają na wierzchu. `uNakladkiNoc` 0 dzień … 1 noc, płynnie w klatce
  // (`NAKLADKI_NOC.s`); dzień: × (1 − 0) = × 1 — obraz bez zmian. Mnożniki: [barwa, krycie] nocą.
  const uNakladkiNoc = uniform(0);
  for (const [m, [kb, kk]] of [[siatka3D.mesh.material, NAKLADKI_NOC.siatka], [kom3D.material, NAKLADKI_NOC.komorki], [nakl.material, NAKLADKI_NOC.podglad], [wartosc3D.material, NAKLADKI_NOC.komorki], ...duch.materialy.map((q) => [q, NAKLADKI_NOC.podglad])]) {
    m.colorNode = m.colorNode.mul(uNakladkiNoc.mul(1 - kb).oneMinus());
    m.opacityNode = m.opacityNode.mul(uNakladkiNoc.mul(1 - kk).oneMinus());
  }
  /** Budynki stref na stronie (klucz → lista) — do zdjęcia przy usunięciu strefy. */
  const budynkiStref = new Map();
  /** Parki: budowla z układem zamiast jednego modelu (`parkiObraz.js`); jej rekordy leżą w `budowleObrazu` pod własnymi id. */
  let parki = null, stanParkuReczny = null;
  const stanParku = (id) => stanParkuReczny || stanMiejsca(gosp, id);
  /** Budowle osobne w obrazie: id → rekord partii (`budynki.zmien`: model `tn-bo-*` wprost, x, y, obrót, wymiary). */
  const budowleObrazu = new Map();
  /**
   * MURY DZIAŁEK: budowla na zboczu stoi poziomo, a gdzie grunt obok jest wyżej, tam z boków i z tyłu stoi mur (`muryDzialek.js`). Liczą się po każdej
   * zmianie wysokości w `ramka`. Zwraca klucze kawałków gruntu do przebudowy.
   */
  const muryDzialek = new Map();
  function odswiezMuryDzialek(ramka) {
    const brudne = [];
    if (!G || !miasto.teren) return brudne;
    const B = new Map((miasto.stan.budowle || []).filter((b) => BUDOWLE[b.rodzaj] && !jestParkiem(b)).map((b) => [b.id, b]));
    for (const id of [...muryDzialek.keys()]) if (!B.has(id)) { muryDzialek.delete(id); brudne.push(...grunt.ustawStrefe(`mur|${id}`, null)); }
    for (const [id, b] of B) {
      const k = BUDOWLE[b.rodzaj], r = Math.sqrt(k.dl * k.dl + k.gl * k.gl) / 2 + 2;
      if (muryDzialek.get(id) === b && !(ramka && b.x - r < ramka.x1 && b.x + r > ramka.x0 && b.y - r < ramka.y1 && b.y + r > ramka.y0)) continue;
      const W = muryDzialki(b, wysokoscDzialki(miasto.teren, b), wys.bezTarasow);
      muryDzialek.set(id, b); brudne.push(...grunt.ustawStrefe(`mur|${id}`, W.length ? W : null));
    }
    return brudne;
  }
  const rekordBudowli = (b) => ({ id: b.id, model: BUDOWLE[b.rodzaj].model, x: b.x, y: b.y, obrot: b.obrot, dl: BUDOWLE[b.rodzaj].dl, gl: BUDOWLE[b.rodzaj].gl, stan: 0, budowla: b.rodzaj });
  /** Druk budowli osobnych (linia druku w materiale tn-1, bez drukarek): id → koniec [s czasu wzrostu]. */
  const drukBudowli = new Map();
  /** Listy budynków do granicy kamery 3D (`wysokosci.przebuduj`): strefy i budowle osobne. */
  const listyWysokosci = () => [...budynkiStref.values(), [...budowleObrazu.values()]];

  // — LAS I WYPEŁNIENIA (`LAS_ON`): mapa lasu z funkcji pokrycia terenu (wymienna — `hak.pokrycieTerenu`), maska zabudowy
  //   (las wypierany przez drogi, strefy, mosty i wykopy), tekstura gruntu pod lasem, drzewa gatunków (`lasy3D.js` —
  //   komórki lasu w budżecie klatki i drzewa wypełnień stref), propy wypełnień (`wypelnienia3D.js`, wszystkie partie od
  //   startu — rozgrzane); zestawy z Blendera `dema/propy-miasta/modele/{drzewa,propy}-neon` (jedyny zestaw propów)
  const L = LAS_ON ? await (async () => {
    kurtyna('las i wypełnienia…');
    const t0 = performance.now();
    try {
      const [LB, LS, WP, W3, L3] = await Promise.all([import('../src/game/cityBuilder/lasBudowy.js'), import('../src/game/cityPlan/lasy.js'),
        import('../src/game/cityPlan/wypelnienia.js'), import('./budynki-miasta/wypelnienia3D.js'), import('./budynki-miasta/lasy3D.js')]);
      const [zDrzew, zPropow] = await Promise.all([L3.wczytajZestawDrzew('neon', uwaga), W3.wczytajZestawPropow('neon', uwaga)]);
      const gatunki = LS.katalogDrzew(zDrzew.manifest), katalog = WP.katalogPropow(zPropow.manifest);
      const maska = new LB.MaskaZabudowy();
      maska.ustaw(miasto.stan, []);
      // na planecie las rośnie sam, z prawdziwego terenu; tutaj zostają drzewa stref (parki, trawniki, place)
      const pokrycie = G ? () => {} : LB.pokrycieDomyslne({ ziarno: miasto.stan.ziarno, cytadela: miasto.stan.cytadela });
      const mapa = LB.mapaLasuBudowy({ pokrycie, ziarno: miasto.stan.ziarno, maska });
      const dane = G ? null : LB.danePokrycia(mapa, maska);
      const ks = scenaApi.kierunek;
      if (!G) ustawPokrycie(UG, { dane, W: mapa.W, H: mapa.H, x0: mapa.x0, y0: mapa.y0, krok: mapa.krok }, ks ? [ks.x, ks.y] : null);
      // DRZEWA Z KARTEK (`DRZEWA_KARTKI`): las liczy się jak dotąd (komórki, okno, przerzedzenie — `lasy3D`), ale pozycje
      // gatunków `GATUNKI_KARTEK` rysuje `drzewaLiscie3D`: po każdym przepisaniu okna dostaje ich rekordy (ta sama
      // wysokość drzewa, skala przerzedzenia), poziom szczegółu i kadr liczy sam na egzemplarz z kamery (`widokKartek`)
      const KD = DRZEWA_KARTKI ? await import('./budynki-miasta/drzewaLiscie3D.js') : null;
      const kartki = KD ? KD.utworzDrzewaLiscie({ zestaw: await KD.wczytajDrzewaMiasta(), doMiasta: G?.doMiasta }) : null;
      const stanKartek = { brudne: true, kam: null, mac: new Float64Array(32), cienPo: false, cienT: 0 };
      let lasy = null;
      const opcjeKartek = kartki ? {
        zastap: (w) => GATUNKI_KARTEK.has(w.gatunek),
        poPrzepisaniu: (lista) => {
          const rz = lasy ? lasy.U.uSkalaRzadka.value : 1;
          kartki.ustawRekordy(lista.map((z) => ({ rek: z.rek, n: z.n, gatunek: z.wpis.gatunek, wysokosc: z.wpis.wysokosc, rzadka: rz, iglaste: z.wpis.grupa === 'iglaste' })));
          stanKartek.brudne = true;
        }
      } : {};
      lasy = L3.utworzLasy({ zestaw: zDrzew, katalog: gatunki, mapa, drzewa: [], uwaga, pozycja: G?.pozycja, ...opcjeKartek,
        N: SWIATLO_PLANETY ? { ...L3.LASY_OBRAZ, rzadkoOd: 1.06, skalaMaks: 1.78, wylaczOd: 0.10, pikselMin: 1.24 } : L3.LASY_OBRAZ });
      if (kartki) {
        kartki.ustawWiatr(true);
        // Po pełnym locie zachowujemy zielone korony Planety 21 także w oddali.
        kartki.ustawBarwy(!G && !ctxOrb?.ladowisko);
        if (ctxOrb?.ladowisko && UG.pokrycie?.uBarwyKoron) UG.pokrycie.uBarwyKoron.value = 0;
      }
      const skraj = uniform(new THREE.Vector3());
      if (SWIATLO_PLANETY) {
        // drzewa z kartek: to samo przygaszenie światła nieba w dzień i ten sam zanik na skraju okna co dawne drzewa
        if (kartki) {
          for (const m of kartki.materialy) if (m.emissiveNode) m.emissiveNode = m.emissiveNode.mul(niebo.U.uDzien.mul(-0.56).add(1));
          kartki.U.uSkraj.value = skraj.value;
        }
        lasy.material.emissiveNode = lasy.material.emissiveNode.mul(niebo.U.uDzien.mul(-0.56).add(1));
        // Na skraju okna trójwymiarowe korony schodzą w warstwę lasu na gruncie.
        // Kotwica instancji i skala są wspólne dla widoku i rysunku mapy cienia.
        const korzen = attribute('iA', 'vec4').xyz;
        const odleglosc = abs(korzen.xy.sub(skraj.xy)).mul(skraj.z);
        const brzeg = smoothstep(0.79, 1, max(odleglosc.x, odleglosc.y));
        lasy.material.positionNode = mix(lasy.material.positionNode, korzen, brzeg);
      }
      const propy = W3.utworzPropyWypelnien({ propy: [], zestaw: zPropow, uwaga, wszystkie: true, pozycja: G?.pozycja });
      scena.add(lasy.grupa, propy.grupa);
      // meble ulicy (latarnie, lampy, słupki, ławki): modele z materiałem budowli; czego tam nie ma, rysuje dawny zestaw propów
      let meble = null;
      try { const M3 = await import('./budowa-miasta/mebleUlicy3D.js'); meble = M3.utworzMebleUlicy({ U: mat.U, zestaw: await M3.wczytajMebleUlicy(), wysokosc: wys }); scena.add(meble.grupa); }
      catch (e) { uwaga(`meble ulicy: ${e?.message || e}`); }
      if (kartki) scena.add(kartki.grupa);
      return { LB, lasy, skraj, propy, meble, kartki, stanKartek, maska, mapa, dane, gatunki, katalog, propyStref: new Map(), czasMs: Math.round(performance.now() - t0), odswiezenia: [] };
    } catch (e) { uwaga(`las: ${e?.message || e}`); zglos(`Las: ${e?.stack || e}`); return null; }
  })() : null;
  /**
   * Las po zmianie dróg albo stref: maska zabudowy od nowa (drogi, mosty, pochylnie, wykopy, strefy, cokół) → komórki lasu,
   * w których coś się zmieniło, liczą się na nowo w budżecie klatki (`lasy3D.uniewaznij`); tekstura gruntu pod lasem —
   * teksele tych komórek. Zwraca czas [ms] i liczbę komórek.
   */
  /** Grunt między budowlami a strefami (`obrzezaBudowli.js`): klucz → strefa bez zabudowy, tak jak leży w `grunt`. */
  let obrzeza = new Map();
  function zmienObrzeza() {
    const nowe = new Map(obrzezaBudowli(miasto).map((s) => [s.klucz, s])), brudne = [];
    for (const k of obrzeza.keys()) if (!nowe.has(k)) brudne.push(...grunt.ustawStrefe(k, null));
    for (const [k, s] of nowe) if (!obrzeza.has(k)) brudne.push(...grunt.ustawStrefe(k, gruntStrefy(s, [], { wypelnienia: false }).kawalki));
    obrzeza = nowe;
    return brudne;
  }
  const strefyZKsztaltem = () => [...miasto.stan.strefy.map((s) => strefaMiasta(miasto, s.klucz)?.strefa).filter((s) => s?.ksztalt), ...obrzeza.values()];
  function odswiezLas() {
    if (!L) return null;
    const t0 = performance.now();
    const ks = strefyZKsztaltem();
    // na planecie rośliny i nierówności usuwa sam grunt (`terenMiasta.tsl.js`), miasto podaje mu tylko obrys zabudowy
    if (G) { G.zabudowa(miasto.stan, ks); return { ms: +(performance.now() - t0).toFixed(1), komorki: 0 }; }
    const zm = L.maska.ustaw(miasto.stan, ks);
    if (zm.length) {
      L.lasy.uniewaznij(zm);
      L.LB.danePokrycia(L.mapa, L.maska, L.dane, zm);
      UG.pokrycie.wezel.value.needsUpdate = true;
    }
    const r = { ms: +(performance.now() - t0).toFixed(1), komorki: zm.length };
    L.odswiezenia.push(r); if (L.odswiezenia.length > 20) L.odswiezenia.shift();
    return r;
  }
  /** Mury pod stojącymi budynkami i pod placami (działka w budowie: najpierw mur, na nim plac, potem druk). */
  function* podstawyIPlace() {
    yield* budynki.podstawy();
    const W = wzrostW();
    if (W) for (const { b, druk, t } of muryWzrostu(W)) {
      if (druk && budynki.drukWidac(b)) continue;   // dom w druku stoi już w partii i ma swój mur
      const r = budynki.spodDla(b);
      if (r) yield { id: b.id, x: b.x, y: b.y, obrot: b.obrot, luk: b.luk, ...r, z: podlogaBudynku(b, wys), t };
    }
  }
  /** Cokoły pod budynkami i placami, które stoją na pochyłym gruncie. */
  /**
   * REZYDENCJE PATRYCJUSZY: dom, który gospodarka oznaczyła (`grupa === 'patrycjusze'`), stoi w obrazie jako willa albo pałac z `rezydencjaNaDzialke`,
   * a po upadku wraca zwykły dom. Model wczytuje się dopiero, gdy jest potrzebny. W osiedlu z drogami stoi na tarasie domu, który zastępuje
   * (`podlogaBudynku`), gdzie indziej na wysokości najwyższego rogu: mur modelu sięga 14 m w dół, więc stok nie wymaga wykopu także pod pałacem.
   */
  const modeleRez = new Map();
  function odswiezRezydencje() {
    if (!budynki) return;
    const chce = new Set(); for (const b of gosp.B) if (b && !b.plac && b.grupa === 'patrycjusze') chce.add(b.id);
    if (!chce.size && !S.saRezydencje) return;
    const zmiana = [];
    S.saRezydencje = false;
    for (const [k, lista] of budynkiStref) for (const b of lista) {
      const jest = !!b.przedRez, ma = chce.has(b.id);
      if (ma) S.saRezydencje = true;
      if (jest === ma || budynki.wDruku(b.id)) continue;
      if (!ma) { const p = b.przedRez; delete b.przedRez; delete b.model; delete b.bezCokolu; if (p.podloga === undefined) delete b.podloga; else b.podloga = p.podloga; zmiana.push(b); zlecTarasy(k); continue; }
      const r = rezydencjaNaDzialke(b); if (!r) continue;
      if (!modeleRez.has(r.model)) { modeleRez.set(r.model, false); budynki.dolozBudowleTn([r.model]).then((l) => modeleRez.set(r.model, l.includes(r.model)), (e) => zglos(`Rezydencja ${r.model}: ${e?.message || e}`)); }
      if (!modeleRez.get(r.model)) continue;
      b.przedRez = { podloga: b.podloga }; b.model = r.model; b.podloga = 'gora'; b.bezCokolu = true; zmiana.push(b); zlecTarasy(k);   // podwórko zwykłego domu znika, bo rezydencja ma własny ogród
    }
    if (zmiana.length) { budynki.zmien(zmiana, zmiana); odswiezCokoly(); S.cienKlatki = Math.max(S.cienKlatki, 2); }
  }
  function odswiezCokoly() { if (cokoly && budynki) cokoly.ustaw(podstawyIPlace(), wys, wejsciaDomow()); }
  /** Propy i drzewa wypełnień wszystkich stref (drzewa gatunków → `lasy3D`, reszta → `wypelnienia3D`). */
  function odswiezPropy() {
    if (!L) return;
    const drzewa = [], inne = [];
    for (const lista of L.propyStref.values()) for (const p of lista) (p.rodzina === 'las' ? drzewa : inne).push(G ? { ...p, z: (p.z || 0) + wys(p.x, p.y) } : p);
    L.lasy.ustawMiejskie(drzewa);
    L.propy.ustawPropy(L.meble && S.meble !== false ? L.meble.ustaw(inne) : (L.meble?.ustaw([]), inne));
    G?.swiatloMiasta.propy?.([...L.propyStref.values()].flat());      // światło z kloszy lamp; `z` nad gruntem
  }

  // — kamera ortograficzna pochylona 40°, na starcie północ u góry; OBRÓT co 90° (Q / E, przyciski) wokół punktu gruntu
  // na środku ekranu — cztery ustawienia zgodne z osiami siatki budowy, płynnie (`OBROT_S`); słońce i cienie zostają
  // w układzie świata
  const kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000);
  const widok = { x: 0, y: -150, zoom: ZOOM.start, pochylenie: 40, kurs: Math.PI / 2 };
  const przod = () => [Math.cos(widok.kurs), Math.sin(widok.kurs)];
  const prawo = () => { const f = przod(); return [f[1], -f[0]]; };
  const OBROT_S = 0.25;
  /** Animacja obrotu: { od, do, t0 } albo null. */
  let obrot = null;
  /** Kurs ustawienia 0 (północ siatki u góry); ustawienia co 90° od niego. */
  const kursBazowy = () => Math.PI / 2 + (miasto.stan.siatka?.kat || 0);
  /**
   * Obrót widoku o 90°: `kier` −1 — obraz obraca się przeciwnie do zegara (Q), +1 — zgodnie z zegarem (E); kurs to
   * kierunek świata u góry ekranu, jego wzrost obraca obraz zgodnie z zegarem.
   */
  function obroc(kier) {
    const cel = (obrot ? obrot.do : widok.kurs) + kier * (Math.PI / 2);
    const k = Math.round((cel - kursBazowy()) / (Math.PI / 2));
    obrot = { od: widok.kurs, do: kursBazowy() + k * (Math.PI / 2), t0: performance.now() };
  }
  // — SWOBODNA KAMERA 3D (`kamera3D.js`, 2026-12-08): drugi tryb obok kamery gry (przycisk „Kamera”, K). Cel (`widok.x`,
  // `widok.y`) i kurs wspólne z kamerą gry; kąt nad horyzontem, odległość i kąt widzenia — w module. Kamera gry (gałąź
  // niżej) nadal bez mgły. Granice: cel w terenie, kąt 4–85°, kamera nad gruntem i nad dachami przy niej (wysokości
  // budynków z katalogu, wieża cytadeli). Przejście „dolly” (kąt widzenia 2° ↔ 40° przy stałej skali w punkcie patrzenia).
  const wysKlockow = new Map();
  for (const l of [KATALOG_BUDOWY.pierzeje, KATALOG_BUDOWY.wieze, KATALOG_BUDOWY.dzialki, Object.values(GLEBOKIE_TN), PIERZEJE_TN, Object.values(GLEBOKIE_HANDLU_TN), PIERZEJE_HANDLU_TN, Object.values(GLEBOKIE_BIUR_TN)]) for (const e of l || []) if (Number.isFinite(e.h)) wysKlockow.set(e.klocek, e.h);
  const wysokosci = utworzWysokosci({ wys: wysKlockow, cytadela: () => miasto.stan.cytadela, wysBudynku: (b) => (budynki ? budynki.wysokosc(b) : null), ...(G ? { zbocze: ZBOCZE_DACHU, mapaBudynku: (b) => (budynki && b.budowla ? budynki.dachy(b) : null) } : {}) });
  // na planecie oko nie wchodzi też w zbocze: poza miastem liczy się prawdziwy grunt
  const wysokoscPod = G ? (x, y) => { const h = wysokosci.wysokoscPod(x, y); return Math.max(h > 0 ? h + wys(x, y) : -Infinity, G.wysokoscGruntu(x, y)); } : wysokosci.wysokoscPod;
  /** Wysokość punktu patrzenia na planecie: średnia okolicy, tym szersza, im dalej oko, więc kadr nie podskakuje na pagórkach. */
  const poziomPatrzenia = G ? (x, y, d) => {
    if (!miasto.teren) return 0;
    const r = Math.min(500, d * 0.16), h = miasto.teren.baza;
    return (2 * h(x, y) + h(x + r, y) + h(x - r, y) + h(x, y + r) + h(x, y - r)) / 6;
  } : null;
  const k3 = utworzKamere3D({ R: R_TERENU, wysokoscPod, elMin: KADR_STARTU.elMin, poziom: poziomPatrzenia });
  /** Tryb kamery: 'swobodna' (3D) albo 'gra'; przejście: { do, t0, od: {fov, el, d, kurs}, cel: {…}, skala } albo null. */
  let trybKamery = 'gra', przejscie = null;
  const tryb3D = () => !!G || trybKamery === 'swobodna';
  /** Kamera gry na planecie: ta sama perspektywa, ale bez zmiany kąta myszą. */
  const zablokowana = () => !!G && trybKamery === 'gra';
  const aktywnaKamera = () => (tryb3D() ? k3.kam : kam);
  /** Px CSS na metr w punkcie (x, y, z): kamera gry — zoom (wszędzie ten sam), 3D — z odległości od kamery. */
  const skalaW = (x, y, z = 0) => (tryb3D() ? k3.skalaW(x, y, z + wys(x, y), innerHeight) : widok.zoom);
  /** Px CSS na metr przy kursorze (przyciąganie, znaczniki; bez kursora — punkt patrzenia). */
  const skalaKursora = () => (S.kursor ? skalaW(S.kursor[0], S.kursor[1], zKursora()) : skalaW(widok.x, widok.y));
  const lerp = (a, b, s) => a + (b - a) * s;
  /**
   * Przełączenie kamery (przycisk „Kamera”, K): `plynnie` — przejście „dolly” (kąt widzenia 2° ↔ 40°, skala w punkcie
   * patrzenia płynnie, mgła narasta / gaśnie), inaczej od razu. Do kamery gry: kurs do najbliższego ustawienia co 90°,
   * skala w punkcie patrzenia → zoom (w granicach kamery gry).
   */
  function przelaczKamere(tryb, plynnie = true) {
    const doTrybu = tryb === 'gra' ? 'gra' : 'swobodna';
    if (przejscie) zakonczPrzejscie();
    if (doTrybu === trybKamery) { pokazKamere(); return trybKamery; }
    obrot = null;
    const H = innerHeight, t0 = performance.now();
    if (G) {
      // jedna kamera perspektywy: „gry” to ta sama kamera zablokowana pod kątem 40° od pionu, z obrotem co 90°
      trybKamery = doTrybu;
      const gra = doTrybu === 'gra', kursGry = kursBazowy() + Math.round((widok.kurs - kursBazowy()) / (Math.PI / 2)) * (Math.PI / 2);
      const cel = { fov: KAMERA3D.fov, el: gra ? 90 - widok.pochylenie : KADR_STARTU.el, kurs: gra ? kursGry : widok.kurs, mgla: 1, s: k3.skalaW(widok.x, widok.y, k3.st.z, H) };
      if (plynnie) przejscie = { do: doTrybu, t0, od: { ...cel, fov: k3.st.fov, el: k3.st.el, kurs: widok.kurs }, cel };
      else { k3.st.el = cel.el; widok.kurs = cel.kurs; }
      pokazKamere();
      ustawKamere();
      return doTrybu;
    }
    if (doTrybu === 'swobodna') {
      const el = 90 - widok.pochylenie, s = widok.zoom;
      trybKamery = 'swobodna';
      scenePass.camera = k3.kam;
      niebo.U.uTryb.value = 1;
      dalekiGrunt.visible = true;
      if (plynnie) przejscie = { do: 'swobodna', t0, od: { fov: KAMERA3D.fovPrzejscia, el, kurs: widok.kurs, mgla: 0, s }, cel: { fov: KAMERA3D.fov, el, kurs: widok.kurs, mgla: 1, s } };
      else { k3.st.fov = KAMERA3D.fov; k3.st.el = el; k3.st.d = k3.odlegloscDlaSkali(s, KAMERA3D.fov, H); niebo.U.uMgla.value = 1; }
      if (przejscie) { k3.st.fov = przejscie.od.fov; k3.st.el = el; k3.st.d = k3.odlegloscDlaSkali(s, k3.st.fov, H); }
    } else {
      const s0 = k3.skalaW(widok.x, widok.y, 0, H), s1 = ogranicz(s0, ZOOM.min, ZOOM.max);
      const kursGry = kursBazowy() + Math.round((widok.kurs - kursBazowy()) / (Math.PI / 2)) * (Math.PI / 2);
      if (plynnie) przejscie = { do: 'gra', t0, od: { fov: k3.st.fov, el: k3.st.el, kurs: widok.kurs, mgla: niebo.U.uMgla.value, s: s0 }, cel: { fov: KAMERA3D.fovPrzejscia, el: 90 - widok.pochylenie, kurs: kursGry, mgla: 0, s: s1 } };
      else wejdzDoGry(s1, kursGry);
    }
    pokazKamere();
    ustawKamere();
    S.cienKlatki = Math.max(S.cienKlatki, 2);
    if (S.mysz) S.kursor = gruntPod(S.mysz[0], S.mysz[1], zKursora());
    odswiezPodglad();
    return doTrybu;
  }
  function wejdzDoGry(zoom, kurs) {
    trybKamery = 'gra';
    scenePass.camera = kam;
    niebo.U.uTryb.value = 0;
    niebo.U.uMgla.value = 0;
    dalekiGrunt.visible = false;
    widok.zoom = ogranicz(zoom, ZOOM.min, ZOOM.max);
    widok.kurs = ((kurs % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    pokazKamere();
  }
  /** Krok przejścia (klatka): kąt widzenia w skali logarytmicznej, skala w punkcie patrzenia, kąt, kurs, mgła. */
  function krokPrzejscia(t) {
    const p = przejscie, u = Math.min(1, (t - p.t0) / (KAMERA3D.przejscieS * 1000)), s = u * u * (3 - 2 * u);
    k3.st.fov = Math.exp(lerp(Math.log(p.od.fov), Math.log(p.cel.fov), s));
    k3.st.el = lerp(p.od.el, p.cel.el, s);
    widok.kurs = lerp(p.od.kurs, p.cel.kurs, s);
    k3.st.d = k3.odlegloscDlaSkali(Math.exp(lerp(Math.log(p.od.s), Math.log(p.cel.s), s)), k3.st.fov, innerHeight);
    niebo.U.uMgla.value = lerp(p.od.mgla, p.cel.mgla, s);
    if (u >= 1) zakonczPrzejscie();
    else ustawKamere();
  }
  function zakonczPrzejscie() {
    const p = przejscie;
    if (!p) return;
    przejscie = null;
    if (p.do === 'gra' && !G) wejdzDoGry(p.cel.s, p.cel.kurs);
    else { k3.st.fov = p.cel.fov; k3.st.el = p.cel.el; widok.kurs = p.cel.kurs; k3.st.d = k3.odlegloscDlaSkali(p.cel.s, p.cel.fov, innerHeight); niebo.U.uMgla.value = 1; }
    ustawKamere();
    S.cienKlatki = Math.max(S.cienKlatki, 2);
  }
  function pokazKamere() {
    const el = $('w-kamera');
    const wolna = tryb3D() && !zablokowana();
    if (el) { el.textContent = `Kamera: ${wolna ? 'swobodna 3D' : 'gry'}`; el.classList.toggle('wl', wolna); }
    if (typeof pokazPodpowiedz === 'function' && S.narzedzie === 'widok') pokazPodpowiedz();
  }
  function ustawKamere3D() {
    if (!przejscie && !S.kameraLotu) k3.ogranicz(widok);   // (start z orbity: zejście i wznoszenie — poza granicami)
    k3.ustaw(widok, innerWidth, innerHeight);
    if (G) siatka3D.przesun(widok.x, widok.y);
    niebo.U.uMglaOd.value = k3.st.mglaOd;
    niebo.U.uMglaDo.value = k3.st.mglaDo;
    cien();
    // budynki: px urządzenia na metr w punkcie patrzenia, okno — rzut kadru na grunt do 2,5 odległości (najwyżej 4 km)
    // + poziomy na egzemplarz (`budynki3D.js`: skala z głębi każdego budynku, bez rekordów poza kadrem, cień z kuli cienia;
    // tylko pomiar: `?lodEgz=0` — dawny próg dla całego okna)
    if (budynki && budynki.ustawZoom(k3.skalaW(widok.x, widok.y, k3.st.z, innerHeight) * dpr, k3.oknoKadru(widok, Math.min(4000, 2.5 * k3.st.d)),
      P.get('lodEgz') !== '0' ? { kam: k3.kam, wysPx: innerHeight * dpr, cien: cienStan } : null)) S.cienKlatki = Math.max(S.cienKlatki, 1);
  }
  function ustawKamere() {
    if (tryb3D()) { ustawKamere3D(); return; }
    const f = przod(), th = widok.pochylenie * DEG;
    const vx = f[0] * Math.sin(th), vy = f[1] * Math.sin(th), vz = -Math.cos(th);
    const w = innerWidth / (2 * widok.zoom), h = innerHeight / (2 * widok.zoom);
    const H_GORA = 1200, H_DOL = -50, ZAPAS = 200;
    const gN = h * Math.tan(th) + H_GORA / Math.cos(th) + ZAPAS, gF = h * Math.tan(th) - H_DOL / Math.cos(th) + ZAPAS;
    const D = Math.max(9000, gN + 100);
    kam.position.set(widok.x - vx * D, widok.y - vy * D, -vz * D);
    kam.up.set(0, 0, 1);
    kam.lookAt(widok.x, widok.y, 0);
    kam.left = -w; kam.right = w; kam.top = h; kam.bottom = -h;
    kam.near = D - gN; kam.far = D + gF;
    kam.updateProjectionMatrix();
    kam.updateMatrixWorld();
    cien();
    // poziom szczegółu budynków (skorupa / z bliska) z px urządzenia na metr, okno partii „z bliska” — kadr na gruncie
    // (pion ekranu na gruncie ÷ cos pochylenia) w osiach ekranu; zmiana poziomu — nowa mapa cienia
    if (budynki && budynki.ustawZoom(widok.zoom * dpr, { x: widok.x, y: widok.y, kurs: widok.kurs, pw: w, ph: h / Math.cos(th) },
      P.get('lodEgz') !== '0' ? { kam, wysPx: innerHeight * dpr, cien: cienStan } : null)) S.cienKlatki = Math.max(S.cienKlatki, 1);
  }
  // bryła cienia: kula wokół środka kadru (krok 250 m), promień z przekątnej kadru (krok 250 m, do 3,5 km)
  const cienStan = { x: NaN, y: NaN, R: 0 };
  function cien(wymus = false) {
    let R, cx, cy;
    if (tryb3D()) ({ R, x: cx, y: cy } = k3.brylaCienia(widok));   // 3D: wokół punktu patrzenia, promień z odległości
    else {
      const th = widok.pochylenie * DEG;
      const w = innerWidth / (2 * widok.zoom), h = innerHeight / (2 * widok.zoom) / Math.cos(th);
      R = Math.min(3500, Math.ceil((Math.sqrt(w * w + h * h) + 300) / 250) * 250);
      cx = Math.round(widok.x / 250) * 250; cy = Math.round(widok.y / 250) * 250;
    }
    if (!wymus && cx === cienStan.x && cy === cienStan.y && R === cienStan.R) return;
    cienStan.x = cx; cienStan.y = cy; cienStan.R = R;
    scenaApi.dopasujCien(150, R + 700 / Math.tan(Math.max(scenaApi.stan.el || 34, 14) * DEG) * 0.5);
    const st = scenaApi.stan, k = scenaApi.kierunek, wyp = scenaApi.wypelnienie;
    slonce.position.set(cx + k.x * 2 * st.R, cy + k.y * 2 * st.R, st.kulaZ + k.z * 2 * st.R);
    slonce.target.position.set(cx, cy, st.kulaZ);
    wyp.position.x += cx - wyp.target.position.x;
    wyp.position.y += cy - wyp.target.position.y;
    wyp.target.position.set(cx, cy, st.kulaZ);
    for (const o of [slonce, slonce.target, wyp, wyp.target]) o.updateMatrixWorld();
    S.cienKlatki = Math.max(S.cienKlatki, 1);
  }
  const _k = new THREE.Color();
  let zachod = null;
  function kierunekDnia(az, el) {
    scenaApi.ustawSlonce(az, el);
    cien(true);
    const k = scenaApi.kierunek, l = Math.sqrt(k.x * k.x + k.y * k.y) || 1;
    if (UG.pokrycie) UG.pokrycie.uSlonce.value.set(k.x / l, k.y / l);
    TM?.slonce(k.x, k.y);
    G?.ustawSlonce(k, S.pora === 'noc');
    S.cienKlatki = Math.max(S.cienKlatki, 2);
  }
  function koniecZachodu(przywroc) {
    if (!zachod) return;
    const z = zachod;
    zachod = null;
    kierunekDnia(z.az, z.el);
    $('w-zachod').classList.remove('wl');
    $('w-zachod').textContent = 'Zachód słońca';
    if (przywroc) hak.setView(z.widok);
    if (z.narzedzie && S.narzedzie === 'widok') ustawNarzedzie(z.narzedzie);
  }
  /** Na planecie przycisk wybiera tryb nieba: doba z zegara miasta albo zatrzymany dzień lub noc. */
  const NAPISY_NIEBA = { doba: 'Doba', dzien: 'Zawsze dzień', noc: 'Zawsze noc' };
  function napisPory() { const b = $('w-pora'); b.textContent = NAPISY_NIEBA[G.niebo.tryb]; b.dataset.noc = S.pora === 'noc' ? '1' : '0'; }
  function przelaczPore() {
    if (!G) return ustawPore(S.pora === 'noc' ? 'dzien' : 'noc');
    G.niebo.dalej(); napisPory(); pokazStan(`Niebo: ${NAPISY_NIEBA[G.niebo.tryb].toLowerCase()}`);
  }
  function ustawPore(pora) {
    if (pora === 'noc') koniecZachodu(false);
    S.pora = pora === 'noc' ? 'noc' : 'dzien';
    const noc = S.pora === 'noc';
    S.elPory = scenaApi.stan.el;
    UG.uNoc.value = noc ? 1 : 0;
    mat.U.uNoc.value = noc ? 1 : 0;
    slonce.color.copy(noc ? _k.setRGB(...NOC_RAZEM.ksiezycBarwa) : dzien.slonceBarwa);
    slonce.intensity = noc ? NOC_RAZEM.ksiezycMoc : dzien.slonceMoc;
    scenaApi.wypelnienie.intensity = noc ? NOC_RAZEM.wypelnienieMoc : dzien.wypelnienieMoc;
    scena.environmentIntensity = noc ? NOC_RAZEM.otoczenieMoc : dzien.otoczenieMoc;
    uTlo.value.setRGB(...(noc ? NOC_RAZEM.tlo : TLO_DNIA));
    niebo.ustawPore(noc);
    if (L) { L.lasy.ustawNoc(noc); L.propy.ustawNoc(noc); L.kartki?.ustawNoc(noc); }
    if (G) napisPory(); else $('w-pora').textContent = noc ? 'Dzień' : 'Noc';
    progBloomu();
    S.cienKlatki = Math.max(S.cienKlatki, 1);
    zOrbity((o) => o.ustawNieboPlanety(noc), 'niebo planety');   // start z orbity: barwy nieba z planety (dzień), noc w ich odcieniu
    G?.ustawSlonce(scenaApi.kierunek, noc);
    if (!noc && SWIATLO_PLANETY) {
      const cieplo = ogranicz((26 - scenaApi.stan.el) / 19, 0, 1);
      slonce.color.lerp(_k.setRGB(1, 0.48, 0.21), cieplo);
      niebo.U.uSlonce.value.copy(slonce.color);
      niebo.U.uHoryzont.value.lerp(_k.setRGB(0.5, 0.19, 0.075), cieplo);
      niebo.U.uZenit.value.lerp(_k.setRGB(0.068, 0.093, 0.215), cieplo);
      niebo.U.uSpod.value.lerp(niebo.U.uHoryzont.value, cieplo);
      scena.environmentIntensity *= 1 - 0.34 * cieplo;
    }
  }

  // — post: pass (MSAA 4, HDR) → bloom gry → ACES gry → sRGB (+ dither)
  // (na planecie rysuje i składa obraz strona lądowania: jeden Core3D, jeden bloom)
  const pipeline = G ? null : new THREE.RenderPipeline(renderer);
  // AGENT: pierwsza klatka MUSI iść kamerą 3D. three pamięta shader materiału bez względu na rodzaj kamery, a `positionViewDirection` dla kamery równoległej to stała (0, 0, 1):
  // gdy pierwsza rysowała kamera z góry, wszystkie szyby w 3D odbijały jak z nieskończoności.
  const scenePass = G ? { camera: null, renderTarget: G.cel() } : pass(scena, k3.kam, { samples: 4 });
  const kolor = G ? null : hdrBezpieczny(scenePass.getTextureNode('output'));
  const bloom = G ? G.core.bloomPass : nodeObject(new BloomGry(kolor, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  // start z orbity (model cytadeli): fala uderzeniowa przyziemienia — scena i bloom próbkowane z przesuniętym UV
  // (`falaUderzeniowa.js`; bez fali przesunięcie 0); dawny start i dawna bryła — dawne węzły
  const lin = G ? null : FALA
    ? max(hdrBezpieczny(texture(scenePass.getTextureNode('output'), FALA.uvPostu, float(0))).rgb.add(texture(bloom.getTextureNode(), FALA.uvPostu, float(0)).rgb), vec3(0.0))
    : max(kolor.rgb.add(bloom.rgb), vec3(0.0));
  /**
   * BLOOM W DZIEŃ (przycisk; A/B 2026-12-08): „jak w grze” — próg `BLOOM_DEFAULTS.threshold` (0,9) zawsze; „słabszy” — za
   * dnia próg 2,0: emisja neonów za dnia (× 0,35) leży w paśmie 0,9–2,0 i jej poświata kładła mgiełkę na cały budynek (przy
   * 8 px/m: jasność wycinka +27%, średni gradient −25%); nocą bez zmian. Uniform — bez nowego pipeline'u.
   */
  function progBloomu() { bloom.threshold.value = S.pora === 'noc' || S.bloomDzien !== 'slabszy' ? BLOOM_DEFAULTS.threshold : 2.0; }
  const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
  const powietrze = START_ORBITA ? utworzPowietrze({ scenePass, niebo, slonce, uv: FALA?.uvPostu, ign, kolor: lin }) : null;
  if (pipeline) {
    pipeline.outputNode = vec4(linearDoSrgb(acesGry(powietrze?.wynik ?? lin)).add(ign.sub(0.5).div(255.0)), 1.0);
    pipeline.outputColorTransform = false;
  }

  // ------------------------------------------------------------------------------------------------ stopniowy wzrost

  /**
   * Budynek układu → wpis logiki wzrostu: środek rzutu modelu (ramka geometrii partii, w której stanie — przesunięcie
   * w obrocie budynku), rzut i wysokość modelu (bez pary); bez modelu — rzut z katalogu.
   */
  function dlaWzrostu(b) {
    const r = budynki ? budynki.rzutDla(b) : null;
    const h = (budynki ? budynki.wysokoscDla(b) : null) ?? wysKlockow.get(b.klocek) ?? 20;
    if (!r) return { x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h, rzad: b.rzad, klocek: b.klocek };
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, c = Math.cos(b.obrot), s = Math.sin(b.obrot);
    return { x: b.x + cx * c - cy * s, y: b.y + cx * s + cy * c, obrot: b.obrot, dl: r.x1 - r.x0, gl: r.y1 - r.y0, h, rzad: b.rzad, klocek: b.klocek };
  }
  /**
   * Czy budynek `i` strefy `k` stoi na stronie: gotowy — tak; w druku — tak, gdy druk widać w materiale (stan druku idzie do
   * rekordu partii: t0 i tempo linii = tempo × wysokość budowli z logiki); czeka albo w druku w dawnym zestawie — nie.
   */
  function widocznyWzrost(W, k, i, b) {
    const z = W.strefy[k];
    if (!z || !z.e[i]) return true;
    const st = z.e[i].st;
    if (st === 2 || st === 4) { if (budynki) budynki.drukuj(b, null); return true; }
    if (st !== 1 && st !== 5) return false;            // plac, planowany, rozebrany — nie stoi
    const d = drukBudynku(W, k, i);
    if (!d || !budynki || !budynki.drukWidac(b)) { if (budynki) budynki.drukuj(b, null); return st === 5; }   // rozbiórka przed startem / dawny zestaw — stoi
    budynki.drukuj(b, opisDruku(W, k, i));
    return true;
  }
  /** Budynki docelowe strefy (bez starych do rozbiórki i rozebranych) — wypełnienia i propy strefy. */
  const celeWzrostu = (W, k) => (W.strefy[k] ? W.strefy[k].e.filter((q) => !q.stary && q.st !== 6).map((q) => q.b) : []);
  /** Propy wypełnień poza rzutami budynków, które jeszcze stoją do rozbiórki (przejście poziomu — wypełnienia nowego układu). */
  function filtrPropow(W, k, propy) {
    const z = W?.strefy[k], polki = grunt.tarasyStrefy(k)?.polki;
    // na półce między dwoma stopniami muru stoi już jej własna zieleń
    if (polki?.length) propy = propy.filter((p) => !polki.some((q) => p.x > q.x0 - 0.6 && p.x < q.x1 + 0.6 && p.y > q.y0 - 0.6 && p.y < q.y1 + 0.6 && q.p.every((a, i) => { const b = q.p[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1]; return (dx * (p.y - a[1]) - dy * (p.x - a[0])) / Math.sqrt(dx * dx + dy * dy) > -0.6; })));
    // mebel ulicy nie stoi w biegu schodów domu
    if (G && wersjaDrog(k)) propy = pozaSchodami(propy, schodyDomow(budynkiStref.get(k) || [], wejsciaDomow(), wys));
    const stare = z ? z.e.filter((q) => q.stary && (q.st === 2 || q.st === 4 || q.st === 5)).map((q) => q.g) : [];
    if (!stare.length) return propy;
    return propy.filter((p) => !stare.some((g) => {
      const c = Math.cos(g[2]), s = Math.sin(g[2]), dx = p.x - g[0], dy = p.y - g[1];
      return Math.abs(dx * c + dy * s) < g[3] / 2 + 1.5 && Math.abs(-dx * s + dy * c) < g[4] / 2 + 1.5;
    }));
  }
  /**
   * PRZEJŚCIE POZIOMU (zdarzenie 'przejscie'): lista budynków strefy od nowa (nowe wpisy ukryte do druku), grunt i wypełnienia
   * strefy z układu docelowego (propy poza stojącymi do rozbiórki — wracają po rozbiórce, `filtrPropow`).
   */
  function przelejStrefe(W, k) {
    const z = W.strefy[k];
    if (!z) return;
    budynkiStref.set(k, z.e.map((q) => q.b));
    rewSieci++;
    // grunt i wypełnienia — w następnej klatce (koszt startu przejścia rozłożony: układ poziomu liczy krok logiki)
    S.przelania = S.przelania || new Set();
    S.przelania.add(k);
  }
  /**
   * Grunt i wypełnienia strefy z układu docelowego (kolejka `S.przelania`), po jednym kroku na klatkę: sieć dróg osiedla, ich siatka, wypełnienia,
   * położenie na terenie, podmiana. DROGI liczą się ze wszystkich domów, które jeszcze stoją (`domyDrog`): stary dom ma dojazd, dopóki go nie
   * rozbiorą, a droga nie wchodzi pod dom.
   */
  function* przelewGruntu(W, k) {
    const w = strefaMiasta(miasto, k);
    if (!w || !W.strefy[k]) return;
    const cele = celeWzrostu(W, k), domy = domyDrog(W, k);
    if (wersjaDrog(k)) { siecOsiedla(w.strefa, domy); yield; siatkaStrefy(miasto.stan, w.strefa, domy, miasto.stan.ziarno, true); yield; }
    const g = gruntStrefyZPamieci(w.strefa, cele, domy), T = yield* liczTarasy(W, k, w);
    for (const kaw of g.kawalki) { yield; yield* grunt.przygotuj(kaw, T); }
    yield;
    if (wzrostW() !== W || !W.strefy[k] || strefaMiasta(miasto, k) !== w) return;   // strefa zniknęła albo gracz przełączył tryb wzrostu
    listyDrog.set(k, domy); rewSieci++;
    const brudne = new Set([...wpiszTarasy(k, T), ...grunt.ustawStrefe(k, g.kawalki)]);
    kolejkaTarasow.delete(k);
    if (L) { (L.propyWsz || (L.propyWsz = new Map())).set(k, g.propy || []); L.propyStref.set(k, filtrPropow(W, k, g.propy || [])); latarnieDrogGlownych(); odswiezPropy(); }
    for (const c of brudne) { grunt.przebuduj([c]); S.cienKlatki = Math.max(S.cienKlatki, 2); yield; }
  }
  // ------------------------------------------------------------------------------------------------ tarasy domów na zboczu
  /**
   * Strefy, których tarasy trzeba policzyć na nowo: po zmianie domów, dróg albo gruntu obok. Praca idzie po kroku na klatkę (`tarasujStrefe`). Do jej
   * końca strefa stoi na dawnych tarasach, a nowa bierze je od poprzedniej (`tarasyNaStart`), więc domy nie skaczą przy każdym poleceniu.
   */
  const kolejkaTarasow = new Set(), pamiecTarasow = new Map(), PROPY_CO = 2500;
  const zlecTarasy = (k) => { if (G && wersjaDrog(k)) kolejkaTarasow.add(k); };
  /** Zmienił się grunt w ramce: tarasy stref, które na nią zachodzą. */
  function zlecTarasyWRamce(r) { for (const s of miasto.stan.strefy) { if (!wersjaDrog(s.klucz)) continue; const q = ramkaStrefy(s); if (!q || (q.x0 <= r.x1 && q.x1 >= r.x0 && q.y0 <= r.y1 && q.y1 >= r.y0)) zlecTarasy(s.klucz); } }
  /** Domy strefy w kolejności pierwszeństwa do tarasu: najpierw stare, które jeszcze stoją, potem docelowe. */
  function domyTarasow(W, k) { if (!W) return budynkiStref.get(k) || []; const e = (W.strefy[k]?.e || []).filter((q) => q.st !== 6); return [...e.filter((q) => q.stary), ...e.filter((q) => !q.stary)].map((q) => q.b); }
  function* liczTarasy(W, k, w) {
    if (!G || !wersjaDrog(k)) return null;
    // podwórka biorą rzuty propów i gatunki drzew z wypełnień, a nazwę modelu z partii, w której dom stanie
    const podworka = L && budynki ? { model: budynki.nazwaModelu, katalog: L.katalog, gatunki: L.gatunki, rabaty: L.meble?.rabata || 0, ziarno: miasto.stan.ziarno } : null;
    const T = yield* krokiTarasow({ typ: w.strefa.typ, budynki: domyTarasow(W, k), siec: siecOsiedla(w.strefa, W ? domyDrog(W, k) : budynkiStref.get(k) || []), grunt: wys.bezTarasow, podworka, wStrefie: (x, y) => odlKsztaltu(w.strefa.ksztalt, x, y) < -0.6 });
    return T.pola.length || T.liczby.wyzej || T.liczby.podworka ? T : null;
  }
  /**
   * Zieleń i meble podwórek strefy: stoją przy domach, które są już gotowe, więc przybywa ich razem z domami. Odświeżenie propów całego miasta idzie przez
   * `poTarasach`, raz na kilka domów. `tarasy` — nowe tarasy: wypełnienia strefy schodzą też z półek w murach i z biegu schodów.
   */
  function ustawPropyPodworek(k, tarasy = false) {
    if (!L) return;
    const T = grunt.tarasyStrefy(k), W = wzrostW(), klucz = 'podworka|' + k;
    if (tarasy && L.propyWsz?.has(k)) { L.propyStref.set(k, filtrPropow(W, k, L.propyWsz.get(k))); S.propyPoTarasach = true; }
    if (!T?.propy.length) { if (L.propyStref.delete(klucz)) S.propyPoTarasach = true; return; }
    // lista propów strony liczy `z` od gruntu, a podwórko ma je gotowe
    T.odGruntu ??= T.propy.map((p) => ({ ...p, z: p.z - wys(p.x, p.y) }));
    const z = W?.strefy[k], stoi = z ? new Set(z.e.filter((e) => e.st === 2 || e.st === 4).map((e) => e.b.id)) : null;
    L.propyStref.set(klucz, stoi ? T.odGruntu.filter((p) => stoi.has(p.dom)) : T.odGruntu);
    S.propyPoTarasach = true;
  }
  /** Tarasy strefy w mieście: wysokość, domy, które na nich stoją, i grunt. Zwraca klucze kawałków gruntu do przebudowania. */
  function wpiszTarasy(k, T) {
    if (!G) return [];
    if (T) { pamiecTarasow.delete(k); pamiecTarasow.set(k, T); if (pamiecTarasow.size > 12) pamiecTarasow.delete(pamiecTarasow.keys().next().value); }
    const r = G.tarasy(k, T);
    if (r) { budynki?.zmienionaWysokosc(r); S.poTarasach = true; }
    const brudne = grunt.ustawTarasy(k, T); ustawPropyPodworek(k, true);
    return brudne;
  }
  /** Tarasy, od których zaczyna nowa strefa: jej własne sprzed cofnięcia albo poprzedniej strefy w tym miejscu. */
  const tarasyNaStart = (k, pop) => pamiecTarasow.get(k) || (pop && pamiecTarasow.get(pop)) || null;
  /** Drzwi i podjazdy domów osiedli dla cokołów: id → { drzwi, auto, bezOkien? } z sieci dróg, która leży na gruncie. */
  let wejscia = null;
  function wejsciaDomow() {
    if (wejscia?.rew === rewSieci) return wejscia.M;
    const M = new Map();
    for (const [k, lista] of listyDrog) {
      const s = lista.length ? strefaMiasta(miasto, k)?.strefa : null; if (!s) continue;
      const B = siecOsiedla(s, lista).budynki; for (const id in B) M.set(id, s.typ === 'przemyslowa' ? { ...B[id], bezOkien: true } : B[id]);
    }
    wejscia = { rew: rewSieci, M };
    return M;
  }
  /** Po wpisaniu tarasów: cokoły i place w tej samej klatce co domy, a drzewa i ławki całego miasta raz, na końcu kolejki. */
  function poTarasach(odRazu = false) {
    if (S.poTarasach) { S.poTarasach = false; S.propyPoTarasach = true; odswiezCokoly(); odswiezPlace(); S.cienKlatki = Math.max(S.cienKlatki, 2); }
    // w czasie budowy co chwilę kończy się jakiś dom: propy całego miasta najwyżej raz na `PROPY_CO` ms
    if (S.propyPoTarasach && !S.taras && !kolejkaTarasow.size && !tarasyGotowe.length && (odRazu || performance.now() - (S.propyKiedy || 0) > PROPY_CO)) { S.propyPoTarasach = false; S.propyKiedy = performance.now(); odswiezPropy(); }
  }
  /** Policzone tarasy, które czekają na wpis do miasta: przebudowa kawałka gruntu kosztuje tyle samo dla jednej strefy co dla wszystkich, więc idą razem. */
  const tarasyGotowe = [];
  function* tarasujStrefe(k) {
    const W = wzrostW(), w = strefaMiasta(miasto, k);
    if (!w || !grunt.kawalkiStrefy(k).length) return;
    const T = yield* liczTarasy(W, k, w), kawalki = grunt.kawalkiStrefy(k);
    if (!T && !grunt.tarasyStrefy(k)) return;
    for (const kaw of kawalki) { yield; yield* grunt.polozNaZapas(kaw, T); }
    tarasyGotowe.push({ k, T, W, w, kawalki });
  }
  function* wpiszGotowe() {
    const brudne = new Set();
    for (const { k, T, W, w, kawalki } of tarasyGotowe.splice(0)) {
      // strefa zmieniła się w trakcie liczenia: jeszcze raz
      if (strefaMiasta(miasto, k) !== w || wzrostW() !== W || grunt.kawalkiStrefy(k) !== kawalki) { if (strefaMiasta(miasto, k)) zlecTarasy(k); continue; }
      for (const c of wpiszTarasy(k, T)) brudne.add(c);
    }
    poTarasach();
    yield;                                                                    // domy i grunt w osobnych klatkach: razem to jedno długie przycięcie
    for (const c of brudne) { grunt.przebuduj([c]); S.cienKlatki = Math.max(S.cienKlatki, 2); yield; }
  }
  /** Następna praca przy tarasach albo null. */
  function nastepnaPraca() {
    if (kolejkaTarasow.size) { const k = kolejkaTarasow.values().next().value; kolejkaTarasow.delete(k); return tarasujStrefe(k); }
    return tarasyGotowe.length ? wpiszGotowe() : null;
  }
  /** Krok klatki: co najmniej jeden kawałek pracy, przy długiej kolejce (wczytanie miasta) więcej. */
  function krokTarasow() {
    if (!S.taras) { poTarasach(); if (S.przelew || !(S.taras = nastepnaPraca())) return; }
    const t0 = performance.now(), budzetMs = kolejkaTarasow.size > 4 ? 8 : 3;
    do if (S.taras.next().done) S.taras = null; while (S.taras && performance.now() - t0 < budzetMs);
  }
  /** Cała kolejka od razu (przewinięcie czasu, zrzuty). */
  function dokonczTarasy() { while (S.taras || (S.taras = nastepnaPraca())) { while (!S.taras.next().done); S.taras = null; } poTarasach(true); }
  /** Cały przelew od razu (przewinięcie czasu). */
  function przelejGrunt(W, k) { for (const krok of przelewGruntu(W, k)) void krok; }
  /** Domy strefy, z których liczą się jej drogi: docelowe i stare, które jeszcze stoją. */
  const domyDrog = (W, k) => (W.strefy[k] ? W.strefy[k].e.filter((q) => q.st !== 6).map((q) => q.b) : []);
  /** Strefa → domy, z których policzone są drogi leżące teraz na gruncie: agenci jeżdżą po tym, co widać. */
  const listyDrog = new Map();
  /** Rozebrane domy strefy od ostatniego przelewu: co piąty dom drogi osiedla liczą się na nowo i wchodzą na zwolnione miejsca. */
  const rozebrane = new Map();
  function drogiPoZmianie(W, { typ, k }) {
    if (!wersjaDrog(k) || !W.strefy[k]) return;
    const n = (rozebrane.get(k) || 0) + 1;
    if (typ !== 'poziom' && n < Math.max(8, 0.2 * W.strefy[k].e.length)) { rozebrane.set(k, n); return; }
    rozebrane.delete(k);
    (S.przelania ??= new Set()).add(k);
  }
  /** Place budowy: działki czekające i drukowane (w druku pasy obrysu ruszają się). */
  function odswiezPlace() {
    const W = wzrostW();
    drk.ustawPlace(W ? placeWzrostu(W, S.place || (S.place = [])) : []);
    // rusztowania ulepszeń (z logiki: osłony aktywnych grup — wysokość liczy shader)
    drk.ustawRusztowania(W ? rusztowaniaWzrostu(W, S.rusztowania || (S.rusztowania = [])) : []);
  }
  /** Układ poziomu dla logiki wzrostu (dojrzewanie strefy — krok woła go w swoim takcie). */
  const opcjeWzrostu = { uklad: (k, p) => { if (!wolnoPoziom(gosp, k, p)) return null; const l = budynkiPoziomu(miasto, k, p); return l ? l.map((b) => ({ ...dlaWzrostu(b), b })) : null; } };
  /**
   * Zdarzenia logiki wzrostu (krok klatki, przewinięcie): start druku — budynek tn-1 staje w partii ze stanem druku, zmiana
   * tempa (druga drukarka) — nowy t0 i tempo, koniec — stan druku zdjęty (dawne zestawy: budynek pojawia się); place od nowa.
   */
  function zdarzeniaWzrostu(ev) {
    const W = wzrostW();
    if (!W || !ev.length || !budynki) return;
    // stan końcowy budynku w tej paczce zdarzeń (kolejność ma znaczenie: przewinięcie może dać druk, koniec i rozbiórkę naraz)
    const koncowy = new Map(), propy = new Set(), podworka = new Set();
    const dodane = { push: (b) => koncowy.set(b.id, { b, jest: true }) }, usuniete = { push: (b) => koncowy.set(b.id, { b, jest: false }) };
    for (const e of ev) {
      if (e.typ === 'poziom' || e.typ === 'rozebrany') drogiPoZmianie(W, e);
      // nowy dom dostał plac po starych: ziemia pod nim musi być ścięta, zanim stanie mur i druk; drogi czekają na więcej rozbiórek
      if (e.typ === 'plac') zlecTarasy(e.k);
      if (e.typ === 'strefa' || e.typ === 'plac' || e.typ === 'poziom' || e.typ === 'oslona' || e.typ === 'odslona' || e.typ === 'rusztowanie') continue;
      // przejście poziomu: lista strefy i wypełnienia od nowa (kolejne zdarzenia tej strefy mają już nowe numery wpisów)
      if (e.typ === 'przejscie') { przelejStrefe(W, e.k); continue; }
      const lista = budynkiStref.get(e.k), b = lista && lista[e.i];
      if (!b) continue;
      if (e.typ === 'koniec' || e.typ === 'rozebrany' || (e.typ === 'start' && W.strefy[e.k]?.e[e.i]?.stary)) podworka.add(e.k);
      if (e.typ === 'koniec') {
        // gotowy: stan druku zdjęty; stoi w partii (także gdy start i koniec przyszły w jednym kroku — przewinięcie)
        budynki.drukuj(b, null);
        dodane.push(b);
        continue;
      }
      if (e.typ === 'rozebrany') { budynki.drukuj(b, null); usuniete.push(b); propy.add(e.k); continue; }
      const z = W.strefy[e.k], d = drukBudynku(W, e.k, e.i);
      if (d && z && z.e[e.i] && budynki.drukWidac(b)) {
        budynki.drukuj(b, opisDruku(W, e.k, e.i));
        if (e.typ === 'start') dodane.push(b);
      }
    }
    const doD = [], doU = [];
    for (const { b, jest } of koncowy.values()) (jest ? doD : doU).push(b);
    budynki.zmien(doD, doU);
    S.cokolyOd ??= performance.now();
    if (koncowy.size) wysokosci.przebuduj(listyWysokosci());
    // rozbiórka: propy wypełnień, które stały pod starym budynkiem, wracają
    if (L && propy.size) { for (const k of propy) L.propyStref.set(k, filtrPropow(W, k, (L.propyWsz && L.propyWsz.get(k)) || [])); odswiezPropy(); }
    for (const k of podworka) ustawPropyPodworek(k);
    odswiezPlace();
    if (ev.some((e) => e.typ === 'koniec' || e.typ === 'poziom' || e.typ === 'rozebrany')) pokazStan(S.komunikat, S.blad, '', false);
    S.cienKlatki = Math.max(S.cienKlatki, 1);
  }
  /** Przycisk „Czas”: prędkość wzrostu 0 (pauza), 1, 3. */
  function ustawPredkosc(v) {
    S.predkosc = [0, 1, 3].includes(+v) ? +v : 1;
    for (const b of document.querySelectorAll('#g-czas button')) b.classList.toggle('wl', +b.dataset.predkosc === S.predkosc);
    return S.predkosc;
  }
  /**
   * Przycisk „Wzrost: stopniowy / od razu (dawne)”: przełączenie przelewa wszystkie strefy. Do „od razu” — stan wzrostu
   * znika, zabudowa poziomu drogi od razu (dawna ścieżka); do „stopniowy” — nowy stan wzrostu, obecne strefy gotowe na
   * poziomie drogi (obraz bez zmian), nowe strefy rosną.
   */
  function ustawWzrost(tryb) {
    const t = tryb === 'odrazu' ? 'odrazu' : 'stopniowy';
    if (t !== S.wzrost) {
      const klucze = miasto.stan.strefy.map((s) => s.klucz);
      przebudujObraz({ kawalkiDrog: [], strefy: { dodane: [], usuniete: klucze } });
      S.wzrost = t;
      if (t === 'stopniowy') miasto.stan.wzrost = nowyWzrost(); else delete miasto.stan.wzrost;
      drk.pokaz(t === 'stopniowy');
      ustawDrogi();
      przebudujObraz({ kawalkiDrog: [], strefy: { dodane: klucze, usuniete: [] } }, { gotowe: true });
      odswiezPlace();
    }
    ustawUlepszenie();
    const el = $('w-wzrost');
    if (el) { el.textContent = `Wzrost: ${S.wzrost === 'stopniowy' ? 'stopniowy' : 'od razu (dawne)'}`; el.classList.toggle('wl', S.wzrost === 'stopniowy'); }
    $('g-czas')?.classList.toggle('nieaktywne', S.wzrost !== 'stopniowy');
    pokazStan(S.komunikat || '', false, '', false);
    return S.wzrost;
  }

  /**
   * Przycisk „Ulepszenie: rusztowanie / rozbiórka (dawne)” (decyzja użytkownika 2026-12-11: ulepszenie zasłania plac
   * budowy, budynki nie znikają na widoku): tryb idzie do stanu wzrostu (`W.oslona`, w zapisie) — działa od następnej grupy
   * przejścia; grupy w toku kończą się po staremu. Bez argumentu — tylko odświeża napis.
   */
  function ustawUlepszenie(tryb) {
    if (tryb === 'rusztowanie' || tryb === 'rozbiorka') S.ulepszenie = tryb;
    const W = wzrostW();
    if (W) W.oslona = S.ulepszenie !== 'rozbiorka';
    const el = $('w-ulepszenie');
    if (el) {
      el.textContent = `Ulepszenie: ${S.ulepszenie === 'rozbiorka' ? 'rozbiórka (dawne)' : 'rusztowanie'}`;
      el.classList.toggle('wl', S.ulepszenie !== 'rozbiorka');
      el.disabled = S.wzrost !== 'stopniowy';
    }
    return S.ulepszenie;
  }

  // ------------------------------------------------------------------------------------------------ przebudowa obrazu

  /**
   * Obraz po poleceniu: grunt dróg (brudne kawałki), strefy (płyty, nakładki, budynki). Zwraca czasy [ms]. STOPNIOWY
   * WZROST: strefa pokazuje układ poziomu, na którym stoi we wzroście (nowa — poziom 1; `opcje.gotowe` — zapis sprzed
   * wzrostu albo przełącznik: strefa gotowa na poziomie drogi), budynki gotowe i drukowane (druk w rekordzie partii), place
   * budowy na reszcie działek; „od razu” — jak dotąd.
   */
  /** Opcje wypełnień stref: propy, drzewa gatunków, wypełnienia także w strefie handlowej (bez lasu — jak dotąd). */
  const opcjeStref = () => (L ? { katalog: L.katalog, gatunki: L.gatunki, handel: true, rabaty: L.meble?.rabata || 0 } : {});
  /** Ostatnie grunty stref: podpis strefy i rzutów budynków → wynik `gruntStrefy`. Trafia w nie cofnięcie i praca przygotowana wcześniej. */
  const pamiecGruntu = new Map();
  function gruntStrefyZPamieci(strefa, lista, domy = lista) {
    // suma skrótów, bo przejęte budynki poprzedniej strefy stoją na liście w innej kolejności niż w samym układzie
    const skrot = (l) => { let h = 0; for (const b of l) { let q = 17; for (const v of [b.x, b.y, b.obrot, b.dl, b.gl, b.luk ? b.luk.kappa * 1e4 : 0]) q = (Math.imul(q, 31) + Math.round(v * 100)) | 0; h = (h + q) | 0; } return `${l.length}|${h}`; };
    const kp = `${strefa.klucz}|${strefa.poziom}|${skrot(lista)}|${L ? 1 : 0}${domy === lista ? '' : `|${skrot(domy)}`}`;
    let g = pamiecGruntu.get(kp);
    if (g) pamiecGruntu.delete(kp); else g = gruntStrefy(strefa, lista, { ziarno: miasto.stan.ziarno, stan: miasto.stan, domyDrog: domy, ...opcjeStref() });
    pamiecGruntu.set(kp, g);
    if (pamiecGruntu.size > 40) pamiecGruntu.delete(pamiecGruntu.keys().next().value);
    return g;
  }
  /**
   * DROGI OSIEDLA strefy `k` dla agentów: ta sama sieć, którą pokazuje grunt, albo null. Pytają o nią setki razy na sekundę i ma to być ten sam
   * obiekt, dopóki nie zmienią się ulice albo drogi na gruncie (`rewSieci` rośnie przy każdej zmianie stref i przelewie gruntu).
   */
  const sieciStref = new Map();
  let rewSieci = 0;
  function siecStrefy(k) {
    const st = miasto.stan, p = sieciStref.get(k);
    if (p && p.krawedzie === st.krawedzie && p.rew === rewSieci) return p.D;
    const w = wersjaDrog(k) ? strefaMiasta(miasto, k) : null, lista = (w && listyDrog.get(k)) || [];
    const siec = lista.length ? siecOsiedla(w.strefa, lista) : null;
    const D = !siec ? null : p?.siec === siec && p.krawedzie === st.krawedzie ? p.D : drogiOsiedla(st, w.strefa, lista);
    if (sieciStref.size > 400) sieciStref.clear();
    sieciStref.set(k, { krawedzie: st.krawedzie, rew: rewSieci, siec, D });
    return D;
  }
  /** Od czego zaczyna strefa `k` po zmianie dróg: { poziom, kz (klucz ziarna układu), pop (poprzednia strefa) }. */
  function startStrefy(W, k, strefa, usuniete, gotowe) {
    let poziom = gotowe ? strefa.poziom : 1, kz = k, pop = null;
    if (!gotowe && !W.pamiec[k]) {
      const ramka = ramkaStrefy(strefa);
      pop = ramka ? poprzedniaStrefa(W, usuniete, strefa.typ, ramka) : null;
      if (pop && wersjaDrog(k)) pop.poziom = poziomDocelowy(W.strefy[pop.klucz]);       // przerwane ulepszenie: strefa jest już na poziomie, do którego szła
      if (pop) { poziom = Math.max(1, Math.min(pop.poziom, strefa.poziom)); if (poziom === pop.poziom) kz = pop.klucz; }
    }
    return { poziom, kz, pop };
  }
  /** Domy strefy `k` na początek: po postawieniu albo zburzeniu budowli zostają te, które stoją, w innej przebudowie liczy się cały układ. */
  const domyStartowe = (W, k, { poziom, kz, pop }) => (pop && poziom === pop.poziom && budynkiPoBudowli(miasto, W, k, poziom, pop.klucz)) || budynkiPoziomu(miasto, k, poziom, kz) || [];
  /** Koniec bieżącej klatki. Strona bez klatek (karta w tle, mapa planety) też idzie dalej. */
  const nastepnaKlatka = () => Promise.race([czekajKlatek(1, false), new Promise((ok) => setTimeout(ok, 120))]);
  /** Praca w porcjach: wołane między krokami czeka na następną klatkę dopiero wtedy, gdy kroki tej klatki zajęły już `ms`. */
  const porcjami = (ms = 6) => { let od = performance.now(); return async () => { if (performance.now() - od < ms) return; await nastepnaKlatka(); od = performance.now(); }; };
  /**
   * PRZYGOTOWANIE obrazu polecenia, po jednej dzielnicy na klatkę: układ zabudowy i grunt każdej nowej strefy liczą się 30–100 ms, a przecięta
   * drogą okolica ma ich kilka. Wynik trafia do pamięci układów i gruntu, więc `przebudujObraz` tylko go podmienia. Do tego czasu
   * na ekranie stoi dawne miasto. Zła prognoza niczego nie psuje: `przebudujObraz` policzy brakującą strefę sam.
   */
  async function przygotujObraz(zmiany) {
    const W = wzrostW(), klatka = porcjami();
    for (const k of zmiany.strefy.dodane) {
      const w = strefaMiasta(miasto, k);
      if (!w) continue;
      let lista = w.budynki, pop = null;
      if (W) {
        const stara = W.pamiec[k] || W.strefy[k];
        if (stara?.e) lista = stara.e.filter((q) => !q.stary && q.st !== 6).map((q) => q.b);
        else { const start = startStrefy(W, k, w.strefa, zmiany.strefy.usuniete, false); pop = start.pop?.klucz; await klatka(); lista = domyStartowe(W, k, start); }
      }
      await klatka();
      // drogi osiedla: sieć i siatka w osobnych klatkach, grunt strefy zabiera gotowe
      if (wersjaDrog(k)) { siecOsiedla(w.strefa, lista); await klatka(); siatkaStrefy(miasto.stan, w.strefa, lista, miasto.stan.ziarno, true); await klatka(); }
      const g = gruntStrefyZPamieci(w.strefa, lista);
      for (const kaw of g.kawalki) { await klatka(); for (const krok of grunt.przygotuj(kaw, tarasyNaStart(k, pop))) { void krok; await klatka(); } }
    }
    if (zmiany.strefy.dodane.length) await nastepnaKlatka();
  }
  /** Latarnie dróg głównych: te same modele co w osiedlach, z dala od bram (`latarnieUlic.js`). Światło daje im pole `klasa` propa. */
  function latarnieDrogGlownych() {
    if (!L?.meble) return;
    const ujscia = [...listyDrog.keys()].flatMap((k) => siecStrefy(k)?.wjazdy ?? []);
    L.propyStref.set('latarnie-ulic', latarnieUlic(stanObrazu(), { stanUjsc: miasto.stan, ujscia, teren: miasto.teren || null, wysokosc: G ? wys : null }));
  }
  /** `opcje.porcje` — tablica, do której trafiają kawałki gruntu do przebudowania w następnych klatkach (bez niej od razu). */
  function przebudujObraz(zmiany, opcje = {}) {
    parki ||= utworzParki({ grunt, las: L });
    rewSieci++;
    const t0 = performance.now();
    const brudne = new Set();
    const K = zmiany.kawalkiDrog;
    for (const k of zmienObrzeza()) brudne.add(k);
    // na zboczu najpierw grunt: jego wysokość biorą kawałki, budynki i komórki tej samej zmiany
    const ramkaW = G ? G.zabudowa(miasto.stan, strefyZKsztaltem()) : null;
    G?.swiatloMiasta.drogi(stanObrazu(), G.teren, { zModelami: !!L?.meble });
    for (const k of odswiezMuryDzialek(ramkaW)) brudne.add(k);
    if (ramkaW) { for (const k of grunt.zmienionaWysokosc(ramkaW)) brudne.add(k); kom3D.zmienionaWysokosc(ramkaW); budynki?.zmienionaWysokosc(ramkaW); }
    odswiezPolaczenia();
    if (K.length) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const k of K) { const [ix, iy] = k.split(',').map(Number); x0 = Math.min(x0, ix * KAWALEK); y0 = Math.min(y0, iy * KAWALEK); x1 = Math.max(x1, (ix + 1) * KAWALEK); y1 = Math.max(y1, (iy + 1) * KAWALEK); }
      const wKawalkach = K.filter((k) => { const [ix, iy] = k.split(',').map(Number); return ix * KAWALEK >= -R_TERENU && (ix + 1) * KAWALEK <= R_TERENU && iy * KAWALEK >= -R_TERENU && (iy + 1) * KAWALEK <= R_TERENU; });
      const okno = { x0, y0, x1: x1 - 0.01, y1: y1 - 0.01 };
      // poziomy dróg: grunt tylko z dróg w gruncie (`widokGruntu` — bez poziomów ten sam stan), dziury wykopów w terenie,
      // mosty i tunele — składowe ze zmienionym podpisem (`mosty3D.js`)
      // budowa dróg dronami: drogi w budowie poza obrazem gruntu (stoją jako duch, `stanObrazu`)
      const sO = stanObrazu();
      const sG = widokGruntu(sO);
      const przejscia = przejsciaStanu(sG), ronda = rondaStanu(sG);
      const dane = terenJakoLaka(gruntMiasta(planGruntu(miasto, { R: R_TERENU, okno, przejscia, ronda, stan: sG }), { okno, bezTerenu: !!G }));
      // na planecie tunele mają własny obraz z prawdziwego gruntu (`G.tunele`), mosty dostają stan bez nich
      const sM = G ? bezTuneli(sO) : sO;
      grunt.ustawDrogi(mosty.zWykopami([...dane.kawalki, ...dodatkiDrog(sG, { okno, przejscia, ronda }).kawalki], sM), wKawalkach);
      for (const k of wKawalkach) brudne.add(k);
      for (const k of mosty.przebuduj(sM)) brudne.add(k);
      if (cyt.ustawBramy(szerBram())) S.cienKlatki = Math.max(S.cienKlatki, 2);
    }
    // tunel stoi na wysokościach gruntu, a ten zmienia też sama budowla postawiona obok
    if (G?.tunele && (K.length || ramkaW)) for (const k of G.tunele(stanObrazu(), grunt)) brudne.add(k);
    const tDrogi = performance.now();
    // komórki: przerysowane tylko strony, które się zmieniły (geometria albo malowanie)
    if (zmiany.komorki) {
      for (const k of zmiany.komorki.usuniete) kom3D.usunStrone(k);
      for (const k of zmiany.komorki.dodane) { const S = stronaKomorek(miasto, k); if (S) kom3D.dodajStrone(k, S); }
    }
    const dodaneB = [], usunieteB = [];
    // budowle osobne: rekordy partii ich modeli (zdjęcie kończy druk w toku)
    const zb = zmiany.budowle;
    if (zb) {
      for (const b of zb.usuniete) {
        if (parki.uklad(b.id)) {
          const q = parki.usun(b);
          for (const k of q.brudne) brudne.add(k);
          for (const r of q.rekordy) { budowleObrazu.delete(r.id); drukBudowli.delete(r.id); usunieteB.push(r); if (budynki) budynki.drukuj(r, null); }
          continue;
        }
        const r = budowleObrazu.get(b.id);
        if (!r) continue;
        budowleObrazu.delete(b.id); drukBudowli.delete(b.id); usunieteB.push(r);
        if (budynki) budynki.drukuj(r, null);
      }
      for (const b of zb.dodane) { if (!BUDOWLE[b.rodzaj]) continue;
        if (jestParkiem(b)) { const q = parki.dodaj(b, miasto.teren || null); for (const k of q.brudne) brudne.add(k); for (const r of q.rekordy) { budowleObrazu.set(r.id, r); dodaneB.push(r); } continue; }
        const r = rekordBudowli(b); budowleObrazu.set(b.id, r); dodaneB.push(r); }
    }
    for (const k of zmiany.strefy.usuniete) {
      listyDrog.delete(k); rozebrane.delete(k); kolejkaTarasow.delete(k);
      if (G) { G.tarasy(k, null); for (const c of grunt.ustawTarasy(k, null)) brudne.add(c); }
      for (const c of grunt.ustawStrefe(k, null)) brudne.add(c);
      const lista = budynkiStref.get(k);
      if (lista) { usunieteB.push(...lista); budynkiStref.delete(k); if (budynki) for (const b of lista) budynki.drukuj(b, null); }
      if (L) { L.propyStref.delete(k); L.propyStref.delete('podworka|' + k); if (L.propyWsz) L.propyWsz.delete(k); }
    }
    let tStrefGrunt = 0;
    // stopniowy wzrost: układ poziomu strefy, zmiany stref w stanie wzrostu (odwołanie budowy, nowe place, przebudowa obok)
    // P2 — przebudowa drogi (nowy klucz strefy): poprzednia strefa tego typu daje poziom min(jej poziom, sufit) i budynki do
    // przejęcia (przy tym samym poziomie układ z ziarnem jej klucza — bez przebudowy, gdy kształt się nie zmienił)
    const W = wzrostW(), listy = new Map(), poprzednie = new Map();
    if (W) {
      const nowe = [];
      for (const k of zmiany.strefy.dodane) {
        const w = strefaMiasta(miasto, k);
        if (!w || W.strefy[k]) continue;
        const start = startStrefy(W, k, w.strefa, zmiany.strefy.usuniete, opcje.gotowe), { poziom, pop } = start;
        const lista = domyStartowe(W, k, start);
        if (pop) poprzednie.set(k, pop.klucz);
        nowe.push({ klucz: k, typ: w.strefa.typ, budynki: lista.map((b) => ({ ...dlaWzrostu(b), b })), sufit: w.strefa.poziom, poziom, gotowa: !!opcje.gotowe, z: pop ? pop.klucz : null });
      }
      zastosujZmiany(W, { usuniete: zmiany.strefy.usuniete, dodane: nowe });
      for (const k of zmiany.strefy.dodane) if (W.strefy[k]) listy.set(k, W.strefy[k].e.map((q) => q.b));
    }
    for (const k of zmiany.strefy.dodane) {
      const w = strefaMiasta(miasto, k);
      if (!w) continue;
      const lista = listy.get(k) || w.budynki;
      const tz = performance.now();
      const cele = W ? celeWzrostu(W, k) : lista, g = gruntStrefyZPamieci(w.strefa, cele);
      // stare domy, które jeszcze stoją, dostają drogi w następnych klatkach (`przelewGruntu`)
      if (wersjaDrog(k)) { listyDrog.set(k, cele); if (W?.strefy[k]?.e.some((q) => q.stary && q.st !== 6)) (S.przelania ??= new Set()).add(k); }
      tStrefGrunt += performance.now() - tz;
      { const T0 = G && wersjaDrog(k) ? tarasyNaStart(k, poprzednie.get(k)) : null; if (T0) for (const c of wpiszTarasy(k, T0)) brudne.add(c); zlecTarasy(k); }
      for (const c of grunt.ustawStrefe(k, g.kawalki)) brudne.add(c);
      budynkiStref.set(k, lista);
      if (!W) dodaneB.push(...lista);
      else lista.forEach((b, i) => { if (widocznyWzrost(W, k, i, b)) dodaneB.push(b); });
      if (L) { (L.propyWsz || (L.propyWsz = new Map())).set(k, g.propy || []); L.propyStref.set(k, W ? filtrPropow(W, k, g.propy || []) : g.propy || []); }
    }
    if (K.length || ramkaW || zmiany.strefy.dodane.length || zmiany.strefy.usuniete.length) latarnieDrogGlownych();
    let lasR = null;
    if (L && (K.length || zmiany.strefy.dodane.length || zmiany.strefy.usuniete.length || (zb && (zb.dodane.length || zb.usuniete.length)))) {
      lasR = odswiezLas();
      if (ramkaW || zb || K.length || zmiany.strefy.dodane.length || zmiany.strefy.usuniete.length) odswiezPropy();
    }
    if (G) siatka3D.przesun(widok.x, widok.y, true);
    if (ramkaW) { odswiezWartosc(true); zlecTarasyWRamce(ramkaW); }
    if (TM && zmiany.budowle) {
      for (const b of zmiany.budowle.usuniete) TM.trawa.dzialki.delete(b.id);
      for (const b of zmiany.budowle.dodane) TM.trawa.dzialki.set(b.id, rogiBudowli(b));
    }
    const tStref = performance.now();
    grunt.porzucPrzygotowane();
    if (opcje.porcje) opcje.porcje.push(...brudne); else grunt.przebuduj([...brudne]);
    const tSiatki = performance.now();
    const bz = budynki ? budynki.zmien(dodaneB, usunieteB) : { partie: 0 };
    if (ramkaW || dodaneB.length || usunieteB.length || zmiany.strefy.dodane.length) odswiezCokoly();
    if (W || zmiany.strefy.usuniete.length) odswiezPlace();
    wysokosci.przebuduj(listyWysokosci());   // granica kamery 3D: dachy przy kamerze (po `zmien` — wysokość z postawionego modelu)
    const tBud = performance.now();
    S.cienKlatki = Math.max(S.cienKlatki, 2);
    return {
      drogiMs: +(tDrogi - t0).toFixed(1), strefyMs: +(tStref - tDrogi).toFixed(1), wypelnieniaMs: +tStrefGrunt.toFixed(1),
      siatkiMs: +(tSiatki - tStref).toFixed(1), budynkiMs: +(tBud - tSiatki).toFixed(1), kawalki: brudne.size, partie: bz.partie,
      budynkiDodane: dodaneB.length, budynkiUsuniete: usunieteB.length, ...(lasR ? { lasMs: lasR.ms, lasKomorki: lasR.komorki } : {})
    };
  }

  /**
   * Polecenie gracza: logika (`wykonaj`), przebudowa obrazu, klatka i koniec pracy GPU — pomiar od polecenia do gotowego
   * obrazu. Zwraca { ok, blad?, pomiar }.
   */
  // ------------------------------------------------------------------------------------------------ budowa dróg dronami

  /** Drogi stawiają drony (przycisk „Drogi”; tylko przy stopniowym wzroście — „od razu (dawne)” kładzie od razu). */
  const dronyDrog = () => S.drogi === 'drony' && S.wzrost === 'stopniowy';
  /** Po każdym poleceniu: zadania dopasowane do planu od nowa (zburzone, cofnięte — odwołane, drony wracają). */
  function przeliczZadaniaDrog() {
    for (const [id, z] of [...zadaniaDrog]) {
      const r = dopasujZadanie(miasto.stan, z);
      if (!r) { zadaniaDrog.delete(id); usunZadanie(BD, id); continue; }
      z.kr = r.kr; z.pol = r.pol;
      zmienZadanie(BD, id, { pol: r.pol });
    }
  }
  /** Stan planu do obrazu gruntu: bez dróg w budowie, ze starą drogą pod rondem w budowie (`stanObrazuDrog`). */
  function stanObrazu() { return zadaniaDrog.size ? stanObrazuDrog(miasto.stan, [...zadaniaDrog.values()]) : miasto.stan; }
  /** Duch: podgląd narzędzia i zamówione drogi (przed frontem dronów). */
  function odswiezDucha() {
    duch.ustaw({ podglad: S.duchPodglad, zadania: siatkiDrog.doObrazu(zadaniaDrog, BD, B_DUCH_ZAMOWIONA) });
  }
  /** Kawałki gruntu wokół osi (koniec budowy: grunt z drogą od nowa, łaty skrzyżowań na końcach). */
  function kawalkiOsi(p) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of p) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    const Z = 80;
    return kawalkiRamki({ x0: x0 - Z, y0: y0 - Z, x1: x1 + Z, y1: y1 + Z });
  }
  /** Droga położona (zdarzenie 'koniec' albo „od razu”): grunt z nią od nowa. */
  function polozDrogi(ids) {
    const K = new Set();
    for (const id of ids) { const z = zadaniaDrog.get(id); if (!z) continue; for (const k of kawalkiOsi(z.p)) K.add(k); zadaniaDrog.delete(id); }
    if (K.size) { przebudujObraz({ kawalkiDrog: [...K], strefy: { dodane: [], usuniete: [] } }); S.cienKlatki = Math.max(S.cienKlatki, 2); }
    siatkiDrog.zmiana(zadaniaDrog);
    odswiezDucha();
  }
  /** Wszystkie zadania od razu (przełączenie na „od razu”, wczytanie): drony do cytadeli, grunt z drogami. */
  function polozWszystkieDrogi() {
    const ids = [...zadaniaDrog.keys()];
    BD = nowaBudowaDrog();
    polozDrogi(ids);
  }
  /** Przycisk „Drogi: drony / od razu”. */
  function ustawDrogi(tryb) {
    if (tryb === 'drony' || tryb === 'odrazu') S.drogi = tryb;
    if (!dronyDrog() && zadaniaDrog.size) polozWszystkieDrogi();
    const el = $('w-drogi');
    if (el) {
      el.textContent = `Drogi: ${S.drogi === 'drony' ? 'drony' : 'od razu'}`;
      el.classList.toggle('wl', S.drogi === 'drony');
      el.disabled = S.wzrost !== 'stopniowy';
    }
    return S.drogi;
  }

  const pxPrzyDomu = (x, y) => skalaW(x, y) * Math.min(2, devicePixelRatio || 1);
  /** Przycisk „Budowa domów: sam druk / z kontenerem (próba)” i obok niego „Pokaż”, „Jeszcze raz”. */
  function ustawCiag(tak) {
    const wl = !!ciagB?.ustaw(tak), el = $('w-ciag');
    if (el) { el.textContent = `Budowa domów: ${wl ? 'z kontenerem (próba)' : 'sam druk'}`; el.classList.toggle('wl', wl); }
    for (const id of ['w-ciag-pokaz', 'w-ciag-raz']) if ($(id)) $(id).style.display = wl ? '' : 'none';
    return wl;
  }
  function pokazCiag() {
    const m = ciagB?.miejsce();
    if (!m) { pokazStan('Żaden dom nie czeka na budowę. „Jeszcze raz” odbuduje najbliższy.'); return false; }
    S.dolot = { x0: widok.x, y0: widok.y, d0: k3.st.d, x: m.x, y: m.y, d: Math.min(k3.st.d, 95), t0: null };
    return true;
  }
  function jeszczeRazCiag() {
    const b = ciagB?.jeszczeRaz();
    if (!b) { pokazStan(ciagB?.stats().t !== null ? 'Dom jeszcze się drukuje.' : 'W pobliżu nie ma domu, który można zbudować od nowa.'); return false; }
    budynki.drukuj(b, null); budynki.zmien([], [b]);
    wysokosci.przebuduj(listyWysokosci()); odswiezPlace(); ustawCiag(true); pokazCiag();
    return true;
  }
  /**
   * Przycisk „Animacja budowy: nowa / dawna”: jeden język budowania dróg i domów (`jezykBudowy.js`) albo poprzednia animacja.
   * Czeka na ocenę użytkownika; drogi w budowie kończą się przy przełączeniu od razu.
   */
  function ustawAnimacje(tryb) {
    if ((tryb === 'nowa' || tryb === 'dawna') && tryb !== S.animacja) {
      S.animacja = tryb;
      const W = wzrostW();
      if (W) {
        if (tryb === 'dawna') W.styl = 'dawny'; else delete W.styl;
        odswiezPlace();
        // druk w toku: materiał i wnętrza dostają opis tego samego stylu, którym jedzie już drukarka
        if (budynki) for (const [k, z] of Object.entries(W.strefy)) for (const i of Object.keys(z.druk)) if (z.druk[i].tp !== null && budynkiStref.get(k)?.[i]) budynki.drukuj(budynkiStref.get(k)[i], opisDruku(W, k, i));
      }
      if (zadaniaDrog.size) polozWszystkieDrogi(); else BD = nowaBudowaDrog();
    }
    const el = $('w-animacja');
    if (el) { el.textContent = `Animacja budowy: ${S.animacja}`; el.classList.toggle('wl', S.animacja === 'nowa'); }
    return S.animacja;
  }

  async function polecenie(p) {
    // polecenie trwa kilka klatek, następne czeka na swoją kolej
    while (S.zajety) await new Promise((ok) => S.kolejka.push(ok));
    S.zajety = true;
    try {
      const t0 = performance.now();
      const syncPrzed = S.pipelineSync;
      // `wykonaj` podmienia tablice w TYM SAMYM obiekcie `miasto.stan` — migawka to referencje tablic sprzed polecenia
      // cały stan, nie wybrane pola: to, czego tu zabraknie, `wartoscDrog` policzyłaby graczowi drugi raz
      const stanPrzed = { ...miasto.stan };
      const r = wykonaj(miasto, p);
      if (!r.ok) { pokazStan(r.blad, true); return { ok: false, blad: r.blad }; }
      // BUDŻET: koszt = przyrost wartości sieci dróg; brak środków — polecenie wycofane jak zbudowanie i cofnięcie w tej
      // samej chwili (bez klatki między), droga nie powstaje, pasek mówi dlaczego
      let koszt = 0;
      if (p.typ === 'cofnij') koszt = -zwrot(budzet);
      else {
        koszt = Math.max(0, wartoscDrog(miasto.stan) - wartoscDrog(stanPrzed));
        if (!stac(budzet, koszt)) {
          przebudujObraz(r.zmiany);
          const r2 = wykonaj(miasto, { typ: 'cofnij' });
          if (r2.ok) przebudujObraz(r2.zmiany);
          const blad = `Brak środków: ${opisPolecenia(p)} kosztuje ${kr(koszt)} kr, na koncie ${kr(budzet.konto)} kr.`;
          pokazStan(blad, true);
          return { ok: false, blad, koszt };
        }
        pobierz(budzet, koszt, { opis: opisPolecenia(p) });
        while (budzet.ksiega.length > miasto.historia.length) budzet.ksiega.shift();
      }
      const tModul = performance.now() - t0;
      // budowa dróg dronami: nowa droga — zadanie (w obrazie duch, drony z cytadeli); każde polecenie — zadania od nowa
      if (p.typ === 'droga' && dronyDrog()) {
        const os = drogaNaLamanej(miasto.stan, lamanaDrogi(p.ksztalt || 'prosta', p.punkty || []));
        if (os) { const id = dodajZadanie(BD, { p: os.os, pol: os.pol }); zadaniaDrog.set(id, { kr: os.kr, p: os.os, pol: os.pol, skosy: skosyKoncow(stanPrzed, os.os) }); }
      }
      // rondo też kładą drony: pierścień wzdłuż własnej osi, stare skrzyżowanie stoi do końca
      if (p.typ === 'rondo' && dronyDrog() && BD.styl !== 'dawny') {
        const z = zadanieRonda(stanPrzed, miasto.stan);
        if (z) zadaniaDrog.set(dodajZadanie(BD, { p: z.p, pol: z.pol, zamkniete: true }), z);
      }
      if (zadaniaDrog.size) przeliczZadaniaDrog();
      siatkiDrog.zmiana(zadaniaDrog);
      odswiezDucha();                             // zamówiona droga widoczna od razu, dzielnice przeliczają się w następnych klatkach
      await przygotujObraz(r.zmiany);
      const porcje = [], tKomit = performance.now(), czasy = przebudujObraz(r.zmiany, { porcje });
      czasy.komitMs = +(performance.now() - tKomit).toFixed(1);
      // budowla osobna przy stopniowym wzroście drukuje się od ziemi (linia druku w materiale tn-1, czas wzrostu)
      if (p.typ === 'budowla') for (const b of r.zmiany.budowle.dodane) drukujBudowle(b);
      if (p.typ === 'polaczenie') for (const q of r.zmiany.polaczenia.dodane) budujPolaczenie(q);
      odswiezDucha();
      const widacMs = +(performance.now() - t0).toFixed(1), klatka = porcjami();   // budowla i drogi są już w obrazie, grunt dochodzi kawałkami
      await nastepnaKlatka();
      for (const k of porcje) { await klatka(); const t = performance.now(); grunt.przebuduj([k]); czasy.siatkiMs = Math.max(czasy.siatkiMs, +(performance.now() - t).toFixed(1)); S.cienKlatki = Math.max(S.cienKlatki, 2); }
      const tCpu = performance.now() - t0;                     // cały obraz podany karcie; `obrazMs` niżej liczy też kolejkę karty
      await klatkaWymuszona();
      const tObraz = performance.now() - t0;
      const pomiar = {
        polecenie: p.typ, ...(p.klasa ? { klasa: p.klasa } : {}), ...(p.strefa ? { strefa: p.strefa } : {}),
        modulMs: +tModul.toFixed(1), ...czasy, cpuMs: +tCpu.toFixed(1), widacMs, porcji: porcje.length, obrazMs: +tObraz.toFixed(1),
        kawalkiDrog: r.zmiany.kawalkiDrog.length, strefyDodane: r.zmiany.strefy.dodane.length, strefyUsuniete: r.zmiany.strefy.usuniete.length,
        pipelineSync: S.pipelineSync - syncPrzed
      };
      pomiar.koszt = koszt;
      S.pomiary.push(pomiar);
      if (S.pomiary.length > 200) S.pomiary.shift();
      pokazStan(`${opisPolecenia(p)}${koszt > 0 ? ` za ${kr(koszt)} kr` : koszt < 0 ? ` — zwrot ${kr(-koszt)} kr` : ''}`, false, `obraz gotowy po ${Math.round(tObraz)} ms (logika ${Math.round(tModul)} ms, grunt i strefy ${Math.round(czasy.drogiMs + czasy.strefyMs + czasy.siatkiMs)} ms)`);
      return { ok: true, pomiar };
    } catch (e) {
      zglos(`Polecenie ${p?.typ}: ${e?.stack || e}`);
      return { ok: false, blad: String(e?.message || e) };
    } finally {
      S.zajety = false;
      pokazOsiedla();
      S.kolejka.shift()?.();
      // klik z czasu polecenia: po `then` narzędzia, które przestawia początek następnej drogi
      if (S.klikPotem) setTimeout(powtorzKlik, 0);
    }
  }
  const NAZWY = { droga: 'droga', usun: 'buldożer', klasa: 'zmiana klasy', rondo: 'rondo', wylej: 'wylanie strefy', prostokat: 'prostokąt strefy', cofnij: 'cofnięcie', budowla: 'budowa', osiedla: 'zmiana układu osiedli', usunPolaczenie: 'buldożer' };
  const opisPolecenia = (p) => p.typ === 'polaczenie' ? `budowa: ${POLACZENIA[p.rodzaj]?.nazwa || p.rodzaj}, ${Math.round(dlugoscPolaczenia(p.p))} m` : `${(p.typ === 'wylej' || p.typ === 'prostokat') && !p.strefa ? (p.typ === 'wylej' ? 'czyszczenie komórek' : 'czyszczenie prostokąta') : NAZWY[p.typ] || p.typ}${p.klasa ? ` (${p.klasa})` : ''}${p.strefa ? ` (${STREFY_BUDOWY[p.strefa]?.nazwa || p.strefa})` : ''}${p.typ === 'budowla' ? `: ${BUDOWLE[p.rodzaj]?.nazwa || p.rodzaj}` : ''}`;
  /** Czas druku budowli osobnej [s czasu wzrostu] (bez drukarek — sama linia druku od gruntu po dach). */
  const DRUK_BUDOWLI_S = DRUK_BUDOWLI.s;
  /** Druk nowej budowli: przy stopniowym wzroście i modelu tn-1 — linia od gruntu (tempo z wysokości modelu bez pary). */
  function drukujBudowle(b) {
    const W = wzrostW();
    if (!W || !budynki) return;
    // park to setki części: dzielą jeden druk (linia do najwyższej), a zieleń czeka ukryta i staje na końcu
    const park = jestParkiem(b), r = budowleObrazu.get(b.id), rosnie = (park ? parki.czesci(b.id) : r ? [r] : []).filter((q) => budynki.drukWidac(q));
    if (!rosnie.length) return;
    const h = Math.max(...rosnie.map((q) => budynki.wysokoscDla(q) || (park ? 3 : 30))), D = Object.assign(drukLinia(h + 1), { t0: W.czas, tempo: 1 / DRUK_BUDOWLI_S });
    const zapisz = (q, o) => { budynki.drukuj(q, D, o); drukBudowli.set(q.id, W.czas + DRUK_BUDOWLI_S + DRUK_BUDOWLI.zapas); };
    for (const q of rosnie) zapisz(q, { grupa: b.id });
    if (park) for (const q of budowleObrazu.values()) if (q.id.startsWith(`${b.id}/`) && !drukBudowli.has(q.id) && budynki.drukWidac(q)) zapisz(q, { ukryty: true });
    budynki.zmien([], []);
  }
  /** Koniec druku budowli (klatka wzrostu): linia doszła nad dach — rekord gotowy (para wraca). */
  function krokDrukuBudowli(czas) {
    if (!drukBudowli.size || !budynki) return;
    let gotowe = 0;
    for (const [id, koniec] of drukBudowli) {
      if (czas < koniec) continue;
      drukBudowli.delete(id);
      const r = budowleObrazu.get(id);
      if (r) { budynki.drukuj(r, null); gotowe++; }
    }
    if (!gotowe) return;
    budynki.zmien([], []);
    S.cienKlatki = Math.max(S.cienKlatki, 1);
  }

  // ------------------------------------------------------------------------------------------------ panel i narzędzia

  /** Dopisek podpowiedzi narzędzi dróg o poziomach (mosty, tunele). */
  const PODPOWIEDZ_POZIOMOW = ' M / N — poziom końca wyżej / niżej (most, tunel; pochylnia do 8% dojazdu i ulicy, 6% alei i arterii).';
  const PODPOWIEDZI = {
    'droga:prosta': 'Droga prosta — klik: początek, klik: koniec. Przyciąga się do końca początku drogi przy bramie, skrzyżowania i drogi, prowadnicy odstępu standardowego (kwartał pełnych komórek), potem do węzłów siatki; kierunek blisko osi siatki albo 45° — zablokowany. Esc / PPM — koniec ciągu.',
    'droga:luk': 'Łuk — klik: początek, klik: koniec, ruch kursora wygina łuk, klik: położenie.',
    'droga:krzywa': 'Krzywa — wciśnij LPM i prowadź kursor, puść: położenie (droga wygładzona).',
    rondo: 'Rondo — klik na skrzyżowaniu (albo drodze): pierścień ulicy, drogi w środku znikają, przecinające kończą się na pierścieniu.',
    strefa: 'Strefa — klik w komórkę: wylanie (wszystkie stykające się komórki tej strony drogi do skrzyżowań), przeciągnięcie: prostokąt komórek od–do; budynki drukują drukarki z cytadeli (przycisk „Wzrost”).',
    wyczysc: 'Czyszczenie — klik w komórkę: stykające się komórki tego samego typu po tej stronie drogi, przeciągnięcie: prostokąt komórek.',
    klasa: 'Zmiana klasy — klik na odcinek drogi: dostaje klasę wybraną w grupie Droga.',
    buldozer: 'Buldożer — klik na odcinek drogi między skrzyżowaniami (rondo znika w całości), klik w budowlę — zburzenie budowli. Most nad drogą — bierze most; Shift — droga niżej (pod mostem, tunel).',
    budowla: 'Budowla — wskaż miejsce przy drodze: działka przyciąga się frontem do najbliższej drogi po stronie kursora (boki na liniach siatki), zielona — można stawiać, czerwona — kolizja; klik: budowa (koszt z budżetu). Strefy pod budowlą znikają, las jest wycinany. Buldożer klikiem w budowlę ją zburzy.',
    polaczenie: 'Kliknij ulicę, źródło albo linię, potem punkty trasy. Klik w ulicę, źródło albo inną linię kończy. Prawy przycisk cofa punkt, Esc przerywa.',
    widok: 'Rozglądanie — przeciąganie przesuwa widok, kółko przybliża, Q / E obraca widok o 90°.',
    widok3D: 'Rozglądanie (kamera swobodna 3D) — LPM / ŚPM: przesuw, PPM: obrót i pochylenie wokół punktu gruntu, kółko przybliża do kursora, Q / E obraca płynnie, K — kamera gry.'
  };
  function pokazPodpowiedz() {
    const k = S.narzedzie === 'droga' ? `droga:${S.ksztalt}` : S.narzedzie === 'strefa' && S.strefa === 'wyczysc' ? 'wyczysc' : S.narzedzie === 'widok' && tryb3D() ? 'widok3D' : S.narzedzie;
    $('podpowiedz').textContent = (PODPOWIEDZI[k] || '') + (S.narzedzie === 'droga' ? PODPOWIEDZ_POZIOMOW : '');
  }
  /** Komunikat dla gracza `t`; liczby (`technicznie` i stan miasta) widać tylko w dawnym panelu, pasek bierze samą treść bez `.techniczne`. */
  function pokazStan(t, blad = false, technicznie = '', nowy = true) {
    S.komunikat = t; S.blad = blad;
    if (nowy) $('stan').dataset.nr = S.nrKomunikatu = (S.nrKomunikatu || 0) + 1;   // ten sam tekst drugi raz to nowy komunikat, odświeżenie liczb nie
    const L = liczbyMiasta(miasto);
    const el = $('stan');
    el.innerHTML = '';
    const a = document.createElement('span');
    a.textContent = t;
    if (blad) a.className = 'blad';
    const W = wzrostW(), LW = W ? liczbyWzrostu(W) : null;
    const liczby = document.createElement('span');
    liczby.className = 'techniczne';
    el.append(a, liczby);
    liczby.append(document.createTextNode(`${technicznie ? ` — ${technicznie}` : ''} · drogi ${L.drogiKm} km · strefy ${L.strefy} · budynki ${LW ? LW.dzialki.gotowe : L.budynki}${LW && LW.dzialki.czeka + LW.dzialki.druk ? ` · w budowie ${LW.dzialki.czeka + LW.dzialki.druk} · drukarki ${WZROST.drukarki - LW.drukarki.dok} / ${WZROST.drukarki}` : ''}${LW?.rusztowania ? ` · w przebudowie ${LW.rusztowania}` : ''}`));
  }
  function ustawNarzedzie(n, opcje = {}) {
    S.narzedzie = n;
    Object.assign(S, opcje);
    S.start = null; S.koniec = null; S.slad = null; S.wcisk = null; S.trasa = null;
    if (n !== 'widok' && S.wybrany) zaznaczBudynek(null);
    if (n !== 'widok') zaznaczAgenta(null);
    for (const b of document.querySelectorAll('#g-klasa button')) b.classList.toggle('wl', b.dataset.klasa === S.klasa && (n === 'droga' || n === 'klasa'));
    for (const b of document.querySelectorAll('#g-ksztalt button')) b.classList.toggle('wl', n === 'droga' && b.dataset.ksztalt === S.ksztalt);
    for (const b of document.querySelectorAll('#g-rondo button')) b.classList.toggle('wl', n === 'rondo' && b.dataset.rondo === S.rondo);
    for (const b of document.querySelectorAll('#g-strefa button')) b.classList.toggle('wl', n === 'strefa' && b.dataset.strefa === S.strefa);
    for (const b of document.querySelectorAll('#g-budowle button')) b.classList.toggle('wl', (n === 'budowla' && b.dataset.budowla === S.budowla) || (n === 'polaczenie' && b.dataset.budowla === S.rodzajPol));
    $('n-klasa').classList.toggle('wl', n === 'klasa');
    $('n-buldozer').classList.toggle('wl', n === 'buldozer');
    $('w-przesun').classList.toggle('wl', n === 'widok');
    $('n-siatka').classList.toggle('wl', S.siatka);
    siatka3D.pokaz(S.siatka && (n === 'droga' || n === 'rondo' || n === 'budowla'));
    kom3D.pokaz(n === 'droga' || n === 'rondo' || n === 'strefa' || n === 'budowla');
    nakl.pokazStrefy(false);
    pokazPodpowiedz();
    // poziomy dróg: przyciski poziomu aktywne przy narzędziu drogi; kursor na płaszczyźnie poziomu narzędzia
    pokazPoziom();
    $('g-poziom')?.classList.toggle('nieaktywne', n !== 'droga');
    if (S.mysz) S.kursor = gruntPod(S.mysz[0], S.mysz[1], zKursora());
    odswiezPodglad();
  }
  for (const b of document.querySelectorAll('#g-klasa button')) b.addEventListener('click', (e) => { ustawNarzedzie(S.narzedzie === 'klasa' ? 'klasa' : 'droga', { klasa: b.dataset.klasa }); e.currentTarget.blur(); });
  for (const b of document.querySelectorAll('#g-ksztalt button')) b.addEventListener('click', (e) => { ustawNarzedzie('droga', { ksztalt: b.dataset.ksztalt }); e.currentTarget.blur(); });
  for (const b of document.querySelectorAll('#g-rondo button')) b.addEventListener('click', (e) => { ustawNarzedzie('rondo', { rondo: b.dataset.rondo }); e.currentTarget.blur(); });
  for (const b of document.querySelectorAll('#g-strefa button')) b.addEventListener('click', (e) => { ustawNarzedzie('strefa', { strefa: b.dataset.strefa }); e.currentTarget.blur(); });
  // budowle osobne: przyciski z katalogu (`BUDOWLE`) — pasek budowy klika je jak resztę dawnego panelu
  {
    const g = $('g-budowle');
    if (g) for (const r of RODZAJE_BUDOWLI) {
      const k = BUDOWLE[r], b = document.createElement('button');
      b.dataset.budowla = r; b.textContent = k.nazwa;
      b.title = `${k.nazwa} (${k.opis}) — działka ${k.dl} × ${k.gl} m, ${kr(k.koszt)} kr, utrzymanie ${kr(k.utrzymanie)} kr / mies.`;
      b.addEventListener('click', (e) => { ustawNarzedzie('budowla', { budowla: r }); e.currentTarget.blur(); });
      g.append(b);
    }
  }
  for (const [r, k] of Object.entries(POLACZENIA)) {
    const b = document.createElement('button');
    b.dataset.budowla = r; b.textContent = k.nazwa; b.title = `${k.nazwa} — ${kr(k.zaMetr)} kr za metr`;
    b.addEventListener('click', (e) => { ustawNarzedzie('polaczenie', { rodzajPol: r }); e.currentTarget.blur(); });
    $('g-budowle')?.append(b);
  }
  $('n-klasa').addEventListener('click', (e) => { ustawNarzedzie('klasa'); e.currentTarget.blur(); });
  $('n-buldozer').addEventListener('click', (e) => { ustawNarzedzie('buldozer'); e.currentTarget.blur(); });
  $('n-cofnij').addEventListener('click', (e) => { polecenie({ typ: 'cofnij' }).then(() => odswiezPodglad()); e.currentTarget.blur(); });
  // NIEBO NOCĄ (tylko na planecie): trzy wersje czekają na wybór użytkownika, potem zostaje jedna, a przycisk znika
  if (G?.ustawNieboNocy && $('w-niebo')) {
    const el = $('w-niebo'), KLUCZ = 'hullfall.budowa.nieboNoca';
    const ustaw = (k) => { G.ustawNieboNocy(k); el.textContent = `Niebo nocą: ${NIEBA[k].nazwa}`; };
    let k0 = null; try { k0 = localStorage.getItem(KLUCZ); } catch { /* bez pamięci */ }
    ustaw(NIEBA[k0] ? k0 : NIEBO_DOMYSLNE); el.style.display = '';
    el.addEventListener('click', (e) => {
      const l = Object.keys(NIEBA), k = l[(l.indexOf(G.nieboNocy.wersja) + 1) % l.length];
      ustaw(k); try { localStorage.setItem(KLUCZ, k); } catch { /* wybór tylko do końca tej wizyty */ }
      e.currentTarget.blur();
    });
  }
  $('w-pora').addEventListener('click', (e) => { przelaczPore(); e.currentTarget.blur(); });
  if (!SWIATLO_PLANETY || G) $('w-zachod').style.display = 'none';
  // PROMIENIE SŁOŃCA na planecie: siła czeka na wybór użytkownika, potem zostaje jedna wartość, a przycisk znika
  if (G?.promienie) {
    const el = $('w-promienie'), KLUCZ = 'hullfall.budowa.promienie', { wersje, stan } = G.promienie;
    const ustaw = (k) => { G.promienie.ustawWersje(k); el.textContent = `Promienie Słońca: ${wersje[k].nazwa}`; el.classList.toggle('wl', k !== 'wylaczone'); };
    let k0 = null; try { k0 = localStorage.getItem(KLUCZ); } catch { /* bez pamięci */ }
    el.title = 'Snopy światła z prześwitów w chmurach i między budynkami. Najmocniejsze rano i wieczorem, w południe ledwie widoczne. Klik zmienia na następne.';
    ustaw(wersje[k0] ? k0 : stan.wersja);
    el.addEventListener('click', () => {
      const l = Object.keys(wersje), k = l[(l.indexOf(stan.wersja) + 1) % l.length];
      ustaw(k); try { localStorage.setItem(KLUCZ, k); } catch { /* wybór tylko do końca tej wizyty */ }
      el.blur();
    });
  } else {
    if (!START_ORBITA) $('w-promienie').style.display = 'none';
    $('w-promienie').addEventListener('click', (e) => {
      const u = niebo.U.uPromienie;
      u.value = 1 - u.value;
      e.currentTarget.classList.toggle('wl', !!u.value);
      e.currentTarget.textContent = u.value ? 'Promienie: tak' : 'Promienie: nie';
      e.currentTarget.blur();
    });
  }
  $('w-zachod').addEventListener('click', (e) => {
    e.currentTarget.blur();
    if (!S.odsloniete || przejscie || S.kameraLotu || !SWIATLO_PLANETY || (ORB && hak.planeta?.tryb !== 'budowa')) return;
    if (zachod) { koniecZachodu(true); return; }
    const { az, el } = scenaApi.stan;
    zachod = { az, el, widok: { kamera: trybKamery, x: widok.x, y: widok.y, kurs: widok.kurs,
      d: k3.st.d, el: k3.st.el, zoom: widok.zoom, pora: S.pora } };
    // Schowaj pustą siatkę na czas podglądu. Trwające wytyczanie drogi zostaje nietknięte.
    if (S.narzedzie !== 'widok' && !S.start && !S.slad && !S.wcisk) {
      zachod.narzedzie = S.narzedzie;
      ustawNarzedzie('widok');
    }
    kierunekDnia(az, 9);
    // Po lądowaniu oś alei biegnie do bramy. Dalej od cytadeli zostaw środek wybranej dzielnicy.
    const c = miasto.stan.cytadela;
    const centrum = (widok.x - c.x) ** 2 + (widok.y - c.y) ** 2 < 200 ** 2;
    const bok = Math.min(0.38, Math.atan(0.25 * innerWidth / innerHeight));
    hak.setView({ kamera: 'swobodna', pora: 'dzien', kurs: az * DEG + bok, el: 4.5, d: 1550,
      x: centrum ? c.x : widok.x, y: centrum ? c.y : widok.y });
    e.currentTarget.textContent = 'Przywróć widok';
    e.currentTarget.classList.add('wl');
  });
  /** Przycisk „Budynki z bliska: nowe / dawne” — porównanie modelu „z bliska” ze skorupą (dawne = zawsze skorupa). */
  function ustawBliska(tryb) {
    const t = budynki ? budynki.ustawTrybBliska(tryb) : 'dawne';
    $('w-bliska').textContent = `Budynki z bliska: ${t}`;
    $('w-bliska').classList.toggle('wl', t === 'nowe');
    S.cienKlatki = Math.max(S.cienKlatki, 1);
    return t;
  }
  /** Przycisk „Światło miasta: nowe / dawne” (do oceny, potem zostaje jedno). Na płaskiej stronie zawsze dawne. */
  function ustawSwiatloMiasta(tryb) {
    const nowe = !!G && G.swiatloMiasta.wlacz(tryb !== 'dawne');
    $('w-swiatlo').textContent = `Światło miasta: ${nowe ? 'nowe' : 'dawne'}`;
    $('w-swiatlo').classList.toggle('wl', nowe);
    return nowe ? 'nowe' : 'dawne';
  }
  $('w-swiatlo').addEventListener('click', (e) => { ustawSwiatloMiasta(G?.swiatloMiasta.wlaczone ? 'dawne' : 'nowe'); e.currentTarget.blur(); });
  if (!G) $('w-swiatlo').style.display = 'none';
  /** Przycisk „Materiał budynków: nowy / dawny” (do oceny, potem zostaje jeden). Jeden uniform, bez kompilacji. */
  function ustawMaterialBudynkow(tryb) {
    const nowy = tryb !== 'dawny';
    FAKTURA_U.wl.value = nowy ? 1 : 0;
    $('w-material').textContent = `Materiał budynków: ${nowy ? 'nowy' : 'dawny'}`;
    $('w-material').classList.toggle('wl', nowy);
    return nowy ? 'nowy' : 'dawny';
  }
  $('w-material').addEventListener('click', (e) => { ustawMaterialBudynkow(FAKTURA_U.wl.value > 0 ? 'dawny' : 'nowy'); e.currentTarget.blur(); });
  /** Przycisk „Ulica: nowa / dawna” (do oceny, potem zostaje jedna). Jeden uniform, bez kompilacji. */
  function ustawUlice(tryb) {
    const nowa = !!teksturyUlicy && tryb !== 'dawna';
    ULICA_U.wl.value = nowa ? 1 : 0; ULICA_U.pom.value = tryb === 'plaska' ? 0 : 1;      // `plaska` — bez marszu w głąb, do porównań
    $('w-ulica').textContent = `Ulica: ${nowa ? 'nowa' : 'dawna'}`;
    $('w-ulica').classList.toggle('wl', nowa);
    return nowa ? 'nowa' : 'dawna';
  }
  $('w-ulica').addEventListener('click', (e) => { ustawUlice(ULICA_U.wl.value > 0 ? 'dawna' : 'nowa'); e.currentTarget.blur(); });
  if (!teksturyUlicy) ustawUlice('dawna');
  /** Przycisk „Detale budynków z bliska” (do oceny): trzeci, najgęstszy poziom modeli tuż przy kamerze. */
  function ustawDetale(tak) {
    budynki?.ustawTuz(tak);
    $('w-tuz').textContent = `Detale budynków z bliska: ${tak ? 'tak' : 'nie'}`;
    $('w-tuz').classList.toggle('wl', tak);
    S.cienKlatki = Math.max(S.cienKlatki, 2);
    return tak;
  }
  $('w-tuz').addEventListener('click', (e) => { ustawDetale(!$('w-tuz').classList.contains('wl')); e.currentTarget.blur(); });
  function ustawBloomDzien(tryb) {
    S.bloomDzien = tryb === 'slabszy' ? 'slabszy' : 'gra';
    $('w-bloom').textContent = `Bloom w dzień: ${S.bloomDzien === 'slabszy' ? 'słabszy' : 'jak w grze'}`;
    $('w-bloom').classList.toggle('wl', S.bloomDzien === 'slabszy');
    progBloomu();
    return S.bloomDzien;
  }
  $('w-bloom').addEventListener('click', (e) => { ustawBloomDzien(S.bloomDzien === 'slabszy' ? 'gra' : 'slabszy'); e.currentTarget.blur(); });
  /** Przycisk „Szkło w mieście: nowe / dawne” (do oceny, potem zostaje jedno). Sklepienia galerii przestają rzucać cień, stąd nowa mapa cienia. */
  function ustawSzklo(tryb) {
    const nowe = budynki ? budynki.ustawSzklo(tryb !== 'dawne') : false;
    $('w-szklo').textContent = `Szkło w mieście: ${nowe ? 'nowe' : 'dawne'}`;
    $('w-szklo').classList.toggle('wl', nowe);
    S.szklo = nowe ? 'nowe' : 'dawne';
    S.cienKlatki = Math.max(S.cienKlatki, 2);
    return S.szklo;
  }
  /** Przycisk „Rysowanie domów” (próba do oceny): pula grup (`grupyTn.js`) albo dawne partie. Pierwsze włączenie wczytuje pulę, to kilka sekund. */
  async function ustawRysowanie(nowe) {
    const g = $('w-grupy'); if (g.disabled) return S.rysowanie; g.disabled = true; g.textContent = 'Rysowanie domów: wczytuję…';
    try { await hak.grupy(nowe ? 'od-nowa' : false); S.rysowanie = nowe ? 'nowe' : 'dawne'; } catch (e) { zglos(`Rysowanie domów: ${e?.stack || e}`); S.rysowanie = 'dawne'; }
    g.disabled = false; g.textContent = `Rysowanie domów: ${S.rysowanie}`; g.classList.toggle('wl', S.rysowanie === 'nowe'); return S.rysowanie;
  }
  $('w-grupy').addEventListener('click', (e) => { ustawRysowanie(S.rysowanie !== 'nowe'); e.currentTarget.blur(); });
  // Ogromne miasto do oceny rysowania (`scripts/miasto-probne.mjs`): plik leży poza gitem. Zegar staje na czas wczytywania i tak zostaje: życie 20 tys. domów liczone w tym samym wątku wydłużało je do ponad minuty.
  const OGROMNE = '/.tmp/miasto-grupy/ogromne-tn.json', wO = $('w-ogromne');
  wO.hidden = !!G;
  wO.addEventListener('click', async (e) => {
    e.currentTarget.blur(); if (wO.disabled) return; wO.disabled = true; wO.textContent = 'Wczytuję ogromne miasto…';
    try { const o = await fetch(OGROMNE); if (!o.ok) throw new Error('nie ma pliku, zrób go: node scripts/miasto-probne.mjs --bok 48 --out .tmp/miasto-grupy/ogromne-tn.json'); const d = await o.json(); hak.konto(1e12); hak.czas({ predkosc: 0 }); await hak.wczytaj(d); hak.czas({ predkosc: 0 }); await hak.zestawStrefy('biurowa', 'terranova-biura'); if (S.rysowanie === 'nowe') await ustawRysowanie(true); } catch (x) { zglos(`Ogromne miasto: ${x?.stack || x}`); }
    wO.disabled = false; wO.textContent = 'Wczytaj ogromne miasto';
  });
  $('w-szklo').addEventListener('click', (e) => { ustawSzklo(S.szklo === 'dawne' ? 'nowe' : 'dawne'); e.currentTarget.blur(); });
  /**
   * Przycisk „Osiedla: z drogami / dawne”: strefy z drogami wewnętrznymi, chodnikami i podjazdami (`stan.osiedla`, polecenie logiki — zapis, cofnij)
   * albo dawny układ. Stare miasto z zapisu zostaje dawne, aż gracz przełączy. Tymczasowy: czeka na ocenę użytkownika w grze.
   */
  function pokazOsiedla() {
    const el = $('w-osiedla'), tak = !!miasto.stan.osiedla, napis = `Osiedla: ${tak ? 'z drogami' : 'dawne'}`;
    if (el && el.textContent !== napis) { el.textContent = napis; el.classList.toggle('wl', tak); }
    return tak;
  }
  const ustawOsiedla = (wlacz) => polecenie({ typ: 'osiedla', wlacz: !!wlacz });
  /** Przycisk „Mieszkaniowa: Terra Nova / megamiasto” — zestaw obrazu strefy mieszkaniowej (`ZESTAWY_STREF`). */
  const ustawZestawMieszkaniowej = (nazwa) => ustawZestawStrefy('mieszkaniowa', nazwa);
  const zestawZadania = {};
  /** Przycisk zestawu typu strefy: id przycisku i podpis. */
  const PRZYCISKI_ZESTAWOW = { mieszkaniowa: ['w-zestaw', 'Mieszkaniowa'], handlowa: ['w-zestaw-handel', 'Handlowa'], przemyslowa: ['w-zestaw-przemysl', 'Przemysłowa'], biurowa: ['w-zestaw-biura', 'Biurowa'] };
  /**
   * Zestaw obrazu typu strefy (`ZESTAWY_STREF`): zestaw tn-1 wczytuje budowle przy pierwszym wyborze w tle (wspólny materiał —
   * bez nowych pipeline'ów); zestaw na tablicach tekstur spoza domyślnych (wypiekana Terra Nova) — przy pierwszym wyborze
   * pod KURTYNĄ (nowy materiał: kompilacja w celu passa obiema kamerami i klatki cienia zasłonięte, jak przy starcie).
   * Zestaw ze `styl` ma własny układ strefy — styl zabudowy w stanie miasta (polecenie logiki; zapis, cofnij).
   */
  async function ustawZestawStrefy(typ, nazwa) {
    const zz = ZESTAWY_STREF[typ] || {};
    // ostatni wybór typu strefy: domyślny zestaw wczytuje się w tle po starcie — wybór zrobiony w tym czasie nie może zostać
    // nadpisany, gdy tło skończy (przełączenie, które przestało być ostatnim, nic nie zmienia)
    const nr = (zestawZadania[typ] = (zestawZadania[typ] || 0) + 1);
    if (zz[nazwa]?.umowa === 'tn-1') pokazStan(`Wczytuję budowle zestawu „${zz[nazwa].nazwa}”…`);
    const kurtynaZestawu = !!(budynki && budynki.potrzebaRozgrzewki(typ, nazwa));
    const odsl = S.odsloniete;
    if (kurtynaZestawu) { S.odsloniete = false; $('kurtyna').classList.remove('gotowe'); kurtyna(`wczytuję zestaw „${zz[nazwa].nazwa}”…`); }
    let r;
    try {
      r = budynki ? await budynki.ustawZestaw(typ, nazwa, () => zestawZadania[typ] === nr) : { zestaw: null };
      if (r.porzucone) return r;
      if (kurtynaZestawu && r.rozgrzej?.length) {
        kurtyna('kompilacja shaderów zestawu…');
        scena.updateMatrixWorld(true);
        const przywroc = budynki.wymusInstancje();
        if (G) await G.rozgrzej();
        // cel passa tylko na czas ZLECENIA kompilacji (compileAsync czyta go synchronicznie): pętla klatek działa dalej i
        // nie może rysować z podstawionym celem w trakcie `await` (walidacja WebGPU: „output” pisany i czytany naraz)
        const poprz = renderer.getRenderTarget();
        let kompilacje = [];
        if (!G) try {
          renderer.setRenderTarget(scenePass.renderTarget);
          kompilacje = [compileAsyncNaCelu(renderer, scena, k3.kam), compileAsyncNaCelu(renderer, scena, kam)];
        } finally { renderer.setRenderTarget(poprz); }
        await Promise.all(kompilacje);
        S.cienKlatki = Math.max(S.cienKlatki, 2);
        await czekajKlatek(3);
        przywroc();
        S.cienKlatki = Math.max(S.cienKlatki, 2);
        await czekajKlatek(2);
      }
    } finally {
      if (kurtynaZestawu) { S.odsloniete = odsl; $('kurtyna').classList.add('gotowe'); }
    }
    const z = r.zestaw && zz[r.zestaw];
    const [idP, podpis] = PRZYCISKI_ZESTAWOW[typ] || [];
    if (idP && $(idP)) {
      $(idP).textContent = `${podpis}: ${z ? z.nazwa : '—'}`;
      $(idP).classList.toggle('wl', !!r.zestaw && r.zestaw !== 'megamiasto' && r.zestaw !== 'dawne');
    }
    S.cienKlatki = Math.max(S.cienKlatki, 2);
    // zestaw z własnym układem strefy (Terra Nova — nowe, Terra Nova — handel): styl zabudowy w stanie miasta (strefy tego
    // typu przelewają się jak przy każdej zmianie); pozostałe zestawy — dawny układ
    const styl = (z && z.styl) || null;
    if ((miasto.stan.zabudowa?.[typ] ?? null) !== styl) r.uklad = await polecenie({ typ: 'zabudowa', strefa: typ, styl });
    else wysokosci.przebuduj(listyWysokosci());   // inne modele — inne wysokości dachów (granica kamery 3D)
    return r;
  }
  // przycisk przechodzi po zestawach w kolejności katalogu: Terra Nova — nowe (tn-1, domyślny) → Terra Nova (wypiek) → megamiasto
  $('w-zestaw').addEventListener('click', (e) => {
    const k = Object.keys(ZESTAWY_STREF.mieszkaniowa), i = k.indexOf(budynki ? budynki.zestaw('mieszkaniowa') : k[0]);
    ustawZestawMieszkaniowej(k[(i + 1) % k.length]);
    e.currentTarget.blur();
  });
  // handlowa: dawne bryły → Terra Nova — handel (ekrany, neony, witryny; do czasu budowli z generatora — bryły zastępcze)
  $('w-zestaw-handel')?.addEventListener('click', (e) => {
    const k = Object.keys(ZESTAWY_STREF.handlowa), i = k.indexOf(budynki ? budynki.zestaw('handlowa') : k[0]);
    ustawZestawStrefy('handlowa', k[(i + 1) % k.length]);
    e.currentTarget.blur();
  });
  // przemysłowa: Terra Nova — fabryki (domyślny) → dawne place składowe
  $('w-zestaw-przemysl')?.addEventListener('click', (e) => {
    const k = Object.keys(ZESTAWY_STREF.przemyslowa), i = k.indexOf(budynki ? budynki.zestaw('przemyslowa') : k[0]);
    ustawZestawStrefy('przemyslowa', k[(i + 1) % k.length]);
    e.currentTarget.blur();
  });
  // biurowa: białe biurowce Terra Novy ↔ dawne wieże z neonami; napis na starcie z zestawu domyślnego (pierwszego na liście)
  if ($('w-zestaw-biura')) {
    const [k0] = Object.keys(ZESTAWY_STREF.biurowa);
    $('w-zestaw-biura').textContent = 'Biurowa: ' + ZESTAWY_STREF.biurowa[k0].nazwa;
    $('w-zestaw-biura').classList.toggle('wl', k0 !== 'dawne');
  }
  $('w-zestaw-biura')?.addEventListener('click', (e) => {
    const k = Object.keys(ZESTAWY_STREF.biurowa), i = k.indexOf(budynki ? budynki.zestaw('biurowa') : k[0]);
    ustawZestawStrefy('biurowa', k[(i + 1) % k.length]);
    e.currentTarget.blur();
  });
  $('w-osiedla')?.addEventListener('click', (e) => { ustawOsiedla(!miasto.stan.osiedla); e.currentTarget.blur(); });
  $('w-bliska').addEventListener('click', (e) => { ustawBliska(budynki && budynki.stats().bliska.tryb === 'nowe' ? 'dawne' : 'nowe'); e.currentTarget.blur(); });
  for (const b of document.querySelectorAll('#g-czas button')) b.addEventListener('click', (e) => { ustawPredkosc(b.dataset.predkosc); e.currentTarget.blur(); });
  $('w-wzrost')?.addEventListener('click', (e) => { ustawWzrost(S.wzrost === 'stopniowy' ? 'odrazu' : 'stopniowy'); e.currentTarget.blur(); });
  $('w-drogi')?.addEventListener('click', (e) => { ustawDrogi(S.drogi === 'drony' ? 'odrazu' : 'drony'); e.currentTarget.blur(); });
  $('w-animacja')?.addEventListener('click', (e) => { ustawAnimacje(S.animacja === 'nowa' ? 'dawna' : 'nowa'); e.currentTarget.blur(); });
  $('w-ciag')?.addEventListener('click', (e) => { ustawCiag(!ciagB?.ustaw()); e.currentTarget.blur(); });
  $('w-ciag-pokaz')?.addEventListener('click', (e) => { pokazCiag(); e.currentTarget.blur(); });
  $('w-ciag-raz')?.addEventListener('click', (e) => { jeszczeRazCiag(); e.currentTarget.blur(); });
  $('w-ulepszenie')?.addEventListener('click', (e) => { ustawUlepszenie(S.ulepszenie === 'rozbiorka' ? 'rusztowanie' : 'rozbiorka'); e.currentTarget.blur(); });
  $('w-cytadela').addEventListener('click', (e) => {
    // kadr nad cytadelą, środek 150 m wstecz od niej (za obrotem kamery — wieża nie zasłania środka ekranu)
    const f = przod();
    widok.x = miasto.stan.cytadela.x - f[0] * 150; widok.y = miasto.stan.cytadela.y - f[1] * 150; widok.zoom = ZOOM.start;
    if (tryb3D() && !przejscie) {
      k3.st.el = KADR_STARTU.el; k3.st.d = KADR_STARTU.d;
      widok.x = miasto.stan.cytadela.x + f[0] * KADR_STARTU.celStartu;
      widok.y = miasto.stan.cytadela.y + f[1] * KADR_STARTU.celStartu;
    }
    ustawKamere(); e.currentTarget.blur();
  });
  $('w-kamera')?.addEventListener('click', (e) => { przelaczKamere(trybKamery === 'swobodna' ? 'gra' : 'swobodna'); e.currentTarget.blur(); });
  $('w-przesun').addEventListener('click', (e) => { ustawNarzedzie('widok'); e.currentTarget.blur(); });
  $('w-obrot-l').addEventListener('click', (e) => { obroc(-1); e.currentTarget.blur(); });
  $('w-obrot-p').addEventListener('click', (e) => { obroc(1); e.currentTarget.blur(); });
  $('n-siatka').addEventListener('click', (e) => { S.siatka = !S.siatka; ustawNarzedzie(S.narzedzie); e.currentTarget.blur(); });
  /** POZIOMY DRÓG: poziom narzędzia drogi o `d` (M / N, przyciski) — koniec odcinka przy kursorze; kursor na nowej płaszczyźnie. */
  function zmienPoziom(d) {
    S.poziom = ogranicz(S.poziom + d, POZIOMY.min, POZIOMY.max);
    pokazPoziom();
    if (S.mysz) S.kursor = gruntPod(S.mysz[0], S.mysz[1], zKursora());
    odswiezPodglad();
    return S.poziom;
  }
  function pokazPoziom() {
    const p = S.poziom, el = $('p-poziom');
    if (el) el.textContent = p === 0 ? 'grunt' : p > 0 ? `most +${p} (${zPoziomu(p)} m)` : `tunel −${-p} (${-zPoziomu(p)} m)`;
    $('p-wyzej')?.toggleAttribute('disabled', p >= POZIOMY.max);
    $('p-nizej')?.toggleAttribute('disabled', p <= POZIOMY.min);
  }
  $('p-wyzej')?.addEventListener('click', (e) => { if (S.narzedzie !== 'droga') ustawNarzedzie('droga'); zmienPoziom(1); e.currentTarget.blur(); });
  $('p-nizej')?.addEventListener('click', (e) => { if (S.narzedzie !== 'droga') ustawNarzedzie('droga'); zmienPoziom(-1); e.currentTarget.blur(); });

  // ------------------------------------------------------------------------------------------------ podgląd narzędzia

  /**
   * Przyciągnięcie kursora (koniec drogi): węzeł / krawędź sieci (promienie rosną przy oddaleniu, min. 14 px), potem
   * węzeł siatki — dla drogi prostej z blokadą kierunku od początku (osie siatki i przekątne 45°).
   */
  function przyciagnietyKursor() {
    if (!S.kursor) return null;
    const px = 14 / skalaKursora();
    const prosta = S.narzedzie === 'droga' && S.ksztalt === 'prosta' && S.start;
    const opcje = {
      start: prosta ? [S.start.x, S.start.y] : null, siatka: S.siatka ? miasto.stan.siatka : null,
      wezel: Math.max(22, px), krawedz: Math.max(14, px * 0.8),
      prowadnice: S.narzedzie === 'droga' ? S.klasa : null, progProwadnicy: Math.max(12, px)
    };
    // POZIOMY DRÓG: przyciąganie tylko do węzłów i dróg na poziomie narzędzia (bez poziomów w mieście — cały stan)
    const naPoziomie = (p, kursor) => {
      const w = widokNaWysokosci(miasto.stan, zPoziomu(p));
      const c = celPunktu(w, kursor, opcje);
      c.poziom = p; c.widok = w;
      return c;
    };
    let c = naPoziomie(S.narzedzie === 'droga' ? S.poziom : 0, S.kursor);
    // początek drogi bierze poziom drogi, do której się przyczepia: bez węzła i drogi na poziomie narzędzia — droga
    // widoczna pod kursorem na innym pełnym poziomie
    if (S.narzedzie === 'droga' && !S.start && S.mysz && S.promien && maPoziomy(miasto.stan) && c.wezel === undefined && c.krawedz === undefined && !c.naroznik) {
      const gora = podPromieniem()[0];
      const p = gora ? poziomZ(gora.z) : null;
      if (p !== null && p !== S.poziom && p >= POZIOMY.min && p <= POZIOMY.max) {
        const k = gruntPod(S.mysz[0], S.mysz[1], Math.max(0, zPoziomu(p)));
        gruntPod(S.mysz[0], S.mysz[1], zKursora());
        const c2 = k ? naPoziomie(p, k) : null;
        if (c2 && (c2.wezel !== undefined || c2.krawedz !== undefined || c2.naroznik)) c = c2;
      }
    }
    return c;
  }
  /** Zapis poziomu w etykiecie: 0, +1, −1. */
  const opisPoziomu = (p) => (p > 0 ? `+${p}` : p < 0 ? `−${-p}` : '0');
  const proc = (v) => `${(Math.round(v * 1000) / 10).toString().replace('.', ',')}%`;
  /** Klasy dróg przy punkcie przyciągnięcia (skrzyżowanie albo środek drogi) — kikut pochylni; null — wolny koniec. */
  function klasyPrzy(c) {
    if (!c) return null;
    if (c.wezel !== undefined) { const adj = sasiedztwoStanu(miasto.stan)[c.wezel]; return adj && adj.length >= 2 ? [S.klasa, ...adj.map((e) => miasto.stan.krawedzie[e].klasa)] : null; }
    if (c.krawedz !== undefined && c.widok) return [S.klasa, c.widok.krawedzie[c.krawedz].klasa];
    return null;
  }
  /**
   * POZIOMY DRÓG w podglądzie: łamana z wysokością rysunku (tunel — na gruncie), opis przy kursorze (poziom, pochylnia
   * w %), za stroma — blokada z najkrótszą długością (z płaskim kikutem przy skrzyżowaniu w gruncie, jak moduł).
   */
  function poziomPodgladu(p, cKonca) {
    const z0 = zPoziomu(S.start ? S.start.poziom || 0 : S.poziom), z1 = zPoziomu(S.poziom);
    let L = 0;
    for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    let s0 = 0, s1 = 0;
    if (z0 !== z1) {
      const kA = z0 === 0 ? klasyPrzy(S.start) : null, kB = z1 === 0 ? klasyPrzy(cKonca) : null;
      if (kA) s0 = dlugoscKikuta(kA);
      if (kB) s1 = dlugoscKikuta(kB);
    }
    const dz = Math.abs(z1 - z0), potrzeba = s0 + s1 + Math.ceil(dz / nachylenieKlasy(S.klasa));
    let zs = zLamanej(p, z0, z1, s0, s1), woda = '';
    if (G && miasto.teren) {
      const t = Math.min(z0, z1) < 0 ? trasaPrzezWzgorze(miasto.teren, p, S.klasa) : null, m = t || mostyNadWoda(miasto.teren, p, zs, S.klasa);
      if (t && !t.blad) return { p: t.pts.map((q) => [q[0], q[1], 0]), pR: t.pts.map((q, i) => [q[0], q[1], t.zs[i]]), opis: ' · tunel przez wzgórze', stromo: false };
      if (m.blad) woda = ` · ${m.blad}`; else { if (m.mosty) woda = m.mosty > 1 ? ` · ${m.mosty} mosty` : ' · most'; p = m.pts; zs = m.zs; }
    }
    const stromo = dz > 0 && L < potrzeba - 0.5;
    let opis = '';
    if (dz > 0) opis = stromo ? ` · za stromo: potrzeba ≥ ${potrzeba} m (najwięcej ${proc(nachylenieKlasy(S.klasa))})` : ` · poziom ${opisPoziomu(S.start ? S.start.poziom || 0 : 0)} → ${opisPoziomu(S.poziom)} · pochylnia ${proc(dz / Math.max(1e-6, L - s0 - s1))}`;
    else if (S.poziom !== 0) opis = ` · poziom ${opisPoziomu(S.poziom)}`;
    opis += woda;
    return { p: p.map((q, i) => [q[0], q[1], Math.max(0, zs[i])]), pR: p.map((q, i) => [q[0], q[1], zs[i]]), opis, stromo };
  }
  /** Obrysy tuneli pod ziemią (na gruncie) — przy narzędziach dróg, żeby dało się do nich dowiązać i je zburzyć. */
  function obrysyTuneli(pasy) {
    const st = miasto.stan;
    if (!maPoziomy(st)) return;
    const R = rodzajeKrawedzi(st);
    st.krawedzie.forEach((k, i) => {
      if (R[i] !== 2) return;
      const A = st.wezly[k.a], B = st.wezly[k.b], w = polSzerokosci(k.klasa);
      if (tryb3D()) {
        // 3D: obrys w odcinkach, grubość ~1,6 px z odległości każdego odcinka (z daleka nie znika, z bliska nie puchnie)
        const L = Math.hypot(B.x - A.x, B.y - A.y), n = Math.max(1, Math.min(48, Math.ceil(L / 40)));
        for (let j = 0; j < n; j++) {
          const a = [lerp(A.x, B.x, j / n), lerp(A.y, B.y, j / n)], b = [lerp(A.x, B.x, (j + 1) / n), lerp(A.y, B.y, (j + 1) / n)];
          const g = Math.max(0.25, 1.6 / skalaW((a[0] + b[0]) / 2, (a[1] + b[1]) / 2));
          pasy.push({ p: [a, b], l0: w - g, l1: w, c: B_TUNEL }, { p: [a, b], l0: -w, l1: -w + g, c: B_TUNEL });
        }
        return;
      }
      const g = Math.max(0.8, 1.6 / widok.zoom);
      pasy.push({ p: [[A.x, A.y], [B.x, B.y]], l0: w - g, l1: w, c: B_TUNEL }, { p: [[A.x, A.y], [B.x, B.y]], l0: -w, l1: -w + g, c: B_TUNEL });
    });
  }
  /** Środek ronda: skrzyżowanie w 40 m (moduł), inaczej węzeł siatki (gdy włączona). */
  function srodekRonda() {
    if (!S.kursor) return null;
    const st = miasto.stan;
    const w = najblizszyWezel(st, S.kursor[0], S.kursor[1], 40);
    if (w && sasiedztwoStanu(st)[w.id].length >= 3) return [st.wezly[w.id].x, st.wezly[w.id].y];
    return S.siatka ? wezelSiatki(st.siatka, S.kursor[0], S.kursor[1]) : [S.kursor[0], S.kursor[1]];
  }
  /** Punkt gruntu na ekranie [px]. */
  const naEkran = (x, y, z = 0) => {
    const v = new THREE.Vector3(x, y, z + wys(x, y)).project(aktywnaKamera());
    if (tryb3D() && (v.z > 1 || v.z < -1)) return null;     // 3D: punkt za kamerą albo za zasięgiem — bez etykiety
    return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight];
  };
  /** Etykieta przy kursorze: tekst `t` w punkcie ekranu (albo ukryta). */
  function etykieta(t, ekranXY) {
    const el = $('dlugosc');
    el.style.color = '';
    if (!t || !ekranXY) { el.style.display = 'none'; return; }
    el.textContent = t;
    el.style.display = 'block';
    el.style.left = `${ekranXY[0] + 16}px`;
    el.style.top = `${ekranXY[1] + 14}px`;
  }
  /** Etykieta długości drogi przy kursorze (oczka siatki i metry, blokada kierunku) albo odstępu standardowego. */
  function pokazDlugosc(c, ekranXY) {
    if (!c || S.narzedzie !== 'droga' || S.ksztalt === 'krzywa' || !ekranXY) { etykieta(null); return; }
    if (!S.start) { etykieta(c.prowadnica ? `odstęp standardowy · ${c.prowadnica.oczka} oczek · ${c.prowadnica.odstep} m${S.opisPoziomu || ''}` : S.opisPoziomu ? S.opisPoziomu.slice(3) : null, ekranXY); return; }
    const L = Math.hypot(c.x - S.start.x, c.y - S.start.y);
    if (L < 1) { etykieta(null); return; }
    const oczka = L / miasto.stan.siatka.oczko;
    // BUDŻET: koszt przy kursorze (cięciwa łuku — przybliżenie; poziom ze średniej końców), czerwony, gdy brakuje środków
    const koszt = kosztDrogi({ klasa: S.klasa, dlugosc: L, poziom: ((S.start.poziom || 0) + S.poziom) / 2 });
    etykieta(`${Math.abs(oczka - Math.round(oczka)) < 0.02 ? Math.round(oczka) : oczka.toFixed(1)} oczek · ${Math.round(L)} m · ${kr(koszt)} kr${c.blokada === 'os' ? ' · oś' : c.blokada === 'skos' ? ' · 45°' : ''}${S.opisPoziomu || ''}`, ekranXY);
    $('dlugosc').style.color = stac(budzet, koszt) ? '' : '#ff8a70';
  }
  function lamanaPodgladu() {
    const c = przyciagnietyKursor();
    if (!c || !S.start) return null;
    if (S.ksztalt === 'luk') {
      if (!S.koniec) return [[S.start.x, S.start.y], [c.x, c.y]];
      return lamanaDrogi('luk', [[S.start.x, S.start.y], [S.kursor[0], S.kursor[1]], [S.koniec.x, S.koniec.y]]);
    }
    return [[S.start.x, S.start.y], [c.x, c.y]];
  }
  /** Odcinki dróg (łańcuch pod kursorem) jako łamane — podgląd buldożera i zmiany klasy. */
  function lancuchPodKursorem() {
    if (!S.kursor) return null;
    // POZIOMY DRÓG: droga wskazana promieniem kursora — widoczna na wierzchu (most nad drogą), Shift — następna niżej
    // (droga pod mostem, tunel); bez poziomów w mieście — jak dotąd (najbliższa krawędź gruntu)
    let id = -1;
    S.wskazana = null;
    if (maPoziomy(miasto.stan) && S.promien) {
      const lista = podPromieniem();
      const h = lista[S.nizej && lista.length > 1 ? 1 : 0];
      if (h) { id = h.id; S.wskazana = h; }
    }
    if (id < 0) {
      const k = najblizszaKrawedz(miasto.stan, S.kursor[0], S.kursor[1], Math.max(40, 18 / skalaKursora()));
      if (!k) return null;
      id = k.id;
    }
    const kr = miasto.stan.krawedzie[id];
    const ids = kr.pierscien && kr.pierscien !== 'cytadela' ? miasto.stan.krawedzie.map((q, i) => (q.pierscien === kr.pierscien ? i : -1)).filter((i) => i >= 0) : lancuchKrawedzi(miasto.stan, id);
    return ids.map((i) => { const q = miasto.stan.krawedzie[i], A = miasto.stan.wezly[q.a], B = miasto.stan.wezly[q.b]; return { p: [[A.x, A.y, Math.max(0, zW(A))], [B.x, B.y, Math.max(0, zW(B))]], w: polSzerokosci(q.klasa) + 2, chroniona: !!q.chroniona || (S.narzedzie === 'klasa' && !!q.pierscien) }; });
  }
  /** Polecenie buldożera / zmiany klasy w miejscu wskazanej drogi (z wysokością przy poziomach). */
  function wskazanie() {
    lancuchPodKursorem();
    const w = S.wskazana;
    return w ? { x: w.x, y: w.y, z: w.z } : { x: S.kursor[0], y: S.kursor[1] };
  }
  /** Miejsce budowli narzędzia pod kursorem (dosunięcie do drogi, `dopasujBudowle`) albo null. */
  const miejsceBudowli = () => (S.kursor ? dopasujBudowle(miasto.stan, S.budowla, S.kursor[0], S.kursor[1], { siatka: S.siatka }) : null);
  /**
   * Następny punkt trasy linii albo rur pod kursorem: { p (trasa z nim), kotwica (ulica albo źródło), koniec, blad }. Klik w ulicę albo źródło
   * kończy trasę. Ulica tej samej części miasta niczego nie łączy, więc dalej od jej brzegu punkt jest zwykłym punktem po drodze.
   */
  function krokTrasy() {
    if (!S.kursor) return null;
    const k = dopasujKoniec(miasto.stan, S.kursor[0], S.kursor[1], S.rodzajPol), bylo = S.trasa || [];
    const trasa = (koniec, p, kotwica) => {
      const g = p.length > 1 ? geometriaTrasy({ id: '', rodzaj: S.rodzajPol, p }, S.terenPol ||= terenTrasy(miasto, gruntTrasy)) : null;
      return { p, kotwica, koniec, g, blad: g?.blad || null };
    };
    if (!k) return trasa(false, [...bylo, [S.kursor[0], S.kursor[1]]], null);
    const p = [...bylo, [k.x, k.y]];
    if (!bylo.length) return trasa(false, p, k);
    const pr = problemPolaczenia(miasto.stan, S.rodzajPol, p);
    if (pr && Math.hypot(k.x - S.kursor[0], k.y - S.kursor[1]) > 12) return trasa(false, [...bylo, [S.kursor[0], S.kursor[1]]], null);
    const q = trasa(true, p, k);
    return pr ? { ...q, blad: pr } : q;
  }
  /** Linia albo rura, którą zburzy buldożer: pod kursorem, gdy nie stoi on na ulicy ani na budowli. */
  function liniaBuldozera() {
    if (!S.kursor || !miasto.stan.polaczenia || budowlaPod(miasto.stan, S.kursor[0], S.kursor[1]) || najblizszaKrawedz(miasto.stan, S.kursor[0], S.kursor[1], 8)) return null;
    return polaczeniePod(miasto.stan, S.kursor[0], S.kursor[1], Math.max(10, 12 / skalaKursora()));
  }
  /** Trasa jako pasy podglądu; kawałki w ziemi ciemniejsze, słupy jako kółka. */
  function rysujTrase(g, p, c, drogi, znaczniki) {
    const cum = dlugosciTrasy(p);
    for (const o of g.odcinki) {
      const pp = [punktTrasy(p, cum, o.od)]; for (let i = 0; i < p.length; i++) if (cum[i] > o.od && cum[i] < o.do) pp.push(p[i]); pp.push(punktTrasy(p, cum, o.do));
      const [x, y] = pp[0]; drogi.push({ p: pp.map((q) => [q[0], q[1]]), w: Math.max(o.pod ? 0.6 : 1.3, (o.pod ? 1 : 1.7) / skalaW(x, y)), c: o.pod ? B_PROWADNICA : c });
    }
    for (const w of g.slupy) znaczniki.push({ x: w.x, y: w.y, z: 0, r: Math.max(3.5, 4 / skalaW(w.x, w.y)), c });
  }
  function odswiezPodglad() {
    const drogi = [], znaczniki = [], pasy = [], elipsy = [], wielokaty = [];
    const st = miasto.stan;
    if (S.narzedzie === 'droga') {
      const c = przyciagnietyKursor();
      // prowadnice odstępu standardowego przy kursorze (pierwszy punkt drogi): cienkie linie, przyciągnięta — mocniej
      if (S.kursor && !S.start) {
        for (const p of prowadniceOdstepu(st, S.kursor[0], S.kursor[1], S.klasa, { zasieg: Math.max(70, 60 / skalaKursora()), dl: Math.max(300, 260 / skalaKursora()) }).slice(0, 2)) {
          const tu = c && c.prowadnica && Math.abs((c.x - p.G[0]) * -p.d[1] + (c.y - p.G[1]) * p.d[0]) < 0.05;
          drogi.push({ p: [p.A, p.B], w: Math.max(0.7, (tu ? 1.6 : 0.9) / skalaW((p.A[0] + p.B[0]) / 2, (p.A[1] + p.B[1]) / 2)), c: tu ? B_PROWADNICA_TU : B_PROWADNICA });
        }
      }
      // poziomy dróg: znaczniki i podgląd na wysokości poziomu (tunel — na gruncie), opis pochylni przy kursorze
      const zc = c ? Math.max(0, zPoziomu(c.poziom || 0)) : 0;
      if (c && (c.wezel !== undefined || c.krawedz !== undefined)) znaczniki.push({ x: c.x, y: c.y, z: zc, r: Math.max(10, 9 / skalaW(c.x, c.y, zc)), c: B_ZNACZNIK });
      else if (c && c.prowadnica) znaczniki.push({ x: c.x, y: c.y, z: zc, r: Math.max(7, 7 / skalaW(c.x, c.y, zc)), c: B_PROWADNICA_TU });
      else if (c && c.siatka) znaczniki.push({ x: c.x, y: c.y, z: zc, r: Math.max(5, 5 / skalaW(c.x, c.y, zc)), c: B_SIATKA });
      let pz = null;
      if (S.ksztalt === 'krzywa' && S.slad && S.slad.length > 1) pz = poziomPodgladu(S.slad, c);
      else { const p = lamanaPodgladu(); if (p) pz = poziomPodgladu(p, c); }
      S.opisPoziomu = pz ? pz.opis : c && c.poziom ? ` · poziom ${opisPoziomu(c.poziom)}` : '';
      pokazDlugosc(c, c ? naEkran(c.x, c.y, zc) : null);
      // duch drogi na prawdziwej wysokości (most w górze, tunel pod ziemią — widać przez teren) zamiast płaskiego pasa
      S.duchPodglad = pz ? [{ skosy: skosyKoncow(miasto.stan, pz.pR), p: pz.pR, pol: polSzerokosci(S.klasa), c: pz.stromo ? B_DUCH_BLAD : B_DUCH }] : [];
      if (S.start) znaczniki.push({ x: S.start.x, y: S.start.y, z: Math.max(0, zPoziomu(S.start.poziom || 0)), r: Math.max(8, 7 / skalaW(S.start.x, S.start.y)), c: B_DROGA });
      if (S.koniec) znaczniki.push({ x: S.koniec.x, y: S.koniec.y, z: Math.max(0, zPoziomu(S.koniec.poziom || 0)), r: Math.max(8, 7 / skalaW(S.koniec.x, S.koniec.y)), c: B_DROGA });
    } else if (S.narzedzie === 'rondo' && S.kursor) {
      const [cx, cy] = srodekRonda();
      const [a, b] = S.rondo === 'elipsa' ? RONDA_BUDOWY.elipsa : [RONDA_BUDOWY.kolo, RONDA_BUDOWY.kolo];
      elipsy.push({ x: cx, y: cy, a, b, obrot: 0, w: polSzerokosci(RONDA_BUDOWY.klasa), c: B_DROGA });
    } else if (S.narzedzie === 'strefa' && S.kursor) {
      // komórki, które obejmie klik (wylanie) albo przeciągnięcie (prostokąt od komórki wciśnięcia do kursora)
      const typ = S.strefa === 'wyczysc' ? null : S.strefa;
      const barwa = typ ? [...STREFY_BUDOWY[typ].barwa, 0.55] : [1.0, 0.35, 0.25, 0.45];
      const lista = S.wcisk && S.wcisk.prostokat ? komorkiPolecenia(miasto, S.wcisk.x, S.wcisk.y, S.kursor[0], S.kursor[1]) : komorkiPolecenia(miasto, S.kursor[0], S.kursor[1]);
      if (lista) for (const q of lista) wielokaty.push({ p: q.wiel, c: barwa });
      const ek = naEkran(S.kursor[0], S.kursor[1]);
      if (!lista) etykieta('poza komórkami', ek);
      else {
        const zmiana = lista.filter((q) => q.typ !== typ).length;
        // dawne place przemysłu stoją na halach od 112 m głębokości (od 5 rzędów); fabryki Terra Novy — od 2 rzędów (mała
        // fabryka obrócona 54,4 × 51,7 m), huta od 4, kombinat od 6
        const rzedy = lista.reduce((m, q) => Math.max(m, q.j + 1), 0);
        const fabryki = (miasto.stan.zabudowa?.przemyslowa ?? null) === 'terranova-przemysl';
        const plytko = typ !== 'przemyslowa' ? '' : fabryki ? (rzedy < 2 ? ' · za płytko dla fabryk (od 2 rzędów)' : rzedy < 4 ? ' · małe fabryki (huta od 4 rzędów, kombinat od 6)' : rzedy < 6 ? ' · bez kombinatu (od 6 rzędów)' : '')
          : rzedy < 5 ? ' · za płytko dla hal (od 5 rzędów)' : '';
        const osobno = typ ? zapowiedzStrefy(gosp, S.kursor[0], S.kursor[1]) : null;       // ulica bez prądu, wody albo drogi do miasta
        etykieta(`${S.wcisk && S.wcisk.prostokat ? 'prostokąt' : 'wylanie'} · ${lista.length} ${komorekSlowo(lista.length)}${zmiana < lista.length ? ` (zmiana ${zmiana})` : ''}${plytko}${osobno ? ` · ${osobno}` : ''}`, ek);
      }
    } else if (S.narzedzie === 'polaczenie') {
      const q = krokTrasy(), K = POLACZENIA[S.rodzajPol];
      if (q) {
        const e = q.p[q.p.length - 1], zle = !!q.blad;
        if (q.g) rysujTrase(q.g, q.p, zle ? B_BLAD : B_DROGA, drogi, znaczniki);
        if (q.kotwica) znaczniki.push({ x: e[0], y: e[1], z: 0, r: Math.max(8, 9 / skalaW(e[0], e[1])), c: zle ? B_BLAD : B_ZNACZNIK });
        const L = dlugoscPolaczenia(q.p), koszt = kosztPolaczenia(S.rodzajPol, q.p);
        etykieta(q.p.length < 2 ? `${K.nazwa} · ${q.kotwica ? `od: ${q.kotwica.opis}` : 'zacznij przy ulicy, źródle albo linii'}` : `${Math.round(L)} m · ${kr(koszt)} kr${stac(budzet, koszt) ? '' : ' — brak środków'}${q.blad ? ` · ${q.blad}` : q.koniec ? ` · do: ${q.kotwica.opis}` : ''}`, naEkran(e[0], e[1]));
        if (zle || !stac(budzet, koszt)) $('dlugosc').style.color = '#ff8a70';
      } else etykieta(null);
    } else if (S.narzedzie === 'budowla' && !S.kursor) S.duchPodglad = [];
    else if (S.narzedzie === 'budowla' && S.kursor) {
      // BUDOWLA: działka dosunięta frontem do drogi (zielona / czerwona), pas frontu, nazwa, koszt albo przeszkoda
      const ek = naEkran(S.kursor[0], S.kursor[1]);
      const b = miejsceBudowli();
      S.duchPodglad = [];
      if (!b) etykieta(`${BUDOWLE[S.budowla].nazwa} · podejdź do drogi`, ek);
      else {
        const pr = problemBudowli(st, b), R = rogiBudowli(b);
        wielokaty.push({ p: R, c: pr ? B_BUDOWLA_BLAD : B_BUDOWLA });
        // duch bryły (moduł ducha drogi: płyta na wysokości dachu i ścianki do gruntu z kreskami co 1 m) — widać go nad lasem
        const kb = BUDOWLE[b.rodzaj], h = Math.max(8, (budynki && kb.model && budynki.wysokoscDla({ id: '__duch', model: kb.model })) || kb.wysokosc || 20);
        S.duchPodglad = [{ p: [[...naSwiat(b, -kb.dl / 2, 0), h], [...naSwiat(b, kb.dl / 2, 0), h]], pol: kb.gl / 2, c: pr ? B_DUCH_BLAD : B_DUCH }];
        drogi.push({ p: [[R[0][0], R[0][1], 0.3], [R[1][0], R[1][1], 0.3]], w: 1.6, c: pr ? B_BLAD : B_ZNACZNIK });
        const k = BUDOWLE[b.rodzaj], da = zapowiedzBudowli(miasto, S.budowla, b.x, b.y, gosp)?.opis;
        etykieta(`${k.nazwa} · ${k.dl} × ${k.gl} m${da ? ` · ${da}` : ''} · ${pr || `${kr(k.koszt)} kr${budzet.konto < k.koszt ? ' — brak środków' : ''}`}`, naEkran(...naSwiat(b, 0, 0)));
      }
    } else if ((S.narzedzie === 'buldozer' || S.narzedzie === 'klasa') && S.kursor) {
      // buldożer w działce budowli osobnej — zburzy budowlę (nie drogę obok)
      const bp = S.narzedzie === 'buldozer' ? budowlaPod(st, S.kursor[0], S.kursor[1]) : null, lp = S.narzedzie === 'buldozer' ? liniaBuldozera() : null;
      if (lp) rysujTrase(geometriaTrasy(lp, S.terenPol ||= terenTrasy(miasto, gruntTrasy)), lp.p, B_BULDOZER, drogi, znaczniki);
      else if (bp) wielokaty.push({ p: rogiBudowli(bp), c: B_BUDOWLA_BLAD });
      else {
        const l = lancuchPodKursorem();
        if (l) for (const d of l) drogi.push({ p: d.p, w: d.w, c: d.chroniona ? B_BLAD : S.narzedzie === 'buldozer' ? B_BULDOZER : B_DROGA });
      }
    }
    if (S.narzedzie === 'droga' || S.narzedzie === 'buldozer' || S.narzedzie === 'klasa') obrysyTuneli(pasy);
    const wart = wartosc3D.widoczna && S.narzedzie === 'widok' && S.kursor && !S.wybrany ? opisWartosci(gosp, S.kursor[0], S.kursor[1]) : null;
    // w widoku sieci linia pod kursorem mówi, ile niesie
    const lSieci = S.siec && S.narzedzie === 'widok' && S.kursor && miasto.stan.polaczenia ? polaczeniePod(miasto.stan, S.kursor[0], S.kursor[1], Math.max(12, 14 / skalaKursora())) : null;
    if (lSieci) etykieta(`${POLACZENIA[lSieci.rodzaj].nazwa} · ${stanPolaczen(gosp).find((q) => q.id === lSieci.id)?.opis || ''}`, naEkran(S.kursor[0], S.kursor[1]));
    else if (wart) etykieta(`wartość ${wart.wartosc}${wart.punkty.length ? ` · ${wart.punkty.slice(0, 4).map((q) => `${q.opis} ${q.pkt > 0 ? '+' : '−'}${Math.abs(Math.round(q.pkt))}`).join(', ')}` : ''}`, naEkran(S.kursor[0], S.kursor[1]));
    else if (S.narzedzie !== 'droga' && S.narzedzie !== 'polaczenie' && !((S.narzedzie === 'strefa' || S.narzedzie === 'budowla') && S.kursor)) etykieta(null);
    if (S.narzedzie !== 'droga' && S.narzedzie !== 'budowla') S.duchPodglad = [];
    if (S.wybrany && S.narzedzie === 'widok') { const q = S.wybrany; znaczniki.push({ x: q.x, y: q.y, z: 0, r: Math.max(q.r, 9 / skalaW(q.x, q.y)), grubosc: 0.1, c: B_ZNACZNIK }); }
    if (S.agent && S.agentMiejsce >= 0 && S.narzedzie === 'widok') { const q = ruchUlic.pozaAgenta(S.agentMiejsce) || piesi?.pozaAgenta(S.agentMiejsce); if (q) znaczniki.push({ x: q[0], y: q[1], z: q[2] - wys(q[0], q[1]), r: Math.max(q[3] ?? 5, 12 / skalaW(q[0], q[1])), grubosc: 0.16, c: B_ZNACZNIK }); }
    nakl.ustawPodglad({ drogi, znaczniki, pasy, elipsy, wielokaty });
    odswiezDucha();
  }

  /** Dług kolonii i imprezy w pasku stanu. */
  function komunikatyMiasta(zd) {
    for (const q of zd) {
      if (q.typ === 'dlug') pokazStan(`Konto poniżej zera. Zostało miesięcy: ${q.zostalo}.`, true);
      else if (q.typ === 'pomoc') pokazStan('Terra Nova spłaciła dług kolonii. Renoma spadła.');
      else if (q.typ === 'bankructwo') pokazStan('Kolonia zbankrutowała.', true);
      else if (q.typ === 'zadanie' && q.stan !== 'odmowa') pokazStan(q.stan === 'nowe' ? 'Patrycjusze mają żądanie. Odpowiesz w panelu ludności.' : 'Patrycjusze są zadowoleni: żądanie spełnione.');
      else if (q.typ === 'impreza') pokazStan(opisZdarzenia(q), q.stan === 'zagrozona');
      else if (q.typ === 'pozar') { const t = opisPozaru(q); if (t) pokazStan(t, pilnyPozar(q)); }
    }
  }

  // ------------------------------------------------------------------------------------------------ klik w budynek

  /** Budynki do kliknięcia: gotowe budynki stref, budowle osobne i cytadela. `co(id, klucz, x, y, obrot, dl, gl, h)`. */
  function kazdyBudynek(co) {
    const W = wzrostW(), wysokoscB = (b) => (budynki && budynki.wysokosc(b)) || wysKlockow.get(b.klocek) || 30, c = miasto.stan.cytadela;
    if (W) { for (const k in W.strefy) for (const q of W.strefy[k].e) if (q.st === 2 || q.st === 4) co(q.b.id, k, q.g[0], q.g[1], q.g[2], q.g[3], q.g[4], wysokoscB(q.b)); }
    else for (const b of miasto.stan.budynki) co(b.id, b.strefa, b.x, b.y, b.obrot, b.dl, b.gl, wysokoscB(b));
    // park to kilka rekordów, a klika się w całą działkę
    for (const b of miasto.stan.budowle || []) if (jestParkiem(b)) { const k = BUDOWLE[b.rodzaj]; co(b.id, null, b.x, b.y, b.obrot, k.dl, k.gl, 3); }
    for (const r of budowleObrazu.values()) if (!r.bezCokolu && !drukBudowli.has(r.id)) co(r.id, null, r.x, r.y, r.obrot, r.dl, r.gl, wysokoscB(r));
    co('cytadela', null, c.x, c.y, 0, c.bok || CYTADELA.bok, c.bok || CYTADELA.bok, 40);
    co('cytadela', null, c.x, c.y, 0, 110, 110, 330);
  }
  /** Budynek pod kursorem: promień trafia w bryłę rzutu z wysokością modelu, wygrywa najbliższa oka. */
  function budynekPodKursorem() {
    if (!S.promien) return null;
    const [ox, oy, oz, dx, dy, dz] = S.promien;
    let naj = null, tN = Infinity;
    kazdyBudynek((id, klucz, x, y, obrot, dl, gl, h) => {
      const c = Math.cos(obrot), s = Math.sin(obrot), z0 = wys(x, y), qx = ox - x, qy = oy - y;
      let t0 = 0, t1 = tN;
      for (const [p, u, a, b] of [[qx * c + qy * s, dx * c + dy * s, -dl / 2, dl / 2], [qy * c - qx * s, dy * c - dx * s, -gl / 2, gl / 2], [oz, dz, z0 - 3, z0 + h]]) {
        if (Math.abs(u) < 1e-9) { if (p < a || p > b) return; continue; }
        const e = (a - p) / u, f = (b - p) / u;
        t0 = Math.max(t0, Math.min(e, f)); t1 = Math.min(t1, Math.max(e, f));
        if (t0 > t1) return;
      }
      if (t0 < tN) { tN = t0; naj = { id, klucz, x, y, r: Math.max(dl, gl) * 0.62, t: t0 }; }
    });
    return naj;
  }
  /** Kliknięte auto: karta mówi, kto jedzie, skąd i dokąd. */
  function zaznaczAgenta(numer) {
    if (!numer && !S.agent) return;
    S.agent = numer || null; S.agentMiejsce = -1;
    if (!S.agent) odswiezPodglad();
    if (S.agent && S.wybrany) zaznaczBudynek(null);
    window.dispatchEvent(new Event('budowa:budynek'));
  }
  function zaznaczBudynek(q) {
    if (typeof q === 'string') { let z = null; kazdyBudynek((id, klucz, x, y, _o, dl, gl) => { if (id === q) z = { id, klucz, x, y, r: Math.max(dl, gl) * 0.62 }; }); q = z; }
    if (!q && !S.wybrany) return null;
    S.wybrany = q;
    odswiezPodglad();
    window.dispatchEvent(new Event('budowa:budynek'));
    return q;
  }
  const NAZWY_BUDYNKOW = { mieszkaniowa: 'Dom', handlowa: 'Sklepy', przemyslowa: 'Zakład', biurowa: 'Biura' };
  function opisBudynku() {
    const q = S.wybrany;
    if (!q) return null;
    const o = szczegolyBudynku(gosp, q.id);
    if (!o) return { id: q.id, nazwa: 'Budynek', czeka: true };
    o.nazwa ??= NAZWY_BUDYNKOW[o.typ] || 'Budynek';
    o.rodzaj = (miasto.stan.budowle || []).find((b) => b.id === q.id)?.rodzaj ?? null;
    const z = q.klucz && wzrostW()?.strefy[q.klucz];
    if (z) o.strefa = { poziom: z.poziom, sufit: z.sufit, braki: z.poziom < z.sufit ? brakiPoziomu(gosp, q.klucz, z.poziom + 1) : [] };
    return o;
  }

  // ------------------------------------------------------------------------------------------------ wejście

  const kanwa = renderer.domElement;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plaszcz = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), pkt = new THREE.Vector3();
  /** Drogi pod promieniem kursora od wierzchu; na planecie promień jest w wysokościach bezwzględnych, a drogi idą za stokiem. */
  const podPromieniem = () => drogiPodPromieniem(miasto.stan, S.promien.slice(0, 3), S.promien.slice(3), { grunt: G ? wys : null });
  /** Punkt płaszczyzny z = `z` pod pikselem (px, py); promień kursora zostaje w `S.promien` (wskazanie mostów). */
  const gruntPod = (px, py, z = 0) => {
    ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2);
    ray.setFromCamera(ndc, aktywnaKamera());
    const o = ray.ray.origin, d = ray.ray.direction;
    S.promien = [o.x, o.y, o.z, d.x, d.y, d.z];
    if (G && miasto.teren) {
      // zbocze: promień idzie do gruntu krokiem z wysokości nad nim, potem dokładny punkt z połowienia
      const nad = (t) => o.z + d.z * t - z - G.wysokoscGruntu(o.x + d.x * t, o.y + d.y * t);
      let a = 0, t = 0;
      for (let i = 0; i < 220 && t < 40000; i++) {
        const h = nad(t);
        if (h <= 0) {
          let b = t;
          for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (nad(m) > 0) a = m; else b = m; }
          return [o.x + d.x * b, o.y + d.y * b];
        }
        a = t; t += Math.max(2, h / (0.35 + Math.max(0, -d.z)));
      }
      return null;
    }
    plaszcz.constant = -z;
    return ray.ray.intersectPlane(plaszcz, pkt) ? [pkt.x, pkt.y] : null;
  };
  /** Punkt poziomej płaszczyzny na wysokości `z` pod pikselem: przeciąganie widoku nie może skakać po pagórkach. */
  const plaszczyznaPod = (px, py, z) => {
    ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2);
    ray.setFromCamera(ndc, aktywnaKamera());
    plaszcz.constant = -z;
    return ray.ray.intersectPlane(plaszcz, pkt) ? [pkt.x, pkt.y] : null;
  };
  /** Wysokość płaszczyzny kursora: przy narzędziu drogi — poziom (most nad gruntem; tunel — na gruncie, gdzie jego obrys). */
  const zKursora = () => (S.narzedzie === 'droga' ? Math.max(0, zPoziomu(S.poziom)) : 0);
  let ciag = null;
  /** Wejście należy do budowy? U gospodarza ta sama kanwa obsługuje też mapę planety i lot. */
  const aktywna = () => !G || G.stan.czynna;
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('pointerdown', (e) => {
    if (!aktywna()) return;
    S.mysz = [e.clientX, e.clientY];
    S.nizej = e.shiftKey;
    S.kursor = gruntPod(e.clientX, e.clientY, zKursora());
    const przesuw = e.button === 1 || e.button === 2 || (e.button === 0 && S.narzedzie === 'widok');
    if (przesuw) {
      ciag = { x: e.clientX, y: e.clientY, id: e.pointerId, ruch: 0, przycisk: e.button };
      // 3D: PPM — obrót i pochylenie wokół punktu patrzenia, ŚPM / LPM narzędzia „widok” — przesuw za chwyconym punktem gruntu
      if (tryb3D()) { ciag.orbita = e.button === 2 && !zablokowana(); ciag.chwyt = ciag.orbita ? null : gruntPod(e.clientX, e.clientY, 0); if (ciag.chwyt) ciag.z = G ? G.wysokoscGruntu(...ciag.chwyt) - k3.st.z : 0; }
      kanwa.setPointerCapture(e.pointerId); kanwa.classList.add('ciagnie'); return;
    }
    if (e.button !== 0 || !S.kursor) return;
    kanwa.setPointerCapture(e.pointerId);
    if (S.zajety) { S.klikPotem = { x: e.clientX, y: e.clientY, puszczony: false }; return; }
    S.ekranWcisk = [e.clientX, e.clientY];
    akcjaWcisniecia();
  });
  kanwa.addEventListener('pointermove', (e) => {
    if (!aktywna()) return;
    S.mysz = [e.clientX, e.clientY];
    S.nizej = e.shiftKey;
    S.kursor = gruntPod(e.clientX, e.clientY, zKursora());
    if (ciag && e.pointerId === ciag.id) {
      const dx = e.clientX - ciag.x, dy = e.clientY - ciag.y;
      ciag.x = e.clientX; ciag.y = e.clientY; ciag.ruch += Math.abs(dx) + Math.abs(dy);
      if (tryb3D()) {
        if (przejscie) return;
        if (ciag.orbita) { widok.kurs -= dx * 0.0055; k3.st.el += dy * 0.22; }
        else if (ciag.chwyt) {
          // punkt gruntu chwycony przy wciśnięciu zostaje pod kursorem (krok najwyżej 2 odległości — przy horyzoncie)
          const p = plaszczyznaPod(e.clientX, e.clientY, k3.st.z + ciag.z);
          if (p) {
            let mx = ciag.chwyt[0] - p[0], my = ciag.chwyt[1] - p[1];
            const L = Math.hypot(mx, my), M = 2 * k3.st.d;
            if (L > M) { mx *= M / L; my *= M / L; }
            widok.x += mx; widok.y += my;
          }
        }
        ustawKamere();
        S.kursor = gruntPod(e.clientX, e.clientY, zKursora());
        return;
      }
      const r = prawo(), f = przod(), c = Math.cos(widok.pochylenie * DEG);
      widok.x += (-r[0] * dx + f[0] * dy / c) / widok.zoom;
      widok.y += (-r[1] * dx + f[1] * dy / c) / widok.zoom;
      ustawKamere();
      return;
    }
    if (S.slad && S.kursor) {
      const o = S.slad[S.slad.length - 1];
      if (!o || Math.hypot(S.kursor[0] - o[0], S.kursor[1] - o[1]) > Math.max(4, 3 / skalaKursora())) S.slad.push([S.kursor[0], S.kursor[1]]);
    }
    // strefa: przeciągnięcie dalej niż kilka pikseli — prostokąt komórek zamiast wylania
    if (S.wcisk && S.ekranWcisk && Math.hypot(e.clientX - S.ekranWcisk[0], e.clientY - S.ekranWcisk[1]) > 6) S.wcisk.prostokat = true;
    odswiezPodglad();
  });
  const koniec = (e) => {
    if (!aktywna()) return;
    if (ciag && e.pointerId === ciag.id) {
      // PPM bez przesuwu — koniec ciągu drogi / anulowanie
      if (ciag.przycisk === 2 && ciag.ruch < 4 && S.trasa?.length > 1) { S.trasa.pop(); odswiezPodglad(); }
      else if (ciag.przycisk === 2 && ciag.ruch < 4) { S.trasa = null; S.start = null; S.koniec = null; S.slad = null; odswiezPodglad(); }
      // klik bez przesuwania, bez narzędzia — budynek z powodami zadowolenia
      if (ciag.przycisk === 0 && ciag.ruch < 4 && S.narzedzie === 'widok') { gruntPod(e.clientX, e.clientY, 0); 
        // za budynkiem pod kursorem nikogo nie widać: klik należy wtedy do budynku
        const bud = budynekPodKursorem(), [ox, oy, oz, kx, ky, kz] = S.promien;
        const punkt = (x, y, z) => (bud && (x - ox) * kx + (y - oy) * ky + (z - oz) * kz > bud.t + 3 ? null : naEkran(x, y, z - wys(x, y)));
        const pieszy = (prog) => (piesi ? piesi.agentPrzy(agenci.bufor, punkt, e.clientX, e.clientY, prog) : -1);
        // trafienie wprost w człowieka, potem auto, na końcu człowiek w pobliżu kursora
        let nr = pieszy(3);
        if (nr < 0 && ruchUlic) nr = ruchUlic.agentPrzy(agenci.bufor, punkt, e.clientX, e.clientY);
        if (nr < 0) nr = pieszy(14);
        if (nr >= 0) zaznaczAgenta(agenci.bufor.numer[nr]); else { zaznaczAgenta(null); zaznaczBudynek(bud); } }
      ciag = null; kanwa.classList.remove('ciagnie');
      return;
    }
    if (e.button === 0 && S.klikPotem) S.klikPotem.puszczony = true;
    else if (e.button === 0) akcjaPuszczenia();
  };
  kanwa.addEventListener('pointerup', koniec);
  kanwa.addEventListener('pointercancel', (e) => { if (ciag && e.pointerId === ciag.id) { ciag = null; kanwa.classList.remove('ciagnie'); } S.slad = null; S.wcisk = null; odswiezPodglad(); });
  kanwa.addEventListener('pointerleave', () => { if (aktywna() && !S.slad && !S.wcisk) { S.kursor = null; S.mysz = null; odswiezPodglad(); } });
  kanwa.addEventListener('wheel', (e) => {
    S.dolot = null;
    if (!aktywna()) return;
    e.preventDefault();
    if (tryb3D()) {
      // 3D: odległość × e^(Δ·0,0015), cel przesuwa się ku punktowi gruntu pod kursorem w tej samej proporcji
      if (przejscie) return;
      const p = gruntPod(e.clientX, e.clientY, 0), d0 = k3.st.d;
      k3.st.d = ogranicz(d0 * Math.exp(e.deltaY * 0.0015), KAMERA3D.dMin, KAMERA3D.dMax);
      if (p) { const k = 1 - k3.st.d / d0; widok.x += (p[0] - widok.x) * k; widok.y += (p[1] - widok.y) * k; }
      ustawKamere();
      S.kursor = gruntPod(e.clientX, e.clientY, zKursora());
      odswiezPodglad();
      return;
    }
    const przed = gruntPod(e.clientX, e.clientY);
    widok.zoom = ogranicz(widok.zoom * Math.exp(-e.deltaY * 0.0015), ZOOM.min, ZOOM.max);
    ustawKamere();
    const po = gruntPod(e.clientX, e.clientY);
    if (przed && po) { widok.x += przed[0] - po[0]; widok.y += przed[1] - po[1]; ustawKamere(); }
    odswiezPodglad();
  }, { passive: false });

  /** Klik, który przyszedł w trakcie poprzedniego polecenia: szybkie stawianie kolejnych odcinków niczego nie gubi. */
  function powtorzKlik() {
    const q = S.klikPotem;
    if (!q) return;
    if (S.zajety) return;                         // następne polecenie z kolejki; wróci tu po nim
    S.klikPotem = null;
    S.kursor = gruntPod(q.x, q.y, zKursora());
    if (!S.kursor) return;
    S.ekranWcisk = [q.x, q.y];
    akcjaWcisniecia();
    if (q.puszczony) akcjaPuszczenia();
  }
  function akcjaWcisniecia() {
    const c = przyciagnietyKursor();
    if (S.narzedzie === 'droga') {
      // poziomy dróg: początek bierze poziom drogi, do której się przyczepia (narzędzie przechodzi na ten poziom)
      const naPoczatek = () => { if (c.poziom !== S.poziom) zmienPoziom(c.poziom - S.poziom); };
      if (S.ksztalt === 'krzywa') { S.slad = [[c.x, c.y]]; S.start = c; naPoczatek(); return; }
      if (!S.start) { S.start = c; naPoczatek(); odswiezPodglad(); return; }
      if (S.ksztalt === 'luk' && !S.koniec) { S.koniec = c; odswiezPodglad(); return; }
      const punkty = S.ksztalt === 'luk' ? [[S.start.x, S.start.y], [S.kursor[0], S.kursor[1]], [S.koniec.x, S.koniec.y]] : [[S.start.x, S.start.y], [c.x, c.y]];
      const nast = S.ksztalt === 'luk' ? S.koniec : c;
      nast.poziom = S.poziom;
      const pz = (S.start.poziom || 0) || S.poziom ? { poziomy: [S.start.poziom || 0, S.poziom] } : {};
      polecenie({ typ: 'droga', ksztalt: S.ksztalt, punkty, klasa: S.klasa, dokladnie: S.siatka, ...pz }).then((r) => {
        if (r.ok) { S.start = nast; S.koniec = null; }
        odswiezPodglad();
      });
    } else if (S.narzedzie === 'rondo') {
      const [rx, ry] = srodekRonda();
      polecenie({ typ: 'rondo', x: rx, y: ry, ksztalt: S.rondo }).then(() => odswiezPodglad());
    } else if (S.narzedzie === 'strefa') {
      S.wcisk = { x: S.kursor[0], y: S.kursor[1], prostokat: false };
      odswiezPodglad();
    } else if (S.narzedzie === 'budowla') {
      const b = miejsceBudowli();
      if (!b) { pokazStan(`${BUDOWLE[S.budowla].nazwa}: budowla musi stać przy drodze — wskaż miejsce obok drogi`, true); return; }
      polecenie({ typ: 'budowla', rodzaj: b.rodzaj, x: b.x, y: b.y, obrot: b.obrot }).then(() => odswiezPodglad());
    } else if (S.narzedzie === 'polaczenie') {
      const q = krokTrasy();
      if (!q) return;
      if (q.koniec) { if (q.blad) pokazStan(q.blad, true); else { S.trasa = null; polecenie({ typ: 'polaczenie', rodzaj: S.rodzajPol, p: q.p }).then(() => odswiezPodglad()); } }
      else if (!S.trasa && !q.kotwica) pokazStan(`${POLACZENIA[S.rodzajPol].nazwa}: zacznij przy ulicy, źródle albo innej linii.`, true);
      else if (q.blad) pokazStan(q.blad, true);
      else S.trasa = q.p;
      odswiezPodglad();
    } else if (S.narzedzie === 'buldozer') {
      const lp = liniaBuldozera();
      if (lp) { polecenie({ typ: 'usunPolaczenie', id: lp.id }).then(() => odswiezPodglad()); return; }
      // budowla pod kursorem — punkt kursora (logika zdejmuje budowlę w działce), inaczej wskazana droga
      const bp = budowlaPod(miasto.stan, S.kursor[0], S.kursor[1]);
      polecenie(bp ? { typ: 'usun', x: S.kursor[0], y: S.kursor[1] } : { typ: 'usun', ...wskazanie() }).then(() => odswiezPodglad());
    } else if (S.narzedzie === 'klasa') {
      polecenie({ typ: 'klasa', ...wskazanie(), klasa: S.klasa }).then(() => odswiezPodglad());
    }
  }
  function akcjaPuszczenia() {
    if (S.narzedzie === 'droga' && S.ksztalt === 'krzywa' && S.slad) {
      const slad = S.slad;
      S.slad = null;
      const c = przyciagnietyKursor();
      if (c) slad.push([c.x, c.y]);
      const pz = (S.start?.poziom || 0) || S.poziom ? { poziomy: [S.start?.poziom || 0, S.poziom] } : {};
      if (slad.length >= 2) polecenie({ typ: 'droga', ksztalt: 'krzywa', punkty: slad, klasa: S.klasa, dokladnie: S.siatka, ...pz }).then(() => { S.start = null; odswiezPodglad(); });
      else { S.start = null; odswiezPodglad(); }
    } else if (S.narzedzie === 'strefa' && S.wcisk) {
      const w = S.wcisk;
      S.wcisk = null;
      const strefa = S.strefa === 'wyczysc' ? null : S.strefa;
      const p = w.prostokat && S.kursor
        ? { typ: 'prostokat', x0: w.x, y0: w.y, x1: S.kursor[0], y1: S.kursor[1], strefa }
        : { typ: 'wylej', x: w.x, y: w.y, strefa };
      polecenie(p).then(() => odswiezPodglad());
    }
  }
  const trzymane = new Set();
  /** 3D: stuknięcie Q / E obraca płynnie co najmniej 0,15 s (klawisz puszczony przed klatką też obraca). */
  let impulsQE = null;
  window.addEventListener('keydown', (e) => {
    if (!aktywna()) return;
    if (ORB && zOrbity((o) => !o.budowa(), 'klawisze')) return;   // start z orbity: klawisze budowy tylko w trybie budowy
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); polecenie({ typ: 'cofnij' }).then(() => odswiezPodglad()); return; }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === SKROTY_POZIOMU.nizejWskaz && !S.nizej) { S.nizej = true; odswiezPodglad(); }
    if (e.code === 'Escape' && S.agent) zaznaczAgenta(null);
    else if (e.code === 'Escape' && S.wybrany) zaznaczBudynek(null);
    else if (e.code === 'Escape') { if (S.start || S.slad || S.wcisk || S.trasa) { S.trasa = null; S.start = null; S.koniec = null; S.slad = null; S.wcisk = null; odswiezPodglad(); } else ustawNarzedzie('widok'); }
    else if (e.code === SKROTY_POZIOMU.wyzej || e.code === SKROTY_POZIOMU.nizej) zmienPoziom(e.code === SKROTY_POZIOMU.wyzej ? 1 : -1);
    else if (e.code === SKROTY_POZIOMU.pora && !e.repeat) przelaczPore();
    else if (e.code === 'KeyK' && !e.repeat) przelaczKamere(trybKamery === 'swobodna' ? 'gra' : 'swobodna');
    else if ((e.code === 'KeyQ' || e.code === 'KeyE') && tryb3D() && !zablokowana()) { trzymane.add(e.code); if (!e.repeat) impulsQE = { kier: e.code === 'KeyQ' ? -1 : 1, do: performance.now() + 150 }; }
    else if (e.code === 'KeyQ' && !e.repeat) obroc(-1);
    else if (e.code === 'KeyE' && !e.repeat) obroc(1);
    else if (e.code === 'Home') $('w-cytadela').click();
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) { trzymane.add(e.code); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => { trzymane.delete(e.code); if (e.key === SKROTY_POZIOMU.nizejWskaz && S.nizej) { S.nizej = false; odswiezPodglad(); } });
  window.addEventListener('blur', () => trzymane.clear());
  window.addEventListener('resize', () => { if (!G) renderer.setSize(innerWidth, innerHeight); ustawKamere(); });

  // ------------------------------------------------------------------------------------------------ klatka

  let tPop = NaN;
  function pomiarGPU() {
    if (!GPU_CZAS || S.gpuCzyta) return;
    S.gpuCzyta = true;
    Promise.all([renderer.resolveTimestampsAsync('render'), renderer.resolveTimestampsAsync('compute')]).then(([r, k]) => { if (Number.isFinite(r)) { S.gpuKernele = k || 0; gpuR[gpuN++ % gpuR.length] = r + (k || 0); } S.gpuCzyta = false; }, () => { S.gpuCzyta = false; });
  }
  function klatka() {
    try {
      const t = performance.now();
      const dt = Number.isFinite(tPop) ? Math.min(0.1, (t - tPop) / 1000) : 0;
      tPop = t;
      miasto.teren?.wysokoscMiasta.dogrzej(widok.x, widok.y);
      zOrbity((o) => o.przedKlatka(t, dt), 'klatka');   // start z orbity: zejście, lądowanie, powrót (kamera miasta, mgiełka)
      if (obrot) {
        // obrót co 90°: wygładzony kurs wokół środka ekranu; punkt gruntu pod kursorem myszy liczy się od nowa
        const u = Math.min(1, (t - obrot.t0) / (OBROT_S * 1000)), s = u * u * (3 - 2 * u);
        widok.kurs = obrot.od + (obrot.do - obrot.od) * s;
        if (u >= 1) { widok.kurs = ((obrot.do % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); obrot = null; }
        ustawKamere();
        if (S.mysz) { S.kursor = gruntPod(S.mysz[0], S.mysz[1], zKursora()); odswiezPodglad(); }
      }
      if (przejscie) {
        // przejście kamery gry ↔ swobodnej 3D; punkt gruntu pod kursorem myszy liczy się od nowa
        krokPrzejscia(t);
        if (S.mysz) { S.kursor = gruntPod(S.mysz[0], S.mysz[1], zKursora()); odswiezPodglad(); }
      }
      if (impulsQE && t > impulsQE.do) impulsQE = null;
      if ((trzymane.size || impulsQE) && tryb3D() && !przejscie) {
        // 3D: Q / E — obrót płynny wokół punktu patrzenia (90°/s), strzałki / WASD — przesuw z prędkością z odległości
        let ax = 0, ay = 0, ak = 0;
        if (trzymane.has('ArrowUp') || trzymane.has('KeyW')) ay += 1;
        if (trzymane.has('ArrowDown') || trzymane.has('KeyS')) ay -= 1;
        if (trzymane.has('ArrowRight') || trzymane.has('KeyD')) ax += 1;
        if (trzymane.has('ArrowLeft') || trzymane.has('KeyA')) ax -= 1;
        if (trzymane.has('KeyQ')) ak -= 1;
        if (trzymane.has('KeyE')) ak += 1;
        if (impulsQE && !trzymane.has('KeyQ') && !trzymane.has('KeyE')) ak = impulsQE.kier;
        const v = 0.9 * k3.st.d * dt, f = przod(), r = prawo();
        widok.x += (r[0] * ax + f[0] * ay) * v; widok.y += (r[1] * ax + f[1] * ay) * v;
        widok.kurs += ak * (Math.PI / 2) * dt;
        ustawKamere();
        if (S.mysz) { S.kursor = gruntPod(S.mysz[0], S.mysz[1], zKursora()); odswiezPodglad(); }
      } else if (trzymane.size && !przejscie) {
        // przesuw względem ekranu (za obrotem): w górę ekranu — przód kamery na gruncie
        let ax = 0, ay = 0;
        if (trzymane.has('ArrowUp') || trzymane.has('KeyW')) ay += 1;
        if (trzymane.has('ArrowDown') || trzymane.has('KeyS')) ay -= 1;
        if (trzymane.has('ArrowRight') || trzymane.has('KeyD')) ax += 1;
        if (trzymane.has('ArrowLeft') || trzymane.has('KeyA')) ax -= 1;
        const v = 700 / widok.zoom * dt, f = przod(), r = prawo();
        widok.x += (r[0] * ax + f[0] * ay) * v; widok.y += (r[1] * ax + f[1] * ay) * v;
        ustawKamere();
      }
      { const cel = S.pora === 'noc' ? 1 : 0, u = uNakladkiNoc.value;   // nakładki nocą: płynnie do pory
        if (u !== cel) uNakladkiNoc.value = Math.abs(cel - u) <= dt / NAKLADKI_NOC.s ? cel : u + Math.sign(cel - u) * dt / NAKLADKI_NOC.s; }
      if (S.dolot) {
        const q = S.dolot, u = Math.min(1, (t - (q.t0 ??= t)) / 900), w = u * u * (3 - 2 * u);
        if (trzymane.size || S.wcisk || ciag) S.dolot = null;
        else { widok.x = q.x0 + (q.x - q.x0) * w; widok.y = q.y0 + (q.y - q.y0) * w; k3.st.d = q.d0 + (q.d - q.d0) * w; ustawKamere(); if (u >= 1) S.dolot = null; }
      }
      S.cienTej = 0;
      if (S.cokolyOd && t - S.cokolyOd > 250) { S.cokolyOd = null; odswiezCokoly(); }   // wzrost dokłada budynki pojedynczo
      if (S.cienKlatki > 0) { S.cienKlatki--; slonce.shadow.needsUpdate = true; S.cienTej = 1; }
      if (G) {                                         // DOBA: niebo gospodarza idzie za zegarem miasta, a strona bierze porę z nieba
        G.godzina = zegar.godzina;
        const p = G.noc > 0.5 ? 'noc' : 'dzien';
        // barwa nieba w szybach idzie za Słońcem także po świcie, a nie tylko w chwili zmiany pory
        const el = scenaApi.stan.el;
        if (p !== S.pora || (p === 'dzien' && Math.abs(el - S.elPory) > 1.5 && Math.min(el, S.elPory) < 27)) ustawPore(p);
        UG.uMocLatarn.value = 0.8 * (1 - G.swiatloMiasta.U.moc.value);   // malowane plamy latarń ustępują światłu miasta
        UG.uNoc.value = mat.U.uNoc.value = G.noc;
        ULICA_U.slonce.value.copy(G.slonce);
        ULICA_U.niebo.value.copy(niebo.U.uHoryzont.value).multiplyScalar(0.3);      // cień na jezdni; nocą horyzont sam gaśnie
        mat.U.uOkna.value = G.okna;
        // zieleń ciemnieje razem z lasem planety; `ustawPore` wpisuje tu samo 0 albo 1
        if (L) { L.lasy.ustawNoc(G.zmrok); L.propy.ustawNoc(G.zmrok); L.kartki?.ustawNoc(G.zmrok); }
        niebo.U.uDzien.value = 1 - G.zmrok;
      }
      if (S.predkosc > 0) krokRuchuTn(dt * S.predkosc);   // wirniki, głowice, windy: pauza stoi, 3× szybciej
      // parki: bez prądu miasteczko gaśnie i staje, ludzi jest tylu, ilu przyszło gości
      if (parki && budynki) parki.krok(dt, S.predkosc, { stan: stanParku, wBudowie: (id) => drukBudowli.has(id), ustawZegary: budynki.ustawZegary, faza: fazaRuchuTn, baza: RUCH_TN.baza });
      ustawSlonceRuchuTn(scenaApi.kierunek, uNakladkiNoc.value);   // panele słoneczne patrzą w Słońce, nocą leżą
      ustawSlonceSzkla(G ? G.swiatloSceny : slonce);
      if (budynki) budynki.ustawCzas(t / 1000);       // ekrany, neony i witryny handlu (zamrożony czas — `hak.czasReklam`)
      // STOPNIOWY WZROST: zegar symulacji (× prędkość), zdarzenia druku, czas linii druku w materiale, drukarki i wiązki;
      // cień rośnie z budynkiem — mapa cienia od nowa co `WZ_CIEN_S` s ściany, gdy coś się drukuje
      {
        const W = wzrostW();
        if (W) {
          const tw = performance.now();
          if (!S.przelew && S.przelania?.size) { const k = S.przelania.values().next().value; S.przelania.delete(k); S.przelew = przelewGruntu(W, k); }
          if (S.przelew?.next().done) S.przelew = null;
          krokTarasow();
          if (S.predkosc > 0) { const e = krokWzrostu(W, dt * S.predkosc, [], opcjeWzrostu); S.zdarzeniaKlatki = e.length; zdarzeniaWzrostu(e); } else S.zdarzeniaKlatki = 0;
          ustawCzasWzrostuTn(W.czas); budynki?.klatkaDruku(W.czas);
          cokoly?.klatka(W.czas);
          krokDrukuBudowli(W.czas);
          ciagB?.klatka({ noc: G ? G.noc : mat.U.uNoc.value, px: pxPrzyDomu });
          drk.klatka(W, t / 1000, dt, dronyDrog() ? BD : null);
          if (S.predkosc > 0 && budynki && (budynki.liczbaDrukow() > 0 || drk.liczbaRusztowan() > 0) && t / 1000 - S.cienDruku >= WZ_CIEN_S) { S.cienDruku = t / 1000; S.cienKlatki = Math.max(S.cienKlatki, 1); }
          S.wzrostMs = performance.now() - tw;
        } else { krokTarasow(); drk.klatka(null, t / 1000, dt, dronyDrog() ? BD : null); }
      }
      if (t - (S.rezOd || 0) > 1000) { S.rezOd = t; odswiezRezydencje(); odswiezLampkiPol(); }
      if (ogien) {
        ogien.klatka({ lista: S.pozaryProby ?? gosp.pozary?.lista, wolne: S.wolneOgnie, wozy: S.wozyProby ?? agenci?.gasza, t: S.czasProby ?? gosp.czas, dt: dt * S.predkosc, oko: k3.kam.position, slonce: slonceOgnia.fromArray(G.doba.swiatlo), noc: G.swiatloNocy.U.swiatlo.value,
          dzien: 1 - G.doba.lampy, mgla: MGLA_OGNIA, wiatr: G.wiatr });
        if (S.czasProby !== undefined) S.czasProby += dt * S.predkosc;
      }
      if (S.predkosc > 0) {
        const tg = performance.now();
        krokZegara(zegar, dt * S.predkosc);          // przed gospodarką: godzina ma być na koniec tego czasu
        zdarzeniaGospodarki.length = 0;
        krokGospodarki(gosp, dt * S.predkosc, miasto, wzrostW(), zdarzeniaGospodarki, zegar.godzina);
        const ta = performance.now();
        // ruch zaczyna się w mieście: przed lądowaniem (dawna strona ze startem z orbity) agenci czekają, a potem ruszają od nowa z zegarem gospodarki
        if (G || !ORB || hak.planeta?.tryb === 'budowa') { if (S.agenciCzekali) { S.agenciCzekali = false; agenci = nowiAgenci(); } krokAgentow(agenci, dt * S.predkosc, gosp, miasto); } else S.agenciCzekali = true;
        S.agenciMs = performance.now() - ta; S.agenciMaks = Math.max(S.agenciMaks || 0, S.agenciMs);
        S.gospodarkaMs = ta - tg; if (S.gospodarkaMs > (S.gospodarkaMaks || 0)) { S.gospodarkaMaks = S.gospodarkaMs; S.gospodarkaMaksCzas = gosp.czas; }
      }
      if (piesi && !S.rozgrzewkaMiasta) {
        const kier = scenaApi.kierunek;
        piesi.klatka(agenci.bufor, { a: agenci.reszta / agenci.bufor.krok, noc: uNakladkiNoc.value, czas: t / 1000, kamera: G ? G.kamera : aktywnaKamera(), wysokoscKadru: innerHeight * dpr, slonce: { x: kier.x, y: kier.y, z: kier.z, moc: slonce.color.g * slonce.intensity }, zapas: G ? 30 : 6 });
      }
      if (ruchUlic && !S.rozgrzewkaMiasta) {
        const kier = scenaApi.kierunek, noc = uNakladkiNoc.value;
        ruchUlic.klatka(agenci.bufor, { a: agenci.reszta / agenci.bufor.krok, noc, czas: t / 1000, oko: [widok.x, widok.y], dzialka: agenci.gasza });
        if (S.agent) { S.agentMiejsce = ruchUlic.miejsceAgenta(agenci.bufor, S.agent, S.agentMiejsce); if (S.agentMiejsce < 0) zaznaczAgenta(null); else odswiezPodglad(); }
        pojazdy.U.uNoc.value = noc;
        pojazdy.ustawSlonce(kier.x, kier.y, kier.z, slonce.color.g * slonce.intensity);
        // u gospodarza kamera i grupa miasta mają pozę z poprzedniej klatki, więc odrzucanie poza kadrem ma większy zapas
        wBudowlach?.klatka({ kamera: G ? G.kamera : aktywnaKamera(), wysokosc: innerHeight * dpr, noc, czas: t / 1000 });
        pojazdy.aktualizuj({ kamera: G ? G.kamera : aktywnaKamera(), wysokosc: innerHeight * dpr, czas: t / 1000, zapas: G ? 30 : 6 });
      }
      if (wartosc3D.widoczna && t - (S.wartoscOd || 0) > 500) { S.wartoscOd = t; odswiezWartosc(); }
      // BUDŻET: miesiąc gry z zegara (× prędkość czasu), podatki od ludzi i obsadzonych etatów, dług
      if (S.predkosc > 0) { krokBudzetu(budzet, dt * S.predkosc, gosp, miasto.stan, zdarzeniaGospodarki); komunikatyMiasta(zdarzeniaGospodarki); }
      // STADIONY: wydarzenie, tłum i dach z rozgrywki; jadący dach odświeża cień jak druk budowli
      if (budynki && miasto.stan.budowle?.length && stadiony.krok(dt * S.predkosc, miasto.stan.budowle) && t / 1000 - S.cienDruku >= WZ_CIEN_S) { S.cienDruku = t / 1000; S.cienKlatki = Math.max(S.cienKlatki, 1); }
      // STANY BUDOWLI z gospodarki: prom siada w porcie w chwili, w której przybywa ludzi, baterie magazynu pokazują naładowanie, a zegary ratusza godzinę miasta
      if (budynki) for (const b of miasto.stan.budowle || []) {
        const p = drukBudowli.has(b.id) ? null : S.stanyReczne?.[b.rodzaj] ?? stanBudowli(b, gosp, GOSPODARKA.statek.co, energiaMagazynu, zegar.godzina);
        if (!p) continue;
        budynki.ustawStan(b.id, p);
        if (b.rodzaj === 'port-kolonistow' && (p.scena !== S.promScena || p.cien && S.predkosc > 0)) { S.promScena = p.scena; S.cienKlatki = Math.max(S.cienKlatki, 2); }      // cień promu przy lądowaniu i starcie
      }
      // BUDOWA DRÓG DRONAMI: zegar budowy (× prędkość), koniec zadania — grunt z drogą; duch i nawierzchnia z czasu budowy
      let dronyWRuchu = zadaniaDrog.size + zadaniaPol.size > 0;
      for (let i = 0; i < BD.drony.length && !dronyWRuchu; i++) dronyWRuchu = BD.drony[i].stan !== 'dok';
      if (dronyWRuchu) {
        BD.cytadela.x = miasto.stan.cytadela.x; BD.cytadela.y = miasto.stan.cytadela.y;
        if (S.predkosc > 0) {
          const e = krokBudowyDrog(BD, dt * S.predkosc, []);
          if (e.some((q) => q.typ === 'start')) odswiezDucha();
          const konce = e.filter((q) => q.typ === 'koniec').map((q) => q.id);
          if (konce.length) polozDrogi(konce);
        }
      }
      if (siatkiDrog.licz(miasto.stan, zadaniaDrog, BD)) odswiezDucha();
      duch.klatka(BD.czas, t / 1000);
      klatkaPolaczen(t / 1000, dt);
      siec3D.klatka(t / 1000, dt);
      if (S.siec && t - (S.siecOd || 0) > 500) odswiezSiec();
      if (L) {
        // las: okno komórek wokół widoku (komórki w budżecie klatki), propy wypełnień w oknie kadru; zmiana — mapa cienia
        const tl = performance.now();
        if (oknoLasu()) S.cienKlatki = Math.max(S.cienKlatki, 1);
        L.lasy.czas(t / 1000); L.propy.czas(t / 1000);
        // drzewa z kartek: słońce (kierunek, barwa i moc — przeświecanie liści, odbiór cienia obrazków, zapas cienia)
        if (L.kartki) { L.kartki.czas(t / 1000); L.kartki.ustawSlonce(scenaApi.kierunek, slonce.color, slonce.intensity); }
        S.lasMs = performance.now() - tl;
      }
      const t1 = performance.now();
      if (G) { if (S.klatki % 24 === 0) G.owinWszystkie(); koniecKlatki(); return; }     // rysuje gospodarz, w scenie planety
      // start z orbity: miasto albo planeta (w czasie rozgrzewki strony oba — na ekranie zostaje planeta)
      if (!ORB || S.rozgrzewkaMiasta || zOrbity((o) => o.rysujMiasto(), 'klatka') !== false) {
        niebo.pogoda?.krok(dt * Math.min(1, S.predkosc));
        TM?.trawa.klatka(scenePass.camera, grunt, S.rozgrzewkaMiasta, widok);
        powietrze?.klatka(scenePass.camera, k3.st.d);
        S.grupy?.klatka(renderer, scenePass.camera, innerHeight * dpr, slonce.shadow.needsUpdate || slonce.shadow.autoUpdate);
        if (S.rozgrzewkaMiasta) {
          rozgrzewamPass = true;
          try { pipeline.render(); } finally { rozgrzewamPass = false; }
        } else pipeline.render();
      }
      S.renderMs = performance.now() - t1;
      if (ORB && zOrbity((o) => o.rysujPlanete(), 'klatka')) zOrbity((o) => o.klatkaPlanety(dt), 'klatka planety');
      pomiarGPU();
      koniecKlatki();
    } catch (e) { zglos(`Klatka: ${e?.stack || e}`); if (!G) renderer.setAnimationLoop(null); }
  }
  /** Liczniki i czekający na klatkę. */
  function koniecKlatki() {
      S.klatki++;
      // dziennik klatek (narzędzia: odstępy i koszt klatki przy zdarzeniach wzrostu) — pierścień 600 klatek: CPU renderu,
      // CPU wzrostu (logika, zdarzenia, drukarki), zdarzenia, odświeżenie mapy cienia
      { const i = (S.klatki % 600) * 4, D = S.dziennik || (S.dziennik = new Float32Array(2400)); D[i] = S.renderMs; D[i + 1] = S.wzrostMs || 0; D[i + 2] = S.zdarzeniaKlatki || 0; D[i + 3] = S.cienTej || 0; }
      S.rysunki = renderer.info.render.drawCalls;
      S.trojkatyKlatki = renderer.info.render.triangles;
      for (let i = S.czekajacy.length - 1; i >= 0; i--) {
        if (--S.czekajacy[i].n > 0) continue;
        const { ok, karta } = S.czekajacy[i];
        S.czekajacy.splice(i, 1);
        if (!karta) { ok(); continue; }
        renderer.backend.device.queue.onSubmittedWorkDone().then(ok, ok);
      }
  }
  /** `karta` — czeka też, aż karta skończy klatkę (pomiar, zrzuty); praca w porcjach czeka na samą klatkę, inaczej każda porcja dokłada opóźnienie karty. */
  const czekajKlatek = (n = 1, karta = true) => new Promise((ok) => S.czekajacy.push({ n: Math.max(1, n | 0), karta, ok: () => ok(true) }));
  /**
   * OKNO LASU I PROPÓW (`lasy3D` liczy okno w osiach świata, północ u góry): kamera gry — ramka (osie świata) obróconego
   * kadru na gruncie i zoom [px CSS / m]; kamera swobodna 3D — kwadrat wokół punktu patrzenia, półbok do granicy mgły
   * i najwyżej `LAS_3D.maks` m (dalej las daje barwa koron w gruncie i mgła), skala w punkcie patrzenia. `przygotuj` —
   * pod kurtyną: wszystkie komórki okna od razu. Zwraca true po przepisaniu (strona odświeża mapę cienia).
   */
  const LAS_3D = START_ORBITA ? { maks: 2800, min: 540, naOdl: 2.45 } : { maks: 1600, min: 400, naOdl: 2.2 };
  function oknoLasu(przygotuj = false) {
    let cx = widok.x, cy = widok.y, ex, ey, zoom;
    if (tryb3D()) {
      ex = ey = Math.max(LAS_3D.min, Math.min(LAS_3D.maks, k3.st.mglaDo, k3.st.d * LAS_3D.naOdl));
      // poziom szczegółu lasu jest jeden na okno (`lasy3D`): skala w punkcie patrzenia × d / (d + ½ półboku okna) —
      // większość drzew okna stoi dalej niż punkt patrzenia (bez tego okno 2,6 km na granicy LOD1 dawało ~11 mln trójkątów)
      zoom = skalaW(widok.x, widok.y) * k3.st.d / (k3.st.d + 0.5 * ex);
    } else {
      const th = widok.pochylenie * DEG, f = przod(), r = prawo();
      const pw = innerWidth / (2 * widok.zoom), ph = innerHeight / (2 * widok.zoom) / Math.cos(th);
      ex = Math.abs(r[0]) * pw + Math.abs(f[0]) * ph; ey = Math.abs(r[1]) * pw + Math.abs(f[1]) * ph;
      zoom = widok.zoom;
    }
    const rv = Math.sqrt(ex * ex + ey * ey);
    if (przygotuj) {
      L.skraj.value.set(cx, cy, tryb3D() ? 1 / ex : 0);
      L.lasy.przygotuj(cx, cy, ex, ey, zoom); L.propy.ustawWidok(cx, cy, rv, zoom);
      widokKartek(true);
      return true;
    }
    L.lasy.ustawWidok(cx, cy, ex, ey, zoom);
    const pM = L.meble ? L.meble.klatka({ kam: tryb3D() ? k3.kam : kam, wysPx: innerHeight * dpr, pxNaM: widok.zoom * dpr }) : false;
    const p = L.propy.ustawWidok(cx, cy, rv, zoom) || pM;
    const przepisano = L.lasy.klatka();
    const kartkiCien = widokKartek(false);
    if (przepisano || (L.skraj.value.z > 0) !== tryb3D()) {
      L.skraj.value.set(cx, cy, tryb3D() ? 1 / ex : 0);
      return true;
    }
    return p || kartkiCien;
  }
  /**
   * DRZEWA Z KARTEK: przypisanie egzemplarzy do poziomów szczegółu (kartki pełne / uproszczone / obrazki — na egzemplarz
   * z kamery widoku) po zmianie rekordów lasu albo kamery. Zwraca true, gdy trzeba odświeżyć mapę cienia: drzewo zmieniło
   * postać rzucającą cień (cień obrazka na drzewie, które już jest kartkami, ciąłby koronę) — najwyżej co `KARTKI_CIEN_MS`,
   * ostatnia zmiana zawsze dochodzi.
   */
  const KARTKI_CIEN_MS = 250;
  function widokKartek(wymus) {
    const K = L?.kartki, St = L?.stanKartek;
    if (!K) return false;
    const kamA = tryb3D() ? k3.kam : kam;
    kamA.updateMatrixWorld();
    const a = kamA.matrixWorld.elements, b = kamA.projectionMatrix.elements, M = St.mac;
    let inna = St.kam !== kamA;
    for (let i = 0; i < 16 && !inna; i++) inna = M[i] !== a[i] || M[16 + i] !== b[i];
    const teraz = performance.now();
    if (wymus || St.brudne || inna) {
      St.kam = kamA; for (let i = 0; i < 16; i++) { M[i] = a[i]; M[16 + i] = b[i]; }
      St.brudne = false;
      if (K.ustawWidok(kamA, innerHeight * dpr, widok.zoom * dpr) > 0) St.cienPo = true;
    }
    if (St.cienPo && (wymus || teraz - St.cienT >= KARTKI_CIEN_MS)) { St.cienPo = false; St.cienT = teraz; return true; }
    return false;
  }
  /**
   * Klatka od razu (bez czekania na rAF) i koniec pracy GPU — pomiar „od polecenia do gotowego obrazu” niezależny od
   * dławienia rAF w karcie w tle. AGENT: krok węzłów jak w pętli animacji three r183 (`Animation.update`: reset info,
   * `nodeFrame.update()`, `info.frame`) — bez niego pass sceny uznaje klatkę za narysowaną (pułapka 44) i obraz się nie
   * odświeża. Pole prywatne `renderer._nodes` — tylko ten pomiar strony dema.
   */
  async function klatkaWymuszona() {
    if (G) return czekajKlatek(1);
    const nodes = renderer._nodes;
    if (nodes?.nodeFrame) {
      if (renderer.info.autoReset === true) renderer.info.reset();
      nodes.nodeFrame.update();
      renderer.info.frame = nodes.nodeFrame.frameId;
    }
    klatka();
    await renderer.backend.device.queue.onSubmittedWorkDone();
  }

  // — widok startowy i rozgrzewka (kompilacja w celu passa; pułapka 45): partie z licznikiem ≥ 2, nakładki widoczne
  ustawPore(S.pora);
  ustawKamere();
  kurtyna('kompilacja shaderów…');
  const tR = performance.now();
  scena.updateMatrixWorld(true);
  const przywrocBud = budynki ? budynki.wymusInstancje() : null, przywrocOgien = ogien?.rozgrzewka();
  const przywrocNakl = nakl.rozgrzewka();
  const przywrocKom = kom3D.rozgrzewka();
  // mosty i tunele: próbna składowa w kadrze startowym (warstwa „estakady” — pass cienia materiału gruntu)
  const przywrocMosty = mosty.rozgrzewka(-160, -600);
  // las: trzy poziomy szczegółu każdej pozycji katalogu drzew i każda partia propów z licznikiem ≥ 2 (pass sceny i cienia)
  const przywrocLas = L ? [L.lasy.wymusInstancje(), L.propy.wymusInstancje(), ...(L.meble ? [L.meble.wymusInstancje()] : []), ...(L.kartki ? [L.kartki.wymusInstancje()] : [])] : null;
  // drukarki, wiązki i place budowy (stopniowy wzrost): partie z licznikiem ≥ 2
  const przywrocCokoly = cokoly?.wymusInstancje();
  const przywrocDrk = drk.wymusInstancje(), przywrocCiag = ciagB?.wymusInstancje();
  // auta i piesi: na starcie nikogo nie ma, więc na czas rozgrzewki stoją po dwa puste egzemplarze (na płaskiej stronie aż do klatek w trybie 3D)
  const przywrocRuch = [pojazdy, piesi].flatMap((q) => (q ? q.siatkiRozgrzewki() : [])).map((q) => { const n = q.geometry.instanceCount; q.visible = true; q.geometry.instanceCount = Math.max(2, n); return () => { q.visible = n > 0; q.geometry.instanceCount = n; }; });
  // duch drogi: odcinek mostu i tunelu (duch, rentgen, położona nawierzchnia)
  const przywrocDuch = duch.rozgrzewka();
  // lądowanie cytadeli (start z orbity): płomień, struga i pył widoczne na czas kompilacji
  const przywrocLad = LAD ? LAD.rozgrzewka() : null;
  // model cytadeli: oba poziomy szczegółu, silniki i pył widoczne na czas kompilacji
  const przywrocCm = CM && HAM ? [CM.rozgrzewka(), HAM.rozgrzewka(), ...(ATM ? [ATM.rozgrzewka()] : [])] : null;
  siatka3D.pokaz(true);
  // swobodna kamera 3D: daleki grunt (materiał gruntu) i tło w obu trybach; kompilacja też kamerą perspektywiczną
  dalekiGrunt.visible = true;
  if (renderer.info.calls === 0) renderer.info.calls = 1;
  if (G) {
    k3.ustaw(widok, innerWidth, innerHeight);
    await G.rozgrzej(scena, (u) => kurtyna(`miasto: ${Math.round(u * 100)}%`));
  } else {
    const poprz = renderer.getRenderTarget();
    k3.ustaw(widok, innerWidth, innerHeight);
    let kompilacje;
    // Zlecenie kompilacji rysuje też cień. Oddaj cel planetarnemu postowi przed await,
    // aby nie skompilował przypadkowych wariantów MSAA na celu miasta w następnej klatce.
    rozgrzewamPass = true;
    try {
      renderer.setRenderTarget(scenePass.renderTarget);
      kompilacje = [compileAsyncNaCelu(renderer, scena, k3.kam), compileAsyncNaCelu(renderer, scena, kam)];      // 3D pierwsza (`scenePass`)
    } finally { renderer.setRenderTarget(poprz); rozgrzewamPass = false; }
    await Promise.all(kompilacje);
  }
  S.rozgrzewkaMiasta = !G;
  if (!G) {
    renderer.setAnimationLoop(klatka);
    await czekajKlatek(4);
  }
  przywrocNakl();
  przywrocKom();
  przywrocMosty();
  if (przywrocLas) for (const f of przywrocLas) f();
  przywrocCokoly?.();
  przywrocDrk(); przywrocCiag?.();
  przywrocDuch();
  if (przywrocLad) przywrocLad();
  if (przywrocCm) for (const f of przywrocCm) f();
  przywrocOgien?.();
  if (przywrocBud) { przywrocBud(); S.cienKlatki = Math.max(S.cienKlatki, 2); if (!G) await czekajKlatek(2); }
  dalekiGrunt.visible = false;
  // klatki rozgrzewki w trybie 3D (tło z gradientem, mgła, daleki grunt, pass cienia z bryłą trybu 3D) — potem start
  // w kamerze swobodnej (domyślna, decyzja 2026-12-08): punkt przed cytadelą, kąt 32°
  if (G) trybKamery = 'swobodna'; else { przelaczKamere('swobodna', false); await czekajKlatek(3); }
  for (const f of przywrocRuch) f();
  { const f = przod(); widok.x = miasto.stan.cytadela.x + f[0] * KADR_STARTU.celStartu; widok.y = miasto.stan.cytadela.y + f[1] * KADR_STARTU.celStartu; }
  k3.st.el = KADR_STARTU.el; k3.st.d = KADR_STARTU.d;
  ustawKamere();
  if (L?.meble) { latarnieDrogGlownych(); odswiezPropy(); }      // drogi, z którymi miasto startuje
  // las wokół kadru startowego od razu (pod kurtyną) — cytadela stoi w lesie od pierwszej klatki
  if (L) { oknoLasu(true); S.cienKlatki = Math.max(S.cienKlatki, 2); if (!G) await czekajKlatek(2); }
  // Poczekaj na kompilacje także z próbnego widoku perspektywicznego. Odtwórz statyczny
  // cień po ostatnim pominiętym rysunku, zanim pierwszy kadr będzie dostępny graczowi.
  while (kompilacjeMiasta.length) {
    await Promise.all(kompilacjeMiasta.splice(0));
    S.cienKlatki = Math.max(1, S.cienKlatki);
    await czekajKlatek(1);
  }
  const tRozgrzewki = performance.now() - tR;
  ustawNarzedzie('droga', { klasa: 'ulica', ksztalt: 'prosta' });
  pokazStan('Cytadela wylądowała — prowadź drogi od czterech bram (koniec krótkiego początku drogi przy każdej bramie).');

  // — hak narzędzi
  hak.wykonaj = (p) => polecenie(p);
  hak.setView = (v = {}) => {
    // swobodna kamera 3D: kamera 'swobodna' | 'gra' (od razu, bez przejścia; `plynnie: true` — z przejściem) — przed
    // celem i zoomem (przełączenie przelicza zoom ze skali 3D); el — kąt nad horyzontem [°], d — odległość od punktu [m]
    if (v.kamera) przelaczKamere(v.kamera, !!v.plynnie);
    if (Number.isFinite(v.x)) widok.x = v.x;
    if (Number.isFinite(v.y)) widok.y = v.y;
    if (Number.isFinite(v.zoom)) widok.zoom = ogranicz(v.zoom, ZOOM.min, ZOOM.max);
    if (Number.isFinite(v.kurs)) { widok.kurs = v.kurs; obrot = null; }   // kierunek świata u góry ekranu [rad]
    if (v.pora) { if (G) { G.niebo.ustaw(v.pora); napisPory(); } else ustawPore(v.pora); }
    if (Number.isFinite(v.el)) k3.st.el = v.el;
    if (Number.isFinite(v.d)) k3.st.d = v.d;
    ustawKamere(); odswiezPodglad();
    return true;
  };
  hak.obroc = (kier) => { obroc(kier < 0 ? -1 : 1); return true; };
  hak.bliska = (tryb) => ustawBliska(tryb);
  hak.bloomDzien = (tryb) => ustawBloomDzien(tryb);
  hak.ulica = (tryb) => ustawUlice(tryb);
  hak.materialBudynkow = (tryb) => ustawMaterialBudynkow(tryb);
  hak.swiatloMiasta = (tryb) => ustawSwiatloMiasta(tryb);
  hak.szklo = (tryb) => (tryb ? ustawSzklo(tryb) : S.szklo ?? 'nowe');
  /** Zestaw strefy mieszkaniowej: 'terranova' / 'megamiasto' (jak przycisk). */
  hak.zestaw = (nazwa) => ustawZestawMieszkaniowej(nazwa);
  hak.zestawStrefy = (typ, nazwa) => ustawZestawStrefy(typ, nazwa);
  // czas reklam (ekrany, neony): liczba [s] — zamrożony (zrzuty, seria klatek), null — z klatki
  hak.czasReklam = (s = null) => (budynki ? budynki.zamrozCzas(s) : null);
  // wysokość budynku z modelu, w którym stoi (granica kamery 3D — dla `kamera3D.js`)
  hak.wysokoscBudynku = (b) => (budynki ? budynki.wysokosc(b) : null);
  /** Pomiar (zrzuty A/B przy dowolnym zoomie): poziom budynków wymuszony — 'bliska' / 'skorupa', null — z zoomu; nowa mapa cienia. */
  hak.wymusPoziom = (v) => { const w = budynki ? budynki.wymusPoziomBliska(v) : null; S.cienKlatki = Math.max(S.cienKlatki, 2); return w; };
  /** Pomiar GPU (`?gpuCzas=1`): czyści pierścień czasów — stats().gpu opisuje klatki od tej chwili. */
  hak.gpuOdNowa = () => { gpuN = 0; return true; };
  /** Domy z puli grup (`grupyTn.js`): true — nowe, false — dawne; 'od-nowa' — zbiera modele, które teraz stoją. Zwraca liczby puli. */
  hak.grupy = async (tak = true) => {
    if (tak === 'od-nowa' && S.grupy) { S.grupy.wlacz(false); S.grupy.mesh.removeFromParent(); S.grupy.mCien.removeFromParent(); S.grupy.glebia.removeFromParent(); const stara = S.grupy; S.grupy = null; await Promise.race([czekajKlatek(3), new Promise((ok) => setTimeout(ok, 1500))]); stara.g.zwolnij(renderer); stara.material.dispose(); stara.glebia.material.dispose(); stara.mCien.material.dispose(); }
    if (tak && !S.grupy) { const { utworzGrupyTn } = await import('./budowa-miasta/grupyTn.js'); const nowa = await utworzGrupyTn({ budynki, U: mat.U, slonce: G ? G.swiatloSceny : slonce, uwaga });
      if (G) {      // na planecie rysuje gospodarz: on zna chwilę, w której miasto, kamera i Słońce stoją już na tę klatkę, i ma własną rozgrzewkę
        G.przedRysunkiem = (kam, wierszy, zCieniem) => S.grupy?.klatka(renderer, kam, wierszy, zCieniem);
        for (const o of [nowa.glebia, nowa.mesh, nowa.mCien]) { await G.rozgrzej(o); o.visible = false; }
      } else {
        // AGENT: kompiluj CAŁĄ scenę. Sama siatka (`compileAsync(mesh, kamera, scena)`) dostaje w three r183 pustą scenę bez mapy otoczenia i tak zostaje: szyby i złoto traciły odbicia.
        // rozgrzewka przed pierwszą klatką: cel passa tylko na czas zlecenia (jak przy nowym zestawie modeli), siatka cienia kompiluje się w pierwszym rysunku mapy
        const poprz = renderer.getRenderTarget(); let zlecenie; nowa.mesh.visible = nowa.glebia.visible = true;
        try { renderer.setRenderTarget(scenePass.renderTarget); zlecenie = compileAsyncNaCelu(renderer, scena, k3.kam); } finally { renderer.setRenderTarget(poprz); nowa.mesh.visible = nowa.glebia.visible = false; }
        await zlecenie;
      }
      S.grupy = nowa;
    }
    S.grupy?.wlacz(!!tak); S.cienKlatki = Math.max(S.cienKlatki, 2);
    return S.grupy ? { ...S.grupy.stan, ...S.grupy.g.stan } : null;
  };
  /** Tylko narzędzia: dopuszczalny błąd grup w pikselach (0,02 — wszędzie pełne modele). */
  hak.progGrup = (v) => { if (S.grupy && Number.isFinite(v)) S.grupy.oko.prog = v; return S.grupy?.oko.prog; };
  hak.glebiaGrup = (tak) => S.grupy?.zGlebia(tak);
  /** Tylko narzędzia: ile grup i wierzchołków (z wypełnieniem klas) karta wybrała do rysunku. */
  const odczytWidoku = async (w) => { const [a, b] = (await Promise.all([w.rozkaz, w.rozkazBlokow].map((q) => renderer.getArrayBufferAsync(q)))).map((q) => new Uint32Array(q)), grupy = []; let wierzcholkow = 0; for (let k = 0; k < a.length; k += 4) { grupy.push(a[k + 1]); wierzcholkow += a[k] * a[k + 1]; } return { bloki: b[0], grupy, wierzcholkow }; };
  hak.odczytGrup = async () => (S.grupy ? { oko: await odczytWidoku(S.grupy.oko), cien: await odczytWidoku(S.grupy.cien) } : null);
  hak.runFrames = (n = 1) => czekajKlatek(n);
  /** Dziennik ostatnich `n` klatek (≤ 600): [{ render, wzrost, zdarzenia, cien }] [ms]. */
  hak.dziennik = (n = 600) => { const D = S.dziennik, out = []; if (!D) return out; for (let k = Math.max(0, S.klatki - Math.min(600, n) + 1); k <= S.klatki; k++) { const i = (k % 600) * 4; out.push({ render: +D[i].toFixed(2), wzrost: +D[i + 1].toFixed(2), zdarzenia: D[i + 2], cien: D[i + 3] }); } return out; };
  /** Poziom narzędzia drogi (mosty i tunele): bez argumentu — odczyt, liczba — ustawienie (POZIOMY.min…max). */
  hak.poziom = (p) => { if (Number.isInteger(p)) zmienPoziom(p - S.poziom); return S.poziom; };
  /** Wskazanie pod pikselem (px, py): drogi pod promieniem kursora od wierzchu (mosty nad drogami, tunele). */
  hak.wskaz = (px, py) => { gruntPod(px, py); return podPromieniem(); };
  hak.narzedzie = (n, opcje = {}) => { ustawNarzedzie(n, opcje); return true; };
  // BUDŻET: pole opcjonalne `budzet` zapisu (stary zapis bez pola — konto startowe; wersja stanu miasta bez zmian)
  hak.zapisz = () => ({ ...zapiszMiasto(miasto), budzet: zapiszBudzet(budzet), gospodarka: zapiszGospodarke(gosp), zegar: zapiszZegar(zegar) });
  /** Zegar miasta: { dzien, godzina, napis, niebo }. `ustaw` — godzina od razu (zrzuty, próby). */
  hak.zegar = (ustaw = null) => { if (Number.isFinite(ustaw)) zegar = utworzZegar({ dzien: zegar.dzien, godzina: ustaw }); return { dzien: zegar.dzien, godzina: zegar.godzina, napis: napisGodziny(zegar.godzina), niebo: G ? G.niebo.tryb : null }; };
  /** Budżet dla paska: konto, bilans bieżący (przychód, koszty, różnica / mies.), postęp miesiąca, ostatni rozliczony. */
  hak.budzet = () => { const { podatki: _, ...bil } = bilansMiasta(gosp, miasto.stan); return { konto: budzet.konto, ...bil, miesiace: budzet.miesiace, czasMiesiaca: budzet.czasMiesiaca, miesiacS: BUDZET.miesiacS, ostatni: budzet.ostatniBilans }; };
  /** Panel podatków (`ui/podatki.js`). Funkcje, nie obiekty: wczytanie miasta podmienia `gosp` i `budzet`. */
  hak.podatki = {
    dane: () => danePodatkow(gosp, budzet, miasto.stan), prognoza: (p) => prognozaPodatkow(gosp, miasto.stan, p),
    zatwierdz: (p) => zatwierdzPodatki(gosp, p), danina: () => sciagnijDanine(gosp, budzet)
  };
  /** Bank i pożyczki (`ui/bank.js`); `jest` — stoi bank albo miasto jeszcze coś spłaca. */
  hak.bank = {
    jest: () => bankObudzony(gosp), dane: () => daneBanku(gosp, budzet, miasto.stan),
    wez: (klucz) => wezPozyczke(gosp, budzet, miasto.stan, klucz), splac: (nr) => splacPozyczke(gosp, budzet, nr)
  };
  /** Panel imprez i rozrywki (`ui/imprezy.js`). */
  hak.rozrywka = {
    dane: () => danePanelu(gosp, budzet), prognoza: (z) => prognozaImprezy(gosp, z), przeszkoda: (z) => przeszkoda(gosp, z, budzet.konto),
    zamow: (z) => zamowImpreze(gosp, budzet, z), odwolaj: (nr) => odwolajImpreze(gosp, budzet, nr), cena: (v) => ustawCene(gosp, v), limit: (v) => ustawLimit(gosp, v)
  };
  /** Kamera płynnie nad punkt (x, y) i zaznaczony budynek `id`. Klawisz ruchu, przeciągnięcie albo kółko od razu oddaje ją graczowi. */
  hak.pokazMiejsce = ({ id = null, x, y }) => { S.dolot = { x0: widok.x, y0: widok.y, d0: k3.st.d, x, y, d: Math.min(k3.st.d, 260), t0: null }; if (id) zaznaczBudynek(id); };
  /** Do zrzutów: lista pożarów zamiast listy gospodarki i jej zegar [s]; null — wraca gospodarka. */
  hak.probaPozarow = (lista, { t = 1000, wolne = null, wozy = null } = {}) => { S.pozaryProby = lista; S.wolneOgnie = wolne; S.wozyProby = wozy; S.czasProby = lista ? t : undefined; return ogien?.stats(); };
  /** Panel pożarów (`ui/pozary.js`). `widac` — czy pożary są w tej grze włączone (bezpiecznik gospodarki). */
  hak.pozary = { dane: () => danePozarow(gosp), ustaw: (tak) => ustawPozary(gosp, tak), pokaz: hak.pokazMiejsce, widac: () => !!gosp.pozaryCzynne };
  /** Gospodarka dla paska: ludność, praca, media, zadowolenie, renoma, statek, popyt i uwagi. */
  hak.gospodarka = () => podsumowanie(gosp);
  /** Zaznaczony budynek: ludzie, media, zadowolenie z powodami, poziom strefy i to, czego brakuje jej do następnego; null — nic. */
  hak.budynek = () => opisBudynku();
  hak.zaznacz = (id) => zaznaczBudynek(id);
  /** Kliknięty agent (`opisAgenta`) albo null. */
  hak.agent = (nr) => { if (nr !== undefined) zaznaczAgenta(nr || null); return S.agent ? opisAgenta(agenci, gosp, S.agent) : null; };
  /** Numery i miejsca widocznych agentów grupy `grupa` (`GRUPA` w `agenciLiczby.js`), dla prób: [[numer, x, y, model]]. */
  hak.agenciGrupy = (grupa) => { const B = agenci.bufor, o = []; for (let i = 0; i < B.n; i++) if (B.klasa[i] && !B.ukryty[i] && B.grupa[i] === grupa) o.push([B.numer[i], Math.round(B.teraz[i * 8]), Math.round(B.teraz[i * 8 + 1]), B.model[i]]); return o; };
  hak.agenci = () => ({ piesi: piesi ? { ...piesi.stats } : null, wBudowlach: wBudowlach ? { ...wBudowlach.stats } : null, ...(ruchUlic?.stats || {}), ...(pojazdy ? { kadr: pojazdy.stats.wKadrze, rysunki: pojazdy.stats.rysunki, partieMs: pojazdy.stats.ms } : {}), czas: agenci.czas, krokMs: S.agenciMs, maksMs: S.agenciMaks });
  /** Mapa wartości miejsca: true / false, bez argumentu — odczyt. */
  /** Widok sieci: 'prad' | 'woda' włącza, null gasi, bez argumentu — zdanie dla paska. */
  hak.siec = (co) => (co === undefined ? (S.siec ? S.siecOpis || '' : '') : pokazSiec(co));
  hak.polaczenia = () => ({ ...pol3D.stats(), siec: siec3D.stats(), budowa: zadaniaPol.size, stan: stanPolaczen(gosp) });
  hak.wartosc = (tak) => (tak === undefined ? wartosc3D.widoczna : pokazWartosc(!!tak));
  /** Patrycjusze: zgoda na przyjmowanie i odpowiedź na żądanie. */
  hak.patrycjusze = { przyjmuj: (tak) => ustawPatrycjuszy(gosp, tak), odpowiedz: (tak) => odpowiedzPrzywilej(gosp, tak) };
  /** Budżet — ustawienie konta (próby „brak środków”): { konto } → stan konta. */
  hak.konto = (v) => { if (Number.isFinite(v)) budzet.konto = Math.round(v); return budzet.konto; };
  hak.wczytaj = async (dane) => {
    if (typeof dane === 'string') dane = JSON.parse(dane);
    if (dane && 'budzet' in dane) { const { budzet: bz, ...reszta } = dane; budzet = wczytajBudzet(bz); dane = reszta; } else budzet = wczytajBudzet(null);
    // stary zapis bez gospodarki — nowa kolonia z pionierami w cytadeli
    if (dane && 'gospodarka' in dane) { const { gospodarka: go, ...reszta } = dane; gosp = wczytajGospodarke(go); dane = reszta; } else gosp = wczytajGospodarke(null);
    { const { zegar: z = null, ...reszta } = dane || {}; zegar = wczytajZegar(z); if (dane) dane = reszta; }   // dawny zapis bez zegara zaczyna rano
    agenci = nowiAgenci();                        // ruchu się nie zapisuje: ludzie wyjeżdżają od nowa
    zaznaczBudynek(null);
    budzet.ksiega = [];   // historia wczytanego miasta jest pusta — nic do cofnięcia
    // wczytanie: obraz od nowa ze stanu (wszystkie strefy jako dodane, wszystkie kawałki dróg brudne). Stopniowy wzrost:
    // stan wzrostu z zapisu (budowa w toku, drukarki w locie); zapis bez niego (wersja 5, „od razu”) — wszystko zbudowane
    const stareStrefy = [...budynkiStref.keys()];
    if (budynki) for (const l of budynkiStref.values()) for (const b of l) budynki.drukuj(b, null);
    przebudujObraz({ kawalkiDrog: [], strefy: { dodane: [], usuniete: stareStrefy }, budowle: { dodane: [], usuniete: miasto.stan.budowle || [] } });
    // drogi w budowie: wczytane miasto ma drogi gotowe
    zadaniaDrog.clear(); zadaniaPol.clear(); for (const id of pol3D.lista()) { pol3D.usun(id); podpisyPol.delete(id); ustawModelePol(id, []); } pamiecGruntu.clear(); pamiecTarasow.clear(); kolejkaTarasow.clear(); tarasyGotowe.length = 0; sieciStref.clear(); listyDrog.clear(); rozebrane.clear(); S.przelew = null; S.przelania?.clear();
    miasto = wczytajMiasto(dane, { teren: G?.teren });   // stary zapis zostaje przy dawnym układzie osiedli
    pokazOsiedla();
    BD = nowaBudowaDrog();
    siatkiDrog.zmiana(zadaniaDrog);
    odswiezDucha();
    let gotowe = false;
    if (S.wzrost === 'stopniowy') {
      const W = wczytajWzrost(miasto.stan.wzrost);
      if (W) {
        miasto.stan.wzrost = W;
        // układ stref mógł się zmienić w kodzie od czasu zapisu: stojące budynki przechodzą do nowych stref po miejscu
        uzgodnijStrefy(W, miasto, (b) => ({ ...dlaWzrostu(b), b }));
        S.ulepszenie = W.oslona === false ? 'rozbiorka' : 'rusztowanie'; if (S.animacja === 'dawna') W.styl = 'dawny'; else delete W.styl; } else { miasto.stan.wzrost = nowyWzrost(); gotowe = true; }
      ustawUlepszenie();
    } else delete miasto.stan.wzrost;
    przygotujGospodarke(gosp, miasto, wzrostW());   // dojazdy i mapa wartości liczą się tutaj, a nie w pierwszej klatce gry
    przebudujObraz({ kawalkiDrog: wszystkieKawalki, strefy: { dodane: miasto.stan.strefy.map((s) => s.klucz), usuniete: [] }, budowle: { dodane: miasto.stan.budowle || [], usuniete: [] } }, { gotowe });
    odswiezPlace();
    wszystkieKomorki();
    await czekajKlatek(2);
    return liczbyMiasta(miasto);
  };
  hak.ekran = naEkran;
  /**
   * BUDOWLE OSOBNE (harness): `hak.budowla(rodzaj, x, y)` — budowa w miejscu dosuniętym do drogi najbliższej (x, y) jak
   * narzędzie (wynik polecenia + miejsce), `hak.budowle()` — lista budowli stanu z drukiem w toku i modelami w obrazie.
   */
  hak.budowla = async (rodzaj, x, y) => {
    const b = dopasujBudowle(miasto.stan, rodzaj, x, y, { siatka: S.siatka });
    if (!b) return { ok: false, blad: 'brak drogi w zasięgu' };
    return { ...(await polecenie({ typ: 'budowla', rodzaj, x: b.x, y: b.y, obrot: b.obrot })), miejsce: b };
  };
  /** Ręczny stan stadionu do zrzutów: { scena: 'mecz', frekwencja: 0.8, dach: 0 }; null — z powrotem za rozgrywką. */
  /** Próby: ręczny stan wszystkich parków { dziala, pelne 0…1 }; null — z gospodarki. */
  hak.stanParkow = (st) => { stanParkuReczny = st; };
  hak.stadion = (id, st) => { stadiony.recznie(id, st); S.cienKlatki = Math.max(S.cienKlatki, 2); return true; };
  /** Ręczny stan budowli danego rodzaju do zrzutów: { scena: 0…7, dach: 0…1 }; null — z powrotem za gospodarką. */
  hak.stanBudowli = (rodzaj, p) => { S.stanyReczne = { ...S.stanyReczne, [rodzaj]: p }; return true; };
  hak.budowle = () => ({
    stan: (miasto.stan.budowle || []).map((b) => ({ ...b, druk: drukBudowli.has(b.id), wObrazie: budowleObrazu.has(b.id) })),
    modele: S.budowleModele || [], wysokosci: Object.fromEntries([...budowleObrazu.values()].map((r) => [r.id, budynki ? budynki.wysokosc(r) : null]))
  });
  /** Stopniowy wzrost — prędkość czasu: { predkosc: 0 | 1 | 3 } (bez argumentu — odczyt); zwraca { czas, predkosc }. */
  hak.czas = (o = {}) => { if (o && o.predkosc !== undefined) ustawPredkosc(o.predkosc); return { czas: wzrostW() ? wzrostW().czas : null, predkosc: S.predkosc }; };
  /** Przewinięcie wzrostu o `s` s czasu symulacji (od razu, ze zdarzeniami druku); zwraca liczby wzrostu. */
  hak.przewin = (s = 0) => { 
    const W = wzrostW(); if (!W) return null;
    // wzrost pyta gospodarkę o zgodę na poziom, więc oba zegary idą razem, po sekundzie
    const ev = [];
    for (let r = Math.max(0, +s || 0); r > 1e-9; r -= 1) { const d = Math.min(1, r); krokWzrostu(W, d, ev, opcjeWzrostu); krokZegara(zegar, d); krokGospodarki(gosp, d, miasto, W, [], zegar.godzina); krokAgentow(agenci, d, gosp, miasto); krokBudzetu(budzet, d, gosp, miasto.stan, []); }
    zdarzeniaWzrostu(ev);
    while (S.przelew && !S.przelew.next().done);
    S.przelew = null;
    if (S.przelania) { for (const k of S.przelania) przelejGrunt(W, k); S.przelania.clear(); } dokonczTarasy(); S.cienKlatki = Math.max(S.cienKlatki, 2); return liczbyWzrostu(W); };
  /** Przełącznik „Wzrost”: 'stopniowy' | 'odrazu' (bez argumentu — odczyt). */
  hak.wzrost = (t) => (t ? ustawWzrost(t) : S.wzrost);
  hak.ulepszenie = (t) => ustawUlepszenie(t);
  /** Przełącznik „Osiedla”: true — z drogami, false — dawne (bez argumentu — odczyt); `siecOsiedla(klucz)` — sieć strefy, jak u agentów. */
  hak.osiedla = (t) => (t === undefined ? pokazOsiedla() : ustawOsiedla(t));
  hak.siecOsiedla = (k) => siecStrefy(k);
  /** Tarasy domów: ile stref czeka, a po kluczu wynik `krokiTarasow`. */
  hak.tarasy = (k) => (k ? grunt.tarasyStrefy(k) : { czeka: kolejkaTarasow.size + tarasyGotowe.length + (S.taras ? 1 : 0) });
  /** Przełącznik „Animacja budowy”: 'nowa' | 'dawna' (bez argumentu — odczyt). */
  hak.animacja = (t) => ustawAnimacje(t);
  /** Ciąg budowy jednego domu: przełącznik, „Pokaż”, „Jeszcze raz” i liczby. */
  hak.ciag = { ustaw: ustawCiag, pokaz: pokazCiag, jeszczeRaz: jeszczeRazCiag, stats: () => ciagB?.stats() ?? null };
  /** Budowa dróg: tryb (`'drony'` / `'odrazu'`; bez argumentu — bez zmiany) i liczby. */
  hak.drogi = (t) => ({ tryb: ustawDrogi(t), ...liczbyBudowyDrog(BD), duch: duch.stats(), siatki: siatkiDrog.liczby(), drony: drk.stats().drony });
  /**
   * POKRYCIE TERENU (wymienne — sesja planety poda pokrycie z terenu planety): `fn(x, y, out)` → out = { las, laka, typ,
   * wiek } (0…1), null — domyślne (szum i odległość od cytadeli). Mapa liczy się od nowa w miejscu, wszystkie komórki lasu
   * i tekstura gruntu też. Zwraca liczby mapy.
   */
  hak.pokrycieTerenu = (fn = null) => {
    if (!L || G) return null;
    L.LB.wypelnijMape(L.mapa, typeof fn === 'function' ? fn : L.LB.pokrycieDomyslne({ ziarno: miasto.stan.ziarno, cytadela: miasto.stan.cytadela }));
    const K = 192, n = Math.ceil(R_TERENU / K) + 1, klucze = [];
    for (let kx = -n; kx < n; kx++) for (let ky = -n; ky < n; ky++) klucze.push(`${kx},${ky}`);
    L.lasy.uniewaznij(klucze);
    L.LB.danePokrycia(L.mapa, L.maska, L.dane);
    UG.pokrycie.wezel.value.needsUpdate = true;
    S.cienKlatki = Math.max(S.cienKlatki, 2);
    return L.mapa.liczby;
  };
  /** Las (narzędzia): stan okna lasu, propy, maska zabudowy, ostatnie odświeżenia po poleceniach. */
  /** Barwy koron drzew z kartek (true — paleta, false — sama zieleń): drzewa i las z daleka na gruncie. */
  hak.barwyKoron = (v = true) => {
    if (!L?.kartki) return null;
    L.kartki.ustawBarwy(!!v);
    if (UG.pokrycie?.uBarwyKoron) UG.pokrycie.uBarwyKoron.value = v ? 1 : 0;
    return !!v;
  };
  /** Meble ulicy: `wl(false)` — dawne propy (porównanie), `stats()`, `swiatla()` — środki kloszy w metrach miasta. */
  hak.meble = L?.meble ? { wl: (v) => { S.meble = !!v; odswiezPropy(); S.cienKlatki = Math.max(S.cienKlatki, 2); return S.meble; }, stats: L.meble.stats, swiatla: L.meble.swiatla, miejsca: L.meble.miejsca, proba: (lista) => { L.propyStref.set('meble-proba', lista); odswiezPropy(); S.cienKlatki = Math.max(S.cienKlatki, 2); } } : null;
  hak.las = L ? { stats: () => ({ lasy: L.lasy.stats(), propy: L.propy.stats(), kartki: L.kartki ? L.kartki.stats() : null, maska: L.maska.liczby, mapa: L.mapa.liczby, odswiezenia: L.odswiezenia.slice(), czasMs: L.czasMs }), N: L.lasy.N, kartki: L.kartki || null,
    /** Pozycje katalogu z egzemplarzami w oknie: [nazwa, liczba, czy rysują je drzewa z kartek]. */
    partie: () => L.lasy.partie.filter((p) => p && p.n).map((p) => [p.wpis.nazwa, p.n, p.zastap]) } : null;
  hak.stats = () => ({
    widok: { ...widok }, kamera: { tryb: trybKamery, przejscie: !!przejscie, el: +k3.st.el.toFixed(2), d: +k3.st.d.toFixed(1), fov: +k3.st.fov.toFixed(2), wysokosc: +k3.st.wysokosc.toFixed(1), near: +k3.st.near.toFixed(2), far: Math.round(k3.st.far), mglaOd: Math.round(k3.st.mglaOd), mglaDo: Math.round(k3.st.mglaDo), skala: +skalaW(widok.x, widok.y).toFixed(3), budynkiWysokosci: wysokosci.liczba() }, narzedzie: S.narzedzie, klasa: S.klasa, ksztalt: S.ksztalt, strefa: S.strefa, pora: S.pora, bloomDzien: S.bloomDzien || 'gra', progBloomu: +bloom.threshold.value.toFixed(2),
    poziom: S.poziom, mosty: mosty.stats(), miasto: liczbyMiasta(miasto), grunt: grunt.stats(), budynki: budynki ? budynki.stats() : null, nakladki: nakl.stats(), komorki: kom3D.stats(),
    czasy: { gruntStartMs: Math.round(tGruntuStart), budynkiMs: Math.round(S.budynkiMs || 0), rozgrzewkaMs: Math.round(tRozgrzewki), gotowyMs: Math.round(S.gotowyMs || 0), odStartuMs: Math.round(performance.now() - T_START), zestawWTleMs: S.zestawStartMs ?? null },
    klatka: { numer: S.klatki, rysunki: S.rysunki, trojkaty: S.trojkatyKlatki, renderCpuMs: +(S.renderMs || 0).toFixed(2), ...(L ? { lasCpuMs: +(S.lasMs || 0).toFixed(2) } : {}) },
    las: L ? { wlaczony: true, okno: L.lasy.stats(), propy: L.propy.stats(), kartki: L.kartki ? L.kartki.stats() : null, maska: L.maska.liczby, mapa: L.mapa.liczby, czasMs: L.czasMs } : { wlaczony: false },
    pomiary: S.pomiary.slice(-30), komunikat: S.komunikat, blad: S.blad,
    drogi: { tryb: S.drogi, ...liczbyBudowyDrog(BD) },
    wzrost: { tryb: S.wzrost, predkosc: S.predkosc, ...(wzrostW() ? liczbyWzrostu(wzrostW()) : {}), drukowBudynkow: budynki ? budynki.liczbaDrukow() : 0, obraz: drk.stats(), cpuMs: +(S.wzrostMs || 0).toFixed(3) },
    gospodarka: { cpuMs: +(S.gospodarkaMs || 0).toFixed(3), maksMs: +(S.gospodarkaMaks || 0).toFixed(2), maksCzas: S.gospodarkaMaksCzas ?? null },
    pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), pominiete: S.pominiete, uwagi: S.uwagi.slice(), bledy: S.bledy.slice(),
    okno: { szer: innerWidth, wys: innerHeight, dpr },
    gpu: GPU_CZAS ? (() => {
      const n = Math.min(gpuN, gpuR.length), a = Array.from(gpuR.subarray(0, n)).sort((x, y) => x - y);
      return { kernele: +(S.gpuKernele || 0).toFixed(3), klatek: n, p10: n ? +a[Math.floor(n * 0.1)].toFixed(3) : null, p50: n ? +a[Math.floor(n * 0.5)].toFixed(3) : null, p95: n ? +a[Math.min(n - 1, Math.floor(n * 0.95))].toFixed(3) : null };
    })() : null
  });
  hak.wnetrze = { wys, renderer, scena, kam, k3, niebo, teren: TM, dalekiGrunt, grunt, budynki, nakl, cyt, mat, UG, bloom, scenePass, drk, pojazdy, piesi, wBudowlach, get agenci() { return agenci; }, get gosp() { return gosp; }, get miasto() { return miasto; } };
  Object.defineProperty(hak, 'miasto', { get: () => miasto });
  // AGENT: pasek budowy (`budowa-miasta/ui/`) — kompas i skala: kierunek świata u góry ekranu [rad] i px ekranu na metr w środku widoku.
  hak.kompas = () => ({ kurs: widok.kurs, skala: skalaW(widok.x, widok.y) });
  // START Z ORBITY: kontekst strony dla przebiegu (kamera, teren, lądowanie, pora, las, narzędzia) — „Ląduj tutaj” aktywne
  if (ORB?.terenGotowy) await ORB.terenGotowy;
  if (ORB) zOrbity(() => {
    Object.assign(ctxOrb, {
      widok, k3, KAMERA3D, teren: TM, lad: LAD, cyt, drk, niebo, ustawKamere, przelaczKamere, trybKamery: () => trybKamery,
      kameraLotu: (v) => { S.kameraLotu = !!v; },
      zamknijPodglad: () => koniecZachodu(true),
      ustawSlonce: kierunekDnia,
      kierunekSlonca: scenaApi.kierunek, ustawPore, pora: () => S.pora,
      pokrycieTerenu: (fn) => hak.pokrycieTerenu(fn),
      przygotujLas: () => { if (L) { oknoLasu(true); S.cienKlatki = Math.max(S.cienKlatki, 2); } },
      narzedzie: (n, o = {}) => ustawNarzedzie(n, o), narzedzieTeraz: () => S.narzedzie, pokazStan,
      miasto: () => miasto, typStrefy: (b) => strefaMiasta(miasto, b.strefa)?.strefa?.typ ?? null,
      cienKlatki: (n) => { S.cienKlatki = Math.max(S.cienKlatki, n); }, syncPipeline: () => S.pipelineSync,
      // model cytadeli (statek) i jego silniki; kamera ujęć lądowania — poza wprost (mgła, cień i budynki wokół celu)
      model: CM, ham: HAM, atm: ATM,
      /** Fala uderzeniowa w poście: środek, promień, szerokość [m], siła [px przy 2560]; null — bez fali. */
      fala: (f, c) => { if (!FALA) return; if (f) FALA.ustaw(renderer, k3.kam, c.x, c.y, f.r, f.szer, f.sila); else FALA.wylacz(); },
      kameraWprost: (pos, cel, fov, mgla = null) => {
        const dx = cel[0] - pos[0], dy = cel[1] - pos[1], dz = cel[2] - pos[2], d = Math.hypot(dx, dy, dz);
        widok.x = cel[0]; widok.y = cel[1]; widok.kurs = Math.atan2(dy, dx);
        k3.st.d = Math.max(400, d); k3.st.el = 30; k3.st.fov = fov;
        ustawKamere3D();
        const K = k3.kam;
        K.position.set(pos[0], pos[1], pos[2]); K.up.set(0, 0, 1); K.lookAt(cel[0], cel[1], cel[2]);
        // wysoko (wejście w atmosferę): mgła i zasięg rysowania od wysokości kamery
        if (mgla) { niebo.U.uMglaOd.value = mgla[0]; niebo.U.uMglaDo.value = mgla[1]; }
        K.fov = fov; K.near = Math.max(0.5, Math.min(pos[2] * 0.3, d * 0.2, 40)); K.far = mgla ? mgla[1] * 1.05 : k3.st.far;
        K.updateProjectionMatrix(); K.updateMatrixWorld();
      }
    });
    hak.planeta = ORB.api;
    ORB.miastoGotowe();
  }, 'gotowość budowy');
  S.rozgrzewkaMiasta = false;
  // przyciski „Orbita” (start z orbity) i „Start: z orbity / od razu (dawne)”
  {
    const bo = $('w-orbita'), bs = $('w-start'), bc = $('w-cytadela-model');
    if (bc) {
      bc.style.display = START_ORBITA ? '' : 'none';
      bc.textContent = `Cytadela: ${CM ? 'model' : 'dawna bryła'}`;
      bc.classList.toggle('wl', !!CM);
      bc.addEventListener('click', (e) => {
        e.currentTarget.blur();
        const a = new URL(location.href);
        if (CYT_MODEL) a.searchParams.set('cytadela', 'dawna'); else a.searchParams.delete('cytadela');
        location.assign(a.toString());
      });
    }
    if (bo) { bo.style.display = ORB || G ? '' : 'none'; bo.addEventListener('click', (e) => { e.currentTarget.blur(); if (G) { G.naMape(); return; } if (zOrbity((o) => o.naOrbite(), 'odlot na orbitę') === undefined) bo.style.display = 'none'; }); }
    if (bs && G) bs.style.display = 'none';
    else if (bs) {
      bs.textContent = `Start: ${START_ORBITA ? 'z orbity' : 'od razu (dawne)'}`;
      bs.classList.toggle('wl', START_ORBITA);
      if (ORB) ORB.podlaczPrzyciskStartu(bs);
      else if (START_ORBITA) bs.addEventListener('click', (e) => { e.currentTarget.blur(); location.reload(); });
      else bs.addEventListener('click', (e) => { e.currentTarget.blur(); const a = new URL(location.href); a.searchParams.delete('start'); location.assign(a.toString()); });
    }
  }
  if (S.orbitaBlad) pokazStan(S.orbitaBlad, true);   // start z orbity padł przed odsłonięciem — jedna linia w pasku
  S.odsloniete = true;
  $('kurtyna').classList.add('gotowe');
  if (G) {
    // gospodarz woła klatkę miasta przed własnym rysunkiem i bierze z niej kamerę
    hak.klatka = klatka;
    hak.kamera = () => k3.kam;
    // `teren` — miejsce miasta na planecie: komórki przy bramach liczą się od nowa, bo woda i zbocza odmawiają budowy
    let bylo = false;
    hak.wejdz = (teren, slonce) => {
      // pierwsze wejście bierze Słońce z lądowania, następne zostawiają porę wybraną przez gracza
      if (!bylo) { bylo = true; kierunekDnia(slonce.az, slonce.el); ustawPore(S.pora); }
      const nowe = miasto.teren !== teren;
      if (nowe) { miasto.teren = teren; miasto.pamiecKomorek = null; przelicz(miasto); }
      if (nowe) agenci = nowiAgenci();
      G.zabudowa(miasto.stan, strefyZKsztaltem());
      if (nowe) { muryDzialek.clear(); grunt.przebuduj(odswiezMuryDzialek(null)); }
      // początki dróg przy bramach powstały na ekranie mapy, zanim było wiadomo, na jakim gruncie staną
      if (nowe) { grunt.przebuduj([...grunt.zmienionaWysokosc({ x0: -R_TERENU, y0: -R_TERENU, x1: R_TERENU, y1: R_TERENU })]); wszystkieKomorki(); }
      pokazKamere(); ustawKamere();
      S.cienKlatki = Math.max(S.cienKlatki, 2);
    };
    // przyciski, które przeładowują stronę albo dotyczą nieba i lasu dawnej strony
    for (const id of ['w-las', 'w-drzewa', 'w-cytadela-model']) { const el = $(id); if (el) el.style.display = 'none'; }
  }
  S.gotowyMs = performance.now() - T_START;
  // domyślny zestaw mieszkaniowej (pierwszy w katalogu — „Terra Nova — nowe”, budowle tn-1): wczytanie W TLE po odsłonięciu
  // (wspólny materiał rozgrzany na bryłach zastępczych — bez nowych pipeline'ów); strefa wylana wcześniej przechodzi do
  // budowli zestawu, gdy się wczytają
  // (każdy typ strefy, którego domyślny zestaw to tn-1: mieszkaniowa „Terra Nova — nowe”, handlowa „Terra Nova — handel”)
  if (budynki) {
    for (const [typ, zz] of Object.entries(ZESTAWY_STREF)) {
      const k0 = Object.keys(zz)[0];
      if (zz[k0].umowa !== 'tn-1') continue;
      ustawZestawStrefy(typ, k0).then((r) => { if (typ === 'mieszkaniowa') S.zestawStartMs = r.wczytanieMs ?? null; }).catch((e) => uwaga(`zestaw ${typ}: ${e?.message || e}`));
    }
  }
  // PRZYCISK „Las i wypełnienia” (`?las=0` — dawny wygląd): przeładowanie strony z tym samym miastem i widokiem (zapis
  // w sessionStorage — obraz z lasem i bez buduje się od startu: dawny wygląd idzie dawną ścieżką kodu, bit w bit)
  const KLUCZ_PRZENIES = 'budowa-miasta:przenies';
  {
    const b = $('w-las');
    if (b && !G) {
      b.textContent = `Las i wypełnienia: ${LAS_ON ? 'tak' : 'bez (dawne)'}`;
      b.classList.toggle('wl', LAS_ON);
      b.addEventListener('click', (e) => {
        e.currentTarget.blur();
        try {
          sessionStorage.setItem(KLUCZ_PRZENIES, JSON.stringify({ miasto: zapiszMiasto(miasto), widok: { x: widok.x, y: widok.y, zoom: widok.zoom, kurs: widok.kurs, pora: S.pora, kamera: trybKamery, el: k3.st.el, d: k3.st.d } }));
        } catch (er) { uwaga(`las: zapis miasta do przeładowania — ${er?.message || er}`); }
        const a = new URL(location.href);
        if (LAS_ON) a.searchParams.set('las', '0'); else a.searchParams.delete('las');
        kurtyna(LAS_ON ? 'Las i wypełnienia: bez (dawne)…' : 'Las i wypełnienia: tak…');
        $('kurtyna').classList.remove('gotowe');
        location.assign(a.toString());
      });
    }
    // PRZYCISK „Drzewa: z kartek / dawne” (`?drzewa=dawne`): przeładowanie z tym samym miastem i widokiem (jak „Las”);
    // bez lasu — ukryty
    const bd = $('w-drzewa');
    if (bd && !G) {
      bd.style.display = LAS_ON ? '' : 'none';
      bd.textContent = `Drzewa: ${DRZEWA_KARTKI ? 'z kartek' : 'dawne'}`;
      bd.classList.toggle('wl', DRZEWA_KARTKI);
      bd.addEventListener('click', (e) => {
        e.currentTarget.blur();
        try {
          sessionStorage.setItem(KLUCZ_PRZENIES, JSON.stringify({ miasto: zapiszMiasto(miasto), widok: { x: widok.x, y: widok.y, zoom: widok.zoom, kurs: widok.kurs, pora: S.pora, kamera: trybKamery, el: k3.st.el, d: k3.st.d } }));
        } catch (er) { uwaga(`drzewa: zapis miasta do przeładowania — ${er?.message || er}`); }
        const a = new URL(location.href);
        if (DRZEWA_KARTKI) a.searchParams.set('drzewa', 'dawne'); else a.searchParams.delete('drzewa');
        kurtyna(DRZEWA_KARTKI ? 'Drzewa: dawne…' : 'Drzewa: z kartek…');
        $('kurtyna').classList.remove('gotowe');
        location.assign(a.toString());
      });
    }
    // PRZYCISK „Korony: różnokolorowe / zielone” — barwy koron drzew z kartek i lasu z daleka na gruncie (uniformy, bez
    // przeładowania); tylko przy drzewach z kartek
    const bb = $('w-barwy');
    if (bb) {
      bb.style.display = DRZEWA_KARTKI && L?.kartki ? '' : 'none';
      const pokazBarwy = (v) => { bb.textContent = `Korony: ${v ? 'różnokolorowe' : 'zielone'}`; bb.classList.toggle('wl', v); };
      pokazBarwy(!G && !ctxOrb?.ladowisko);
      bb.addEventListener('click', (e) => {
        e.currentTarget.blur();
        if (!L?.kartki) return;
        const v = !(L.kartki.U.uBarwy.value > 0.5);
        hak.barwyKoron(v);
        pokazBarwy(v);
      });
    }
    // miasto i widok sprzed przeładowania (przycisk wyżej)
    const zap = G ? null : sessionStorage.getItem(KLUCZ_PRZENIES);
    if (zap) {
      sessionStorage.removeItem(KLUCZ_PRZENIES);
      try {
        const o = JSON.parse(zap);
        await hak.wczytaj(o.miasto);
        hak.setView(o.widok || {});
        if (L) { oknoLasu(true); S.cienKlatki = Math.max(S.cienKlatki, 2); }
      } catch (er) { uwaga(`las: wczytanie miasta po przeładowaniu — ${er?.message || er}`); }
    }
  }
  if (!hak.error) hak.ready = true;
}

