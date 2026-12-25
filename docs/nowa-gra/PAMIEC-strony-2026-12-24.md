# Pamięć strony nowej gry (2026-12-24)

Zasady dla kodu: reguła `webgpu-tsl` („KOPIE NA STRONIE”), funkcje `src/3d/tsl/kopiaCpu.js`, spis siatek `src/gra/pamiec.js`. Tu są pomiary.
Narzędzie: `scripts/webgpu/pamiec-strony.mjs`. Warunki: 1920 × 1080, RTX 5080, ten sam przebieg i to samo narzędzie dla obu wersji, sterta po
wymuszonym odśmieceniu. „Przed” to kod z `main` (207f0574), „po” ma już w sobie nowe części miasta z etapu 2, więc zysk jest liczony ostrożnie.

| Sterta JS strony [MB] | Przed | Po |
|---|---|---|
| Zwykły start gry | 3579 | 1461 |
| W mieście rozrywki (x 6 km), po oddaniu kopii miasta | 3166 | 1465 |
| Z torem szybkiego ruchu, po przejeździe | — | 1531 |
| Proces strony (prywatna pamięć), start | 5504 | 2717 |
| Odśmiecanie całej sterty, 6 s postoju | 1 raz | 1 raz |
| Ile V8 liczy do pułapu (8590) | 6549 | 4305 |

Ten sam kod raz z oddawaniem kopii, raz bez (`przeladuj !kopie`), osobny przebieg: 3388 → 1728 MB po starcie, 3555 → 1516 MB po sześciu kadrach. W tym
pomiarze `main` też odśmiecał spokojnie (raz na 6 s), ale z zapasem 0,56 GB do progu, przy którym V8 zaczyna następne.

Koszt: na karcie przybyło buforów (1230 → 1771 MB), bo pod kurtyną idą tam geometrie, których nikt jeszcze nie rysował (okręty z panelu flot, miasto),
i doszły nowe części miasta. Ile przypada na co, nie było mierzone. Proces karty: 8,7 → 9,6 GB.

## Obraz

Sześć par kadrów z tego samego kodu (`kadry po`, `kadry przed`): dziesięć okrętów w trzech poziomach szczegółów, port, port ze Słońcem pod 30°, miasto
rozrywki, gryz Ziemi. W samym porcie różni się najwyżej 0,03% pikseli, przy okrętach 0,05%; reszta różnic to ruch (statki, Koło, woda, taśmy haseł).
Wyjątek: cienie budynków miasta rozrywki po zmianie „Światła Słońca” (niżej).

## Długie klatki na końcu przejazdu torem

- Wyjazd z tunelu (przęsło 974): 54,6–65,3 ms w czterech przebiegach na świeżej stronie. Ślad: 31–33 ms kompilacji na wątku karty, choć gra nie budowała
  żadnego pipeline'u. To kernel, którym przeglądarka sprawdza rekordy pierwszego `drawIndexedIndirect` na stronie, a pierwsze takie rysunki robi miasto
  rozrywki. `src/3d/rysunekPosredni.js` robi jeden taki rysunek pod kurtyną. Po poprawce (jeden przebieg) ta klatka zniknęła, a najdłuższa na końcu
  przejazdu ma 32,4 ms: to odśmiecanie.
- Ruszanie z peronu: 45–132 ms, raz na profil przeglądarki. Chrome kompiluje wtedy shadery do rysowania interfejsu (łuk z gradientem na kanwie 2D). Nie leży
  to w kodzie toru ani miasta. Harness startuje zawsze z pustym profilem, więc widzi to za każdym razem.

## Kto trzymał pamięć i co z nią jest

| Właściciel | Było [MB] | Zostaje | Dlaczego wolno |
|---|---|---|---|
| Geometrie dwunastu okrętów z fazą krawędzi | 440 | indeks płyt i złomu | leżą na karcie; `IndeksPlyt` zapisuje tylko indeks |
| Partie z plików GLB (normalne, barwy, wagi, numery, indeksy) | 300 | materiały | czyta je tylko budowa przy wczytywaniu; późniejszy odczyt kończy się błędem z nazwą pola |
| Pozycje partii | 90 | 0 | wycinki tej samej tablicy co trafienia |
| Pamięć zgięć płyt (same zera) | 140 | 0 | strona nie liczy trafień; w workerze powstaje przy pierwszej zgiętej płycie |
| Te same dane w workerze fizyki (policzone) | 530 | materiały | worker nie rysuje |
| Tablice w domknięciach workera fazy (Atlas) | 35 | 0 | obsługa wyniku jest osobną funkcją |
| Wiązania buforów storage w three | 100 | 0 | łata `Core3D._lekkieWiazaniaStorage`: `_buffer` był drugą referencją do oddanych tablic |
| Siatki ringu, portu i Ziemi | 240 | 26 (port R01) | spis w `src/gra/pamiec.js`; port zostawia pozycje i indeksy do cienia architektury |
| Dworce | 100 | 20 | procesor liczy cień tylko ze średnich modeli |
| Tor (gdy włączony) | 410 | 0 | po budowie czyta same pudła |
| Plan miasta, atlas domów, maski Ziemi, dachy, plik przęseł | 155 | 22 | tekstury oddają dane po wysłaniu; widok tablicy trzymał cały plik |
| Arkusze blachy i biur (dziesięć kopii), obrazki drzew (trzy pary) | 130 | 0 | jedna tekstura na stronę |

Co zostaje w największych kawałkach: dane trafień okrętów (260 MB: pozycje, trójkąty proste i zagięte, wagi), indeksy płyt i złomu (130), pole Planety 21
(60), pule póz okrętów (36), taśmy haseł propagandy (17, z torem 40, bo skład zmienia nazwa okrętu i frakcja), mapa cienia dworca (17).

## Błędy z pierwszego etapu

Naprawiony: siatka łuku portu R01 oddawała także pozycje. Cień architektury portu liczy się z nich od nowa, gdy zmieni się wysokość światła Słońca (przełącznik F2
„Światło Słońca” i zejście ku Lunie), więc łuk przestawał wtedy rzucać cień.

Otwarty: mapa cienia miasta rozrywki po oddaniu kopii nie przelicza się po zmianie „Światła Słońca”. Cienie budynków zostają w dawnym kierunku. Gotowa łata
i test czekają u właściciela zestawu (`KONTRAKT-miasto-rozrywki-w-grze.md`, „Prośby między częściami”).
