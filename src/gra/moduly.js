// ============================================================
// NOWA GRA — REJESTR MODUŁÓW (miejsce wpięcia kroków planu `docs/PLAN-nowa-gra-3d.md` § 5).
//
// Każdy krok planu (napęd i warp, walka, interfejs…) wpina się w powłokę JEDNYM modułem z własnego katalogu
// (`src/gra/<obszar>/modul.js`) i własną listą akcji (`src/gra/<obszar>/akcje.js` — czysta, bez three i DOM).
// Powłoka (`start.js`) woła haki modułów w stałych miejscach klatki; moduł NIE edytuje `start.js`, `akcje.js` ani `hud.js`
// — brakuje haka albo pola w `ctx`: dopisz je tutaj i w `start.js` jedną małą zmianą (opis w regule `gra-3d`).
//
// KONTRAKT MODUŁU (wszystkie pola poza `nazwa` opcjonalne):
//   nazwa                       — krótki identyfikator (hak narzędzi: `window.__gra.<nazwa>`)
//   async start(ctx)            — raz, po zbudowaniu świata, okrętów, wejścia i HUD, PRZED rozgrzewką pipeline'ów
//                                 (tu: budowa obrazu, wpisy `Core3D.warmup`, elementy DOM, rozkazy startowe do rdzenia)
//   akcja(id, ctx) → bool       — zbocze / stuknięcie akcji z listy modułu; true = obsłużone
//   wskaznik(typ, e, ctx) → bool — mysz na kanwie: typ 'down' | 'move' | 'up'; true = zdarzenie zużyte (powłoka nie
//                                 wykona swojej domyślnej obsługi: strzału testowego, obrotu wolnej kamery)
//   przedKrokiem(ctx, t)        — co klatkę przed krokami fizyki: `t.wej` (stery lotu gracza) można zmienić
//   poKrokuFizyki(ctx, stery)   — po każdym kroku fizyki przyjętym z workera (lustro ma stan po kroku; `SimClock.sim`
//                                 już przesunięty o DT — przesuwa go WYŁĄCZNIE powłoka, moduł nie woła `advance`)
//   poKamerze(ctx, t)           — po policzeniu kamery klatki (`t.cam`), przed `Core3D.syncCamera` i światem
//   przedRenderem(ctx, t)       — po kamerze i świecie klatki (`SimClock.beginRender`, planety, ring, pas), tuż przed
//                                 `Core3D.render()` (np. `WeaponFx.sync` — zapis początku pul efektów)
//   poRenderze(ctx, t)          — po `Core3D.render()` (HUD w DOM, nakładki 2D)
//   liniaHud(ctx) → string      — krótki dopisek do linii stanu HUD ('' = nic)
//   hak(ctx) → obiekt           — funkcje dla narzędzi (`scripts/webgpu/gra-zrzuty.mjs`), pod `window.__gra.<nazwa>`
//
// `ctx` (jeden obiekt na grę, pola dochodzą w trakcie startu): S (stan powłoki: pauza, mysz, bledy…), stan (stan renderu
// dla `RenderWorld`), uklad (mapa układu), u (przeliczenie fizyka ↔ gra ↔ scena, `uklad.js`), kam (kamera gry), kanwa,
// Core3D, zglos(tekst), F (kanał rozkazów do rdzenia fizyki), fiz (LUSTRO rdzenia — tylko odczyt), okr3d (obraz okrętów),
// sw (świat: planety, ring, pas), kule (ciała niebieskie), input (warstwa wejścia), hud, okno { W, H },
// przelaczniki (rejestr PRZEŁĄCZNIKÓW W GRZE — `src/gra/przelaczniki.js`, od początku startu), celeWalki (moduł walki: lista
// celów automatu { ids, n, namiar } — namiar T / Tab wrogi pierwszy, potem wskazane; obiekt trwały, tylko odczyt),
// rozmycieRuchu.bryly (moduł rozmycia ruchu: zbiór funkcji (R, ctx, t), które co klatkę dopisują pudła rzeczy ruchomych —
// platformy, statki spoza fizyki; bez pudła rzecz smuży się jak nieruchomy świat — reguła `rozmycie-ruchu`),
// miastoB (moduł miasta rozrywki Palma Nova, tylko gdy stoi: `uklad` z wodą i gruntem, `ekrany` — reguła `miasto-rozrywki`),
// tor (moduł toru szybkiego ruchu, tylko przy włączonym torze: `naStart()` stawia okręt na platformie, `strefy` — miejsca
// napisów toru na ekranie, które omijają podpisy interfejsu — reguła `tor-ringu`),
// wybuch(o) (moduł wnętrzności: wybuch na gazie gry w układzie gry — opcje jak `ExplosionFx.spawn`; brak, gdy efekt nie wstał),
// komunikatWalki(txt, kolor) (moduł walki: komunikat walki, interfejs stawia go nad taśmą broni — kolor '' albo 'poza'; bomby piszą tędy),
// encjeDodatkowe (moduł myśliwców: encje interfejsu maszyn — tablica trwała, odświeżana w `poKamerze` przed interfejsem;
// interfejs trzyma je OSOBNO — `sw.maszyny`: radar i znaki wrogich maszyn; namiar T / Tab, skan X i czujniki — tylko okręty),
// punktCelownika() (moduł walki, punkt sceny bez wstrząsu), odczucie (znacznik i zgłoszenia do rigu),
// komunikat(txt, 'info' | 'ok' | 'warn', sekundy) (moduł interfejsu: wiersz nad taśmą broni),
// scenaEkranu ({ scena, kamera } — ekran na całym oknie rysuje swoją scenę zamiast świata, gra pod nim biegnie dalej; null — świat;
// otwieranie i zamykanie ekranów — `src/gra/interfejs/ekran.js`, reguła `ekrany-gry`),
// blachy (moduł dźwięku otoczenia: `zderzenie`, `ociera` — warstwa blachy pod dźwięki zderzeń; null bez dźwięku),
// zbrojownia (moduł uzbrojenia: { otworz(), kolejka } — wejście z panelu doku),
// wiezeRadaru (moduł wież ringu: Float64Array po trzy liczby [x, y w układzie gry, 1 wielka albo 0 na murze] — kropki na obrysie ringu w radarze),
// dekompresja (moduł wnętrzności: otwory w pomieszczeniach okrętu, `naOtwor` — słuchacze; ludzie na pokładach stoją tuż za nim),
// celeFabuly (moduł interfejsu: Map klucz → { okret: id okrętu świata | entity: { x, y, z } w układzie gry, label } — cele
// misji na radarze 3D własnym znakiem, także poza zasięgiem; misja tylko dopisuje i usuwa wpisy).
//
// PRZEŁĄCZNIKI W GRZE (decyzja użytkownika 2026-12-14 — wariant do oceny = przełącznik w grze, nie `?x=`): moduł rejestruje
// swój w `start(ctx)` JEDNĄ instrukcją, np.
//   zastosuj(ctx.przelaczniki.dodaj({ id: 'mojWariant', nazwa, opis, opcje: [{ wartosc, etykieta }…], domyslna,
//     tryb: 'naZywo', przyZmianie: zastosuj }));
// `dodaj` zwraca wartość (zapis użytkownika → domyślna; parametr adresu `?mojWariant=` — tylko narzędzia). `naZywo` — zmiana
// w panelu (F2) woła `przyZmianie(v)` od razu; `przeladuj` — wartość czyta start, panel zapisuje wybór i przeładowuje
// stronę (wpis, który buduje świat przed modułami, rejestruje powłoka — np. „Skala układu” w `start.js`). Reguła `gra-3d`.
// `t` (jeden obiekt, nadpisywany co klatkę — nie trzymaj referencji do wartości): teraz, dtK (czas klatki), dtGry
// (0 w pauzie), wej, alpha, cam.
//
// KAMERA (decyzja użytkownika 2026-12-13: w grze JEDNA kamera — prawdziwa perspektywa 3D; kamery ortograficznej pochylonej
// 40° w grze nie ma). `t.cam` = `ctx.kam.cam` — obiekt kamery tej klatki, który idzie do `Core3D.syncCamera` (tryb
// `free3d`; moduł może go zmienić w `poKamerze`, np. kop warpa — wtedy razem z `position` / `quaternion`):
//   mode 'free3d'; stan 'zablokowana' (domyślny: z południa, północ u góry, pochylenie 40°, odległość z zoomu, środek
//   kadru z rigu gry) | 'wolna' (Alt: PPM obrót, ŚPM / Shift + PPM przesuw) | 'powrot' (płynny powrót do zablokowanej);
//   position { x, y, z } (oko w SCENIE: X wschód, Y = −y gry, Z w górę — duże liczby, double), quaternion { x, y, z, w }
//   (kamera three: patrzy wzdłuż −Z lokalnego), fov (pion, stopnie), near / far (liczone co klatkę z odległości i kul
//   ciał), aspect, cel [3] (punkt, na który patrzy — scena), przod / prawo / gora [3] (baza kamery w scenie, jednostkowe),
//   odleglosc (oko ↔ cel), pxNaJednostke (px CSS na jednostkę świata W PUNKCIE `cel`), zoom, x / y (cel w układzie GRY:
//   y = −Y), viewW / viewH (px CSS okna).
// KADR MODUŁU (oddalenie, przesunięcie oka i celu — np. kadr skoku) tylko przez `zastosujKadr(t.cam, { oddalenie,
// przesuniecie }, ctx.kule)` z `src/gra/kamera.js` w haku `poKamerze` — przelicza position, cel, odleglosc,
// pxNaJednostke / zoom, near / far i x / y razem (ręczne przesuwanie `position` rozjeżdża pola kontraktu).
// `ctx.kam` — stan kamery (tryb, zoom, az / kat, przesunięcie…) dla powłoki; moduł go nie przestawia, tylko czyta
// (wyjątki: przelaczTryb / kolko z `src/gra/kamera.js`, gdy moduł przejmuje Alt albo kółko; moduł napędu w `poKamerze`
// prowadzi rig skoku na `ctx.kam.rig` — `noteCameraRigWarp` / `stepCameraRigWarp` z `src/game/cameraRig.js`: kop
// i oddalenie skoku żyją w tym samym rigu co wyprzedzenie lotu, które `krokKamery` czyta w następnej klatce). Rzut — CZYSTE funkcje
// `src/gra/kamera.js` (te same macierze co Core3D, test `jedenSwiat`): `rzutNaEkran(t.cam, X, Y, Z)` → { x, y (px CSS),
// glebia (wzdłuż osi widoku), przed } dla punktu SCENY; `promienEkranu(t.cam, px, py)` → { o (oko), d (kierunek) }.
// Punkt z fizyki: scena = (ctx.u.X + x, ctx.u.Y + y, z). Wariantów ortograficznych nie ma.
//
// ZASADA CZYSTEGO RDZENIA (plan § 4): moduł strony rozmawia z symulacją wyłącznie rozkazami (`ctx.F`) i czyta migawkę /
// lustro (`ctx.fiz`); logika rozgrywki (pociski, napęd, czujniki, AI) mieszka w czystych modułach rdzenia, nie tutaj.
// ============================================================
import { startModulow, hakModulow, akcjaModulow, wskaznikModulow, linieHudModulow, hakiNarzedziModulow } from './hakiModulow.js';
import { modulNapedu } from './naped/modul.js';
import { modulWalki } from './walka/modul.js';
import { modulDzwiekuOtoczenia } from './dzwiekOtoczenia/modul.js';
import { modulOdczucia } from './walka/odczucieStrzalow.js';
import { modulInterfejsu } from './interfejs/modul.js';
import { modulPylu } from './pyl/modul.js';
import { modulSlonca } from './slonce/modul.js';
import { modulSwiatla } from './swiatlo/modul.js';
import { modulSwiatel } from './swiatla/modul.js';
import { modulSzkla } from './szklo/modul.js';
import { modulPrzelacznikow } from './przelaczniki/modul.js';
import { modulAi } from './ai/modul.js';
import { modulKadru } from './kadr/modul.js';
import { modulRezysera } from './stocznia/rezyserModul.js';
import { modulWnetrznosci } from './wnetrznosci/modul.js';
import { modulLudzi } from './ludzie/modul.js';
import { modulTarcz } from './tarcze/modul.js';
import { modulStoczni } from './stocznia/modul.js';
import { modulSzerokiegoRingu } from './ringSzeroki/modul.js';
import { modulPropagandy } from './propaganda/modul.js';
import { modulToru } from './tor/modul.js';
import { modulMiasta } from './miastoB/modul.js';
import { modulDoku } from './dok/modul.js';
import { modulDworca } from './dworzec/modul.js';
import { modulRuchuRingu } from './ruchRingu/modul.js';
import { modulKolizji } from './kolizje/modul.js';
import { modulWiez } from './wieze21/modul.js';
import { modulPierscieni } from './pierscienie/modul.js';
import { modulBomb } from './bomby/modul.js';
import { modulMysliwcow } from './mysliwce/modul.js';
import { modulPerf } from './perf/modul.js';
import { modulPlanety } from './planeta21/modul.js';
import { modulSpadania } from './spadanie/modul.js';
import { modulRozmycia } from './rozmycie/modul.js';
import { modulMapy } from './mapa/modul.js';
import { modulWezwan } from './wezwania/modul.js';
import { modulUzbrojenia } from './uzbrojenie/modul.js';

/** Kolejność = kolejność wywołań haków (napęd ustawia stery i kamerę skoku, walka strzela, wnętrzności — wybuchy i dym
 * zdarzeń rdzenia (po walce: obraz trafień tego kroku już wyszedł), pył czyta kamerę po kadrze
 * skoku, Słońce, światło okrętów (cień planet, wygląd kadłuba), światła okrętów (po świetle: czytają jego przełącznik), AI — rozkazy AI i przełączniki przeciwnika (przed interfejsem: znaczniki czytają stronę z rdzenia),
 * wnętrzności — wybuchy i dym zdarzeń rdzenia po walce, stocznia z klocków — próba układu za przełącznikiem w grze (tylko
 * start i hak narzędzi), tor szybkiego ruchu (po stoczni: ring z przerwą i grupa sceny), dok okrętu (po stoczni: port R01), miasto rozrywki (po torze, w tej samej grupie), pierścienie planet (po stoczni: start nad dyskiem jest ważniejszy niż start przy ringu), ruch w ringu (po stoczni i dworcach: statki ustępują okrętom i zderzają się z nimi), kolizje w ringu (po wszystkim, co stoi w ringu: wczytuje pole ścian do workera, przełącza je razem z ruchem), wieże ringu (po stoczni i kolizjach: układ i grupa sceny stoczni), propaganda — ekrany w ścianach ringu (po stoczni i torze: bierze z nich ring, montaż i arkusze ekranów toru), kadr bitwy (`przedKrokiem` — oddalenie zablokowanej kamery w walce, przed `krokKamery`),
 * rozmycie ruchu (po stoczni: znakuje grupę ringu; prędkość gracza i pudła okrętów dla klatki),
 * mapa układu, wezwania okrętów i uzbrojenie w doku — ekrany na całe okno i warstwa nad walką (przed interfejsem: pas widzi, co jest otwarte),
 * reżyser kadru w ringu (po stoczni, torze i dworcach: jeden ring i jedne przełączniki; zaraz po kadrze bitwy: te same cele tej klatki),
 * po interfejsie rysuje się znacznik trafienia, a panel F2 zbiera przełączniki wszystkich modułów). */
// Zdarzenia kroku walki (`walka.zd`) czyta każdy moduł sam — po tożsamości pakietu, bez zerowania (walka: efekty broni,
// tarcze: trafienia pola); kolejność modułów ich nie dotyczy.
// Nakładka wydajności (P) — PIERWSZA: jej `przedKrokiem` otwiera klatkę (próbka poprzedniej, zanim inne moduły coś zrobią);
// tylko czyta, kolejności innych nie zmienia.
export const MODULY_GRY = Object.freeze([modulPerf, modulPlanety, modulNapedu, modulWalki, modulDzwiekuOtoczenia, modulTarcz, modulWnetrznosci, modulSpadania, modulLudzi, modulBomb, modulMysliwcow, modulPylu, modulSlonca, modulSwiatla, modulSwiatel, modulSzkla, modulAi, modulStoczni, modulSzerokiegoRingu, modulToru, modulMiasta, modulDoku, modulDworca, modulRuchuRingu, modulKolizji, modulWiez, modulPierscieni, modulPropagandy, modulRozmycia, modulKadru, modulRezysera, modulMapy, modulWezwan, modulUzbrojenia, modulInterfejsu, modulOdczucia, modulPrzelacznikow]);

/** Czas modułów w hakach (ms, dokładany; zeruje nakładka wydajności) — liczony tylko przy `POMIAR_MODULOW.wl`. */
export const CZASY_MODULOW = new Float64Array(MODULY_GRY.length);
export const NAZWY_MODULOW = Object.freeze(MODULY_GRY.map((m) => m.nazwa));
export const POMIAR_MODULOW = { wl: false };

export const modulyStart = (ctx) => startModulow(MODULY_GRY, ctx);
export const modulyHak = (nazwa, ctx, arg) => hakModulow(MODULY_GRY, nazwa, ctx, arg, POMIAR_MODULOW.wl ? CZASY_MODULOW : null);
export const modulyAkcja = (id, ctx) => akcjaModulow(MODULY_GRY, id, ctx);
export const modulyWskaznik = (typ, e, ctx) => wskaznikModulow(MODULY_GRY, typ, e, ctx);
export const modulyLinieHud = (ctx) => linieHudModulow(MODULY_GRY, ctx);
export const modulyHakiNarzedzi = (hak, ctx) => hakiNarzedziModulow(MODULY_GRY, hak, ctx);
