---
paths:
  - "src/game/cityBuilder/osiedle*.js"
  - "src/game/cityBuilder/drogiOsiedli.js"
  - "src/game/cityBuilder/podlogaBudynku.js"
  - "src/game/cityBuilder/tarasyOsiedla.js"
  - "src/game/cityBuilder/podworka*.js"
  - "src/game/cityBuilder/wjazdyFabryk.js"
  - "src/3d/miasto/trawnik.tsl.js"
  - "dema/budowa-miasta/cokoly3D.js"
  - "tests/cityBuilderDrogi*.test.mjs"
  - "tests/cityBuilderTarasy.test.mjs"
  - "tests/cityBuilderPodworka.test.mjs"
  - "scripts/budowa-podworka-modeli.mjs"
  - "scripts/miasto/plansza-osiedli.mjs"
  - "docs/miasto/DROGI-OSIEDLI.md"
---
# Drogi osiedli: ulice, chodniki, podjazdy i podwórka w środku stref city buildera, domy na zboczu

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Układ, wymiary, rysunki i liczby: `docs/miasto/DROGI-OSIEDLI.md`.

## Decyzje użytkownika

- 27.12: „jak zbuduje ci sie duze osedle to w srodku jest blok obnok bloku nie ma sciezek i drog dojazdowych”.
- 28.12, po rysunkach: „Układ osiedli z drogami i chodnikami - ok ale msuze potestowac w prawdziwej grze”. Ostateczna ocena po obejrzeniu w mieście.
- „prawdziwe miasto nie ma takich luk - wszedzie cos jest”: puste miejsce w strefie wypełnia zieleń, plac albo budynek.
- PRZEŁĄCZNIK „Osiedla: z drogami / dawne” (panel „Wygląd”, `#w-osiedla`, `hak.osiedla(tak)`) jest tymczasowy. Nowe miasto ma drogi, miasto
  z dawnego zapisu zostaje dawne, aż gracz przełączy. Po ocenie: przegrany układ i przycisk znikają.

## Jak to działa

- `stan.osiedla` włącza układ (`utworzMiasto({ osiedla })`, polecenie `{ typ: 'osiedla', wlacz }`). Klucz strefy dostaje dopisek `#drogi<wersja>.<podpis>`;
  `wersjaDrog(klucz) > 0` to jedyne pytanie, czy strefa ma drogi. Dawne zestawy handlu i przemysłu ich nie mają (`maDrogi`).
- SZKIELET zależy od kształtu strefy i ulic, nie od poziomu ani domów. Zmieniasz szkielet albo ustawianie budynków? Podnieś `WERSJA_UKLADU`, inaczej
  domy z zapisów staną na nowych drogach, i zapisz od nowa miasta próbne agentów (`node scripts/agenci-miasta-miasta.mjs`).
- SIEĆ (`drogiOsiedla`) jest jedna dla obrazu i dla agentów. Strona podaje ją przez `siecStrefy(klucz)`: ten sam obiekt, dopóki drogi na gruncie się
  nie zmienią. Klucz strefy bierz z rekordu budynku (`b.klucz`), nie z początku id: po przebudowie strefy dom zachowuje stare id.
- DROGI LICZĄ SIĘ ZE WSZYSTKICH DOMÓW, KTÓRE STOJĄ, także tych do rozbiórki (`domyDrog`). Z samych docelowych żaden stary dom nie ma dojazdu przez
  całe ulepszenie (ok. 6 minut), a jezdnia wchodzi pod domy. Strona przelewa grunt na początku i na końcu ulepszenia oraz co piąty rozebrany dom.
- BUDOWLA RUSZA TYLKO SĄSIADÓW. Strefa, w którą weszła budowla osobna albo park, niesie `pelna` (siebie sprzed budowli) i `dzialki`. Drogi i domy biorą się
  z `pelna`, a działka wycina to, co na niej stoi: zostaje 94–99% domów (dawny układ: 49–88%), strefa po drugiej stronie ulicy stoi, a buldożer oddaje
  dawny układ. Dlatego szkielet bierz zawsze przez `szkieletOsiedla(strefa)`, a domy przy przebudowie przez `budynkiPoBudowli`, nie wprost z kształtu.
  Budowla, która zabrałaby strefie dojazd, wraca do liczenia z wyciętego kształtu (`przejezdna`).

## Grunt 3D

- `gruntStrefy(strefa, budynki, { stan, domyDrog })` oddaje jeden komplet: płyta, wypełnienia, drogi, latarnie i ławki. Dlatego malowanie, cofanie,
  ulepszenia i gaszenie świateł strefy bez prądu działają same, bez osobnej ścieżki dla dróg.
- `osiedleSiatka.js`: droga to taśma przekrojów po załamaniach osi (na prostej co 30 m, na oczka terenu tnie ją dopiero `polozNaTerenie`),
  a miejsce spotkania dróg to łata z naroża chodników. Odcinki bez skrzyżowania między sobą są jedną drogą (`drogiCiagle`).
- WYSOKOŚCI, od dołu [m]: jezdnia 0,07, trawnik 0,135, plac handlu i biur 0,17, chodnik 0,18 (`WYS_OSIEDLA`, `WYS_WYPELNIEN`), beton na działce modelu 0,20
  (`NAD_GRUNTEM` + 0,14). OSIEDLE LEŻY NA POZIOMIE ULICY: ludzie stąpają wszędzie 0,15 nad gruntem, a auta jadą 0,02–0,05 nad nim, więc wyższa droga zakrywa im
  nogi i koła, a podjazdy leżą na chodniku jak luźne płyty z ciemną krawędzią. Kolejność pilnuje test „osiedle leży na poziomie ulicy”.
- KAŻDY MODEL MA WŁASNY BETON pod całą działką, 0,14 m nad podłogą. Grunt strefy (opaska, plac, podłoga tarasu) musi zostać pod nim, bo inaczej go zakrywa.
- DRZEWA W WĄSKICH PASACH między działkami sieje `drzewaWolnego` z opcją `drzewa.dokladnie` (`WYPELNIENIA_OSIEDLA`). Raster strefy ma kratkę 2,5 m, więc bez
  dokładnej odległości pas węższy niż 11 m zostaje gołym trawnikiem. Drzewo dostaje `korona`, największy promień na to miejsce.
- Pod jezdnią i chodnikiem nie ma płyty strefy (`osiedlePlyta.js`), bo z daleka kilka centymetrów odstępu miga. Nowa nawierzchnia w strefie: omiń drogi
  przeszkodą (`przeszkodyDrog`) albo dołóż swój wycinek do `dziury`.
- MEBLE ULICY stawia `osiedleSiatka.js` (`MEBLE`, funkcja `prop` pilnuje, żeby nic nie stało na jezdni ani na innym meblu). Zasady i wymiary podaje sesja modeli
  mebli w swojej notatce o rozstawie. Drogi główne miasta mają latarnie z `latarnieUlic.js`, tam niczego nie dokładaj.
- NAWIERZCHNIA STREFY (`nawierzchnia` w `gruntStrefy`): mieszkania na trawniku na każdym poziomie, jak na przyjętym rysunku, handel i biura na
  `plac_kamien`. Nie kładź tam `sciezka`, bo z niej jest chodnik i ulica ginie w jednej płycie.
- Tylko istniejące rodzaje z `RODZAJE`: na planecie nie ma wolnych próbników tekstur.
- PODJAZD FABRYKI trafia we wjazd w płocie modelu (`wjazdyFabryk.js`, tabela zmierzona na bryłach). Przy krawężniku ma 8 m, bo tyle zajmuje skręcająca ciężarówka, między
  słupkami tyle, ile daje model. Szerokości i wolny plac za płotem są w `budynki[id].auto`. Gdy plac jest krótszy niż 10,5 m, ciężarówka staje na drodze
  przed bramą, więc 14 m krawężnika w obie strony zostaje bez latarni, hydrantów i donic (`POSTOJ_CIEZAROWKI`). Nowy model fabryki dostaje tam wpis, inaczej auta jadą przez płot.
- W przemyśle ślepy koniec drogi zjeżdża na plac zakładu, gdzie indziej ma krawężnik i chodnik dookoła albo plac do zawracania.

## Zbocze

- `brylyOsiedla` wyrównuje grunt pasem pod drogą (`plasko` 4 m, `przejscie` 14 m). Bryły mają `wStrefie`: ruszają wysokość, a nie odległość od zabudowy.
- PODŁOGA DOMU liczy się tylko w `podlogaBudynku(b, wysokosc)`: `b.podloga` to 'ulica', 'osiedle', 'gora' albo brak (środek), a dom na tarasie bierze
  poziom z `wysokosc.podlogi`. Nowy budynek z innym progiem dostaje nową wartość tam, a nie własny wzór w partii, druku czy cokole.
- ŻADEN DOM NIE STOI W ZIEMI (zlecenie głównej sesji 28.12: „od strony wzniesienia wytnij w stoku taras za domem”). `tarasyOsiedla.js` ścina grunt pod
  każdym rzutem do poziomu domu i stawia mur tam, gdzie obok leży wyżej. Poziom to próg przy chodniku. Dom idzie wyżej, gdy droga z garażem za nim leży
  wyżej, gdy chodnik mocno się wznosi albo gdy mur z tyłu miałby ponad 4,5 m. Zakład stoi równo z bramą. Progi: `TARASY`.
- MUR ZOSTAJE NA SWOJEJ DZIAŁCE i ma przerwy przy wjeździe i drzwiach. Domy jednego rzędu dzielą grunt między sobą po połowie, więc taras jest wspólny.
- DWIE WYSOKOŚCI: `wysokosc(x, y)` to grunt po ścięciu (domy, ludzie, rośliny), `wysokosc.bezTarasow` sprzed ścięcia. Na tej drugiej leżą siatki ulic i stref, bo
  taras to skok na murze, którego kratka 8 m nie odda. Siatki strefy mają w miejscu tarasu dziurę (`polozNaTerenie(k, wysokosc, dziury)`), a podłogi i mury to
  osobne kawałki pod kluczem `tarasy|<strefa>`.
- KIEDY SIĘ LICZĄ: po malowaniu strefy, po zmianie wysokości obok, przy przelewie gruntu i przy każdym nowym placu ulepszenia (zdarzenie `plac`, bez niego
  nowe domy stały w stoku około minuty). Praca idzie po kawałku na klatkę (`krokTarasow`), a do miasta wchodzą wszystkie strefy razem, bo przebudowa kawałka
  gruntu kosztuje tyle samo dla jednej co dla wielu. Nowa rzecz, która rusza domy albo grunt strefy, woła `zlecTarasy(klucz)`.
- KŁADZENIE GRUNTU TEŻ IDZIE KROKAMI (`krokiPolozenia`), bo duża strefa z tarasami brała do 40 ms w jednej klatce: `grunt.przygotuj` i `grunt.polozNaZapas`
  to generatory, samo wywołanie nic nie kładzie. Granice siatki kawałka liczy `graniceSiatki.js` jednym przejściem: funkcje three brały większość przebudowy gruntu.
- OTWÓR W GRUNCIE PLANETY pod tarasem musi znać też maska `tunele.pozaOtworem` (`pozaTarasem` w `terenMiasta.tsl.js`, składana w `przygotujGrunt`). Gdy karta nie
  nadąża, strona lądowania rysuje grunt w mniejszej rozdzielczości, a ten zna otwory tylko z maski: bez niej na tarasach leży czarna płachta. Sprawdzenie:
  `__cytadela.plynnosc('najlzejsza')`. Nowy rodzaj otworu dopisz w tym samym miejscu.
- W TRAKCIE ULEPSZENIA ziemię ścina dom, który jeszcze stoi, a nowy obok może na niego zachodzić do 0,7 m (`zaklad`). Poziom podłogi nowego domu jest znany
  od razu, żeby potem nie skakał.
- DOLNE PIĘTRO I SCHODY rysuje `cokoly3D.js` z `wejscia` (drzwi i podjazd z sieci osiedla). Ściana ma barwę okładziny swojego modelu (`barwaScian` w `budynki3D.js`),
  okna, a co trzecie przęsło wejście albo bramę w jasnej kamiennej oprawie. Bez oprawy drzwi z daleka giną w rzędzie ciemnych okien i ściana wygląda jak cokół
  z równymi okienkami. Zakłady, budowle osobne i dawny układ mają goły mur. W szybach widać niebo i domy naprzeciwko, tak jak w domach wyżej (`okolicaWSzybie`).
- SCHODY w stronę −1 powstają przez odbicie PRZEDZIAŁU wzdłuż frontu, nie bryły: odbita bryła ma ściany na lewej stronie i znika. Mnożenie `x` przez −1 w
  `positionNode` psuje więc obraz, choć liczby się zgadzają.
- KTÓRY DOM MA SCHODY I DOKĄD BIEGNĄ, mówi tylko `schodyPrzyDrzwiach` (`podlogaBudynku.js`). Rozstaw mebli nie zna wysokości, więc strona zdejmuje meble z biegu
  schodów w `filtrPropow` (`schodyDomow`, `pozaSchodami`). Nowa rzecz stawiana przy ścianie frontowej ma przejść tę samą kontrolę.
- WYSOKI MUR: powyżej 6 m za działką ścina się półka z zielenią (`polka`), o ile jest tam wolna ziemia strefy. Zostaje jeden mur, gdy zaraz za nim jest droga albo sąsiad.
- REZYDENCJA przejmuje taras domu, który zastępuje (`przedRez`). Bez tarasów, w dawnym układzie, zostaje jej 'gora'.

## Podwórka

- Zlecenie głównej sesji 28.12: „Wierzch dużego tarasu ma wyglądać jak urządzone podwórko nad garażem”, beton tylko jako obrzeże, dojścia i dojazd, „dwa sąsiednie nie były
  takie same”. `podworkaOsiedla.js` układa to z ziarna domu na działkach `tn-os`, `tn-kw` i `tn-pg`, na zboczu i na płaskim. Mała działka na tarasie dostaje
  pas zieleni przy murze.
- SKĄD WIADOMO, GDZIE JEST MIEJSCE: `podworkaModeli.js` mówi, gdzie na działce modelu stoją ściany, meble i drzwi. Po zmianie brył domów mieszkalnych puść
  `node scripts/budowa-podworka-modeli.mjs`, bo drzewa wejdą w ściany. Test porównuje tabelę z plikami.
- DOJŚCIA TO GOŁY BETON MODELU, a trawniki leżą na nim 5 cm wyżej, z krawężnikiem. Nie kładź na nim drugiej nawierzchni w miejscu dojść: z poziomu oczu widać próg.
- TRAWA Z BLISKA: `src/3d/miasto/trawnik.tsl.js`, dla każdego trawnika miasta, z samego szumu, bo materiał gruntu nie ma wolnych próbników. Ciemniejszy brzeg to osobny pas
  przy krawężniku z `p` = 2, w którym `t` jest odległością od krawężnika.
- LICZY SIĘ RAZEM Z TARASAMI (`krokiTarasow`, opcja `podworka`), więc grunt podwórka jest gotowy przed domem i czeka pod placem budowy (0,30 m nad podłogą, podwórko
  najwyżej 0,22). Drzewa i ławki mają pole `dom` i pokazują się, gdy ich dom stoi (`ustawPropyPodworek` w `budowa-miasta.js`). Propy całego miasta odświeżają
  się wtedy najwyżej co 2,5 s, bo robi to jedna funkcja dla wszystkich stref.
- Zestawy placów, boisk i kącików są z `wypelnienia.js`, drzewa z partii lasu, balustrada to mebel ulicy `barierka`. Podwórka nie dodają żadnej nowej partii ani materiału.

## Sprawdzenie

- `node --test tests/cityBuilderTarasy.test.mjs`: na zboczu żaden dom nie ma ziemi nad podłogą, mury poza drogami i cudzymi działkami, szczelność.
- `node --test tests/cityBuilderPodworka.test.mjs`: tabela modeli zgodna z plikami, nic nie stoi w ścianie, sąsiednie podwórka różne, półki w murach, meble ulicy.
- `node --test tests/cityBuilderDrogiOsiedli.test.mjs tests/cityBuilderDrogiGrunt.test.mjs tests/cityBuilderDrogiBudowle.test.mjs tests/cityBuilderDrogiZapis.test.mjs`:
  układ i sieć, siatka bez szpar, płyta bez dziur, zbocze, podłogi, wzrost, budowle w strefie, stary zapis.
- Pliki `dema/budowa-miasta.js`, `budynki3D.js` i `src/3d/miasto/ulica.tsl.js` mają końce linii CRLF, a `grep` w Git Bash ich nie pokazuje.
