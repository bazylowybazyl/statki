---
paths:
  - "src/gra/walka/efekty.js"
  - "src/gra/walka/sladyTrafien.js"
  - "src/3d/okretySzkielet/sladyTrafien*.js"
  - "src/3d/okretySzkielet/swiatloWyrw*.js"
  - "src/3d/okretySzkielet/oprawyWyrw.js"
  - "src/3d/okretySzkielet/oprawyGrodzi.js"
  - "src/3d/okretySzkielet/modulyOkretu.js"
  - "src/3d/okretySzkielet/emisjaModulow.js"
  - "src/3d/okretySzkielet/reakcjeModulow.js"
  - "src/3d/okretySzkielet/strugiModulow.js"
  - "tests/reakcjeModulow.test.mjs"
  - "tests/swiatloWyrw.test.mjs"
  - "src/3d/okretySzkielet/partia.js"
  - "src/3d/okretySzkielet/belki3D.js"
  - "src/3d/okretySzkielet/obrazOkretow.js"
  - "src/gra/kamera.js"
  - "src/ui/hitMarker.js"
  - "src/okrety-szkielet/walka/walka.js"
---

# Ślady trafień i odczucie strzałów

Przełączniki F2 działają na żywo, domyślnie są włączone. Dotyczą wyłącznie obrazu.

## Ślady trafień

**Decyzja użytkownika z 2026-12-26.** Żar płyt i belek ma być jaskrawy i poszarpany jak w pierwszej wersji. Nie wygładzać. Na płytach oba szumy materiału w P0 przesuwają brzeg żaru i sadzy o tę samą wartość `skaza` (do ±0,19 promienia). Belki mają `skaza = 0` i `brzeg = 0,55`.

`sladyTrafien` czeka na ocenę rozmiaru ran, czasu żaru i kontrastu sadzy w bitwie. Wyłączenie ukrywa ślady, F9 i pełna naprawa je czyszczą.

- `src/gra/walka/sladyTrafien.js` czyta trafienia kadłuba i naprawę doku. Pole `ZD_TRAF[14]` podaje numer płyty (−1 bez płyty). `obrazOkretow.js` obsługuje także oderwania po zderzeniach.
- Pula floty 14 MiB (`src/3d/okretySzkielet/sladyTrafien*.js`) mieści po trzy ślady w P0 na obiekt i do 16 kul na odsłoniętych belkach w ramie M. Pierwszeństwo wpisu zależy od pola plamy na pudle płyty.
- Indeks sąsiadów wyrw w P0 (`sasiedziWyrw.js`) powstaje raz na model przy budowie geometrii. Oderwanie sprawdza aktualne pozy sąsiadów, pomija płyty odpadające w tym kroku i słabsze nałożenia.
- Seria rośnie do 2,35× przed wyborem płyt. Dla szybkostrzelnych dział profil podaje promień pierwszego trafienia, a żar pozostaje lokalny. Dla ciągłej wiązki Orbisa profil podaje promień pełnej serii (78 lub 130 j.). Kolejne trafienia odświeżają żar. Odłamek stygnie w 1,55 s.
- Sadza ciężkiej broni, wyrw i serii sięga 1,3 promienia żaru. Przy pełnym kryciu sadza mnoży kolor płyt przez (0,07, 0,062, 0,056) i podnosi ich chropowatość do co najmniej 0,95. Na belkach mnożnik wynosi (0,30, 0,275, 0,26), żeby konstrukcja w wyrwie pozostała czytelna.

- Dziury w płytach i cięcia gorącą wiązką dzielą pulę i szum brzegu ze śladami (`ukladDziur`): reguła `superbronie-gry`, „Łamanie okrętów bronią”.

## Światło w wyrwach

Użytkownik zaakceptował światło w wyrwach. F2 „Światło w wyrwach” (`swiatloWyrw`) steruje alarmami, zwarciami i odblaskiem komory. `SladyOkretu` grupuje oderwania przez `WyrwyOkretu` także przy wyłączonym obrazie. W trakcie stygnięcia wybór mocowań sprawdza do 1024 belek na klatkę dla całej floty. Do 6 wyrw na okręt, 1–3 lampy w dużej wyrwie, po jednej płycie najwyżej iskry.

`swiatloWyrw3D.js` przekazuje do siatki do 64 świateł od najbliższych widocznych okrętów. Przy `d.oprawy` wybiera najbliższe odsłonięte oprawy na przypiętych grodziach (jedna próba widoczności na klatkę dla floty). Bez opraw lampy trafiają na belki. Odcięcie mocowania gasi źródło. Łuk i iskry zawsze korzystają z belek. Śmierć wygasza alarmy w 3,6 s i zatrzymuje dobór nowych. Naprawa i F9 czyszczą wpisy razem ze śladami.

`OMNI_WYRWA` oznacza w siatce alarm i odblask rdzenia. Oświetlają grodzie i belki, na pancerzu tylko osmaloną krawędź blisko źródła. Najbliższa czynna lampa świeci najmocniej, kolejne mają 38% i 24% jej mocy. Każda pulsuje od 25% do 100% we własnej fazie. Jasność klosza w kadrze bitwy stroimy osobno od plamy na metalu. Terra Nova i Bellator mają turkusowy odblask. Porównanie w F2 obejmuje zasięg czerwieni na grodzi po ostygnięciu i barwę sprawnego rdzenia.

## Reakcje modułów

F2 „Reakcje modułów” (`reakcjeModulow`) czeka na ocenę czytelności wnętrza i siły reakcji w bitwie. Działa na żywo, domyślnie włączone. Wyłączenie zatrzymuje emisję, czas serii biegnie dalej. Na Bellatorze z grodziami (`d.moduly`) wkład reaktora przejmuje odblask komory. Wspólny materiał płyt steruje turkusowym pulsem, fioletowymi szczelinami i ciepłymi oknami tunelu. Zanik okien biegnie w obie strony od trafienia w P0.

`ModulyOkretu` łączy pierwsze `ZD_TRAF[14]` i utratę części w lustrze w jedną reakcję do naprawy lub resetu. Utrata kondensatora kończy zwarcie jednym wyładowaniem. `ReakcjeModulow` zachowuje trwające reakcje, nadmiar pomija (2 na okręt, 6 na bitwę). Łuki korzystają z partii wyrw i żywych belek, światła dzielą limit 64. Krok przed pulami gazu i broni kieruje strugę ku wyrwie, używa ciśnienia dekompresji, iskier i wybuchów gry. Bez prądu emisja ustaje, po śmierci światła gasną w 3,6 s.

Kaseta korzysta z `TrafieniaRakiet.zKasety` (3–4 detonacje co 0,68 s, średnica kuli 54 j.). Długa klatka rozsuwa wybuchy. Błysk i światło pozostają przy module, także w magazynie Tempesta (`przyZrodle`). Po serii, wypaleniu paliwa albo utracie kondensatora `SladyOkretu.wypalModul` zostawia na części i najbliższych grodziach żar na 5,2 s i sadzę do naprawy. Sadza obejmuje też pociski. Znak minus przy temperaturze śladu na module zachowuje jego żar także po oderwaniu.

## Odczucie strzałów

`odczucieStrzalow` czeka na ocenę siły odrzutu, progu wstrząsu i czytelności znacznika.
`src/gra/walka/odczucieStrzalow.js` dopisuje znak po celowniku, pomijając obronę punktową. Czerwony znak wymaga ostatniego trafienia gracza w cel w kroku jego śmierci.
`src/game/wstrzasWalki.js` używa sprężyny rigu i czasu gry. Kamera sumuje przesunięcia w `cam.wstrzas`, więc promień kursora omija oba.
