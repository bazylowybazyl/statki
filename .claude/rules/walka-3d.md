---
paths:
  - "src/okrety-szkielet/walka/**"
  - "src/okrety-szkielet/plyty/**"
  - "src/okrety-szkielet/obraz/glb.js"
  - "src/okrety-szkielet/obraz/podzialPlyt.js"
  - "src/3d/okretySzkielet/lukPlytyTSL.js"
  - "src/3d/okretySzkielet/indeksPlyt.js"
  - "src/okrety-szkielet/fizyka/stykOkretow.js"
  - "scripts/walka-*.mjs"
  - "tests/odgieciaPlyt.test.mjs"
  - "src/okrety-szkielet/swiat/**"
  - "src/gra/walka/**"
  - "src/3d/okretySzkielet/wieze*.js"
  - "src/3d/okretySzkielet/lodWiez.js"
  - "tests/lodWiez.test.mjs"
  - "src/3d/okretySzkielet/partia.js"
  - "tests/walkaRdzen.test.mjs"
  - "tests/walkaStrona.test.mjs"
  - "tests/walkaAutomat.test.mjs"
  - "tests/walkaAutomatAlokacje.test.mjs"
  - "tests/walkaZasiegi.test.mjs"
  - "src/gra/bomby/**"
  - "src/3d/bomby/**"
  - "tests/bombyRdzen.test.mjs"
  - "tests/bombyObraz.test.mjs"
---

# Nowa gra: walka 3D — wieże, pociski, świat okrętów w biegu (krok 3 planu)

> Reguła obszaru. Plan: `docs/PLAN-nowa-gra-3d.md` (krok 3); strona, rdzeń i jego granica: reguła `gra-3d`. Pomiary
> i przebieg kroku: `docs/nowa-gra/KROK3-walka-2026-12-13.md`. Stan i zasady w czasie teraźniejszym.

## Co gracz ma

- Atlas strzela z wież na swoich gniazdach: działa (12 × Tempest Ion Mk II), bateria główna (8 × Yamato Capital), rakiety (19 komór
  pionowych, Cruise Missile Rack). KIEROWANIE OGNIEM (§ niżej): 1 / 2 — działa / bateria AUTO ↔ RĘKA (domyślnie działa
  AUTO, bateria RĘKA), LPM — spust grup w RĘCE (trzymany = seria według kadencji wież), 3 — salwa rakiet w cele, lewy Ctrl
  albo C trzymany — tryb namierzania (LPM wskazuje / zdejmuje cel). Kursor = punkt celowania grup w RĘCE: okręt pod kursorem
  (punkt na jego powierzchni, jedzie z nim) albo płaszczyzna na wysokości gracza; wieże obracają się za nim (szybkość
  z rozmiaru broni, pochylenie w zakresie modelu wieży); wieża AUTO bez celu też celuje w kursor (nie strzela).
- F7 — broń testowa z dema (promień z kamery: LPM, 1 / 2 / 3 wracają do powłoki) ↔ wieże; F6 — kukła przed dziobem
  (Bellator, frachtowiec, Iron Skull po kolei, burtą do gracza), F10 — usuń ostatnio dodany okręt (F5, F8, F9 — klawisze deweloperskie powłoki z kroku 4).
- Obrona punktowa: 19 × CIWS na małych gniazdach Atlasa sama zestrzeliwuje rakiety (i myśliwce — przez kontrakt małych celów)
  wroga (§ „Obrona punktowa”); przełącznik F2 „Obrona punktowa”, „Wygląd CIWS”; w kokpicie „PD 19/19”.
- Wieże są cechą KAŻDEGO okrętu (Bellator 20, w tym 6 × CIWS, frachtowiec 3 × laser PD, Iron Skull 12), a rozkaz ognia
  przyjmuje okręt i cel. Custos ma po 2 wieże Tempest Mk II i Helios PD, Hasta po 4. Rozmiar z `klasaWiez`
  w rejestrze (Custos S, Hasta M, Atlas Capital, domyślnie L). W pauzie do pierwszej migawki walki obraz
  pokazuje wieże w położeniu spoczynkowym z gniazd.
  NPC strzelają z AI (krok 5, reguła `ai-gry`): mózg pisze cel i spust wież okrętu; wieża NPC z `W.tylkoWZasiegu` strzela
  tylko na cel w swoim zasięgu, okręt, który przestał działać, nie strzela, a gracz-duch (skok, hipercruise) nie dostaje
  trafień.

## Rdzeń (czyste moduły, worker fizyki — granica: reguła `gra-3d`)

- `swiat/swiatOkretow.js` — okręty w biegu: `id` (reset numeruje od 1: gracz, kukły), `dodajOkret(sc, klucz, miejsce)` /
  `usunOkret(sc, id)` (gracza nie), pary styku z SIATKI (pudła wszystkich żywych ciał, zapas `SWIAT_OKRETOW.zapas`,
  histereza `zapasUsun`; lista par posortowana kluczem id). `ScenaSzkieletu` ma tylko wywołania (`reset`, początek `krok`,
  metody `dodajOkret` / `usunOkret`, `_ustawPare`). Okręt dodany daleko nie zmienia przebiegu pozostałych BIT W BIT —
  licznik silnika `D._tick` przed krokiem modelu = 2 × krok świata (+1 poza pierwszym okrętem; komentarz `AGENT:` w
  `scena.js`): rozpady (`processSplits` w `D.update`) nie zależą od liczby okrętów.
- NAPĘD (krok 2, reguła `naped-gry`): gracz w skoku, w ładowaniu skoku albo w hipercruise'ie ma broń ZABLOKOWANĄ w rdzeniu
  (`blokadaNapedu` — duch albo warp poza spoczynkiem: wieże celują, spust ignorowany; pociski w locie lecą dalej — decyzja
  sesji prowadzącej 12-14); pary styku ducha istnieją (siatka), ale ich styk się nie liczy (`scena.js`). Przestawienie
  okrętu (`ustawPoze`: teleport narzędzi, taran pokazowy) zapisuje ramę walki — odcinki pocisków w ruchu względnym nie
  przechodzą przez całą drogę teleportu.
- `walka/bronie.js` — karta gry (`MASTER_WEAPONS`) → broń rdzenia (`bronOkretu`: obrażenia = `baseDamage`, promień
  pchnięcia węzłów, wybuch rakiet, prędkość, zasięg, kadencja, rozrzut, lufy, salwa, obrót wieży, zakres pochylenia);
  `RODZINY_WIEZ` — czop, lufy, wylot, pochylenie modeli broni 3D (liczby z `weapons3D.js` — zgodność pilnuje test);
  `skalaWiezy` = `weapon3DScale`.
- Obrażenia w kadłub (`plyty/bron.js`, `bronBelki.js`): `strzal().reszta` to energia na torze po bezpośrednio
  trafionej płycie. Fala uszkadza sąsiednie płyty osobno. Cruise (`missile_rack` i testowa rakieta F7) wybucha
  na powierzchni. Pełne obrażenia na tarczę i poszycie, bez cięcia po torze, wewnętrzna fala × `FALA_WEWNATRZ`
  (0,05) na wgniecenie, belki i komorę. Wybuch na lecącym odłamku razi w promieniu, bez wgniecenia kadłuba.
  Yamato przecina szkielet. Wytrzymałość i przyczyny wraku opisuje reguła `zniszczenia-kadluba`.
  Pojedynki z AI sprawdza `node scripts/walka-kadlub.mjs`.
- `walka/gniazda.js` — wieże z danych szkieletu (`plyty.json`): `czesc__bron-<rodzaj>-NNN` (wieża jest częścią modelu:
  czop w `transformacja.poczatek`, obraz chowa część i rysuje model broni) i `czesc__gniazdo-NNN` Atlasa (rodzaj z rozmiaru pudła — `ATLAS_GNIAZDA`, Yamato na `YAMATO_ATLASA`;
  małe gniazda z `pd: true` — CIWS, pokrywy komór — bez broni).
- DOLNE BATERIE są standardem okrętów bojowych. Eksport ustawia `gora: -1` na części broni albo gnieździe
  Atlasa i obraca model wokół osi X. Bez pola działa znak lokalnej osi Z z macierzy, a dla starych danych bez obu
  zostaje wysokość względem przekroju. Lokalna rama wieży odwraca Y i Z razem. Ograniczniki pochylenia są lokalne,
  grupa broni wspólna dla obu pokładów. AUTO wybiera cel osobno dla każdej wieży.
- Płyta nośna → barbeta → broń. Każda część wskazuje nazwę podpory w `podpora`, ma własne mocowania do szkieletu
  w obu profilach. `mocowaniaZJson` buduje odwrotną listę `osprzet`. Zerwanie lub ukrycie podpory zabiera osprzęt.
  Stała mapa wysokości dla celowania i styku pomija części z `ruchomaWieza` zastępowane w grze (lufy w pozie
  eksportu), zachowuje barbety. O każdym torze po rozrzucie decyduje pełna siatka trafień. Objętość do obliczania
  masy na poligonie (`objetoscDoMasy`) pochodzi z uzbrojonego eksportu przed przeniesieniem dział. Masy gry z tabeli.
- Po eksporcie studyjnym uruchom `python scripts/blender/dolne_baterie.py` z nazwą katalogu okrętu, odtwórz LOD
  i sprawdź `tests/dolneBaterie.test.mjs` oraz scenę `dolneBaterie` w `gra-zrzuty.mjs`. Rozkład i procedura
  w `docs/nowa-gra/dolne-baterie.md`. Bellator ma pod spodem Tempesty 07–10 i dwie sztuki CIWS
  (części heliospd 005–006, odpowiedniki 15–16 w demie miasta).
- Bateria Atlasa (`ATLAS_GNIAZDA.bateria`) używa `special_yamato_cannon` ze skalą mocowania 0,72 i rodziną `yamato`
  w obu LOD. Trzy lufy strzelają razem, każda ma kontrolę własnego toru i odrzut z numeru lufy w polu 14
  `ZD_STRZAL`. Parametry karty to 850 obrażeń na pocisk i 5 s nominalnego przeładowania. Testowy strzał F7
  pozostaje oddzielnym narzędziem o parametrach Yamato L.
- Iron Skull ma 8 dwulufowych działek Kieł (`pirate_fang`, para razem) i 4 trzylufowe baterie Rozpruwacz
  (`pirate_ripper`, kolejno co 0,12 s, z dokładnością kroku). Obie bronie są balistyczne. `barrelDelay` na karcie
  rozkłada salwę luf w czasie (`W.salwa`, `W.salwaT`). Nastawa zostaje do ostatniego strzału. Każda lufa sprawdza
  własny tor z bieżącej pozy okrętu. Blokada okrętu lub utrata wieży przerywa salwę. W `ZD_STRZAL` dla pocisku
  działa pole 12 jest NaN, 14 niesie indeks lufy do odrzutu. Wiązka zachowuje XYZ końca w 12–14.
- `walka/walka.js` — `Walka` (na scenie): wieże okrętu (`WiezeOkretu`, leniwie), pula pocisków (tablice typowane,
  `WALKA.maksPociskow`), rakiety (`rakietyLot.js` bez grawitacji i gruntu; cel na okręcie — punkt w jego ramie M, zapalnik
  wyłączony: wybuch z trafienia odcinkiem), wiązki (promień do zasięgu). Krok po kroku okrętów: lot i trafienia, potem
  wieże. ZASADY:
  - mocowanie wieży = poza obiektu płyt (rama M) × rama M (`ramaWiezy`) — przechył i kołysanie kadłuba obracają wieżę;
  - wieża żyje, dopóki obiekt jest przypięty i jego węzły są w ciele głównym (oderwany, rozbity, na odciętej części — ginie);
  - pocisk: prędkość broni wzdłuż lufy (+ rozrzut) + prędkość PUNKTU wylotu (ciało + ω × r) — dziedziczenie 100%;
    wyprzedzenie (`wyprzedzenie`, `celowanie.js`) z prędkości WZGLĘDNEJ celu;
  - linia ognia: odcinek wylot → cel w ramie M na mapie wysokości modelu (`liniaPrzezKadlub`) — przez własny kadłub wieża
    nie strzela (cel przed dziobem na wysokości pokładu zasłania dziób: strzelają tylko wieże dziobowe — to zamierzone);
  - TOR LUFY PRZEZ WŁASNY OKRĘT (każdy pocisk i wiązka, automat i spust ręczny): po rozrzucie, przed wyjściem pocisku
    `_torWlasny` puszcza promień w ramie M po SIATCE TRAFIEŃ własnego okrętu (płyty, belki, inne wieże — ta sama geometria
    co trafienie; bez obiektu mocowania tej wieży, długość 2 × promień + 100 j.); tor przecina okręt → ten pocisk nie wychodzi
    (`licz.wlasnyTor`). Mapa wysokości przed spustem zostaje (tania, nie obraca wieży w kadłub), ale nie widzi belek, wież
    obok ani rozrzutu luf — z niej szły trafienia własne w ruchu i zwrocie (~0,25 / s). Pomiar: 0 trafień własnych, ubytek
    strzałów 1–3,5% (tylko te, które trafiały siebie; bez ruchu 0), krok walki bez zmian (~0,18 ms) — test `walkaAutomat`,
    scena `kierowanie` (`fx.trafieniaWlasne` = 0). Koszt: jedno zapytanie siatki na pocisk przy wyjściu (jak krok lecącego
    pocisku przy okręcie); zapytanie alokuje ~2–3,5 KB (promień w płyty `promienWObiekty` — DŁUG tej ścieżki, płaci go też
    każdy lecący pocisk; DDA siatki po zamianie literału `Infinity` na 1e300 już nie: 1123 → 35 B — PUŁAPKA V8: zmienna
    pętli z `Infinity` w kodzie zoptymalizowanym trzyma liczbę w pudełku; zamiana nie zmienia wyniku — 16 000 promieni
    w czterech modelach, 0 rozbieżności).
  - WŁASNY OKRĘT W TRAFIENIU: pocisk i wiązka przez `WALKA.wykluczS` od wyjścia nie trafiają strzelca wcale (tor już
    sprawdzony; w kroku po wyjściu zwrot i drgania płyt przesuwały kadłub o ułamek jednostki wobec toru). RAKIETA startuje
    z komory i skręca do celu nad własnym kadłubem (tor przy wyjściu nic o tym nie mówi) — nie trafia strzelca, dopóki nie
    wyjdzie poza jego obrys + 30 j. (`uzbr`, `_uzbroj`); potem trafia jak każdy pocisk. Z tego szły trafienia własne
    w scenie `kierowanie` (salwa Bellatora z AI w 1,65 i 1,82 s walki; przegląd 32 ustawień: 14 z trafieniami rakietą,
    po poprawce 0) — test `walkaAutomat` (runda 3b), scena wypisuje broń, rodzaj i czas każdego trafienia własnego.
  - RAKIETA W CEL NA OKRĘCIE (zapalnik 2 j. na punkcie celu): punkt celu rakiety → KOLUMNA KADŁUBA (`punktWKolumnie`,
    `automat.js`: x, y bez zmian nad kadłubem, inaczej ku środkowi obrysu; z — pół drogi dno ↔ pokład z mapy wysokości `d.mapa`).
    Punkt `punktSrodkaKadluba` leży na pół wysokości OBRYSU — nad pokładem tam, gdzie kadłub jest niższy niż nadbudówki
    (Atlas: ~35% punktów): rakieta dolatywała do punktu w powietrzu i wybuchała obok (salwa 3 Bellatorów w stojącego
    Atlasa: 11 z 36 w próżni). Wieże i NPC dalej celują w `punktSrodkaKadluba` (pocisk leci przez punkt dalej; punkt w kadłubie
    dla wież dawał w teście `walkaAutomatAlokacje` alokacje w co 2.–3. przebiegu — skutek JIT na dalszej ścieżce wież).
    WYBUCH OBOK KADŁUBA (`_wybuchObok`): rakieta, która odpaliła bez trafienia (wnęka, przerwa między modułami frachtowca,
    dziura po wcześniejszych trafieniach), sprawdza odcinek dalej po torze na promień wybuchu karty (`explosionRadius`,
    `WYBUCH_BRONI`) — kadłub albo pole tam = trafienie (`licz.rakObok`). To odpowiednik obrażeń obszarowych STAREJ gry
    (`rocketSim._applyBlastDamage`: promień wybuchu, 30–100% obrażeń) — jeden punkt, bez kuli. Liczby (Node, `scripts/
    obrona-punktowa.mjs --scen A`, 72 rakiety): bez tarcz 45 kadłub / 27 próżnia → 72 / 0; z tarczami 37 / 18 tarcza / 17 →
    54 / 18 / 0; salwa Atlasa w frachtowca 38 / 19 → 52 / 5 (resztę zostawia rozbity mały okręt) — test `walkaAutomat`
    („rakiety: …”).
  - trafienie: odcinek kroku w RUCHU WZGLĘDNYM każdego okrętu (początek w ramie z początku kroku, koniec — z końca) →
    pudło okrętu → siatka trafień → promień o długości odcinka; najbliższe wśród WSZYSTKICH okrętów, także własnego
    (własny okręt: wyżej, „WŁASNY OKRĘT W TRAFIENIU”); prawo trafienia jak strzał dema (`ScenaSzkieletu._trafienie`).
- `walka/trafienia.js` — `SiatkaTrafien` okrętu: siatka w rzucie XY ramy M z pudłami obiektów i belek (zapas 6 j.),
  przebudowa przy dryfie (> 3 j.), zmianie stanu obiektu albo zerwaniu belki; zapytanie — DDA po komórkach odcinka, płyty
  w locie i odgięte osobno. `promienWObiekty` / `promienWBelki` (`plyty/`) mają długość i listę kandydatów (bez nich — jak w demie).
- `StanPlyt.lotAktywny` obejmuje zderzenia odłamka z kadłubami i trafienia pociskiem. Przy włączonych wnętrznościach
  limit wynosi 6 s od początku ostatniego odcinka lotu (`lotT0`). Po tym czasie współrzędne w fizyce stoją,
  więc `SiatkaWolnych` dostaje tylko aktywne wpisy `doTrafien`. Pełna lista `wolne` służy do obrazu i powrotu fali,
  która może odnowić lot. Oderwania w tym samym kroku odczytujemy od zapamiętanej długości pełnej listy.
- `BrylyOkretow` dla 8–64 okrętów indeksuje pudła ruchu w siatce XY (komórka 512 j., margines 256 j.).
  Krótkie odcinki sprawdzają kubełek początku w kolejności okrętów. `luz` ogranicza też margines pomniejszony
  o drogę na osi. Długie odcinki i zbyt rozległe pudła uruchamiają pełny przegląd. Testy `siatkaWolnych` i `odgieciaPlyt`.
- **Odgięcie poszycia** na istniejących płytach (`M.typ === 0`). Każda ma jeden fałd. Pierwsze trafienie wybiera
  kierunek w płaszczyźnie największego trójkąta GLB. Kolejne pogłębiają i przesuwają fałd w stronę trafienia
  (współrzędne barycentryczne na zagiętym trójkącie dają punkt w P0). Ubytek HP daje wgniot, powyżej 15% również
  łuk, powyżej 80% gasnące drgania. Przy natychmiastowym zerwaniu decyduje siła ciosu względem wytrzymałości.
  Blacha zachowuje kształt w locie. Części wyposażenia mają własne mocowania.
  - `obraz/podzialPlyt.js` dzieli długie krawędzie przy wczytaniu. Mapa wysokości i testy nieuszkodzonych płyt
    używają oryginalnych trójkątów. W grze `indeksPlyt.js` dołącza gęste trójkąty do wspólnego indeksu modelu,
    gdy choć jeden jego egzemplarz ma uszkodzoną daną płytę. Po zniknięciu ostatniego wraca prosty indeks.
    W `poza` (48 liczb na obiekt) kanał `w` drugiej reszty przenosi głębokość wgniotu,
    ostatnie 3 vec4 to punkt i długość łuku, kierunek i przesunięcie, normalna i kąt. Przechodzą przez migawkę.
  - `plyty/luk.js` i `lukPlytyTSL.js` muszą być zgodne. Najpierw lokalny wgniot i łuk o krzywiźnie malejącej
    ku bokom, potem reszty szkieletu z sześciu wag bajtowych normalizowanych przez sumę. Dotyczy też cienia.
  - `plyty/geometriaTrafien.js` zapamiętuje wygięte wierzchołki i pudła grup 16 trójkątów raz na model i obiekt.
    Kluczem są reszty i łuk. Zmiana egzemplarza o innym kształcie wymaga przeliczenia, sam ruch bryły nie.
    Osobna lista odgiętych płyt pozwala trafić w brzeg lub przez szczelinę w tym samym kroku co poprzedni pocisk.
    Odcinek lotu odłamka sprawdza też te trójkąty. Styk dwóch kadłubów dodaje do bryły z mapy wysokości próbkę
    najbardziej wystającego wierzchołka zagięcia. Pęd dostaje węzeł przeciwległego mocowania.
  - Sprawdzenie geometrii przez `node --test tests/odgieciaPlyt.test.mjs`, koszt kroku rdzenia przez
    `node scripts/walka-odgiecia.mjs 40` (Atlas przeciw Bellatorowi, nastawy gry, okna kroków liczone od spustu).
- `walka/celowanie.js` — `wyprzedzenie`, `liniaPrzezKadlub`, `celKursora` (strona: promień kursora po mapach wysokości
  okrętów LUSTRA — tylko odczyt).
- `walka/migawkaWalki.js` — pakiet kroku: pociski (tablice), wieże okrętów (kurs, pochylenie, żywa, przeładowanie, błąd,
  salwa), zdarzenia kroku (`ZD_STRZAL`, `ZD_TRAF`); lustro: `fiz.walka` i `ok.walka` (+ poprzedni kurs do interpolacji).
- ROZKAZY: `dodajOkret`, `usunOkret` (z wynikiem — lustro wykonuje to samo z tymi samymi argumentami w `przedWynikiem`,
  `src/gra/okrety.js`), `celuj(id, cel)`, `ogien(id, grupa, trzymaj, cel?)` — BEZ wyniku, z najbliższą prośbą o kroki
  (`FizykaZdalna.wKrokach`; cel: `{ punkt: [x, y, z] }` fizyki albo `{ okret: id, lokalny: [x, y, z] }` ramy M celu).

## Obrona punktowa i małe cele

- Kontrakt małych celów (`walka/maleCele.js`) i obrona punktowa (CIWS, `walka/obronaPunktowa.js`) — reguła
  `obrona-punktowa-gra`.

## Zasięgi pod 3D (zadanie użytkownika 2026-12-14)

- Słowa użytkownika (Atlas, cel przy ringu Ziemi w 5,6 km): „na pewno trzeba też zwiększyć zasięgi broni pod 3D — obecnie
  na tym screenie strzelam do połowy odległości. Tempesty, Yamato, na pewno jest potrzebny nowy balans.” Karta
  `MASTER_WEAPONS` zostaje (liczby z gry 2D — dema jej używają); nowa gra mnoży zasięg w RDZENIU.
- NASTAWY WALKI (`bronie.js`: `NASTAWY_WALKI`, `nastawyWalki`; na scenie `Walka.nastawy`, `Walka.ustawNastawy`, rozkaz
  `nastawyWalki(n)` bez wyniku z najbliższym krokiem — `F.nastawyWalki` wysyła go i ustawia lustro): `zasiegDzial` (działa,
  bateria, wiązki; ×1 / ×2 / ×3 / ×4), `zasiegRakiet` (rakiety, torpedy; ×1 / ×1,5 / ×2 / ×3), `predkosc` — `zZasiegiem`
  (prędkość × k, czas lotu do końca zasięgu jak w karcie, ~0,3 s) albo `stala` (prędkość z karty, czas lotu × k).
  RDZEŃ domyślnie ×1 / ×1 (`NASTAWY_WALKI` — liczby karty: testy, narzędzia, AI, dema bez rozkazu); nowa gra — ×4 / ×3 /
  `zZasiegiem` (`NASTAWY_GRY`, domyślne PRZEŁĄCZNIKÓW — decyzja użytkownika 2026-12-14 po locie: „X4 rakiety x3”: Tempest
  9000 j., Yamato Capital 14 000 j., rakiety 18 000 j., balans kart `MASTER_WEAPONS` osobno), wysyłane rozkazem
  przy starcie modułu walki i po każdym resecie. Wróg z AI trzyma przy ×4 ~6,3 tys. j. (Node, Bellator; ×2 — ~3,2 tys. j.). Reset sceny przenosi nastawy; migawka walki niesie je po każdej zmianie (`nastawy` pakietu —
  lustro ma nastawy workera).
- JEDNO ŹRÓDŁO zasięgu po mnożniku: `lotBroni(B, nastawy)` → `{ zasieg, predkosc, zycie, czasLotu, k }` (pamięć obiektów po
  broni i stopniu, bez napisów klucza); kod gry i strony bierze je PRZEZ SCENĘ: `sc.walka.lot(B)` (nastawy sceny, pamięć po
  id — bez alokacji; strona: lustro `fiz.walka.lot`). Czyta je: życie i prędkość pocisku, wyprzedzenie celowania, linia wiązki,
  rakiety (`czasLotu` lotu `rakietyLot.js` = zasięg × `ZAPAS_RAKIET` / v + 1,3 s; prędkość rakiet z karty w obu trybach),
  grupy broni strony (`__gra.walka.grupy()`, kontrakt niżej — kokpit kroku 4).
- KONTRAKT `__gra.walka.grupy()` (styk z interfejsem kroku 4): wpis na grupę `{ grupa, nazwa, bron, wieze, zywe, gotowe,
  przeladowanieS, wRece, auto, zasieg, predkosc, czasLotu }` — `wRece`: grupa w RĘCE (działa / bateria nie na automacie —
  LPM nią strzela; rakiety nigdy: salwa klawiszem 3), `auto`: grupa na automacie. `zasieg` [j. świata] — PO mnożniku nastaw, tym wieże grupy naprawdę
  strzelają: najmniejszy zasięg broni ŻYWYCH wież grupy („w zasięgu” = cała salwa doleci; bez żywych — najmniejszy ze
  wszystkich), rakiety — zasięg po mnożniku rakiet (karta × k; lot sięga × `ZAPAS_RAKIET` dalej); zmienia się na żywo
  z przełącznikiem (`wiezaZasieguGrupy`, `src/gra/walka/stanWalki.js`, test `walkaStrona`). Interfejs: cel albo punkt
  celowania dalej niż `zasieg` grupy w ręku → „POZA ZASIĘGIEM” przy celowniku. `bron`, `predkosc`, `czasLotu` — z tej samej
  broni co `zasieg`. Obiekty TRWAŁE (te same w każdej klatce, pola broni przeliczane przy zmianie okrętu, nastaw albo żywych
  wież — kokpit czyta co klatkę bez alokacji); kto trzyma dłużej — kopiuje.
- AI (krok 5: dystans ognia NPC, wybór celu w zasięgu, wyprzedzenie) bierze `sc.walka.lot(bronOkretu(id))` — `.zasieg`
  i `.predkosc` po mnożniku: NPC strzelają z tego samego zasięgu co gracz; nie `lotBroni(…)` wprost i nie `B.zasieg` /
  `baseRange` karty.
- RAKIETY ×1 to NIE dawny lot: czas lotu liczy się z zasięgu karty (6,6 s, w puli 7,1 s), dawny lot ucinał się po stałych
  9 s (pula 12 s) — etykieta przełącznika rakiet nie ma słowa „dawny” (działa i bateria ×1 — liczby karty bit w bit).
- Pociski i rakiety w locie zostają z prędkością, życiem i parametrami lotu ze strzału (przełączenie w biegu nic nie gubi).
  Wieże gracza strzelają też do celu poza zasięgiem (spust ręczny) — pocisk gaśnie po `zycie`.
- Tunelowania nie ma przy żadnym stopniu: trafienie to odcinek kroku w ruchu względnym (krok do ~600 j. przy ×4 Yamato) —
  test `walkaZasiegi` (szybki pocisk trafia tę samą płytę co wolny w sześciu fazach kroku).
- PRZEŁĄCZNIKI W GRZE (panel F2, `src/gra/walka/przelaczniki.js`, tryb na żywo): „Zasięg dział”, „Zasięg rakiet”,
  „Prędkość pocisków”. Hak: `__gra.walka.nastawy()`, `ustawNastawy({ zasiegDzial, zasiegRakiet, predkosc })` (przez
  rejestr — zapis i panel).
- EFEKTY: kamera gry ma kadr RYSOWANIA efektów (`Core3D.fx.view`, odrzucanie `_inView` w `WeaponFx`) i początek pul wokół
  CELU kamery (okręt gracza), pół boku max(16 tys., 4 × odległość oka / max(0,25, |przód_z|)) — kamera prawie pozioma widzi
  dalej; SIATKA ŚWIATEŁ i odrzucanie świateł efektów osobno, ciasno: ±16 tys. j. wokół celu (`Core3D.fx.lightView`) — przy
  oku 40 tys. j. komórki 500 × 800 j. zamiast 5000 × 8000 (`fxFrame.js`: `FX_GRA_VIEW_*`, `FX_GRA_SWIATLA_HALF`). Dawny
  kadr 12 tys. j. wokół OKA gubił pociski przy oddalonej kamerze (scena `zasiegi`: 0 / 10 pocisków w kadrze → 10 / 10).
- Pomiary (zasięg / prędkość / czas lotu / trafienia na stopień, celność 50% i 90% zasięgu, cel stojący i w ruchu):
  `docs/nowa-gra/ZASIEGI-broni-2026-12-14.md`; narzędzie `node scripts/walka-celnosc.mjs [--cel bellator | frachtowiec]`.

## Kierowanie ogniem (decyzja użytkownika 2026-12-14)

- Słowa użytkownika: „OK ALE brakuje mi automatycznego strzelania - miałem tak wcześniej, że tempesty biły samodzielnie, ja
  waliłem z yamato. rakiety bym zrobił włącz/wyłącz w cele. trzymając lewy ctrl mógłbym przejść w tryb namierzania celów
  (klikanie cele LPM) jeśli tak zrobię to 1,2 to byłyby switche. rakiety wywoływane klikam rakiety = puszcza się salwa
  w targety. nie ma targetów to we wrogów w pobliżu.” Odczytanie sesji prowadzącej: pkt 1–7 zlecenia 12-14.
- RDZEŃ (`walka/automat.js`, `Walka.autoGrup` / `celeWskazane` / `salwaRakiet`; rozkazy workera bez wyniku z najbliższym
  krokiem, strona: `F.autoGrup`, `F.celeWskazane`, `F.salwaRakiet`): grupa NA AUTOMACIE (`W.auto[g]`, maska) — każda wieża
  wybiera cel sama (`wybierzCelWiezy`) i strzela, gdy lufa w niego patrzy — TA SAMA wieża co spust ręczny i NPC (`_wieze`:
  wyprzedzenie z prędkości względnej, zasięg po mnożniku `walka.lot(B)` jako bramka jak `W.tylkoWZasiegu`, linia ognia przez
  własny kadłub, blokada napędu — w skoku i ładowaniu skoku automat milczy; okręt, który nie działa (wrak), milczy).
  Automat działa dla KAŻDEGO okrętu (test: okręt TN na automacie); NPC dziś strzelają mózgiem (cel okrętu + spust grup).
- WYBÓR CELU WIEŻY (co `AUTOMAT.odswiezS` = 0,5 s, po zmianie listy i od razu, gdy cel zniknie / wyjdzie z zasięgu; wieża
  BEZ celu szuka dopiero po zegarze — wybór to linia ognia na kandydata, ~10 µs; 20 wież bez celu co krok kosztowało
  ~0,2 ms, co 0,5 s — ~0,007 ms): 1) cele
  WSKAZANE w KOLEJNOŚCI listy — pierwszy, którego ta wieża sięga (zasięg po mnożniku do środka kadłuba, pochylenie w zakresie
  modelu + 0,05 rad, linia ognia wolna): ogień skupia się na pierwszym celu, wieże, które go nie sięgają (burta, zasięg),
  biorą następny; 2) bez wskazanych w zasięgu wieży — NAJBLIŻSZY WRÓG (`wrogAutomatu`: wroga strona z `ai/strony.js`, okręt
  działa, AI WŁĄCZONE — bierne kukły i neutralni tylko jako wskazani). Punkt na kadłubie: losowy w środkowej części
  (`punktSrodkaKadluba` — wspólny z celem NPC w `mozg.js`, kolejność losowań NPC bez zmian), nowy po strzale przy następnym
  wyborze (ogień nie wybija jednej dziury). Wskazany jest ważny, póki okręt działa (wrak spada). TARCZE: decyzja użytkownika
  2026-12-15 (pytanie, czy automat ma przebijać tarczę, trzymając jeden punkt przez serię): „nie jakoś specjalnie jako mechanika,
  że specjalnie przebija tarcze, po prostu niech ostrzeliwuje” — automat zostaje bez mechaniki pod przebicie.
- SALWA RAKIET (klawisz 3): gotowe wyrzutnie grupy RAKIETY dzielone po kolei (w kółko) między cele wskazane w zasięgu rakiet
  po mnożniku (do środka okrętu), bez nich — między wrogów automatu w tym zasięgu (bliżsi pierwsi); bez celów — nic; bez żywych
  wyrzutni — wynik −2 („RAKIETY: BRAK SPRAWNYCH WYRZUTNI”); w PAUZIE klawisz 3 jest odrzucany z napisem (rozkaz czekałby
  w kolejce i salwa wyszłaby po pauzie w cele sprzed niej). Każda wyrzutnia leci w swój cel (`W.rakC` / `W.rakL` — cel i punkt na wyrzutnię, zapalnik okrętowy). Wynik w migawce: `W.salwaNr`
  / `salwaCele` (−1 — broń zablokowana) / `salwaWyrz` → napis przy celowniku („RAKIETY: BRAK CELÓW W ZASIĘGU”,
  „RAKIETY: PRZEŁADOWANIE”, „SALWA: n WYRZUTNI → k CELE”).
- MIGAWKA: wieże okrętu niosą `celA` (cel automatu na wieżę), `auto` (maska), `salwaNr` / `salwaCele` / `salwaWyrz`.
- STRONA (`src/gra/walka/stanWalki.js` czysty + `modul.js`): stan grup (`AUTO_DOMYSLNIE`: działa AUTO, bateria RĘKA; trwa
  przez reset), maska do rdzenia po zmianie i po resecie; F7 (broń testowa) — maska 0. LPM — spust grup w RĘCE
  (`wyslijOgien`). LISTA CELÓW (`zlozCele`, co klatkę, do rdzenia po zmianie): namiar T / Tab pierwszy — TYLKO na okręcie
  WROGIM (`namiarJakoCel`: okręt z bieżącego świata lustra, strona wroga graczowi; neutralny / sojusznik pod T — namiar
  informacyjny, automat i salwa go nie ruszają; rozstrzygnięcie sesji prowadzącej 12-14), potem wskazane w kolejności kliknięć
  (najwyżej `AUTOMAT.maksWskazanych` = 8, najstarszy wypada). Z listy SPADAJĄ tylko wraki i okręty usunięte; cel dalej niż
  PRÓG WSKAZANIA (`progWskazania`: max(zasięg namiaru × 1,15, 1,1 × największy zasięg broni gracza po mnożniku); zasięg
  namiaru Atlasa z czujników to 75 tys. j., więc w grze próg ~86 tys. j.) jest POMIJANY przy wysyłce i wraca, gdy wejdzie
  w próg. Lista dla innych modułów (kamera w walce): `ctx.celeWalki` (obiekt trwały `{ ids, n, namiar }` — czytać, nie
  pisać) i `__gra.walka.cele()`.
- TRYB NAMIERZANIA: trzymany lewy Ctrl albo C (akcja `walka.namierzanie`, rodzaj `hold`; stan z własnych zdarzeń klawiszy
  modułu, gaśnie przy utracie fokusu i ukryciu karty — od razu, bez czekania na klatkę); AltGr (polska klawiatura:
  ControlLeft + AltRight) trybu nie włącza (ControlLeft z Altem / AltGraph pomijany, AltRight zdejmuje wcześniejszy
  ControlLeft; stuknięcie AltRight dalej przełącza kamerę, jak dotąd); LPM na okręcie DZIAŁAJĄCYM (`okretPodKursorem`:
  promień w mapy wysokości lustra, bez trafienia — najbliższy rzut środka w promieniu max(28 px, pół długości); wraki
  pomijane) wskazuje go albo zdejmuje; w trybie LPM nie strzela (wejście
  w tryb puszcza spust). PUŁAPKA PRZEGLĄDARKI (użytkownik gra na serwerze deweloperskim): Ctrl + W / Ctrl + Shift + W zamyka
  kartę / okno — `preventDefault` tego nie zatrzyma, więc na czas TRZYMANIA klawisza trybu strona uzbraja pytanie przy
  zamykaniu (`beforeunload`; F5 i przeładowanie z panelu przełączników — bez pytania, gdy klawisz puszczony). TYLKO w trybie
  skróty Ctrl kolidujące z klawiszami gry (`SKROTY_TRYBU`: W / S / A / D / Q / E / R / F / P / H / X / T / N / B / O, cyfry
  1–3, 9, 0, = / −, Spacja, Enter) mają zabraną akcję przeglądarki, a Ctrl + kółko nie powiększa strony; poza trybem
  i zawsze dla Ctrl + Shift + I / J / C oraz F1–F12 — przeglądarka działa normalnie.
  W przeglądarce bezpieczniej trzymać C; w paczce Electrona Ctrl działa bez pułapek. Keyboard Lock
  (`navigator.keyboard.lock`) działa tylko w pełnym ekranie z API strony (F11 przeglądarki się nie liczy) — gra nie ma
  takiego przełącznika, więc go nie używa.
- NARZĘDZIA: `__gra.walka.ustaw({ grupa })` = jedna grupa w ręku jak przed kierowaniem ogniem (spust tylko jej, także rakiet;
  automat wył. — dawne sceny mierzą to samo co dotąd), `ustaw({ grupa: null })` / `ustawAuto` / klawisz 1 albo 2 —
  z powrotem stan gracza;
  sceny AI zaczynają z działami w RĘCE (gracz bierny) i z obroną punktową tylko u wrogów (CIWS Atlasa zestrzeliwałby rakiety
  wroga, które w `aiPojedynek` odrywają płyty biernego gracza). Hak: `auto()`, `ustawAuto(g, wł)`, `cele()` ({ lista, namiar,
  wskazane }), `wskaz(id)`, `okretPod(x, y)`, `salwa()`, `ostatniaSalwa()`, `komunikat()`, `celeWiez()`, `obrazCelow()`
  (obiekt trwały dla nakładki: ids, n, namiar, namierzanie, komunikat), `namierzanie`, `narzGrupa`, `zasiegMaks()`,
  `progWskazania()`.
- WYDAJNOŚĆ: pętla wież (ręka, automat z wyborem celu) bez alokacji — test `walkaAutomatAlokacje`. PUŁAPKA V8: TurboFan NIE
  WKLEJA funkcji z parametrem domyślnym (`f(a, b = 3)`), a wywołanie niewklejone pakuje każdy argument-liczbę na stercie
  (16 B) — w pętli wież dawało 0,3–2 KB na krok. W gorącej pętli: punkty w tablicach (`zRamyT` / `doRamyT` silnika,
  `wylotLufyT`, `wyprzedzenieT`, `liniaOgniaZajeta`), bez parametrów domyślnych.
  Czas lotu w `wyprzedzenieT` ogranicza `Math.min`, a zawijanie kąta w `_wieze` zostaje w pętli jak w obronie
  punktowej. Przypisanie warunkowe czasu lub osobne wywołanie dla kąta może przywrócić alokacje w V8.
- Pomiary (Node, nastawy gry ×4 / ×3): celność automatu dział — ~100% na 50% zasięgu, 91% na 90% (cel stoi), 82% na 90%
  przy 150 j/s w poprzek; czasy rozbicia Bellatora z automatem i bez — `docs/nowa-gra/ZASIEGI-broni-2026-12-14.md`.

## Bomby — atomowa (5), plazmowa (6) i Supernova (7)

- Słowa użytkownika (o demie lotu Bellatorem nad miastem): „tak przenieś do gry daj mi je pod klawisz 5 i 6” — obie bomby
  z dema (`dema/miasto-lot/bomby.js`, `bombyFala.js`, `bombyObraz.js`; demo zostaje bez zmian) przeniesione do gry
  w kosmosie. Wszystkie trzy bomby lecą w punkt pod kursorem, na okręt (punkt na jego powierzchni
  — bomba leci za nim) albo płaszczyzna na wysokości gracza. Wynik przy celowniku (`ctx.komunikatWalki`) i w linii HUD
  modułu (gotowość bomb). W pauzie klawisz odrzucony z napisem (jak salwa).
- Supernova (`Digit7` / `Numpad7`, `bomba.supernova`, indeks 2 w `RODZAJE_BOMB` i `gotowe`).
  Po 0,8 s zapadania gwiazdy fala przechodzi przez formację w 3D do 8700 j. (6 × promień atomowej).
  Obrażenia z odległością maleją. Fala omija zrzucającego, obejmuje też sojuszników. Powrót działa na luźne płyty.
  `src/gra/bomby/supernova.js` odtwarza lot, zapadanie, wyrzut wzdłuż biegunów i wygasanie na zegarze obrazu.
  `src/3d/bomby/supernova3D.js` zawiera pulę fotosfer i dysków o wspólnej osi ze strugami.
  Korzysta z rozgrzewki bomb, szumu i partii poświat. Front, powrót, błysk i ustawienia F2 jak przy innych bombach.
  Próba na formacji 12 Bellatorów z okrętem kontrolnym poza falą i kadrami z kilku stron
  przez `node scripts/webgpu/gra-zrzuty.mjs --sceny supernova --tarcze wl --out .tmp/supernova`.
- RDZEŃ (`walka/bomby.js`, `sc.bomby`, krok po walce, przed wnętrznościami — rdzeń reaktora trafiony falą ginie w tym samym
  kroku; rozkaz `bomba(id, rodzaj, cel)` bez wyniku, wynik w migawce `bomby.wynik`): lot z luku pod kadłubem łukiem
  Hermite'a (cel na okręcie — koniec łuku dogina się co krok), wybuch na końcu toru (w próżni bez „170 m nad gruntem”);
  zasięg zrzutu 15 tys. j., osobne przeładowania (atom i plazma po 1,2 s, Supernova 45 s), blokada w skoku / ładowaniu skoku / hipercruise'ie
  i z okrętu zniszczonego. FALA: front r(t) jak w demie, okręt dostaje go PASMAMI ODLEGŁOŚCI (najmniej 40 j. na pasmo —
  koszt ~2,5 ms na pasmo Atlasa): belki pękają z zanikiem E·(1 − d / zasięg)² (BEZ mnożnika twardości celu — wytrzymałość
  jest w HP belek), płyty w kuli ognia (`para`) wyparowują (`ukryj`), dalej do `plyty` odrywają się i odlatują od wybuchu.
  Pierwszy styk frontu: TARCZA bierze `tarcza` × siła fali (`trafTarcze`, klasa special — obraz trafienia pola), dalej idzie
  tylko udział, którego pole nie pochłonęło (`przejscie`; promienie płyt × √przejscia); RDZEŃ REAKTORA przez
  `wnetrznosci.poTrafieniu` (wybuch z zanikiem minus szkielet na drodze); PCHNIĘCIE węzłów (fala odpycha okręt). PLAZMA:
  po implozji (0,16 s) kula 250 j. rośnie (0,28 s) i WYCINA wszystko w swoim promieniu (belki bez względu na HP, płyty
  wyparowują) — okręt na brzegu zostaje z wyciętym kawałkiem; fala krótsza i słabsza. Zrzucający nie dostaje fali (bomba
  z bliska nie rozbija własnego okrętu), gracz-duch też nie; wraki — tak. Bez losowości, bez alokacji w kroku poza zrzutem
  i pierwszym stykiem frontu z okrętem. Liczby (Node, `tests/bombyRdzen.test.mjs` i sondy): atomowa na Bellatora rozbija
  też frachtowiec 500 j. i Iron Skulla 950 j. obok; atomowa przy burcie Atlasa niszczy go także z pełną tarczą (pole
  bierze ~60%), 600 j. dalej Atlas traci ~700 belek i ~150 płyt i przeżywa. Szczyty kroku fizyki przy wybuchu (do ~80 ms)
  daje wybuch reaktora trafionego okrętu (wnętrzności), nie fala bomby.
- MIGAWKA (`zbierzBomby` / `zastosujBomby`, pole `bomby` pakietu kroku): bomby w locie (`LOT_BOMBY`: punkt, prędkość,
  rodzaj, id, t, T), wybuchy kroku (`ZD_BOMBA`: rodzaj, punkt, id, strzelec, cel, czas sceny), przeładowanie gracza, wynik
  ostatniego zrzutu (`WYNIK_BOMBY`); lustro: `sc.bomby.lustro`.
- OBRAZ (`src/gra/bomby/obraz.js` + `src/3d/bomby/`: kopie świadome prymitywów i materiałów dema — kłęby, smugi, poświaty,
  kadłubki, kula ognia, kula plazmy). W próżni przy wybuchu atomowym po błysku kula ognia rośnie,
  wrze i stygnie w dym BEZ wznoszenia, „czapa” to kłęby z żarem odlatujące promieniście (obłok dookoła punktu), bez trzonu
  pyłu, pyłu fali i pogorzeliska; plazma: implozja (rosnący punkt), błękitny błysk, kula z łukami wyładowań w przestrzeń,
  zapadnięcie z drugim błyskiem, para i żar wyciętego metalu. Wariant klasyczny = podbicie bloomu
  (`fx.post.bloomBoost`) + duża łuna (poświata-kula wygaszona do zera przy brzegu kwadu) w kroku `Core3D.fx` „bomby”; łuna
  na kadłubach — światła efektów (`fx.lights.point`; kadłuby czytają je tylko w cieniu planet — bramka świateł własnych).
  DUŻE LICZBY: grupa bomb w grupie okrętów, `position` = cel kamery (fizyka), bufory względem niego (`poczatekKlatki`),
  w grafie `modelViewMatrix`. Czas obrazu = czas fizyki lustra (pauza stoi), bomby w locie interpolowane między krokami.
  Rozgrzewka: wpis „bomby (…)” (`WARIANT_INSTANCJI`, kamera perspektywy). Reset (F9) czyści obraz.
- `koronaDetonacji.js` korzysta ze wspólnej partii poświat. W nowym wariancie 5 ma stygnącą skorupę
  i nierówne wyrzuty rozpalonego gazu. Pod 6 włókna zbiegają się podczas implozji i zapadania,
  a pasma wyładowań wirują wokół kuli. Położenie pasm wynika z wieku i ziarna zdarzenia.
  Wariant wybiera „Efekty rakiet i bomb” (niżej). Osobne ustawienia błysku kamery, fali i powrotu
  nadal obowiązują, wybuch reaktora ma własny profil.
- FALA UDERZENIOWA — KULISTA (prośba użytkownika 2026-12-15: „w grze była fajna refrakcja / fala uderzeniowa — potrzebuję
  też taką fajną falę uderzeniową, tylko kulistą, w grze”): SAMA REFRAKCJA, bez świecącego obrysu (`src/3d/bomby/
  falaKulista3D.js`). Kula w świecie, nie pierścień w ekranie jak w demie: siatka kuli (strona tylna) na warstwie DIST
  (`FX_DISTORT_LAYER` — w nowej grze warstwa siatek działa w perspektywie), w każdym pikselu odległość b środka kuli od
  promienia z oka i przesunięcie = −dT/db, T — grubość powłoki [R ± w/2] przebita promieniem (wygładzone √, postać bez
  znoszenia się liczb; lustro CPU `zgiecieFali`, norma `normaPowloki` — szczyt = amplituda): ostry pierścień tuż za
  brzegiem kuli, słabsza odwrotna fala przed nim, lekkie ściśnięcie w kole; z każdej strony (wolna kamera) to ta sama kula.
  Kierunek w ekranie — xy w przestrzeni widoku; szum siły na kuli (kierunek w świecie, ziarno wybuchu); aberracja barw
  warstwy DIST (`postGry.js`, do 2,5 px). FRONT NA OBRAZIE = FRONT W RDZENIU (`promienFrontu`, czas od implozji) — fala
  dochodzi do okrętu, kiedy ten pęka; grubość `szer` + `szerNaR` · r, siła [px przy 1440 px wysokości bufora] × (1 − r /
  (1,2 · zasięg fali))^0,7, sufit `kRel` (0,1) × promień kuli na ekranie, gaśnie, gdy oko kamery wchodzi w kulę (warstwa
  liczy promień przez całą kulę). Plazma: przed kulą soczewka implozji (rodzaj KULA — gauss, amplituda ujemna, do
  środka). PRZEŁĄCZNIK W GRZE (F2) „Fala uderzeniowa bomb” (`falaBomb`, `naZywo`, `PRZELACZNIK_FALI_BOMB` w `modul.js`):
  kulista (domyślnie) / kulista + szybka (atom: dawna fala w powietrzu z dema — `szybka`, r = 2600 · t^0,75 + kula,
  front wtedy słabszy) / wyłączona. Pula 8 fal (`FALA_KULISTA.ile`), jeden materiał i pipeline (wartości w `userData`,
  `onObjectUpdate`); DIST zgłaszany z kroku `Core3D.fx` „bomby” tylko w klatkach z falą; rozgrzewka — wpis „bomby: fala
  kulista (DIST)” (cel `distortionTarget` z warstwy siatki). Bez testu głębi (cel DIST nie ma głębi): okręt przed kulą też
  się łamie — przyjęte. Strojenie: `OBRAZ_BOMB.atom.fala` / `.szybka`, `.plazma.fala` / `.implozjaFali`, `.falaObraz`.
- F2 „Wybuchy bomb i reaktorów” (`rozblyskDetonacji`, na żywo) — klasyczne / błysk / błysk + powrót (domyślny).
  `src/gra/bomby/impulsDetonacji.js` korzysta z istniejących poświat i fal po wpisaniu głównych frontów.
  Biały rdzeń i łuna HDR (rodzaj 3, przesunięcie ku oku wzdłuż promienia) są lokalne. Drobiny w 3D liczone z wieku
  i ziarna. Powrót to osobna malejąca powłoka DIST o ujemnej amplitudzie. Atom ma ciepły błysk, plazma kończy
  powrót przy zapadnięciu, reaktor dostaje własny front i powrót w miejscu komory (`ctx.impulsReaktora`).
  Wyłączenie `falaBomb` gasi refrakcje. Pył wariantu z powrotem zawraca po spotkaniu z powłoką. Tor w
  `plyty/powrotFali.js` wspólny dla pyłu, DIST i swobodnych płyt. Ruch płyt jest niezależny od grafiki
  (reguła `zniszczenia-kadluba`). `stats().obraz.powroty` liczy powłoki powrotne, `reaktory` impulsy od startu.
- F2 „Prześwietlenie kamery” (`blyskKamery`, na żywo) działa przy obu nowych wariantach wybuchu. Wspólny post
  `postGry.js` przed nakładką i ACES / AgX. Szczyt ekspozycji ~32 ms, potem wygaszenie. Powidok z rzutu błysku
  w chwili zapłonu zostaje na ekranie. Poza kadrem brak prześwietlenia, przy kilku błyskach wygrywa najsilniejszy.
- Hak `window.__gra.bomby`: `zrzuc(rodzaj, cel?)`, `celPod(x, y)`, `rzut(x, y, z)`, `stan()`, `komunikat()`, `stats()`.
- Sprawdzenie: `node --test tests/bombyRdzen.test.mjs tests/bombyObraz.test.mjs`; strona — `node scripts/webgpu/gra-zrzuty.mjs
  --sceny bomby [--bomby atom|plazma] --out .tmp/gra-bomby` (kursor nad Bellatorem, prawdziwy klawisz 5 / 6, zrzuty 60–61:
  lot, błysk, kula, dym / łuki; 62 — fala w pauzie: ta sama chwila z falą / bez / „kulista + szybka”, to samo z boku —
  wolna kamera 80° od pionu, kąty haka kamery w STOPNIACH; kod 1 — brak wybuchu, Bellator działa, Atlas ranny, fali nie
  widać albo pipeline w klatce). Chwile kadrów liczy CZAS FIZYKI od wykrycia wybuchu, każdy kadr w pauzie (zrzut trwa
  0,6–1,2 s — bez pauzy kadry wypadały później, a A/B fali plazmy, która żyje do ~1,3 s, trafiał już po niej); w logu
  i w `raport.json` przy kadrze `wiek` (czas gry przy pauzie). W pauzie zegar efektów biegnie dalej (iskry, błyski), więc
  różnica kadrów z falą / bez zawiera też je — o fali rozstrzyga `stats().obraz.fale`.
- NIE MA (do decyzji): bomby u NPC, obrona punktowa przeciw bombom, styk bomby z kadłubem lub polem po drodze (wybucha
  na końcu toru), bomby w kokpicie (sloty broni) i na radarze, wybuchy „jak w Nexusie” (decyzja użytkownika 12-14 —
  osobny efekt od zera, czeka na wzory obrazu od użytkownika).

## Obraz i strona

- GRAF RAZ NA RODZAJ (dług „MATERIAŁ NA OKRĘT” z reguły `gra-3d` zdjęty): płyty — `ZasobyPlyt` (`partia.js`): pule
  storage póz, lotu i PBR (zakres na okręt / model, przydział i zwrot w biegu), geometria raz na model, materiał okrętu =
  `clone()` bazowego z wartościami w `material.uniforms` (`onObjectUpdate`); belki — tekstura węzłów per obiekt
  (`teksturaObiektu`) i kopia materiału bazowego. Okręt dodany w biegu: zakres puli + kopie materiałów, 0 nowych
  pipeline'ów; koszt strony ~2–3,5 ms (okręt lustra bez punktów styku + obraz). Pula płyt: `PULA_PLYT.obiekty` (131 072
  obiektów; pełna — okręt bez obrazu, błąd w konsoli).
- `SwiatOkretow3D` — obraz po `id` (`synchronizuj()` po rozkazie dodania / usunięcia i po resecie — słuchacz
  `F.naZmianeOkretow`).
- `wieze3D.js` — modele broni gry (`buildWeapon3D`, GLB po `loadWeaponGlbs`) jako `InstancedMesh` na część rodziny
  (pierścień, obudowa, lufy, wirnik) z PEŁNĄ macierzą na instancję (rama obrazu × poza płyty × wieża dolna × kurs ×
  pochylenie wokół czopu); obiekt w locie — poza z rekordu lotu (wieża leci z płytą). Pojemność stała (`POJEMNOSC` na
  część) — nowy `InstancedMesh` w biegu to nowy NodeBuilder (pułapka 24 `webgpu-tsl`). Partia gry `turretBatch3D.js` obraca
  tylko kursem — tu nieużywana.
- `wiezePirackie.js` wydziela przy starcie z GLB Iron Skulla trzy malowania obudowy i jedną powielaną lufę
  na rodzinę. Pozycje i osie w jednostkach węzła, skala z `uklad.s`. Przy wydzielaniu geometrii trzeba
  zdjąć obrót dolnej barbety z pozycji i normalnych przed zdjęciem kursu wieży.
  Ciemna stal i wnętrza hamulców w obrysie tulei należą do luf. Jasne nity zostają na masce. Jeśli zmienia się
  eksport, sprawdź numery malowań i podział siatek w `walkaStrona`. Od 40 px pełny model, dalej bryły z
  `weapons3D.js` w barwach oryginału. Odrzut w osi każdej lufy według czasu obrazu. Próba w grze przez
  `node scripts/webgpu/gra-zrzuty.mjs --sceny pirackieDziala --out .tmp/pirackie-dziala`.
- Widoczność wież (`lodWiez.js`) liczymy z kamery bieżącej klatki w układzie fizyki. Każde mocowanie ma
  własną kulę z zapasem na obrót lufy. Po oderwaniu decyduje miejsce płyty w locie. Kula kadłuba z odłamkami
  nie wpływa na ten test. Odrzucenie dotyczy tylko obrazu, także przy powrocie kamery wirnik ma bieżący kąt.
  Długość modelu na głębokości mocowania poniżej 3 px CSS wyłącza rysunek, powrót od 3,5 px.
  Tempest i Yamato mają LOD 1 z GLB (próg 40 px), rodziny bez pary GLB używają uproszczonej obudowy i luf
  z wymiarów modelu (18 px). Histereza ±10% w `ObrazOkretu.lodWiez`. Oba poziomy i oba materiały
  rozgrzewamy przy ładowaniu. W `__gra.walka.stats().wieze3D` licznik `wieze` obejmuje wszystkie istniejące
  modele, `lod0` i `lod1` zliczają rysowane, `male`, `pozaKadrem` i `pominiete` (limit partii) podają resztę.
  Testy w `tests/lodWiez.test.mjs`.
- `src/gra/walka/efekty.js` — `WeaponFx` WPROST (render na wątku strony): pociski = stałe obiekty po serialu, pozycja na
  chwilę obrazu, `z3`; strzał `_onShot` (lufa z rdzenia, skala = skala wieży, nośnik = prędkość wylotu na wysokości
  wylotu); trafienie `impact` z `ActiveCarrier`. JEDNA KAMERA (perspektywa): pule rysują się na z warstwy + z podanej
  (`PROJECTILE_LAYER_Z` 14, `FX_LAYER_Z` 15) — adapter podaje z ZDARZENIA minus warstwę, obraz leży na prawdziwej
  wysokości. Rakiety rysuje `ObrazRakiet` (niżej), nie `WeaponFx` (narzędzia: `__gra.walka.rakietyStare(true)` — dawna smuga pocisku do A/B).
  Tempest i Yamato dostają pełny kierunek lufy, normalną trafienia i prędkości XYZ z `ZD_STRZAL` i `ZD_TRAF`.
  Partia `Dziala3D` (reguła `efekty-broni`) używa czasu obrazu `SimClock.sim + dtO`. Tarcze mają osobne trafienia
  `ZD_TARCZA`. W grze działa zawsze korzystają z partii 3D. Wybór dawnych receptur pozostaje w demie broni.
  Zegar `SimClock.sim` przesuwa powłoka (`start.js`, raz na krok) — moduł nie woła `advance`. Przeliczenia fizyka → gra —
  `uklad.js`.
- OBRAZ RAKIET (`src/gra/walka/smugiRakiet.js`, prośba użytkownika 2026-12-15: „Rakietom (klawisz 3) brakuje smug — w demie
  latanie nad miastem smugi są, można je wziąć do gry.”): kadłubek, płomień dyszy (narasta 0,08 s, migocze), łuna dyszy
  i smuga dymu od zapłonu. Parametry z `parametryRakiety` (tabela
  `RAKIETY` + zapłon z karty; SAMA TABELA NIE MA `zaplon` — narastanie płomienia wychodziło NaN, a NaN w buforze połówkowym
  rysuje czarne kwady). Prymitywy: kopia obrazu dema pod kosmos zrobiona przez sesję bomb (`src/3d/bomby/efektyBomb3D.js`),
  WŁASNA instancja z pulami pod salwy kilku okrętów (512 smug, 512 kadłubków, 3072 poświaty, 768 kłębów, salwa Atlasa = 57 rakiet),
  0 zasobów per rakieta, rozgrzewka „rakiety: smugi, płomienie, kadłubki”. Rakiety z lustra walki (rodzaj RAKIETA) na
  chwilę obrazu; rakieta, której nie ma w lustrze (trafiła, zgasła, zestrzelona), kończy smugę w ostatnim miejscu — smuga
  zostaje w świecie. Punkty żyją przez `dym.zycie` na potrzeby F2. W nowym obrazie krycie cienkich włókien
  spada kwadratowo do zera przez 1,65 s. Czas efektów = czas obrazu (pauza stoi), początek klatki przy celu kamery.
  PRZEŁĄCZNIK W GRZE (F2) „Smugi rakiet” (`smugiRakiet`, na żywo): grubość smug, płomieni i kadłubków ×1 (jak w demie — demo
  patrzy z ~0,35 px/j., kadr gry z 0,08–0,2 px/j., więc ×1 daje 1–2 px) / ×2 (domyślnie) / ×3.
  Hak: `rakietySiatki(maska)` (bit 3 dla obu wersji kadłubka), `rakietyDiag()`, `stats().rakiety`.
- Tymczasowe F2 „Efekty rakiet i bomb” (`efektyRakiet`, na żywo, domyślnie nowe) czeka na ocenę czytelności
  dymu i detonacji pod 3, 5 i 6. Warianty dzielą punkty smug i bufor instancji kadłubków (`kadlubki3D.js`).
  Nowe trafienia salwy i zestrzelenia w locie trafiają z `ZD_TRAF` do puli `trafieniaRakiet.js`
  (128 zdarzeń, rozrzut i dryf w 3D). Do porównania samych trafień potrzebna jest kolejna salwa.
  Pociski maszyn pozostają na ścieżce myśliwców. Testy `tests/efektyRakiet.test.mjs`, `tests/bombyObraz.test.mjs`,
  sceny WebGPU `rakiety,bomby`.
- Hak `przedRenderem` (`moduly.js`): po świecie klatki, przed `Core3D.render()` — wieże, rakiety i `WeaponFx.sync`.
- `src/gra/walka/stanWalki.js` (czysty, test `walkaStrona`): cel do rdzenia tylko po zmianie (≥ 2 j., okręt, rodzaj —
  porównanie liczb, stałe obiekty celu), spust grupy, RESET świata (`poResecie`: spust i cel od nowa, lista okrętów F6
  pusta — F10 nie usuwa cudzego id).
- Wartości okrętu w grafie wspólnym płyt (`onObjectUpdate`) czytają `object.material.uniforms` — w passie mapy cienia three
  podmienia materiał ramki na wspólny materiał cienia bez `uniforms` (`wartoscObiektu`, `partia.js`).
- Hak narzędzi `window.__gra.walka`: `tryb`, `grupa`, `spust`, `punktCelowania()` (scena — do `rzutNaEkran(t.cam, …)` —
  i fizyka), `grupy()`, `okrety()`,
  `dodajOkret(model, miejsce?)`, `usunOkret(id)`, `ustaw({ tryb, grupa })`, `ogien(trzymaj)`, `celuj(cel | null)`,
  `kosztDodania()`, `klatki()` / `zerujKlatki()`, `stats()`.

## Jak sprawdzić

- `node scripts/webgpu/gra-zrzuty.mjs --sceny dziala3D,yamatoCapital --out .tmp/dziala3D` — salwy w Bellatora,
  porównanie w pauzie, widok wzdłuż toru, cele nad i pod Atlasem, zbliżenie na trzy lufy.
- Hexlance (4) i Gungnir (8) opisuje reguła `superbronie-gry`.
- `node --test tests/walkaRdzen.test.mjs` (geometria wież, gniazda, pocisk w ruchu względnym, dziedziczenie, cel wyżej /
  niżej, linia przez kadłub, wieża ginie z płytą, świat w biegu bit w bit, migawka do lustra, koszt kroku — próg z
  `HULLFALL_TESTY_WYDAJNOSC=1`); `tests/statkiSzkielet.test.mjs` (demo i worker), `tests/rdzenCzysty.test.mjs`.
- `node --test tests/walkaAutomat.test.mjs tests/walkaAutomatAlokacje.test.mjs` (kierowanie ogniem: automat bije wroga bez
  spustu, wskazane przed wrogami i w kolejności, neutralny / bierna kukła tylko wskazane, zasięg po mnożniku, skok, wrak,
  salwa rozdzielona, migawka; alokacje pętli wież); strona — `node scripts/webgpu/gra-zrzuty.mjs --sceny kierowanie` (zrzuty 22*).
- Obraz rakiet: `node scripts/webgpu/gra-zrzuty.mjs --sceny rakiety [--rakietyIzoluj 1]` (salwa we wskazanego Bellatora, zrzuty
  23a–23e: kamera zablokowana, domyślny zoom, wolna z boku w pauzie, smugi po trafieniu, grubość ×1; koszt GPU nowy / dawny
  obraz; `--rakietyIzoluj` — zrzuty każdej siatki osobno i podgląd danych poświat).
- `node --test tests/walkaZasiegi.test.mjs` (zasięgi pod 3D: `lotBroni`, życie pocisku × k, oba tryby prędkości, brak
  tunelowania, przełączenie w biegu, rakiety, cel w ruchu, przełączniki w grze).
- `node scripts/webgpu/gra-zrzuty.mjs --sceny salwa,zasiegi,wyzej,rozpad,dodanie,testowa,cienie,walkaDaleko --out .tmp/gra3` — zrzuty 10–14, 19 (zasięgi),
  `raport.json` (`sceny.dodanie`: pipeline'y sync przed / po, najdłuższa klatka, koszt strony).

## Znane braki i długi
- ODSTĘPSTWO (przyjęte przez sesję prowadzącą do czasu workera renderu): moduł strony woła `WeaponFx` wprost zamiast
  rekordów strumienia rozkazów (SHOT / IMPACT).
- DUŻE LICZBY: macierze instancji wież są względem początku przy graczu (rama obrazu gracza → `position` grupy wież —
  wzór dysz kroku 2); `stats().wieze3D.maxWsp` — największa współrzędna wież okrętów do 20 tys. j. od gracza (scena
  `walkaDaleko`: przy Marsie ~3,7 tys.). Okręty dalej mają duże współrzędne we float32 (na ekranie małe). Pule płyt —
  w ramie M okrętu (małe liczby), lot płyt — kotwica kroku 2; pociski i błyski — początek pul `WeaponFx` przy kamerze.
- Stała pula płyt `PULA_PLYT.obiekty` = 131 072 obiektów (~19 MB póz + ~10 MB lotu w GPU) — przy większych flotach
  podnieść albo przejść na pule rosnące.
- `D._tick` przed krokiem modelu (`scena.js`) zakłada brak `D.pairFilter` (komentarz `AGENT:`).
- Alokacje na trafienie (rzadkie): obiekt wyniku promienia i tablice `ro` / `rd` (`trafienia.js`), wynik `strzal`.

- Obrona punktowa: bomb nie zestrzeliwuje (rozstrzygnięcie sesji prowadzącej); myśliwce wpięte (reguła `mysliwce-gra`); flak Marsa (`mars_flak`, wieże supercapitalu) wybucha zapalnikiem i razi małe cele w kuli (reguła `obrona-punktowa-gra`, „Mars — flak, laser PD i przechwytywanie Hydry”); pozostałe karty flak nie mają pęknięcia w kuli (strzelałyby jak CIWS z mnożnikiem 0,025) i nie nosi ich żaden okręt.
- Pierścień wież przy celowniku — krok 4 (hak `__gra.walka`); znaczniki celów wskazanych — nakładka interfejsu (reguła `interfejs-gry`).
