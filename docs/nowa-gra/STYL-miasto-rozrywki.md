# Miasto rozrywki: wspólny język budynków

> Słowa użytkownika (2026-12-23): „zrobic miastko ze spejalizacja rozrywkową, kasyna, turystyka - tam beda lataly jachty i promy i tam beda misje przewozu pasazerow, akrtele nartkotyowe i caly polswiatek”; „sztuczne morze z plazami - laguna - na przyklad jak palma z dubaju”; „a budynki tej strefy?”; „nie lubie placeholderowych wynikow, wole modele wysokiej jakosci”; ekrany wbudowane w budowle na całą szerokość; „w góre i w dół a nie w szerokość”; „bez filmu - jeszcze hologramy z reklamami atrakcji”; „wokolo kasyna i landmarkow "disco podloga" ogromne ekrany”.
>
> Ten dokument obowiązuje zespoły budynków (kasyna, hotele i wille, nabrzeże, półświatek) oraz kolejki, parku i świateł. Podłogi świetlne i hologramy z 24 grudnia zmieniły § 7, 8 i § „Kiedy budynek jest gotowy”. Położenie budynków ustala osobny projekt układu miasta. Tu są kształt, materiał, światło, lista i narzędzia.

Kod: `scripts/blender/tor21/koncepcje/rozrywka-budynki/`. Wzorzec jakości: Hotel „Perła” (`hotele/hotel_perla.py`). Plansza wszystkich sylwetek: `.tmp/blender/tor21/rozrywka-budynki/plansza-sylwetek.png` (odtworzenie w „Narzędzia”).

## Myśl przewodnia

Miasto wyrasta z laguny. Każdy budynek to jedna rzecz z morza (muszla, żagiel, fala, spirala, liść), zbudowana z tych samych białych warstw co Klif, brama miasta. Nad bulwarem widać porcelanę, ogrody i baseny. Pod bulwarem ten sam budynek ma korzeń z betonu, rur i neonów: to jest półświatek. Nie ma dwóch miast, jest jedno oglądane z dwóch stron.

## Zasady

### 1. Jeden gest

- Z 6 km kadr gry daje około 5 m na piksel: dominanta o wysokości 1 km ma 190 px, zwykła wieża 300 m ma 55 px. Czyta się wyłącznie obrys. Budynek ma więc jeden gest, który da się narysować dwiema liniami od ziemi do czubka. Drugi pomysł idzie do innego budynku.
- Gest jest delikatny: budynek przypomina muszlę albo żagiel, a nie jest ich rzeźbą. Bryła bez masztów z linami, kart, żetonów, oczu i płetw. Test: czy dało się w nim zrobić hotel z normalnymi piętrami. Motyw gry (karta, żeton, ruletka) wolno pokazać tylko w świetle: na podłodze i w hologramie.
- Górna trzecia część jest gładka: bez nadbudówek, anten i napisów.
- W górę i w dół, nie wszerz: dominanta jest wyższa niż szersza. Wyjątki są cztery i mają powód: terminal (musi objąć promy), kaskada (stok), opera i klub mariny.
- Lekka asymetria: dwa płatki różnej wysokości, żagiel wyższy i niższy, dłoń wyższa i niższa. Pełna symetria tylko w „Wachlarzu”, „Oku” i „Meduzie”.

### 2. Cztery skale

| Skala | Wymiar | Co ją rysuje | Skąd widać |
|---|---|---|---|
| Gest | cały budynek | obrys i linia światła na krawędzi | 6 km |
| Półka | 70 m (5 warstw) | ogród, basen, jaśniejsza listwa | 2–3 km |
| Warstwa | 14 m (4 piętra) | biały okap nad szkłem w cieniu | 1 km |
| Piętro i człowiek | 3,5 m i 1,75 m | okno, przegroda tarasu, leżak, parasol, palma w donicy, ludzie | 500 m |

Budynek bez którejś skali wygląda jak makieta. Warstwa to jeden klocek, `E.warstwa`: szkło cofnięte o 5 m, pod okapem listwa światła, wypukły biały okap z balustradą, na wierzchu taras.

### 3. Przód i tył

- Przód (+Y) patrzy na wodę i kanał: szkło, tarasy, baseny, wnętrze płatka z macicy perłowej.
- Tył (−Y) patrzy na miasto i planetę: gładka porcelana, żebra zbiegające się ku czubkowi, między nimi szczeliny okien. Tył też jest skończony, bo gracz oblatuje budynek.
- Płatek ma grubość 9–12 m. Na jego krawędzi biegną trzy pasy: biały kant, szczelina światła, mosiądz.

### 4. Zejście do wody

- Od wieży do laguny schodzą co najmniej trzy stopnie: ogród na dachu cokołu, płaty tarasów z basenami (13–27 m), bulwar, potem schody albo pomost do wody. Nie ma pionowej ściany wprost w bulwar.
- Każdy budynek ma dwa wejścia: portal od bulwaru i dojście od wody (pomost, brama wodna, grota).
- Lustro wody leży 4 m pod bulwarem (`E.Z_WODY`). Budynek na plaży kończy cokół murem z piaskowca, od którego zaczyna się piasek.

### 5. Baseny i ogrody w powietrzu

- Najwyższy basen leży na krawędzi pustej przestrzeni w bryle i przelewa się ku lagunie. Turkusowa krawędź jest podpisem miasta i widać ją z 2 km.
- Co półkę: basen pośrodku, ogrody po bokach, zwisy przez okap. Między półkami tylko małe wanny i ludzie.
- Zieleń zajmuje najwyżej jedną trzecią krawędzi tarasu, reszta zostaje biała. Bez tego warstwy znikają.

### 6. Materiały

| Udział | Materiał | W kodzie |
|---|---|---|
| 60% | jasny kamień i porcelana | `BIEL`, `MUSZLA`, wnętrza `MACICA`, cokół `KAMIEN`, `PIASKOWIEC` |
| 20% | szkło z ciepłymi oknami | `SZKLO`, prawdziwa szyba `w.galeria` tylko na jednej sali budynku |
| 8% | mosiądz i pokład z drewna | `ZLOTO`, `DREWNO` |
| 6% | woda | `BASEN`, `PRZELEW` |
| 6% | zieleń | `E.ogrod`, `E.palmy`, `E.zwisy` |

Tkanina (`TKANINA`, 5 barw) na markizach i parasolach daje ciepłe kropki w dzień. Jedyny ciemny budynek w mieście to wieża „Cień”.

### 7. Światło

- **Linia gestu.** Obrys, który czyta się z 6 km, świeci ciągłą ciepłą linią o szerokości 1/140 wysokości budynku, co najmniej 4 m. W próbie nocnej z 6 km „Wachlarz” z samymi oknami zlał się z miastem, a po dodaniu linii stał się najmocniejszym punktem kadru.
- Linia jest jedna. Krawędzie okapów świecą słabo (`CICHA`), co piąta mocniej (`CIEPLA`). Zwykła zabudowa ma okna, a linii nie ma wcale.
- **Ciepło w środku.** Najjaśniejsze jest wnętrze: sala pod muszlą, portal, paszcza łodzika. Wielkie wnętrze oświetla prawdziwa lampa `E.lampa`: do ośmiu na dominantę, do dwóch na budynek powtarzalny.
- **Barwa znaczy funkcję:**

| Gdzie | Barwy |
|---|---|
| hotele i wille | tylko ciepła biel i turkus basenów |
| kasyna | koral albo karmin, „Wir” fiolet |
| nabrzeże | turkus |
| półświatek | magenta, fiolet, absynt; jedna barwa na 130 m zaułka |
| wielka kolejka | biel i złoto belki, turkus na odcinkach napędu, koral składu i śladu za nim |
| kolejki parku | każda swoja: jasne drewno, fiolet, błękit, turkus |

- Akcent na elewacji leży w zagłębieniu (wnęka, spód, wnętrze) i zajmuje najwyżej 3% powierzchni bryły. Studio to mierzy. Kolor na wielką skalę niesie podłoga i hologram, nie ściana.
- **Trzy strefy.** *Scena*, czyli pełne widowisko, jest przy kanale: „Manta” i „Łodzik”, Koło z promenadą i Przystanią Zero, „Wir” z „Meduzą”, park, „Wachlarz” z operą. *Półcień*: hotele, palma, marina, atole — ciepła biel i turkus wody, podłoga tylko cicha, bez hologramów. *Cisza*: wzgórza, Złoty Brzeg za operą, obie Redy, ściana miasta — nic nowego nie świeci. Między scenami zostaje co najmniej 150 m wody, piasku albo ogrodu; wyjątkiem jest bastion, przy którym promenada Koła dochodzi do podłogi „Wiru”, żeby nie wróciła tam pusta trawa.
- **Jeden zegar miasta.** Wszystko, co się rusza, bije w takt 2 s; nic nie miga częściej, bez stroboskopu. Zapowiedź albo reklamę gra naraz jedna scena, a sztafeta idzie wzdłuż kanału z prędkością okrętu, więc gracz leci razem z nią.
- Baseny, płytka laguna i wodospady palmy świecą także nocą.
- W dzień ten sam budynek trzyma się na cieniu pod okapami. Oceniaj oba obrazy.

### 8. Ekrany, podłogi i hologramy

**Ekran w bryle.** Jest pasem ściany na całą jej szerokość, we wnęce z mosiężną ramą, albo wnętrzem bryły: podniebieniem „Grzywacza”, wstęgą „Wiru”, muszlą Bramy Fal. Tablic, kostek i billboardów na słupach nie ma. Na budynek przypada jeden taki ekran, w strefie do 120 m nad bulwarem albo we wnętrzu gestu; wyjątkiem jest „Wir”. Podłoga i hologram są osobno i niosą tę samą barwę oraz to samo hasło.

`E.pas_ekranu` i `E.ekran_z_siatki` robią osobną część „Ekran · …” według umowy z propagandą (`KONTRAKT-tor-ringu-planety21.md`, „Powierzchnie na ekrany”): jeden arkusz, U w metrach, V jako 1 − v. Studio pokazuje na niej zastępczy wzór, w grze treść daje moduł propagandy.

**Podłoga świetlna.** Każde kasyno i każdy landmark stoi na świecącej posadzce w swoim kształcie, od cokołu do brzegu albo do 700 m od niego.

- To jeden ogromny ekran: obraz płynie przez całą podłogę (ruletka i wstęgi, łuski, spirala, kręgi, szewrony, romby). Pola 24–60 m mają własną jasność i co takt kilka z nich błyska: stąd parkiet z dyskoteki.
- Z bliska to szkło: płyty 3 m nad diodami, między polami mosiężna listwa 0,8 m. Posadzka jest gładka, można po niej chodzić; palmy stoją na jej brzegu i na jednym pierścieniu w środku.
- W dzień podłoga też jest ekranem. Szkło jest ciemne i przydymione, z obrazem w masie, a diody świecą o jedną dziesiątą mocniej niż nocą, bo mierzą się z bielą w Słońcu. Jasne szkło w pełnym słońcu bieleje i ekran znika. Nocą najjaśniejsze miejsce ma 2,4 wobec ok. 5 dla linii gestu, więc budynek zostaje najjaśniejszy.
- Barwy: dwie z funkcji budynku i biel albo złoto. Hotele mają podłogę cichą: sam oddech ciepłej bieli. Jaśniej niż w połowie skali świeci najwyżej trzy czwarte podłogi.
- Podłoga „Łodzika” leży 3 m pod lustrem laguny, bez listew; woda rozmywa brzegi pól i ciągnie barwy ku turkusowi.
- Alarm: wszystkie podłogi przechodzą w spokojny bursztyn ze strzałkami od budynku do wyjść.

**Hologram.** Jeden na budowlę, z jej własnego szczytu, otworu albo oczka, bez masztów i projektorów.

- Bryła jest wypełniona, z jaśniejszą krawędzią, i zasłania ok. 70% tła, litery 94%. Sam obrys z linii z kanału znika, a światło tylko dodane do jasnej wody robi białą mgłę bez barwy.
- Napis jest osobny: litery 70–105 m, dwa–cztery słowa, zwrócony do gracza, który dopiero nadlatuje. Od tyłu go nie widać.
- Tło decyduje o barwie: nad złotym budynkiem chłodny błękit, nad wodą biel z koralem.
- Stoi nad swoją budowlą (wyjątkiem jest tarcza w pustej osi Koła) i kończy się niżej niż szczyt Koła. Napisy sąsiadów nie nachodzą na siebie w kadrze gry. Czytelnych naraz jest najwyżej pięć.
- Okręt ma pierwszeństwo: tarcza w Kole rozsuwa się i gaśnie, zanim dziób dojdzie do otworu.
- Filmów nie ma. Ruch to obrót, oddech, skok, płynąca wstęga.

### 9. Półświatek

- To spód tych samych budynków. Dominanta przy skraju bulwaru dostaje korzeń (`E.korzen`): warstwy zwężają się w dół, okap zamienia się w galerię z rurami, porcelana w mokry beton, listwa w żółte światło zaplecza.
- Składniki: dobudówki z blachy, rury i zrzuty, kładki, pojedyncze gołe neony, targ, kałuże, w których odbija się światło.
- Porządek: świecą przeważnie ciepłe okna, co piąte światło jest barwnym szyldem. Przy równych udziałach robi się konfetti (sprawdzone w próbie).
- Z kanału widać tylko łunę i brzegi. Pełny widok jest nagrodą za zlecenie albo zejście niżej.
- Bez czaszek, trupich główek i pirackich znaków. Bogactwo i brud, nie groza.

### 10. Kolejki

- Kolejka to belka, nie wiadukt: łuk, przechył i żebra pod szynami, nigdzie długiej prostej na równych filarach.
- Wielkie łuki są gładkie. Stępka belki pogrubia się w sierp; kratownicy pod belką nie ma, bo z kanału robi się z niej most kolejowy. Jedyną kratownicą jest „Sztorm” z jasnego drewna.
- Maszt jest jednym żebrem liścia: wygięty, ze złotą opaską i linią światła na zewnętrznej krawędzi, stopa w wodzie jak kielich z turkusowym pierścieniem. Rzadko: co 460–860 m.
- Skład ma krótkie wagony, przeguby i koła obejmujące szyny. Dziób jest otwarty jak u łodzi, żeby z foteli było widać tor. Za składem gaśnie ślad światła.
- Z bliska siedzą w nim ludzie, nie bryły: czternaście sylwetek o różnym wzroście, włosach i ubraniu, z rękami w górze albo na poręczy. Oparcia kończą się na barkach, więc widać głowy.

## Lista budynków

Wymiary: szerokość × głębokość × wysokość w metrach. „Jedyny” ma budżet 60 tys. trójkątów na poziomie 0, „powtarzalny” 12 tys. razem ze wszystkim oprócz drzew. Bryły wstępne z tymi proporcjami są w `bryly_miasta.py` pod podanym id.

### Kasyna

| Id | Budynek | Rodzaj | Wymiary | Gest |
|---|---|---|---|---|
| `wachlarz` | Kasyno „Wachlarz”, flagowiec miasta | jedyny | 1030 × 400 × 1500 | dziewięć ostrych liści z jednego zawiasu, jak pióropusz |
| `lodzik` | Kasyno „Łodzik”, na wodzie | jedyny | 500 × 250 × 540, 77 m pod wodą | spirala muszli stojąca w lagunie |
| `wir` | Pałac gier „Wir” z areną | jedyny | 600 × 590 × 910 | wstęga zwinięta w sprężynę wokół pustego środka |

- **Wachlarz.** Najwyższy budynek miasta. Liście odginają się na zewnątrz i stoją schodkami w głąb (24 m), środkowy najbliżej wody. Linia gestu biegnie po krawędziach górnych dwóch trzecich, środkowy liść ma koralową. Szczeliny między liśćmi mają być puste od połowy wysokości. W zawiasie sala główna wysoka na 100 m z portalem 110 m, nad nim pas ekranu. Na trzech poziomach mostki między liśćmi z basenami.
- **Łodzik.** Paszcza na poziomie wody patrzy w −X, ku nadlatującemu graczowi. Wpływają nią łodzie do groty z czarną wodą i salą gier na tarasach. Komory muszli to osobne sale: mosiężne przegrody, między nimi szkło. Świeci wnętrze i koralowy brzeg paszczy. Wariant tylko „woda”.
- **Wir.** Stoi pośrodku podłogi-ruletki. Cztery obroty wstęgi szerokiej na 45–60 m: galerie, loże i tor spacerowy. W środku pustka, w której działa widowisko (hologram gry), w dole okrągła arena widoczna z góry, z kanału. Ostatni obrót zamyka się w poziomy pierścień z barem i basenem. Nośnikiem są pręty skręcone w przeciwną stronę.

### Hotele i wille

| Id | Budynek | Rodzaj | Wymiary | Gest |
|---|---|---|---|---|
| `perla` | Hotel „Perła” | jedyny, **zrobiony** | 500 × 490 × 560 | dwa płatki muszli, w rozchyleniu świecąca kula |
| `zagiel` | Hotel „Grot i Fok”, ikona nad laguną | jedyny | 720 × 270 × 1170 | dwa żagle na wygiętym maszcie, między nimi szczelina nieba |
| `kaskada` | Hotel „Kaskada”, na stok | jedyny | 840 × 370 × 460 | dwie otwarte dłonie tarasów, między nimi wodospad |
| `fala` | Apartamentowiec „Fala” | powtarzalny, 4 odmiany | 110 × 90 × 290 / 420 / 520 / 640 | skręcony słup falujących stropów |
| `lisc` | Willa „Liść”, na liście palmy | powtarzalny, 3 odmiany × lustro | 54 × 46 × 17 | dach jak wygięty liść nad basenem |
| `krople` | Domki „Krople”, na wodzie | powtarzalny, 2 odmiany łuku | 290 × 120 × 12 | łuk pomostu z dwunastoma kroplami |

- **Grot i Fok.** Stoi na własnej wysepce. Dolny brzeg foka jest 70 m nad wodą, pod nim przepływają jachty. Szczelina 40–70 m zostaje pusta, przecinają ją tylko trzy mostki z basenami. Linie gestu: krawędzie szczeliny i maszt. Żagle są wybrzuszone ku wodzie, z tyłu gładkie. Ma być pokrewny Perle, a nie znanemu hotelowi w Dubaju: dwa ciała i pustka między nimi.
- **Kaskada.** Na stoku tarasy cofają się o 14 m na warstwę i wchodzą w zbocze, na płaskim stoją same i mają tył z żebrami. Woda spada z basenu na mostku (211 m) progami do stawu przy wejściu. Dłonie mają różną wysokość: 460 i 372 m. Linia gestu biegnie po krawędziach doliny.
- **Fala.** Stropy wystają na przemian o 6 m, a fala wędruje w górę o jedną warstwę na piętro. Odmiany różnią się wysokością, obrotem i kierunkiem skrętu. Każda ma basen na dachu i ogród na wysokości 1/2. Linii gestu nie ma: to tło dla dominant.
- **Liść.** Dwie kondygnacje szkła na tarasie z piaskowca, basen przelewowy, cztery palmy, pomost z jachtem. Cel 2–3 tys. trójkątów, bo stoi ich kilkaset.
- **Krople.** Wspólny pomost na palach, każdy domek z własnym zejściem do wody i małym basenem. Cel 4 tys. na cały moduł.

### Nabrzeże

| Id | Budynek | Rodzaj | Wymiary | Gest |
|---|---|---|---|---|
| `manta` | Terminal promów i jachtów „Manta” | jedyny | 1400 × 570 × 625 | jeden płat dachu z uniesionymi końcami i pionowy statecznik |
| `bukszpryt` | Klub mariny „Bukszpryt” | klub jedyny, palce mariny powtarzalne | 660 × 360 × 185 | wspornik uniesiony nad wodę i trzy muszle dachu |
| `oko` | Molo z kołem „Oko” | jedyny | 650 × 880 × 665 | sama obręcz bez piasty i szprych |
| `grzywacz` | Opera „Grzywacz” | jedyny | 540 × 400 × 390 | jedna załamująca się fala |
| `meduza` | Aquapark „Meduza” | jedyny | 480 × 460 × 345 | przezroczysty dzwon i kręte ramiona zjeżdżalni |

- **Manta.** Bramy mieszczą statki gry: jacht 437 × 175 × 112 m, liniowiec 634 × 107 × 201 m. Między słupami jest 200 m, prześwit co najmniej 150 m przy brzegach i 210 m pod uniesionymi końcami dla liniowca. Statecznik jest wieżą portu. Krawędź dachu świeci turkusem. Tu zaczynają się misje przewozu pasażerów, więc bramy mają numery i pas odlotów.
- **Bukszpryt.** Wspornik 200 m z basenem na końcu. To nie jest statek: bez masztów i takielunku. Palec mariny (5 stanowisk) jest osobną częścią powtarzalną.
- **Oko.** Obręcz stoi okrakiem nad końcem mola. Gondole jadą w jej wnętrzu, więc oś zostaje pusta i widać przez nią Ziemię. Obręcz jest osobną częścią, żeby gra mogła obracać gondole.
- **Grzywacz.** Przekrój fali widać z kanału. Widownia siedzi w jej wnętrzu i na tarasach, a podniebienie jest ekranem na całą szerokość. Fala załamuje się ku −X, więc gracz nadlatuje na ekran.
- **Meduza.** Dzwon z prawdziwej szyby (`w.galeria`), w środku plaża pod dachem. Dwanaście rur schodzi z jego brzegu do sześciu basenów. Barwne są tylko zjeżdżalnie.

### Półświatek

| Id | Budynek | Rodzaj | Wymiary | Gest |
|---|---|---|---|---|
| `podszewka` | Dolne miasto „Podszewka” | powtarzalny moduł, 4 odmiany | 236,5 × 130 × 132, od −132 do 0 | trzy poziomy arkad pod bulwarem, obrośnięte dobudówkami |
| `stepka` | Klub „Stępka”, w starym doku | jedyny | 430 × 200 × 270 | dziób starego okrętu sterczący z doku |
| `cien` | Wieża bossa „Cień” | jedyny | 280 × 130 × 1040, od −280 do +760 | ciemny hak z talerzem lądowiska |
| `skrytka` | Magazyny „Skrytka” i tajny dok | powtarzalny, 3 odmiany | 234 × 195 × 56 | trzy łukowe nawy, jedna z bramą wodną |
| `siec` | Targ nocny „Sieć” | powtarzalny moduł, 3 odmiany | 175 × 165 × 107 | sieci rozpięte na masztach nad straganami |

- **Podszewka.** Długość to ósma część przęsła ringu, więc moduły pasują do rytmu ściany kanału. Końce mają ten sam przekrój. Odmiany: zaułek z kładkami, kanał z łodziami, zaplecze hotelu, zwężenie z zejściem na bulwar.
- **Stępka.** Kadłub pochylony o 40°, między wręgami światło, na pokładzie parkiet pod kątem i dwie nadbudówki. Kadłub jest czyjś, sprzed lat: bez dzisiejszych oznaczeń Terra Novy.
- **Cień.** Jedyna ciemna bryła i jedyny budynek, który od razu pokazuje obie strony miasta. Jedna cienka karminowa linia na krawędzi, świeci tylko piętro bossa (550–610 m) i talerz lądowiska na 510 m, o średnicy 108 m. Korzeń schodzi do 280 m.
- **Skrytka.** Trzy odmiany z zewnątrz różnią się drobiazgiem. Tajny dok (jedna na pięć) ma uchyloną bramę wodną i linię absyntu pod nadprożem: ma się dać rozpoznać, ale nie z daleka.
- **Sieć.** Płachty na starych masztach dźwigów, pod nimi alejki ze straganami (`E.stragan`). Czerwone światła na czubkach masztów widać z bulwaru.

## Układ współrzędnych i umowa modułu

- Metry. Zero w środku podstawy na poziomie bulwaru, +Y ku wodzie i kanałowi, −Y ku ścianie miasta i planecie, +X kierunek lotu gracza, +Z góra. Poniżej zera jest dolne miasto.
- Plik `kasyna|hotele|nabrzeze|polswiatek/<nazwa>.py`:

```python
import elementy as E
OPIS = dict(nazwa='Hotel „Kaskada”', zespol='hotele', rola='dominanta', teren='stok', przod=240.0, promien=420.0)   # przod: ile metrów od zera do wody
def zbuduj(teren='taras', odmiana=0, wysokosc=460.0):
    …
    return [E.czesc('Kaskada · tarasy'), …] + E.zamknij_ekrany()
```

- `rola`: `dominanta` albo `powtarzalny`; `budzet` tylko, gdy ma być inny niż domyślny. Wymiary i odmiany idą parametrami.
- Teren: `taras`, `brzeg`, `woda`, `stok`, `dol`. Budynek ma wariant na `taras`, a gdzie to możliwe także na `brzeg` i `stok`. Dominanta przy skraju bulwaru w `dol` dostaje korzeń.
- Zespół pisze tylko w swoim katalogu. Brakujący wspólny element dopisuje na końcu właściwej sekcji `elementy.py`, nie zmieniając istniejących.

## Narzędzia

```sh
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; D=scripts/blender/tor21/koncepcje/rozrywka-budynki
"$B" -b --factory-startup --python-exit-code 1 --python $D/wspolne_studio.py -- budynek=hotel_perla pomiar=1                                  # trójkąty, wymiary, akcenty; 3 s, bez karty
"$B" -b --factory-startup --python-exit-code 1 --python $D/wspolne_studio.py -- budynek=hotel_perla kadr=1km,500m pora=dzien,noc szer=1280 probki=32
"$B" -b --factory-startup --python-exit-code 1 --python $D/wspolne_studio.py -- budynek=bryla:wir kadr=6km sasiedzi=miasto pora=noc           # bryła wstępna wśród pozostałych
"$B" -b --factory-startup --python-exit-code 1 --python $D/wspolne_studio.py -- sylwetki=1 pora=zloty && python $D/plansza_sylwetek.py zloty  # plansza
```

- `wspolne_studio.py`: scena (woda, plaża, bulwar, zabudowa z prostych brył, Ziemia), pory `dzien` / `zloty` / `noc`, kadry `6km 6km_tele 1km 500m brzeg stok tyl gora spod przod` i własne (`moj=nazwa:oko:cel:fov`), pomiar. Kilka kadrów naraz liczy jeden proces. Pełny opis parametrów jest na początku pliku.
- Pamięć: skrypt sam zajmuje miejsce (`MiejsceBudowy(ile=2)`) i kartę (`Blokada`), przy małej wolnej pamięci czeka. Jeden proces Blendera na wykonawcę, bez uruchamiania kilku naraz.
- Drzewa w studiu to te same obrazki, których używa gra. Do trójkątów budynku się nie wliczają.
- `zwrot=1` maluje na różowo ściany odwrócone tyłem. W grze ich nie widać, więc zostałaby dziura.
- `elementy.py`: `warstwa`, `warstwy`, `platek`, `profil`, `basen`, `taras_z_basenem`, `przegrody`, `balustrada`, `ogrod`, `zwisy`, `palmy`, `palma_w_donicy`, `markiza`, `wejscie`, `pas_ekranu`, `ekran_z_siatki`, `ludzie`, `lezaki`, `parasole`, `jacht`, `pomost`, `schody`, `lampa`, a dla półświatka `korzen`, `dobudowki`, `rury`, `neon`, `stragan`.

## Kiedy budynek jest gotowy

1. Z 6 km, w kadrze `6km` z `sasiedzi=miasto`, w dzień i w nocy rozpoznasz go bez podpisu.
2. Z 1 km widać tarasy, basen, wejście i światło. Z 500 m ludzi, leżaki i palmy.
3. Obejrzany z tyłu, z góry i ze stoku nie ma pustych ścian. `zwrot=1` nie pokazuje różowych plam większych niż kant galerii.
4. Mieści się w budżecie, akcenty na elewacji mają najwyżej 3%, kody 0,28 i 0,70 nie występują.
5. Kasyno i landmark: cokół kończy się równo z podłogą świetlną, bez ulicy i trawnika między nimi, a spód bryły znosi jej odblask.
6. Stoi obok Perły i wygląda na dzieło tego samego architekta.

## Czego jeszcze nie ma

- Bryły wstępne pokazują gest i proporcje. Zespół buduje model od nowa z `elementy.py`; zdjęć z brył nie pokazujemy jako gotowego miasta.
- Odległe poziomy (1 i 2) i eksport do gry powstają po akceptacji wyglądu. Do tego czasu nazwy części i kody powierzchni mają pozostać zgodne z `eksport_gry.py`.
- Moc lamp `E.lampa` jest dobrana w Blenderze. W grze trzeba ją sprawdzić przy świetle ringu.
