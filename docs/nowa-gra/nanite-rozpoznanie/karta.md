# Karta i three r183 — rozpoznanie pod odsiew na karcie (2026-12-23)

Numery linii z 2026-12-23, zawsze z nazwą funkcji. [K] = przeczytane w kodzie, [N] = sprawdzone skryptem w Node
(`.tmp/nanite/probaWgsl.mjs` — sam WGSL, `probaPrzeplot.mjs` — atrapa karty; bez prawdziwej karty), [D] = liczba z dokumentacji repo, [P] = przypuszczenie do sprawdzenia.
Czasu karty dla ringu NIE mierzyłem (inny agent).

## 1. Skrót

- Wszystko, czego potrzeba do etapu 5, jest w three r183 i ma wzór w grze: listy z karty i rysunek pośredni
  (`src/3d/woksele/obraz.js`), odczyt głębi sceny w compute (`src/3d/rozmycie/`).
- Głębię poprzedniej klatki da się przeczytać dopóki nie ruszy pass tła, bo on ją czyści. Miejsce: zwykły krok
  `Core3D.addFxStep`. W grze widzi starą głębię i już BIEŻĄCĄ kamerę, i ma gotową rozgrzewkę (`warm`).
- three nie ma jednego polecenia na wiele rysunków. Dla grup trójkątów (etap 6) trzeba JEDNEGO rysunku pośredniego na
  materiał, z indeksami sklejonymi przez kartę. Tablica przesunięć (`worldSkinBatch`) się do tysięcy grup nie nadaje.

## 2. Rysunki pośrednie w three r183

- [K] `WebGPUBackend.draw` (~1631): `geometry.indirect` + `geometry.indirectOffset` (liczba albo TABLICA bajtów) → pętla
  `drawIndexedIndirect(bufor, przesunięcie)`. Każde przesunięcie to osobne wywołanie JS. Wspólne dla tablicy jest jedno
  ustawienie pipeline'u i wiązań.
- [K] Rekord 5 × uint32: indeksy, instancje, pierwszy indeks, bazowy wierzchołek, pierwsza instancja.
- [K] `multi-draw-indirect` nie występuje w `GPUFeatureName` (`WebGPUConstants.js`), a urządzenie tworzy three tylko z cech
  z tej listy. Są tam `indirect-first-instance`, `subgroups`, `shader-f16`.
- [K] Pierwsza instancja ≠ 0 wymaga cechy `indirect-first-instance`, bez niej WebGPU pomija rysunek. Strażnik:
  `worldBodies3D.js` ~536. Osobna geometria i osobny zakres listy na partię omija ten wymóg.
- [K] `IndirectStorageBufferAttribute` = STORAGE | INDIRECT | COPY_SRC | COPY_DST (`createIndirectStorageAttribute` ~2254).
  Kernel pisze go zwykłym `storage(args, 'uint', n)`, także jako atomowy [N].
- [K] `RenderObject.getDrawParameters` (~553): `instanceCount === 0` → three w ogóle nie rysuje. Przy rysunku pośrednim
  `geometry.instanceCount` musi zostać > 0. Dziś `metropolia21.js` (`pozycja`, ~911) po zerze gasi `mesh.visible`.
- [K] Licznik trójkątów three (`info.update`) liczy z `instanceCount` procesora, więc po zmianie kłamie. Prawdziwą liczbę
  trzeba czytać z bufora argumentów (`renderer.getArrayBufferAsync(args)`, tylko narzędzia).
- [K] Bufor dostaje przeznaczenie RAZ, przy pierwszym utworzeniu (`WebGPUAttributeUtils.createAttribute`):
  - `StorageBufferAttribute` → STORAGE | VERTEX, więc wynik kernela może być atrybutem instancji;
  - użyty jako indeks dostaje INDEX | STORAGE, ale tylko gdy utworzy go ścieżka indeksu (`createIndexAttribute` ~2213).
    Jeśli pierwszy dotknie go kernel, INDEX zabraknie i rysunek padnie na karcie. Atrapa tego nie wykryje;
  - `InstancedInterleavedBuffer` (dzisiejsze partie miasta) ma tylko VERTEX: kernel go nie przeczyta.

### Jak używa tego gra
- [K] `worldSkinBatch.js`: rekordy pisze procesor (`WorldSkinBatch.add`), kolejność i widoczność to tablica przesunięć
  z procesora co klatkę (`setDraws`, hak passa). Slot danych = pierwsza instancja. Karta nic nie wybiera. Wzór na układ
  „jeden bufor indeksów, wiele wpisów”, nie na odsiew.
- [K] `woksele/obraz.js`: pełny odsiew na karcie, trzy kernele w jednym `renderer.compute` (`odswiezListy` ~1472):
  `kListyLicz` (flagi, suma na grupę 256) → `kListySkan` (prefiks, liczby instancji do argumentów) → `kListyZapis`
  (id na miejsce). Wierzchołek czyta id z listy po `instanceIndex`. Bez atomików, więc kolejność jest stała i remisy
  głębi wypadają tak samo co klatkę. Do ringu brać ten wzór, nie `atomicAdd`.
- [K] Pass cienia zdejmuje rysunek pośredni w `onBeforeShadow` (`geo.indirect = null`) i oddaje w `onAfterShadow`, bez
  nowego pipeline'u. Kaskady cieni (etap 3) będą potrzebowały własnych list: rzecz niewidoczna dla oka rzuca cień.
- [D] Zysk wokseli: −0,35 ms w spoczynku, −1,29 ms po trafieniu (`docs/AUDYT-misja1-hala-baza-2026-11-15.md` § 7).

## 3. Głębia poprzedniej klatki (`src/3d/core3d.js`)

- [K] `composerTarget.depthTexture` (init, ~1155): jawna `DepthTexture`, format `depth24plus`, rozmiar bufora sceny (pełna
  skala, po rozdzielczości dynamicznej), próbki jak cel: 4 albo 0 z presetu (`msaaBoot`, ustalone przed urządzeniem).
- [K] Jest próbkowalna: rozmycie ruchu czyta ją `textureLoad(glebia, px, próbka)` w compute (`rozmycieRuchuTSL.js`
  `kWektory` ~118), dziś tylko próbkę 0. [N] Odczyt 4 próbek buduje się jako `texture_depth_multisampled_2d`,
  bez MSAA jako `texture_depth_2d`: ten sam kod, dwa warianty wybrane w JS.
- [K] NIE jest odwrócona (nikt nie podaje `reversedDepthBuffer`) ani logarytmiczna. 0 = blisko, 1 = pusto.
  „Najdalsze” w kaflu to MAKSIMUM głębi.
- [K] near i far zmieniają się co klatkę (`src/gra/kamera.js` `zakresPerspektywy` ~184: near = 10% odległości do celu,
  co najmniej 2; far do 1e7). Surowej głębi z dwóch klatek nie wolno porównywać. Piramida ma trzymać
  1/Z = (1 − d)/near + d/far, z near i far KLATKI, KTÓRA GŁĘBIĘ NARYSOWAŁA (ten sam wzór w `kWektory`).
  Najdalsze = MINIMUM 1/Z.
- [P] Zapas na dokładność w 1/Z jest stały: rząd 1/(near · 2^24). Przy near 100 i Z 80 000 to ok. 4 j., przy near 2 ok. 190 j.
- [K] MSAA rozwiązuje się tylko kolor. Zapis głębi MSAA zostaje między passami (`depthStoreOp: store`).

### Kolejność klatki (`Core3D.render` ~2497, kamera perspektywy, `jedenSwiat`)
0. `src/gra/start.js` `klatka` (~334): `Core3D.syncCamera(cam)`, potem haki modułów `przedRenderem` i dopiero `Core3D.render()`.
1. `_syncSceneMatrices`, potem `_runFxFrame` (~2535) — kroki `addFxStep`. Głębia N−1 cała, `cameraPersp` BIEŻĄCA (z punktu 0).
   Strona, która nie woła `syncCamera` przed `render()` (część dem), ma tu kamerę sprzed klatki [P].
2. maska słońca, uniformy postu, drugie `syncCamera` (~2579).
3. pass `bg`: `_runScenePass` woła haki, POTEM czyści kolor i głębię w tym samym passie (`clearInPass`). Hak `bg` też
   widzi głębię N−1: miejsce zapasowe, gdyby krok efektów okazał się za wcześnie. Własna praca karty w haku: `sky3D.js` `cacheHook`.
4. planety, ring-planety, (kilwater), `ortho` = warstwa 0 z ringiem, tarcze, FG. Wspólna głębia, bez czyszczenia.
5. post.
- [K] Wyjątek: `Core3D.clearInPass = false` (A/B) czyści PRZED hakami, wtedy hak `bg` widzi pustą głębię.
- [K] Klatka z rozmyciem ruchu dzieli pass gry na „świat” i „ostre” (`_runSwiatZRozmyciem`). Gotowy wzór na podział
  passa, gdyby trzeba było drugiego rysunku po świeżej piramidzie.
- [K] Do tego samego celu rysują też inne ścieżki (`setRenderTarget(this.composerTarget)` ~3300, ~3373, ~3429). Piramida
  potrzebuje znacznika „głębia pochodzi z poprzedniej klatki gry”, inaczej bez odsiewu głębią.

## 4. Ruch kamery i skok widoku (propozycja)

- Test liczyć rzutem STAREJ kamery na STARĄ piramidę: „czy ta bryła była zasłonięta klatkę temu”. Obrót nie wymaga zapasu.
  Kadr liczyć kamerą BIEŻĄCĄ. Bryła wystająca poza stary kadr albo przed near = rysować.
- Błąd zostaje jeden: rzecz odsłonięta ruchem pojawia się klatkę później. Pas odsłonięcia to najwyżej ruch oka na klatkę
  × ogniskowa / odległość zasłony. [wyliczone] 700 j./s, fov 50°, wysokość 1440: zasłona w 500 j. daje 9 px przy 240 kl./s
  i 36 px przy 60. O tyle poszerzać prostokąt testu.
- Bez odsiewu głębią (sam kadr) w klatce: pierwsza, po zmianie rozmiaru bufora albo fov, po skoku oka (miasto ma próg
  `SKOK_OKA` = 2000 j. w `metropolia21.js`), w hipercruisie i warpie, przy podzielonym ekranie i kamerze ortho.
- Okręt w ruchu też zasłania w starej głębi. Ten sam zapas powinien wystarczyć [P]. Jeśli w ruchu będzie widać dziury,
  dopiero wtedy drugi przebieg: rysuj wczorajsze widoczne → piramida → dorysuj resztę. Kosztuje dodatkowy pass z odczytem
  i zapisem celu 4 × MSAA (kod Core3D podaje do ~236 MB odczytu przy 5120 × 1440), więc nie na start.
- Macierze składać w JS w double: stary rzut × stary widok × macierz siatki, dopiero wynik do uniformu. Rekordy miasta
  są względem `mesh.position`, więc w f32 mieszczą się bez straty. Przebudowa listy zmienia ten punkt (`wyslij`).

## 5. Kernele, limity, rozgrzewka

- [K] `renderer.compute([k1, k2, …])` = jeden pass compute i jedno zgłoszenie. Kolejne rozkazy widzą zapisy poprzednich.
- Piramidę trzymać w JEDNYM buforze storage z przesunięciami poziomów, nie w mipach tekstury: jedno wiązanie, bez widoków
  mipów, ten sam wzorzec da się policzyć w Node. three umie też mipy (`StorageTextureNode.setMipLevel` ~132) [K].
- Rozmiar: pierwszy poziom 1 kafel = 4 × 4 px → 1280 × 360 przy 5120 × 1440, całość ok. 614 tys. float = 2,5 MB [wyliczone].
- Pierwszy poziom czyta 4 próbki × 7,4 mln px. Koszt NIEZNANY. Tańszy wariant: próbka 0 i prostokąt testu + 1 px.
- [K] Czas rozkazu wyznacza najdłuższy WĄTEK (pułapka 49): jeden obiekt = jeden wątek, bez pętli po obiektach w wątku.
- [K] Limit 65 535 grup na oś. Przy liczbie zamiast tablicy three sam dzieli na dwie osie (`WebGPUBackend.compute` ~1415);
  przy tablicy `[x, y, z]` trzeba pilnować samemu. Atrapa tego nie sprawdza.
- Limity (`docs/webgpu/POSTEP.md` ~196, kolumny: podstawowe / karta użytkownika) [D]: bufory storage na etap 8 / 16, wiązanie storage 128 MB / 2 GB,
  bufor 256 MB / 2 GB, wątki grupy 256 / 1024, pamięć grupy 16 / 32 KB. `GPU_REQUIRED_LIMITS` bierze maksimum adaptera,
  więc słabsza karta zostaje przy 8. Najwyżej 8 buforów wierzchołków na pipeline także na RTX 5080 (reguła `webgpu-tsl`).
- [N] Próbny kernel odsiewu: 5 wiązań (uniformy, dane, lista, argumenty, piramida), z tego 4 storage. Mieści się w 8.
- [K] Pipeline compute powstaje synchronicznie przy PIERWSZYM dispatchu. Rozgrzewka: krok `warm` albo
  `warmup.run('…', () => { renderer.initRenderTarget(composerTarget); renderer.compute(kernele); })` z małymi rozmiarami
  (wzór: `_registerPassWarmups` ~1455 i `RozmycieRuchu.rozgrzej`).
- [K] `StorageTexture.setSize` nie podnosi wersji (komentarz w `RozmycieRuchu._rozmiar`). Przy buforze problemu nie ma: przydzielić na
  największy rozmiar i zmieniać uniformy.
- [K] Zerowanie liczników rób kernelem, nie zapisem z procesora: `writeBuffer` do bufora używanego przez odłożone polecenia
  wymusza wcześniejsze zgłoszenie (`zbieraczZgloszen.js`).
- Pobieranie danych z bufora storage zamiast `attribute()` to nowy pipeline materiału. Musi powstać pod kurtyną.

## 6. Miejsce wpięcia w miasto

- [K] Wszystkie partie idą przez `partia21` (`daneDzielnic21.js` ~98): jeden przeplatany bufor 12 albo 16 float na egzemplarz, pola
  `miejsceTN`, `osTN`, `pionTN`, `adresPlanu`. Materiały czytają je `attribute(…)` w kilku plikach
  (`materialMetropolii.js` ~81/302/347, `sylwety21.js`, `parki21.js`, `piesi21.js`, `oprawy21.js`, `transport21.js`, `szkloOranzerii.js`).
- Najtańsze wpięcie bez ruszania materiałów: kernel KOPIUJE całe rekordy widocznych do bufora wynikowego, który jest
  przeplatanym atrybutem instancji. three nie ma takiej klasy, ale da się ją złożyć: `StorageBufferAttribute` z dopisanymi
  polami `isInterleavedBuffer`, `isInstancedInterleavedBuffer`, `stride`, `meshPerAttribute` (`.tmp/nanite/probaPrzeplot.mjs`).
  [N] Na atrapie karty przechodzi: kernel pisze, rysunek pośredni czyta, układ to jeden bufor 64 B na egzemplarz z czterema
  polami, przeznaczenie STORAGE | VERTEX | COPY. Prawdziwa karta NIE sprawdzona. three r183 nie obiecuje takiego użycia.
- Zapas: lista id + `storage(dane).element(lista[instanceIndex])` w jednej wspólnej funkcji zamiast `attribute()`.
- Przenikanie poziomów: oba poziomy domu muszą dostać TĘ SAMĄ decyzję głębi, inaczej w przejściu zostaje pół domu.
- Kolejność rysowania partii (`renderOrder` w `metropolia21.js` ~159) i kolejność w liście zostają bez zmian.

## 7. Grupy trójkątów (etap 6) — co wynika z karty

- Tablica przesunięć: jedno wywołanie JS na grupę. `R01-Arc` 521 tys. / 128 ≈ 4070 grup → odpada.
- WYBÓR: kernel dopisuje indeksy widocznych grup do dużego bufora indeksów i liczbę indeksów do argumentów, potem JEDEN
  rysunek na materiał. Zostaje ponowne użycie wierzchołków. Bufor na pełne `R01-Arc`: 521 tys. × 3 × 4 B ≈ 6,3 MB.
  Uwaga na INDEX (rozdział 2): utworzyć bufor ścieżką indeksu przed pierwszym kernelem.
- Zapasowo: instancja = grupa, 384 wierzchołki bez indeksu czytane ze storage. Prostsze, ale każdy wierzchołek liczy się od nowa.
- Część (`montazTN.js`) jako pole rekordu grupy: zniszczona część gasi swoje grupy flagą.

## 8. Podział na moduły (propozycja, bez wiedzy o ringu)

- `src/3d/odsiew/piramida.js` — z `depthTexture` do bufora 1/Z, pamięta kamerę i rozmiar klatki źródłowej, flaga ważności.
- `src/3d/odsiew/odsiewTSL.js` — test kuli / pudła: kadr bieżący, stara piramida; prefiks i argumenty (wzór wokseli).
- `src/3d/odsiew/odsiew.js` — rejestr partii, jeden `renderer.compute(lista)` w kroku `addFxStep`, rozgrzewka, liczniki.
- `src/3d/odsiew/odsiewWzorzec.js` — ten sam test w JS (czysty) do porównania w Node.
- adapter ringu w `src/3d/ringStocznia/` — partie, promienie brył, pary przenikania.
- potem `scripts/…` (cięcie na grupy) i `src/3d/odsiew/grupy.js`.

## 9. Pierwszy najmniejszy krok

SAM POMIAR, bez zmiany obrazu: piramida + kernel liczący dla ISTNIEJĄCYCH rekordów domów, ile egzemplarzy i trójkątów
odpada (a) kadrem, (b) głębią, osobno na partię. Wynik do bufora, odczyt `getArrayBufferAsync` tylko z narzędzia.
Kadry: `ALEJA`, `CENTRUM`, `DZIELNICA`, dok R01. Miary: procent odpadłych trójkątów, `Core3D.gpuComputeMs`, 0 pipeline'ów w klatce.
- To jest punkt 1 planu i od razu gotowa połowa etapu 5. Rekordy na próbę można skopiować do `StorageBufferAttribute`.
- Drugi krok: JEDNA partia (najcięższa z pomiaru) z rysunkiem pośrednim i przełącznikiem w F2, A/B na tej samej klatce.
- Próg decyzji: głębia odsiewa mało ponad kadr → zostaje sam kadr na karcie i od razu grupy dla `R01-Arc`.
- Odsiew nie skraca liczenia pikseli zasłoniętych przez rzeczy z TEJ SAMEJ partii. Jeśli czas zjadają piksele, a nie
  trójkąty, pomoże dopiero wcześniejszy przebieg samej głębi. To rozstrzyga pomiar, nie kod.

## 10. Niesprawdzone

- Czas piramidy i odsiewu na karcie; koszt walidacji rysunków pośrednich w Chrome przy wielu rekordach.
- Bufor storage jako przeplatany atrybut instancji na PRAWDZIWEJ karcie (na atrapie przechodzi).
- Kolejność kroków `addFxStep`: odsiew ma iść po krokach, które przestawiają siatki. Kto przestawia, sam woła `updateMatrixWorld`.
- Ile buforów storage zużywają już materiały ringu na etap (limit 8 na słabszej karcie).
- Które rzeczy przezroczyste zapisują głębię (szyby, listowie): zasłaniałyby fałszywie.
