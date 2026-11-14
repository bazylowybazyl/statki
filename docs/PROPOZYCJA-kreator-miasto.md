# Propozycja: miasto z wieżowcami na grzbiecie (kreator, temat 3)

Stan: PROPOZYCJA z makietą (2026-11-14), do oceny użytkownika. Kompozytor, schemat, budowa, układ płytki i presety bez
zmian. Prototyp generatora: `src/game/hullDesign/hullDesignCity.js` (czysty, niewpięty), makieta:
`node scripts/kreator-miasto-makieta.mjs` → `.tmp/kreator/miasto-makieta/`, test: `tests/hullDesignCity.test.mjs`.
Stoi na układzie płytki z tematu 1 (`hullDesignBoard.js`, `docs/PROPOZYCJA-kreator-plytka.md`).

## Co sprawia, że zabudowa z góry czyta się jako miasto

Gra patrzy z góry, więc pionowych ścian nie widać. Wysokość czyta się tylko z pośrednich znaków:
1. **Rzucany cień** to najmocniejszy znak: długość cienia ≈ wysokość, a stały kierunek (lewa-góra, jak malowane światło
   sprite'ów TN) układa całe miasto w jeden rytm.
2. **Stopnie tarasów**: każde piętro to obrys z fazą, jasną od światła i ciemną od cienia. Zwężanie ku górze daje
   „schodki” widoczne nawet bez cienia.
3. **Ton z wysokością**: niskie dachy są ciemne i zlewają się z płytką, wysokie jaśnieją do tonu płyt pancerza.
4. **Hierarchia i porządek**: kręgosłup na osi, kilka dominant w stałym rytmie, gęstnienie ku osi, puste place przy
   rdzeniach i mostku, poprzeczne aleje.
5. **Kaniony**: ulice między wysokimi bryłami są ciemniejsze (AO), więc zabudowa odcina się od podłogi.

Płytka z tematu 1 leży cała na 0–3,4 jd i nie rzuca cienia. Jej kwartały to pojedyncze płaskie pudła, więc z daleka rów
wygląda jak płaski plaster bez głębi (`a1-drednot-caly.png`, góra).

## Zasada generatora

Wejście to pole kadłuba i wynik `buildHullBoard`. Liczy się tylko PÓŁ-kadłub (y ≤ 0, lustro z konstrukcji), wynik jest
deterministyczny (hasz z ziarna i numerów elementów).
1. **Działki** = duże elementy płytki: kapsuły kręgosłupa na osi, bloki i moduły kwartałów ≥ 22 jd (w wariancie C od
   10 jd). Ulice, szyny przy ścianach i drobnica płytki zostają, bo zabudowa stoi NA płytce. Element pod bryłą
   widać jako cokół i zaułki.
2. **Parcele**: działka jest albo MEGA (jedna bryła tarasowa na całość; kapsuły osi zawsze, duże kwartały z
   prawdopodobieństwem `megaP`), albo SIATKĄ parcel o boku z listy wariantu (np. 24 / 32 / 48 jd), z zaułkiem 3 jd.
3. **Wysokość** z profilu wariantu wg `r = D / (T/2)` (1 na osi rowu, 0 przy ścianie). Dalej mnożnik przy rdzeniach,
   pierścień wokół placu wyżej, aleje poprzeczne co 384 jd niżej (kręgosłup idzie nad nimi ciągiem) i dominanty co
   `domPitch` wzdłuż osi, zakotwiczone w rdzeniu.
4. **Sufity**: smukłość (≤ 1,35–1,6 × krótszy bok, dominanta 2,2 ×), szerokość rowu (≤ 0,2 T + 6 jd) i **stożek
   ostrzału**. Przy gnieździe broni bryła (z masztem) nie przekracza wierzchu wieży (11 jd nad podłogą rowu), a dalej
   sufit rośnie o 0,3 jd na jd odległości (~17°), z luzem 6 jd. Gniazda zostają widoczne, a linia strzału idzie nad
   miastem.
5. **Rzut i piętra**: prostokąt z fazą, ośmiokąt, L (górne piętra tylko w dłuższym ramieniu), para wież z łącznikiem.
   MEGA to tarasy zwężające się szybciej wzdłuż dłuższego boku, często z czterema wieżami w narożach na szczycie.
   Dominanta to ośmiokątna iglica z 6 pięter i masztem. Dachy: maszt, lądowisko, skrzynie wentylacji.
6. **Degradacja**: rów węższy niż ~150 j. (próg w jednostkach świata, nie w jd) nie dostaje wież, tylko bryły ≤ 6 jd.
   Poniżej ~50 j. nie ma nic. Bryła niższa niż 8 jd nie powstaje, bo element płytki już jest „niską zabudową”. Wynik:
   Bellator 0, Citadella 0, Colossus 1 niska bryła (≤ 6 jd), drednot 167–751 brył (test).

## Warianty (różnią się zasadą)

| | A · kręgosłup wież | B · zikkurat | C · gęste miasto |
|---|---|---|---|
| zasada | wieże w pasie przy osi rowu (r > 0,42), dalej średnia zabudowa 8–16 jd, przy ścianach sama płytka | wysokość w stopniach co 6 jd od osi ku ścianom, przewaga bloków MEGA | cały rów zabudowany (także działki 12 jd), wysokość losowa z lekkim wzrostem ku osi |
| bryły (obie burty) | 309, w tym 6 dominant | 167, 5 dominant | 751, 5 dominant |
| najwyższa / średnia | 69 / 22 jd | 51 / 20 jd | 58 / 16 jd |

**Rekomendacja: A.** Tylko w A z daleka czyta się hierarchia: kręgosłup tarasów na osi, dominanty i wieże gęstniejące ku
osi, a przy ścianach zostaje płytka z szynami (`c-A-row-3600.png`). C najbardziej przypomina gęste miasto z
odniesienia użytkownika w zbliżeniu (`c-C-row-1200.png`), ale z daleka daje równą szarą fakturę. B jest najspokojniejszy,
ale bloki zlewają się w płyty. Jeśli użytkownikowi spodoba się gęstość C, można ją dołożyć jako parametr: profil A
z listą parcel i progiem działek z C.

## Jak wchodzi do projektu

- Pole projektu `city: { variant: 'A'|'B'|'C', seed?, density (0–1, udział zabudowanych działek), height (mnożnik),
  lights (0/1) }`. Czyta je czysty moduł, więc pole idzie do klucza kształtu, nie do pomijanych w `hullDesignLookKey`.
  Fizyka (alfa → belki) się nie zmienia.
- **Etap MIASTO** w `hullDesignBuild.js` po UKŁADZIE: `kCity = ${kBoard}|${keyOf(d.city)}`, pamięć `lru(2)`. Bez
  układu (przeciąganie bez płytki) nie ma też miasta. Przy przeciąganiu brać miasto z ostatniej pełnej budowy.
- Gracz: **miasto jako ustawienie projektu, nie klocek**. Przeciągana „dzielnica” wymagałaby nowego elementu, strażnika
  `isPlayerBuildable` i reguł nakładania. Dziś miasto ma sens tylko na drednotach (klasa VII, NPC), więc proponuję
  pole tylko dla `npc: true`, a dzielnicę jako klocek dopiero wtedy, gdy gracz dostanie okręty z rowem ≥ 150 j.

## Format dla kompozytora (osobna warstwa nad układem płytki)

Proponuję **osobną warstwę, nie wspólną tabelę z płytką**: parcela ≠ element płytki (działka dzieli się na parcele),
a płytka zostaje widoczna pod miastem i wokół niego.
- Ta sama siatka co układ płytki (`board.grid`, pół-kadłub). `cityB` RG8 to numer bryły 16 bit (jak `boardB`; drednot
  3 559 × 850 → 6 MB). `cityElems` RGBA32F: 2 teksele nagłówka (x, y, hw, hh; rodzaj, dach, ziarno, liczba pięter +
  strona L) i 1 teksel na piętro (rzut, a, b, h), najwyżej 8 pięter. Drednot A to ~1 300 tekseli (13 KB), C 25 KB.
- **GEO**: wysokość = max(płytka, miasto). Relief ściskam funkcją `hullCityReliefJd` do sufitu SURF (A = 0,5 ± 0,5 ↔
  ±12 px obrazu, przy drednocie ~15,7 jd ponad zero), bo mapa powierzchni gry nie pomieści 46–70 jd. Kolejność wysokości
  i stopnie tarasów zostają. Samocień gry (marsz do 18 px) da krótkie cienie zgodne ze słońcem gry.
- **Nowy pass CITYH** (R16F, pół rozdzielczości obrazu, drednot ~16 MB): wysokość pozorna [jd]. Z niej:
  (a) **malowany cień w ALB**: marsz 16–24 kroków w kierunku `HD_LOOK.paint.dir`, słońce ~37°, przyciemnienie ×0,62
  z chłodnym odcieniem; (b) **ton dachu** w passie barw: `metal` → `plateC` palety z wysokością. Fazy pięter daje już
  malowane światło z reliefu (Sobel w ALB).
- **Światła** (opcja): kanał okien EMIS (`winE`, barwa w passie barw, ciepła), kropki na attykach tarasów (≤ 14% na
  ~7 jd) i lampy masztów dominant. Nigdy niebieskie albedo (`hullGlowMask`).

## Budżety (pomiar: `node scripts/kreator-miasto-makieta.mjs --pomiar`, CPU, średnia z serii 40, minimum z 5 serii)

| okręt | A | B | C | bryły A / B / C (obie burty) | piętra A / B / C |
|---|---|---|---|---|---|
| drednot, otwarty rów | 2,0 ms | 2,3 ms | 2,3 ms | 309 / 167 / 751 | 935 / 525 / 1 522 |
| Colossus | < 0,5 ms | < 0,5 ms | < 0,5 ms | 1 / 1 / 1 (≤ 6 jd) | 3 |
| Citadella, Bellator | < 0,5 ms | < 0,5 ms | < 0,5 ms | 0 | 0 |

Generator jest praktycznie darmowy: drogi jest układ płytki pod nim (0,25–0,33 s drednota). Pamięć: tabela < 25 KB,
`cityB` 6 MB, CITYH ~16 MB. Koszt GPU passów (marsz cienia na 8 192 × 3 900) **nie jest zmierzony** i ma być pierwszym
punktem prototypu. Limity kompozytora (`modules` 160, `pipeRuns`, `pipeFits`) bez zmian.

## Ryzyka

- **Z daleka** (cały drednot, `a1`) miasto czyta się głównie jako gęsta faktura z cieniami. Grzbiet i dominanty widać
  słabo, a w kompozytorze dojdą mipmapy i światło gry. Środki: mocniejszy ton z wysokością i większe bloki MEGA na
  osi. Grzbiet wyraźny z daleka wymaga wyższej dominanty albo jaśniejszego kręgosłupa.
- **Dwa cienie**: malowany (stały) i samocień gry (od słońca). Przy słońcu z prawej-dołu stoją przeciw sobie. Taka sama
  konwencja jest dziś w malowanym świetle wszystkich sprite'ów TN. Ten cień ma być umiarkowany.
- **Czytelność gniazd i modułów**: zabudowa ich nie dotyka (test: bryły poza modułami i w dziedzinie płytki), place są
  puste, a stożek trzyma wieże. Cień wysokich brył może jednak padać na moduły. W kompozytorze warto maskować cień na
  modułach i gniazdach.
- **Małe okręty**: próg w jednostkach świata wyłącza miasto (test). Colossus dostaje najwyżej jedną niską bryłę i z
  bliska wygląda tak jak bez miasta (`d2`).
- Miasto zależy od wariantu płytki (działki = jej elementy). Zmiana zasady tematu 1 zmieni miasto.

## Potrzebne zmiany poza tym etapem (nie zrobione, pliki innych sesji)

- `hullDesignBoard.js`: opcja maski „zarezerwowane pod miasto”, żeby ścieżki płytki nie biegły pod parcelami (dziś są
  zasłonięte, czyli zmarnowane); eksport listy rdzeni (`cores`) zamiast liczenia jej drugi raz.
- `hullDesignSchema.js` (`city`, normalizacja, tylko `npc`), `hullDesignBuild.js` (etap MIASTO, klucz, pakiet
  `packHullCityTextures`), `hullComposer.js` (CITYH, cień w ALB, ton w passie barw, światła w EMIS), reguła
  `kreator-kadlubow` i `docs/KREATOR-KADLUBA.md` po decyzji.
- Plik drednota: otwarty rów osi (decyzja 4 tematu 1). Bez rowu miasto nie ma gdzie stanąć.

## Otwarte decyzje (dla użytkownika)

1. **Który wariant: A (kręgosłup wież), B (zikkurat) czy C (gęste miasto)?** *Rekomendacja: A, z opcją dołożenia
   gęstości C, jeśli zbliżenia C bardziej przypominają odniesienie.*
2. **Malowany cień w albedo (stały, długi) czy tylko samocień gry (krótki, zgodny ze słońcem)?** *Rekomendacja:
   malowany cień, umiarkowany. Bez niego wysokość ściśnięta w reliefie (~15 jd) nie przeczyta się jako wieżowce.*
3. **Światła miasta (`e1`, `e2`)?** *Rekomendacja: domyślnie wyłączone. Jeśli tak, to tylko rzadkie, ciepłe kropki na
   tarasach i lampy masztów przez EMIS, bez świecących ulic (poprzednia uwaga: „świecenie za jasne”).*
4. **Miasto dla gracza?** *Rekomendacja: teraz tylko ustawienie projektów NPC (drednoty). „Dzielnica” jak klocek
   dopiero, gdy gracz dostanie okręty z szerokim rowem.*
5. **Małe okręty: zero zabudowy poniżej rowu ~150 j. czy kilka niskich brył?** *Rekomendacja: zero (Colossus z bliska
   bez zmian, `d1`, `d2`). Niskie bryły ≤ 6 jd niczego nie dodają ponad płytkę.*
6. **Pola ostrzału: stożek ~17° od wierzchu wieży czy pełny zakaz zabudowy w promieniu?** *Rekomendacja: stożek, bo
   zakaz wyciąłby dziury w pasach przy ścianach rowu, gdzie stoją gniazda.*
7. **Place przy rdzeniach i mostku: puste (sama płytka) z wyższym pierścieniem zabudowy wokół?** *Rekomendacja: tak
   (`b3-rdzen-plac.png`). Dominanty w rytmie wzdłuż osi, zakotwiczone w rdzeniu.*

## Co w makiecie jest uproszczeniem

- Cieniowanie CPU: wysokość pozorna bez ściśnięcia reliefu, bez światła gry, samocienia, AO kompozytora, rdzy, zużycia i
  bloomu. Barwy zastępcze, nie z palety.
- Cień rzucają tylko bryły miasta (płyty nie), a pada na wszystko, także na moduły i płyty pancerza.
- Płytka to raster makiety tematu 1 (wariant A). Podkład to zrzuty kompozytora „dziś” z sesji tematu 1 (te same kamery,
  kopia w `<out>/dzis/`). Drednot z otwartym rowem jest zbudowany w skrypcie, nie zaprojektowany.
- Raster liczony jest w gęstości kompozytora (drednot 1,02 teks./j.), a w zbliżeniach powiększony. Kompozytor czytałby
  tabelę w float32 i numer 16-bitowy, czyli ten sam detal.
