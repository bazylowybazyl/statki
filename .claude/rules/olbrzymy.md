---
paths:
  - "src/game/olbrzymy/**"
  - "src/3d/olbrzymy/**"
  - "src/gra/planeta21/obrazOlbrzyma.js"
  - "scripts/webgpu/olbrzym-gra.mjs"
  - "tests/olbrzymy.test.mjs"
---

# Gazowe olbrzymy: lot z orbity w głąb chmur, bez gruntu

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Mapa kuli i ruch pasów: `planety`; lot i panel: `naped-gry`;
> układ ciał i wymiana planet w locie: `duzy-uklad`. Pomiary i historia: `docs/nowa-gra/JOWISZ-2026-12-23.md`.

## Nowy olbrzym krok po kroku

Nie trzeba czytać silnika. Wystarczą cztery wpisy i jeden plik. Saturn, Uran i Neptun mają je już wszystkie, z profilami startowymi:
sesja planety zmienia `profile/<planeta>.js` i miejsce startu w `PLANETY_LOTU`.

1. `CIALA_LOTU` (`src/game/planeta21/uklad.js`): `{ R, g, szczyt: -DNO_GAZU, gaz: true }`. `R` w metrach jest tą samą liczbą co
   w `CIALA_DUZE` (test ją porównuje) i oznacza poziom 1 bara. Pod nim wysokości są ujemne.
2. `CIALA_DUZE` (`src/gra/duzyUklad.js`): do wiersza planety dopisz `atm: ORBITA`. Bez tego TRAVEL TO kończy się setki kilometrów
   nad strefą lotu.
3. `POWIETRZE_CIAL` (`src/game/planeta21/powietrzeCial.js`): tabela `[z, T, p]` z ujemnymi `z`, 1 bar przy `z = 0`, kres 200 000 m.
   Z niej lot bierze opór i nośność, a panel bary i temperaturę.
4. `PRZEPLYWY` (`src/3d/olbrzymy/przeplywy.js`): `{ model, barwa }`, czyli `GasGiantModel` planety i wynik
   `createGasGiantFlowDayColor(model)`. Planeta z nieruchomą mapą nie potrzebuje wiersza. Lodowe olbrzymy dzielą graf kuli z danymi
   na obiekt, a obliczenia obiektu nie mają, więc funkcja `lodowy` składa im własny model z tych samych danych i dokłada `pietro`
   i `nasycenie` z grafu. `chmury: true` włącza mapę krycia wysokich chmur.
5. `src/game/olbrzymy/profile/<planeta>.js`: profil chmur, opis niżej. Wzory: `jowisz.js` i lodowy `proba.js`.
6. `PLANETY_LOTU` (`src/gra/planeta21/planetyLotu.js`): skopiuj wiersz Jowisza. `start` jest miejscem na mapie
   [długość od środka mapy, szerokość], `slonce` wysokością Słońca nad nim (mapa sama obraca się do Słońca), `globus` wysokościami
   przejścia w kulę [m].

## Profil chmur

Pełny opis pól jest na początku `src/game/olbrzymy/profil.js`. Kilometry od 1 bara, barwy liniowe, brakujące pola mają wartości
domyślne, a literówka w nazwie rzuca błąd przy ładowaniu.

- `pokrywa` to chmury widoczne z orbity. Barwę i miejsce plam mają z mapy, nie z profilu. Profil mówi, jak jasność mapy przekłada się na
  wysokość: `jasnosc: [ciemna, jasna]` to luminancje, między którymi wierzch rośnie z `wierzch[0]` do `wierzch[1]`. Zmierz je na swojej
  mapie (kwantyle luminancji liniowej pasów i stref). Różnica tych wysokości to uskok widoczny na granicy pasa.
- `grubosc[0]` ogranicza doliny kłębów (najwyżej 0,7 grubości), więc cienka pokrywa ma z natury płytszą rzeźbę.
- `krycie: [bez chmur, pełne, falowanie]` to luminancje, przy których pokrywa się otwiera. Ustaw poniżej ciemnych pasów, inaczej
  powstaje sito dziur. Przez dziurę widać niższe piętro, dlatego `zMapy` niższego piętra trzymaj powyżej 0,5: z orbity ma tam być
  barwa mapy. Ciemne równoległe kreski na skraju prześwitu to pokrywa cieńsza niż krok promienia (3 km w pionie):
  podnieś `grubosc[0]` do 8 i ustaw `rzednie: 1`, które rozrzedza cienkie miejsca i zmiękcza brzeg (Uran). Domyślne 0 zostawia ostry brzeg.
- `pietra` to najwyżej dwa niższe piętra, od wyższego. `krycie: 0` wyłącza piętro i jego koszt.
- `wysokie` to osobne chmury z mapy krycia planety, które rzucają cień na pokrywę. `klebiaste: 0` (Neptun) to płyta stałej grubości,
  w której włókna i prześwity są w gęstości (`rzadkieChmury`): cieniejąca warstwa gubiła się między krokami i na horyzoncie stały
  prążki, a śladowe krycie pod płaskim kątem dawało szybę z ostrym brzegiem. `klebiaste: 1` (Uran) to kłęby cieniejące razem z kryciem,
  wtedy warstwa ma mieć co najmniej 8 km. Bez włókien z grafu kuli płyta rozmywa się w smugi. `krycie: 0` wyłącza piętro i jego koszt,
  a powyżej 1 barwi cień na pokrywie na fioletowo.
- Zmarszczki na pokrywie przy jasnej plamie znaczą, że zakres `jasnosc` jest za wąski: ziarno mapy zamienia się wtedy w wysokość.
  Rozszerz zakres albo zmniejsz różnicę `wierzch` (Uran: 0,30–0,72 i 8 km zamiast 0,32–0,48 i 13 km).
- `wiry.otwarcie` (0–1) i `wiry.prog`: w dużym wirze pokrywa rozstępuje się tam, gdzie mapa jest ciemniejsza od `prog`, i widać niższe piętro
  (Wielka Ciemna Plama). Z orbity dziura ma mieć barwę mapy, więc piętro pod nią bierze z niej większość barwy (`zMapy` 0,6) i ma
  pełne krycie (`krycie` ponad 1), inaczej przez jego prześwity świeci następne.
- `gaz` decyduje o widoczności: rozpraszanie na kilometr przy 1 barze, gęstnieje e razy na każde `skala` km w dół. `pochlanianie`
  daje barwę głębi (metan zjada czerwień).
- `swiatlo.wglab` to kilometry, na których światło pod pokrywą słabnie e razy, osobno dla czerwieni, zieleni i błękitu.
- Pola `wieze`, `pioruny` i `glebokosc` są już w formacie, ale silnik jeszcze ich nie czyta (etap 2 Jowisza).

Profil stroi się na żywo bez zmiany shadera: `__gra.wnetrze.obraz.scena.ustawProfil({...})` na lekkiej stronie narzędzia.

- Rzeźba, której nie da się wyczytać z jasności mapy (sześciokąt i oko cyklonu Saturna), to pole `rzezba` wiersza w `PRZEPLYWY`: kilometry
  dodane w wypieku okna tej jednej planety (wzór `biegunSaturna.js`, z lustrem na procesorze). Wspólny marsz się nie zmienia.
- Głębia nie może być pusta: kolejne piętro ma leżeć 60–90 km pod poprzednim, a gaz być przejrzysty na setki kilometrów
  (`rozpraszanie` ok. 0,0002), wtedy z każdej przerwy widać strop i następne morze chmur.

## Jak to działa

- JEDEN GRAF: marsz chmur, cień i mgła na okrętach są wspólne dla wszystkich olbrzymów, a planeta to liczby w uniformach
  (`uniformyProfilu`). Pilnuje tego test. Różnica między planetami = nowe pole profilu w `POLA` i `DOMYSLNE`, nigdy warunek na nazwę
  ani stała w grafie. `R` też jest uniformem. Osobny na planetę jest tylko mały wypiek okna, bo woła przepływ tej planety.
- ZEGAR PASÓW jest jeden. Okno czyta te same tablice pasów i wirów oraz te same uniformy co materiał kuli, więc chmury płyną
  dokładnie tak jak mapa. Tempo malejące z wysokością kamery (`AtmosferaZTempem` w `src/3d/tempoPasow.js`, wzór: Uran) siedzi już
  w tym zegarze i okno dostaje je bez dodatkowego kodu. Nie licz przesunięcia pasów drugi raz.
- OŚ OBROTU (`src/game/olbrzymy/doba.js`): `ladowanie.bazaMapy` to osie mapy w scenie. Oś bierze się z pierścieni albo z
  `osiePlanet.js`, a faza doby z pola `slonce`. Kula, scena, wiatr i miejsce startu czytają tę jedną macierz, więc nie licz długości
  z `geografia` (to układ fizyki). Punkt mapy → scena: `kierunekMapy`, → układ fizyki: `mapaNaGeografie`. Pion lotu to promień planety
  i osi nie potrzebuje.
- PIERŚCIENIE rysują się w passie gry, po chmurach. Ich materiał mnoży się przez `przezChmury()` (`zaslona.js`), czyli przepuszczalność
  ostatniego marszu w pikselu. Tak samo powłoki atmosfer planet (`atmosferaPlanet.tsl.js`). Każda inna daleka rzecz z tego passa, którą mają zasłaniać chmury, musi zrobić to samo. Cień pierścieni
  na chmurach wchodzi w barwę okna przy wypiekaniu.
- JEDNA SCENA na wszystkie olbrzymy: `zwolnij(id)` działa tylko dla czynnej planety. Rozgrzewka zwalnia planety bez danych i bez
  tego warunku gasiła tę, nad którą leci gracz.
- PYŁ KOSMICZNY gaśnie między 120 a 75 km nad 1 barem (`pylNadOlbrzymem`).
- OKNO (`okno.js`): dwa kwadraty 1024 × 1024 pod kamerą, bliski ±300 km i daleki po horyzont. Trzymają barwę, wysokość wierzchu,
  pokrycie i cień. Wypiekają się po ruchu kamery, po chwili i po wczytaniu mapy. Cień bliskiego czyta też dalekie, więc bliskie liczy
  się zawsze po dalekim.
- MARSZ (`marsz.js`): w pustce promień skacze według odległości do najbliższego piętra. Gdy przestrzeli powierzchnię, cofa się na nią
  kilkoma próbami i dalej idzie równym krokiem. Bez tego na chmurach widać poziomice. Liczy się w 35–50% boku ekranu (regulator `plynnosc.js`),
  a promień mijający chmurę o mniej niż piksel dostaje część jej barwy, bo inaczej horyzont idzie schodkami. Miejsce bez krycia musi
  oddawać odległość większą niż sama wysokość piętra (`pietra()`: do 8 km więcej), inaczej puste powietrze na wysokości piętra dostaje
  barwę chmury i przy horyzoncie rysują się poziomice.
- PROMIEŃ BEZ KROKÓW kończy się w barwie dalekich chmur albo gazu, nigdy na gwiazdach. Ślizgający się po spodzie albo wierzchu
  piętra dostaje barwę chmury, bo gaz obok jest dużo jaśniejszy i rysował na stropie i bliskim horyzoncie jasne linie. Mgła na okrętach tego nie robi: zero
  przepuszczalności wycina z kadłuba wszystko poniżej linii horyzontu.
- JASNOŚĆ dobieraj parą zdjęć ze sceną i samą kulą (`--para`) przy niskim Słońcu, w południe i prosto z góry. Te trzy przypadki różnią
  się tym, ile szczelin widać, i dobranie tylko jednego prześwietla pozostałe.
- PRZEJŚCIE W KULĘ: scena rozpływa się w kuli między wysokościami `globus` (Jowisz 1800–3600 km, Neptun 300–700, bo jego kula ma własne włókna). Niżej sama mapa jest już rozmyta. Włókna i kłęby drobniejsze od mapy dochodzą dopiero przy
  zejściu, bo na wysokości przejścia obraz ma być tym samym rysunkiem co kula.
- OKRĘTY W CHMURACH (`okretyWGazie.js`): barwa i przepuszczalność przed kadłubem pochodzą z małej objętości 320 × 128 × 32 liczonej
  tym samym marszem. Materiały okrętów powstają raz na grę, więc scena gazu musi powstać przed pierwszą planetą z powietrzem
  (`przygotujGaz` w `modul.js`).
- CIAŁO BEZ GRUNTU: próbnik terenu oddaje dno 10 000 km niżej (`podGazem` w `teren.js`), więc lądowanie, wrak, pociski i kamera nie mają
  osobnych warunków. Nowy kod pyta `bezGruntu(k)`, a w rdzeniu `pole.gaz`, nie o nazwę planety.
- Olbrzymy z lotem są tylko w układzie dużych planet. Przy dawnych orbitach Jowisz stałby półtora promienia od Słońca.

## Czego silnik jeszcze nie ma

- Bryły wirów, wieże burz, pioruny, zorza, ostrzeżenia i uszkodzenia kadłuba w głębi (etap 2 Jowisza).
- Zaćmień na chmurach: kadłub i kula liczą cień innych ciał, scena chmur nie. Sąsiednie planety już się nie zaćmiewają
  (`src/gra/swiatlo/zasiegCienia.js`), zostają cienie własnych księżyców.
- Detalu z grafu kuli Urana: jego szum 3D dochodzi tylko na kuli. Włókna Neptuna są wspólne: `wloknaLodowe.tsl.js` czyta graf kuli i okno
  (pole `wlokna` w `PRZEPLYWY`), więc po wlocie każde włókno zostaje na swoim miejscu.

## Sprawdzenie

- `node --test tests/olbrzymy.test.mjs tests/wymianaPlanety.test.mjs tests/duzyUklad.test.mjs tests/powietrzeCial.test.mjs`
- `node scripts/webgpu/olbrzym-gra.mjs --szybko [--kadry …] [--profil proba] [--para] [--pomiar]`: lekka strona z tym samym obrazem.
  `--para` zapisuje obok samą kulę, do porównania barwy i miejsca plam. Bez `--szybko` działa prawdziwa gra (`--lot`, `--podroz`).
