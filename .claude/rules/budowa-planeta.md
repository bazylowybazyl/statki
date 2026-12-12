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
