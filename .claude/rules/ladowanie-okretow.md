---
paths:
  - "src/okrety-szkielet/klapy.js"
  - "src/okrety-szkielet/ciagWsteczny.js"
  - "src/3d/okretySzkielet/klapy3D.js"
  - "src/3d/okretySzkielet/rewers3D.js"
  - "src/3d/okretySzkielet/brylyMechanizacji.js"
  - "src/3d/okretySzkielet/ogienWejscia/**"
  - "src/3d/okretySzkielet/oplyw3D.js"
  - "src/gra/planeta21/ogienF2.js"
  - "src/gra/planeta21/przyrzady.js"
  - "src/gra/planeta21/wskazniki.js"
  - "tests/klapyPancerza.test.mjs"
  - "tests/ogienWejscia.test.mjs"
  - "scripts/webgpu/mechanizacja-gry.mjs"
---

# Lądowanie okrętów: klapy i panele, ciąg wsteczny, ogień i powietrze, przyrządy lotu

> Reguła obszaru. Model lotu nad planetą, żar i przyziemienie: `naped-gry`. Dysze i strugi: `silniki`. Płyty i ich shader: `gra-3d`.
> Wzór użytkownika (2026-12-23): lądowanie Anakina na Coruscant w „Zemście Sithów” — wielki okręt hamuje wszystkim, co ma.

## Decyzje użytkownika (2026-12-23 i 24)

- „usuniemy skrzydła (były w Atlasie), dodamy dużo otwierających się klap”. Skrzydeł nie ma w żadnym okręcie.
- „kilka paneli niech się podnosi, ale flapy osobno — specjalne do hamowania” (24.12; zastępuje „większość pancerza” z 23.12): unosi się
  tylko kilka par prawdziwych płyt, a hamują osobne, dorobione klapy.
- „do silników ciąg wsteczny, zamykające się silniki”.
- „znacznik wysokości i pochylenia względem terenu taki, jak mają samoloty”.
- „statek się ciągle pali atmosferycznie przy powierzchni — do poprawy” (bramka żaru: `naped-gry`).

## Klapy (`klapy.js`, czysty moduł)

- `klapyModelu(d)` liczy układ z trójkątów modelu, raz na model (0,2–0,6 s, przy ładowaniu); nowy okręt dostaje klapy bez danych. Zwraca
  `panele`, `hamulce` i `klapy` (jedne i drugie, z tymi samymi polami — z tej listy biorą ogień, iskry i smugi).
- PANELE: najwyżej 4 pary dużych, prawdziwych płyt na grzbiecie i bokach oraz 2 pary na spodzie, rozsunięte wzdłuż kadłuba. Zawias leży
  w poprzek lotu przy przedniej krawędzi; detale na płycie jadą z nią (`z`). Panelem nie jest płyta zasłonięta, czołowa, gruba, nosząca
  wieżę lub dyszę, z listy `STOI` ani bez drogi do otwarcia.
- HAMULCE: 80–90 osobnych klap (jacht 70, bo grzbiet ma ze szkła) w trzech rozmiarach (0,043 / 0,033 / 0,024 długości okrętu), w rzędach na grzbiecie, spodzie i burtach,
  zawsze parami obu burt. Miejsce znajduje mapa wysokości kadłuba z czterech stron: poszycie ma być równe, wolne od wież, dysz, napisów,
  szyb, dzwonów silników (`BEZ_HAMULCA`) i paneli, a łuk otwarcia pusty.
- Oś symetrii kadłuba leży w `y = −com.y`, nie w zerze (układ płyt zaczyna się w środku masy); lustro burt licz względem niej.
- OBRAZ (`klapy3D.js`, `brylyMechanizacji.js`): panele obraca shader płyt (`partia.js: _pozycja`, pula `zawiasyPlyt`, uniform `klapy` =
  [otwarcie, otwarcie spodu]), tylko w grze; hamulce to dwie siatki instancji (płyta ze szczelinami i wnęka) w barwie
  widocznej blachy pod nimi (`barwyPoszycia`). Barwy zapamiętuje `barwyModelu`, zanim `poWczytaniu` odda dane obrazu: klapy okrętu wybranego w F2 powstają dopiero w locie (test `klapyPoWymianie`).
  Zamknięty hamulec siedzi pod poszyciem i się nie rysuje; przez pierwsze 20% otwarcia wysuwa się z wnęką, potem się wychyla. Oderwana
  płyta zabiera swój hamulec. Żar mają wspólny z kadłubem
  (`ogienWejscia/stygniecie.js` i `zarPoszycia.js`) — najgorętszy jest wolny brzeg. Wzór `otwarcieKlapy` jest w dwóch miejscach, tu i w shaderze.
  Trafienia i zderzenia liczą się z kadłuba zamkniętego.
- Sterowanie: K otwiera i zamyka, S w powietrzu otwiera na czas hamowania. Napór powyżej `naporOd` domyka klapy. Spodnie chowają się poniżej
  240 m prześwitu. W próżni i powyżej 160 km klap nie ma.

## Ciąg wsteczny (`ciagWsteczny.js`)

- `krokRewersu` po `krokLotu` gracza: przy S osłony domykają się w 0,8 s, od 0,72 domknięcia gaz idzie do przodu. W otwiera je w 0,5 s.
  W próżni to sam obraz (hamulec z tabeli lotu znają autopilot i AI). Przy planecie hamują zamknięte silniki: S daje 0,25 hamulca przed
  domknięciem i 0,75 po nim, a poniżej 100 m/s przechodzi w pełny, żeby okręt stanął. Pomiar: 540 m/s → 0 w 2,6 s, 3500 m/s z 30 km w 10,4 s.
- `rewers3D.js`: pierścień i 12 płatków na silnik, tylko u gracza. `krawedzWylotu` znajduje prawdziwą krawędź dzwonu w trójkątach modelu, bo
  punkt żaru leży głęboko w gardzieli. Osłony i wieniec strug rysują się w `DyszeObraz.dodaj` z pozą tej samej płyty co struga.
- Dysza szczelinowa (Mars, `proporcjaWylotow` > 1) ma prostokątną ramę i dwie kolumny po sześć skrzydeł na zawiasach przy dłuższych bokach
  (`SKRZYDLA`, `ramaSzczeliny`, `skrzydloSzczeliny`), a strugi wsteczne wychodzą po trzy na bok. Nie rozciągaj okrągłej osłony w elipsę:
  wystaje poza obudowę i odsłania rogi. Test pilnuje, że domknięta osłona zakrywa szczelinę i mieści się w obudowie.
- Ziarno na granicy cienia (klapy, spód kadłuba) daje filtr PCF three r183 (5 próbek obracanych szumem co piksel), nie materiał klap.
- Migawka: `sterDysz.rewers`, `sterDysz.wstecz`, `atmosfera.rewers`.

## Ogień i powietrze (`src/3d/okretySzkielet/ogienWejscia/`)

- W atmosferze obowiązuje plazma (`ogienF2.js`, `plazmaTSL.js`), a parę przy ziemi rysuje `gazTSL.js`.
  Po zmianie okrętu w F2 `czesciPrzyOkrecie` w `efekty.js` przelicza rozstaw podpór. Klapy i pole plazmy przygotowuje raz na model,
  przy pierwszym locie w atmosferze. Pokazuje je po zakończeniu rozgrzewki i gasi efekty poprzedniego kadłuba.
- WZÓR PLAZMY dał użytkownik (24.12): powrót Starshipa, `youtube.com/watch?v=JX1LTw48ymQ`, 3:20–5:00. Gładki, świecący gaz tylko od strony
  naporu: biały przy blasze i na dziobie, dalej łososiowo-różowy, brzeg ciemny, długie miękkie promienie, pokład czysty. Jasność całości pulsuje, a
  kształt promieni trwa. Bez języków ognia i dymu. Etapy: cienka warstwa od początku, biel i róż przy pełnej jonizacji, krem i pomarańcz niżej.
- WYBÓR UŻYTKOWNIKA (25.12): plazma „Bliżej filmu” (świeci głównie strona naporu, okręt czytelny, ogon różowy), nie „Mocniejsza” (szeroka poświata
  dookoła, pomarańczowy ogon). Charakteru nie zmieniaj, poprawiaj wady.
- Ogień, żar poszycia, iskry i światła biorą się WYŁĄCZNIE z `s.zar`. Nowego warunku ognia nie dokładaj, bramka jest w `aerodynamika.js`.
- KSZTAŁT: `poleOdleglosci.js` liczy raz na model (worker, ok. 0,3 s) odległość od kadłuba z wieżami, drugi kanał od otwartych klap.
  Nowy okręt dostaje ogień bez danych. Marsz przez gaz kończy się na tym polu (komórka = 1/224 długości), nie na buforze głębi, bo w celu
  MSAA nie da się go czytać.
- `gazTSL.js`, dwa kroki na klatkę: kernel idzie kolumnami z prądem i zapisuje ciepło niesione przez gaz, cień za kadłubem, stronę
  naporu i smugę za klapą. Materiał (jedno pudło wzdłuż strumienia) marszem składa białą falę przed dziobem, włókna płomieni, które za
  rufą przechodzą w żar i dym, oraz parę. Kernel nie ma historii, więc pauza, przeskok i zwrot okrętu nie zostawiają śladów.
  Nie zależy też od czasu: liczy się tylko po zmianie kierunku prądu albo klap (`nowyStrumien` w `ogien.js`), a w równym locie stoi.
- KLAPY nie robią fali, tylko smugę ognia za sobą: strona naporu liczy się z samego kadłuba, inaczej ogień zasłaniał okręt. Czubki (pióra
  Aquili, lufy) rozpoznaje `smukly`: w bok od nich nie ma kadłuba, więc zamiast koralika dostają język.
- `plazmaTSL.js`: w pikselach, w których widać kadłub, zostaje połowa gazu (`NA_OKRECIE`), inaczej z rufy okręt ginął w różowej mgle.
  Krok marszu rośnie z numerem kroku: promień idący wzdłuż kadłuba zużywał wszystkie przy blasze i ogon urywał się w kropki.
  Zasięg gazu ma gasnąć płynnie (`brzegGazu`): warunek „czy tu jest gaz” ucięty ostro robi za rufą ząbek z kropkami.
  Koszt ponad dawny ogień przy 2560×1440: 0,5–0,9 ms zwykle, 1,0 ms z bliska. Limit zadania: 1,5 ms.
- ZIARNO MARSZU to szum niebieski (`szumNiebieski.js`, liczony w workerze z polem). IGN układał się w widoczną kratkę kropek.
- Barwa jest barwą nieprzezroczystego płomienia (krycie + kolor), nie dodawaniem światła: nad jasnymi chmurami dodawany ogień robił się biały.
  Tuż przy blasze i nad pokładem gaz jest rzadszy, żeby okręt został czytelny.
- Długości w grafie są w METRACH WZORCA (okręt 1704 m), `zasieg.w` przelicza je na okręt. Gaz w obrazie płynie wolniej niż okręt leci
  (300–2400 m/s), bo przy 5 km/s włókna zlewałyby się w szum.
- `zarPoszycia.js` to człon emisji płyt (`partia.js`, `PartiePlyt.ustawZar`): napór, twarde krawędzie, brzegi podniesionych klap i światło
  ognia na blasze także w dzień. Światła siatki (`grid`) działają na kadłub tylko w cieniu. Rozgrzana blacha dostaje też ciemniejszą farbę
  (`farbaZaru`), bo pełne odbicie dnia robiło z pomarańczu róż i biel. AGENT: co materiał płyt czyta poza gałęzią żaru (normalna, szum),
  licz PRZED nią, inaczej zimny okręt jest cały czarny (test w `ogienWejscia`).
- Nagrzewanie ok. 1 s i stygnięcie ok. 6 s są w `stygniecie.js`, wspólne z klapami hamulcowymi.
- `iskry.js`: iskry z brzegów klap i z blach pod prąd, bez stanu i bez wysyłki, wszystko z zegara.
- PARA (`paraLotu`): cienki stożek przy Ma 1,06 i smugi za klapami, tylko w gęstym powietrzu.

## Ogień spadających części (`ogienWejscia/odpadki.js`, `odpadkiTSL.js`, `ksztaltCzesci.js`)

- Zlecenie użytkownika (25.12): „ogień może trochę udoskonal i zastosuj go w odpadkach […] trochę bardziej w kolorach wybuchu rakiet”. Z planszy
  wybrał barwy „Jak wybuch rakiet”: paleta gazu gry `blackbody`, kremowe jądro, bursztyn, ciemna czerwień, brązowa sadza.
- DANE daje rdzeń (`spadki`, reguła `grunt-i-woda`): ŻAR to gorąca głowa, POŻAR to języki ognia i sadza. Strona nie ma własnego warunku
  „czy się pali”. Wraku nie obejmuje plazma: `efekty.js` gasi ją przy `rozbity`.
- KSZTAŁT liczy się na bieżąco, bo wrak zmienia się co chwilę. Migawka nie mówi, do której części należy węzeł, więc `Skladowe` odtwarza to
  z niezerwanych belek. `kafelCzesci` rzutuje węzły wzdłuż wiatru na kafel 32 × 32: gdzie powietrze wpada na bryłę, gdzie ją opuszcza, krycie, paliwo.
  Liczą się tylko węzły przy widocznej belce albo płycie (`widac`): rzadki szkielet ma też belki samej fizyki i ogień owijał puste miejsca.
- JEDEN RYSUNEK na wszystkie części wszystkich wraków, drugi na iskry. Dwie warstwy na część (za jej środkiem i przed nim) piszą głębię tam,
  gdzie gaz naprawdę świeci: belki zasłaniają ogień za sobą, a płomień z przodu zasłania belki. Tylna ma małe pudło, tylko przy bryle. Dane części to
  `WEKTOROW` wektorów w buforze.
- KOSZT przy 2560×1440: do 1,1 ms, także przy sześciu wrakach z bliska (limit zadania 1,5 ms). Trzyma go budżet pikseli (`budzet`, `najrzadziej`): gdy ogień
  wypełnia ekran, kroki marszu rzedną. Szum czyta się tylko tam, gdzie coś zmienia. Reszta po przerwanym marszu jest zasłonięta (`KONIEC`), inaczej
  prześwitywało niebo i na styku jednej i dwóch warstw był łuk. Światło na kadłuby obok (`moc`) ma być słabe: przy 6 przepalało płyty na biało.
- CIĄGŁOŚĆ: część poznaje się po okręcie i numerze ciała. Po pęknięciu dawny kształt gaśnie obok przez 0,55 s, a kawałki przejmują jego ogień.
  Miejsc jest 24, naraz pali się 18 największych na ekranie. Oderwanych płyt ogień nie obejmuje.
- Pali się z kilku ognisk (co piąty węzeł), nie równo na całym kadłubie: inaczej ogień jest ścianą, a wszystkie części płoną tak samo. `ped` zwęża i
  wydłuża ogień w szybkim locie. Dalej za częścią smuga zapomina jej kształt i robi się miękkim słupem, bo kafel ciągnięty do końca wygląda jak rura.
- Kafel szumu wraca co pół długości części. Każde powtórzenie jest przesunięte w poprzek (`SKOS`), a drobny szum wygięty dużym: bez tego sadza była
  sznurem jednakowych kłębów, a płomień równoległymi pasmami.
- Blacha wraku dostaje żar i światło pożaru tym samym członem co poszycie okrętu (`PartiePlyt.ustawZar`), a kadłuby obok światło z siatki. Pożar ją
  osmala (`ustawOsmalenie`), sadza zostaje do końca życia okrętu. Bez niej biała farba w ogniu robiła się różowa.
- Sprawdzenie: `node --test tests/ogienOdpadkow.test.mjs`; w grze F2 „Próba spadania (nad planetą)”, hak `__gra.spadanie.ogien()`.

## Przyrządy (`przyrzady.js`, `wskazniki.js`)

- Panel u góry kadru od 310 km w dół: taśma prędkości, sztuczny horyzont, taśma wysokości z gruntem podchodzącym od dołu, wznoszenie,
  stan klap i silników. Kanwa rysuje się co klatkę, napisy 10 razy na sekundę. Zielona linia na horyzoncie to nachylenie gruntu pod okrętem
  (nad lądem, poniżej 4,5 km), a podpis podaje kąty względem niego.
- Poniżej 1,1 km prześwitu panel pokazuje też prędkość poziomą, prześwit, stok i stan podpór albo wodę pod stępką.

## Jak sprawdzić

- `node --test tests/klapyPancerza.test.mjs tests/atlasLadowanie.test.mjs tests/atlasAtmosfera3D.test.mjs tests/ogienWejscia.test.mjs`
- `node scripts/webgpu/mechanizacja-gry.mjs --okret supercapital-tn --sceny orbita,klapy,wsteczny,przelot,wejscie,ladowanie --out .tmp/ladowanie/a`
