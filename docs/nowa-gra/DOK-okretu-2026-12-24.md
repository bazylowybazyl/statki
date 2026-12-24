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
- Zapowiedź i prawda: naprawa 63 s (z rozgrzewaniem i zrzutami narzędzia 70 s), wymiana ośmiu wież 115 s (120 s).

## Przegląd kodu (Astra, ten sam dzień)

Potwierdzone w kodzie i poprawione: przerwana naprawa prostowała cały szkielet za darmo, trafienia w czasie naprawy znikały, część siadała na zniszczonej podporze,
F9 cofał broń i paliwo, zużyte paliwo nie trafiało do zapisu, drony nigdy nie spawały od spodu (zły indeks), iskry ostatniej płyty ginęły, w grupie z różną bronią nie
dało się wrócić do poprzedniej, suwnica mogła zostać w powietrzu po przestawieniu okrętu. Własny przegląd dołożył dwa: wybuch w czasie naprawy rozcinał ciało i
naprawa pisała w cudze węzły, a dok przerwany w połowie wymiany zostawiał puste gniazdo. Każda poprawka ma test.

Odrzucone: okręt zgaszony przez gracza i zostawiony tak po rezygnacji (to jego wybór), zasięg wroga pamiętany na model (NPC nie zmieniają broni).

## Krytycy (Fable i Astra, na ślepo, te same kadry)

Poprawione: metale i lakiery odbijały światło tak samo, za dużo świecącego błękitu, niewidoczna złączka paliwa, tace na części bez wsporników, ramiona wiszące bez
zajęcia, przyrządy lotu i nazwy planet na scenie, okręt za ciemny na ciemnej posadzce, praca chowająca się pod panelem.

Nie ruszone, bo to model portu R01 z innej sesji: barierki zbyt wysokie przy okręcie 1,7 km, rzędy ciepłych prostokątów w ścianach czytane jak okna, prosta bryła
suwnicy i stałych manipulatorów.

## Czego nie ma

- Portfela gracza: koszt jest pokazany, nic nie jest pobierane.
- Decyzji, co ma ograniczać paliwo.
- Cienia ruszającej suwnicy na ścianach doku (na kadłubie jest).
- Doków w innych portach i dla NPC.
