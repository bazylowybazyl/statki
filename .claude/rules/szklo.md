---
paths:
  - "src/3d/szklo/**"
  - "src/gra/szklo/**"
  - "src/3d/okretySzkielet/szybyOkretu.js"
  - "src/3d/ringStocznia/szkloOranzerii.js"
  - "scripts/blender/proba_szkla.py"
  - "scripts/webgpu/szklo-zrzuty.mjs"
  - "tests/szklo.test.mjs"
  - "dema/budowa-miasta/szkloMiasta.js"
  - "tests/szkloMiasta.test.mjs"
---

# Szkło w nowej grze: szyby okrętów i budynków, przez które widać wnętrze

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Zlecenie użytkownika (2026-12-22): „tak trzeba dorobic
> w grze szklo - przyda sie dla budynkow i statkow”. Przepis szkła jest tylko obrazem; pękanie i tłuczenie szyb okrętu (rdzeń,
> pajęczyna, odłamki, dekompresja) — reguła `jacht-tn`.

## Przepis (`src/3d/szklo/`)

- `rodzaje.js` (czysty): `RODZAJE_SZKLA` — odcień, przydymienie, siła i sufit odbicia, chropowatość, nierówność tafli
  (`szyba`, `szyba_b`, `szyba_c`, `galeria`). Nowe szkło = nowy wpis z liczbami, nie nowy materiał.
- `szkloTSL.js`: `materialSzkla({ L, N?, P?, odcien, …, otoczenie?, slonecznosc?, widok? })`. Zwykły rysunek przezroczysty PO
  bryłach nieprzezroczystych, bez kopii ekranu i bez drugiego passa (cel sceny ma MSAA). Tło zostaje ostre: kolor = odbicie +
  tło × (1 − a). Odbicie rośnie pod ostrym kątem (Fresnel): niebo, tarcza najbliższej planety, odblask Słońca; całość ×
  widoczność Słońca (`widocznoscSlonca3D` — cień planet jak na kadłubach), wnętrze świeci w cieniu własnymi lampami.
- ALFA CELU NIETKNIĘTA (`ustawMieszanieSzkla`: czynniki alfy 0 / 1) — niesie znaczniki Słońca (reguła `slonce-gry`). Nowy
  materiał szyby zawsze przez tę funkcję; `forceSinglePass`, bez zapisu głębi, `map` / `alphaMap` = null.
- Jedna alfa na piksel: szkło przygasza wszystkie barwy tak samo, odcień wchodzi cienką warstwą własnej barwy. Mocno barwnego
  szkła (witraż) ten przepis nie zrobi.
- `NASTAWY_SZKLA` — uniformy wspólne dla całej gry (odbicie, przydymienie, Słońce, niebo, planeta, umbra).

## Okręty na szkielecie (`src/3d/okretySzkielet/szybyOkretu.js`)

- Szybę rozpoznaje `rodzajSzkla(material GLB)`: własność `szklo` materiału (extras: nazwa rodzaju, obiekt z polami albo `false`)
  lub nazwa po ostatnim „•” zaczynająca się od `szyba`. Samo „szklo” w nazwie i `alphaMode` NIE znaczą szyby — tak nazywają się
  malowane okna Marsa.
- Trójkąty szyb wychodzą z siatki płyt do osobnego rysunku na TYCH SAMYCH pulach (pozy, lot, drgania, PBR), więc szyba gnie się,
  odpada i leci z płytą. Parametry rodzaju siedzą w puli PBR, graf szkła powstaje raz, przy pierwszym modelu z szybami.
- Okręt bez szyb: `partie.szyby === null`, ani jednego rysunku więcej, ta sama geometria i pule bajt w bajt.
- LOD 0 i 0,5 — te same szyby, 1 — szyby z siatki LOD, 2 — bez szyb. Po zmianie szyb modelu ponowić wypiek LOD (`gra-3d`).
- Szyby okrętu pękają: `pekniecie` w `materialSzkla` (linia, zmatowienie, przechył kawałka) i prawdziwe odłamki — reguła `jacht-tn`.
- Szyba nie rzuca cienia (wnętrze jest oświetlone Słońcem, cień dają żebra) i nie przyjmuje cienia kadłuba ani świateł siatki.

## Kontrakt modelu z Blendera

- Materiał „… • szyba” (`_b`, `_c`) albo własność `szklo`; szyba = JEDEN arkusz z normalną na zewnątrz, bez grubości i bez
  drugiej ściany. Eksport nie domyka szyb w skrzynki — każda dodatkowa ściana to drugi raz to samo odbicie i przydymienie.
- Każda tafla to osobny obiekt (`czesc__szyba-NNN`), cięta na żebrach; mocowania do co najmniej trzech węzłów, stężenia
  z polem `obiekt` na przekątnych pola — wtedy pęka i odpada tafla, nie cały dach. Odstęp od blachy > 0,01 j.
- Za szybą musi być wnętrze z własnymi lampami (emisja) — bez niego widać czarną dziurę.

## Budynki

- Oranżerie ringu Terra Novy: `src/3d/ringStocznia/szkloOranzerii.js` (instancje w osiach miasta, konstrukcja rysowana na
  płaszczyźnie tafli, w odbiciu przez `otoczenie` arkady kanału i okna pierzei naprzeciwko). Wzór dla kolejnych: kopuła, atrium, hala ze świetlikiem.
- Szkło w mieście potrzebuje CO odbijać: samo niebo w przepisie jest prawie czarne i nocą szyba znika. `otoczenie(R, P)` daje
  proste, wygładzone światła okolicy, a pochylenie tafli o ~0,01 rad łamie odbicie na szprosach — po tym oko poznaje szkło.
- Zamknięta bryła szkła → `mat.side = FrontSide`; pojedynczy arkusz → domyślne obie strony w jednym rysunku.
- Zwykłych okien (malowanych w teksturze i shaderze elewacji) NIE zamieniać na przezroczyste: tysiące nakładających się
  rysunków przezroczystych i nic do oglądania za nimi.

## Miasto city buildera (`dema/budowa-miasta/szkloMiasta.js`)

- ZWYKŁE OKNA budowli tn-1 zostają nieprzezroczyste, w tym samym rysunku co ściana. Każda tafla ma własne małe pochylenie (`przechyl`), więc Słońce
  zapala część szyb, a nie całe miasto, i widać w nich niebo oraz domy naprzeciwko.
- KLUCZ TAFLI liczy procesor przy wczytaniu (`oznaczTafle`) ze środka tafli i chowa w ułamku numeru roli, poniżej 0,4. Pole roli niesie też +32 (wnętrze
  loggii) i 64 × numer ruchu części, więc rolę czytaj jako `round(rola) % 32`.
- SZYBY Z WNĘTRZEM to osobny przezroczysty rysunek na przepisie gry (`materialSzkla`): rola `szyba` (31) i sklepienia galerii `tn-hg-*` od 16 m². Ich trójkąty stoją
  na końcu wspólnego indeksu, a przełączenie to sam zakres rysowania (`synchPara` w `budynki3D.js`). Dawaj je tylko tam, gdzie model ma wnętrze: posadzkę, ściany
  i rzeczy w środku. Bez wnętrza zostaje malowane okno.
- Niebo, Słońce, mgłę i cień budynków podaje strona przez `U.szkloMiasta`, przed budową materiałów. Koszt karty 0,02–0,19 ms, przełączenie bez kompilacji.
- Przełącznik „Szkło w mieście: nowe / dawne” w „Wygląd” (domyślnie nowe) czeka na ocenę użytkownika. Test: `tests/szkloMiasta.test.mjs`.

## Obiekt próbny i przełączniki (F2, tymczasowe)

- „Próba szkła” (wyłączona / obok okrętu / lecę próbką, przeładowuje): wycinek promenady jachtu „Stella Nova” ×4
  (`assets/statki-szkielet/proba-szkla/`, `probny: true` w `MODELE_SZKIELETU` — bez przełącznika gra go nie wczytuje).
  Jacht jest już w grze (2026-12-22), więc próbka może zniknąć razem z plikami — czeka na słowo użytkownika. Regeneracja: nagłówek `scripts/blender/proba_szkla.py`.
- „Szkło” (czyste / przydymione / mocne odbicia, na żywo) — czeka na wybór wyglądu przez użytkownika.
- „Szkło oranżerii na ringu” (nowe / dawne, na żywo) — czeka na ocenę; po decyzji dawny materiał `szkloGalerii21` do usunięcia.

## Jak sprawdzić

- `node --test tests/szklo.test.mjs`; gra: `node scripts/webgpu/szklo-zrzuty.mjs --sceny slonce,tla,warianty,cien,trafienia,koszt`
  (z `trafienia` próbka stoi obok: strzał testowy `__gra.strzal` pomija okręt gracza; przesunięcia w osiach kadłuba, tarcze
  wyłączone) i osobno `--sceny ring` (`--podejscia OGRODY,WIECZOR,DEPTAK`). Kąty haka `__gra.kamera` są w STOPNIACH (`kat` od
  pionu). Ring nad Planetą 21 w świeżym worktree potrzebuje `dema/budynki-miasta/drzewa-liscie/` (poza gitem) — bez niego
  strona pada na „Unexpected token '<'”.
- Koszt: szyby okrętu = jeden rysunek (drugi, gdy odpadła szyba leci); czas karty dachu próbki na pół ekranu ~0,02 ms.
