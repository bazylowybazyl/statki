# Tor 21 — wspólna scena bazowa dla koncepcji

Miasto z gry (ring Terra Novy nad Planetą 21), planeta, Słońce, Atlas i stałe kadry. Koncepcja dokłada do tej sceny tor, czoła miasta, tunel i wylot. Wymiary i zakazy: `docs/nowa-gra/KONTRAKT-tor-ringu-planety21.md`. Wybrana trasa (wspólne szyny, zmienne otoczenie) ma własną umowę: `koncepcje/trasa/CZYTAJ.md`.

## Polecenia

W Git Bashu, z katalogu repo:

```sh
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; W=scripts/blender/tor21/wspolne
"$B" -b --factory-startup --python-exit-code 1 --python $W/render.py   -- koncepcja=moja widok=tor szer=1280 probki=32 limit=15   # próba
"$B" -b --factory-startup --python-exit-code 1 --python $W/render.py   -- koncepcja=moja widok=tor                                # obraz końcowy 1920 × 1080
"$B" -b --factory-startup --python-exit-code 1 --python $W/render.py   -- koncepcja=moja widok=tor ped=1                          # ten sam kadr przy 30 km/s → tor_ped.png
"$B" -b --factory-startup --python-exit-code 1 --python $W/kontrola.py -- koncepcja=moja                                          # skrajnie, styki, budżety, jasność; bez karty
python $W/plansza.py moja                                                                                                         # wszystkie widoki, dwie kolumny
python $W/plansza.py moja start rampa tunel kolumny=3 szer=640 plik=skrot.png                                                     # dowolna lista
python $W/plansza.py koncepcje=brak,moja,inna rampa tunel                                                                         # wiersz = widok, kolumna = koncepcja
```

- Jeden proces = jeden widok. Wynik: `.tmp/blender/tor21/<koncepcja>/<widok>.png` i `.json` (czasy, próbki, pamięć karty, jasność). `zapis=blend` odkłada też scenę do obejrzenia, `gpu=0` liczy na procesorze, `limit=` to najdłuższy czas próbkowania w sekundach (domyślnie 42).
- Czas całego polecenia bez kolejki i bez koncepcji: obraz końcowy 6–21 s (render 2–14 s, najdłużej `tunel` i `rampa`), próba 1280 px przy 32 próbkach 4–20 s, kontrola 6 s, a przęsło z setkami rur w przekroju do 20 s (postęp widać po miejscach). Ciężka koncepcja (krajobraz) potrafi dodać minutę, a kolejka na kartę kilka minut.
- W pamięci stoi naraz jedna scena na całym komputerze (`blokada.MiejsceBudowy`, zmienna `TOR21_SCENY`), kolejne czekają przed budową. Uruchamiaj więc rendery po kolei, nie kilka naraz.
- Karta jest wspólna: `render.py` sam czeka na blokadę `.tmp/blender/tor21/gpu.lock`. Własny skrypt z renderem GPU też musi ją brać: `from blokada import Blokada; with Blokada(): …`. Uruchamiaj w tle albo z limitem kilku minut, bo kolejka bywa dłuższa niż render. Wpis po zakończonym procesie, pusty albo nieczytelny znika sam (dwa ostatnie po 10 s).
- Praca na kopii: zmienne `TOR21_DANE` (dane z eksportu, domyślnie `.tmp/blender/tor21/baza`) i `TOR21_WYNIKI` (obrazy, domyślnie `.tmp/blender/tor21`).

## Widoki

| Widok | Miejsce | Kadr | Co widać |
|---|---|---|---|
| `start` | `koniec_a` | **dzisiejsza gra** | Atlas w kanale 2,9 km przed końcem miasta A |
| `tor` | `odkryty` | niski | km 1000 |
| `tor_bok` | `odkryty` | zdjęcie | Atlas i tor z zewnątrz, trzy czwarte |
| `czolo` | `czolo_b` | niski | 29 km przed miastem B |
| `czolo_orbita` | `czolo_b` | zdjęcie | całe czoło miasta B z ukosa |
| `tunel` | `centrum` | niski | 18,8 km przed Koroną |
| `rampa` | `centrum` | niski | okręt 10,5 km przed Koroną: rozjazd pasów i otwór w dnie kanału |
| `wylot` | `centrum` | niski | km 1896,2 na rampie |
| `rampa_bok` | `centrum` | zdjęcie | rzut równoległy z przekrojem w Y = 330, km 1883,6–1902,6; lot w lewo |

Kadry wybranej trasy (koncepcja `trasa`; starsze koncepcje nie mają tych miejsc i render odmawia z komunikatem):

| Widok | Miejsce | Kadr | Co widać |
|---|---|---|---|
| `tor_grzbiet`, `tor_fabryka`, `tor_akwedukt` | `przedmiescie`, `fabryka`, `podejscie` | niski | środek odcinka: km 405, 858, 1520 (`tor` to pustka, km 1000) |
| `bok_grzbiet`, `bok_fabryka`, `bok_akwedukt` | te same | zdjęcie | z zewnątrz, ujęcie jak `tor_bok` |
| `przejscie_miasto`, `przejscie_fabryka`, `przejscie_pustka`, `przejscie_akwedukt` | te same | niski | okręt 12 km przed granicą otoczeń: km 452,2, 753,0, 963,0, 1413,3 |
| `tunel_szybki` | `tunel_b` | niski | km 1834, pełna prędkość, 7 km przed zmianą muszli w nawę |

Dodatkowe, poza planszą domyślną: `platforma` (Atlas w uchwytach, trzy czwarte od przodu i z dołu, jacht na sąsiednim pasie), `ruch` (wysokość burty Atlasa, jacht w połowie wyprzedzania, planeta w tle), `korona` (centrum z góry; z kanału Korony nie widać), `krawedz_a` i `krawedz_b` (krawędzie miast z góry), `sciana_a` i `sciana_b` (przekrój miasta od strony kanału).

Kadry:

- **Dzisiejsza gra** — ustalony stan `stepCameraRigRing` w otwartym kanale (`ciasno` = 0): oko 3654 m od celu, 1635 m nad osią, 22° w dół; przy największym oddaleniu 4503 m i 2015 m. Tylko `start`.
- **Niski** — oko 3249 m od celu. Kod kamery ma ten kadr dla ciasnych miejsc, ale lot przez odkryty tor, tunel i rampę nie istnieje, więc jest to **tryb do zrobienia w kodzie lotu**. Strop kamery: 650 m nad osią na odkrytym, 575 m w tunelu i na rampie. Na łukach rampy ramię kamery wzniosłoby oko do 710 m, dlatego `trasa.kamera_gry` obniża wtedy strop o nadwyżkę. Oko zostaje najwyżej 575 m nad osią na całej rampie i całym zejściu, skrajnia sięga +700 (`python trasa.py` to liczy i sprawdza).
- **Zdjęcie** — ujęcie tylko do oceny wyglądu, gra go nie pokaże.

### Kadr w pędzie (`ped=1`)

Przy 30 km/s okręt przelatuje przęsło w 60 ms. `ped=1` rozmywa tor, miasto i lampy o drogę z migawki 1/120 s (250 m na odkrytym, mniej na rozpędzie, hamowaniu i rampie; `trasa.predkosc`), a oko, Atlas, platformy i statki ruchu zostają ostre. Tak wygląda ten kadr dla gracza. Zapis pod nazwą `<widok>_ped.png`, więc ostry obraz zostaje obok.

- Wszystko, co powtarza się wzdłuż toru częściej niż co 500 m, zlewa się w jednolity pas: jasne poprzeczki dają jasny dywan bez rysunku i zasłaniają planetę pod torem. Prześwity zostaw jako ciągłe szczeliny wzdłuż toru, nie między poprzeczkami.
- Pęd czyta się z linii ciągłych (szyny, listwy, krawędzie), z dużych rzeczy co 1892 m albo rzadziej i z mijanych statków.
- Rzecz, która leci z okrętem, a nie jest platformą ani statkiem ruchu, dostaje `o['z_okretem'] = True`.

### Własne ujęcie (`widok=zblizenie`)

Do oglądania szczegółów, tym samym renderem i ze statkami tak jak w kadrze. `nazwa=` to nazwa pliku wynikowego.

```sh
… render.py -- koncepcja=trasa widok=zblizenie nazwa=gniazdo z=platforma px=1330,790 fov=13        # powiększenie miejsca kadru: piksele obrazu 1920 × 1080, dojazd= w metrach
… render.py -- koncepcja=trasa widok=zblizenie nazwa=wspornik m=podejscie oko=-900,-300,-200 cel=0,1200,-700 fov=45 okret=brak     # x po łuku, z od osi pasów bocznych
```

### Widoki z modułów

`statki.py` i `przyroda.py` mogą dodać własne widoki. `widok=<nazwa>`, którego nie ma w `trasa.py`, uruchamia funkcję `kadr_<nazwa>()` z pierwszego z tych modułów, który ją ma. Funkcja nie bierze argumentów i oddaje słownik taki jak `trasa.widok()`:

| Klucz | Znaczenie |
|---|---|
| `miejsce` | nazwa miejsca (`trasa.MIEJSCA`), wymagane |
| `oko` | punkt sceny, wymagany (`trasa.punkt(x, y, z)`) |
| `cel` albo `przod` | punkt, na który patrzy kamera, albo wektor kierunku; jedno z dwojga wymagane |
| `gora`, `fov` | domyślnie (0, 0, 1) i 50° w pionie |
| `okret` | macierz 4 × 4 Atlasa (`trasa.rama`), domyślnie bez okrętu |
| `orto`, `przekroj` | szerokość rzutu równoległego [m]; płaszczyzna Y, za którą miasto jest odcięte |
| `probki`, `zywe` | liczba próbek; widok gry, z którego chwili pochodzą pojazdy |

Funkcja woła się przed budową sceny, więc tylko liczy kamerę. Statki, platformy i krajobraz stawia `zbuduj` koncepcji. Gotowe kadry gry dają `trasa.kamera_gry(miejsce, x, …)` i `trasa.z_punktu(oko, cel, fov)`.

`rampa_bok` odcina z miasta wszystko o Y > 330, koncepcję tnie płaszczyzna kamery w tym samym miejscu. Pod dnem kanału widać tylko jasną tylną ścianę kadłuba, 20 km za torem. Rampę ocenisz tu dopiero z własną geometrią i światłem.

### Porównywanie z kolumną `brak`

- `tunel` i `rampa` w `brak` mają światło pomocnicze, którego koncepcje nie dostają, więc ta kolumna jest jaśniejsza niż pusty kadłub naprawdę. Plansza dopisuje przy nich „światło pomocnicze”.
- W `start` ciemna plama w środku kadru to pusta działka po Arkadii (niżej), a nie część koncepcji.
- W `tor` i `czolo` około 60% pikseli jest prawie czarnych, bo to niebo. Próg jasności dotyczy tylko widoków `tunel` i `rampa`.
- Obraz bez pomiaru jasności pochodzi sprzed zmiany krawędzi i kadrów. Plansza podpisuje go „STARY OBRAZ”: wyrenderuj go ponownie.

## Koncepcja

Plik `scripts/blender/tor21/koncepcje/<nazwa>/koncepcja.py` z funkcją `zbuduj(miejsce, baza)`. Funkcja jest wołana osobno dla każdego miejsca. Moduł może podać `MIEJSCA`, czyli listę miejsc, które umie zbudować (domyślnie cztery bazowe: `koniec_a`, `odkryty`, `czolo_b`, `centrum`), i `WIDOKI_JASNOSCI`, listę widoków, których jasność mierzy kontrola. Wszystko trafia do kolekcji „Koncepcja” (robi to `baza.postaw` i `baza.swiatlo`). Działający przykład: `koncepcje/proba-dobra`.

```python
import warsztat as w

def przeslo():
    w.block(0, 0, -720, 1892, 1500, 80, w.graphite, 40, 12)
    o = w.czesc('Przęsło toru'); o['rodzaj'] = 'przeslo'
    return o

def zbuduj(miejsce, baza):
    if miejsce == 'odkryty':
        baza.postaw(przeslo(), [(x, 0, 0) for x in baza.przesla_od_do(-60000, 160000)])
    if miejsce == 'centrum':
        baza.wytnij_rampe()
```

Współrzędne miejsca: metry, `x` po łuku od początku miejsca w kierunku lotu, `y` od osi kanału na zewnątrz, `z` w górę.

| Miejsce | x = 0 | Dane miasta |
|---|---|---|
| `koniec_a` | krawędź 302,713 km (granica przęsła 160) | x < 0 |
| `odkryty` | km 1000 | brak |
| `przedmiescie`, `fabryka`, `podejscie` | km 405, 858, 1520 | brak, z ruchem na pasach |
| `czolo_b` | krawędź 1623,300 km (granica przęsła 858) | x > 0 |
| `tunel_b` | km 1834 | sam kadłub, bez miasta |
| `centrum` | Korona, 1900,118 km | po obu stronach |

Zejście: 302,713–362,713 km. Rampa: 1886,282–1900,118 km, w `centrum` x od −13 835 (`baza.X_RAMPY`) do 0.

Krawędzie miasta są surowym, równym cięciem z otwartym przekrojem kadłuba. Drogi i nawierzchnia kończą się na krawędzi, a dom, wieża, skwer czy pojazd, którego obrys ją przecina, znika w całości, razem ze swoim szkłem i z tym, co stoi na jego tarasach. Czoło, portal i zakończenie dorabia koncepcja.

Przy obu krawędziach zostaje pusta działka z rysunkiem posadzki, widoczna w `start`, `krawedz_a` i `krawedz_b`. W dzisiejszej grze stoi tam budowla Arkadia, około 1700 × 750 m i 550–690 m wysokości: przy A ze środkiem w x −416, y −2854, przy B w x 271, y −2852, grunt na Z = −420. To miejsce ma zająć czoło miasta albo krajobraz.

### Funkcje `baza`

- `postaw(część, [(x, y, z), …])` — instancje w ramie osi lotu: `z` liczone od osi, z pochyleniem na rampach. `na_osi=False` — `z` bezwzględne, bez pochylenia (czoło miasta, wszystko przy kadłubie). `z_pasa=baza.Z_TUNELU` — `z` od osi pasów bocznych, które biegną prosto także tam, gdzie pas główny schodzi albo wspina się rampą. Zawsze instancje, nie kopie siatek.
- `przesla_od_do(x0, x1)` — środki przęseł w siatce ringu, co 1891,96 m. Granice przęseł leżą na krawędziach miast, więc pierwszy środek jest 946 m od krawędzi.
- `kolekcja_ruchu()` — kolekcja „Ruch” na statki i platformy małe; kontrola nie szuka w niej naruszeń skrajni. `postaw(…, kolekcja=baza.kolekcja_ruchu())` stawia tam instancje.
- `os_lotu(km)` → `(z, pochylenie)`; `rama(miejsce, x, y, z)` → macierz 4 × 4; `punkt(x, y, z)` → punkt sceny.
- `wytnij(x0, x1, y0, y1, z0, z1, opis)` — usuwa fragment miasta. `z0` i `z1` mogą być parami (wartość na początku i na końcu odcinka), wtedy pudło jest skośne. Koncepcji nie tnie.
- `wytnij_rampe()` — wycina w dnie kanału najmniejszy otwór dla skrajni pasa głównego i oddaje jego (x0, x1); `otwor_rampy()` tylko liczy. Oba, tak jak `X_RAMPY`, działają w układzie bieżącego miejsca.
- `swiatlo(x, y, z, moc, rozmiar, barwa, kierunek)` — prawdziwa lampa. Potrzebna głównie w tunelu: kadłub od środka jest prawie czarny, a lampy pomocnicze w `tunel` i `rampa` świecą tylko przy `koncepcja=brak`.
- `uwaga(tekst, blad=False)` — komunikat koncepcji: konsola, json i plansza, a w kontroli ostrzeżenie albo błąd.
- `S.ped` — czy render idzie z `ped=1` (rzecz, która w pędzie ma się zlać w smugę, można zbudować od razu gładką).
- `czesc(nazwa, wierzchołki, ściany, [(r, g, b, kod), …])` — część z własnych list, gdy warsztat nie wystarcza.
- `S.miejsce`, `KROK`, `KM_A`, `KM_B`, `KM_KORONY`, `SKRAJNIA`, `X_STYKU`; w `baza.trasa` także `PASY`, `SKRAJNIA_PASA`, `PLATFORMY`, `BOK_TORU`.

### Rampy

Oś lotu na rampach jest zakrzywiona. Prosty odcinek 1892 m odchodzi od niej w środku o 14–50 m, więc przęsło toru z krawędzią na granicy skrajni wejdzie w nią na rampie. Rampę składaj z krótszych odcinków (w próbie 473 m) albo zostaw zapas.

W `centrum` oś przebija dno kanału: bez `baza.wytnij_rampe()` kontrola zgłasza, że kadłub zostaje w skrajni od x −12 020 do −7970. Pasy boczne zostają pod dnem i otworu nie potrzebują.

## Statki i platformy: `import statki`

Ten sam ruch we wszystkich koncepcjach, różnią się platformy. Pełny opis z przykładem jest na początku `statki.py`, wzór wywołań w `koncepcje/proba-ruch` (jej wygląd to tylko sprawdzian zestawu).

```python
import statki
UCHWYT_Z = -150                                    # najniższy punkt statku nad osią pasa bocznego

def platforma_mala(nazwa, kierunek):               # nazwa: jacht, liniowiec, kurier, fregata, niszczyciel; osobna siatka na każdą parę
    k = statki.kadlub(nazwa, UCHWYT_Z, kierunek)   # kadłub w układzie platformy: k.lo, k.hi, k.spod(…), k.burta(…), k.szczeka(…)
    …
    return w.czesc(f'Platforma {nazwa} {kierunek}')

def zbuduj(miejsce, baza):
    statki.ruch(miejsce, platforma_mala, UCHWYT_Z)
    statki.platforma_okretu(miejsce, platforma_duza())   # dokładnie pod Atlasem renderowanego widoku, z pochyleniem rampy
```

- Układ platformy: +X dziób statku, +Y kosmos, +Z góra, zero na osi pasa. Dla `kadlub('atlas')` oś statku jest osią lotu.
- W `spod`, `burta` i `szczeka` podawaj pełne połowy wymiarów poduszki albo szczęki i zostaw 0,5 m odstępu. Szczękę obróć o oddane nachylenie (klasa `obrot` w `proba-ruch`).
- Wymiary modeli w metrach (długość × szerokość × wysokość) wynoszą dla jachtu 437 × 175 × 112, liniowca 634 × 107 × 201, kuriera 64 × 24 × 18, fregaty 167 × 51 × 43, niszczyciela 325 × 134 × 81, pancernika 711 × 312 × 240 i Atlasa 1698 × 594 × 376. Kurier potrzebuje własnej platformy z kołyską.
- Na pasie pod prąd platforma jest odbita w X, więc napisy na niej wychodzą lustrzane.
- `kontrola.py` sprawdza, czy platforma nie wchodzi w kadłub. Nie sprawdza, czy statek w ogóle na niej stoi: to oceń z obrazu.

## Modelowanie: `import warsztat as w`

Pomocnicy z `r01-warsztat.py`, `r01-terra-nova.py` i `r01-orbita.py`, w metrach. Nie wczytuj tamtych plików wprost, bo czyszczą scenę.

| Funkcja | Działanie |
|---|---|
| `w.block(x, y, z, szer_x, gł_y, wys, mat, ścięcie=0, faza=0)` | bryła ze ściętymi narożami; `z` = spód |
| `w.beam(a, b, grubość, mat, d=None, n=4)`, `w.line([punkty], grubość, mat)` | belka, łamana |
| `w.drum(x, y, z, r, wys, mat, n=16, rt=None)`, `w.cyl_y(x, y, z, r, dł, mat)` | walec pionowy (z promieniem góry), walec w osi Y |
| `w.hull(obrys, warstwy, mat)` | wyciągnięcie obrysu XY warstwami |
| `w.tarcza_xz([punkty x, z], y, grubość, mat, faza=0)` | profil w płaszczyźnie XZ, lico w +Y |
| `w.roundbox(…)`, `w.pion(…)` | bryła zaokrąglona, filar |
| `w.napis(tekst, x, y, z, wys, mat, deck=False)`, `w.znak(x, y, z, wys, mat)` | litery i godło |
| `w.czesc(nazwa)` | zamyka bufor: obiekt ze wszystkiego, co dodano od poprzedniego wywołania |
| `w.nowy_kolor(nazwa, (r, g, b), kod)` | własna barwa liniowa z kodem alfy |

### Napisy

Znaki: `A–Z`, `0–9`, spacja, `-`, `.`, `/`. Polskich znaków diakrytycznych nie ma, małe litery stają się wielkimi, nieznany znak przerywa skrypt z listą dostępnych (`w.ZNAKI`).

- (x, y, z) to środek napisu, `wys` wysokość liter. Znak zajmuje 0,9 wysokości, więc napis z n znaków ma około 0,9 · n · `wys` szerokości.
- Domyślnie litery stoją na ścianie zwróconej w +Y (od planety) i czyta się je z tamtej strony; tekst biegnie ku −X. Lico jest na `y`, bryła liter wystaje ku patrzącemu.
- `deck=True`: litery leżą na pokładzie, czytane z góry, ich górna krawędź wskazuje planetę (−Y).
- Na innej ścianie (na przykład czole miasta zwróconym w −X): zamknij napis osobnym `w.czesc` i obróć kopię.

### Materiały

Jeden wspólny materiał jak w grze: barwa plus kod w alfie.

| Kod | Powierzchnia | Materiał warsztatu |
|---|---|---|
| 0 | metal, ceramika | `porcelain`, `champagne`, `bone`, `steel`, `titan`, `graphite`, `ochre`, `patina`, `void` |
| 0,06 | posadzka | `slab` |
| 0,11 | żółć przemysłowa | `signal` |
| 0,17 | mosiądz | `brass` |
| 0,23 | blacha perforowana | `vent` |
| 0,35 | fasada z oknami | `glazing` |
| 0,47 | szkło oranżerii, malowane | `szklo_ogrodu` |
| 0,471–0,474 | przezroczyste szkło gry (niżej) | `szyba`, `szyba_b`, `szyba_c`, `galeria` |
| 0,61 | ciepłe kabiny, świeci | `soft` |
| 0,81 | ciepła listwa, świeci | `strip` |
| 0,85 | oprawy, świeci | `polar` |
| 0,89 | godło i litery, świeci | `enamel` |
| 0,925 | plazma, świeci | `scuk` |
| 1,0 | cyjan, świeci | `aqua` |

### Szkło

Ten sam przepis co w grze (`src/3d/szklo/szkloTSL.js`, reguła `.claude/rules/szklo.md`): tło za szybą zostaje ostre, odbicie rośnie pod ostrym kątem, szyba nie rzuca cienia. Wzór użycia w trzech miejscach: `koncepcje/proba-szklo`.

- `w.tafla([punkty], w.szyba, na_zewnatrz)` dodaje jeden arkusz bez grubości z normalną na zewnątrz. Nie rób szyby z `w.block`: pudło to sześć szyb jedna za drugą. W trasie jest też `siatki.tafla`.
- `szyba` na dachy ogrodów Grzbietu, `galeria` (jaśniejsza, mocniej odbija) na pasaż Akweduktu i hale w stalowych ramach, `szyba_b` na wielkie okna studni w tunelu, `szyba_c` przydymiona.
- Tafle tnij na żebrach i słupach. Konstrukcja to zwykłe bryły, 1–3 m od tafli albo przez nią na wylot, nigdy w tej samej płaszczyźnie.
- Za szybą musi być oświetlone wnętrze: posadzka, zieleń albo pokoje i ciągła listwa `strip` pod stropem. Bez tego widać czarną dziurę.
- Zwykłe okna w ścianach zostają malowane (`w.glazing`).
- Szyba to osobne trójkąty z kodem 0,471–0,474 i własnym materiałem „TN • szyba…” z polem `szklo`, więc przy eksporcie da się je wydzielić do osobnego rysunku. Liczą się do budżetu części.

### Kody zajęte

Kody 0,28 i 0,70 są zajęte przez logikę ringu, więc nie używaj `w.alert`. Kody 0,26 (pas sterowni), 0,41 (ściana techniczna) i 0,44 (witryna) mają budowle ringu (`r01-technika.py`), materiał toru ich nie zna. Części świecące naprawdę oświetlają otoczenie. Rytm świateł na torze: rzadziej niż co 1892 m albo linia ciągła.

## Kontrola

Oznacz obiekt zwrócony przez `w.czesc`:

- `o['rodzaj']` = `przeslo`, `wyroznione`, `czolo`, `tunel`, `rampa` albo `platforma` — budżet i reguły części z kontraktu. Inna wartość to błąd, brak wartości — ostrzeżenie.
- `o['rozmiar']` = `duza` albo `mala` — tylko platforma; bez tego rozmiar wynika z pasa (przy osi głównej duża, na bocznych mała).
- `o['poziom']` = 0, 1 albo 2 — poziom szczegółów (blisko, średnio, daleko).
- `o['przeslo'] = True` — sam sprawdzian styku dla części bez rodzaju.
- `o['schowana'] = True` — platforma pod dnem kanału po wypuszczeniu okrętu. Można ustawić na części albo na tym, co oddaje `baza.postaw`, gdy ta sama siatka stoi też na torze. Kontrola nie mierzy wtedy jej wysokości względem osi, ale wymaga, żeby nie wchodziła w skrajnie.
- `o['szyny'] = True` — wspólne szyny trasy: porównywane tylko z szynami, na każdej granicy, a wierzch odkrytych i tunelowych musi być ten sam.
- `o['otoczenie'] = 'nazwa'` — styk sprawdzany tylko z tym samym otoczeniem, więc na granicy odcinków przekrój może się zmienić.
- `o['graniczna'] = True` — kotwica albo zamknięcie: jej końce mogą się różnić, ale koniec od strony własnego otoczenia musi do niego pasować.
- `o['przenikalne'] = 'powód'` — pole siłowe i podobne, pomijane w skrajni i wypisane w wyniku.

Kontrola rozpoznaje część po nazwie razem z geometrią, kodami barw, rodzajem i poziomem. `zbuduj` jest wołane osobno dla każdego miejsca, więc ta sama nazwa może w każdym oznaczać inną siatkę i nie musisz wymyślać różnych. Pierwsza napotkana wersja zostaje w wyniku pod samą nazwą, następne dostają dopisek z miejscem, na przykład „Przęsło toru [odkryty]”, a każda jest sprawdzana osobno.

Rodzaj na zejściu i pod rampą:

| Miejsce | Pas główny | Pasy boczne (`z_pasa=baza.Z_TUNELU`) |
|---|---|---|
| Zejście, 302,7–362,7 km | `przeslo`, także krótsze odcinki | `przeslo` |
| Rampa, 1886,3–1900,1 km | `rampa` | `rampa`: kontrakt liczy je do budżetu rampy |

Kontrola mierzy pasy boczne od ich własnej osi, więc rodzaj zmienia tylko budżet i sprawdzian styku. `rampa` na zejściu też przejdzie, bez sprawdzianu styku; wtedy oznacz tak i pas główny, i boczne albo same boczne zostaw jako `przeslo`.

Co jest sprawdzane:

| Reguła | Zakres |
|---|---|
| Skrajnia główna | \|Y\| ≤ 1000, Z −450…+700 od osi lotu, z pochyleniem |
| Skrajnie pasów bocznych | Y = ±1550, \|ΔY\| ≤ 300, Z −250…+300 od −3600, prosto: odkryty tor, oba czoła, tunel i odcinek pod rampą |
| Miasto w skrajniach | kadłub i przęsła po wycięciach koncepcji, dokładnie z krawędziami wycięć |
| Platformy | wymiary z kontraktu, położenie w bok (duża ±450 m od osi głównej, mała w skrajni swojego pasa); platformy i statki z kolekcji „Ruch” mogą stać w skrajni |
| Kolekcja „Ruch” | tylko platformy i rzeczy bez rodzaju; literówka w rodzaju to błąd |
| Szerokość toru | \|Y\| ≤ 2900: wszystko na odkrytym, w innych miejscach części `przeslo`, `wyroznione`, `tunel`, `rampa` |
| Styk X = ±946 | równe przekroje końców części; na każdej granicy przęseł koniec jednej strony pasuje do początku drugiej; przęsła i segmenty o tym samym składzie pasów pasują do siebie wszędzie |
| Przerwa w torze | ostrzeżenie „brak przęsła N”, gdy między dwiema częściami toru albo tunelu jest ponad 200 m pustki; pas główny i boczne osobno, rampa i czoło ją wypełniają; celową przerwę pomiń |
| Uwagi koncepcji | `baza.uwaga(…)`: brak modułu otoczenia to ostrzeżenie, moduł z błędem to błąd |
| Budżet | każda siatka i suma na część: wszystko na jednym przęśle (zwykłe i wyróżnione razem, osobno wypisane same szyny), całe czoło, najcięższe 13,8 km rampy, wszystkie części jednej platformy |
| Kadłub | nic nie wychodzi pod spód ani przez ściany kanału |
| Barwy | brak atrybutu „Color”, kody zajęte |
| Jasność | ostrzeżenie, gdy `tunel` albo `rampa` (w trasie także `tunel_szybki`; obraz z `ped=1`, jeśli jest) ma średnią poniżej 0,16 albo co najmniej 30% pikseli poniżej 0,03 |

Styk porównuje obrys przekroju, a nie podział na bryły: ściana z jednej bryły pasuje do takiej samej ściany z dwóch. Gdzie płaski tor sąsiaduje z zejściem albo rampą, porównywane są osobno pas główny (|Y| < 1000) i pasy boczne (|Y| > 1255). Granice części co najmniej 400 m, które wypadają w środku przęsła (na przykład połówki po 946 m), też są mierzone, ale różnica daje tylko ostrzeżenie.

Część o rodzaju `przeslo`, `wyroznione` albo `tunel`, która leży cała wewnątrz przęsła, nie potrzebuje styku, jeśli jest krótsza niż 1700 m. Od 1700 m kontrola uznaje ją za całe przęsło, które musi sięgać od −946 do +946. Listwę na prawie całą długość zrób więc na pełne 1892 m albo dodaj do siatki przęsła.

Części platformy o tej samej wielkości, na tym samym pasie i poziomie, które po X nakładają się albo dzieli je najwyżej 200 m, to dla kontroli jedna platforma. Osobne platformy ustawiaj dalej od siebie.

Budżet siatki krótszej niż przęsło liczy się razem z innymi na tym samym przęśle, więc dzielenie przęsła na części go nie zmienia. Jasność pochodzi z ostatniego renderu (wartości gotowego PNG 0–1, wagi Rec. 709), dlatego po zmianie świateł najpierw wyrenderuj widok, potem uruchom kontrolę. Mały obraz zawyża wynik (`rampa` w `proba-dobra`: 0,29 przy 640 px, 0,26 przy 1920 px), więc blisko progu mierz obraz końcowy.

`miejsca=fabryka,tunel_b` sprawdza tylko wybrane miejsca (szybka próba, nie zamiast pełnej kontroli). Koncepcja, która poda przekroje kling w `BRYLA_SZYN`, dostaje też sprawdzian całych przęseł: czy otoczenie trzyma każdą klingę i czy posadzka tunelu jest pełna (dziura od 3 m to błąd, węższa szczelina ostrzeżenie). Części „Ekran …” muszą mieć jeden arkusz licem ku torowi i UV z kontraktu. Bryły zwrócone ścianami tyłem na zewnątrz dają ostrzeżenie: w Blenderze tego nie widać, w grze tak.

Wynik w konsoli i w `.tmp/blender/tor21/<koncepcja>/kontrola.json`. Kod wyjścia 1 przy błędzie, ostrzeżenia go nie zmieniają. `koncepcje/proba-dobra` przechodzi, `koncepcje/proba-zla` celowo łamie reguły.

## Odtworzenie danych od zera

Dane leżą w `.tmp/blender/tor21/baza` (miasto w `miejsca/<miejsce>/`). Gdy ich brakuje albo zmieniła się gra (samo jedno miejsce: `--miejsce tunel_b`):

```sh
node $W/eksport_bazy.mjs --od-nowa                                              # miasto, kadłub, drogi, ruch; ok. 1,5 minuty
node scripts/webgpu/planeta-wypal.mjs --nazwa terran-21 --styl terran --ziarno 21 --mapa 8192 --rzeki 2048 --out .tmp/blender/tor21/baza/planeta21   # Chrome z kolejki
python $W/mapy_planety.py                                                        # mapy barwy, wysokości i chmur
"$B" -b --factory-startup --python-exit-code 1 --python $W/atlas.py              # Atlas
"$B" -b --factory-startup --python-exit-code 1 --python $W/statki.py                                            # modele statków i ich mapy; ok. 1,5 minuty
```
