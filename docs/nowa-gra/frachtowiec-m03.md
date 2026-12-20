# Frachtowiec Terra Novy M w zatoce M03

Model przeładunkowy jest samodzielnym wariantem w `assets/terra-nova/frachtowiec-m03/`. Źródłem jest istniejący TN M z czterema przęsłami. Obie połówki oryginalnego klina z lampami i wlotem obracają się o 12° wokół osi Y przy kabinie. Chwytak wysuwa się dopiero po ich otwarciu. To odpowiada szkicowi Szymona. Kąt, wymiary sworznia i układ pomocniczego stanowiska dobrano do modelu.

## Pliki i użycie

| Plik | Zawartość |
| --- | --- |
| `TN-M-M03.blend` | Kompletny pokaz z materiałami i teksturami w pliku. Blender 5.2, 24 kl./s, klatki 1–768. Spacja uruchamia cykl. Znaczniki przełączają kamery. Kolekcje 06 i 09 zawierają osprzęt stanowiska. Kolekcja 08 zawiera burty. |
| `TN-M-M03_LOD0.glb`, `_LOD1.glb`, `_LOD2.glb` | Sam statek z gniazdami, 22 wymiennymi skrzyniami i animacjami klina, teleskopu, szczęk, luków i obu burt. Kontenery pozostają w gniazdach do czasu przejęcia przez suwnicę lub boczny wózek gry. |
| `M03-pokaz.glb` | Zsynchronizowana scena. Klip `Przeladunek_M03` obejmuje sprzęganie, otwarcie dachu, przeładunek od góry, zamknięcie dachu, przeładunek z boku i rozłączenie. |
| `M03-stanowisko.glb` | Sam sworzeń z uchwytem, tor, wózek, liny, trawersa, stół i moduł boczny. Klip `Suwnica` obejmuje oba sposoby przeładunku i ma wspólny zegar z `Cykl_M03`. Oddzielne klipy to `Odbior_gora` (140–372) i `Odbior_bok` (440–640). |
| `K03-cegla.glb`, `K03-miod.glb`, `K03-petrol.glb`, `K03-kreda.glb` | Pojedyncze kontenery do zbliżeń z narożnymi gniazdami, drzwiami i ryglami. Punkt zerowy w środku bryły. |
| `gniazda.json` | Współrzędne i obsada wszystkich miejsc, parametry sprzęgu, rozmiary, zakresy klipów i liczby trójkątów na LOD. |

## Układ dla ruchu i ringu

Wszystkie liczby dotyczą układu źródłowego TN M w Blenderze. +X wskazuje dziób, +Y lewą burtę, +Z górę. W GLB z osią Y do góry wektor ma postać `(x,z,-y)`. Przy wczytaniu przez zwykły GLTFLoader przejście do układu Blendera wymaga obrotu +90° wokół X. Nie stosować go drugi raz przy imporcie do Blendera.

- `long_haul_freighter` i `colony_liner` w `src/data/trafficHullLayouts.js` oraz `frachtowiec` z `src/okrety-szkielet/modele.js` mają ten sam układ. Lokalny punkt gry przed obrotem statku to `(0.556632*x+2.186, 0.556632*y, 0.556632*z)`. Dla lokalnej ramy względem środka masy trzeba jeszcze odjąć bieżące `d.com` z danych fizyki. Dla Blendera portu C podzielić współrzędne gry przez 1000. Długości i przesunięcia względne mnoży się wyłącznie przez skalę.
- Zgodność dotyczy położenia, gabarytów i gniazd. Nowy wariant nie zastępuje mapy płyt, szkieletu, indeksów zniszczeń ani buforów LOD aktywnego okrętu. Przełączenie na wariant przy stanowisku należy zsynchronizować z pozą kadłuba. Nie rysować dwóch kadłubów jednocześnie. W GLB wariantu do gry pominięto wieże uzbrojenia, które gra mocuje osobno.
- Warianty mają odpowiednio 33 633, 6 932 i 1 788 trójkąty z załadowanymi skrzyniami. Budżety ruchu to 34 000, 7 000 i 2 000. Dalsze poziomy upraszczają kontenery i mechanikę. LOD2 pomija podpory i pośrednie prowadnice, zachowuje osie obu części klina, pozycje chwytaka, pokryw, burt i gniazd. Przy zmianie poziomu przenieść stan oraz czas klipu. Do oglądania samego przeładunku z bliska służą źródło Blendera i pokaz GLB.
- Wariant wymaga odczytu hierarchii glTF. Statyczny wypiek `statki-glb-gry.mjs` scala części i usuwa wnętrza. Rejestry ruchu, fizyka i ring pozostają bez zmian.

## Sprzęg

Węzeł `TN_M` jest początkiem układu. Ustawić stały `DOCK_M03` współosiowo z `M03_KOLNIERZ` na tylnej powierzchni tarczy, tak aby trzpień wskazywał w stronę −X statku. W pokazie oba układy są już zestrojone. `DOCK_TCP` jedzie z drugim stopniem i po wysunięciu pokrywa się z tym punktem.

| Parametr | Wartość w układzie TN M |
| --- | --- |
| Punkt styku | (492, 0, −13,75), w ruchu po skali (276,048944, 0, −7,65369) |
| Kołnierz | Tarcza od x=486 do 492, promień 8,5. Szyjka do x=501, promień 4,4. |
| Skok | 56 wzdłuż X. Najpierw wysuw 44, rozwarcie szczęk, następnie 12 i zamknięcie na szyjce. Luz osiowy za tarczą wynosi 0,16. |
| Osie klina | `TN_DZIOB_G` w (388, 0, 38), `TN_DZIOB_D` w (388, 0, −49). Obrót wokół Y o −12° i +12°. |
| Elementy ruchome | `TN_STOPIEN_1`, `TN_STOPIEN_2`, `TN_SZCZEKA_G`, `TN_SZCZEKA_D` |

Klip `Cykl_M03` zawiera całą sekwencję statku. Do sterowania ze stanu gry są też osobne klipy `Sprzeganie`, `Otwieranie_lukow`, `Zamykanie_lukow` i `Rozprzeganie`. Klip jednorazowy zatrzymać na końcowej pozie do kolejnego rozkazu. W pokazie chwyt jest zamknięty w klatkach 96–684. Czas klatki f w cyklu to `(f-1)/24` s.

## Ładownia i suwnica

- Węzeł `SLOT_21-P-G` oznacza przęsło 2 liczone od dziobu, pozycję 1 bliżej dziobu, prawą burtę i górny poziom. Druga pozycja leży bliżej rufy. L oznacza lewą burtę, D dół. Środek skrzyni `detal__kontener-21-P-G` trafia w środek gniazda. Nazwy i liczby gniazd nie zależą od LOD.
- Skrzynia z detalami zajmuje 54 × 33 × 28, czyli 30,058 × 18,369 × 15,586 j. gry. Drzwi są od +X. Względem środka osie zaczepów leżą w (±25, ±14,5, 14). Węzły `TW_21-P-G_AL`, `AP`, `BL`, `BP` odpowiadają `TW_M03_AL` itd. A to +X, B to −X. Przy przejęciu zgrać wszystkie cztery. Zachować pozę świata przy zmianie rodzica. Te wymiary wynikają z gniazd frachtowca i nie ustalają tonażu ani standardu całej gospodarki.
- Osiem pokryw `detal__pokrywa-1-L` do `detal__pokrywa-4-P` przesuwa się o 49 na zewnątrz. Prowadnice `SZYNA_1_L` itd. mają połowę tego skoku. Zarezerwować po obu stronach do |y|=99 i pionowy tor nad każdym zajętym gniazdem. Dach otwarty w klatkach 140–356. Pionowe przejście od z=−29,75 ma co najmniej 0,36 luzu bocznego.
- Przy obsłudze od góry najpierw wyjąć górną skrzynię. Rozsunąć dwie podpory `OPORA_21-P-G_L` i `OPORA_21-P-G_P` o wartości `extras.odsunY` względem pozycji bazowej w osi Y Blendera (w GLB przeciwna oś Z). Po zakończeniu przywrócić podpory przed załadunkiem góry. Pokaz obsługuje górną skrzynię.
- Przykład rusza z (106⅓, −31, 22). Suwnica opuszcza trawersę na z=36. Po przejęciu wynosi ją na z=134 i dopiero potem zmienia y na −174. W klatkach 254–262 kontener stoi na stole z=82, węzeł `M03_ODBIOR` to jego środek na z=96. W klatce 332 wraca na podpory. Na czas przejazdu zachować wolną drogę nad pokrywami.

## Przeładunek z boku

Każda burta ma cztery przęsła. W każdym jest sześć sztywnych paneli, po trzy na górnej i dolnej prowadnicy. Przy zamkniętym dachu otworzyć wybraną burtę. Można wtedy wysunąć dolny kontener przy obsadzonym górnym gnieździe, bez ruchu podpór. Przykład w pliku blend i GLB pokazuje obie burty i obsługę prawej. Zarezerwować przestrzeń dla stołu i wycofanego wózka do |y|=179 oraz co najmniej 36 po każdej stronie osi gniazda w X. Stanowisko podprowadzać do odpowiedniego miejsca od strony zewnętrznej.

| Klatki całego cyklu | Czynność |
| --- | --- |
| 400–440 | Oddzielne klipy `Otwieranie_burty_P` i `Otwieranie_burty_L`. Panele `BURTA_P_2_G1`…`G3` zbierają się na z=43, `D1`…`D3` na z=−36,8. Wolny zakres wysokości od −31,025 do 37,225. |
| 440–474 | `M03_BOK_CHWYTAK` podjeżdża na szynach do `22-P-D` przy y=−47,5. |
| 482–526 | Wózek wyciąga skrzynię wzdłuż −Y o 100 z (49⅔, −31, −15,75) do `M03_BOK_ODBIOR` przy y=−131. |
| 526–554 | Cztery stopy spoczywają na rolkach na z=−29,75. Wózek odjeżdża o 8,5 i po chwili wraca. |
| 554–598 | Powrót do tego samego gniazda. |
| 606–640 | Odjazd wózka do miejsca spoczynku. |
| 640–680 | `Zamykanie_burty_P` i `Zamykanie_burty_L`. Zwolnić sprzęg od klatki 684. |

Pojedynczy panel ma 110,8 × 0,68 × 11,55 bez nakładek. Osie zamkniętych paneli leżą na z = 3,5 ± (5,84 + 11,16 × j), gdzie j = 0, 1, 2 odpowiada elementom 1, 2, 3 licząc od styku połówek. Wartości |y| to 53,15, 51,95 i 50,75. Do sterowania niezależnego zamiast całego cyklu statku używać klipów wybranej burty o długości 40/24 s. Przy klipie `Odbior_bok` lokalne zero czasu odpowiada klatce 440 pokazu i otwartej burcie.

- Węzły `BOK_22-P-D_AG`, `AD`, `BG`, `BD` leżą względem skrzyni w (±25, −16,5, ±12,16). A to +X, B to −X, G to +Z, D to −Z. Punkty `BOK_MAG_AG` itd. należą do głowicy, stykają się z kontenerem w klatkach 474–526 i 554–606. Przy pobraniu zachować światową pozę kontenera. Zastosować ten sam mechanizm zmiany rodzica przy oddaniu. Samodzielne K03 mają punkty na obu ścianach, np. `BOK_L_miod_AG` i `BOK_P_miod_AG`.
- Aby przestawić stanowisko, wyznaczyć obrót R wokół Z. Dla P jest to 0°, dla L jest to 180°. Przesunięcie rodzica `M03_BOK` w układzie statku to `pozycja_gniazda − R × (49⅔, −31, −15,75)`. Po obrocie na lewą burtę należy zamienić A i B przy wiązaniu czterech punktów chwytaka, np. AG trafia w BG. Punkty zewnętrzne skrzyni mają wtedy lokalne y=+16,5.
- W praktyce jeden wózek zajmuje miejsce przed jednym gniazdem. Przed zmianą stanowiska wycofać głowicę. Rozstaw szyn wzdłuż X wynosi 64. Kontakt płóz z szyną jest 13,3 poniżej środka kontenera. Parametry i przykładową obsadę zapisano w `gniazda.json`.

## Odtworzenie i kontrola

Polecenia w PowerShell z katalogu repozytorium. Samodzielna scena ma spakowane tekstury. Pełna regeneracja wymaga oryginalnego `.tmp/blender/frachtowiec-tn/` z plikiem blend, teksturami i trzema eksportami M. Skrypt zapisuje wyłącznie wariant M03 i podglądy.

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender -b --factory-startup --python-exit-code 1 --python scripts/blender/frachtowiec_m03.py -- studio glb
& $blender -b --factory-startup --python-exit-code 1 --python scripts/blender/frachtowiec_m03.py -- film
& $blender -b --factory-startup --python-exit-code 1 --python scripts/blender/frachtowiec_m03.py -- film bok
& $blender -b --factory-startup --python-exit-code 1 --python scripts/blender/frachtowiec_m03.py -- stills 24 1600 Klin@1 Klin@96 Luki@140 Suwnica@256 Burty@397 Burty@440 Wyjazd@506
& $blender -b --factory-startup --python-exit-code 1 --python scripts/blender/m03_sprzeg.py
& $blender -b --factory-startup --python-exit-code 1 --python scripts/blender/m03_przeswity.py
& $blender -b --factory-startup --python-exit-code 1 --python scripts/blender/m03_burty_test.py
node --test tests/frachtowiecM03.test.mjs
```

Test sprzęgu sprawdza przecięcia siatek na 181 klatkach ruchu i położenie po zaryglowaniu. Test ładowni bada obwiednie między kluczami ruchu, 16 szybów, kieszenie podpór, kontakt z narożami i podparcie na stole. Test burt sprawdza wszystkie 32 drogi boczne przy pełnej obsadzie, ruch 48 paneli, kontakt głowicy, podpór i płóz oraz 134 przedziały ruchu. Test three.js sprawdza geometrię i odtwarzanie eksportu bez GPU. W `.tmp/m03/` powstaje film `TN-M-M03-burty.mp4` (32 s) lub sam przeładunek boczny `M03-bok.mp4` (12 s).
