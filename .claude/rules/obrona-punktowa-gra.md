---
paths:
  - "src/okrety-szkielet/walka/obronaPunktowa.js"
  - "src/okrety-szkielet/walka/maleCele.js"
  - "tests/maleCele.test.mjs"
  - "tests/obronaPunktowa*.test.mjs"
  - "tests/marsBronie.test.mjs"
  - "scripts/obrona-punktowa.mjs"
---

# Nowa gra: obrona punktowa (CIWS) i kontrakt małych celów

> Reguła obszaru (wydzielona z `walka-3d` 2026-12-15). Walka, wieże, pociski, rakiety — reguła `walka-3d`; rdzeń i jego
> granica — `gra-3d`. Stan i zasady w czasie teraźniejszym.

## Małe cele (kontrakt dla obrony punktowej i myśliwców, 2026-12-15)

- JEDNO MIEJSCE: `walka/maleCele.js` (`MaleCele`, na scenie `sc.walka.male`; reset sceny — nowy rejestr z nową `Walka`):
  pula slotów na tablicach typowanych (`x y z`, `vx vy vz`, początek ruchu kroku, `promien`, `strona` — indeks
  `indeksStrony`, `hp` / `hpMax`, `zyje`, `rodzaj` — `RODZAJ_MALEGO` RAKIETA / MYSLIWIEC / BOMBA, `wlasciciel`, `okret`
  wysyłający, `cel` — okręt, w który leci, `gen` — wcielenie slotu), bez alokacji w kroku. Opis kontraktu słowo w słowo —
  nagłówek pliku.
- WŁAŚCICIEL CELU: raz `M.obsluga(rodzaj, fn)` (śmierć od obrażeń: fn(slot, wlasciciel, sprawca, M) — właściciel gasi swój
  byt), `slot = M.dodaj(rodzaj, wlasciciel, strona, promien, hp, x, y, z, vx, vy, vz, okret, cel)` (−1 — pula pełna),
  zaraz potem WCIELENIE `gen = M.gen[slot]`, w KAŻDYM kroku po ruchu `M.przesun(slot, gen, x, y, z, vx, vy, vz)` (koniec
  ruchu kroku; rejestr pamięta początek), przy zniknięciu z innej przyczyny `M.usun(slot, gen)`; `usun` / `przesun` /
  `ustawHp` ze STARYM `gen` nic nie robią (slot zwolniony śmiercią w `zadaj` może w tym samym kroku dostać rakietę — test). Licznik kroku `M.nowyKrok()` woła scena na początku `krok()` — kolejność
  modułów w kroku nie zmienia prawa trafienia (cel jeszcze nieprzesunięty w tym kroku — tor z prędkości).
- Dla rakiety `przesun` liczy `ax/ay/az` z różnicy prędkości w dwóch kolejnych krokach tego samego
  wcielenia. Pierwszy pomiar, ponowne użycie slotu i przerwa w śledzeniu zerują przyspieszenie.
- STRZELAJĄCY: przegląd `for (s < M.hi) if (M.zyje[s])`, wróg `M.wrogi(s, stronaI)`, trafienie odcinkiem pocisku w RUCHU
  WZGLĘDNYM `M.trafienieOdcinka(s, a…, b…, zapas)` (u ∈ [0, 1] albo −1), obrażenia `M.zadaj(s, obr, sprawca)` (true —
  zginął); każde trafienie (także śmiertelne, przed śmiercią) — `M.obslugaTrafienia(rodzaj, fn)` → fn(slot, wlasciciel,
  obrazenia, sprawca, M) (myśliwiec z własnymi punktami życia odejmuje je u siebie), punkty życia w slocie — `M.ustawHp(slot,
  gen, hp, hpMax?)`. ZAPALNIK CIWS: `zapas = zapalnikDla(rodzaj, kategoria)` — pocisk kategorii `ciws` mija MYŚLIWCA bliżej niż
  promień + `ZAPALNIK_CIWS` 20 j. → rani (decyzja użytkownika 2026-12-03); rakiety i bomby — sama kula.
- STYKI DLA SESJI MYŚLIWCÓW (kontrakt — lista z przeglądu 2026-12-15): obsługi `M.obsluga(MYSLIWIEC, fn)` /
  `M.obslugaTrafienia(MYSLIWIEC, fn)` rejestruje się po KAŻDYM resecie sceny (`sc.reset` tworzy nową `Walka` i nowy rejestr);
  `dodaj(MYSLIWIEC, indeks, strona, promień, hp, x, y, z, vx, vy, vz, okret, cel)` — `okret` = okręt-matka, `cel` = id
  atakowanego okrętu (PD celu bierze go pierwszy), strona zapisuje się raz (indeks `indeksStrony`); zaraz potem `gen`;
  `przesun(slot, gen, …)` co krok po ruchu; po obsłudze śmierci slot się zapomina (spóźnione wywołania ze starym `gen` nic nie
  robią); `zadaj` odejmuje `hp` PRZED obsługą trafienia (obsługa widzi `hp` po trafieniu i może je ustawić / usunąć cel); z
  puli pocisków `Walka` w małe cele trafiają tylko pociski i wiązki PD (`PD_BRONI`); działka myśliwców bijące rakiety —
  `trafienieMalych(M, stronaI, bi, SEG, wynik, strzelec)` (SEG — Float64Array(6) odcinka kroku, `strzelec` — id albo −1);
  pociski myśliwców niosą stronę w `Walka.stronaP` (broń maszyn — `BRON_MASZYN`).
- RAKIETY (wpięte, `walka.js`): każda wystrzelona dostaje slot (punkty życia PD `hpRakiety` — manewrująca 60, szybka 40,
  Supernowa 80, `hydra_mirv` 60, pole karty `pdHp`, inne 20; kula `promienRakiety` — 6 / 5 / 10 / 3,5 j.; strona strzelca, cel —
  okręt salwy); zestrzelona (`rakietaZestrzelona`) gaśnie w locie bez obrażeń dla celu: zdarzenie `ZD_TRAF` z polem
  rodzaju `ZD_ZESTRZELENIE` (3; punkt i prędkość rakiety, okręt −1, strzelec = okręt obrony), `licz.zestrzelone`; pocisk
  puli zdejmuje się w swoim przebiegu (`rakZestrzel`). MYŚLIWCE i ich rakiety: wpięte (reguła `mysliwce-gra`,
  „MAŁE CELE”; test na atrapie — `tests/maleCele.test.mjs`, na maszynach — `tests/mysliwceRdzen.test.mjs`).

## Mars — flak, laser PD i przechwytywanie Hydry

- Dwie wieże `mars_pd` korzystają z promienia PD. Dwie wieże `mars_flak` strzelają naprzemiennie z obu
  luf. Numer aktywnej lufy `W.lufa[i]` wyznacza wylot, tor i pole 14 zdarzenia `ZD_STRZAL` flaku.
- Flak detonuje po wejściu w promień celu powiększony o 46 j. lub po upływie obliczonego czasu lotu
  do punktu wyprzedzenia. Wybieramy wcześniejszą chwilę `u` w obrębie kroku. `odlamkiFlaku` liczy
  położenie każdego małego celu w tej chwili tak samo jak `trafienieOdcinkaT`, z tym samym filtrem wrogości.
  Obrażenia w kuli o promieniu 170 j. maleją liniowo od 72 w środku do 35% tej wartości na brzegu.
  Jedno zdarzenie wybuchu może zwiększyć `licz.pdTrafienia` o kilka trafień.
- Nosiciel `mars_hydra` ma 120 HP i promień 6 j. Zestrzelenie przed rozdziałem kończy lot całego ładunku.
  Po uzbrojeniu i zakończeniu fazy startowej w odległości do 1700 j. od celu `_rozdzielHydre` zastępuje
  nosiciela sześcioma osobno przechwytywanymi `mars_hydra_sub` (20 HP, 3,5 j.). Każda zachowuje
  stronę, strzelca i punkt w ramie celu. Brak miejsca w którejkolwiek puli wstrzymuje rozdział.
  W `ZD_TRAF` rozdział ma rodzaj `ZD_ROZDZIAL` (4) i nie zadaje obrażeń. Licznik `rakWystrzelone`
  obejmuje oba stopnie. W bilansie końców lotu uwzględniamy także `rakRozdzielone`.
- Sprawdzenie na obu rodzajach PD, wrogiej grupie i przechwyceniu obu stopni Hydry w `tests/marsBronie.test.mjs`.

## Obrona punktowa (CIWS, 2026-12-15)

- Słowa użytkownika: „bronie pd = ciws strzelające do myśliwców i rakiet”; „stare ciws było zielone, bardziej jak szybki
  laser powtarzalny — ciws to taki minigun, trzeba to dopieścić”. Zadanie sesji prowadzącej 2026-12-15 (pkt 1–7).
- WYPOSAŻENIE (`walka/gniazda.js`). Atlas ma 19 czynnych CIWS Mk I oznaczonych `pd: true` w obu profilach
  płyt, w tym 6 pod spodem. W starszym eksporcie bez oznaczeń wybieramy po jednym z czwórki.
  Bellator ma 4 górne i 2 dolne CIWS Mk I (nazwa części Helios PD, podmiana `BRON_MODELU`).
  Hasta, Custos i frachtowiec mają odpowiednio 4, 2 i 3 lasery Helios PD, po jednym pod kadłubem.
  Iron Skull nie ma PD. Obie strony używają lokalnego pochylenia −10° … 85°. Modele: rodziny `ciws1` /
  `ciws2` (`RODZINY_WIEZ` = układ `weapons3D.js`, test zgodności), blok luf obrotowych (`spin`).
- RDZEŃ (`walka/obronaPunktowa.js`, `wiezaPd` — jedno wywołanie z pętli `Walka._wieze`, DUŻA funkcja: mała przejściówka zjadała
  budżet wklejania V8 i pętla wież zaczynała pakować liczby — test `walkaAutomatAlokacje`): wieże grupy OBRONA (karta
  `mountType: 'aux'`) nie biorą spustu ani celu okrętu i NIE strzelają do okrętów (rozstrzygnięcie sesji prowadzącej
  2026-12-15; AI nie wlicza ich do zasięgu ognia — `zasiegiWiez`); obrona wyłączona albo nic w zasięgu okrętu — wieża bez ramy
  i obrotu (koszt 19 luf Atlasa bez zagrożeń ~0,3 µs na krok); każda sama bije MAŁE CELE wroga z rejestru (§ „Małe cele”) — raz na krok okrętu lista
  zagrożeń (wrogie strony ALBO rakieta wycelowana W TEN okręt — neutralny frachtowiec broni się przed rakietą w siebie, do cudzych
  nie strzela; w zasięgu PD + promień okrętu, ocena = czas do okrętu: odległość / prędkość
  zbliżania, rakieta lecąca w INNY okręt + `karaObcy` 3 s, najwyżej `maksZagrozen` 48); wybór celu wieży co `odswiezS`
  0,15 s (rozłożony między wieże), od razu, gdy cel zginie (wcielenie slotu `gen` — lufa nigdy nie bije martwego celu) albo
  wyjdzie z zasięgu: ocena × (1 + `karaLufy` × lufy już na nim — licznik `zP` z wcieleniem slotu, ten sam cel nie liczy się
  drugi raz, test niezmiennika) × (`trzymaj` 0,5 dla bieżącego) — lufy rozkładają się po
  rakietach, seria kończy cel; zasięg z wylotu, flak — rakiety do 0,6 zasięgu, pochylenie w zakresie modelu, linia ognia
  przez własny kadłub (najwyżej `probyLinii` 4 kandydatów); przed strzałem także tor po rozrzucie przez siatkę trafień własnego
  okrętu (`torPrzezWlasnyOkret` = `_torWlasny` dział — płyty, belki, inne wieże; zajęty — bez strzału, z przeładowaniem,
  licznik `licz.pdWlasnyTor`). Gdy stanowisko odpada po zebraniu zagrożeń, `wiezaPdBezCelu` od razu
  zdejmuje lufę z licznika `zP` przy jej celu. Celowanie uwzględnia prędkość względną i długość lufy.
  Dla rakiet przy bieżącym pomiarze dochodzi poprawka ½at² na skręt i rozpędzanie. Czas poprawki to
  mniejsza z dwóch wartości, czas do przechwycenia i odstęp wyboru celu `PD.odswiezS` (0,15 s).
  Próbę krótkiej salwy (2500 j.) chroni test zestrzelenia przy zerowych trafieniach we własną flotę.
  Laser biegnie wzdłuż osi lufy. CIWS strzela w osi przy błędzie ≤ `progCelowania` 0,01 rad z rozrzutem
  `PD.rozrzut` (0,008 rad pełny kąt — snop; karta 2D 0,10 rozsiewała serię na ±50 j. przy 1 km i w 3D trafiała 1–2%).
  Bez celu wieża milczy (bez strzelania w próżnię); limit pocisków PD naraz `maksPociskow` 1600 (`Walka.nPd`, licznik
  `licz.pdLimit`). ZASIĘG PD — własny STAŁY mnożnik `MNOZNIK_PD` ×2 (`bronie.js`, flaga `pd` broni; CIWS Mk I 1500 → 3000 j.,
  prędkość 4000 j./s), NIE przełącznik „Zasięg dział” (rozstrzygnięcie sesji prowadzącej 2026-12-15: przy ×4 okno ostrzału
  rakiety ~3,3 s i z salwy nie dochodziło nic); bez przełącznika w F2 — liczba czeka na ocenę balansu użytkownika razem z liczbą
  luf. Losowość PD — własny strumień `losPd` (xorshift na `Walka._pdLos`; deterministyczny, bez pudełek liczb).
- STRONA POCISKU: `Walka.stronaP` (indeks `indeksStrony` strony strzelca w chwili strzału) ma KAŻDY pocisk, rakieta i wiązka —
  jedno pole strony pocisku dla filtrów (PD i pociski maszyn — bez drugiej tablicy).
- POCISK PD (`_lotPociskow`): odcinek kroku najpierw w małe cele WROGIE stronie strzelca (`stronaP` pocisku; ruch względny
  `trafienieOdcinkaT`, zapalnik CIWS 20 j. w myśliwce), okręty — tylko do miejsca trafienia i TYLKO WROGIE stronie pocisku
  (tarcza i kadłub wroga zatrzymują pocisk PD jak każdy — test); własny okręt, sojusznicy i neutralni — pomijani (pudło CIWS
  w rakietę lecącą w sojusznika trafiało jego kadłub: 15–19 trafień na salwę, sonda przeglądu 2026-12-15 → 0). Pocisk żyje do
  punktu wyprzedzenia celu + `zapasLotu` 300 j. (`Walka._pdZycie`), flak do samego punktu. Obrażenia małego celu zależą od mnożnika
  `pdDamageMul` na karcie (flak Marsa 0,8) lub `PD.mnoznik` (CIWS 1, laser 0,5, pozostały flak 0,025). Trafienie — zdarzenie `ZD_TRAF` (okręt −1), śmierć rakiety —
  `ZD_ZESTRZELENIE`. Laser PD (`_wiazka`): promień w małe cele w ich miejscu teraz (`promienWMale`), koniec wiązki na celu;
  pudło świeci do celu + `zapasLotu` (`Walka._pdDlugosc`), nie do pełnego zasięgu (test). Pocisk i wiązka neutralnego
  trafiają tylko rakietę lecącą w strzelca (`strzelec` w `trafienieMalych` / `promienWMale`); laser PD bije rakiety × 0,5 —
  frachtowiec strzela do rakiet w siebie, ale Cruise (60 punktów życia, 8 na trafienie) zwykle przechodzi (balans).
- NEUTRALNY BRONI SIĘ TAKŻE PRZED MYŚLIWCAMI GRACZA (zostaje, rozstrzygnięcie sesji prowadzącej 2026-12-15): myśliwiec ma w
  slocie `cel` = id atakowanego okrętu, więc warunek „leci w TEN okręt” (`M.cel[s] === ok.id`, lista zagrożeń
  `krokObronyOkretu` i `trafienieMalych` / `promienWMale`) obejmuje myśliwca gracza nasłanego na neutralny frachtowiec —
  licznik `pdWlasne` po stronie myśliwców rośnie wtedy z założenia, to nie błąd filtra.
- OGIEŃ BELLATORA W KRĄŻĄCE MYŚLIWCE (pomiar sesji myśliwców 2026-12-15: 312 strzałów PD w 40 s z 6 luf, celność 53%): mało jak
  na ~17 strzałów/s lufy. Podejrzenie — obrót wieży (CIWS rozmiar S: 140°/s, `OBROT_ROZMIARU`) nie nadąża za maszyną
  krążącą blisko, a strzał wymaga błędu lufy < `progCelowania`; sprawdza sesja myśliwców — jeśli przyczyna jest w automacie PD,
  poprawka tutaj.
- BLOKADY: gracz w skoku / ładowaniu skoku / hipercruise'ie albo zniszczony, NPC, który nie działa — PD celuje, nie strzela;
  wieża PD urwana (stanowisko — wnętrzności) wypada z obrony (cel zwolniony). ŚWIADOMA ZMIANA ROZGRYWKI: Atlas ma 19 nowych
  stanowisk do urwania — wnętrzności odpalają impuls „urwanego stanowiska” także dla każdej wieży CIWS (z limitem
  częstotliwości impulsów). PRZEŁĄCZNIK `Walka.pdTryb` (`TRYB_PD`: wszyscy / gracz / `wrogowie` — w praktyce „bez Atlasa”,
  także neutralni; etykieta w panelu „bez Atlasa” / wył.; rozkaz `obronaPunktowa`, przeżywa reset sceny). Rdzeń domyślnie:
  wszyscy.
- BIERNA KUKŁA (okręt NPC z wyłączonym AI, także neutralny frachtowiec bez AI) ma PD WYŁĄCZONĄ (`obronaAktywna`;
  rozstrzygnięcie sesji prowadzącej 2026-12-15: CIWS biernej kukły Bellatora 1,7 km od Atlasa zabijał większość maszyn gracza
  w eskorcie). Gracz i okręty z AI — bez zmian. Narzędzia i sceny pomiaru PD włączają ją jawnie: `Walka.obronaOkretu(id, true)`
  (rozkaz `obronaOkretu`, `ok.pdJawna`; hak `__gra.walka.obronaOkretu(id, wl)`; nie przeżywa resetu) — scena `obronaPunktowa`
  robi to dla swoich Bellatorów i frachtowca. Test: `obronaPunktowa` („PD biernej kukły”).
- BOMBY (5 / 6) — PD ich NIE zestrzeliwuje (rozstrzygnięcie sesji prowadzącej 2026-12-15); kontrakt ma rodzaj BOMBA — wpięcie
  = `M.dodaj` w `bomby.js`. KOLEJNOŚĆ W KROKU: rakieta i pocisk PD tuż przy okręcie w tym samym kroku — wynik zależy od kolejności
  w puli (rakieta pierwsza — trafia; pocisk pierwszy — zestrzelona), różnica jednego kroku, zostaje. Rakieta zestrzelona laserem
  PD (krok wież) znika z puli od razu (`_wLocie`), zestrzelona pociskiem w pętli pocisków — na jej końcu (`_zestrzWLocie`):
  migawka kroku zestrzelenia jej nie niesie, więc smuga `ObrazRakiet` kończy się w miejscu zestrzelenia (test).
- PAMIĘĆ (`tests/obronaPunktowaKrokAlokacje.test.mjs`). Każdy strzał ma własny promień z bieżącej pozy po rozrzucie
  (`_torWlasny` → `promienOdcinkaT`, wejście w tablicach). Wyniku nie przenosimy na następny pocisk serii.
  W pomiarze samej walki przed każdym `W.krok()` wołamy `W.male.nowyKrok()` jak w scenie.
  Podczas rozgrzewki JIT test odtwarza okręty po sześciu salwach pomiarowych lub utracie Atlasa,
  poza pomiarem. Budżet to 12 KiB na krok z aktywnym ostrzałem.
  Obraz: zdarzenia strzału bez alokacji (mapa id → okręt `ObrazWalki.okretPoId`, stałe obiekty dla `WeaponFx._onShot`).
- WIĄZKI W OBRAZIE (laser PD, impuls `beam_pulse`, laser maszyn `fighter_laser` — receptury z polem `beam`, `rodzinaWiazki(id)`
  w `src/gra/walka/efekty.js`; JEDNA ścieżka dla okrętów i myśliwców): strzał z końcem wiązki (`ZD_STRZAL` pola 12–14) →
  `WeaponFx._onShot` z `isBeam` i `beam` (styl „pd” dla laserPD, inaczej „pulse”; koniec na prawdziwej wysokości −
  `BEAM_LAYER_Z`, bez kadłuba — trafienia nie rysuje impuls); trafienie `ZD_TRAF` z rodzajem `WIAZKA` → `RECIPES[fam].impact(ctx,
  null, hit)` (sygnatura wiązki — `WeaponFx.impact` jest dla pocisków: `(ctx, p, hull, hit)`, wiązka dostawała tam `hit` =
  undefined i wyjątek ginął w pustym `catch`) pod tym samym budżetem trafień na klatkę i kadrem. `weaponFx.js` i receptur dem
  nie zmienia (dema bez zmian). Wyjątki receptur przy strzale / trafieniu → `fx.bledyFx` (+ pierwszy `fx.bladFx`) w
  `__gra.walka.stats()` — narzędzia: ma być 0; liczniki `fx.wiazki`, `fx.trafieniaWiazek`.
- LOS RAKIET (liczniki rdzenia `Walka.licz`, wszystkie rakiety — także bez PD): `rakWystrzelone` = `zestrzelone` + `rakKadlub` +
  `rakTarcza` + `rakProznia` (zapalnik zbliżeniowy bez trafienia — wybuch w przestrzeni) + `rakKoniec` (koniec życia, minęła).
  Narzędzia liczą salwę w tych licznikach (czas gry) do chwili, gdy każda wystrzelona ma los; „doszło” = kadłub + TARCZA (sam
  kadłub z obrazu — `fx.rakietyOkretow` — nie widzi rakiet pochłoniętych przez pole). Salwa trzech Bellatorów w stojącego
  Atlasa (36 rakiet, 2026-12-15): bez tarcz i PD — 25 w kadłub, 11 wybucha w próżni przy Atlasie (Node i strona tak samo);
  z tarczami — 11 kadłub + 18 tarcza + 7 próżnia (strona) albo 17 + 18 + 1 (Node). Wybuch w próżni przy celu to naprowadzanie /
  zapalnik rakiet (sesja broni), nie PD.
- MIGAWKA: wieże okrętu niosą `pd` (slot celu na wieżę) i `pdAkt`; pakiet — `pdTryb`, `nPd`, `male` (małe cele w rejestrze,
  lustro `walka.maleIle`), liczniki `licz.zestrzelone`, `pdStrzaly`, `pdTrafienia`, `pdLimit`, `pdWlasnyTor`, `pdLinia`.
- STRONA: przełączniki F2 „Obrona punktowa” (wszyscy / tylko Atlas / bez Atlasa / wyłączona, `naZywo`, po resecie
  wysyłany od nowa) i „Wygląd CIWS” (`naZywo`, niżej); kokpit — „PD 19/19” w linii nad kopułą (żywe / wszystkie lufy;
  wyłączona albo w skoku — „PD … WYŁ.” na czerwono), linia HUD modułu tak samo. Hak `__gra.walka`: `obrona()` (obiekt trwały:
  wieże, żywe, celujące, aktywna, zestrzelone, pociski PD, małe cele, tryb, wygląd), `ustawObrone(tryb)`, `wygladCiws(v)`,
  `salwaOkretu(id, celId)` (salwa NPC w cel — narzędzia), `wiezePd(id?)` (czopy wież PD), `stats().fx.rakietyOkretow`
  (trafienia rakietą na okręt).
- WYGLĄD CIWS — w grze `WeaponFx` kieruje Mk I i Mk II do wspólnej partii `Dziala3D` z Tempestem i Yamato.
  W F2 „Wygląd CIWS” czeka na wybór docelowej odmiany. „Złote smugi” (domyślne), „strumień” (długie pomarańczowe)
  i „białe iskry” (krótkie, mocniejszy błysk) zmieniają także pociski w locie. Profil z `WYGLAD_CIWS` obowiązuje od
  `ustawWygladCiws` w grze. Dema zachowują `CIWS_DAWNY`.
  - Rdzeń i zwężająca się smuga leżą w osi ruchu względem strzelca w XYZ. Długość ogranicza przebyta droga,
    potem decydują odmiana, rozmiar i stałe ziarno pocisku. Minimum ekranowe zależy od głębi w kamerze.
  - Błysk w osi lufy, żar do 135 ms między strzałami i krótkie iskry jadą z wylotem. Przy zbliżeniu dochodzą
    mosiężne łuski i rzadki dym. Wirnik luf (`wieze3D.js`, `WIRNIK`) rozpędza się w serii, potem zwalnia.
  - Błysk trafienia i odpryski gasną do 235 ms w układzie celu. Bez normalnej iskry lecą we wszystkich kierunkach,
    na płycie na zewnątrz. Zestrzelenie rakiety ma osobny wybuch z jej efektów. Testy `obronaPunktowaObraz`.
- LICZBY (Node, nastawy gry, PD ×2; `node scripts/obrona-punktowa.mjs [--scen A] [--salwy 1] [--tarcze 1]` — wynik z polem `los`, 9 tys. j.): trzy Bellatory (36 rakiet) w Atlasa —
  bez PD dochodzi 25, z PD 17 (zestrzelone 12, ~390 strzałów CIWS); Atlas (57 rakiet) w Bellatora — z PD dochodzi 56
  (zestrzelona 1: Bellator ma 6 luf, salwa przechodzi przez okno 3 tys. j. w ~1,5 s); wróg z AI przez 40 s (60 rakiet
  pojedynczo i seriami, `.tmp`-sonda) — bez PD trafia 12, z PD 3 (zestrzelone 53: PD nie jest nasycona); siedem okrętów
  i 129 rakiet — krok walki 0,29 → 0,34 ms średnio, najdłuższy 2,1 → 1,5 ms. Przy PD ×4 (przed rozstrzygnięciem) z salwy
  trzech Bellatorów nie dochodziło nic — stąd ×2. Strona (sceny w Chrome) — po przebiegu w `raport.json` sceny
  `obronaPunktowa` i `aiRakietyPd`.
- GRA DOMYŚLNA Z PD: scena `aiRakietyPd` narzędzia zrzutów (w domyślnym przejściu razem z `obronaPunktowa`) — PD gracza
  włączona, wróg z AI strzela także rakietami (zestrzelone, doszły, płyty), Bellator z AI z bliska bez laserów PD.
- Sprawdzenie: `node --test tests/maleCele.test.mjs tests/obronaPunktowa.test.mjs tests/obronaPunktowaAlokacje.test.mjs
  tests/obronaPunktowaObraz.test.mjs`; koszt i zestrzelenia w Node — `node scripts/obrona-punktowa.mjs` (A — salwa trzech
  Bellatorów w Atlasa, B — Atlas w Bellatora, C — siedem okrętów naraz: krok walki 0,44 → 0,49 ms średnio, najdłuższy 3,6 → 2,6 ms);
  strona — `node scripts/webgpu/gra-zrzuty.mjs --sceny obronaPunktowa --out .tmp/gra-pd` (zrzuty 70* — salwa wroga w Atlasa
  bez / z PD z daleka, 71 — salwa gracza w Bellatory z PD, 72* — zbliżenie wolnej kamery na strumień CIWS w trzech odmianach;
  73 — laser PD neutralnego frachtowca przeciw salwie Bellatora; kod 1 — salwa niepoliczona do końca (los rakiet), PD nie
  zatrzymuje salwy (z PD zestrzelone < 6 albo doszło nie mniej niż bez PD; strona: bez tarcz 25 → 12, z tarczami `--tarcze wl`
  29 → 21), PD wroga nic nie zestrzeliło, laser PD bez impulsów albo trafienia bez obrazu, wyjątki receptur, pipeline w klatce).
