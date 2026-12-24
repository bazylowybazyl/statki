# Dok okrętu w porcie R01 — jak powstał (2026-12-24)

> Stan i zasady obszaru: reguła `.claude/rules/dok-okretu.md`. Tu jest historia, liczby i to, co świadomie zostało poza zakresem.

Prośba użytkownika: „I osobna sesje - Docki - dockowanie statku i naprawa, wymiana broni, tankowanie.” Obowiązują wcześniejsze: „nie lubie placeholderowych wynikow,
wole modele wysokiej jakosci”, budynki techniczne bez okien mieszkalnych, w próżni nic na nogach, ważne rzeczy widać w świecie.

## Dlaczego tak

- **Naprawa jako przeszczep.** Silnik belek nie umie cofać zerwań: po rozpadzie węzły zmieniają ciała, a masa i tensor są liczone z tego, co zostało. Zamiast łatać,
  dok daje okrętowi świeży szkielet z wpisanymi dzisiejszymi szkodami i cofa je na nim krok po kroku. Po naprawie masa i tensor są fabryczne co do bitu.
- **Barka zamiast magazynu w ścianie.** Pierwsza wersja wsuwała broń w ścianę. Gracz nie widział wtedy ani nowej wieży, ani starej. Na barce leżą obie.
- **Suwnica portu, nie nowa.** Rusza ta sama siatka z tym samym materiałem, więc w chwili startu nic nie mignie, a plik portu, który przerabia inna sesja, zostaje bez zmian.
- **Jeden zestaw maszyn dla wszystkich okrętów.** Miejsca chwytu wychodzą z mapy wysokości kadłuba (`brzegBurty`), więc nowy okręt nie potrzebuje żadnych danych.
- **Brak limitu mocy przy broni.** Nowa gra nie liczy bilansu energii okrętu. Panel pokazuje pobór i jego zmianę, nie blokuje wyboru.

## Liczby

| Co | Atlas | Aquila | Mars | Jacht |
|---|---|---|---|---|
| Naprawa ciężkich szkód w rdzeniu (elementów → czas) | 60 → 54 s | 152 → 92 s | 80 → 49 s | 649 → do 100 s |

- Przeszczep szkieletu 7–33 ms jednorazowo, krok naprawy najwyżej 5–10 ms (w workerze fizyki).
- Pierwszy przebieg w grze (Atlas, 1920 × 1080): 0 błędów, 0 pipeline'ów w biegu, wymiana ośmiu wież 2 min, broń po F5 została.

- Drugi przebieg (Atlas z ciężkimi szkodami: 118 płyt, 136 belek, 6 wież; 1920 × 1080, mediana klatki / karta): przed dokiem 4,8 / 1,0 ms, naprawa 5,0 / 3,0 ms,
  wymiana broni 4,9 / 2,7 ms. Sam sprzęt doku, włączany i wyłączany na zmianę w tym samym kadrze: +1,1 ms klatki, +0,3 ms karty.
- Próby na złożonym stanie (szybka kolej, nowe ściany R01, na końcu mapy planet), wszystkie bez błędów i bez pipeline'ów w biegu; przed kreską zapowiedź, po niej czas
  w narzędziu razem z postojami na zrzuty:

| Okręt | Dok | Naprawa | Wymiana broni | Klatka przy naprawie (mediana / karta) |
|---|---|---|---|---|
| Atlas | D01 | 62 / 66 s | 8 wież: 115 / 122 s | 4,1 / 3,5 ms |
| Aquila | D01 | 49 / 53 s | 2 wieże: 57 / 63 s | 4,1 / 2,5 ms |
| Mars | D02 | 42 / 46 s | 3 wieże: 71 / 78 s | 4,4 / 3,8 ms |
| Jacht | D01 | 80 / 86 s | 6 działek: 51 s | 7,9 / 2,5 ms (komputer zajęty) |

- Sam sprzęt doku (ten sam kadr z nim i bez): od 0,1 do 0,5 ms klatki, 0,2–0,6 ms karty. Gdy równocześnie szły pełne testy, cała klatka trwała 10–12 ms, z dokiem i bez.
- Zapowiedź i prawda (pierwsze próby): naprawa 63 s (z rozgrzewaniem i zrzutami narzędzia 70 s), wymiana ośmiu wież 115 s (120 s).

- Pełne testy na złożonym stanie: 7454, zaliczone 7304, pominięte 144, 5 błędów. Te same pięć jest na czystym `main` bez doku: `demaIndex` (spis dem), `hullCutPush`,
  `portBuildingSkinBake` × 2, `warpBezSkal` (gaz w skoku).

## Przegląd kodu (Astra, ten sam dzień)

Potwierdzone w kodzie i poprawione: przerwana naprawa prostowała cały szkielet za darmo, trafienia w czasie naprawy znikały, część siadała na zniszczonej podporze,
F9 cofał broń i paliwo, zużyte paliwo nie trafiało do zapisu, drony nigdy nie spawały od spodu (zły indeks), iskry ostatniej płyty ginęły, w grupie z różną bronią nie
dało się wrócić do poprzedniej, suwnica mogła zostać w powietrzu po przestawieniu okrętu. Własny przegląd dołożył dwa: wybuch w czasie naprawy rozcinał ciało i
naprawa pisała w cudze węzły, a dok przerwany w połowie wymiany zostawiał puste gniazdo. Każda poprawka ma test.

Odrzucone: okręt zgaszony przez gracza i zostawiony tak po rezygnacji (to jego wybór), zasięg wroga pamiętany na model (NPC nie zmieniają broni).

## Krytycy (Fable i Astra, na ślepo, te same kadry)

Poprawione: metale i lakiery odbijały światło tak samo, za dużo świecącego błękitu, niewidoczna złączka paliwa, tace na części bez wsporników, ramiona wiszące bez
zajęcia, przyrządy lotu i nazwy planet na scenie, okręt za ciemny na ciemnej posadzce, praca chowająca się pod panelem.

Druga tura (Fable i Astra, na ślepo, kadry Atlasa, Marsa i Aquili): obaj „nic nie blokuje wydania”. Poprawione: barka jak szkic (dysze z gardłem, żaluzje, chłodnice, szyny na
pokładzie), gładki przewód i liny jak bambus, płaskie błękitne pola, wieża bez połączenia z suwnicą, prześwietlone białe kadłuby. Same próby pokazały jeszcze: suwnicę D02
po złej stronie osi, kamerę, która w szybkiej próbie nie prowadziła do klawisza Alt, i drony zbite w kule.

Nie ruszone, bo to model portu R01 z innej sesji: barierki zbyt wysokie przy okręcie 1,7 km, rzędy ciepłych prostokątów w ścianach czytane jak okna, prosta bryła
suwnicy i stałych manipulatorów, schodki na krawędzi cieni posadzki, bardzo złote światło ścian.

## Czego nie ma

- Portfela gracza: koszt jest pokazany, nic nie jest pobierane.
- Decyzji, co ma ograniczać paliwo.
- Cienia ruszającej suwnicy na ścianach doku (na kadłubie jest).
- Doków w innych portach i dla NPC.
