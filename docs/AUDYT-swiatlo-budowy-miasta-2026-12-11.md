# Światło i atmosfera w demie budowy miasta

**Aktualizacja z 12 grudnia.** Wdrożenie i pomiary końcowe są [na końcu raportu](#wdrożenie-i-weryfikacja). Poniższy audyt opisuje stan wyjściowy.

Audyt z 11 grudnia 2026 r. obejmuje [domyślną stronę budowy](http://localhost:5173/dema/budowa-miasta.html), od wyboru miejsca na orbicie po widok gotowych dzielnic. Badany był lokalny stan roboczy na bazie `bbba67ca`, łącznie z niezapisanymi w Git zmianami i modelami. Próby nie zmieniły dema ani zapisów gracza.

**Największy zysk na starcie da perspektywa powietrzna, a w zbliżeniu na dzielnice poprawa światłocienia elewacji.** Po lądowaniu widać ostre drzewa aż po górną krawędź obrazu. Po zabudowaniu terenu odległe bloki mają prawie tak samo jasne ściany jak pierwszy rząd. Promienie słońca mają sens jako kolejny krok, szczególnie w niskich ujęciach przez przerwy między budynkami i chmurami.

## Co pokazują próby

Wyłączyłem kolejno jedno źródło światła, same cienie oraz mgłę, pozostawiając ten sam widok. Liczby oznaczają procent pikseli kadru, które zmieniły się o co najmniej 8 poziomów z 255, liczony po uśrednieniu bezwzględnych różnic trzech kanałów sRGB. To zasięg zmiany na ekranie. Nie mierzy jakości, energii światła ani procentowego udziału w problemie. Kolumn się nie sumuje.

| Ujęcie | Bez słońca | Bez jego cieni | Bez mgły | Powtórzenie bez zmian |
|---|---:|---:|---:|---:|
| Cytadela po lądowaniu, 32° | 82,28% | 15,24% | 0,004% | 0,004% |
| Miasto w tej samej kamerze, 32° | 76,33% | 19,71% | 0,002% | 0,002% |
| Aleja z bliska, 31° | 70,74% | 10,84% | 0,00% | 0,00% |
| Panorama w azymucie słońca, 15° | 41,83% | 14,00% | 7,55% | 0,00% |
| Kamera gry, rzut ortograficzny | 75,68% | 23,48% | 0,003% | 0,00% |

W pierwszej serii po ukryciu interfejsu pozostał pasek wyboru drogi. Jest taki sam w obu obrazach pary z cytadelą. Powtórka bez całego interfejsu dała 0,002% po wyłączeniu mgły. W kamerze gry mgła ma mnożnik zero, drobne różnice między klatkami są tłem pomiaru.

### 1. Powietrze znika tam, gdzie gracz zwykle patrzy

Po lądowaniu modelu działa kamera swobodna. Odległość do celu wynosi 1150 m, kąt patrzenia w dół 32°, pionowe pole widzenia 40°. Górny promień kadru jest skierowany **12° poniżej horyzontu**. Najdalszy punkt płaskiego gruntu ma głębokość około 2754 m w osi widoku. Mgła zaczyna się przy 2855 m i osiąga pełną siłę przy 11 695 m. Cały widoczny grunt mieści się przed jej początkiem. Wysokie obiekty w kadrze sięgają jeszcze bliżej.

Wraz z oddalaniem kamery początek mgły odsuwa się według wzoru `900 + 1,7 × d`. Przy najniższym ustawieniu 15° zostaje zaledwie 5° nieba nad horyzontem w pionowym przekroju przez środek obrazu. Słońce w pierwszym sugerowanym miejscu jest około 34° nad horyzontem. Nawet przy patrzeniu dokładnie w jego azymucie tarcza wypadłaby poza ekran. Kamera ortograficzna świadomie wyłącza efekt.

Źródła w [końcówce lądowania](../dema/budowa-miasta/startZOrbity.js#L507), [ustawieniach kamery](../dema/budowa-miasta/kamera3D.js#L15), [obliczeniu zasięgu](../dema/budowa-miasta/kamera3D.js#L137) i [przełączaniu kamery gry](../dema/budowa-miasta.js#L502).

**Kierunek prac.** Zachować czytelny plan przy kursorze, a dalszym planom stopniowo odbierać kontrast i zabarwiać je światłem nieba. Rozdzielić powietrze widoczne na pierwszych kilometrach od maskowania końca terenu. W aktualnym grafie przesunięcie progów zmienia również widoczność siatki i podglądu drogi. Zasięg nakładek powinien pozostać niezależny. Oceniać z aktywnym narzędziem drogi także podczas ruchu i zmiany powiększenia.

### 2. Elewacje dostają dodatkowe światło niezależne od nieba sceny

Scena korzysta ze [światła dema statków](../dema/statki-3d/obraz/scena.js#L36). Odczyt w dzień potwierdził moc słońca 2,65, wypełnienie 0,08, aktywną mapę otoczenia o intensywności 1 i mapę cienia 8192 × 8192. Iglica i drzewa rzucają cienie. Dzielnice też je rzucają, co dobrze widać na placach.

Na to [materiał Terra Novy](../dema/budowa-miasta/materialTn.js#L642) nakłada własne odbicie nieba w szkle oraz składnik `otoczenie` zależny od koloru powierzchni i normalnej. Oba trafiają do `emissiveNode` razem z lampami. [Stałe dla ścian](../dema/budynki-miasta/material.js#L66) to 0,33 / 0,35 / 0,37, dla dachów 0,10 / 0,11 / 0,12. Model zawiera już [lokalne przyciemnienie zakamarków](../dema/budowa-miasta/materialTn.js#L452), ale składnik dodany w emisji nie sprawdza, ile nieba zasłania sąsiedni blok.

Po wyzerowaniu obu świateł, mapy otoczenia i mgły grunt oraz sylwetka cytadeli ciemnieją niemal do czerni. Wciąż widać fasady, szyby, neony i część zieleni. To próba diagnostyczna. Część tej jasności to zamierzone odbicia i emitery. Dlatego sprawdziłem osobno **tylko składnik** `otoczenie` w materiale TN.

| Próba w zbliżeniu na aleję | Piksele ze zmianą ≥ 8/255 |
|---|---:|
| Zostaje 25% dodatkowego doświetlenia TN | 31,50% |
| Wyłączone tylko dodatkowe doświetlenie TN | 39,87% |
| Wyłączone tylko dodatkowe odbicie nieba w szkle | 16,89% |
| Zmieniony wyłącznie zasięg i kolor mgły | 7,67% |

Przy 25% lepiej odczytuje się narożniki i boczne ściany. W kadrze skierowanym ku oświetlonym fasadom nadal dominuje ciepła biel. Warto rozdzielić światło nieba od emisji, zachować okna, druk i reklamy, a światło pośrednie uzależnić od widoczności nieba. Szkło wymaga osobnego strojenia. Zachować [ochronę przed odblaskami dachów](../dema/budowa-miasta/materialTn.js#L783). Podnoszenie mocy słońca lub bloomu grozi utratą detalu na dachach.

### 3. Z orbity widać pogodę, z powierzchni znika jej wpływ

[Planeta](../dema/budowa-miasta/planeta3D.js#L319) ma chmury objętościowe. [Przejście na powierzchnię](../dema/budowa-miasta/startZOrbity.js#L249) przenosi m.in. paletę i kierunek światła. [Niebo nad miastem](../dema/budowa-miasta/kamera3D.js#L39) to gradient z szeroką poświatą, bez tarczy słonecznej. Brakuje cieni chmur, rozpraszania wzdłuż promienia widzenia oraz przesłaniania tego światła przez zabudowę. [Post miasta](../dema/budowa-miasta.js#L611) ma bloom, mapowanie tonów i falę przyziemienia. Poświata na dachu Iglicy nie rzuca promieni przez ulicę.

Odbicia i oświetlenie też mają różne źródła barwy. Tło dostaje [kolory miejsca](../dema/budowa-miasta/miejscePlanety.js#L339), mapa otoczenia ma [własną ciepłą paletę i jasny pas wypieczony na wysokości 34°](../dema/statki-3d/obraz/scena.js#L218), szyby TN korzystają z trzeciej palety. Obrót mapy śledzi azymut. Przy badanym starcie wysokości pasują, w innych miejscach mogą się rozjechać.

**Proponowana kolejność dla słońca i promieni**

1. Powiązać barwę nieba, światła rozproszonego, odbić i perspektywy powietrznej z tym samym miejscem i porą. Dodać szerokie, miękkie cienie chmur na terenie i zabudowie. To pokaże kierunek i zmienność światła także przy patrzeniu pionowo w dół.
2. W niskich widokach pokazać rozjaśnienie powietrza ku słońcu. Tarczę rysować tam, gdzie wynika to z projekcji. W celu pokazania tarczy przy wysokości 34° potrzebny byłby osobny kadr z kamerą skierowaną wyżej. Zachować zakres wygodny do układania dróg.
3. Próbę promieni objętościowych oprzeć na głębi sceny, istniejącej mapie cienia i przepuszczalności chmur. Wzdłuż promienia kamery do pierwszej widocznej powierzchni sumować rozproszone światło tylko tam, gdzie dociera słońce. Sprawdzić obniżoną rozdzielczość i rekonstrukcję z uwzględnieniem głębi. Poza pokryciem mapy łagodnie wygaszać wkład cieni zabudowy. Efekt powinien działać także ze słońcem poza ekranem. Koszt GPU i stabilność w ruchu wymagają pomiaru.

[Maska słońca gry](../src/3d/sunShadowMask.js#L3) służy przesłonom w kosmosie, a [snopy reflektorów](../src/3d/snopy/snopy3D.js#L4) opisują stożki lamp. W mieście potrzebne jest pole światła kierunkowego. [Odłożony efekt atmosfery](../dema/budowa-miasta/atmosfera3D.js#L1) dotyczy wejścia cytadeli w atmosferę. Włączenie sekwencji lądowania nie rozwiąże oświetlenia podczas budowy.

### 4. Grunt i las zdradzają skalę makiety

**Dwa kierunki światła.** [Generator mapy](../src/3d/planetGen/planetGenTerrainMap.js#L1178) wpisuje cieniowanie rzeźby i koron drzew w `albedo`. Kierunek w płaszczyźnie mapy to `(−0,62, −0,55)`. Po [odwróceniu osi Y](../dema/budowa-miasta/terenMiejsca3D.js#L89) daje to azymut 138,4° w mieście. W pierwszej lokalizacji słońce ma azymut 337,8°. Krótszy kąt między nimi wynosi **160,6°**. W próbie obróciłem tylko kierunek w wypieku do azymutu sceny, zachowując jego nachylenie. Zmieniło się 10,83% obrazu na starcie i 7,98% po oddaleniu do 3600 m. Różnicę widać głównie nad brzegiem i na skraju lasu. Docelowo warto oddzielić kolor od cieniowania wysokości w ścieżce miasta i użyć normalnych z mapy terenu. Pozostawić płaską geometrię logiki budowy.

**Las.** Przy 1440 × 900 na starcie aktywny jest najprostszy poziom drzew (LOD2, 25 679 instancji), także blisko kamery. Przy odległości 3600 m zmierzona skala lasu spada do 0,281 px/m, liczba instancji do zera. W miejsce koron wchodzi płaska barwa gruntu. [Jedna skala dla całego widoku](../dema/budowa-miasta.js#L1726) i [próg 0,3 px/m](../dema/budynki-miasta/lasy3D.js#L29) wzmacniają ten efekt. Rozważyć dobór szczegółowości według odległości komórek od kamery oraz płynne przejście do obrazu koron na gruncie.

**Rzeka.** W badanej lokalizacji woda przypomina beżową drogę. Odczyt `planeta.co(x, 0)` potwierdza wodę m.in. dla x = 450 i 1100 m. [Materiał terenu](../dema/budowa-miasta/terenMiejsca3D.js#L104) zachowuje kolor osadu, wprowadza niewielką zmienność i obniża szorstkość do 0,1. Przydałyby się drobne zmiany normalnej powierzchni, odbicie bieżącego nieba zależne od kąta i czytelniejsza granica mokrego brzegu. To osobna poprawka od działania słońca.

**Kadr.** Przy włączonej budowie dróg środek dolnej części ekranu zajmuje podpowiedź i pasek. Zasłaniają podstawę Iglicy oraz bramy. Samo oddalenie kamery pozostawiło podstawę pod panelem. Punkt lądowania lepiej kadrować względem wolnego obszaru nad narzędziami, z widocznym początkiem drogi i cieniem. Pozostawić graczowi bieżącą kontrolę kamery.

## Plan odbioru zmian

| Etap | Co sprawdzić w tych samych kadrach |
|---|---|
| 1. Powietrze i elewacje | W starcie korony w tle tracą kontrast, bramy i siatka pozostają ostre. W alei od razu widać oświetloną stronę bryły. Po przełączeniu na noc okna, neony i podgląd drogi zachowują czytelność. |
| 2. Wspólne słońce i krajobraz | Sprawdzić drugie miejsce z innym azymutem. Teren, cienie budynków, barwa szyb i oświetlenie chmur mają wskazywać tę samą porę. Sprawdzić ciągłe oddalenie kamery przez próg lasu. |
| 3. Promienie | W kadrze 15° pod światło wieża przesłania światło w powietrzu. Przy obrocie znikają smugi bez przeskoków. W rzucie z góry zachować subtelny efekt. Sprawdzić brzegi dachu, ruch kamery i zmianę pory. |

W każdym etapie porównać GPU p50 i p95 parami w tych samych widokach, także w docelowej rozdzielczości gracza. Utrzymać jeden renderer, obecny post i bloom, rozgrzać nowe warianty TSL. W przebiegu bazowym licznik strony wykazał **23 synchroniczne kompilacje** do końca startu, w tym 11 materiałów cienia. Podczas samego zejścia i dalszych prób licznik nie wzrósł. Oddzielić koszt rozgrzewki od czasu zwykłej klatki. Docelowo zero synchronicznych kompilacji od pierwszego widocznego obrazu.

## Warunki i materiał porównawczy

Chrome z WebGPU, 1440 × 900, DPR 1. Pierwsza podpowiedź lądowania, las przy wielkiej rzece, mapa 40 km i 2048 × 2048. Oprócz pustego startu użyłem miasta testowego z czterema prostymi drogami od bram, sześcioma strefami i 289 budynkami. Zatrzymałem wzrost i zegar reklam. Widoki zasymulowane w osobnym profilu. Próby parametrów wykonane na tej samej scenie w obrębie pary. Osobny serwer Vite podawał zmiany diagnostyczne wyłącznie w pamięci. Przy porównywaniu różnych serii trzeba uwzględnić, że po pełnym lądowaniu widać wypalenie gruntu, a w próbach po użyciu „Pomiń” widoczny był zielony grunt z regularnym wzorem. Przyczyny tej różnicy nie rozstrzygałem. Konsola zgłosiła ostrzeżenie o rysowaniu z zerową liczbą indeksów, bez błędów walidacji.

Poniższe pliki znajdują się lokalnie w `.tmp/audyt-swiatlo-budowy-1211/`, poza Git. Warianty 25% i zmiany mgły wyznaczają kierunek wizualny. To próby statyczne, bez wdrożenia wolumetrii i bez pomiaru jej wydajności.

| Ujęcie | Obraz bazowy | Warianty |
|---|---|---|
| Wejście do budowy | [Orbita](../.tmp/audyt-swiatlo-budowy-1211/00-orbita.png) | [Pierwszy kadr z panelem](../.tmp/audyt-swiatlo-budowy-1211/01-start.png) · [Próba oddalenia](../.tmp/audyt-swiatlo-budowy-1211/43-ukos-ui.png) |
| Po lądowaniu | [Start](../.tmp/audyt-swiatlo-budowy-1211/30-start.png) | [Bez mgły](../.tmp/audyt-swiatlo-budowy-1211/30-start-bez-mgly.png) · [Chłodniejsza mgła 500–6300 m](../.tmp/audyt-swiatlo-budowy-1211/30-start-glebia.png) |
| Miasto, 24° | [Widok ogólny](../.tmp/audyt-swiatlo-budowy-1211/32-kadr.png) | [Tylko doświetlenie 25%](../.tmp/audyt-swiatlo-budowy-1211/32-kadr-25.png) · [Tylko mgła 550–7150 m](../.tmp/audyt-swiatlo-budowy-1211/32-kadr-mgla.png) · [Obie zmiany](../.tmp/audyt-swiatlo-budowy-1211/32-kadr-25-mgla.png) |
| Elewacje | [Aleja](../.tmp/audyt-swiatlo-budowy-1211/33-aleja.png) | [Doświetlenie 25%](../.tmp/audyt-swiatlo-budowy-1211/33-aleja-25.png) · [Bez dodatku](../.tmp/audyt-swiatlo-budowy-1211/33-aleja-bez-dodatku.png) · [Noc, seria bazowa](../.tmp/audyt-swiatlo-budowy-1211/21-aleja-noc.png) |
| Test emisji | [Dzień](../.tmp/audyt-swiatlo-budowy-1211/11-dzien.png) | [Zgaszone światła, otoczenie i mgła](../.tmp/audyt-swiatlo-budowy-1211/12-emisja.png) |
| Pod słońce, 15° | [Panorama](../.tmp/audyt-swiatlo-budowy-1211/20-slonce.png) | [Bez cieni](../.tmp/audyt-swiatlo-budowy-1211/20-slonce-bez-cienia.png) · [Bez mgły](../.tmp/audyt-swiatlo-budowy-1211/20-slonce-bez-mgly.png) |
| Krajobraz | [Kierunek z generatora](../.tmp/audyt-swiatlo-budowy-1211/40-start.png) | [Zgodny azymut](../.tmp/audyt-swiatlo-budowy-1211/40-start-kierunek.png) · [Zanik drzew z daleka](../.tmp/audyt-swiatlo-budowy-1211/16-daleko.png) |

[Pomiary różnic](../.tmp/audyt-swiatlo-budowy-1211/pomiary.json) · [Stan strony](../.tmp/audyt-swiatlo-budowy-1211/stan.json) · [Parametry prób](../.tmp/audyt-swiatlo-budowy-1211/porownanie.mjs) · [Układ testowego miasta](../.tmp/audyt-swiatlo-budowy-1211/miasto.mjs)

## Wdrożenie i weryfikacja

Po lądowaniu w [demie](http://localhost:5173/dema/budowa-miasta.html) polecenie **Wygląd → Zachód słońca** ustawia podgląd z niską kamerą. **Przywróć widok** przywraca wcześniejszą porę, kadr i schowane narzędzie. **Promienie** pozwalają porównać samo rozpraszanie przy tym samym świetle. Do porównań statycznych warto zatrzymać czas. Dawny poligon pod `?start=dawny` zachowuje dotychczasowe oświetlenie.

### Obraz

- Światło kierunkowe i chłodniejsze światło nieba modelują bryły. Materiał Terra Nova dostaje barwy horyzontu i zenitu. Słabsze doświetlenie ścian nie zmienia mocy neonów, reklam ani linii druku. Zacienienie styku z gruntem wykorzystuje sąsiednie próbki głębi.
- Worker wybiera `normalneTerenu` i pakuje wodę, las i normalną XY do kanałów RGBA. Kierunek słońca z planety trafia przez `kierunekDnia` do cienia, koron, gruntu i nieba. Woda ma osobną barwę nurtu, mokre brzegi i zmienną normalną. Drzewa na skraju okna stopniowo przechodzą w obraz koron na gruncie. Geometria terenu dla logiki budowania pozostaje płaska.
- [Pogoda](../dema/budowa-miasta/pogoda3D.js) korzysta ze wspólnego pola gęstości dla chmur, filtra cienia słonecznego i promieni. Wiatr i fale zatrzymują się na pauzie. Tarcza słońca jest widoczna, gdy kierunek i pochylenie kamery obejmują słońce, a chmury i budynki go nie zasłaniają.
- [Powietrze](../dema/budowa-miasta/powietrze3D.js) rekonstruuje położenie z głębi MSAA po przesunięciu obrazu przez falę lądowania. W dziennej perspektywie liczy 20 próbek na odcinku do pierwszej powierzchni, maksymalnie 3 km. Każda sprawdza istniejącą mapę cienia budynków i przepuszczalność chmur. To przybliżenie pojedynczego rozpraszania. Zasięg siatki budowania nadal zależy od osobnej dalekiej mgły. Efekty wejścia w atmosferę podczas lotu pozostają wyłączone.

### Różnice na tym samym komputerze

Chrome z WebGPU, 1440 × 900, DPR 1, testowe miasto z 289 budynkami. Dwa przebiegi kolejno. Tabela pokazuje czasy renderowania GPU w ms z `?gpuCzas=1`, odczytane przez `__budowa.stats().gpu` po wyzerowaniu licznika i 80 klatkach. Odczyt jest asynchroniczny i obejmuje 21–40 wyników na kadr. Szczególnie p95 zależy od pojedynczych skoków. Nie są to czasy całej pętli gry. W bazie przed zmianami pojawiło się ostrzeżenie o przepełnieniu puli znaczników przy starcie planety. Po dodaniu odczytu także w pętli samej planety weryfikacja nie wykazała kolejnego przepełnienia.

| Kadr | Baza p50 / p95 | Po zmianie p50 / p95 | Zrzuty lokalne |
|---|---:|---:|---|
| Cytadela po „Pomiń”, ten sam kadr 32° | 0,560 / 0,580 | 0,741 / 0,749 | [Przed](../.tmp/niebo-budowy/baza/30-start.png) · [Po](../.tmp/niebo-budowy/gotowe/30-start.png) |
| Miasto, 24° | 1,068 / 1,283 | 1,276 / 1,286 | [Przed](../.tmp/niebo-budowy/baza/32-kadr.png) · [Po](../.tmp/niebo-budowy/gotowe/32-kadr.png) |
| Aleja, 31° | 1,177 / 1,367 | 1,380 / 2,124 | [Przed](../.tmp/niebo-budowy/baza/33-aleja.png) · [Po](../.tmp/niebo-budowy/gotowe/33-aleja.png) |
| Panorama, 15° | 0,943 / 1,141 | 1,189 / 2,130 | [Przed](../.tmp/niebo-budowy/baza/34-panorama.png) · [Po](../.tmp/niebo-budowy/gotowe/34-panorama.png) |
| Kamera gry | 0,807 / 0,988 | 0,860 / 0,872 | [Przed](../.tmp/niebo-budowy/baza/35-gra.png) · [Po](../.tmp/niebo-budowy/gotowe/35-gra.png) |
| Noc, 24° | 1,062 / 1,270 | 1,039 / 1,234 | [Przed](../.tmp/niebo-budowy/baza/36-noc.png) · [Po](../.tmp/niebo-budowy/gotowe/36-noc.png) |
| Widok z 3600 m | 0,795 / 1,009 | 1,081 / 1,098 | [Przed](../.tmp/niebo-budowy/baza/37-las.png) · [Po](../.tmp/niebo-budowy/gotowe/37-las.png) |

Przy zachodzie w tej samej wersji mediana wyniosła 0,989 ms [bez promieni](../.tmp/niebo-budowy/gotowe/zachod-bez.png) i 1,104 ms [z promieniami](../.tmp/niebo-budowy/gotowe/zachod.png). Po przełączeniu zmieniło się 67,59% pikseli według progu z początku audytu. Najlepiej widać to na pasie drzew po prawej stronie alei. [Nowy kadr startowy z narzędziem drogi](../.tmp/niebo-budowy/gotowe/ui.png) pokazuje cztery bramy i zostawia miejsce dla panelu. [Podgląd zachodu](../.tmp/niebo-budowy/gotowe/ui-zachod.png) chowa pustą siatkę. Powrót odtworzył narzędzie i współrzędne widoku.

### Rozgrzewka i lądowanie

Po zleceniu `compileAsyncNaCelu` obu kamer trzeba oddać cel renderera przed `await`, żeby post planety nie budował wariantów na celu miasta. Podczas rozgrzewki ukrytej sceny miasta dodatkowe warianty cienia i postu trafiają do kompilacji asynchronicznej. Po zakończeniu kompilacji scena odświeża cień. Licznik `pipelineSync` od odsłonięcia planety spadł z 23 do 0. Pominięte rysunki oczekujące na gotowy pipeline dotyczyły rozgrzewki. Podczas sprawdzania kadrów po starcie licznik `pominiete` nie rósł.

Różnicę między pełnym lądowaniem i „Pomiń” powodowało porównanie czwartej składowej wektora z elementem `offset + 4` w `UniformsGroup.updateVector4` w three r183. Przy bezpośrednim skoku na 1 obraz mógł zachować 0. W próbie wartość 0,99 przywracała ślad. Osobne skalary `uSpalenie` i `uUkryjDrogi` zapewniają tę samą końcową maskę także przy pominięciu sekwencji.
