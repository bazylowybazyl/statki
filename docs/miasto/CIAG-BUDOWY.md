# Ciąg budowy domu: druk, kontener, drony, próba prądu, światła

Stan na 2026-12-28: pełny ciąg na jednym domu, w grze pod przełącznikiem „Budowa domów”. Domyślnie wyłączony, czeka na ocenę użytkownika.

## Wizja użytkownika

„obecnie drukarki - drukuja "podstawe" to co jest "konstrukcyjne" a wyposazenie, wentrylatory, okna balkony jakies takie wszystkie rzeczy będą w
kontenerach. […] Przynosi dźwigowy kontener na budowe, kontener sie otwiera w srodku sa elementy […] prefabrykaty okna itp. ROj dronow uzupelnia
budynek kladzie instalacje elektryczna i hydrauliczna i jest podpiecie do pradu cala budowla mryga, potem gasnie (przeciez nie ma ludzi - jak ludzie
wchodza to sie zapala tyle ilu ma ludzi).”

## Kolejność przy 1× (razem ok. minuty; 0 to początek druku)

| Etap | Kiedy | Co widać |
|---|---|---|
| Druk | 0–10 s | sama konstrukcja, otwory okien puste, w środku wnętrza |
| Kontener | −22–11 s | dron nośny stawia dźwigowego na chodniku, ciężarówka wjeżdża pod niego, on zdejmuje kontener, ona odjeżdża; dach i ściana od ulicy się rozkładają |
| Montaż | 11–44 s | 20 dronów: instalacje, okna i drzwi piętrami, meble loggii, balustrady, na końcu dach i lampy; dwa roboty ciągną przewód od szafki |
| Próba prądu | 5 s | piętra zapalają się od dołu, dom mruga i gaśnie |
| Światła | potem | dom ciemny, okna przybywają razem z mieszkańcami |
| Odjazd | na końcu | pusty kontener się składa, ciężarówka cofa pod niego i odjeżdża, dron nośny zabiera dźwigowego |

## Co jest zastępcze

- Prawdziwe modele dźwigowego, kontenera, wozu i robotów są podpięte (`ciagModele.js`) i pokażą się same, gdy wejdą do zestawu pojazdów. Do tego czasu, a w
  przypadku drona nośnego i małych dronów na stałe, rysują się proste bryły (`dema/budowa-miasta/ciagBryly.js`).
- Ciężarówka jedzie po prawdziwych pasach miasta, ale jako czysta funkcja czasu: nie widzi innych aut ani pieszych. Docelowo przyjedzie z cytadeli jako zwykłe auto
  (`zamowKontener` w `src/game/cityBuilder/agenciBudowa.js`), a druk poczeka na nią tak, jak już teraz czeka na dostawę.

## Na później (nie w tej próbie)

Fabryki kontenerów, koszt i brak dostaw, więcej domów naraz, inne rodzaje budynków. Miejsce na to jest: lista elementów domu istnieje w danych, więc
kontener może mieć skład i cenę, a montaż może czekać na dostawę.
