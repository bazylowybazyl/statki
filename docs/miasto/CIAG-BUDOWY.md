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
| Montaż | 11–44 s | 28 dronów: instalacje, okna i drzwi piętrami, meble loggii, balustrady, na końcu dach i lampy; dwa roboty ciągną przewód od szafki |
| Próba prądu | 5 s | piętra zapalają się od dołu, dom mruga i gaśnie |
| Światła | potem | dom ciemny, okna przybywają razem z mieszkańcami |
| Odjazd | na końcu | pusty kontener się składa, ciężarówka cofa pod niego i odjeżdża, dron nośny zabiera dźwigowego |

## Co jest zastępcze

- Prawdziwe modele dźwigowego, kontenera, wozu i robotów są podpięte (`ciagModele.js`) i pokażą się same, gdy wejdą do zestawu pojazdów. Do tego czasu, a w
  przypadku drona nośnego i małych dronów na stałe, rysują się proste bryły (`dema/budowa-miasta/ciagBryly.js`).
- Ciężarówka jedzie po prawdziwych pasach miasta, ale jako czysta funkcja czasu: nie widzi innych aut ani pieszych. Docelowo przyjedzie z cytadeli jako zwykłe auto
  (`zamowKontener` w `src/game/cityBuilder/agenciBudowa.js`), a druk poczeka na nią tak, jak już teraz czeka na dostawę.

## Stan po pierwszym przebiegu w grze (2026-12-28, 23:36)

Zdjęcia: `.tmp/druk/raport-ciag/`. Dom `tn-pz-24-n-z2` w prawdziwym mieście, 0 błędów, 0 shaderów kompilowanych w klatce, modele maszyn z boku.

- Instalacji nie było widać: biegły pod stropem, a kamera patrzy z góry. Doszły rury na podłodze i piony przy oknach; sprawdzić na zdjęciu 3.
- Zdjęcie 6 pokazuje dom PUSTY (0% mieszkańców), nie 45%: gra nadpisała udział wpisany przez narzędzie. Jasne prostokąty na szybach to były odbicia, sesja nocy już
  je usunęła. Wieczór z częścią zajętych mieszkań trzeba sfotografować od nowa (skrypt poprawiony).
- Koszt na karcie niezmierzony (pierwszy pomiar ruszył po końcu budowy).

### Do zrobienia, od najważniejszego (uwagi sesji głównej po zdjęciach)

1. RÓJ: zrobione, do obejrzenia w grze. 28 dronów, w locie 1,55 raza większe, lampa bursztynowa z elementem, turkusowa w drodze powrotnej.
2. KONTENER prawie czarny, ma być jasny, piaskowy, z napisem Terra Nova, jak na planszach Dźwigowego. Błąd światła w modelu, sesja modeli (`local_3a74269a…`) przeliczy go i podmieni pliki; w kodzie nic nie trzeba.
3. JEZDNIA: zrobione, do obejrzenia w grze. Skrajny pas przy maszynach jest zamknięty dla aut (`zamknijPas` agentów) od przydziału działki do odlotu Dźwigowego, a z jezdni
   wysuwają się słupki. Wóz z próby nadal nie widzi aut.
4. INSTALACJE: zrobione, do obejrzenia w grze. Rury na podłodze, piony przy oknach i iskra na końcu układanego odcinka.
5. KOSZT na karcie w czasie trwania budowy, 5120 × 1440, z wyłączonym regulatorem płynności. Skrypt: `node .tmp/druk/ciag-przebieg.mjs <katalog>`, kroki w `.tmp/druk/ciag.mjs`.
   Dopiero na znak sesji głównej.

Potem: modele i `planRuchu.js` w plikach gry (zwykły import w `ciagModele.js`), prawdziwy wóz `zamowKontener`, modele drona nośnego i małych dronów.

## Na później (nie w tej próbie)

Fabryki kontenerów, koszt i brak dostaw, więcej domów naraz, inne rodzaje budynków. Miejsce na to jest: lista elementów domu istnieje w danych, więc
kontener może mieć skład i cenę, a montaż może czekać na dostawę.
