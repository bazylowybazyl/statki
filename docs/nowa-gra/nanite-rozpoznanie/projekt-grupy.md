# Grupy trójkątów dla R01, R01-Arc i R01-Tunel (etap 6) — projekt do pisania (2026-12-23)

[Z] = zmierzone skryptem z tego katalogu (Node, bez karty), [K] = przeczytane w kodzie, [A] = sprawdzone na atrapie karty,
[?] = przypuszczenie. CZASU KARTY NIE MIERZYŁEM. Kadry prób: 2560 × 1440, FOV 50°, ustawienia oka R01 / D01 / KANAL / TUNEL z rozpoznania.
Zasłonięcie liczone z idealnej głębi tej samej klatki, tylko z tych trzech modeli. Skrypty i wydruki: rozdział 11.

## 0. Decyzje w skrócie
1. Wierzchołki zostają takie jak w GLB (położenie f32×3, normalna f32×3, barwa u16×4, 32 B). Poziom 0 to te same wierzchołki i nowa kolejność
   trójkątów. MATERIAŁ BEZ ZMIAN. Obraz poziomu 0 może różnić się tylko tam, gdzie dwie ściany leżą w tej samej głębi (inna, ale stała kolejność).
2. Kernel skleja indeksy widocznych grup do jednego bufora indeksów. Trzy rysunki pośrednie (R01, Arc, Tunel) z jednego bufora argumentów.
3. Podział na grupy: własny, całymi bryłami (`bryly`). Zestawy: przestrzenny podział meshoptimizera na trójkątach zastępczych (`sah`).
4. FLAGI `Prune` NIE UŻYWAĆ. Robi dziury, a bez niej wynik jest taki sam.
5. Próg 0,5 px przy 1440 wierszach. Przy 1 px różnice w obrazie rosną kilka razy.
6. Najpierw 6A: sam poziom 0 z kadrem i piramidą. Drabina (6B) dopiero, gdy pomiar na karcie powie, że trójkąty kosztują.

Ile trójkątów zostaje, w tysiącach (R01 + Arc + Tunel), dziś zawsze 831 [Z, `g8-tabela.txt`]:

| kadr | poziom 0: kadr | poziom 0: kadr + zasłonięcie | drabina 0,5 px | drabina 1 px |
|---|---|---|---|---|
| R01 | 806 | 166 | 152 | 138 |
| D01 | 686 | 135 | 122 | 109 |
| KANAL | 726 | 562 | 372 | 265 |
| TUNEL | 324 | 274 | 221 | 177 |

Wniosek: przy R01 i D01 prawie cały zysk daje zasłonięcie, drabina dokłada ok. 10%. W KANALE drabina daje jedną trzecią, w TUNELU jedną piątą.
Sam model `R01` prawie nic nie zyskuje na drabinie (błąd pierwszego poziomu 12 m, mediana).

## 1. Poprawki do notatek i zlecenia
- `modele.md`, tabele „w kadrze przy błędzie ≤ 1 px” i „Kadr + zasłonięcie + poziomy”: próba używała `Prune` razem z blokadą brzegu. Ta flaga usuwa
  bryłę także wtedy, gdy ma zablokowane wierzchołki (README meshoptimizera, l. 154). Pudełko przecięte granicą dwóch zestawów traci połowę.
  Moja pierwsza drabina z tą samą flagą miała od 412 (Tunel) do 117 tys. (Arc) nieszczelnych krawędzi na 100 cięć. Tych liczb nie używać.
- Rozpoznanie liczyło przy 1080 wierszach. Przy 1440 ten sam próg w pikselach jest o jedną trzecią ostrzejszy.
- `modele.md`, wniosek 1 (normalna z iloczynu w shaderze, trójkąty po 3 bajty): niepotrzebne. Oszczędza pamięć, ale wymaga drugiego materiału.
- ZLECENIE MÓWI, ŻE `klockiStoczni3D.js` JEST WOLNY. W folderze głównym ma niezapisane zmiany (23.12, 10:26, funkcja `przekroj`, l. 433–442, tor
  szybkiego ruchu). Nasza linia idzie do `dodaj()`, więc w tekście się nie spotkają, ale trzeba to uzgodnić. Zajęty jest też `src/gra/moduly.js`.

## 2. Narzędzie `scripts/ring21-grupy.mjs`

Wejście: `assets/porty-c.glb`, `porty-c.montaz.json`. Wyjście: `assets/terra-nova/porty-c.grupy.bin` i `porty-c.grupy.json`. Trwa ok. 5 s.
Wzór kodu: `g-drabina.mjs` (`buduj`, z `prune: false`). Kolejność:

1. Wczytaj model, przelicz na metry, Arc i Tunel wygnij `dopasujLukTN(geo, 6025000)`. Błąd ma być w metrach po gięciu: samo gięcie zmienia długości
   krawędzi od 0,914 do 1,131 [Z, `g14`]. Dla ringów planetarnych (ok. 6–6,7 tys. km) różnica między promieniami jest pomijalna.
   Gdy port nie ma `promienKanalu` (gięcia brak), użyć tylko poziomu 0.
2. Na każdą część montażu osobno zrób bufor zwarty do części. Drabina nigdy nie łączy części.
3. Dwa spawania. `Rp` = samo położenie (brzegi, bryły, blokada). `R` = położenie + rodzaj (alfa), na nim liczy meshoptimizer.
   Dzięki temu rodzaj NIGDY się nie miesza (0,0% trójkątów, przy samym położeniu 3,0%). Cena: przy 0,5 px o 12–18% więcej trójkątów Arc
   w KANAL / TUNEL, przy R01 i D01 bez różnicy.
4. Podział na grupy (`TNIJ.bryly`): wyspa ≤ 64 trójkątów jest niepodzielna, większą tnie `buildMeshletsSpatial(ix, P, 3, 255, 32, 64, 1)`.
   Kawałki układa podział po najdłuższej osi, aż suma ≤ 128.
5. Drabina, poziom po poziomie (`zestawy = sah`):
   - każda grupa staje się jednym trójkątem (min, max, środek pudła), a `buildMeshletsSpatial(…, 3, 5, .5)` zbiera po 3–5. To zastępuje `partitionClusters`;
   - zablokuj `Rp` wspólne dla dwóch zestawów, plus wierzchołki zablokowane na stałe;
   - `simplifyWithAttributes(ix, P, 3, zera, 1, [0], blokada, połowa, 1e9, ['ErrorAbsolute', 'Sparse'])`;
   - zostało > 85% trójkątów: zestaw kończy drabinę, a jego wierzchołki są ZABLOKOWANE NA STAŁE. Bez tego wyżej pojawiają się dziury (mój błąd, znaleziony testem);
   - wynik podziel jak w punkcie 4. To grupy następnego poziomu.
6. Zestaw pamięta kulę i błąd. Kula obejmuje kule dzieci: `computeSphereBounds` z promieniami, potem promień podnieś do max(odległość + promień dziecka).
   Błąd = max(błąd własny, błędy dzieci). Naruszeń: 0 [Z, `g7`].
7. Barwa narożnika drabiny: wierzchołek GLB o tym samym położeniu i rodzaju, z normalną najbliższą ścianie. Dla 58–67% narożników taki wierzchołek
   ma normalną w granicach 5° i wystarcza jego numer. Dla reszty powstaje nowy wierzchołek (kopia położenia i barwy, własna normalna):
   razem 613 749, przy 1 517 790 w GLB [Z, `g3`]. AO nie jest wtedy mieszane. 4–8% narożników nie ma podobnej ściany i bierze najbliższą.

### Dlaczego tak (R01-Arc, tysiące trójkątów po kadrze i zasłonięciu, próg 0 / 0,5 / 1 px) [Z, `g2-drabina.txt`]

| podział / zestawy | zablokowane wierzchołki | R01 | KANAL |
|---|---|---|---|
| `buildMeshlets` / mediana | 12,4% | 49 / 35 / 23 | 469 / 290 / 215 |
| `buildMeshletsFlex` / sah | 10,5% | 48 / 33 / 23 | 469 / 287 / 209 |
| `buildMeshletsSpatial` / sah | 25,5% | 41 / 31 / 24 | 460 / 307 / 234 |
| całe bryły / sah | 6,5% | 45 / 30 / 22 | 461 / 284 / 205 |
| całe bryły / sah, `Prune` tylko na bryłach całych w zestawie | 6,5% | 45 / 30 / 22 | 461 / 284 / 205 |
| całe bryły / sah, bez `Prune` | 6,3% | 45 / 30 / 22 | 461 / 284 / 203 |

- `Spatial` daje najbardziej zwarte pudła (mediana półprzekątnej 158 m wobec 254 m), ale tnie małe pudełka i blokuje cztery razy więcej wierzchołków.
- Zestawy po wspólnym brzegu zamiast `sah` dają różnicę kilku procent, nie warto. Czas wszystkich sposobów: 2–13 s.
- Bezpieczne usuwanie brył nic nie daje w kadrach gry. Różni się tylko najgrubsze możliwe cięcie: 58 tys. trójkątów bez usuwania, 30 tys. z usuwaniem.
  Ważne byłoby dopiero dla ringu widzianego z orbity. Kod jest w `uprosc`, gdyby był potrzebny.

Wynik: poziom 0 ma 5630 + 2524 + 789 grup (śr. 93 trójkąty), drabina 8401 grup i 776 tys. trójkątów, 3931 zestawów, 8 / 7 / 6 poziomów.

## 3. Format pliku

GLB zostaje. Plik dokłada tylko kolejność i drabinę. Nagłówek JSON (importowany jak `porty-c.montaz.json`) podaje liczby, przesunięcia i skrót SHA-256 z GLB.
Liczby są potrzebne od razu, bo rozmiary i zakresy bloków wchodzą do kerneli, a dane dochodzą po `fetch`.

| tablica | typ | rozmiar |
|---|---|---|
| kolejność trójkątów poziomu 0, numer względem początku części (największa część 58 940) | u16 na trójkąt | 1,7 MB |
| indeksy drabiny: numer wierzchołka GLB albo `n0 + k` dla nowego | u32 × 3 | 9,3 MB |
| nowy wierzchołek: numer źródła (położenie, barwa) | u32 | 2,5 MB |
| grupa: pierwszy trójkąt, liczba, część, zestaw własny, zestaw rodzica | u32 × 4 | 0,3 MB |
| zestaw: błąd w metrach, lista zestawów-dzieci | f32 + u32 | < 0,1 MB |

Razem ok. 14 MB, spakowane ok. 5 MB [?, z `g14`: same indeksy 19,3 → 5,9 MB]. GLB ma 62 MB. Zestawy zapisane od najniższego poziomu.

### Co liczyć po wczytaniu (modele są już wygięte i obrócone przez `portyC.js`)
- położenia i barwy nowych wierzchołków: kopia ze źródła. Normalne: suma iloczynów wektorowych trójkątów, które ich używają;
- pudła grup i kule zestawów, zestawy od dołu, jednym przejściem;
- PUDŁA W OSIACH DOKU. `portyC.js` obraca geometrię o kurs portu (`geo.rotateZ`). Pudło w osiach świata przy kursie 45° przepuszcza o 4–10% więcej
  trójkątów [Z, `g15`]. Wierzchołki do pudeł obrócić o −kurs, a do macierzy układu dołożyć `Rz(kurs)`: `matrixWorld · Rz(kurs)`;
- wyrównanie: grupy każdego modelu zaczynają się od wielokrotności 256, reszta bloku ma liczbę 0. Razem 17 664 miejsca, 69 bloków.

Karta: wierzchołki 68 MB + indeksy źródłowe 19 MB + wynik 10 MB + grupy 1 MB = 99 MB. Dziś 58,5 MB, samo 6A 69 MB.
Dopóki działa przełącznik F2, dawne siatki zostają obok (+58,5 MB).

## 4. Rysunek

Pięć kerneli w jednym `renderer.compute(lista)`, pełny kod: `g-kernele.mjs`. Bez atomików, więc kolejność jest stała.

| kernel | wątki | robi | bufory storage |
|---|---|---|---|
| `grZestawy` | 1 na zestaw (3931) | `stan = błąd · K ≤ τ · max(near, odległość − promień)` | 2 |
| `grLicz` | 1 na grupę, po 256 | żywa, część cała, kadr (potem piramida); prefiks w bloku | 6, z piramidą 7 |
| `grSkan` | 1 wątek, 69 kroków | prefiks bloków, argumenty trzech rysunków, liczba widocznych grup do rozkazu | 3 |
| `grLista` | 1 na grupę | (grupa, miejsce w wyniku) | 3 |
| `grSklej` | ROZKAZ POŚREDNI: grupa robocza = widoczna grupa, 128 wątków | wątek = JEDEN TRÓJKĄT, trzy indeksy | 4 |

- Wątek na trójkąt, nie na grupę. Czas rozkazu wyznacza najdłuższy wątek (pułapka 49), a grupa to 384 zapisy. Rozkaz pośredni ma na pewno
  mniej niż 17 664 grupy robocze (tyle jest wszystkich miejsc), limit to 65 535. Zajęte jest średnio 93 ze 128 wątków.
- DECYZJA DRABINY NA ZESTAW, NIE NA GRUPĘ. Grupa żyje, gdy `stan[własny] && !stan[rodzica]`. Obie strony brzegu czytają tę samą liczbę, więc zaokrąglenia nie zrobią dziury.
- Wynik nigdy nie przepełni bufora: zestaw oddaje najwyżej 85% swoich trójkątów, więc żadne cięcie nie przekracza poziomu 0 (sprawdzone na 300 cięciach).
- Pełny poziom (6A, A/B) = `τ = −1` [A, `g12`]. Przy dzisiejszych danych `τ = 0` daje to samo, ale przepuściłoby zestaw o błędzie zero.

```js
// grZestawy
const d = max(U.near, length(kula.xyz.sub(U.oko)).sub(kula.w));
stan.element(i).assign(blad.mul(U.k).lessThanEqual(d.mul(U.tau)).select(uint(1), uint(0)));
// grLicz: m = (pierwszy trójkąt, liczba | część << 8, zestaw własny + 1, rodzic + 1), 0 = brak
If(m.y.bitAnd(uint(255)).greaterThan(uint(0)).and(wl.equal(uint(1))).and(rodz.equal(uint(0))).and(zgaszona.equal(uint(0))), () => { /* kadr: 5 płaszczyzn; piramida */
  If(widoczna, () => { f.assign(m.y.bitAnd(uint(255)).add(uint(65536))); }); });          // trójkąty w dole, widoczne << 16
const s = skan(LA, LB, lane, f);  flagi.element(g).assign(s.sub(f).bitOr(/* f > 0 */ 1 << 30));   // przesunięcie w bloku + znacznik
// grSklej: .computeKernel([128]).setCount(aRozkaz)
const l = lista.element(workgroupId.x), m = meta.element(l.x).xy, t = invocationLocalIndex;
If(t.lessThan(m.y.bitAnd(uint(255))), () => { const a = m.x.add(t).mul(3), b = l.y.add(t).mul(3); for (let k = 0; k < 3; k++) wynik.element(b.add(k)).assign(zrodlo.element(a.add(k))); });
```
Warunek „liczba > 0” jest potrzebny: bez niego puste miejsca wyrównania wchodziły na listę (wyłapała to próba `g12`).

### Bufor INDEX | STORAGE w three r183 [K + A]
- Bufor dostaje przeznaczenie raz: `WebGPUAttributeUtils.createAttribute` tworzy go tylko, gdy jeszcze go nie ma (l. 70–72).
- Ścieżka indeksu daje INDEX | COPY, a dla `StorageBufferAttribute` dokłada STORAGE (`WebGPUBackend.createIndexAttribute` ~2213).
- Kernel dochodzi inną drogą: `Bindings._init` (l. 227) → `createStorageAttribute` → STORAGE | VERTEX, BEZ INDEX. Kto pierwszy, ten decyduje.
- KOLEJNOŚĆ: 1. `aWynik = new StorageBufferAttribute(new Uint32Array(3 · 830 896), 1)`, wypełniony poziomem 0. 2. `renderer.backend.createIndexAttribute(aWynik)`.
  3. `geometry.setIndex(aWynik)`, `geometry.setIndirect(aArgs, 20 · model)`. 4. Pierwszy `renderer.compute`.
  Późniejsze wejście tego samego bufora do kernela niczego już nie tworzy. Atrapa pokazuje `INDEX|STORAGE`, a przy odwrotnej kolejności `VERTEX|STORAGE` bez żadnego błędu,
  więc test musi sprawdzać samo przeznaczenie.
- W kernelu wiąże się zwykłym `storage(aWynik, 'uint', n)`. Compute i rysunek to osobne passy, więc zapis i odczyt się nie gryzą.
- Rozkaz pośredni: gdy `compute` nie dostanie drugiego argumentu, bierze `computeNode.count` (l. 1398), a tam może stać `IndirectStorageBufferAttribute` (l. 1406–1410).
  Przesunięcie jest zawsze 0, więc rozkaz ma WŁASNY bufor 3 × u32 (na start `[0, 1, 1]`). Działa w środku listy kerneli [A].
- Argumenty: kernel pisze tylko słowa 0 i 2. Liczba instancji 1 jest stała, pierwsza instancja 0, więc `indirect-first-instance` niepotrzebne.
- `geometry.setDrawRange(0, liczba indeksów modelu)`: rysunku nie zmienia, ale bez tego licznik three zawyża każdą z trzech siatek do całego bufora.
- Zwolnienie: `geometry.dispose()` niszczy indeksy i wierzchołki (`Geometries.js` 185), wspólne tylko raz, bez błędu [A]. ARGUMENTY I BUFORY KERNELI ZOSTAJĄ:
  zwolnić je samemu (`backend.destroyAttribute`, `kernel.dispose()`).

### Porównanie z wariantem „instancja = grupa, 384 wierzchołki ze storage”

| | indeksy sklejane | instancja = grupa |
|---|---|---|
| wierzchołków na trójkąt | ok. 1,8 (z rozpoznania: 232 na grupę 127) | 3 |
| KANAL przy 0,5 px (372 tys. trójkątów) | ok. 0,68 mln | 1,12 mln |
| materiał | bez zmian | nowe źródło położenia, normalnej i barwy, drugi pipeline |
| dodatkowa praca | jeden kernel kopiujący, 10 MB | brak |

Wybór: indeksy. Zysk na wierzchołkach jest umiarkowany, rozstrzyga nietknięty materiał. Wielu egzemplarzy (miasto, okręty) ten sposób nie obsłuży jednym rysunkiem.
Tam indeks może nieść (miejsce na liście << 8 | wierzchołek w grupie), a shader czyta dane ze storage. To osobny krok, nie teraz.

## 5. Montaż, zniszczenia i inni czytelnicy geometrii [K]

- Część montażu = pole grupy. 194 części razem, flagi w tablicy bitów (`aCzesci`, 7 słów). `zgas(model, kod)` ustawia bit i `needsUpdate`. Gasną grupy wszystkich poziomów,
  sąsiednie części się nie zmieniają, bo drabina nie przechodzi przez granicę części. Sprawdzone na trzech zgaszonych częściach [A, `g12`].
- PEŁNA GEOMETRIA ZOSTAJE NA PROCESORZE i dalej jest źródłem prawdy (`porty[i].geo / kanal / tunel`). Podmieniamy tylko `mesh.geometry`.

| kto czyta | co | skutek |
|---|---|---|
| `mapyStoczni.js: cienSlonecznyTN`, `mapaCieniaTN` | `[geo, kanal, tunel]` podane przy budowie materiału: `attributes.position`, `index.array` | bez zmian, trzyma własne odnośniki. Zgaszona część nadal rzuca cień: przy zniszczeniach pominąć jej zakres |
| `montazTN.js: wydzielCzescTN` | `userData.montazTN`, `index`, atrybuty | dawać oryginał, nie `mesh.geometry`. Dziś woła ją tylko test |
| `klockiStoczni3D.js: przekroj` | `tunel.visible` | działa: osobna siatka, osobny rekord argumentów. Kernel wybiera grupy tunelu na darmo |
| `klockiStoczni3D.js: dispose` | `m.geometry.dispose()` | zwalnia aktywny wariant, drugi zwalnia adapter |
| `modul.js` (l. 249, 383, 396) | siatka `RingStocznia:R01`: `material`, `visible` | bez zmian, nazwy siatek zostają |
| `materialStoczniTN.js` | `position`, `normal`, `color` | bez zmian |
| `castShadow` | w `ringStocznia/` nikt | kaskady cieni (etap 3) dostaną własną listę: kadr światła, bez piramidy oka |
| `ring21-geometria-strona.js` | nazwy siatek | po podmianie czytać `getArrayBufferAsync(aArgs)` |
| testy `r01Skala`, `r01Tunel`, `r01Montaz`, `orbita21`, `ringStoczniaKlocki` | wynik `wczytajPortyC` | bez zmian, bo plik nietknięty |

## 6. Ruch: co widać przy przełączeniach [Z, `g6-jakosc.txt`]

Obraz z procesora: 4 próbki na piksel, środek kadru 960 × 540, barwa z AO + Lambert, oprawy HDR. To NIE jest materiał gry: nie zna wnętrz biur za szybami ani bloomu.
‱ = pikseli na 10 000 różnych o ponad 8 / 32 z 255. Dla porównania: samo przesunięcie oka o 5 m zmienia o ponad 8 od 513 do 748 ‱ (poziom 0, `dziurawe/g4-ruch.txt`).

| próg | KANAL >8 / >32 | TUNEL | R01 | drganie obrazu (poziom 0: 2,98 / 3,27 / 2,20) |
|---|---|---|---|---|
| 1 px | 195 / 73 ‱ | 301 / 102 | 96 / 32 | 2,74 / 2,85 / 2,15 |
| 0,5 px | 41 / 6 ‱ | 87 / 29 | 34 / 12 | 2,97 / 3,17 / 2,19 |
| 0,25 px (z usuwaniem brył) | 20 / 1 ‱ | 24 / 4 | 8 / 2 | 2,98 / 3,26 / 2,20 |

- DRABINA NIE LECZY MIGOTANIA. Przy 0,5 px drganie spada najwyżej o 3%, przy 1 px o 2–13%. Leczy je dopiero łączenie klatek (etap 4).
- PRZEŁĄCZENIA SĄ RZADKIE: 0,1–0,6 zestawu na 5 m lotu, czyli przy 700 m/s ok. 15–80 na sekundę w całym modelu. Jedno zmienia przy 0,5 px średnio 0–31 pikseli
  (o ponad 8), przy 1 px 12–73. Próba mała (12–36 przełączeń na kadr) i liczona przy oku cofniętym o 100 m, więc to rząd wielkości.
- OPRAWY (10–16% trójkątów świeci) w osobnej drabinie z błędem ×4, przy 0,5 px: KANAL 47 → 44, TUNEL 90 → 64, R01 36 → 23 ‱ za 3–5% trójkątów więcej. Podobny zysk
  daje samo obniżenie progu za tyle samo trójkątów. Na start jedna drabina. Gdy w grze (z bloomem) lampy będą wyskakiwać, dołożyć `rozdziel` z `g-drabina.mjs`.
- Zasady: próg 0,5 px z prawdziwej wysokości bufora; przełącznik progu tylko dla narzędzi.
  Oko drabiny (nie kadru) przestawiać dopiero po 10 m ruchu, żeby wstrząs kamery nie przełączał tam i z powrotem. Oko jest jedno dla wszystkich zestawów, więc szczelność zostaje.
  Progu na zestaw z własną pamięcią nie robić: rodzic i dziecko mogą się rozejść i narysują się oba.
- Przenikania szumem nie robić. Wymaga `discard`, a ten wyłącza wczesny test głębi, który ratuje ten drogi materiał.

## 7. Pliki i wpięcie
- `src/3d/odsiew/grupyTSL.js` (kernele), `grupyWzorzec.js` (czysty JS), `grupy.js` (bufory, krok, podmiana, zwalnianie). Bez wiedzy o ringu.
- `src/3d/ringStocznia/grupyR01.js` — adapter: wczytanie `.bin`, przeliczenie po gięciu, flagi części.
- Wspólne z `projekt-partie.md`: `kadr.js` (płaszczyzny w double), `piramida.js`, `nastawy.js`, przełącznik przez `stanStoczni.js: wyborStoczni`.
- JEDNA LINIA w `klockiStoczni3D.js: dodaj()`, za `siatkiPortowC(…)` (l. 390) i pętlą, przed wpisem rozgrzewki (l. 424):
  `this._grupy = grupyR01(this.siatki, this.porty, Core3D);`, a w `dispose()` przed pętlą `this._grupy?.dispose()`.
- `dodaj()` jest synchroniczne, plik dochodzi później. To nie szkodzi: układ wierzchołków jest ten sam co w GLB, więc podmiana `mesh.geometry` nie tworzy
  ŻADNEGO pipeline'u (0 przy 32 B, 1 przy normalnej w snorm16x4 [A, `g13`]). Rozgrzewka siatek zostaje bez zmian. Dlatego nie ściskać normalnej.
  Do czasu wczytania rysuje się dawna siatka. Brak pliku albo zły skrót GLB: wpis do `zglos` i dawna siatka.
- Kernele: `Core3D.addFxStep({ name: 'grupy R01', update, warm })`, z `warm` pustym rozkazem `renderer.compute(lista, [0, 1, 1])`. Czekanie na plik przez `Core3D.warmup.run`.
- `frustumCulled = false` na podmienionych siatkach. Krok nic nie liczy, gdy grupa stoczni jest schowana.
- Kamera w kroku jest bieżąca, więc kadr i drabina nie mają opóźnienia. O klatkę spóźniona jest tylko piramida.

## 8. Testy w Node
1. `ring21Grupy.test.mjs` (plik wobec GLB): kolejność poziomu 0 jest permutacją w każdej części, suma = 830 896; grupy ≤ 128; jedna grupa = jedna część; skrót GLB zgodny; rodzaj jednolity w każdym trójkącie.
2. SZCZELNOŚĆ, dwie miary, obie dziś dają 0:
   a) na zestaw: każda krawędź wspólna dwóch zestawów zostaje po uproszczeniu w obu (38 132 / 6438 / 6536 krawędzi, zmienionych 0). Bez wyjątków;
   b) na cięcie: suma krawędzi skierowanych znika wszędzie poza otwartymi krawędziami modelu (20 oczu × 5 progów na model). Otwarte krawędzie dotyczą 13% wierzchołków Arc, dlatego sama ta miara nie wystarcza.
   KONTROLA UJEMNA w teście: odwrócenie co 97. stanu daje tysiące nieszczelności, a `Prune` na całości zmienia 2383 krawędzie Arc.
3. PORZĄDEK: błąd rodzica ≥ dziecka, kula rodzica obejmuje kulę dziecka, żadne cięcie nie przekracza poziomu 0.
4. WZORZEC WOBEC KERNELA (`g12` gotowe do przeniesienia): WGSL z three wykonany w JS na prawdziwych danych. 16 układów: ta sama lista grup, 0 złych indeksów (625 tys. do 2,4 mln na układ), zgodne argumenty.
   Potrzebny tłumacz z barierami: `tlumaczGrupe` z `projekt-partie.md` albo `g-wgslNaJs.mjs`. Uwaga: „przetłumaczył się” nie znaczy „działa”, obecny tłumacz przepuszcza `workgroupId` jako teksturę.
   Do dopisania: piramida, zero widocznych grup, wszystkie części zgaszone.
5. Atrapa: `aWynik` ma INDEX i STORAGE, a przy odwrotnej kolejności test wykrywa brak INDEX; ≤ 8 buforów storage; podmiana i powrót = 0 nowych pipeline'ów; po `dispose` żaden bufor nie zostaje.
6. Zgaszona część: jej trójkątów nie ma na żadnym poziomie, reszta wyniku bez zmian.

## 9. Kolejność prac
1. Narzędzie z samym poziomem 0 i testy 1, 4, 5. 2. `grupyTSL`, `grupy`, adapter z `τ = −1` i kadrem, pod przełącznikiem. 3. NA KARCIE: obraz zgodny z dawnym (poza remisami głębi), czas passa i compute na zmianę.
4. Piramida z etapu 5. Od tego miejsca jest zysk przy R01 i D01. 5. Decyzja po pomiarze: drabina tylko, gdy KANAL albo TUNEL ogranicza geometria.
6. Drabina, testy 2 i 3, ocena w ruchu przez użytkownika.

## 10. Ryzyka
- Jeśli czas zjadają piksele, a nie trójkąty, grupy nic nie dadzą. Materiał R01 jest ciężki, więc to możliwe.
- Bez piramidy zysk jest mały: kadr sam odrzuca 3% trójkątów w R01, 17% w D01, 13% w KANALE. Tylko w TUNELU 61%.
- Prawdziwa karta nie widziała jeszcze bufora INDEX | STORAGE ani pośredniego rozkazu compute w tej grze (w `src/` nikt go nie używa, rysunki pośrednie tak). Chrome sprawdza każdy rysunek pośredni, koszt przy trzech powinien być mały [?].
- Raster próby nie zna szyb z biurami. Przesunięcie brzegu szyby może być w grze bardziej widoczne niż w tabeli.
- `backend.createIndexAttribute` to wewnętrzna metoda three. Przy podnoszeniu wersji pilnuje jej test 5.

NIESPRAWDZONE: czas karty (kernele, rysunek, piramida). Zasłonięcie z poprzedniej klatki i przez miasto oraz korpus. Wygląd w prawdziwym materiale. Dawny świat bez gięcia. Czas wczytania w grze.

## 11. Próby w `.tmp/odsiew/`
`g-wspolne`, `g-drabina`, `g-kernele`, `g-raster`, `g-wgslNaJs` — wspólne moduły. `g1` podział, `g2` metody drabiny, `g3` rodzaje i wierzchołki, `g5` częstość przełączeń (pierwsza, dziurawa drabina),
`g6` obraz, `g7` i `g9` szczelność, `g8` tabela końcowa, `g10` i `g13` three na atrapie, `g11` granice tłumacza, `g12` wzorzec, `g14` rozmiar i gięcie, `g15` kurs.
`dziurawe/` — wyniki pierwszej, błędnej drabiny. Zostawione jako dowód, NIE UŻYWAĆ.
