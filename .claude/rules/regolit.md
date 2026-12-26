---
paths:
  - "src/game/planeta21/regolit.js"
  - "src/game/planeta21/profileRegolitu.js"
  - "src/game/planeta21/kratery.js"
  - "dema/planeta-seamless/regolitTSL.js"
  - "dema/planeta-seamless/scenaRegolitu.js"
  - "dema/planeta-seamless/krateryTSL.js"
  - "scripts/planety/siatka-lotu.py"
  - "src/gra/planeta21/planetyLotu.js"
  - "tests/regolit.test.mjs"
---

# Merkury i Luna w skali lotu: ciała bez powietrza i cieczy

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Silnik (ciągły lot z orbity do gruntu): reguła
> `planeta-seamless`; lot i lądowanie Atlasa: `naped-gry`; tabela planet z lotem i kratery Marsa: `mars-proba`.

## W grze

- F2 → Lot planetarny → „Luna · start nad kraterem Theophilus” (`luna`), „Merkury · start nad kraterem Strawiński”
  (`merkury`) oraz oba ciała ze startem przy Ziemi (`lunaSol`, `merkurySol`). Lądowanie, start i powrót działają jak na Marsie.
- Ciało bez powietrza to OPIS, a nie wyjątek po nazwie. Fizyka czyta `powietrze: 0` w `CIALA_LOTU` (`uklad.js`), obraz
  i teren pole `profil.regolit`. Następne ciało (Ganimedes, Westa…) to wiersz w `CIALA_LOTU` i `PLANETY_LOTU`, siatka
  z `siatka-lotu.py` i profil w `profileRegolitu.js`.
- Luna stoi 3000 km od środka małej Ziemi (`dodajLune`), bo w prawdziwej skali nie mieści się na orbicie z mapy gry. Jest
  wtedy zwykłym ciałem listy `uklad.planets` (cel podróży, kula trasy, radar), a mały Księżyc przy Ziemi się nie pojawia.
  Pole skał pasa sięga jej orbity, więc `strefaBezSkal` wyłącza je w kuli i strefie lądowania. Tak samo dzieje się
  przy każdym innym ciele w skali lotu, a w układzie dużych planet (`src/gra/duzyUklad.js`) przy wszystkich naraz.
  Merkury ma orbity co najmniej ×20, bo przy ×10 Słońce stałoby półtora promienia planety od niej.
- Słońce jest tylko kilka promieni ciała dalej, więc jego wysokość nad horyzontem różni się od tej z globu nawet o 20°.
  Miejsce startu ma mieć Słońce 10–32° nad horyzontem (cienie pokazują rzeźbę) i płaski grunt pod okrętem, bo trzymane F
  kończy się lądowaniem dokładnie pod startem. Oba warunki sprawdza `tests/regolit.test.mjs`, Słońce w obu układach planet.
  Ciekawe miejsce leży wtedy pod okrętem, więc `zGory` w wierszu planety ustawia na starcie wolną kamerę prawie pionowo
  (Alt oddaje zwykłą).

## Dane

- `public/assets/planety/solar/mercury/mercury_lot.bin` (15 MB) i `moons/luna_lot.bin` (20 MB) robi
  `.tmp/venv-planety/Scripts/python -I scripts/planety/siatka-lotu.py [--cialo merkury luna]` z pomiarów MESSENGER i LOLA.
  Układ bajtów jest w nagłówku skryptu: nachylenie terenu 2048 × 1024, potem współczynniki krzywej sklejanej 8192 × 4096
  (oczko 1,9 km na Merkurym, 1,3 km na Lunie). Czyta je `poleRegolitu`.
- Wysokości liczą się od najniższego punktu, a promień w `CIALA_LOTU` jest promieniem tego punktu. Silnik, kolizje i cień
  planety zakładają, że grunt leży nad zerem. `poziom` (9000 m na Lunie, 5400 m na Merkurym) to powierzchnia odniesienia
  z pomiaru: od niej panel lotu liczy WYSOKOŚĆ, a `cialo.glob` jest jej promieniem dla modelu orbitalnego.

## Grunt

- Kształt liczą dwa lustra: `probkaRegolitu` (`regolit.js`: kamera, fizyka, kamienie) i `gruntRegolitu` (`regolitTSL.js`:
  wierzchołki). Zmiana w jednym wymaga tej samej w drugim. `probka` sama wybiera regolit po profilu.
- Składają się na niego pomiar, fale (`regolit.fale`) i kratery (`regolit.kratery`). Siłę obu dodatków wyznacza zmierzone
  nachylenie: bazaltowe morza są gładkie i młode, na wyżynach kratery stoją brzeg w brzeg. Liczba kraterów zależy od
  mniejszego z dwóch nachyleń, na miejscu i w okolicy ±8 komórek (drugi kanał `p.stoki`), bo sama ściana młodego krateru na
  równinie nie jest starsza od równiny. Dorabiane jest tylko to, czego
  pomiar nie rozdziela. Kratery większe od ok. 4 km są z pomiaru.
- `oktawaKraterow` i `krateryOktawy` są wspólne z Marsem. `zatarcie` (im mniejszy krater, tym rzadziej świeży; lekko
  eliptyczny) i `odmiana` (drugi zestaw tej samej wielkości) ma tylko regolit. Bez nich liczby i kod Marsa się nie zmieniają.
- Grunt ma `sucho: true`, `susza: 1` i zera we wszystkich polach wody, lodu i roślin. `czyWoda` pyta o `sucho`, bo doliny
  mogą leżeć pod zerem. Próbki nie wolno przycinać do zera.

## Obraz

- `scenaRegolitu` zastępuje `scenaPlanety`: ta sama siatka i osie, ale tylko grunt, kamienie i głazy. Nie ma nieba, chmur,
  wody, roślin, ich wypieków, osobnej głębi gruntu ani powietrza na okrętach. `obraz.js` podstawia w ich miejsce puste
  wejścia (`NIC`). Kod śladów okrętu i pyłu innych planet pozostaje bez zmian (`profil.slady` ma tylko regolit).
- Całe światło powstaje w pikselu: gradient pomiaru, fal i kraterów do rozmiaru piksela. Kierunek Słońca liczy się osobno
  dla każdego punktu (`u.doSlonca`), bo zmienia się widocznie w obrębie kadru.
- Cienie są główną częścią wyglądu, nie ma nieba, które by je rozjaśniło. Cień gór to horyzont pomiaru w stronę Słońca,
  0,85–78 km. Cień krateru liczy się ze wzoru: droga do grzbietu wału na elipsie krateru. Porównuj go z nachyleniem form
  wyraźnie większych od krateru (`wzdluzSlonca[i - 1]`), bo podobne wielkością wycinają w cieniu kliny.
- Rzeźba w głębi kadru: pomiar czyta się filtrem anizotropowym (`pasma.anisotropy`), a fale i kratery od 0,42 długiego
  boku piksela. Filtr z całej długości rozmywa wszystko w poziome smugi, a z krótkiej zostawia migoczące kreski cieni.
- Kadłub dostaje przy gruncie prawdziwy kierunek Słońca (`SWIATLO_SLONCA.przyCiele`, pełny pod 135 km, od 310 km zero). Gra
  podnosi światło modeli o 49° nad płaszczyznę gry, a na kuli taki kierunek potrafi wypaść pod horyzontem miejsca: pokład był
  czarny, a cień na ziemi szedł w inną stronę niż światło na burcie.
- Merkury jest z natury ciemny, ale świeci mu kilka razy mocniejsze Słońce: `swiatlo.moc` 1,45 i to samo na globie
  (`cialo.jasnosc`), inaczej w przejściu zmienia się jasność.
- Z REGUŁ (F2 „Merkury” i „Luna”: „Z generatora”) barwa, noc, cień i formy od 65 m idą z kafli kuli (`tex.zestaw`, reguła `planety-z-regul`). Poniższe dotyczy wersji z mapą.
- Barwa pochodzi z mapy orbitalnej. Mapa jest ze zdjęć z wyostrzonym światłem i cieniem, więc przy zejściu znikają z niej
  plamy mniejsze od `swiatlo.rozmycie`, a jasność prowincji zbliża się do `swiatlo.szarosc` (jak przystosowanie oka).
- Przejście w glob (145–245 km): glob ma promień odniesienia, więc doliny leżą pod jego powierzchnią (Theophilus 4,7 km).
  `odsunGlebie` cofa wtedy samą głębię globu, inaczej przebija przez dna kraterów gładkimi plamami. Nie przysuwaj zamiast tego
  terenu do oka: zasłoniłby okręt, który stoi na gruncie, gdy gracz oddala kamerę. Tarcza cienia dla okrętów zostaje przy R.
- Pył spod dysz, ślad rozbicia i cień okrętu mają barwy i zachowanie z `profil.slady` (`przyGruncie.js`, `podmuch3D.js`).
  `proznia: true`: pył leci płaskimi, prostymi smugami, nie kłębi się, a dym po rozbiciu szybko się rozpręża.

## Fizyka

- Gęstość powietrza × `gestoscPowietrza(k)` w `oplyw`: przy zerze nie ma nośności, oporu, liczby Macha, grzania ani
  przeciągnięcia. Klap nie da się wysunąć, panel ich nie pokazuje. Lot ręczny (`reczny`) jest balistyczny, S oddaje zawis.
- Tarcie stóp w dobiegu × `tarcieStop(k)` (z ciężaru): na Lunie dobieg jest kilka razy dłuższy. Opór w ruchu wraku i jego
  płyt × `T.powietrze`.
- Wysokość strefy lądowania (135 km) jest wspólna ze światami z powietrzem, bo od niej zależy oddanie sterów i pion kamery.

## Sprawdzenie

- `HULLFALL_TESTY_DLUGIE=1 node --test tests/regolit.test.mjs` (dane z plików, lądowanie z orbity i powrót na obu ciałach).
- `node scripts/webgpu/regolit-gra.mjs [--tryb luna|merkury|lunaSol|merkurySol] [--lot] [--rozbicie] [--podroz]`: prawdziwa gra
  z Atlasem i HUD-em. `--lot` schodzi z orbity na sterach, ląduje i wraca nad strefę (kod 1 przy rozbiciu, błędzie konsoli
  albo pipeline'ie w klatce).
- `node scripts/webgpu/mars-gra.mjs --start luna|merkury [--szybko] [--kadry start,dno,…]`: zrzuty. `--szybko --zgodnosc`:
  wysokość gruntu z karty kontra fizyka (kod 1 powyżej 2 m). Kadry obu ciał są w `KADRY_CIAL`.
- `node scripts/webgpu/wgsl-planety.mjs --tryby regolit`: shadery bez karty, limity na etap.

## Czego nie ma

- Baz i kopalń przy gruncie: światła z mapy nocnej gasną podczas zejścia (2,3–25 km od oka).
- Światła odbitego od Ziemi na nocnej stronie Luny. Wałów i tarasów kraterów, których pomiar nie rozdziela.
