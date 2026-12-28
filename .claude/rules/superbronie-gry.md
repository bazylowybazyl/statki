---
paths:
  - "src/**/walka/*.js"
  - "src/3d/weapons/dziala3D.js"
  - "src/gra/interfejs/nakladka.js"
  - "src/gra/interfejs/kokpit.js"
  - "tests/dziala3D.test.mjs"
  - "src/3d/ships3d/weapons/*.js"
  - "scripts/blender/mars/*.py"
  - "scripts/blender/olimp_mars/**"
  - "scripts/dzwieki-olimp.py"
---

# Superbronie i uzbrojenie Marsa w grze 3D

## Łamanie okrętów bronią (`walka/lamanie.js`)

- Słowa użytkownika (2026-12-27): superlaser przez środek ma rozciąć okręt na pół, salwa „2” rozwalić go cały; odlatujące płyty to
  dodatek. F2 „Łamanie okrętów bronią” (`lamanieOkretow`, na żywo): „jak w starej grze” (domyślnie) / „dawne”. TYMCZASOWY, czeka na ocenę
  siły. Rdzeń: `ScenaSzkieletu.lamanie` 'jak2d' | 'dawne' (domyślnie w Node), rozkaz `lamanie(t)`, przeżywa reset.
- KRATER: działa od 150 obrażeń z przeładowaniem ponad 1 s (`kraterBroni`); Orbis ma NADCIĘCIE, a krater dopiero, gdy brak na nie miejsca. W stożku od punktu trafienia pękają
  wszystkie widoczne belki, a płyty odlatują albo dostają dziurę. Twardość okrętu zmniejsza stożek (pierwiastek trzeciego stopnia).
  Kolejka, `naKrok` na krok. Pętle szukania są oddzielone od niszczenia i rozgrzewane na sucho (`_rozgrzej`), bo pierwsze kratery liczył
  nieskompilowany kod (~3 ms sztuka). Okręt wypuszcza najwyżej `WALKA.lufNaKrok` pocisków w kroku, reszta salwy idzie falą w następnych.
  Rakiety, lekka broń i obrona punktowa działają po dawnemu. Nowe ciężkie działo dostaje krater z kategorii karty (plasma, rail, armata).
- DZIURA W PŁYTACH (`plyty/dziury.js`, `Lamanie._wytnij`): odlatują płyty leżące w całości w kraterze, a brzegowe zostają z wyciętym
  kawałkiem i mają najwyżej 45% wytrzymałości. Dziura to kula w P0, do sześciu na płytę. Rdzeń jest jedynym źródłem: pociski lecą przez nią
  (`promienWObiekty`), a strona dostaje nowe kule w migawce (`dziury`, `ZD_DZIURY`). Wiązki superbroni kul nie robią, mają RZAZ.
  Obraz trzyma kule w wolnym kawałku puli śladów (`ukladDziur`) i odrzuca piksele w `PulaSladow.wytnij`. Brzeg bierze `skazaBrzegu`, ten sam
  szum co żar i sadza, więc dziura ma kształt żaru (`DZIURA_W_ZARZE` promienia). Rdzeń zna brzeg bez poszarpania.
  Przebieg głębi musi odrzucać te same piksele: ma osobny, rozgrzany wariant tylko dla okrętów z dziurami. Cień dziur nie zna.
- RZAZ, rana po gorącej wiązce (`walka/rzaz.js`; użytkownik 2026-12-27: „zasklepiona po obu stronach, metal się rozpuścił i świeci, żarzy”).
  Superbroń zgłasza kształt cięcia raz na strzał (`Lamanie.rzaz`; nowa broń tnąca też musi): Gungnir szczelinę o pół szerokości
  `LAMANIE.szczelina` 14 j. (karta ma 55 dla dawnych kadłubów 2D, taki pas zabierał Bellatorowi połowę płyt), Hexlance i superlaser tunel
  o promieniu wiązki. Zapis leży w P0 części, a S·p + s0 mówi, kiedy wiązka doszła do punktu. Nadcięta płyta trzyma się na jednym
  mocowaniu, a po rozpadzie należy do jednej strony. Do sześciu cięć na okręt; `RzazyPlyt` przepuszcza przez nie pociski.
  Obraz (`src/3d/okretySzkielet/ranyCiecia.js`): 1) shader płyt odrzuca szczelinę i żarzy brzeg (`PulaSladow.rzaz`, `stopionyBrzeg`; cyfra
  cięcia w indeksie dziur mówi, którą stronę płyty rysować), 2) `siatkaRzazu.js` buduje ścianę zakrzepłego metalu po obrysie przekroju,
  osobną siatkę na część, która jedzie z nią i dzieli się razem z nią, 3) drugi kawałek przeciętej płyty rysuje kopia z własnym zakresem
  póz w puli. Barwa i stygnięcie (~45 s) są wspólne: `zarRzazuTSL.js`, `RZAZ_WYGLAD`. Kopie nie istnieją w fizyce.
  AGENT: geometrii na wspólnych wierzchołkach kadłuba nie zwalniać przez `dispose()`: three kasuje wtedy z karty także te wierzchołki
  i znikają wszystkie płyty okrętu. Ciężka praca idzie po jednej czynności na klatkę, a jej kod grzeje się przy ładowaniu (`rozgrzejRany`).
  Kikuty przeciętych belek się nie rysują (`iStan` 2), bo ich końce giną w ścianie.
- NADCIĘCIE (`walka/nadciecie.js`; użytkownik 2026-12-27 o głównej broni Aquili: „strzelając w to samo miejsce kilka razy, powinna
  przeciąć”): impulsy Orbisa (seria wiązki z głębokim przebiciem) nie robią kraterów, tylko sumują się w jedną rozżarzoną szczelinę.
  Rośnie od punktu trafienia, przecina belki od najbliższej (`NADCIECIE.sila` 0,6 obrażeń) i po utracie progu nośności przechodzi przez
  resztę przekroju. Bellator i pancernik Marsa pękają od trzeciej salwy jednej kuli, niszczyciel i fregata od pierwszej. „To samo miejsce”
  to 40 j. od płaszczyzny rany i 80 j. za jej końcem. Płaszczyzna zawiera kierunek strzału: z burty w poprzek, od dziobu wzdłuż (wzdłuż
  przekrój jest kilka razy mocniejszy). Do trzech nadcięć na okręt, dalsze miejsca dostają zwykły krater. Ściana w przekroju powstaje na końcu.
- PRZEKRÓJ (`ok.przekroje`): sam krater kadłuba 3D nie łamie, bo zostaje parę belek po drugiej burcie. Przekrój wzdłuż osi, który ma
  poniżej 50% nośności (twarde okręty 40%), pęka do końca.
- LINIA CIĘCIA: superbroń zgłasza płaszczyznę (`naciety`, wiązka prosta `nacietyWiazka`; nowa broń tnąca też musi). Gdy skończy, okręt
  rozchodzi się po niej wzdłuż, w poprzek albo na skos (`_rozetnij`), a części po tej samej stronie trzymają się razem. Osłabienie od
  cięcia nie wywołuje pękania w poprzek, śmierć też wtedy nie łamie. Od dziobu albo rufy Gungnir z kliknięciem daje lewą i prawą połowę.
  Gest w bok daje cięcie poziome: Aquila dzieli się na górę i dół, a płaski Bellator pęka na kilka części i traci połowę płyt.
- REAKTOR Z OPÓŹNIENIEM: przebity rdzeń zabija okręt od razu, sypie iskrami i wybucha po `rdzenZwloka` 1,8 s, a po cięciu od jego końca
  (`_przebity`, `_iskrzy`). Po cięciu fala ma `mocPoCieciu`, żeby odrzucić połówki, a nie je zmielić. Śmierć w trakcie cięcia też czeka
  z wybuchem. Uderzenie w planetę i wariant „dawne” wybuchają od razu.
- ROZJAZD: część odpadła po broni dostaje względem kadłuba co najmniej 60 j./s (większy okręt do 2,5 raza więcej) i obrót, z zachowaniem
  pędu. Złamany wrak (`przekroje.polamany`) nie jest hamowany jak kukła.
- WYGLĄD ODŁAMANEJ CZĘŚCI (użytkownik: „zrobił się cały czarny, taka czarna bryła”): część ma wyglądać jak reszta okrętu. Płyta z mocowaniami
  po obu stronach pęknięcia idzie z częścią, która trzyma ich większość (`StanPlyt._cialoPlyty`), zamiast zrywać się z rozciągnięcia.
  Sadzę zostawia broń. Blacha zerwana przez pęknięcie albo zderzenie tylko rozgrzewa brzeg (`SADZA_ROZDARCIA` w `sladyTrafien.js`).
- ŚMIERĆ w walce łamie okręt w 1–3 najsłabszych miejscach. Komora przecięta najdalej pół sekundy po ostatnim trafieniu odpala reaktor także we
  wraku (`_rdzenWraku`); uderzenie w powierzchnię planety ma własne prawo.
- Sprawdzenie: `node --test tests/lamanieOkretow.test.mjs tests/rzaz.test.mjs`. Liczyć CZĘŚCI kadłuba i ich rozjazd, nie płyty.

## Mars i bateria Deimos

- F2 → Okręt gracza → Mars → Zastosuj uruchamia grę na `supercapital-mars`. Domyślny jest Atlas. Przełącznik
  służy do porównania uzbrojenia wielkich okrętów do czasu wyboru docelowego sposobu zmiany okrętu. Aquila i Augusta (Terra Nova, bez
  superbroni) czekają na ocenę użytkownika — reguła `supercapital-tn`. Mars jest klasą kapitałową jak Aquila (użytkownik 2026-12-25),
  a superkapitałem jest dużo większy „Olimp” (niżej).
  Panel „Bitwa testowa” (`[`) pozwala wybrać stronę NPC. Model bez przypisanej strony jest neutralny.
- Superbronie biorą energię z reaktora na początku ładowania i oddają ją po anulowaniu: reguła `energia-amunicja`.
- `scripts/blender/mars/eksport_gry.py` eksportuje wariant pełny i rzadki oraz poziomy LOD 0,5 / 1 / 2.
  Wymaga warsztatu `.tmp/blender/fizyka-wspolne`. Po zmianie geometrii trzeba wygenerować cały pakiet,
  bo ponowne cięcie może zmienić numery płyt. Dwie dysze główne ARES biorą pozycje z części silników.
- 19 podstaw na kadłubie wyznacza czopy, w tym 6 na dnie. `wiezeMarsa.js` generuje LOD0 i LOD1 wież, `wieze3D.js` przełącza
  je przy 40 px z histerezą. Skala modelu 1550 / 2449,6. Każda lufa Valkyrie i Flaka ma osobny czas odrzutu.
  `Dziala3D` rysuje strzały, wiązki i trafienia w tej samej rozgrzanej partii. Wyloty naładowanych szyn
  pochodzą z ramy wieży lub ośmiu wylotów z GLB. Dane `ok.walka` na stronie są dostępne od pierwszej migawki.
- Grupa 1 ma pięć podwójnych laserów Phobos, impuls 0,09 s na przemian z dwóch emiterów, mnożnik ×2 na tarcze.
  Grupa 2 ma trzy podwójne Valkyrie, ładowanie 0,28 s w `ok.walka.ladowanie`. Grupa 3 ma cztery Hydry,
  każda strzela dwoma nosicielami. W odległości 1700 j. od celu każdy wypuszcza sześć naprowadzanych mikrorakiet.
  Rozdział to `ZD_TRAF` z rodzajem `ZD_ROZDZIAL` bez obrażeń. Oba stopnie można zestrzelić.
  Obrona punktowa ma trzy Flaki z zapalnikiem zbliżeniowym i cztery wieże lasera PD.
- 4 wybiera Deimosa. LPM ustala punkt okrętu lub świata. Stożek ±8° od osi dziobu obowiązuje w trzech wymiarach
  do końca serii, zasięg wynosi 18 tys. j. Ładowanie trwa 3 s. PPM lub 4 anuluje je bez przeładowania.
  Pierwsza para rozpoczyna 30 s przeładowania. Następne pary wychodzą co 0,30 s, każda daje odrzut.
  Utrata celu, sektora, mocowania albo zasilania przerywa serię. AI używa wskazania własnych wież.
  `walka/deimos.js` prowadzi osobny stan na każdym Marsie. `migawka.deimos` przenosi tylko zmiany.
  Każdy pocisk ma zdarzenie `mars_deimos` z indeksem wieży −1 i numerem lufy w polu 14 strzału.
  `structuralPenetration` ogranicza kanał w pojedynczym okręcie od miejsca trafienia w płytę. Valkyrie ma
  głębokość 260 j. i promień 4 j., Deimos odpowiednio 620 i 7. Energia pozostała po belkach może trafić w reaktor.
- Testy w `tests/mars*.test.mjs`, `tests/lodFloty.test.mjs`. Scena narzędziowa
  `node scripts/webgpu/gra-zrzuty.mjs --sceny mars --query okretGracza=supercapital-mars --out .tmp/mars`.

## Pancernik, niszczyciel M-07 i fregata M-14 Marsa

- Wpisy `pancernik-mars`, `niszczyciel-mars`, `fregata-mars` w rejestrze (`mars: true`, `wiezeZPodstawy: true`), eksport
  `eksport_gry.py <model>` (reguła `okrety-glb`, § „Eksport okrętów Marsa do gry”). Strona domyślna — brak (neutralni jak
  supercapital); panel „Bitwa testowa” wystawia je po wybranej stronie, przycisk „Flota Marsa” wpisuje skład `SKLAD_MARSA` (supercapital,
  pancernik, 2 × M-07, 3 × M-14) do kolumny „Moja flota” albo „Wróg”.
- Liczby: odpowiednik TN tej klasy × ~1,2 — tarcza 8 600 / 2 600 / 800 (`TARCZE_MODELI`), reaktor 1 100 / 540 / 240 HP
  (`RDZENIE_MODELI`: rdzeń rufy pancernika, przed osłoną reaktora M-07, komora paliwowa M-14), masa 60 / 30 / 12 tys.,
  twardość 0,7 / 0,55 / 0,45, napęd pancernika / niszczyciela / fregaty. Dysze MAIN w barwie ARES z części silników
  (pancernik 6 z bocznymi w gondolach, M-07 3 z osiowym, M-14 2; promień 0,8 × pół przekroju pudła dyszy).
- WIEŻA NA PODSTAWIE: wieniec rodziny Marsa (`WIENIEC_MARSA`, jednostki generatora) = 0,95 × promień podstawy (pół mniejszego
  boku pudła części albo `wieniec` z eksportu) — skala wieży per gniazdo (`gniazda.js`), podstawa zostaje w obrazie. Wieże
  na skosach burt pancernika (22,5°) i „Obrona P / L” M-07 (29°) stoją prostopadle do płyty jak w modelu (`w.osie`, reguła
  `walka-3d`, „ORIENTACJA MOCOWANIA”) i sięgają też w dół za burtę. Uzbrojenie (stanowiska modelu; dolne baterie pancernika
  i M-07 to toczone kołnierze, M-14 — kopia gniazda „Obrony dolnej”):
  - pancernik: Valkyrie × 2 (bateria główna i dziobowa w osi), na skosach burt Flak (P1 / L1), Phobos (P2 / L2), Hydra
    (P3 / L3); pod dnem Phobos × 2, Flak × 2, laser PD × 2;
  - M-07: Valkyrie (bateria główna), laser PD na skosach („Obrona P / L”), Hydra z wyrzutni pionowej („Dwa bloki
    startowe”), Grot (działo osiowe); pod dnem Phobos × 2 i Flak × 2;
  - M-14: Phobos (bateria główna) i laser PD na dachu strzałowym mostka; Hydra z dwóch kaset pionowych, Torpedo Salvo
    Launcher (`torpedo_salvo`) z dwóch wylotów torped w osi dziobu; pod dnem Flak („Obrona dolna”) i Phobos.
- WYRZUTNIE BEZ WIEŻY (`WYRZUTNIE_Z_NAZWY`): część `czesc__bron-marsvls-*` — Hydra, porty wzdłuż osi przód, wylot w górę
  mocowania jak komory Atlasa; `czesc__bron-marstorpedy-*` — torpedy z dwóch portów w poprzek przed czołem tuby, wylot w osi
  dziobu (`tuba`, `wylotLufyT`).
- GROT (M-07, karta `mars_grot`): mechanizm Deimosa (`walka/deimos.js`, `DZIALA_OSIOWE` na model: część, karta, zasięg,
  stożek, lufy, oś, odrzut) — jedna lufa w korycie akceleratora (x 161), stożek ±6°, zasięg 12 tys. j. (2 × karta), ładowanie
  1,6 s, 900 obrażeń, przebicie 320 / 5 j., przeładowanie 14 s, odrzut 4 j./s. Strzela tylko AI (gracz lata Atlasem albo
  supercapitalem); stan `ok.deimos` jak Deimos, obraz `profilDziala('mars_grot')`, dźwięk Deimosa.
- Testy: `tests/marsOkrety.test.mjs`, `tests/dolneBaterie.test.mjs`, `tests/lodFloty.test.mjs`. Strona:
  `node scripts/webgpu/gra-zrzuty.mjs --sceny flotaMarsa --out .tmp/mars-okrety` (panel pod `[` → „Flota Marsa” po stronie wroga,
  każdy okręt z bliska w LOD 0 z góry i od spodu, z daleka w LOD 1 / 2, potem 14 s walki — kod 1, gdy któryś nie strzela);
  `--sceny wiezeMarsa` — pochylone wieże obu burt w spoczynku, z celem z boku i z góry, Bellator dla porównania.

## Superkapitał Marsa „Olimp” (nazwa robocza)

- W GRZE od 2026-12-25 („Trzeba też wymodelować supercapital Marsa (obecny Capital jak aquilla)”, po obejrzeniu modelu „wpinaj”): F2 →
  „Okręt gracza” → Olimp, a jako NPC F2 → „Superkapitał w bitwie testowej” (Olimp albo oba), potem panel `[`. Model jest duży, więc gra
  wczytuje go tylko wtedy (`naZyczenie`). Oba przełączniki są tymczasowe, ocena użytkownika czeka. Dotychczasowy okręt
  (`supercapital-mars`) jest klasą kapitałową. W doku R01 i na kolei ringu Olimp się nie mieści i dostaje odmowę, jak Augusta.
- Generator: `scripts/blender/olimp_mars/` (moduły `ol_*`, linie w `ol_linie.py`), warsztat kształtów z `supercapital_tn`, farby floty
  Marsa. Podgląd `scena.py -- widoki=dziob,gora gwiazdy strugi`, siatki gry `poziom=1|2|3`, porównanie z Augustą `porownanie.py`, plansza
  `plansza.py`, spis broni i próba ognia na wprost `spis.py`. Wyniki: `.tmp/blender/olimp-mars/`.
- 5,3 km długości, jak Augusta. Broń: superlaser, bateria Deimos w obu ramionach dziobu (utrata ramienia odbiera połowę luf), 12
  czterolufowych Valkyrie IV, 42 Valkyrie, 40 Phobosów, 34 Flaki, 50 laserów PD, 30 kaset Hydry, 12 rur torped Kerber. Bez nóg
  i wsporników. Doki w burtach są w grze puste (eskorta to osobne okręty).
- KSZTAŁT (przebudowa 2026-12-28; użytkownik 12-27: „wiezyczki i ich podstawy za bradzo wystaja, za bardzo sie wyrozniaja. sam okret jest chyba
  za maly lub za waski lub jeo ksztalt jest niedopracowany”, po szkicu: „tak, lepiej i koniecznie bez tego prostkata pod laserem”):
  - Proste bloki ze ścięciami, jak na mniejszych okrętach Marsa: niski blok dziobowy, szeroki blok barkowy, talia, rufa. Bez gładkich krzywizn
    i obręczy, bo te dawały cygaro. Szyny i załamania są w `ol_linie.py`.
  - POD LASEREM NIC: w bloku dziobowym lufa wisi wolno między ramionami, trzymana tylko z boków (`uchwyt`), a spód bloku barkowego kończy się
    wcięciem w V. Żadnej stępki, brody ani kołyski. Rury torped są w skośnych policzkach bloku barkowego.
  - WIEŻE W POKŁADZIE: pokład dział jest płaski, więc czterolufowe siedzą w studniach między grubymi taflami (`ol_blotnik.py`) i wystaje sam
    niski klin. Stoją schodkowo, jak grot strzały (`WIEZE4`): każda ma własny tor strzału, więc 12 z 12 bije na wprost bez podnoszenia luf
    (`spis.py`). Cokołów nie dokładać: wieża na skosie potrzebuje pudła, na płaskim pokładzie nie.
  - ODSTĘP: na wspólnym poziomie lufy obracają się na wysokości sąsiadów. Środki wież dzieli co najmniej 367 j., a drobna broń stoi poza kołem
    obrotu luf (269 j.) albo niżej. Wieża ma 0,82 wielkości swojego modelu (`SK4`), większa się nie mieści. Pilnuje tego `sprawdz` w `ol_bron.py`.
  - KOLOR: czterolufowa ma farby kadłuba (`PALETA_WIEZ_OLIMPA`), a drobne wieżyczki biorą drugą paletę materiału wież (`farbaWiez: 'kadlub'`
    w rejestrze modeli, `WIEZYCZKI_W_FARBIE_KADLUBA`). Bryły drobnych są wspólne z flotą Marsa, na innych okrętach zostają w ciemnej stali.
  - Drobna broń stoi rzędami na krawędziach bloków, środek pokładów zostaje gładki.
  - ZNANA USTERKA (2026-12-28): dolny laser PD przy x 1850 (`PD_D` w `ol_bron.py`, w grze `czesc__bron-marspd-007`) stoi na szwie płyt, więc
    `dolneBaterie` nie znajduje blachy w jego osi. Przy następnym eksporcie przesunąć go o kilkanaście j. wzdłuż kadłuba.
- Pierścienie żaru superlasera mają być z góry CIĄGŁE: przecięte prętami wyglądały jak panel lampek. Baszta z mostkiem pochyla się ku
  rufie (`w_tyl`): pionowa wyglądała na przyczepioną.
- EKSPORT: `python scripts/blender/olimp_mars/eksport_gry.py [etap…]`, etapy i skala 1:3 jak u Augusty (reguła `supercapital-tn`), całość
  ~17 min. Okapy i listwy biegną przez cały okręt, więc generator robi je w kawałkach ze szwem (`listwy_w_kawalkach`): cięcie ich nie
  domykało i zostawiało jedną blachę na 4,6 km. Wieża Valkyrie IV: `wieza_gry.py` → `assets/weapons3d/marsValkyrie4[_lod1].glb`.
- SUPERLASER (`walka/superlaser.js`, karta `mars_superlaser`), tylko u Marsa: klawisz 8, celowanie całym okrętem w stożku ±5° (`SUPERLASERY`:
  część z wylotem, oś, cewki). Ładowanie 5 s za 1500 MJ, wiązka 2,6 s, przeładowanie 55 s, zasięg 20 tys. j. Własny stan `ok.superlaser` obok
  baterii Deimos (klawisz 4), `migawka.superlaser` niesie zmiany.
  - Tarcza zatrzymuje wiązkę i traci 1150 co 1/12 s: pełna tarcza superkapitału wytrzymuje jeden strzał. Goły kadłub wiązka WIERCI
    (kapsuła 95 j., 650 j./s przez pierwiastek z twardości okrętu), a przewiercony przepuszcza ją do następnego. Bez hamowania przez
    twardość jeden strzał w burtę dochodził do reaktora i kończył pojedynek superkapitałów w 12. sekundzie.
  - Wylot ma czterokrotną wytrzymałość stanowiska (`PANCERZ_WYLOTU`), inaczej działo milkło po minucie walki. Lufa i cewki dają się rozbić.
  - Pilot NPC celuje w miejsce na osi kadłuba celu, na które patrzy dziób (`_punkt`), i trzyma dziób na nim do końca strzału (`mozg.js`):
    punkt wież leży nawet półtora kilometra od środka celu, poza stożkiem. Nie strzela przez okręt swojej strony ani neutralny (`_wolno`).
  - Obraz (`dziala3D.js`, `superlaser`): żar biegnie po cewkach od komory do wylotu, potem gruba czerwona wiązka; dźwięki
    `scripts/dzwieki-olimp.py`.
- WYLOTY SILNIKÓW: cztery szczeliny i sześć okrągłych dysz naraz, wymiary niesie `wylot` w `plyty.json` (eksport z `E.WYLOTY`). Osłony ciągu
  wstecznego dostają same szczeliny. Strugi ARES jak u całej floty.
- POLE SIŁOWE: baszta (1100 j.) wynosiła środek pudła nad otwarty kanał, a pole liczone z punktu poza kadłubem zapadało się w lej. Środek
  schodzi wtedy w połowę kadłuba (`tarcze/ksztalt.js`); to samo naprawiło pancernik Marsa.
- SIŁA: w pojedynku rozbija Augustę, tracąc połowę tego co ona (ta sama proporcja co okręt Marsa wobec Aquili), choć reaktor ma o jedną
  trzecią mniejszy. Sprawdzenie: `node --test tests/superlaser.test.mjs`, wiersze `olimp-mars` w testach floty i
  `node scripts/webgpu/gra-zrzuty.mjs --sceny olimp --query "okretGracza=olimp-mars&superkapitalBitwy=oba" --out .tmp/olimp/gra`.

## Hexlance (4) i Gungnir (8)

- Ładowanie i wystrzał odtwarza wspólny mikser dział w `src/gra/walka/dzwiekDzial.js`. Korzysta z fazy, jej postępu i numeru strzału z fizyki. Celownik nie uruchamia dźwięku. Uderzenie w tarczę ma osobne zdarzenie, a przyrost liczby uszkodzonych belek i płyt uruchamia dźwięk przebicia lub cięcia.
- W trybie wież 4 wybiera Hexlance, 8 wybiera Gungnira. Klawisze działają też na bloku numerycznym. LPM ustala punkt,
  puszczenie LPM zatwierdza. PPM lub powtórzenie klawisza anuluje wybór i ładowanie bez zużycia strzału.
  `src/gra/walka/superbronie.js` pamięta wskazane miejsce w ramie M celu. Przesunięcie myszy w bok o ≥12 px z przewagą
  poziomu ustawia cięcie poprzeczne. Znak osi wynika z położenia kamery przy zatwierdzeniu. W obu kierunkach gestu
  wiązka biegnie od lewej ku prawej. Kliknięcie i gest pionowy prowadzą ją od dołu do góry w osi Z.
- Rozkaz `superbron(rodzaj, cel, poziom)` trafia do `src/okrety-szkielet/walka/superbronie.js`. Worker sprawdza
  zasilanie, skok, zasięg, przeładowanie i obecność celu. Obie bronie korzystają z jednego emitera na pokładzie.
  `migawka.superbron` przenosi zmiany stanu, w tym końce odcinka, postęp, ostatnie trafienie i czasy przeładowania.
- Hexlance (`hexlance_siege`) ładuje się 1,2 s na punkt okrętu lub świata. Po strzale leci bez naprowadzania,
  dziedziczy prędkość Atlasa i przecina kolejne okręty wszystkich stron wzdłuż 15 tys. j. Przeładowanie trwa 6 s.
  Krok przed `zapiszRame` w `Walka.krok` pozwala liczyć ruch względny jak dla pocisków wież.
- Gungnir (`death_ray`) jest dostępny dla gracza na Atlasie w nowej grze. Flaga `npcOnly` dotyczy starego wyposażenia.
  Ładowanie trwa 4 s, cięcie 1,1 s, przeładowanie 45 s. Zasięg środka wynosi 12 tys. j. Wiązka prowadzi cięcie długości
  720 j. przez jeden wskazany okręt. Ruch celu przesuwa środek. `odcinekCiecia` wyznacza też końce strzałki HUD.
- HOLOGRAM CELU (reguła `interfejs-gry`): superbronie celują też w niego. Gungnir tnie wzdłuż linii przeciągniętej po hologramie, także na skos:
  trzeci argument rozkazu to wtedy kierunek [x, y, z] w ramie M celu, jego środek leży w połowie linii, a cięcie ma zwykłe 720 j.
  i obraca się z celem (`odcinekLinii`, stan `kx, ky, kz`). Linia prawie wzdłuż strzału daje cięcie pionowe.
  Liczy się samo przeciągnięcie po ekranie: linię wolno zacząć i skończyć obok okrętu, a cięcie leży na hologramie wzdłuż niej (`kierunekZLinii`
  w `czesciCelu.js`). Kierunek z dwóch punktów kadłuba się nie nadaje, bo większa część linii ucieka w głąb i skos 31° kładł się prawie na płasko.
  Klik obok okrętu nie strzela. Przy działach osiowych Marsa czerwony
  krzyżyk pokazuje na hologramie, gdzie patrzy dziób, a krążek wybrany punkt: zielony, gdy mieści się w stożku i zasięgu.
- Trafienie przepala tarczę przez `Walka.trafTarcze`. Kapsuła odcinka w ramie M przecina całe przęsła szkieletu
  (`odcinekOdcinek`, maska zrywanych belek okrętu) i usuwa płyty ze środkiem w pasie cięcia. Dalszy rozpad oblicza
  zwykły krok fizyki. Po rozdzieleniu szkieletu przez Gungnira nowe części i kadłub dostają przeciwne impulsy
  w środkach masy. Promień pasa wynosi 38 j. dla Hexlance i 55 j. dla Gungnira.
- Sprawdzenie przez `node --test tests/superbronie.test.mjs tests/dziala3D.test.mjs` i
  `node scripts/webgpu/gra-zrzuty.mjs --sceny superbronie --tarcze wl --out .tmp/superbronie`. Stan do odczytu
  w `__gra.walka.superbron()`. Scena wysyła klawisze i ruchy myszy, wyłącza automat dział i sprawdza obie osie oraz przebicie.
