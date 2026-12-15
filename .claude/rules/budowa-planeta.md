---
paths:
  - "dema/budowa-miasta.html"
  - "dema/budowa-miasta.js"
  - "dema/budowa-miasta/**"
  - "tests/budowaNaPlanecie.test.mjs"
---

# Budowa miasta na planecie

- START Z ORBITY (domyślny). `?start=dawny` zachowuje płaski poligon, obraz i materiał gruntu bez planety.
  W `dema/budowa-miasta/` kontroler `startZOrbity.js` prowadzi od orbity przez zejście i lądowanie do budowy
  i z powrotem (DOM, „Pomiń”, `__budowa.planeta`). `planeta3D.js` ma oddzielną scenę i RenderPipeline, wspólny
  renderer, kamerę orbity / lotu i planetę generatora bez jego miast. `miejscePlanety.js` liczy układ, słońce, porę,
  miejsca ze spływu, suchy środek przy rzece, `co(x,y)` (klasa, woda, las, wysokość, stok) i pokrycie lasu
  (`hak.pokrycieTerenu(fn)`). Teren płaski dla logiki. `terenMiejsca.worker.js` liczy mapę 1024, potem 2048
  z tym samym środkiem. `terenMiejsca3D.js` miesza kolor, szorstkość i normalne przez `mix` (pułapka 39).
  `sladMiasta3D.js` przenosi miasto z kanwy stanu na planetę. Błąd → `orbitaPadla`, dawny start, pasek i konsola.
- CYTADELA Z MODELU (domyślnie przy starcie z orbity; „Cytadela: model / dawna bryła” — `?cytadela=dawna`): Iglica B
  z Blendera, pliki w `dema/budynki-miasta/cytadela/` (poza repozytorium), `cytadelaModel3D.js` — LOD0 + LOD1, węzeł
  `Iglica` z obrotem jednostkowym (Z w górę), JEDEN materiał TSL z rolą z nazwy materiału `tn_*` (atrybut `rolaTn`), poza
  części z manifestu: klapy, stopy, wrota, korona (POKÓJ ↔ LOT jak `cytadela3.py`), działo główne (ALARM). Drukarki
  startują z doków modelu: `utworzWzrost({ doki })` — pole `doki` w stanie wzrostu; zapisy bez niego — dawne miejsca.
- KOŃCÓWKA LĄDOWANIA (domyślna po „Ląduj tutaj”; `ladowanieModelu.js` z `atmosfera: false`): po krótkim zejściu kamery
  planety i mgiełce — hamowanie z góry z ukosa (36 strug hamulców z niebiesko-białym rdzeniem, rozlew przy gruncie, pył:
  dysk i ściana — `hamowanie3D.js`), przyziemienie z FALĄ refrakcji w poście (`falaUderzeniowa.js`, charakter fali bomby
  z `dema/miasto-lot/bombyObraz.js`) i trwałym SPALONYM KRĘGIEM (420 m), klapy, wrota, dzwony w koronę, finał z działem
  (wyjazd i powrót do POKÓJ), kadr budowy. 0 pipeline'ów sync w przebiegu. PUŁAPKI: przy własnym `positionNode` three
  przypisuje `positionLocal` = wynik `positionNode` — we fragmencie surowy `attribute('position')`; szum przesuwany
  „od środka” (q / |q| · t) to wzór biegunowy (szprychy z góry).
  WYŁĄCZONE: wejście w atmosferę (żar osłony, płaszcz plazmy, iskry, smugi klap, płaska warstwa chmur, ujęcia wejścia)
  — kod w `atmosfera3D.js` i fazy 4–5 w `ladowanieModelu.js` (`atmosfera: true`); strona go nie ładuje ani nie rozgrzewa.
  Decyzja użytkownika 2026-12-11: „trzeba to zrobic porzadnie… ja chce miec cala fizyke z tym zwiazana, przebjanie sie
  przez chmure, powietrze nie paski a prawidziwe wolumetryczne, majstersztyk a nie slop :) wiec na pozniej. Zostawmy
  poprostu koncowke” — pełne lądowanie po przejściu gry na 3D (lądowanie statków na planecie).
- ŚWIATŁO. `pogoda3D` łączy chmury i cień, `powietrze3D` korzysta z głębi i mapy słońca. Cel obu kamer oddaj
  przed `await`, cień odśwież po kompilacjach. `uSpalenie` to skalar (r183 gubi zmianę W przy „Pomiń”).
  Szczegóły i weryfikacja w `docs/AUDYT-swiatlo-budowy-miasta-2026-12-11.md`.

## Woda w demie budowy

- Materiał gruntu w `terenMiejsca3D` korzysta z `woda3D`. Worker zapisuje w alfie albedo odległość do lądu
  w jednostkach 1/32 teksela. Brzeg jest przy wartości 16, przed przeliczeniem na metry odejmujemy pół teksela.
  Pokrycie i wysokość dla budowy zostają bez zmian. Głębokość optyczna jest przybliżeniem na płaskim gruncie.
- Okresowa tekstura nachyleń i żwiru jest wspólna dla pięciu skal fal. Czas pochodzi z `pogoda3D`, więc pauza
  zatrzymuje wiatr, fale i kaustykę. Pochodne licz przed gałęzią wody. Kierunek do oka zależy od `uTryb`.
  Odbicie tarczy korzysta z barwy światła po filtrze budynków i chmur. Reszta gruntu zachowuje oświetlenie PBR.
- Alfa celu HDR po materiale gruntu przenosi znacznik tafli i nachylenie w kierunku oka (2 ± 0,45, poza taflą 1).
  W perspektywie `powietrze3D` szuka odbić obiektów w głębi i kolorze widocznego kadru przed rozpraszaniem.
  Poza ekranem lub przy chybieniu zostaje niebo z materiału. Post zwraca alfę 1.
- Weryfikacja przez `node --test tests/budowaNaPlanecie.test.mjs` i w Chrome na tej samej mapie po lądowaniu.
  Sprawdź oba tryby kamery, odbicie sylwetek i zachód słońca nisko nad rzeką, pauzę oraz powrót na orbitę.

## Trawa w demie budowy

- `pakujPokrycie(cover, n, normalXY)` daje w R gęstość trawy, w G las, w BA nachylenie. Klasy terenu i pytania
  o miejsce korzystają z oryginalnego `cover`. Brzeg i spalony krąg korzystają z tych samych współrzędnych
  na gruncie i u nasady źdźbeł. Ściółka pod trawą tłumi połysk pod słońce przed obliczeniem odbicia wody.
- `trawa3D` rysuje trzy gęstości źdźbeł i dwa pierścienie kęp w jednej partii. Ostatni sięga 462 m
  od oka w perspektywie. W kamerze gry okno liczy się od środka widoku na wysokości `460 / widok.zoom`.
  Obrót płatu wynika z jego miejsca w świecie. Źdźbła przyjmują cień, ruch bierze czas z `pogoda3D`.
  Po uśrednieniu kęp zostaje darń z mipmapami wilgotności, pasmami podmuchów i cieniem grup koron.
  Okno maski ma 1152 m i 3072 tekseli w osi. Zapas uwzględnia ruch kamery i obrót skrajnego płatu.
- Wariant ze startem z orbity ma własne progi `LASY_OBRAZ`. Przerzedzanie zaczyna się przy 1,06 px/m,
  obowiązuje próg gatunku 1,24 px i dolna granica 0,10 px/m. Półbok okna w locie wynosi 540–2800 m.
  Oceniaj też drzewa z kartek. Licznik instancji pozostałych gatunków pomija drzewa przeniesione do kartek.
- `maskaTrawy` rzutuje trójkąty gruntu i działki budowli osobnych na lokalne okno po zmianie `grunt.rewizja`
  albo przesunięciu kamery. Chodniki i drogi wycinają źdźbła, miejskie trawniki są niższe. Sprawdź budowę
  i cofnięcie ulicy w tym samym ujęciu na pauzie, brzeg, otwarty zjazd i trawę nad tunelem.
