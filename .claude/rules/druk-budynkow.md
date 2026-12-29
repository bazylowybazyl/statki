---
paths:
  - "src/game/cityBuilder/glowicaDruku.js"
  - "src/game/cityBuilder/wnetrzaDruku.js"
  - "src/game/cityBuilder/wzrostBudowy.js"
  - "dema/budowa-miasta/drukGlowica.tsl.js"
  - "dema/budowa-miasta/wnetrza3D.js"
  - "dema/budowa-miasta/drukarki3D.js"
  - "scripts/budowa-wnetrza.mjs"
  - "scripts/budowa-obrysy-druku.mjs"
  - "src/game/cityBuilder/obrysyDruku.js"
  - "tests/cityBuilderGlowica.test.mjs"
  - "tests/budowaDrukGlowica.test.mjs"
  - "tests/budowaWnetrza.test.mjs"
  - "src/game/cityBuilder/numeryDruku.js"
  - "tests/budowaNumeryDruku.test.mjs"
  - "src/game/cityBuilder/ciagBudowy.js"
  - "src/game/cityBuilder/wyposazenieDomu.js"
  - "dema/budowa-miasta/ciag*.js"
  - "tests/budowaCiag*.test.mjs"
---

# Druk budynków pod głowicą i wnętrza widoczne podczas druku

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Wzrost stref, materiał i grunt: `grunt-miasta`, gospodarka: `gospodarka-miasta`.

## Decyzja użytkownika (2026-12-28)

„jesli budujemy robotami i leci robot od lewej do prawej to budynek powinien sie zwnoscic tylko tam gdzie jest robocik a nie po calej
dlugosci - jakbys drukowal 3d to drukuje sie tylko tam gdzie jest glowica. dodatkowo modele sa p[uste - wydmuszki - widac to na drukowaniu,
powinny miec wnetrze”.

Ten sam dzień, po obejrzeniu: „dron musi wykrywac co drukuje - przyklad kominy fabryczne - dron robi pelne pietro a nie tylko tam gdzie buduje sam
komin - jak glowica w drukarce buduje cos to robi ruchy tylko tam dgzie faktycznie musi cos wydrukowac a nie po calej szerokosci drukarki”.

## Jedna tabela przejazdów (`glowicaDruku.js`)

- OBRYSY: `node scripts/budowa-obrysy-druku.mjs` (13 s) liczy z siatek, jakie części stoją na jakiej wysokości, do `tn2/druk.json`. Uruchom go po
  zmianie modelu. Część to rozłączny prostokąt z maską 24 × 24; bliższe niż 2,5 m to jedna, na poziomie jest ich najwyżej 6 (`obrysyDruku.js`).
  Bez obrysu głowica jedzie nad całym prostokątem budynku.
- `planDruku` układa z obrysu warstwy i PRZEJAZDY, raz na zadanie. Każda część to osobny przejazd od krawędzi do krawędzi, zawsze do najbliższego końca
  najbliższej części, a między nimi przelot z wyłączoną dyszą. Komin (pole poniżej 20% rzutu) zaczyna od dwa razy grubszych warstw. Część szersza niż
  belka idzie pasami. Mały przejazd trwa ok. 0,8 s
  (`najkrotszy`), bo szybszy wygląda jak drganie; gdy brakuje czasu, warstwy kominów się łączą. Słupek albo skrzynia do 5,5 m przy dużej części
  robi się razem z nią (`drobiazg`), bez osobnego lotu. Czas warstwy zależy od drogi i szerokości, z wolniejszego z dwóch układów; łączny czas budowy narzuca `WZROST.druk` i się nie zmienia.
- `chwilaDruku(D, a, l, z)` mówi, przy jakim postępie (0…1) głowica minęła punkt, a `miejsceGlowicy(D, p, slot)`, gdzie jest drukarka. Ściany, szyby,
  wnętrza, cień, żar i kurtyna biorą położenie tylko stąd. Na karcie jest lustro `drukGlowica.tsl.js`. AGENT: zmiana wzoru w jednym pliku wymaga
  zmiany w drugim, pilnuje tego `budowaDrukGlowica`.
- TABELA NA KARCIE to wiersz tekstury `tabeleDruku` na numer druku, czytany `textureLoad` bez próbnika. Wysyła się tylko przy nowej tabeli.
- KURTYNA świeci tam, gdzie pod dyszą jest materiał: 32 bity na szerokość belki (`m0`, `m1`). Belka zwęża się do części, nad którą pracuje.
- GRUBOŚĆ WARSTW: na początku po piętrze, potem łączą się po jednej, aż głowica zdąży bez pędzenia (`tempo1`, `tempo2`). Łączy się para, na której
  najmniej się traci: najpierw jednakowe pełne piętra, osobne pasy dachu i kominy na końcu (`graniceWarstw`). Nie wracaj do jednego progu dla całego
  budynku: gubił pasy dachu w dużych fabrykach. Jazda jest równa, z krótkim rozpędem (`rozped`): łagodny cosinus trzymał głowicę ponad połowę
  czasu za ścianą. Rozbiórka to ten sam ruch wstecz. Układanie trwa zwykle 0,4 ms, najwyżej ok. 18 ms, raz na model (`planyObrysow`).
- DWIE DRUKARKI mają własny podział tych samych warstw (`tory`). Druga włącza się od warstwy `od2` (idzie do zapisu), do tego czasu czeka wyżej. Długą
  część dzielą na pół, osobne rozdzielają; gdy części leżą bliżej niż 12 m, robi je jedna, a druga czeka u góry. Drugi tor przelatuje 11 m wyżej. Pierwsza na miejscu ma zawsze `slot` 0.
- Strona podaje obrys przez `ustawObrysyDruku(W, budynki.obrysDruku)`. Wysokość bierze się z siatki, bo ta z logiki bywa z obłokiem pary.
- Dom na łuku liczy się przed gięciem, droga po łuku jest wtedy zwykłym `a`.
- OPIS DRUKU leży w tablicy uniformów `opisDruku` (32 miejsca). Rekord partii ma w `iBmC.z` numer druku (0 — gotowy), a `iBmB.z` to czas startu.
  `budynki.drukuj(b, opisDruku(W, k, i))` przydziela numer, `null` go oddaje.
- NUMER NALEŻY DO GRUPY (`numeryDruku.js`): dom, budowla albo cały park (setki części, jeden numer i jeden opis). Zieleń parku dostaje `ukryty`:
  nie drukuje się i staje na końcu. Gdy numerów zabraknie, grupa czeka niewidoczna i przejmuje pierwszy wolny. AGENT: nigdy nie pokazuj wtedy
  gotowego budynku. Pilnuje tego `budowaNumeryDruku` (park, 8 domów i 40 budowli naraz).
- Budowle osobne i dawna animacja (`W.styl === 'dawny'`) rosną poziomą linią (`drukLinia`): nie przylatuje do nich drukarka.

- ULEPSZENIE: osłona chowa samą podmianę starych domów na plac. Potem jej ściany zjeżdżają do płotu 3 m (`odkrycie`, `zjazd`, `plot`), a nowe domy
  drukują się na widoku. Pełna ściana do końca druku chowała pół ulicy (zgłoszenie 2026-12-28).

## Wnętrza

- `node scripts/budowa-wnetrza.mjs` (4 s) liczy z siatek modeli przekroje do `tn2/wnetrza.json`: obrys w trapezach i skrzydła. Uruchom go po zmianie
  modelu. Pomija modele z polem `wnetrze` w raporcie, galerie `tn-hg-*` i budowle osobne `tn-bo-*`. Dziedziniec odpada, bo nie ma nad sobą dachu.
- `wnetrzaDruku.js` układa piętro z przekroju i ziarna: strop, mieszkania, korytarz, trzon; w halach słupy i belki. Granice pięter wnętrza (`pietra` tabeli)
  leżą na granicach warstw, nie okien, więc skończona warstwa odsłania pokoje ze ścianami, a nie goły strop.
- Wysokość modelu obejmuje maszty i urządzenia. Piętro kończy się pod dachem swojego skrzydła (`dach` w przekrojach), inaczej ściany przebijały dach.
- `wnetrza3D.js`: jeden rysunek na wszystkie druki, w buforze tylko bieżąca i poprzednia warstwa. Gotowe miasto nie rysuje nic.

## Ciąg budowy jednego domu (próba, 2026-12-28)

Użytkownik: „obecnie drukarki - drukuja "podstawe" to co jest "konstrukcyjne" a wyposazenie, wentrylatory, okna balkony jakies takie wszystkie rzeczy
będą w kontenerach”, „Rób jeden dom. Cały ciąg na jednym domu: druk, kontener, drony, próba prądu, światła”. Kierunek i to, czego brakuje:
`docs/miasto/CIAG-BUDOWY.md`. Przełącznik „Budowa domów: sam druk / z kontenerem (próba)” z „Pokaż” i „Jeszcze raz” czeka na ocenę użytkownika.

- PODZIAŁ (`wyposazenieDomu.js`): konstrukcja i elementy z roli wierzchołka i spójnego kawałka siatki. Modeli się nie przebudowuje. Liczy go wątek
  modeli z bliska (`tuzTn.worker.js`, `podzial`).
- PLAN (`ciagBudowy.js`): `ulozCiag` raz układa kolejność, stosy i loty, a wszystko dalej jest funkcją czasu. AGENT: nie dodawaj własnych
  zegarów ani liczników; pauza, 3×, zapis i cofnięcie działają tylko dlatego, że ich nie ma. W zapisie jest samo `W.ciag` = { k, id, t0, T, model, ziarno, od, gotowy }.
- LUDZIE wprowadzają się dopiero po próbie prądu: do chwili `gotowy` gospodarka traktuje dom jak niewybudowany (`niewykonczony` w `wzrostBudowy.js`).
- ZASADY RUCHU: element leży w kontenerze, niesie go dron, staje na miejscu. Nic nie pojawia się znikąd, nikt nie leci przez ścianę, stos maleje.
  Przód drony obsługują wprost, tył, boki i dach górą nad własnym domem.
- POCZĄTEK: ciąg rusza, gdy drukarka dostaje działkę (`przyszlyDruk`). Druk czeka na dostawę: `tickLogiki` zaczyna go nie wcześniej niż w `W.ciag.t0`,
  czyli 23 s po przydziale (`wyprzedzenie`); drukarka wisi wtedy ze zgaszoną dyszą.
- MIEJSCE I JAZDA AUTA biorą się z sieci agentów (`postojPrzedDomem` → `miejsceBudowy`, `pozaDojazdu`): prawą stroną, z jezdni na chodnik i z powrotem,
  między latarniami. Bez wolnego miejsca dom drukuje się zwyczajnie. `prostyPostoj` to to samo dla testów i podglądu.
- CHODNIK MA 5,5 m: auto, kontener (6,06 × 2,44 × 2,59 m) i dźwigowy stoją w jednej osi. Kładzie się tylko ściana od ulicy; ta od domu stoi, a jej połowa
  dachu zatrzymuje się pionowo. Auto wjeżdża POD dźwigowego i odjeżdża do przodu, po pusty cofa: szoferka nie przejdzie pod kontenerem (najwyżej 1,25 m).
- DŹWIGOWY nie chodzi chodnikiem z daleka, bo zahaczyłby o latarnie (co ok. 30 m, 0,46 m od krawężnika). Przynosi go i zabiera dron nośny (`nosnyCiagu`), a w czasie
  montażu stoi obok kontenera tam, gdzie nie ma latarni (`C.czeka`). Chwyt i odstawienie po ok. 4 s, składanie nóg 4 s.
- SKRAJNY PAS przy maszynach jest zamknięty dla aut (`pilnujPasa` w `ciagStrony.js`), ze słupkami wysuwanymi z jezdni. To stan ruchu, a nie funkcja czasu, więc pilnuje go
  każda klatka, także po cofnięciu i zmianie dróg.
- MODELE MASZYN (`ciagModele.js`): Dźwigowy, kontener z trzech części, wóz i Pierścienie z zestawu pojazdów miasta. Miejsca i chwile daje plan ciągu, ruch nóg i
  chwytaków `planRuchu.js` przeliczony na ten sam czas (`ruchyDzwigu`, `zegarDzwigu`). Bez tych modeli w zestawie rysują się bryły. Zmieniasz chwile
  dźwigowego w planie → popraw oba końce odcinka w `ruchyDzwigu`.
- PRÓBA PRĄDU idzie w sekundach prawdziwych. Przy 3× sterownik trzyma ją, aż minie `NAJKROCEJ`, inaczej `null` urywa mruganie.
- OBRAZ (`ciagBudowy3D.js`): konstrukcja i wyposażenie to dwie siatki z modelu z bliska na TYCH SAMYCH materiałach i układzie atrybutów co miasto,
  więc nie powstaje pipeline budynku. Elementy w locie przestawia procesor i wysyła tylko ich zakresy. Maszyny to jeden rysunek brył (`ciagBryly.js`).
- DOM W CIĄGU: `budynki.ustawCiag(b)` chowa go w partii i trzyma numer druku po końcu druku, bo przez puste otwory widać wnętrza (wtedy w buforze są
  wszystkie piętra). Od próby prądu rysuje go znowu miasto. AGENT: każda droga wyjścia (koniec, zburzenie, cofnięcie, wyłączenie) musi przejść przez
  `sprzatnij` w `ciagStrony.js`, inaczej dom zostaje niewidoczny, a numer druku zajęty.
- KTÓRY DOM: najbliższy środkowi kadru czekający dom mieszkalny Terra Novy, 3–7 kondygnacji, przy ulicy z chodnikiem i wolnym miejscem między latarniami. Poza tym zwykły druk.
- Poniżej 2,2 px na metr drony znikają, a okna pojawiają się na miejscu piętrami.

## Jak sprawdzić

- Ciąg: `node --test tests/budowaCiag.test.mjs tests/budowaCiagStrony.test.mjs`; na stronie `hak.ciag` (`ustaw`, `pokaz`, `jeszczeRaz`, `stats`).

- `node --test tests/cityBuilderGlowica.test.mjs tests/budowaDrukGlowica.test.mjs tests/budowaWnetrza.test.mjs tests/budowaNumeryDruku.test.mjs tests/cityBuilderWzrost.test.mjs`
