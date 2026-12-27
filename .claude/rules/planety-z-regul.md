---
paths:
  - "src/3d/planetaReguly/**"
  - "src/3d/ziemiaLot/regulyZiemi.js"
  - "src/3d/ziemiaLot/przemysl.js"
  - "src/3d/ziemiaLot/zestawZiemi.js"
  - "src/3d/ziemiaLot/daneZiemi*.js"
  - "src/data/ziemiaPrzemysl.js"
  - "scripts/planety/reguly-podglad.mjs"
  - "scripts/planety/reguly/**"
  - "scripts/planety/ziemia-splyw.mjs"
  - "scripts/planety/ziemia-rzezba.py"
  - "scripts/planety/ziemia-gory.py"
  - "src/game/planeta21/goryPomiaru.js"
  - "dema/planeta-seamless/goryTSL.js"
  - "scripts/webgpu/ziemia-bez-map.mjs"
  - "tests/ziemiaReguly.test.mjs"
  - "src/3d/regolitLot/**"
  - "src/data/merkuryPrzemysl.js"
  - "src/data/lunaBazy.js"
  - "scripts/planety/morza-lawy.py"
  - "scripts/planety/tabele-regolitu.py"
  - "tests/regolitReguly.test.mjs"
  - "src/3d/wenusLot/**"
  - "src/data/wenusPrzemysl.js"
  - "scripts/planety/tabele-wenus.py"
  - "tests/wenusReguly.test.mjs"
  - "tests/chmuryWenusReguly.test.mjs"
  - "src/3d/marsLot/**"
  - "src/data/marsOsady.js"
  - "scripts/planety/tabele-marsa.py"
  - "scripts/planety/mars-rzezba.py"
  - "tests/marsReguly.test.mjs"
  - "tests/chmuryMarsaReguly.test.mjs"
  - "tests/marsPrzesiew.test.mjs"
---

# Planety z reguł zamiast map

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Ziemia w skali lotu: `ziemia-proba`, silnik gruntu: `planeta-seamless`,
> pułapki TSL: `webgpu-tsl`. Pomiary i historia: `docs/nowa-gra/ZIEMIA-bez-map-2026-12-25.md`.

## Decyzja użytkownika (2026-12-25)

- „chcialem pozbyc sie map - tak jak planeta 21 nie miala map - tak miec w grze. mapy na tak duzych planteach zle wygladaja i z ringa widze pikseloze”.
  Barwa, połysk, rzeźba w świetle, chmury i światła nocy powstają z reguł na każdej odległości, od małej tarczy po grunt pod okrętem.
- Barwa z obrazka naciągniętego na kulę jest porażką z definicji: także z mniejszego, skompresowanego, wyostrzonego albo pociętego na kafle. Wolno wczytywać LICZBY
  (wysokości, spływ, położenia miast i kopalń, krótka tabela krain), a generator może wypiekać własne tekstury na karcie.
- Pierwsza jest Ziemia. Innej planety nie przerabiaj przy okazji: jej obraz ma zostać bajt w bajt (`wgsl-planety.mjs --wzor`).

## Jak działa

- ZESTAW planety to `grunt(dir, piksel)` i `noc(wynik)`: punkt kuli i metry gruntu na piksel ekranu → barwa, woda, nachylenie, wysokość, światła. Ten sam zestaw bierze kula
  (`globZRegul.js`, hak `surface` globu gry) i teren silnika pod okrętem (`gruntZOrbity.js`, hak `u.zOrbity`), więc przy zejściu nic się nie podmienia, tylko przybywa skal.
- O szczególe decyduje WYŁĄCZNIE `piksel` (`wchodzi(l, piksel)`), nigdy wysokość kamery. Forma węższa od piksela blednie do swojej średniej, a nie znika i nie migocze.
- Reguły są napisane raz, jako fabryki `(T, D) => …`. `T` to `three/tsl` na karcie albo `tslCpu.mjs` w Node, `D` to dane. Brak działania w wykonawcy dopisz tam, nie obchodź go w regułach.
- WARSTWY: `teren.js` (pomiar, szum, granie, żleby), `formy.js` (koryta, panwie, uskoki, stożki, wydmy, spękania), potem plik planety z paletą, krainami i przemysłem.
- FORMY MUSZĄ MIEĆ NAZWĘ, krawędź i własne nachylenie. Sam szum na płaskim gruncie wygląda jak marmur. Żleby i granie tylko na prawdziwym stoku: na równinie kierunek stoku
  jest przypadkowy i wychodzą gwiazdki albo „odciski palców”. Szum niech tylko wygina ich brzegi.
- Żadnych kwadratowych działek ani siatek na gruncie: z orbity czytają się jak piksele mapy. Regularny wzór tylko tam, gdzie widać, że to budowla (droga, zagon kopalni, pokos).
- Maska wokół rzeki nie może być szersza niż `zasieg` spływu (okno 3 × 3 komórek), inaczej urywa się prostą krawędzią.
- GÓRY biorą kształt z pomiaru, nie ze wzoru: `earth_gory.bin` to poprawka co 2 km w kaflach, które mają rzeźbę (27 MB na karcie), i z niej jest sieć grani i dolin. Żleby (`zleby`) tylko przedłużają
  jej stoki: każda drobniejsza skala bierze kierunek ze stoku razem z poprzednimi. Za silne robią na stokach futro, a sam szum albo `granie` zgnieciony papier. Śnieg idzie z wysokości pomiaru
  i strony zbocza, nie z kształtu żlebów. Ocena zawsze w dwóch widokach: cały kadr i wycinek 1:1 (użytkownik gra w 5120 × 1440).
- Wysokość liczą cztery miejsca i muszą się zgadzać: reguły (`teren.js`), wierzchołek terenu (`goryTSL.js`, `rzezbaTSL.js`) i fizyka (`goryPomiaru.js`, `rzezbaPomiaru.js`). Test `ziemiaReguly`.
- Klasa gruntu (ląd, dno, woda) bierze się z samego pomiaru. Drobny szum dodany do wysokości przy progu robi wyspy i koraliki, których z daleka nie ma.
- Rzeki, drogi i miasta to te same linie z orbity i z gruntu, bo idą z danych, nie z szumu.
- Kula z drogim gruntem rysuje się PO świecie (`Core3D.rysujPoSwiecie`), więc nie płaci za piksele za ringiem i okrętami. W skoku i przy zejściu wraca do passa planet.
  To połowa kosztu przy starcie. Czy działa, mówi `Core3D.cialaPoSwiecie[0].po` w grze: sam czas karty tego nie zdradzi.
- CHMURY KULI (`obloki.js`): krycie z atlasu pogody silnika, więc układ jest ten sam, przez który potem leci okręt. Brzeg i kłęby robi szum w czterech skalach, światło druga próbka ku
  Słońcu, cień na gruncie próbka przesunięta o wysokość chmury. Razem ok. 15 odczytów i 0,03 ms na pełnym ekranie. Nie rozmywaj krycia, żeby ukryć piksele atlasu: ostry próg na sumie krycia
  i szumu daje czytelny brzeg, rozmycie robi placki.
  Atlas jest prawie zero-jedynkowy, więc z wysoka (od 1–6 km na piksel) jego brzeg wygląda jak wycięty z papieru. Wtedy atlas daje rozmytą obwiednię, brzeg robi szum, krycie rzednie ku brzegowi
  i dochodzą cienkie zasłony wokół frontów. Strojenie na procesorze: `reguly-podglad.mjs --chmury <zrzut atlasu>`, obraz zgadza się z kartą.
- KOLEJNOŚĆ: chmury liczą się przed gruntem (`przed` w `wytnijKule`), bo pod pełną chmurą grunt się nie liczy. Ciało zagnieżdżonego `Fn` three buduje PÓŹNIEJ niż JS wokół niego,
  więc wartość przekazana zwykłą zmienną JS trafia do shadera jako zero, bez błędu (tak wyszły granatowe chmury).
- DALEKO: do 12 km na piksel wystarcza filtr pomiaru (mipmapy i pas przejścia w `teren.js`), dalej grunt liczy się w czterech punktach piksela (`zDaleka.js`). Niższy próg kosztuje
  2–3 ms, gdy tarcza zajmuje pół ekranu. Dotyczy podglądu i drogi `wPikselu`: grube kafle (teksel ponad 4 km) liczą się w czterech punktach zawsze, bo tylko raz.
- Jedna tekstura rzeźby służy kuli i terenowi (`p.rzezba.wspolna`, `p.rzezba.tekstura`).

- KAFLE (`kafle.js`, `kafleTSL.js`): reguły liczą się raz na miejsce, w kernelu, do kafli 168 × 168 przyklejonych do kuli (sześcian, drzewo ćwiartek, najwyżej 576 miejsc, 133 MB). Kula i teren pod
  okrętem tylko je czytają. Teren nie liczy reguł w pikselu wcale: najdrobniejsza ich rzecz ma ponad 100 m, a teksel schodzi do 7 m. Pełny ekran kosztuje przez to 1,3 ms zamiast 3,05.
  - W pamięci leży cała droga od ściany do kafla, więc gdy drobnego brakuje, shader sam bierze grubszy. Nowy kafel wchodzi przez ćwierć sekundy.
  - Gdy brakuje miejsca (5120 × 1440 na niektórych wysokościach), grubsze robią się tylko kafle przy bocznych krawędziach. Nie rozmywaj całego kadru.
  - PAMIĘĆ IDZIE ZA ODLEGŁOŚCIĄ (`dopasuj`, `ROZMIARY`): 2, 23, 67 albo 133 MB. Rośnie od razu, maleje 2,5 s po odlocie. Do zera nie schodzi, bo tarcza planety na niebie też czyta kafle.
    Po zmianie rozmiaru kafle liczą się od nowa, od najgrubszych, więc dziury nie widać. Zmiana rozmiaru tekstury pisanej w kernelu wymaga `setSize` i `needsUpdate` razem.
  - Kamerę podaje co klatkę właściciel kuli (`widok`), razem z wysokością gruntu pod nią. Nowa wielkość, którą ma znać piksel, musi zmieścić się w ośmiu bajtach atlasów.
  - Cień gór leży w kanale wody (poniżej 128 cień, powyżej woda) i liczy się od nowa, gdy Słońce przesunie się o 0,4°. Reguły oddają go osobno od barwy (`cien`), bo przy gruncie rzuca go sam teren.
- POGODA (`pogoda.js`): fronty, niże i pasy chmur planety z krótkiej tabeli (`POGODY`). Wchodzi do pogody silnika (`mapaPogody`), więc z orbity i w locie stoi to samo. Losowe skupiska
  silnika rozsypują chmury równo po całej kuli i z daleka wyglądają jak okruchy.
- CHMURY Z BLISKA rysuje silnik Planety 21, a planeta ustawia je w profilu (`profil.chmury`, `swiatloMas.js` obok silnika; bez tych pól kod shadera się nie zmienia):
  - `rzezba`: wielkie masy widziane z góry dostają zamiast równej bieli rysunek z tego samego pola kłębów co kula (`poleKlebow`).
  - `noc`: szary księżyc zamiast granatu Planety 21 i łuna miast. Kształt nocnej chmury bierze się z wysokości W CHMURZE, od jej własnej podstawy: wierzchołki szare, doliny i spód ciepłe.
    Wspólna podstawa psuje to po cichu, bo ławica wisi 2 km wyżej niż kłęby i cała wychodzi „wierzchołkiem”.
  - Łunę podaje hak `u.luna(kierunek)` 0…1. Na Ziemi to mała mapa z tabeli metropolii (`poleLuny`), nie obraz.
- ŚREDNIA, NIE PRÓG ZE ŚREDNIEJ: gdy wzór ma próg („co któryś kwartał świeci”), a jego elementy giną w pikselu, podstaw prawdziwą średnią wyniku. Próg policzony ze średniego losu gasił
  całe miasta i dawał skoki przy zejściu. Sprawdzian: średnia jasność miejsca przy pikselu 60 m, 400 m i 2,5 km.

## Co się zmieniło dla innych planet

Od `5aebfc5e`. Zestaw planety zostaje ten sam (`grunt(dir, piksel)`, `noc(wynik)`, dane), nowe rzeczy są w nim nieobowiązkowe.

1. Kafle dostaje każda planeta z `materialZRegul`. Właściciel kuli musi zrobić trzy rzeczy, wzór w `ziemiaLot.js`: dopisać krok `Core3D.addFxStep` z `kaflePlanety(id).krok` i `warm`,
   co klatkę wołać `widok(…)`, a po wczytaniu danych ustawić `stan.dane = true`. Bez tego kula jest czarna. `materialZRegul(id, uniforms, { wPikselu: true })` daje dawny sposób, do porównań.
2. Pełną pamięć kafli (133 MB) ma tylko planeta, przy której jest okręt, reszta 2–67 MB zależnie od odległości. Dzieje się to samo, o ile `widok` i `krok` idą co klatkę także z daleka.
   Liczby planety (na Ziemi ok. 170 MB: rzeźba, spływ, góry) zostają na karcie cały czas, bo z nich powstają kafle.
3. `t.cien` oddaje cień bez `ileCienia`. Reguły zwracają go w polu `cien` i nie mnożą nim barwy. Planeta bez tego pola działa jak dotąd.
4. `obloki` dostaje `dryf` jako funkcję (punkt cofnięty o wiatr) i `pogoda(dir)`. Planeta z chmurami potrzebuje wpisu w `POGODY` i nazwy w `profil.chmuryGlobu.pogoda`.
5. `dwuliniowo` w `daneRegul.js` czyta tabelę bez próbnika. Małe siatki rób z `filtr: false`.
6. `reguly-podglad.mjs`: kadr przyjmuje na końcu miejsce Słońca (`…:fov:lon:lat`), więc da się oglądać noc.

## Merkury i Luna (domyślnie z generatora, dawna mapa pod F2)

- Stan, pliki i pułapki: `docs/nowa-gra/MERKURY-LUNA-bez-map-2026-12-26.md`.
- Kopalnie Merkurego i doki Luny pozostają namalowane na gruncie. Nie mają osobnych brył.
- Zmiana `SWIATLO_SLONCA.przyCiele` przy wejściu nad ciało bez powietrza dotyczy światła okrętu. W cieniu R01 przy Ziemi używaj elewacji orbitalnej, inaczej zejście na Merkurego wywoła kosztowną rasteryzację odległego portu (reguła `stocznia-ringu`).
- Zapisana dawna preferencja `sc_planet_maps` nie może usuwać z `PLANET_MAPS` pozycji z polem `reguly`. Pierwszeństwo ma wybór w F2.
- Kratery i fale z orbity są TE SAME co w terenie pod okrętem: `bezPowietrza.js` czyta tę samą kostkę szumu co `regolit.js` i `regolitTSL.js`. Zmiana wzoru albo tabeli `regolit.kratery` dotyczy wszystkich trzech (test `regolitReguly`).
- Trasy i obiekty planety bierz z `siecObiektow.js`: droga jest krzywą liczoną w punkcie, `pokrycie` daje dokładną średnią z piksela. Ziemia ma na razie własny `przemysl.js`.
- Obiekty nakładają się według numeru (wyższy na wierzchu), więc kolejność w tabeli to kolejność rysowania.
- Wzór dla następnej planety: `regolitLot.js` (właściciel kuli), `zestawRegolitu.js` (`pelny` — duże liczby tylko przy ciele, przy którym jest gracz). Koszt kernela przed resztą: `node scripts/webgpu/reguly-lawka.mjs`.
- PRZEWYŻSZENIE rzeźby w świetle jest stałe między 85 a 800 m na piksel (140–1200 km), inaczej ten sam grunt zmienia charakter przy zejściu. Łagodne pofałdowanie dostaje go mniej niż ściany
  kraterów (`SPOKOJ`), a cień rzucany liczy się zawsze z prawdziwej wysokości. Sprawdzian: to samo miejsce z 600, 400, 250 i 140 km obok siebie.
- PROMIENIE kraterów to miękkie pole siły pomnożone przez włókna i kępy, dokładane do poświaty (`1 − (1 − a)(1 − b)`). `max` i obcięcie dają białe kreski z ostrym końcem.
- MAPA UKŁADU (M) rysuje planety z reguł z tych samych kafli (`trzymajKafle` w `src/gra/mapa/scena.js`, `stan.ekran` i `widok(…, true)` w `kafleTSL.js`). Planeta z reguł nie ma tekstury dnia,
  więc każdy ekran, który bierze `uniforms.dayTexture`, pokaże czarną kulę: idź tą samą drogą.
- Teren może wziąć z kafla także pochylenie i cień (`surowa`, `cien` w `czytaj`), nie tylko barwę. Dla Merkurego i Luny to dwa–trzy razy tańszy grunt ze 140–3 km.

## Wenus

- F2 „Wenus” (`wenusObraz`) wybiera niezależnie od `chmuryWenus` generator (domyślny) lub mapę. Wygląd generatora zaakceptowany. Dawna wersja jest do porównań do czasu przejścia pozostałych planet na reguły.
- `src/3d/wenusLot/`, wspólne kafle `regolitLot`, pomiar `venus_lot.bin` oraz położenia z `wenusPrzemysl.js`. Na globie, w powietrzu i na ekranie M ten sam wypiek pasm z karty. Łuna fabryk jest nieruchoma w osiach gruntu. Przy pełnej pokrywie daleki grunt można pominąć po zmniejszeniu pamięci kafli.
- Wenus używa skrótu do kafla zadanego poziomu (`dane.indeksKafli`). Po zmianie drzewa indeks powstaje z zajętych miejsc. Nigdy nie odczytuj samego numeru bez sprawdzenia klucza. Przy braku lub kolizji działa pełne drzewo, z tym samym przejściem między poziomami.
- Grunt generatora pod pokrywą wyklucza puste narożniki szumu przed liczeniem kraterów i kopuł. `kandydaciKraterow` i shader `krateryOktawy` mają wspólny adres (kroki 13, 19, 23), próg i kolejność bitów. Po zmianie wzoru sprawdź `tests/wenusReguly.test.mjs`.
- W wariancie z prześwitami zostaw zwykłą siatkę globu. Materiał Wenus pomija wycinanie fragmentów na potrzeby gryzu Ziemi (`bezGryzu`). Przy kontroli wydajności uwzględnij całą tarczę również po poszerzeniu okna do 5120 oraz ujęcia 250–600 km z prześwitami.
- Przejście przez chmury, prześwity i grunt sprawdzaj osobno. Sam widok pełnej pokrywy z orbity nie sprawdza gruntu. Opis i wyniki w `docs/nowa-gra/WENUS-bez-map-2026-12-26.md`.

## Mars

- F2 „Mars” (`marsObraz`) wybiera domyślny generator albo dawny zestaw `marsLot`. Wygląd przyjęty. Przełącznik zostaje do porównań przed końcowym usunięciem map. W obu wersjach porównuj ten sam profil nieba i te same ustawienia chmur.
- `src/3d/marsLot/` korzysta ze wspólnej pamięci kafli i indeksu Wenus. Glob, teren i M mają jedną barwę, wodę i światła. Teren z bliska czyta kafel w wierzchołku (`czytajWierzcholek`), a wodę przestrzenną, pogodę, małe kratery i rośliny wciąż daje scena Planety 21. `zestaw.maxPoziom` ogranicza na Marsie poziom kafli do 10, wspólnie dla drzewa na CPU i odczytu w materiale. Po zmianie rozmiarów atlasu sprawdź mnożnik rzędu w `tests/kafleKuliKarta.test.mjs`.
- MOLA, szorstkość i poziomy 127 jezior dają głębokość, linie brzegowe i wilgotność. `mars-rzezba.py --sprawdz` sprawdza lustra i współczynniki krzywej względem pliku gry. `tabele-marsa.py --sprawdz` sprawdza położenia 46 osad z MOLA. Wypiek chmur na karcie w `planetaReguly/wypiekChmur.js` obsługuje Marsa i Wenus. Po jego zmianie sprawdź oba ciała.
- Kratery Marsa w `dema/planeta-seamless/krateryTSL.js` odrzucają nieosiągalne progi przed pętlą. Kostka z szumu podaje kandydatów dla czterech przedziałów. Ostateczny próg nadal pochodzi z szumu. Po zmianie sprawdź `tests/marsPrzesiew.test.mjs`. Odczyt lamp w wierzchołku terenu znika powyżej cosinusa 0,26, z zapasem na interpolację do granicy dnia 0,18. Zmieniając siatkę lub granicę dnia sprawdź zapas.
- Dla zrzutów z góry przytrzymaj okręt w lokalnym układzie planety. Powyżej granicy lotu lokalnego kąt 0° oznacza inny kierunek. Zmieniaj odległość kamery, sprawdzaj wysokość oka nad gruntem i położenie względem planety. Do sześciu wysokości dodaj 190 km, gdzie glob przechodzi w teren. Wyniki w `docs/nowa-gra/MARS-bez-map-2026-12-27.md`.

## Co musi podać następna planeta

1. Drobny pomiar wysokości 8192 × 4096 w formacie `rzezbaPomiaru.js` (wzory w `scripts/planety/ziemia-rzezba.py` i `scripts/planety/mars-rzezba.py`).
   Do gór opcjonalnie pełny pomiar źródła w kaflach (wzór: `scripts/planety/ziemia-gory.py`, 30 s).
2. Siatkę cech co najmniej 2048 × 1024: szorstkość, lód, to, co ma być widać (na Ziemi także głębokość mórz).
3. Spływ, jeśli były rzeki: `scripts/planety/ziemia-splyw.mjs` liczy go z pomiaru (kierunek D8, przepływ, panwie bez odpływu).
4. Krótką tabelę krain (`PROWINCJE`: miejsce, promień, udział puszczy, pustyni, laterytu) i tabelę obiektów (miasta, kopalnie, rurociągi).
5. Paletę w sRGB i kolejność nakładania: podłoże → pokrywa → formy → śnieg i lód → przemysł → woda.
6. Zestaw na kartę jak `zestawZiemi.js`: puste tekstury przy budowie shadera, dane z workera przez `wczytaj`, potem wpis w `ZESTAWY` (`globZRegul.js`) i w `PLANET_MAPS` z polem `reguly`.
7. Profil terenu: amplitudy szumu bez skal, które ma pomiar, i pogoda silnika bez `chmuryGlobu`.

## Pułapki

- WGSL odrzuca `smoothstep` z krawędziami malejącymi. Wykonawca w Node rzuca wtedy wyjątek, więc najpierw uruchom podgląd.
- `select` z liczb 0 i 1 three zamienia na gałąź `if`. W szumie użyj `step`: sto takich gałęzi wydłuża kompilację.
- Kod powtarzany dla sąsiednich komórek idzie przez `sasiedzi` (pętla), a nie przez kopie w JS.
- Tekstura bez filtra i czytana przez `textureLoad` nie zajmuje próbnika. Karta ma ich 16 na etap, a grunt w grze dokłada swoje.
- Plik dodany do `public/` po starcie serwera Vite oddaje stronę zamiast danych: najpierw plik, potem serwer.

## Sprawdzenie

- Podgląd bez przeglądarki, 1–8 s na kadr: `node scripts/planety/reguly-podglad.mjs --kadry ring,himalaje,europa,nocUSA [--skala 0.999]` (z `--skala` środek kadru 2560 × 1440 piksel w piksel).
- Migotanie z daleka: ten sam kadr w 4 razy większej rozdzielczości, uśredniony, ma się zgadzać ze zwykłym.
- `node --test tests/kafleKuli.test.mjs tests/kafleKuliKarta.test.mjs`: w każdym punkcie kadru leży kafel dość drobny, pamięć nie przepełnia się w locie; odlot, inna planeta i powrót.
- `node --test tests/ziemiaReguly.test.mjs`: barwy krain, ta sama jasność przy pikselu 240 m, 2 km i 12 km, zero map w shaderze, limity próbników.
- Karta: `node scripts/webgpu/ziemia-bez-map.mjs --kadry ring,limb,himalaje,noc` (obraz i mediana czasu obok wersji z mapą), gra: `uklad-gra.mjs --sceny start --f2 ziemiaObraz=generator`.
