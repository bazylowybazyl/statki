---
paths:
  - "scripts/blender/supercapital_tn_sport/**"
  - "assets/statki-szkielet/jacht-tn/**"
  - "assets/ludzie/**"
  - "src/okrety-szkielet/plyty/szklo.js"
  - "src/okrety-szkielet/wnetrznosci/przedzialy.js"
  - "src/3d/okretySzkielet/odlamkiSzyb.js"
  - "src/3d/okretySzkielet/odlamki.worker.js"
  - "src/3d/okretySzkielet/podzialSzyb.js"
  - "src/3d/dekompresja/**"
  - "src/3d/ludzie/**"
  - "src/gra/ludzie/**"
  - "src/gra/wnetrznosci/dekompresja.js"
  - "scripts/webgpu/jacht-zrzuty.mjs"
  - "tests/jachtTn.test.mjs"
---

# Jacht „Stella Nova”: tłukące się szyby, dekompresja, ludzie na pokładach

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`; samo szkło (przepis, rozpoznanie) — reguła `szklo`. Słowa użytkownika
> (2026-12-22): „tak wstaw i sprawdz czy fizyka gry obsluguje pekanie szkla i dekompresje tego statku - dopracuj te efekty w grze”,
> wcześniej: „przy uszkodzeniu jachtu wylatujacy w proznie lkudzie w sumie dobrze by wygladali”.

## Statek

- Turystyczny, 437 × 175 × 112 j., klucz `jacht-tn`: okręt gracza w F2 („Okręt gracza”) i jednostka panelu „Bitwa testowa” (`[`) po obu
  stronach. Bez broni głównej, sześć działek obrony punktowej w skali podstawy (`wiezeZPodstawy`), napęd niszczyciela, tarcza 1200.
- Radar i czujniki biorą się z `klasa: 'jacht'` (`src/gra/interfejs/encje.js`), masa i dysze z `modele.js`; nazwa „Stella Nova” to propozycja sesji, nie użytkownika.
- KAMERA: mały okręt gracza (< 900 j.) ma własne najbliższe zbliżenie (`ustawZblizenie`, `src/gra/kamera.js`): zablokowana ~8,6 px/j.
  (oko zostaje nad najwyższym punktem), wolna 24. Człowiek ma wtedy 15–43 px. Mapa cienia Słońca zagęszcza się tylko powyżej
  3 px/j. (`planet3d.assets.js`), więc duże okręty mają cień jak dawniej.

## Szkło pęka (rdzeń: `plyty/szklo.js`)

- Tafla to obiekt płyt klasy `szyba`. Blacha się gnie i odlatuje w całości; szkło dostaje pajęczynę (`rysa` 0…1 i punkt uderzenia),
  a powyżej progu rozpryskuje się W MIEJSCU: stan 3 od razu, zdarzenie w `rozbicia` z `szklo: true`. Powody: trafienie w taflę, wstrząs
  od trafienia obok (broń z promieniem), wykrzywienie albo rozciągnięcie ramy, pełzanie pęknięć pod ciśnieniem.
- Pajęczyna jedzie do obrazu w wolnych polach pozy (`POLA_RYSY`: składowe w reszt 2–5). Dla blach pole 19 to głębokość wgniotu.
- Okręt bez szyb: `StanPlyt.szklo` = null, liczy się jak dawniej (test).
- Strojenie: `STROJ_SZKLA`. Miara: lekka seria w dach → pęknięcia, po 3–4 trafieniach dziura; Yamato → 30–45 tafli z 440 i ok. 360
  z 1905 osób w próżni. Ta siła zostaje (użytkownik, 2026-12-22: „tak a jak wydajnosc? nic to nie kosztuje? zeby gry nie zmulilo”).

## Pomieszczenia i powietrze (rdzeń: `wnetrznosci/przedzialy.js`)

- 118 pomieszczeń z Blendera (`przedzialy.py`: rodzaj i objętość; `plyty.json`: `przedzialy`, `przedzial` i `normalna` obiektu).
  Zamykają je tylko tafle i blachy; ściana albo podłoga wewnątrz niczego nie otwiera na próżnię.
- Stłuczona tafla albo oderwana blacha = otwór o swoim polu; ciśnienie spada wykładniczo (`PRZEDZIALY.wyplyw`), pod progiem `pusto`
  pomieszczenie jest puste. Zdarzenie `TYP_WN.OTWOR` (miejsce, normalna, ciśnienie, numer pomieszczenia i obiektu), w migawce
  `powietrze` → lustro `ok.cisnienia`. Blachy tych okrętów nie robią dawnej WYRWY.
- Belki szkieletu, które przechodziłyby przez oszklone wnętrza, mają w danych `ukryta: 1` (`eksport_j.py: ukryj`): fizyka je liczy
  (sztywność żeber, podłóg i ścian), obraz i iskry ich nie pokazują. Bez tego po stłuczeniu szyby w promenadzie wyrastały belki.

## Obraz tłuczenia (`src/3d/okretySzkielet/`)

- `podzialSzyb.js` (worker, raz na model): tafla → kawałki Woronoja, ~19 tys. sztuk, 135 tys. trójkątów na jacht. Te same punkty
  podziału czyta z puli shader szyby (`pekniecieTSL`), więc pęknięcia idą dokładnie tam, gdzie potem rozpadną się kawałki.
- Kawałki lecą z rekordu lotu tafli (karta liczy tor: uderzenie, ciśnienie za szybą, koziołkowanie); część zostaje w ramie. Jeden
  rysunek na okręt, indeks tylko ze stłuczonych tafli.
- Wspólne atrybuty modelu: NIGDY `geometry.dispose()` na geometrii jednego okrętu (three zwalnia wszystkie jej atrybuty, a zmieniona
  lista atrybutów wywraca `onDispose`). Geometrie wracają do puli (`KawalkiModelu.wolne`, `Ludzie3D.miejsca`), jak złom.
- Rysy cienkie: linia nie grubsza niż ~1 px, z daleka blednie. Odłamek ma wypełnienie i jasną krawędź, nie sam kontur.

## Uciekające powietrze (`src/3d/dekompresja/upust3D.js`, `src/gra/wnetrznosci/dekompresja.js`)

- Pierścień 16 384 cząstek w jednym rysunku z testem głębi: mgła (gęsta przy otworze, w słońcu biała, w cieniu ciemna), kryształki
  lodu, drobiazgi z tego rodzaju wnętrza (talerze, liście, pościel…). Gotowa pula `GasJet` rysuje się przez kadłub, dlatego osobny.
- `ctx.dekompresja` (moduł wnętrzności): `naOtwor` — słuchacze otworów, `punktOtworu(w, out)` — losowe miejsce w otworze.
- Strojenie: `DEKOMPRESJA`. Mgła nie może zakryć statku: budżet porcji i krycie trzymać niskie, gaśnie od trzeciej części życia.

## Ludzie (`src/gra/ludzie/`, `src/3d/ludzie/`)

- 1905 pasażerów z listy miejsc (`pasazerowie.json`: część podłogi, pomieszczenie, poza, barwy, zmierzona wolna droga spaceru), 16
  postaci Microsoft Rocketbox (MIT — `assets/ludzie/LICENSE.md` musi jechać z grą) i pięć figurek. Nie zmieniają wyniku gry.
- `postacie.bin`: gotowe wierzchołki w pozach i klatkach chodu, bez szkieletu. Trzy rysunki na okręt (poziom z wysokości na ekranie:
  26 / 9 / 1,6 px), wierzchołek sam wybiera postać i klatkę z bufora. Rekord osoby zmienia się tylko przy zdarzeniu.
- Człowiek jedzie z częścią, na której stoi (ta sama pula póz co płyty). Otwór porywa najbliższych, każdego przez inne miejsce; część,
  która odpada, zabiera swoich; w pomieszczeniu poniżej `dusno` reszta się osuwa. Lot jest wzorem od czasu, bez całkowania.
- DZIECI NIGDY NIE WYLATUJĄ: znikają w mgle. Decyzja przy projektowaniu, znana użytkownikowi — nie zmieniać bez niego.
- Ludzie są celowo bez mapy otoczenia, choć płyty ją mają: w zwykłym wyglądzie kadłuba zmienia ich o 0,6–2 / 255, na oko nic, w dawnym
  o 8–16 (podłogi jaśniejsze od ludzi). Kopia materiału na okręt tylko przez `klonZHakami` (`webgpu-tsl`, pułapka 48).
- Pliki wczytują się dopiero, gdy okręt z `ludzie: true` jest w świecie (w biegu w tle, z rozgrzewką).

## Koszt (5120 × 1440, RTX 5080, 2026-12-22)

- Karta: tuż nad wyrwą po rakiecie cała klatka ~4,6 ms, z czego mgła, odłamki i ludzie razem 0,2–0,3 ms. Strona: ~1 ms w najgorszej
  klatce po trafieniu. Fizyka: rakieta 2–5 ms, jak w Hastę. Start gry: ~1 s, jak każdy model. Bez jachtu w świecie zero na klatkę.
- Tak ma zostać: dane kawałków (13 MB) idą na kartę od razu, rysunkiem trójkąta bez pola (`KawalkiOkretu._widok`), nie w klatce
  pierwszej stłuczonej szyby; indeks stłuczonych tylko się dopisuje; mgła wnętrz ma wspólny budżet na wszystkie nowe otwory
  (`wnetrzeMaks`). Pomiar przy zajętej karcie: zatrzymana klatka, warianty na przemian, dolny kwantyl.

## Z Blendera do gry

`python scripts/blender/supercapital_tn_sport/jacht/eksport_j.py <etapy>`; praca w `.tmp/blender/supercapital-tn-sport/jacht/gra/`:

- `plyty szyby konstrukcja pelny rzadki dopisz lod ludzie gra` — całość. Po zmianie samych belek: `rzadki dopisz gra`.
- `gra` kopiuje zestaw i wypieka LOD. Podpis LOD zawiera środek masy: KAŻDA zmiana szkieletu wymaga ponownego wypieku, inaczej gra
  pomija LOD z ostrzeżeniem w `stats().uwagi`.
- Barwa, którą w scenie Cycles liczy szum (zieleń, drewno, woda), musi być w tabeli `Z_SZUMU` — glTF jej nie przenosi i wychodzi biel.

## Przełączniki (F2) i na co czekają

- „Ludzie na pokładach” (`ludzie`, na żywo, domyślnie włączeni) — czeka na ocenę użytkownika; potem wpis znika.
- Wygląd szkła („Szkło”) — reguła `szklo`.

## Jak sprawdzić

- `node --test tests/jachtTn.test.mjs` (dane, pękanie, powietrze i lustro, ludzie, WGSL w Node, ~4 s).
- Gra: `node scripts/webgpu/jacht-zrzuty.mjs` (tarcza, promenada, pajęczyna, ciężkie trafienie w kolejnych chwilach, reset, koszt)
  i osobno `--sceny wrog` (jacht przywołany przy Atlasie); kod 1 przy błędzie albo kompilacji w klatce. Hak `__gra.ludzie`: `stats()`, `osoby(id)`, `strojenie(o)`, `wl(v)`.
- `__gra.strzal` pomija okręt gracza; w jacht gracza strzela rozkaz `F.zdalna.rozkaz('strzelM', bron, ox, oy, oz, dx, dy, dz, 0)`
  w układzie środka masy (punkt modelu − `d.com`).
