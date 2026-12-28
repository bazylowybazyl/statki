---
paths:
  - "scripts/blender/biura-miasta/**"
  - "scripts/blender/galerie-miasta/**"
  - "scripts/blender/rezydencje-tn/**"
  - "tests/cityBuilderBiura.test.mjs"
  - "docs/miasto/BIURA-TERRA-NOVY.md"
---

# Biura, galerie i rezydencje miasta: modele z Blendera

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Budowle osobne (szpital, elektrownia): `budowle-miasta`, układ stref i grunt: `grunt-miasta`,
> etaty i mieszkania: `gospodarka-miasta`, szkło: `szklo`.

## Zasada wyglądu

- TERRA NOVA TO BIAŁE, CZYSTE MIASTO (użytkownik). Neony i reklamy zostają dla Marsa, w mieście są pod przyciskiem dawnego zestawu.
- BIURO POZNAJE SIĘ Z GÓRY PO DACHU I WCIĘCIACH: ogrody, tarasy pod parasolami, baseny, lądowiska, drzewa rosnące w fasadzie. Dom ma balkony, sklep ekrany,
  biuro nie ma ani jednych, ani drugich.
- ZA SZKŁEM ZAWSZE COŚ JEST: prawdziwe szyby (rola 31), a za nimi biurka, ekrany, kanapy i ludzie. Pusty środek to błąd.
- NOC: palą się całe piętra albo jeden ciągły odcinek piętra (`noc_pieter`, co najmniej 42% sal), większość światłem ciepłym. Rozsypane pojedyncze okna wyglądają jak blok.
  Na tarasach, gdzie siedzą ludzie, wiszą girlandy lampek, bo ludzie siedzący w ciemności wyglądali źle.
- PODŁOGI WYSOKICH BUDYNKÓW SĄ JASNE (`PODLOGI`): z góry widać głównie podłogi, więc ciemne drewno robi z białej wieży brązową.
- Miasto nie ma luk. Dach cokołu dostaje ogród, taras albo basen, a resztę wypełnia `zaludnij` (donice z ławką, świetliki, kwietniki, ludzie).

## Poziomy biur i działki

- Rzut to całe komórki strefy (k × 26 m − 0,3), a chodnik modelu sięga granicy działki, więc sąsiedzi się stykają.
- 1: pracownie, biura z patio, pierścień (11–14 m). 2: rama, atrium, ogród w szkle, dziedziniec (27–42 m). 3: soczewka, pętla, wiązka (110–157 m) i wysokie wersje
  budynków z poziomu 2 (75–107 m). 4: Korona (240 m) i Brama (186 m), niżej niż cytadela (293 m).
- PIERWSZY RZĄD PRZY ULICY MA 25,7 M GŁĘBOKOŚCI na każdym poziomie, dlatego poziomy 3 i 4 mają wysokie wersje budynków przyulicznych. Wieże 51,7 × 51,7 stoją za nimi.
- UKŁAD STREFY liczy `zabudowaBiurTn` (`zabudowaBudowy.js`). Przy prostej ulicy działki stoją co do komórki, a wolne komórki dopełnia najmniejsze biuro w tej
  samej kratce. Przy ulicy, która naprawdę biegnie łukiem (co najmniej 35% długości, promień 70–1500 m), stoją rzędy gięte po całym obrysie strefy, bo prostokąty
  zostawiają kliny od samej jezdni. W środku łuku jest jeden budynek-znak poziomu (Korona, Brama, Dziedziniec, wieża, Pierścień), gdy promień ulicy ma co
  najmniej dwa jego fronty. Rondo i schodkowy brzeg strefy to nie łuk: gięte rzędy wyglądają tam jak zawirowania.
- KORONA I BRAMA MAJĄ 117 M, bo między dwoma wjazdami osiedla zostaje najczęściej 119 albo 131 m (`docs/miasto/DROGI-OSIEDLI.md`).

## Jak zbudowany jest model

- `rysik.py` (ludzie, drzewa, krzewy, światło), `wnetrza.py` (sale, meble), `pietra.py` (szklane piętra wysokich budynków), `modele*.py` (budynki), `spis.py` (spis
  z limitami trójkątów). Rezydencje: `dom.py` (pokoje, baseny, mur, kopuły) i `modele_rez.py`.
- WNĘTRZE, ZIELEŃ I LUDZIE mają rolę `swiatlo`: barwa ściany to jej kolor, `par.x` to światło lamp, `par.y` ile z niego zostaje za dnia. `par.x` < 0 liczy eksporter z listy lamp
  (`b.lampa`), `par.x` ≥ 0 jest stałe. Sale wież mają stałą moc, bo jest ich kilkaset.
- SALA WYSOKIEGO BUDYNKU to pas głęboki na 4–5 m z podłogą, sufitem i tylną ścianą (`pole_sali`). Meble stoją na dolnych piętrach (widok z ulicy) i na najwyższych
  (kamera patrzy z góry), w środku rzadko.
- CZĘŚĆ POD KĄTEM budujesz w `with b.pod_katem(kąt, x, y)`: ściany, lampy, sale i normalne liści obracają się razem. Samo `S.obrot` nie obraca lamp.
- W DZIEŃ SALA ZAPALONA I ZGASZONA WYGLĄDAJĄ TAK SAMO (`DZIEN_JASNEJ`, `DZIEN_CIEMNEJ` w `pietra.py`), inaczej fasada robi się mozaiką. W nocy zgaszona jest
  prawie czarna, żeby zapalone piętra świeciły pasami.
- `b.lekkie` < 1 odchudza drzewa i pomija ludzi w bryle dalekiej; używają tego największe biurowce i pałace.
- BRYŁA DALEKA (`b.dal`) to ten sam przepis z rzadszym podziałem. Obrys ma mieć co drugi wierzchołek bliskiego, inaczej budynek przeskakuje przy zmianie poziomu.
  Każde piętro musi mieć sufit: mapa cienia rysuje spody, więc bez niego z daleka słońce zalewa sale i budynek nagle jaśnieje. Sufit omija dziedziniec
  (`pietra(…, dziura=obrys)`), inaczej plac jest z daleka w cieniu. Porównaj oba poziomy na jednym kadrze.
- TE SAME OKNA ŚWIECĄ Z BLISKA I Z DALEKA: bryła daleka bierze wzór zapalonych sal i kolory ścian z bliskiej (`sale_z_bliska`), a jej lampy i sale są o ton
  jaśniejsze, bo nie ma mebli ani pasów światła. Bez tego przy oddalaniu kamery okna przeskakują, a miasto przygasa.

## Praca

- Jeden model: `blender --factory-startup -b -t 2 --python scripts/blender/biura-miasta/eksport.py -- <katalog> tn-br-52x26-n-z1 podglad=<plik.blend>`; `ao=0` pomija światło otoczenia.
  Najwyżej jeden Blender naraz.
- UKŁADAJ BEZ BLENDERA: `bezblendera/szybki_podglad.py` rysuje model z przepisu w kilka sekund, a `bezblendera/kolizje.py` znajduje rzeczy stojące jedna w drugiej
  (lampa w ławce, parasol w leżaku). Blender jest potrzebny dopiero do eksportu.
- PO KAŻDYM EKSPORCIE `python scripts/blender/biura-miasta/wykonczenie.py <plik.glb…>`: pod gołym niebem lampy przestają świecić w dzień, a woda zostaje błyszcząca.
- Podgląd: `scripts/blender/galerie-miasta/podglad.py` rysuje gotowy plik gry (`zestaw=biuro`, ujęcia `karta`, `cala`, `szczyt`, `cokol`, `gora`; `lod=1`; `stok=0.14`).
  To ocena układu i barw, nie zrzut z gry.
- Dziury: `node scripts/blender/biura-miasta/dziury.mjs <plik.glb…> --szczegoly` liczy, gdzie z kamery nad miastem widać ścianę od tyłu, czyli na wylot. Uruchom po każdej zmianie kształtu.
- Plansza poziomu: `plansza_poziomu.py`. Modele gry leżą w `dema/budynki-miasta/tn2/` (poza gitem), gra widzi je dopiero po wpisie w `spis.json` i w katalogu.

## Pułapki

- DZIAŁKA MODELU LEŻY NAD GRUNTEM STREFY: chodnik modelu na 0,14 m, trawnik rezydencji na 0,12 m nad podłogą. O ile podłoga stoi nad gruntem, mówi tylko
  `nadGruntem(b)` w `podlogaBudynku.js` (0,06 m w osiedlach z drogami, 0,13 m w dawnym układzie). Niższy chodnik albo nowy wzorzec nazwy modelu i szara płyta
  strefy znowu go zakryje; pilnuje tego test w `cityBuilderBiura.test.mjs`.
- LAMPA W SŁOŃCU PRZEPALA OBRAZ: jej światło dokłada się ponad sufit jasności materiału, więc biała ścieżka przy bramie świeciła w dzień jak żarówka. Pod gołym niebem
  udział dnia (`par.y`) to 0,08, we wnętrzu 0,55.
- ŚCIANA ZNIKA, gdy próbka widoczności trafi pod złotą listwę: eksporter wycina wtedy cały trójkąt. Listwy prowadź przez środek pasa, nie przy krawędzi.
- MODEL WYSTAJĄCY POZA DZIAŁKĘ O WIĘCEJ NIŻ 0,3 M jest odrzucany. Najczęściej winna jest korona drzewa: pień co najmniej R + 0,4 m od granicy.
- TAFLA NA KILKADZIESIĄT METRÓW wygląda jak błękitna płyta. Dziel ją białymi ryglami (`kurtyna`).
- GIĘCIE PO ŁUKU: eksporter tnie długie ściany co 4 m (daleka bryła co 8 m), dlatego model giętej pierzei ma o kilkanaście procent więcej trójkątów niż przepis.
- PŁYTA POD BASENEM: zasłonięte trójkąty eksporter wycina razem z widocznym brzegiem. Kamień układaj dookoła basenu (`obramowanie`), nie pod nim.
- CIENKA LINIA ŚWIATŁA Z WYSOKA MIGA: złota listwa 0,15 m z 500 m ma jedną piątą piksela i rozpada się na kropki. Eksporter robi z niej w bryle dalekiej pasek
  0,6 m cztery razy słabszy (`_zlote_linie`). Nowe cienkie światła rób złotem (`zloto`) albo od razu szersze w `b.dal`.
- DWIE STRONY CIENKIEJ RZECZY (zasłona) leżą 6 cm od siebie; w jednym miejscu znika połowa trójkątów.
- Nowych próbników tekstur nie wolno dokładać, wszystko idzie w dane wierzchołków wspólnego materiału tn-1.
