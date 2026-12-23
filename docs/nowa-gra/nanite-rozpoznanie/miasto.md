# Miasto i listy — rozpoznanie przed odpowiednikiem Nanite (2026-12-23)

[Z] = zmierzone skryptem w Node, [K] = przeczytane w kodzie, [P] = przypuszczenie. Bez karty i bez gry: tu są trójkąty,
NIE milisekundy. Numery linii z 23.12, pliki są w edycji, więc szukaj po nazwie funkcji. Siostrzane notatki: `karta.md` (three
i rysunki pośrednie), `modele.md` (R01, podział na grupy).

Skrypty (każdy przebieg ok. 13 s): `node .tmp/nanite/miasto.mjs [--wiersze=1440] [--aspekt=1.7778] [--tylko=ULICE] [--szczegoly=1]`,
potem `suma.mjs` (sumy trzech przebiegów) i `plan.mjs` (samo miasto + skład planu). Pełne tabele: `miasto-wynik.txt`
(1440, 16:9, także siatka po siatce), `miasto-wynik-1080.txt`, `miasto-wynik-32x9.txt`, dane `miasto-*.json`.

## 1. Najkrócej

- Na 2,0–2,5 mln trójkątów samego miasta (bez przęseł) po odsiewie egzemplarzy zostaje 8% w ALEI, 30% w CENTRUM, 37% w ULICACH.
- Prawie cały zysk nad ulicami daje KADR i dokładny próg postaci, nie zasłonięcie. Piramida głębi zdejmuje w CENTRUM
  i ULICACH 3–5% trójkątów, w ALEI 18% (to ok. 3/4 tego, co jest w kadrze i nie jest zwinięte).
- Dwie rzeczy da się wziąć bez piramidy: przęsła kanału nie mają żadnego odsiewu, a listy przenikania trzymają pełne modele domów,
  które wierzchołek zwija do punktu.

## 2. Ile rysuje dziś [Z] (1440 wierszy, 16:9, kąt 50°)

Kadry z `KADRY_STOCZNI` (`src/gra/stocznia/modul.js`), oko liczone jak w `wierzcholki.mjs`. Trójkąty w tysiącach.

| rodzina | ALEJA egz. / tr. | CENTRUM | ULICE | DZIELNICA |
|---|--:|--:|--:|--:|
| domy TN2 (3 modele) | 9972 / 1295 | 12789 / 942 | 16532 / 690 | 3940 / 126 |
| – pełny 1728, stałe + przenikanie | 16 + 453 / 28 + 783 | 0 + 231 / 0 + 399 | 0 | 0 |
| – średni 120, stałe + przenikanie | 1593 + 453 / 191 + 54 | 1376 + 231 / 165 + 28 | 1830 / 220 | 0 |
| – daleki 32, stałe + przenikanie | 5050 + 2407 / 162 + 77 | 7342 + 3609 / 235 + 115 | 9633 + 5069 / 308 + 162 | 1842 + 2098 / 59 + 67 |
| bryły (6 tr.) | 11953 / 72 | 17356 / 104 | 22879 / 137 | 16405 / 98 |
| duże budynki | 1625 / 413 | 2262 / 453 | 2764 / 546 | 2325 / 288 |
| drzewa | 3860 / 287 | 4263 / 273 | 3275 / 210 | 0 |
| jezdnie | 4635 / 202 | 5102 / 222 | 5866 / 256 | 1713 / 73 |
| grunt (jedna siatka) | 146 | 139 | 146 | 152 |
| taras i pasaż (Blender) | 62 / 38 | 98 / 38 | 79 / 30 | 68 / 27 |
| trawniki, cienie koron | 4288 / 22 | 4629 / 21 | 3589 / 17 | 0 |
| przęsła i bramy | 2697 / 533 | 2683 / 512 | 2894 / 579 | 2960 / 602 |
| **RAZEM** (siatek / egz. / tr.) | 83 / 39,1 tys. / 3009 | 87 / 49,2 tys. / 2705 | 81 / 57,9 tys. / 2612 | 68 / 27,4 tys. / 1367 |

Poza sumą: ruch uliczny, piesi, kolej (13–76 tys. tr., liczone, ale bez badania widoczności) i frachtowiec M03 (261 tys. tr.
w ULICACH, cały poza kadrem). „Przęsła i bramy” obejmują też statki taboru z atrybutem `osadzenie`.

Przy 1080 wierszach razem 2537 / 2242 / 2262 / 1291 tys., przy 32:9 i 1440 — 3211 / 3002 / 2914 / 1498 tys.
UWAGA: `wierzcholki.mjs` nie podaje `viewH`, więc liczy progi dla 1080.

## 3. Ile z tego idzie na darmo [Z]

Każdy trójkąt trafia dokładnie do jednej kolumny (poza „widoczne”). % z RAZEM.

| | ALEJA | CENTRUM | ULICE | DZIELNICA |
|---|--:|--:|--:|--:|
| zwinięte progiem w wierzchołku | 538 (18%) | 507 (19%) | 129 (5%) | 24 (2%) |
| egzemplarz poza kadrem | 1583 (53%) | 1286 (48%) | 1521 (58%) | 748 (55%) |
| egzemplarz za zasłoną (piramida głębi) | 545 (18%) | 105 (4%) | 65 (2%) | 46 (3%) |
| **zostaje po odsiewie egzemplarzy** | **196 (7%)** | **668 (25%)** | **751 (29%)** | **397 (29%)** |
| grunt (bez podziału na egzemplarze), w tym w kadrze | 146, w kadrze 48 | 139, 60 | 146, 20 | 152, 72 |
| zostałoby po odsiewie grup po 128 trójkątów | 82 (3%) | 495 (18%) | 618 (24%) | 319 (23%) |
| trójkąty z widocznym pikselem | 26 (1%) | 293 (11%) | 365 (14%) | 286 (21%) |
| egzemplarze, które zostają | 813 | 19 294 | 23 920 | 10 632 |

To samo dla SAMEGO MIASTA (bez przęseł): zostaje 196 z 2475 / 668 z 2193 / 751 z 2033 / 289 z 765 tys.
Przy 32:9 zostaje 11 / 31 / 37 / 37% z RAZEM.

Wnioski z liczb:
- POZA KADREM. Procesor odsiewa stożkiem o połowie kąta 43,6° (do rogu kadru) + 0,24 rad = 57° (`przebudowa`, `katWidoku`),
  a kadr ma 25° × 40°. Zapas jest potrzebny, bo listy żyją do 183 m drogi albo 8,5° obrotu. Kernel co klatkę go nie potrzebuje.
- PRZĘSŁA. `wypelnij` w `przesla21.js` stawia całe ±177 sektorów bez testu kadru. W CENTRUM i ULICACH 100% z 512–579 tys.
  trójkątów jest poza kadrem, w ALEI 81% poza kadrem i 19% za zasłoną.
- ZWINIĘTE. Pas list to pas przenikania + `zapas` 260 m. Przy 1440 wierszach próg pełnego modelu `b2` = 515 m, pas przenikania ±90 m,
  a pas LIST ±350 m (165–865 m). W CENTRUM 99% z 399 tys. trójkątów pełnego modelu jest zwiniętych, w ALEI 56% z 783 tys.
  (1,3 mln wierzchołków, bo TN2 jest bez indeksu). Próg liczony co klatkę na karcie usuwa zapas i te trójkąty.
- PRZED GRUPAMI 128. Domy TN2 dalekie (32) i bryły (6) są mniejsze od jednej grupy, więc etap 6 nic w nich nie zmienia.
  W mieście grupy zdejmują po odsiewie egzemplarzy jeszcze 18–26% w CENTRUM i ULICACH: duże budynki 211 → 168 i 272 → 242 tys.
- DROBNICA. Trójkąty poniżej 1 px (1440 wierszy) to wśród widocznych 55–94% w jezdniach (krawężniki, podpory), 55–78% w drzewach
  nad ulicami, 18–41% w dużych budynkach, 5–23% w domach. Jezdnia ma 44 trójkąty i JEDEN poziom szczegółu na całym zasięgu.
  To kandydat do tańszego modelu z daleka, niezależnie od Nanite.

## 4. Jak liczyłem i gdzie wynik jest przybliżony

Zamiast promieni po mapie wysokości jest programowy rasteryzator w Node: prawdziwe trójkąty z list (`P.siatki`), przekształcone wzorami
z materiałów, głębia 960 × 540 (32:9: 1920 × 540). Obraz kontrolny `miasto-glebia.png` (ALEJA, CENTRUM / ULICE, DZIELNICA) pokazuje
wieże, domy i przystanek na swoich miejscach. Egzemplarz za zasłoną = jego ramka na poziomie piramidy z 2–3 tekselami boku.
Sprawdzian: żaden egzemplarz odrzucony piramidą nie miał widocznego trójkąta (0 błędów we wszystkich 12 przebiegach).

Ograniczenia:
- piramida z TEJ SAMEJ klatki i pełnej głębi. W grze będzie z poprzedniej, więc przy ruchu odsieje mniej;
- zasłaniają: domy, bryły, duże budynki, przęsła, taras, grunt. Nie zasłaniają: jezdnie, drzewa, szkło, STOCZNIA (`porty-c.glb`),
  planeta i okręt gracza. Prawdziwe zasłonięcie jest więc trochę większe;
- korony drzew są bez kształtu z `wierzcholekDrzewa` (ramka szer. × 0,92 szer. × wys.), zanikanie szumem liczone jako widoczne;
- grupy 128 to kolejne trójkąty z indeksu, nie prawdziwy podział. Traktuj jako rząd wielkości;
- „widoczne” to próbka w środku piksela przy 540 wierszach, przy 1440 trafi się więcej drobnych trójkątów;
- kadry DZIELNICA nie uwzględniają przesunięcia o środek masy okrętu (w `KADRY_STOCZNI` bez `naStanowisko`).

## 5. Które listy układa procesor [K]

`src/3d/ringStocznia/metropolia21.js`. `pozycja` (~870) uruchamia generator `przebudowa` (~768), gdy zmieni się sektor (1892 m),
oko przejedzie 183 m, kamera obróci się o ~8,5° albo zmieni się `montaz.rewizja`. Porcje po 0,6 ms na klatkę, wysyłka na końcu
(`wyslij` + `zbierzZakres`, ok. 2 MB). Plan podaje 4–6 ms na przebudowę (nie mierzyłem).

Kolejność w `przebudowa`:
1. `grunt.zacznij / krok` (nawierzchnia, siatka z rosnącym indeksem, tylko przy zmianie sektora);
2. `ogrody` (~247, z `konsola`), `gornyTaras` (~587: `gzyms`, Korona, wieże i domy na dachu, `niskieNaTarasie` ~560,
   `drogiNaTarasie` ~533);
3. dla każdego okresu planu od najbliższego: `artykulacja` (~648: pierzeje-dominanty, przystanki, wieże), `zbierzKomorki` (~708:
   komórki 576 m w kadrze, pasami po 1,5 km), `miasto` (~722: `ruch.drogi`, `pawilon`, `pierzeja`, `zagajnik`, `domTN` ~409);
4. `sad` (~334): drzewa sadzone na modelach już WPISANYCH do list — czyta gotowe rekordy i `p.adresy`;
5. zatwierdzenie: `PROGI_LOD_DOMOW`, `userData.lodProg`, `wyslij` wszystkich siatek naraz.

Osobno, co klatkę: `ruch.ruch` (auta, kolej, piesi, latarnie). Osobno, przy zmianie sektora: `wypelnij` w `przesla21.js`.

Plan (`miasto-21.bin`) [Z]: 199 628 działek na okres 36,9 km — 143 329 domów, 49 585 parków, 6692 duże budynki — i 100 768 odcinków dróg.
Rekord działki to 8 liczb: s, t, kąt, typ, długość, szerokość, wysokość, wariant. To 6,4 MB na okres, ten sam dla całego ringu.

## 6. Co z logiki musi przejąć kernel

Proponowany podział [P]: plan na karcie raz (działki w kolejności komórek + ramki komórek), kernel 1 wybiera komórki (kadr, zasięg),
kernel 2 działki, wynik do list na siatkę i argumentów rysunku pośredniego.

| co | gdzie dziś | co przenieść |
|---|---|---|
| progi postaci | `domTN`, `progiLod`, `strefaDomu` (wzorzec) | `b2`, `b1`, `k0`, `b0min` już są uniformem `PROGI_LOD_DOMOW`; próg bryły zależy od wysokości domu |
| pas przenikania | `pasListy` = `polPasa` + 260 m | co klatkę wystarczy `polPasa`: bliźniak wchodzi do obu list dokładnie wtedy, gdy materiał go dzieli |
| znaczniki bliźniaka | ćwiartki `miejsceTN.w` (0,25 / 0,5), ujemna szerokość bryły | zostają bez zmian, materiały je czytają |
| para średni / daleki BEZ przenikania | `LOD_DOMOW.pary` = 5, `rozrzut` 0,1 | próg ± 10% z numeru: `Math.imul(id, 2654435761) >>> 24`, czyli mnożenie u32 |
| osobne listy „-P” | materiał z odrzucaniem pikseli kosztuje | dwa pojemniki na postać zostają, inaczej wraca koszt braku wczesnego testu głębi |
| koniec zasięgu brył | `koniecDomu`, `poczatekKonca`, `zanikKonca` | trzy przypadki: dom, dach tarasu (9650 m), dominanta (303 × wysokość), kodowane znakiem pól |
| duże budynki | `wPare`, `progPary` × `q`, `BEZ_PRZENIKANIA` | dwie listy na KAŻDY z 27 typów, próg rodziny dziś w `userData` siatki |
| wariant wieży | `typWiezy21` | haszowanie liczb całkowitych, sinusy w podziale na strefy. Lepiej policzyć na procesorze raz na okres i wysłać typ |
| miejsce w świecie | `ramaMiasta21.punkt`, dach: `naDachu` + `krawedzTarasu21` | patrz ryzyko 1. `zgiecie21` w u32 jest już w TSL (`miejscePlanu.js: zgiecie`) |
| wykluczenia | `wPorcie21`, `przejscie` / `pasmo21`, `wPrzerwie21` z `obrysyDzialek`, na dachu `zgiecie21` < .866, zakres q, okolica Korony | zależą tylko od okresu i działki, nie od oka: policzyć raz jako bity |
| zburzone | `montaz.obecny(id)`, zbiór `wyjete` | bity na numer; zmiana `rewizja` wysyła tylko zmienione słowa |
| `BEZ_PLANU` = −2·W | `gzyms`, Korona, `sad` (skraj dachu) | stała w `adresPlanu.y`, materiał czyta ją jako „nie bierz cienia z planu” |
| zieleń | `zagajnik` (do 14 drzew na park), `ZIELEN_21`, klasa w `miejsceTN.w` (32 × klasa) | jedna działka daje wiele egzemplarzy; pętla z haszem u32 albo drzewa rozpisane raz do bufora |
| drzewa na modelach | `sad` / `rozstaw` | zależą od wyniku innej listy. Na początek zostawić na procesorze |
| kolejność od przodu | `PAS_KOLEJKI` 1500 m, `renderOrder` | licznik atomowy jej nie trzyma. Patrz ryzyko 2 |
| pełna lista | `domTN` oddaje dom dalszej postaci, `stan.lodBrak` | kernel zna przepełnienie dopiero po fakcie: pojemności z zapasem albo dwa przebiegi (liczenie, potem wpis) |

ADRESY MONTAŻU. `montaz.dzialka(okres, i)` = 0x1000000 + okres · 0x80000 + i (`orbita21.js`), dach ma i + `numerTarasu`. Mieści się w u32, bo okresów
jest 1027 (promień osi 6025 km) [Z]. Dziś adres leży w `mesh.userData.adresyMiasta` na procesorze i NIE idzie na kartę. Czytają go: `sad`, testy (`orbita21`, `ring21Lod`,
`tor21Przerwa`), `ring21-odcisk` porównuje rekordy instancji, a `scripts/blender/tor21/wspolne/eksport_bazy.mjs` eksportuje z list. Gdy listy powstaną na karcie,
te narzędzia nie zobaczą nic. Potrzebna jest wersja procesorowa jako wzorzec: ten sam zbiór egzemplarzy z JS i z kernela.

## 7. Propozycja kolejności [P]

1. Przęsła: test kadru na procesorze w `przesla21.js` (ok. 2,7 tys. kul na klatkę) albo pierwsza próba kernela. Mała logika (jeden rekord
   `osadzenie`, bez przenikania), a 0,5–0,6 mln trójkątów, z tego 77–100% poza kadrem.
2. DWUSTOPNIOWO: procesor dalej układa listy z zapasem, a kernel co klatkę przepisuje z nich tylko to, co jest w kadrze, w swoim progu i za
   niczym się nie chowa. Cała logika z tabeli w punkcie 6 zostaje w JS, `odcisk` i testy działają, a na karcie zostają liczby z punktu 3.
   To daje cały zysk trójkątów z tabeli bez przepisywania `metropolia21.js`. Nie usuwa 4–6 ms przebudowy.
   Warunek: bufory partii (`partia21`, dziś `InstancedInterleavedBuffer`, tylko VERTEX — `karta.md`) muszą stać się buforami storage.
3. Dopiero potem przeniesienie samych domów TN2 i brył (143 tys. działek, najprostsza logika), jeśli przebudowa nadal przeszkadza.
4. Etap 6 zacząć od stoczni (`modele.md`), nie od miasta: tu większość egzemplarzy jest mniejsza niż jedna grupa.

## 8. Ryzyka

1. DOKŁADNOŚĆ. Pozycja działki powstaje w double (`ramaMiasta21`, promień ok. 6 tys. km, ziarno f32 ok. 0,5 m). Kernel nie policzy jej wprost.
   Albo pozycje względem początku okresu wysyła procesor (jak pamięć `pozycjeDomow`, 9 liczb na działkę = 7,2 MB na okres), albo różnice i szeregi jak w `miejscePlanu.js`.
2. KOLEJNOŚĆ. Reguła ringu podaje, że rysowanie od przodu oszczędza kartę, a stała kolejność w pasie 1,5 km usuwa migotanie nachodzących brył.
   Lista z licznika atomowego ma przypadkową kolejność w każdej klatce. Potrzebna suma prefiksowa (stały porządek wejścia).
3. ZWINIĘTY ≠ TANI. Próg w kernelu i w materiale musi być tym samym wzorem i tym samym okiem, inaczej dom zniknie albo stanie podwójnie.
4. Cienie, odbicia i inne kamery, jeśli czytają te siatki, dostaną listę obciętą do kadru gracza (nie sprawdzałem, kto je rysuje poza passem gry).
5. Liczby są z postoju w czterech kadrach. Lot kanałem i obrót kamery nie były badane.

## 9. Niesprawdzone

- Czas karty: ile ms kosztują trójkąty poza kadrem i zwinięte (tu tylko liczby trójkątów). Bez tego nie wiadomo, czy geometria w ogóle jest wąskim gardłem.
- Ile zdejmie piramida z POPRZEDNIEJ klatki przy szybkim obrocie i co z budynkami odsłanianymi zza rogu.
- Ruch uliczny, piesi, M03 i stocznia nie były badane pod kątem zasłonięcia.
- Pojemności list w najgorszym kadrze.
