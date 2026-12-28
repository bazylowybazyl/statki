# Palma Nova w grze: umowa między częściami

> 2026-12-24. Wygląd, wymiary i budżet: `KONTRAKT-miasto-rozrywki.md`, `STYL-miasto-rozrywki.md`. Tutaj tylko to, co musi się zgadzać między plikami. Każda część dopisuje ustalenia pod własnym nagłówkiem, krótko. Potrzebujesz zmiany w cudzym pliku: wpis pod nagłówkiem właściciela i własne obejście na teraz.

## Zasady wspólne

- Pracujemy równolegle, każdy pisze tylko swoje pliki. Części mogą powstać w dowolnej kolejności: brak pliku nie psuje gry, moduł pomija część i zapisuje to w stanie.
- `scripts/blender/tor21/koncepcje/miasto-rozrywki/*.py` tylko czytamy. Sesja prowadząca może je podmienić, więc nikt nie przepisuje z nich liczb ręcznie: biorą je skrypty.
- Bez miasta rozrywki (F2 → dawne miasto) ring jest bit w bit taki jak przedtem: te same instancje i shadery.
- Ruch miasta liczy się z czasu, bez stanu. Losowość z ziarna albo `fxRandom`.
- Notatka o stanie części: `.tmp/miasto-b/<część>/STAN.md`, obrazy obok.

| Część | Pliki |
|---|---|
| układ | `src/game/miastoB/{uklad,woda}.js`, `src/gra/miastoB/*`, `src/3d/miastoB/ramaB.js`, `scripts/blender/tor21/miasto-b/uklad_gry.py`, `assets/terra-nova/miasto-b/uklad.*`, wstawki w plikach ringu, `scripts/webgpu/miasto-b.mjs` |
| morze | `src/3d/miastoB/laguna*.js` |
| zestaw | `scripts/miasto-b-gry.mjs` albo `.py`, `assets/terra-nova/miasto-b/miasto-b.json` z siatkami, `src/3d/miastoB/zestaw*.js` |
| podłogi | `src/3d/miastoB/podlogi*.js` |
| budynki, palma, zapadlisko, koło, kolejka | `scripts/blender/tor21/miasto-b/<część>/`; kolejka także `src/game/miastoB/kolejka.js`, `src/3d/miastoB/kolejka*.js` |

## Osie

- **Plan (x, g, h)**: x wzdłuż lotu od Korony, g od kanału w głąb ku planecie, h nad tarasem. Wszystkie dane i miejsca są w planie.
- **Rama miasta (X, Y, Z)**: osie siatek w grze i plików zestawu. X = lot, Y = kosmos, Z = góra, prawoskrętna jak części toru. Zero: oś kanału w miejscu planu x = `X0` (18 400), więc bez krzywizny `X = x − X0`, `Y = −2160 − g`, `Z = −419 + h`.
- Plan jest LEWOSKRĘTNY (lot, w prawo, w górę). Dlatego:
  - w `zestaw.py` trójkąt ma narożniki tak, że iloczyn (b − a) × (c − a) liczony na liczbach (x, g, h) wskazuje na zewnątrz i zgadza się z `nor`;
  - część „zestaw” przy zapisie robi Y = −g dla pozycji i normalnych i ODWRACA kolejność narożników. Nikt inny tego nie robi. Pliki zestawu są już w osiach X lot, Y kosmos, Z góra;
  - obrót egzemplarza `o` [°] od kierunku lotu ku planecie to w ramie miasta kąt −o wokół Z.
- **Krzywizna ringu**: na 38 km ring odchodzi od prostej o ok. 30 m. Egzemplarz stawia procesor przez `uklad.rama(x, g, h, wy)` i ma dokładne miejsce oraz obrót `wy.kat`. Duża siatka (woda, grunt, belka kolejki) trzyma wierzchołki w (X, Y, Z) bez krzywizny i woła w `positionNode` funkcję `zagnij(p)` z `ramaB.js` albo ma krzywiznę policzoną raz na procesorze.

## Układ (`src/game/miastoB/uklad.js`, czysty moduł)

`utworzUkladB({ orbita, srodekRingu, poczatek, dane })`, `dane` = `uklad.json`. Pola i funkcje, z których korzystają części:

| Co | Znaczenie |
|---|---|
| `X0`, `s0` | punkt zerowy ramy w planie; droga po łuku ringu, na której leży x = 0 |
| `rama(x, g, h, wy)` | miejsce w ramie miasta: `wy.x, wy.y, wy.z`, `wy.kat` = obrót osi X względem ramy [rad] |
| `zRamy(X, Y, Z, wy)` | odwrotnie: `wy.x, wy.g, wy.h` |
| `woda.poziom(x, g)` | wysokość lustra h albo `null`. Jedna funkcja dla obrazu, plusku i zderzeń |
| `woda.brzeg(x, g)` | metry od linii brzegu, dodatnie na lądzie (między liśćmi palmy pole rośnie szybciej, jak w projekcie) |
| `grunt(x, g)` | wysokość gruntu albo dna Zapadliska h [m], dla zderzeń i sadzenia |
| `mapy` | rastry z projektu co 20 m: `brzeg`, `grunt` [dm, Int16], `woda` (kod lustra), `nx, ny, krok, x0, g0`, wiersze po g. Gotowe do tekstury albo siatki |
| `granica` | co należy do Palma Nova po przesunięciu na osiedla: `granica.nalezy(x, g)`, `granica.odleglosc(x, t)`. Grunt i woda kończą się na tej granicy |
| `dane` | `uklad.json`: strefy, brzegi co 100 m, wyspy, liście i progi palmy, Zapadlisko, miejsca budowli `JEDYNE`, trasy statków, Redy, granica z dawnym miastem |

## Kształt modułu obrazu

Każdy plik z jedną funkcją: `zestaw.js` → `wczytajZestaw`, `laguna.js` → `wczytajLagune`, `podlogi.js` → `wczytajPodlogi`, `kolejka.js` → `wczytajKolejke`; klej zna też `hologramy.js` → `wczytajHologramy`, `zielen.js` → `wczytajZielen`, `ruch.js` → `wczytajRuch`. Wołane są w tej kolejności i tylko te: `grunt.js` i `wodospady.js` dołącza `laguna.js` w swoich `siatki` i `klatka`.

```js
export async function wczytajLagune({ uklad, slonce, ctx, W }) {
  return {
    siatki,                      // THREE.Mesh[] w ramie miasta: mesh.position w (X, Y, Z), visible = false, matrixAutoUpdate = false
    klatka(oko, czas, widok) {}, // raz na klatkę po kamerze, bez alokacji
    kroki: [],                   // opcjonalnie kroki Core3D.addFxStep({ name, warm, update }) — rejestruje je klej
    ekrany: [],                  // opcjonalnie [{ id, nazwa, mesh, … }] dla modułu propagandy
    stan: { trojkaty: 0, rysunki: 0, instancje: 0 },
    zwolnij(renderer) {},       // opcjonalnie: po rozgrzewce oddaje kopie danych, które są już na karcie (`zwolnijPamiec.js`), zwraca bajty; klej woła ją co kilka sekund
    dispose() {}
  };
}
```

- `slonce` — uniform vec3 z kierunkiem KU Słońcu w osiach sceny (ten sam co reszta ringu). `ctx` — jak w `src/gra/moduly.js`.
- `W` — wspólne wartości z `ramaB.js`, ten sam obiekt dla wszystkich: `W.slonce` (vec3, kierunek ku Słońcu w RAMIE miasta), `W.oko` (vec3, oko w ramie miasta), `W.czas` (sekundy, zawija się co 3600), `W.noc` (0 dzień … 1 noc w miejscu miasta), `W.obrot` (vec2, cos i sin obrotu ramy względem sceny). Funkcje TSL: `zagnij(p)`, `doSceny(v)`, `zeSceny(v)`.
- `oko` = { x, y, z } w ramie miasta oraz { px, g, h } to samo miejsce w planie. `czas` — sekundy zegara klatki. `widok` = { przod: [3] w ramie miasta, fov [°], aspect, wiersze, gotowe, noc }.
- `widok.gotowe` jest prawdą, gdy rozgrzewka tej części się skończyła. Wcześniej siatki zostają `visible = false`. Potem widoczność ustawia sama część.
- Klej dodaje siatki do grupy `RingStocznia:B` (rodzic: grupa `RingStocznia`, więc rozmycie ruchu i chowanie ringu działają same), rejestruje rozgrzewkę `Core3D.warmup.add({ name, objects, ortho: false, variant: WARIANT_INSTANCJI })`, woła `klatka` i `dispose`. Część nie dodaje niczego do sceny i nie rejestruje rozgrzewki. Każda siatka ma mieć materiał gotowy przy zwrocie i `instanceCount` > 0 możliwe do narysowania w rozgrzewce (pusta partia: jeden egzemplarz zwinięty do punktu).
- Nazwa siatki: `RingStocznia:B:<część>:<co>`.
- Zasięg: część rysuje się do 60 km od miasta, chyba że odda pole `zasieg` [m]. Za nim dostaje jedną klatkę z `widok.gotowe` = false i klej chowa jej siatki. Dalej niż 335 km (177 przęseł) wraca dawna płyta tarasu, więc grunt i woda (`laguna`) mają `zasieg: Infinity`. `widok.odleglosc` to metry od miasta.
- Materiał: `MeshBasicNodeMaterial`, `colorNode` z alfą 1 (alfa niesie znacznik Słońca). Światło jak przęsła i tor: `swiatloPortu`, `swiatloRingu().walka(N, rel)` z N w osiach SCENY (`doSceny`) i `rel` względem oka. `posrednie`, `latarnie`, `cienDzielnicy`, `cienSlonca` czytają plan dawnego miasta, więc tu ich nie wołamy.
- Kolejność rysowania: bryły 0 … 0,9, grunt i plaże 1, woda 1,6, wodospady i szkło 2, hologramy 3.

## Kody powierzchni

Słownik: `scripts/blender/tor21/wspolne/CZYTAJ.md`. Nowy kod dopisz tutaj, zanim go użyjesz.

| Kod | Powierzchnia | Część |
|---|---|---|
| 0,290 / 0,302 / 0,314 | elewacja z daleka: warstwy po 14 m, okap w barwie ściany i pas okien o udziale 38 / 56 / 74%. Tylko poziom 2: eksport wpisuje je sam tam, gdzie pełny model ma okna między okapami | zestaw |
| 0,475 | kilwater i piana na wodzie, tylko w `szklo`: barwa biała, krycie = R | zestaw |
| 0,50 | ciemne gładkie szkło bez podziału na okna (nadbudówki łodzi, wagony, gondole): barwa = odcień, odbija niebo i Słońce, nocą lekko świeci od środka | zestaw |
| 0,52 | woda basenu i niecki: barwa = barwa toni; w dzień odbija niebo i Słońce, nocą świeci od dna | zestaw |
| 0,57 | powierzchnia z wypieczonym światłem lamp: barwa = kolor już oświetlony; świeci rgb · 0,64 (jak 0,61) i dokłada rgb · 0,5 · światło dzienne. Bez obsługi działa jak 0,61 | zapadlisko |
| 0,88 | spadająca woda (jak kaskady Klifu): strugi płyną w dół, świeci | tor, zestaw |

## Układ

Właściciel: `src/game/miastoB/{uklad,woda,granica}.js`, klej, wycięcia, zderzenia, `scripts/webgpu/miasto-b.mjs`.

- Dane: `python scripts/blender/tor21/miasto-b/uklad_gry.py` (8 s) → `uklad.json` i `uklad-mapy.bin`. Po każdej podmianie projektu.
- Moduły są gotowe do użycia w Node bez gry: `utworzUkladB({ orbita, dane, mapy })`, przykład w `tests/miastoBUklad.test.mjs`.
- **Kadłub i podkład** (`src/3d/miastoB/kadlubUjscia.js`): kadłub ringu ma wyciętą pół elipsę Zapadliska razem ze ścianą kanału. Za licem każdego muru (14 m) stoi gładki podkład, 8 m pod półką się kończy, więc szczeliny między modułami nie pokazują pustki. Podkładu nie ma w świetle Bramy Drugiego Dna (57° ± 29°), przy kołnierzu kolejki w Kurtynie i w rowie pod Kołem. Na przęsłach 1004–1006 zostaje przód dawnego pasażu (y −1631…−1724, h do 9), za nim pod groblą nabrzeże h 19 (g −438…−378). Za bastionem zachodnim nabrzeże jest niżej (h 8), przy ujściu od x 6170 ma h 19 aż do g 4. Za bastionem wschodnim (x od 13 690, w jego ramie) stoi zwykły pasaż ringu z torem i ogrodami.
- **Żebra od strony miasta** znikają na przęsłach 1008–1010 i połówki przy ujściu na 1007 i 1011. Gdy w `miasto-b.json` są `bastion_zach` i `bastion_wsch`, znikają też drugie połówki.
- **Dawne domy** znikają tam, gdzie grunt miasta leży nad płytą tarasu; pałac przy bulwarze przecięty granicą zostaje cały (nad Ziemią dwa: x −1250 i 38 240) i tam grunt miasta ustępuje; osiedla przecięte na ścianie znikają całe, więc nad wzgórzami zostają gołe skrawki płyty (`uklad.granica.zmiany`), dobre miejsce na zieleń.
- **Lot** (`src/game/miastoB/lot.js`, worker): pole trzyma okręt 60 m nad lustrem (`woda.poziom`) i 40 m nad gruntem (`grunt`), 50 m od murów Zapadliska; jacht siada na wodzie. Budowle zna z pola odległości `bryly.bin`, które powstaje samo z zestawu: `node scripts/miasto-b-bryly.mjs` (6 s) **po każdym nowym eksporcie**. Model nie potrzebuje osobnej bryły zderzeń.
- **Słońce i noc:** `W.slonce` to kierunek ze środka miasta, stały przez całą grę, więc mapę cienia wolno policzyć raz. Miasto stoi po dziennej stronie ringu; noc włącza dziś tylko narzędzie.
- **Koło i kolejka w ujściu:** nad dnem kanału (y −1185…1185) w x ok. 7100–12 650 jest otwór, którym zjeżdżają puste platformy toru. Niczego nad nim nie stawiamy.
- **Hak narzędzi** `__gra.miastoB`: `stan()`, `noc(true | false)`, `czesc(id, wl)`, `postaw(x, g, h, kurs)`.
- `W` z `ramaB.js`: `import { zagnij, zagnijKierunek, doSceny, wzgledemOka, planB } from './ramaB.js'`, pierwszy argument to zawsze `W`.

## Morze

Właściciel: `src/3d/miastoB/{laguna,grunt,wodospady,podlogi,drzewaMorza}.js` i ich pomocnicze `morze*.js`, `src/game/miastoB/morze*.js`, `scripts/blender/tor21/miasto-b/morze/`, `assets/terra-nova/miasto-b/morze*`. Dane po każdej podmianie projektu: `python scripts/blender/tor21/miasto-b/morze/wypiek.py`.

- **Rysuję:** cały grunt miasta poza Zapadliskiem (`zapad_q > 1`) do granicy miasta, plaże, bulwary, wzgórza z dżunglą, mur nabrzeża przy kanale; lagunę, osiem luster zatok palmy, czarną wodę dna (h −2151, `zapad_q < 0,505`); podłogi świetlne.
- **Cała spadająca woda jest moja:** Welon, Kurtyna z kaskadą na dno, progi między liśćmi, przelewy przez lico liści, woda Wodnych Schodów, wylot akweduktu, potoki ze wzgórz, mgła u dołu. Tory wody biorę wprost z `palma.py`, `zapadlisko.py` i `zycie.py` projektu, z ich geometrii. Części modelowe dają sam kamień: `KURTYNA_MOJA` w Zapadlisku zostaje wyłączona, `kurtyna_woda` jest zapasem.
- **Palma daje:** mury progów i liści, wierzch liści z basenami (kod 0,52), pień. Kamień progu ma ten sam profil co w `palma.py: zatoki`, wtedy moja woda (4–9 m przed licem) go nie przecina. Lustra zatok zostawia mnie.
- **Rynna Welonu** (`rynna`) i akwedukt to modele, nie moje. Woda Welonu zaczyna się na krawędzi rynny z projektu, a nad dużą Ziemią na wardze misy źródła (część „welon”, tory w `welon.json`).
- **Grunt pod budowlą** jest tam, gdzie `uklad.wysokosc` projektu. Pod podłogą świetlną schodzi 4 m niżej, więc nic nie wystaje.
- **Lej parku:** woda kończy się równo na okręgu r = 200 m (`U.LEJ['r'] + 4`), dalej należy do modelu `lej`.
- **Drzewa gruntu są moje** (`drzewaMorza.js`): dżungla, kępy w ogrodach, szpalery bulwarów, grobli i korony zapory, obrazkami z `assets/terra-nova/tor21-drzewa/`. Miejsca liczy shader z map gruntu, więc żadnej listy nie ma. Drzewo nie stanie tam, gdzie leży podłoga świetlna, koryto potoku albo bryła zestawu niższa niż 60 m nad gruntem: `laguna.js` bierze je z części `zestaw`, dlatego klej wczytuje ją wcześniej. **Dla zieleni zostają** drzewa modeli: `zestaw.drzewa()`.
- **Parasole i leżaki** to rysunek w materiale piasku, także z bliska. Modele `plaza` mogą stanąć w tych samych rzędach: siatka co 8,4 m obrócona jak w `grunt.js: plaza`.
- **Odbicia budowli w wodzie** powstają same z modeli zestawu: „Woda i światło, etap 2” na końcu umowy.
- **Podłogi** mają `alarm(true)` (bursztynowe strzałki do wyjść) i jasną falę, która biegnie wzdłuż kanału 500 m/s. Świecą własnym światłem, a ich barwa kładzie się na budowlach (`lunaMiasta`).
- **Podgląd bez gry i karty:** `python …/morze/kamery.py`, potem `node scripts/miasto-b/morze-podglad.mjs laguna,po_rampie noc=2 szer=1920 zestaw=1` (`zestaw=1` rysuje też modele miasta). Testy: `tests/miastoBMorze.test.mjs`, `tests/miastoBPodlogi.test.mjs`.

## Zestaw

Właściciel: `scripts/blender/tor21/miasto-b/eksport.py`, `scripts/miastoB-gry.mjs`, `scripts/miastoB-podglad.mjs`, `src/3d/miastoB/zestaw*.js`, `assets/terra-nova/miasto-b/miasto-b.json` i `*.bin`, część `miasto-b/lodzie/`.

```sh
python scripts/blender/tor21/miasto-b/eksport.py                 # wszystkie części, potem zestaw gry
python scripts/blender/tor21/miasto-b/eksport.py palma kolo      # wybrane części; reszta zestawu zostaje, jaka była
python scripts/blender/tor21/miasto-b/eksport.py palma sprawdz=1 # sama kontrola: liczby, budżet, ściany tyłem, dziury; niczego nie zapisuje w assets
node scripts/miastoB-podglad.mjs model perla                     # obraz modelu bez gry i bez karty (poziomy obok siebie)
```

Każda część idzie w osobnym procesie, więc błąd jednej nie psuje reszty, a moduły o tych samych nazwach się nie gryzą. Najprostszy wzór: `scripts/blender/tor21/miasto-b/lodzie/zestaw.py`.

- **Wejście.** `czesci()` i `rozstaw()` z `miasto-b/<część>/zestaw.py`. Siatka = `{ 'poz': (n,3), 'nor': (n,3), 'kol': (n,4) RGB liniowe + kod w alfie, 'uv': (n,2) albo None }`, narożniki po trzy, metry, +X lot, +Y w głąb, +Z góra, zero w punkcie wstawienia. Nazwa `id` jest wspólna dla całego miasta: małe litery, cyfry, `_`.
- **Nawinięcie** poprawia eksport według `nor`: zwrot normalnej jest ważniejszy niż kolejność narożników. `nor` = None: normalne płaskie z nawinięcia. Pojedyncze arkusze, które z zewnątrz widać od tyłu, dostają drugą stronę (eksport pisze ile), o ile to mała część modelu.
- **`luna`** w siatce, opcjonalnie: (n, 3) natężenie światła lamp w wierzchołku, RGB liniowe, 1 = biel w Słońcu, najwyżej 4. Zastępuje łunę liczoną przez eksport, świeci w dzień i w nocy.
- **Poziomy.** `'poziomy': [s0, s1, s2]`. `None` w miejscu s1 albo s2: eksport sam odchudza poziom 0 do 10% i 1% (dobre dla brył z wielu kawałków, dla brył obrotowych i siatek regularnych lepsza własna rzadsza siatka). Barwę poziomów eksport wyrównuje do poziomu 0.
- **`szklo`**: tylko kody 0,471–0,475. **`ekrany`**: `[{ 'nazwa', 'siatka' }]`, `uv` obowiązkowe: U w metrach w stronę czytania, V 0 na dole, 1 u góry.
- **`opis`**, wszystko opcjonalne:

| Pole | Znaczenie |
|---|---|
| `nazwa`, `budzet` | podpis; limit trójkątów poziomu 0 (domyślnie 12 000, budowle jedyne 60 000) |
| `progi` | `(m1, m2, koniec)` [m od powierzchni kuli obejmującej]: zmiana 0 → 1, 1 → 2, koniec rysowania. Bez pola liczone z wielkości trójkąta w pikselach |
| `ao` | `True`: zakamarki są już przyciemnione w barwie. Bez pola eksport liczy promieniami zacienienie i łunę lamp z tego samego modelu |
| `obie_strony` | `True`: pojedyncze arkusze (balustrady, żagle, daszki) dostają drugą stronę |
| `otwarte` | `True`: bryła otwarta z natury (półka, mur oporowy, misa); eksport nie dokłada tyłów i nie ostrzega |
| `zwrot` | `'auto'`: normalne są niepewne, eksport odwraca ściany widoczne tylko od tyłu |
| `ruch` | ruch w shaderze z czasu, niżej |
| `drzewa` | `(n, 10)`: x, y, z, wysokość, promień, obrót [rad], numer gatunku (`zielen.GATUNKI`), odcień × 3. Rysuje je zestaw jako obrazki |

- **`rozstaw()`** → { id: (m, 6) float64: x, g, h, obrót [° od lotu ku planecie], skala, numer odmiany / ziarno }. Wolno dodać kolumny 7–10: mnożnik skali w Y, mnożnik skali w Z, pochylenie [°, dodatnie: +X w górę], przechył [°, dodatni: +Y w górę]. Część może stawiać modele innej części: wystarczy ich `id`. Model bez żadnego miejsca zostaje w zestawie, ale nic nie kosztuje w klatce.
- **Ruch** (`opis['ruch']`): `{'rodzaj': 'obreg', 'srodek': (x, g, h), 'kat': 34, 'okres': 2400}` — krąży w pionowej płaszczyźnie o kierunku `kat` wokół środka i nie przechyla się (gondole Koła; `rozstaw` daje miejsca w chwili 0). `{'rodzaj': 'rejs', 'v': (3, 9), 'przechyl': 8}` — płynie po okręgu stycznym do swojego kursu i kołysze się; kolumna ziarna to promień okręgu [m] ze znakiem (dodatni — skręca ku planecie), 0 — stoi na kotwicy i nie ma kilwatera. Z polem `'okres'` zamiast prędkości wszystkie egzemplarze krążą w tym samym rytmie i szyk się nie rozpada (regaty: wspólny środek okręgów). `{'rodzaj': 'fala'}` — stoi i kołysze się.
- **Światło.** Materiał jest jeden dla wszystkich modeli. Dzień: Słońce z cieniem całego miasta (mapa liczona przy wczytaniu), niebo, odbicie od wody, zacienienie z wierzchołków. Noc: kody świecące, okna 0,35 i ich łuna na sąsiednich ścianach. Barwy porcelany, piasku i drewna bierz z `elementy.py`; nie przyciemniaj ich na zapas.
- **Cień miasta dla innych** (`src/3d/miastoB/cienMiastaB.js`): woda, piasek, podłogi i zieleń mogą czytać tę samą mapę: `cienMiasta(W)(p, n)` z `p` w ramie miasta oddaje 0…1. Mapę buduje `zestaw.js`; bez zestawu funkcja oddaje 1.
- **Drzewa modeli rysuje zestaw** (`zestawDrzewa.js`): wszystko z `opis['drzewa']`, obrazki gatunków z toru, jeden rysunek, zasięg 1,1–4,2 km zależnie od wysokości drzewa. Część „zieleń” nie sadzi ich drugi raz. Obrazki dla innych: `obrazkiDrzew()` oddaje jedną parę tekstur na całe miasto (dziś `drzewaMorza.js` wczytuje własną, warto ją podmienić).
- **Dla propagandy:** `ekrany` = `[{ id, nazwa, egzemplarz, u: [od, do], wysokosc, siatka: { pos, nor, uv, idx, n, pudlo }, mesh }]`, siatka w ramie miasta, U w metrach w stronę czytania. Po przejęciu ekranów woła `pokazEkrany(false)`. Bez niej ekrany pokazują własny spokojny obraz (morze, zachód, złoto).
- **Podgląd.** Bez karty: `node scripts/miastoB-podglad.mjs gra 1500 7500 --noc`, `punkt x,g,h:x,g,h:fov`, `model <id>`; piksele liczy prawdziwy shader. Na karcie, bez gry: strona `dema/miasto-b.html` (przelot, widoki, dzień i noc, wyłączanie części) i `node scripts/webgpu/miasto-b-podglad.mjs` (zrzuty przez kolejkę Chrome).
- **Wyjście.** `miasto-b.json` (modele, poziomy, progi, rozstawienie) i jeden plik `<część>.bin` na część. Wierzchołek ma 16 bajtów. Wszystkie modele i poziomy rysują trzy rysunki three: bryły, bryły w pasie progu, szkło; czwarty to drzewa modeli. Ekran to osobna siatka, chyba że weźmie go moduł propagandy.
- Prośby „Zapadliska” (`luna`) i „Budynków” (stawianie cudzych modeli) są zrobione: opis wyżej.

## Budynki

Właściciel: `scripts/blender/tor21/miasto-b/budynki/` i `koncepcje/rozrywka-budynki/*`. Generatory stylu działają bez Blendera (`odlew.py`: atrapy bpy, wynik co do trójkąta taki jak w studiu), gotowe siatki z poziomami leżą w `wypiek/*.npz`, `zestaw.py` je czyta.

```sh
cd scripts/blender/tor21/miasto-b/budynki
python wypiek.py [id…] watki=4        # generator → naprawa ścian → poziomy 1 i 2 → wypiek/<id>.npz; tylko to, co się zmieniło, całość ok. 8 min
python kontrola.py [id…]              # budżet, zerowe trójkąty, kody, ściany tyłem i dziury, sylwetka i barwa poziomów, odstępy; kod wyjścia 1 przy zastrzeżeniach
python nowe/arkusz.py szybko wydma:1  # szybki obraz generatora z czterech stron, bez karty
"$B" -b --factory-startup --python podglad.py -- budynek=wir,manta poziom=0 3km=1 kadr=1km pora=dzien,noc      # wypiek w studiu stylu
```

- **Id:** `manta lodzik perla cien stepka wir meduza zagiel bukszpryt wachlarz grzywacz oko`, `kaskada`, `fala_0…3`, `lisc_0…2`, `krople_0…1`, `wydma_0…2`, `posesja_0…2`, `polka_0…1`, `podszewka_0…3` (neony) i `podszewka_ciepla_0…3` (te same bryły, światło złote), `siec_0…2`, `skrytka_0…2`, `pomost_mariny`, `palec_mariny_0…2`, `grobla_0…1`.
- **Kto stawia:** ja wszystko poza modułami Zapadliska (`podszewka*`, `siec*`, `skrytka*`). `oko` jest w zestawie bez miejsca: należy do odcinka 0 przy Klifie.
- **Wpis Zapadliska: `pierzeja_sierp_0…2`, `pierzeja_srodek_0…2`, `skupisko_0…3` robi i rozstawia samo** (modele w `zapadlisko/pierzeje.py`, wzdłuż ulic i lamp z `miejsca.py`). `pawilon_parku` robi i stawia Koło. Moje wersje tych modeli czekają w `nowe/{pierzeja,skupisko,pawilon}.py` (`wypiek.py` → `ZAPAS`) i nie wchodzą do `czesci()`. Wokół `stepki` (7900, 1250) Zapadlisko trzyma wolne 330 m.
- **Wpis Zapadliska:** `podszewka_*` i `podszewka_ciepla_*` nie mają już miejsc: stawiam własne kopie ze światłem (`mur_*`), liczone z waszego wypieku. Pliki wypieku są potrzebne dalej, a z `czesci()` można te osiem modeli zdjąć (ok. 1,2 MB zestawu).
- **Miejsca** liczy `zestaw.py` z `uklad.py` i reguł projektu (`zycie.py`); wille i posesje bierze z `palma/ksztalt.py`. Hotel, który w projekcie stał w innym hotelu, znika.
- **Marina:** palce dzielą 36 stanowisk jachtów 437 m, oś palca g = 964 + 268 · k, x pomostu ± 20…310 m, pokład na h 23, pomost na h 26. Jachty stawia „ruch”: środek stanowiska x ± 262, g = 830 + 268 · k.
- **Grobla** ma własną nieckę toru (y osi toru ± 4,4 m od środka, główka szyny na h 17,7) i stojące w niej składy ekspresu, po dwa na przęśle. Jeśli ruch ekspresu wejdzie tu kiedyś naprawdę, składy usuwa się w `nowe/grobla.py: sklad`.
- **Kody:** baseny 0,52; krawędzie przelewowe, strugi i fontanny 0,88 z barwą zapisaną w wierzchołkach; w poziomie 2 „Podszewki” 0,57 (średnia łuna okien i neonów).
- **Szyby** są tylko w `szklo`, poziomy 1 i 2 ich nie mają. **Ekrany:** ściany poziomów 1 i 2 cofają się za ekran, więc go nie zasłaniają.
- `opis['otwarte']` jest ustawione wszędzie: tyły sprawdza i domyka `naprawa.py`, z kierunków, z których gracz patrzy (od góry i z poziomu, dla „Cienia”, „Podszewki” i półek także od dołu).
- `opis['lampy']` (do użycia, nie wymagane): `[{p, kier, moc, rozmiar, barwa}]` w osiach modelu, lampy, które w studiu malują wnętrza płatków.

## Palma

Właściciel: `scripts/blender/tor21/miasto-b/palma/`.

- **Co jest moje:** wszystkie bryły lądu palmy powyżej jej luster: liście z licem i ogrodami, pień, Wodne Schody, wyspa szczytu, bryły progów, akwedukt, nabrzeże falochronu. Baseny na liściach i woda na pniu są w moich modelach (kod 0,52).
- **Morze** rysuje lustra zatok (do ok. 6 m pod krawędź liścia, jak w projekcie), plaże i grunt niskich końców liści oraz falochronu, całą spadającą wodę. Moje bryły trzymają profil i miejsca z `palma.py`: progi co do metra, przelewy przez lico w tych samych punktach, czoła i Wodne Schody 1–3 m za torem wody. Pod podniesionymi liśćmi i pniem gruntu nie potrzeba.
- **Lico to łańcuch modułów 40 m** (kontrakt miał 120 m: krótszy moduł lepiej trzyma łuk i ma własny poziom szczegółów), z naciągnięciem długości przez mnożniki Y i Z w `rozstaw()`.
- **Wille i posesje:** miejsca liczy `palma/ksztalt.py`: `wille()` → (986, 6) i `posesje()` → (16, 6), kolumny jak w `rozstaw()`, czysty numpy, bez Blendera. **Do zestawu wpisują je „Budynki”** (`lisc_*`, `posesja_*`), ja ich nie stawiam, żeby nie stały dwa razy. Hotele „Wydma” i wieże „Fala” na pniu i falochronie też stawiają „Budynki”.
- **Podłoga świetlna `zagiel`** leży na wyspie szczytu: mój grunt jest tam na `h_pietra(8)` = 662.
- **Drzewa** liści, pnia, półek, tarasów lica i szczytu (ok. 40 tys.) są w `opis['drzewa']` moich modeli; wyspy falochronu i brzeg zatoki sadzi zieleń.
- **Poziomy:** lico 0 → 1 w 1,2 km, reszta w 1,8 km, 1 → 2 w 8–9 km. Cała palma na poziomie 1 to ok. 250 tys. trójkątów.
- **Kontrola i obraz:** `python scripts/blender/tor21/miasto-b/palma/sprawdz.py` (dwie minuty, bez Blendera: budżet, zwroty, styki, dziury, sylwetka i barwa poziomów), `palma/widok.py` (Blender). Po zmianie `uklad.py` wystarczy ponowny eksport.
- **Prośba do „Budynków”:** willa `lisc_*` ma pomost z łodzią dla brzegu. Na podniesionych liściach (h > 30) pomost i żaglówka stoją na promenadzie lica albo wiszą nad nią; tam potrzebna jest wersja bez pomostu.
- **Prośba do „Morza”:** niskie końce liści poza pasem plaży mają być zielone (trawnik), leżą na nich moje ścieżki i basen (h 24,4). Falochron: moja promenada stoi 28 m za linią brzegu po stronie morza, między nią a plażą zostaje pas płytkiej wody.
- **Do „Morza” i sesji prowadzącej (dziura w lustrze):** po zmianie w `uklad.opisz` (`gr = 9.9 …`) pole wysokości przy pniu i szczycie przekracza 9, a `palma.py: zatoki` ucina górne lustro na `k + 1` także dla k = 8. Między koroną najwyższego progu a pniem zostaje pas bez wody (10–20 m). Dla k = 8 nie wolno ucinać od góry; tak zrobiłem w swoim podglądzie (`palma/widok.py`).

## Zapadlisko

Właściciel: `scripts/blender/tor21/miasto-b/zapadlisko/`.

- **Co jest moje:** wszystko o `zapad_q(x, g) < 1`: posadzki trzech półek, mury za modułami, gzymsy, dno pod wodą, rów pod Koło, zamknięcie od strony kanału. **Morze** nie rysuje tam gruntu: jego siatka kończy się na `zapad_q = 1` (mój gzyms zachodzi na koronę do `zapad_q = 1,006`, h 27, więc styk jest przykryty). Nawierzchnia korony zapory: Morze i podłogi.
- **Czarna woda dna:** lustro h −2151 z `uklad_gry.py` rysuje Morze (obszar `zapad_q < 0,505`, do krawędzi kanału g = −979). Pokłady pirsów i Targu Zero stoją przez to na h −2143, a nie −2151. Pod lustrem jest moje ciemne dno, więc bez wody Morza nie ma dziury.
- **Kurtyna:** spadającą wodę robi Morze (tory i szerokości: `zapadlisko.py: kurtyna` w projekcie). Ja daję most nad przelewem, progi i niecki na półkach oraz kołnierz kolejki. Model `kurtyna_woda` (kod 0,88) jest gotowy, ale bez wpisu w `rozstaw()`: włącza go stała `KURTYNA_MOJA` w `zestaw.py`, gdy Morze jej nie zrobi.
- **Mury z oświetleniem:** `mur_zloty_0…3` (dwa górne), `mur_bursztyn_0…3` (górna połowa trzeciego), `mur_neon_0…3` (reszta do wody). To „Podszewka” z wypieku Budynków (`budynki/wypiek/podszewka_*.npz`) z barwą piętra i światłem własnych lamp w polu `luna` (`mury.py`). Po nowym wypieku Budynków wystarczy ponowny eksport `zapadlisko`. Z zestawu Budynków stawiam jeszcze `siec_0…2` i `skrytka_0…2`: lico w −Y, zero na górnej krawędzi. Bez wypieku wracają `podszewka*` (`NAZWY_BUDYNKOW`).
- **Domy na półkach** (`pierzeja_*`, `skupisko_*`), ciche salony, windy, schody, mostki, latarnie, pirsy, żurawie, barki i frachtowce przy pirsach: moje modele i moje miejsca.
- **Kolejka:** lej i tunel robi „Kolejka” (jej wpis). Moje są: kołnierz w Kurtynie (Ø 116 m w świetle, do 60 m w głąb) i sala „Zaułek Pod Falą” od `s_zn('zaulek1') − 620` do `+ 480` m toru: proszę o przerwę w rurze tunelu na tym odcinku, ściany szczytowe sali mają wlot Ø 132 m.
- **Koło:** siodło po stronie kanału (11 270, −38) wisi w projekcie 1,6 km nad wodą. Potrzebuje nogi do dna (h −2175); wokół tego miejsca niczego nie stawiam.
- **Prośba zestawu (24 grudnia, 16:05):** `bastion.py`, blok `(-520, 40, -480, 14, por)` w plecach bastionu zachodniego ma wierzch na h 14, czyli dokładnie w lustrze laguny (x 5150–5250, g −300…+40). Na karcie migocze razem z falami jako biała płyta. Wystarczy h 6.
- **Drzewa** półki Złoty Sierp i tarasów bastionów są w `opis['drzewa']` modeli `polki_*` i `bastion_*`; omijają ulice i domy.
- **Id:** `polki_0…5`, `row_kola`, `zapora_0…11` (szkło i ekran na koronie), `mur_*`, `bastion_zach`, `bastion_wsch`, `brama_dna`, `kurtyna_most`, `kurtyna_niecki`, `kurtyna_kolnierz`, `zaulek_pod_fala`, `pierzeja_sierp_0…2`, `pierzeja_srodek_0…2`, `skupisko_0…3`, `salon_0…1`, `zp_*` (windy, schody, mostki, latarnie, stragany, baseny, składy, trawniki, wrak, Targ Zero, nabrzeże, pirsy, żurawie, barki, frachtowce).
- **Styk z kanałem:** filar bastionu zachodzi 16 m na sąsiednie przęsło (1006 i 1012) i zakrywa cały jego przekrój, więc żebro, pomost i pasaż wchodzą w ścianę. Brama leży na licu muru przy kącie 57° i ma własne lustro wody w jaskini.
- **Port omija** nogi siodła i kolebki Koła; przy trzonie Przystani i kolebkach na półce Dół zostaje pusty krąg 205 m.
- **Kontrola:** `python scripts/blender/tor21/miasto-b/zapadlisko/kontrola.py` (70 s, bez Blendera i karty: zwroty, zera, kody, budżet, sylwetka i barwa poziomów, styk z `orbita-21.glb`, kolizje z Kołem i kolejką, tyły ścian w kadrach), `tests/miastoBZapadlisko.test.mjs`. Obraz: `python …/zapadlisko/podglad.py zapadlisko,6_km_dalej [noc]`.

## Koło

Właściciel: `scripts/blender/tor21/miasto-b/kolo/`, `src/game/miastoB/park.js`, `assets/terra-nova/miasto-b/park-tory.json`, `tests/miastoBPark.test.mjs`.

- **Id:** `kolo`, `siodlo`, `siodlo_l`, `noga_siodla`, `zdawka`, `kolebka`, `kolebka_s`, `gondola`, `gondola_towar`, `most`, `przystan`; park: `sztorm`, `ryba`, `harpun`, `bystrze`, `{sztorm,ryba,harpun}_{dziob,wagon}`, `lodz_bystrza`, `liliowiec`, `liliowiec_pierscien`, `ukwial`, `ukwial_korona`, `kolyska`, `kolyska_lupina`, `sznur`, `brama_fal`, `talerz`, `talerz_muszle`, `pawilon_parku`, `aleja_parku`, `promenada_parku_0…1`, `mostek_brama`, `mostek_luk_0…2`, `pomost_parku`. Pawilon parku jest mój: „Budynki” go nie stawiają.
- **Ekrany:** `Ekran Koło od przylotu`, `Ekran Koło od palmy` (6,7 km × 115 m), `Ekran Most lewy / prawy`, `Ekran Most wnętrze lewy / prawy` (4,35 km × 90 m), `Ekran Brama Fal wyższa / niższa`. Za każdym stoi ciemna ściana, więc bez treści nie ma dziury.
- **Dom zdawczy** (`zdawka`) między siodłami na h −110: w nim kabina mieszkalna ustępuje towarowej, więc górą jadą zawsze białe gondole, dołem rdzawe.
- **Noga siodła** po stronie kanału stoi na dnie (o co prosiło Zapadlisko): 190 × 390 m pod siodłem, 104 × 220 m w połowie, dwie spięte rozporami. Zabiera wschodni brzeg szybu okrętów: wolne zostaje x 8400 … 10 850.
- **Morze:** wyspy parku (grunt, plaża) rysujecie wy. Mój pas alei leży na h 24,46, krawężnik 24,95, więc podłoga świetlna `park` na 24,55 mieści się między krawężnikami (|r − 740| < 26). Pod stanowiskami Przystani podłoga ma przerwy z `swiatla._wolne`, między nimi stoją moje donice i baseny do h 40.
- **Kolejka:** stopy podpór „Latającej Ryby” omijają waszą pętlę i lej tak jak w projekcie (`kolo_tory.haki`).
- **Drzewa** wysp i muszli „Bystrza” są w `opis['drzewa']` (`aleja_parku`, `bystrze`).
- **Podgląd bez Blendera i karty:** `python podglad.py park && node podglad.mjs park noc=1` (kadry w `podglad.KADRY`); kontrola: `python kontrola.py`.
- **Prośba do „zestaw”: ruch z modułu.** Części ruchome mają `opis['ruch'] = {'rodzaj': 'modul', 'modul': 'src/game/miastoB/park.js', 'id': …}`, razem 76 egzemplarzy. Bez tego stoją w miejscach z chwili 0. Raz na klatkę dla tych egzemplarzy (numer w obrębie `id` = kolejność w `rozstaw()`):

```js
import { utworzPark, nowaPoza, naEgzemplarz } from '../../game/miastoB/park.js';   // dane: park-tory.json
park.poza(id, nr, czas, poza);                 // czas w sekundach, bez zawijania
naEgzemplarz(poza, uklad.rama(poza.x, poza.g, poza.h, ramka), E.dane, i * 16);   // miejsce, kwaternion, skala (0 = schowany)
```

- **Prośba do „zestaw”: gondole.** `opis['ruch']` rodzaju `obreg` ma `powyzej` albo `ponizej` (h w planie, −110): egzemplarz poza swoim zakresem zwinąć do punktu. Obie gondole mają wtedy po 32 sztuki w tych samych miejscach. Dopóki tego nie ma, `rozstaw()` daje 20 białych u góry i 12 rdzawych u dołu (`GONDOLE_PARAMI` w `kolo_obrecz.py`), a po kilku minutach barwy się mieszają. To samo potrafi `park.poza('gondola' | 'gondola_towar', nr, czas, poza)`.

## Kolejka

Właściciel: `scripts/blender/tor21/miasto-b/kolejka/`, `src/game/miastoB/kolejka.js`, `src/3d/miastoB/{kolejka,kolejkaListy,materialKolejki}.js`, `scripts/miastoB-kolejka-rysunek.mjs`, `tests/miastoBKolejka*.test.mjs`, w assets `kolejka.json`, `kolejka-tor.bin`, `kolejka-modele.bin`. Plik `kolejka.bin` robi zestaw (podpory, dworzec, lej).

```sh
python scripts/blender/tor21/miasto-b/kolejka/projekt.py podpory      # po zmianie trasy w projekcie: miejsca podpór
python scripts/blender/tor21/miasto-b/kolejka/eksport.py              # trasa, belka, wagony, ludzie + kontrola modeli i wzorzec testu
python scripts/blender/tor21/miasto-b/eksport.py kolejka              # nieruchome: podpory, dworzec, lej, tunel → zestaw miasta
node scripts/miastoB-kolejka-rysunek.mjs gra 1500 [--noc]             # kadr gry bez karty, piksele liczy prawdziwy WGSL; także: sklad @69560 …, punkt …
```

- **Rysuje mój moduł** (`wczytajKolejke`, dwa rysunki): belkę, składy, fotele i pasażerów, smugę za składem, pianę lądowania przy dworcu. Belka to odcinki 120 m, które shader gnie wzdłuż osi z tabeli 25 punktów z ramą na odcinek. Rysunki idą rekordami `drawIndexedIndirect` jak w `zestaw.js`.
- **Rysuje zestaw**: trzony, stopy i głowice podpór, wsporniki ze ścian Zapadliska, palce pętli, dworzec „Muszla” z promenadą, lej w lagunie parku razem z wodą na ścianach (0,88) i rurą pod nim, tunel za Kurtyną od 60 m w głąb. Kotwice wsporników siedzą na licu modułów „Podszewka” (118 m od muru).
- **Kołnierz w Kurtynie** robi Zapadlisko: światło co najmniej Ø 116 m, oś toru minus 8 m w ramie toru.
- **Morze:** w leju parku nie ma lustra do promienia 196 + 14 m od (17 650, 1400) na h 14; mój pierścień z porcelany zakrywa styk do 213 m.
- **Cień belki** dopisuje się do wspólnej mapy `mapaCieniaB()` (`cienBelki`), więc woda, plaże i budowle, które czytają `cienMiasta(W)`, mają go bez dodatkowej pracy. Po każdym przeliczeniu mapy przez zestaw moduł dokłada go od nowa.
- **Położenia składów** dla innych (woda, dźwięk, misje): `utworzKolejke(opis, bufor)`, `droga(t, nr)`, `torSkladu(t, nr)`, `ramka(s, wy, tor)`, `sWagonu(s, i)`. Czas to zegar klatki w sekundach, bez zawijania (`W.czas` zawija się co 3600).
- **Tor dworca** wynika z kolejności przyjazdów (`F.peron` w projekcie, `torSkladu` w grze), nie z numeru składu: przy 26 składach stały przydział stawiał co obieg dwa składy przy jednym peronie. Rozjazd na wyjeździe jest gładki w czasie jazdy.
- **Giętka iglica:** w rozjeździe (300 m przed peronami, 250 m za nimi) leży jedna belka, która przesuwa się w bok pod nadjeżdżający skład. Cztery belki naraz przenikały się ze sobą.
- **Poziomy** [m od oka przy 1080 wierszach]: belka 2000 / 10 000, wagon 900 / 4600, ludzie 13 / 50, dalej niż 300 m zamiast ludzi jest rząd głów z barwą losowaną w shaderze. Listwa światła na belce nie schodzi poniżej 1,5 piksela.
- **Rozmycie ruchu:** pudła par wagonów do 6 km od oka, najwyżej dziewięć (`ctx.rozmycieRuchu.bryly`).
- **Parametr wierzchołka** (bajty 13–15, tylko moje modele): 1 sierp, 2 listwa światła, 3 przegub, 4 tłum, 6 szyna, 7 smuga, 8 piana. Opis: `kolejka/ksztalty.py`, `PAR` w `materialKolejki.js`.
- **Nie ma jeszcze** „Zaułka Pod Falą”: sala leży w korpusie ringu, 1,2 km pod laguną, i z żadnej kamery gry jej nie widać. Odcinka tunelu między 880 m za Kurtyną a 920 m przed lejem belka też nie rysuje.

## Uwagi sesji prowadzącej do złożenia (2026-12-24, 15:00, po obejrzeniu obrazów części)

- Neony „TARG ZERO” i „FORTUNA” na dnie Zapadliska są z kanału widziane od tyłu (napis lustrzany). Mają być czytelne dla gracza lecącego kanałem.
- Zieleń Złotego Sierpu to kwadratowe łaty jednego odcienia. Potrzebne są miękkie brzegi trawników, krzewy i drzewa z mieszanki kontraktu.
- Poziom 2 „Wachlarza”, „Wiru” i „Kaskady” traci sylwetkę (zgnieciona bryła, posklejane liście). Sylwetka ma zostać: lepiej proste płaty i pierścienie zbudowane osobno niż uproszczenie siatki.
- Wodospady na licach liści palmy kończą się płaskim językiem leżącym na wodzie. U dołu ma być piana i mgła.
- Wspornik ze ściany i głowice podpór kolejki obejrzeć jeszcze raz z bliska, w świetle gry.
- Wieczorem i w nocy woda laguny ma zostać ciemna w głębi, a świecić mają płycizny: na podglądzie „zestawu” cała tafla była jednolicie turkusowa (to tło zastępcze, nie materiał morza).

## Projekt po niezależnym sprawdzeniu (2026-12-24, 15:05): pliki podmienione, dane do przeliczenia

Sesja prowadząca wstawiła ostateczne `koncepcje/miasto-rozrywki/{uklad,kolejka,park,swiatla,teren,zycie,bryly_kolejki,atrakcje,kontrola_ukladu,zdjecia}.py` oraz KONTRAKT i STYL. Kto ma już wypieczone dane, niech je wytworzy od nowa ze swojego skryptu i powtórzy test zgodności.

- **Układ, zestaw:** miejsca hoteli „Wydma” przy operze (ok. 220 sztuk), wieże „Fala” na falochronie i przy „Kaskadzie”, końce tras promów, najwyższe lustro palmy (h 654, 3,25 ha), drzewa na szczycie palmy.
- **Kolejka:** tory na dworcu przydziela `kolejka.peron(t, nr)`, już nie numer składu; rozjazd przy wyjeździe jest gładki w czasie.
- **Koło i park:** „Sztorm” i „Latająca Ryba” mają napęd aż na szczyt (inne prędkości w `park.py`).
- **Morze:** poziomy wody przy szczycie palmy, obrysy podłóg Koła i „Wiru” (już się nie nakładają).
- **Budynki:** przyziemia „Meduzy”, „Łodzika”, „Wachlarza”, „Perły” i „Grotu i Foka” są większe niż wewnętrzny obrys ich podłóg. Najprościej powiększyć ten obrys w podłodze do cokołu modelu; najpilniejsza „Meduza” (model do 240 m od środka, podłoga od 150 m).
- **Morze i kolejka:** trzy stopy podpór stoją na podłogach „Manty”, „Łodzika” i „Wachlarza”. Potrzebny cokół z listwą, żeby nie wyrastały wprost z obrazu.
- **Szyb okrętów** w Zapadlisku: naprawdę puste jest koło o średnicy 1,9 km przy kanale, środek (9920, −100). Koło, siodło i most zostają na miejscu.

## Woda i światło, etap 2 (2026-12-24)

Właściciel: `src/3d/miastoB/morze{Odbicia,Sylwety,Slady,SwiatlaWzgorz}.js` i dalej wszystko z „Morza”.

- **Odbicia w lagunie** biorą się z mapy sylwet miasta (`morzeSylwety.js`): liczy ją strona przy wczytaniu z modeli zestawu, ekranów i belki kolejki. Nowy nieruchomy model w zestawie odbija się sam. Nie odbijają się: rzeczy spoza zestawu i to, co się rusza.
- **Prośba do „hologramów”:** część oddaje pole `odbicia: [{ id, x, g, r, h0, h1, barwa: [r, g, b], moc }]` (plan, metry; `r` to pół szerokości, `barwa · moc` to średnia jasność bryły razem z napisem w nocy, 1 = biel w Słońcu; najwyżej dziewięć wpisów). Morze czyta je raz, gdy obie części stoją, i samo rysuje odbicie w wodzie. `moc` wolno zmieniać w biegu (gaśnie razem z hologramem); bez tego pola hologram się nie odbija.
- **Światło podłóg i ekranów na budowlach** jest w materiale zestawu i w gruncie (`lunaMiasta(W)` z `morzeOdbicia.js`: natężenie w punkcie ramy o normalnej N). Inne materiały miasta mogą je dodać tak samo, jedną linią: `E.addAssign(lunaMiasta(W)(P, N))`.
- **Ślad łodzi**: łodzie zestawu z ruchem `rejs` mają go same.

## Zieleń i życie (etap 2)

Właściciel: `src/3d/miastoB/{zielen,zycieListy,tlum,uliceB}.js`, `src/game/miastoB/{przejscie,zycie,tlum,pojazdyB}.js`, `scripts/blender/tor21/miasto-b/zielen/`, `scripts/miasto-b-ulice.mjs`, `scripts/miasto-b/zielen-podglad.mjs`, `assets/terra-nova/miasto-b/{zielen.*,ulice-granicy.json}`, `tests/miastoBZielen.test.mjs`.

- **Pliki morza, które w tym etapie zmienia „Zieleń”** (drzewa, parasole, ogrody): `drzewaMorza.js`, `parasole.js`, `marina.js`, `skrawki.js`, funkcja `kepyAtoli` w `morzeTekstury.js`. W `grunt.js` ruszam tylko barwę lasu i ogrodów (`wzgorza`, `ogrod`) krótkimi wstawkami, w `laguna.js` rozstawienie (`przygotujGrunt`, `rozstaw`) i pola `daneMorza()`. Reszta tych plików należy do „Wody i światła”.
- **Granica z dawnym miastem:** `granica.js` ma nieregularny brzeg (zatoki zieleni w głąb dawnych ulic). Przecięty pałac „Arkadia” zostaje cały, z gruntem ringu pod sobą, jeśli w mieście leży mniej niż połowa jego obrysu: jego obrys przy ziemi to `odPalacu(typ, obrót, dx, dt)`. `odleglosc` to miara z zatokami, `odlegloscRdzenia` bez nich.
- **Dzielnica ogrodów** (`przejscie.js: malujPrzejscie`) prowadzi dawne ulice dalej, przez kamienice i wille, aż do promenady. Zaczyna od końców ulic ringu z `ulice-granicy.json`, więc po zmianie planu ulic ringu albo granicy uruchamia się `node scripts/miasto-b-ulice.mjs`, a po zmianie pałaców `node scripts/miasto-b-osiedla.mjs`. Domy dostaje zestaw (`dopiszOgrody` w `zestaw.js`), nowych modeli nie ma.
- **Kto stawia coś na lądzie,** ma do wyboru: `daneMorza()` → `zycie` (ciągi promenad, ulice, jezdnie, meble, drzewa, trasy), `ludzie`, `przejscie` (obietnica), `T` (mapy na kartę). `ludzie` i `zajete` istnieją tylko do końca wczytywania. Promenada to pas 24 m za plażą. Środkiem, na pasach 9,2–11,4 m i 12,6–14,8 m od piasku, jeździ kolejka alejowa: tam nic nie stoi.
- **Kanał `plac`** w teksturze plaży: od 64 nie rosną drzewa, od 57 nie stoją parasole, od ok. 110 widać kostkę. Wartość 88 to pas bez drzew i bez kostki, pod jezdnię.
- **Jezdnie** to osobne wstęgi (`uliceB.js`), bo linia malowana w rastrze 12 m rwie się w plamy.
- **Ludzie na posadzkach budowli** biorą się z materiału: `ludzieNaTarasach` stawia ich na poziomych trójkątach o kodzie posadzki albo barwie drewna. Nowy taras w modelu dostaje ludzi sam. Gęstość dla rodzaju modelu: tabela `GESTO` w `src/game/miastoB/tlum.js`.
- **Modele małej architektury:** `python scripts/blender/tor21/miasto-b/zielen/wypiek.py` (sam Python, bez Blendera, kilka sekund).
- **Podgląd bez karty:** `node scripts/miasto-b/zielen-podglad.mjs promenada granica_wsch punkt:x,g,h:x,g,h:fov:nazwa [noc=1] [szer=1280] [katalog=…] [planeta=21]`. Dawne miasto jest tam atrapą z klocków.
- **Szpaler na podłodze „Wiru”** (`SZPALERY_PODLOG` w `zycie.js`): palmy i rabaty w donicach stoją na podłodze, nie na gruncie pod nią. Następna podłoga dostaje swój jednym wpisem.

## Park w ruchu i statki (etap 2)

Właściciel: `src/game/miastoB/{ruch,ruchPlan,park}.js`, `src/3d/miastoB/{ruch,ruchome,ruchomeCien}.js`, `scripts/blender/tor21/miasto-b/ruch/`, `scripts/miastoB-{ruch,statki}.mjs`, `tests/miastoBRuch.test.mjs`.

- **Wstawki w plikach zestawu:** `zestaw.js` (druga lista egzemplarzy, przebudowywana co klatkę), `zestawListy.js` (`ustawEgzemplarze(…, { pomin, zapas })`, `utworzListy(…, wspolne)`), `cienMiastaB.js` (`cienMiasta` mnoży na końcu przez cień statków). Prośby „Koła” o ruch z modułu i o gondole są zrobione.
- **`zestaw.ruchome`** = { n, od, E, statki, pozy, modele, L, klatka, ustaw }. `statki[i]` = { id, nr, rodzaj, S, faza }, `pozy` ma 16 liczb na statek: miejsce w ramie miasta, oś w przód, ku lewej burcie i w górę, prędkość w poziomie [m/s], moc napędu 0…1, wysokość h w planie, widać. Świeże po klatce zestawu.
- **Dla rdzenia, dźwięku i misji:** `utworzRuch(uklad)` → `idy`, `ile(id)`, `poza(id, nr, t, wy)`. `t` to zegar klatki w sekundach, bez zawijania. Wymiary kadłubów: `STATKI[rodzaj].pudlo` (jacht jest z przodu węższy, wzór w `scripts/miastoB-ruch.mjs: doPudla`).
- **Tory na wodzie:** `scripts/blender/tor21/miasto-b/ruch/tory-na-wodzie.json` (x, g, pół szerokości). Kto stawia coś na lagunie, omija je.
- **Korytarze** z `uklad.trasy()` zostają, z trzema zmianami. Jachty i liniowce lecą nad krawędzią kanału (g −745 i −935), bo linie projektu wchodziły w pas gracza. Linia do „Grotu i Foka” okrąża wieże na h 1300 bez lądowania: tor kolejki mija je tuż niżej. Promy stają na pływających przystaniach, a nie w korytarzu nad budynkiem.
- **Światła:** czerwone z lewej burty, zielone z prawej, błyski co 1,6 s; biały błysk na maszcie co 2,2 s.

## Hologramy i ekrany (etap 2)

Właściciel: `src/3d/miastoB/{hologramy,hologramyKsztalty,hologramyRuch,hologramyMaterial,hologramyNapisy,ekranyMiasta,neonyZapadliska}.js`, `src/data/reklamyMiastaB.js`, `scripts/blender/tor21/miasto-b/hologramy/`, `scripts/miastoB-hologramy-rysunek.mjs`, `assets/terra-nova/miasto-b/reklamy.webp`, `tests/miastoBHologramy.test.mjs`.

- **Treść** (hasła, barwy, neony, programy ekranów) jest w `reklamyMiastaB.js`. Nowe hasło to wpis w danych: atlas liter i ikon składa się sam przy wczytaniu.
- **Ekrany zestawu** przejmuje ta część: bierze `ctx.miastoB.ekrany` i woła `zestaw.pokazEkrany(false)`, gdy jest rozgrzana, a przy wyłączeniu oddaje je z powrotem. Nowy ekran w modelu dostaje reklamy, jeśli początek jego `id` jest w `PROGRAMY`; test zgłasza ekran bez programu. U rośnie w stronę czytania, V od 0 na dole (test sprawdza też lustro).
- **Dla wody:** pole `odbicia` (siedem brył), `moc` tarczy gaśnie razem z nią.
- **Napisy** skręcają ku oku, a kto patrzy z drugiej strony, widzi je odwrócone ku sobie. Nikt nie musi pilnować, skąd nadlatuje gracz.
- **Neony** wiszą na modułach `mur_neon_*` z zestawu, więc po nowym eksporcie Zapadliska przechodzą razem z murem.
- **Tarcza w Kole** ustępuje okrętowi gracza (`ctx.okr3d.obrazGracza()`), nie kamerze.
- **Podgląd bez karty:** `node scripts/miastoB-hologramy-rysunek.mjs gra 1500 --tlo=<zrzut z gry>` kładzie prawdziwe hologramy i ekrany na zrzut z tego samego miejsca, `holo zeton` pokazuje jeden z bliska. Po zmianie `swiatla.py` w projekcie: `python scripts/blender/tor21/miasto-b/hologramy/wzorzec.py`.

## Pamięć i płynność (etap 2)

Właściciel: `src/gra/pamiec.js`, `src/3d/tsl/kopiaCpu.js`, `src/3d/rysunekPosredni.js`, `scripts/webgpu/pamiec-strony.mjs`, `tests/miastoB{Pamiec,PamiecRing,RysunekPosredni}.test.mjs`. Pomiary: `PAMIEC-strony-2026-12-24.md`.

- **Część miasta** oddaje kopie jak dotąd: metoda `zwolnij(renderer)` → bajty, funkcje z `zwolnijPamiec.js` (teraz reeksport z `kopiaCpu.js`). `modul.js` nie ma już listy `NIERUCHOME`: siatki ringu i Ziemi są w `src/gra/pamiec.js`.
- **Tekstura z danymi**, których nikt nie czyta po wysłaniu: `oddajDanePoWyslaniu(t)` zaraz po utworzeniu. Obrazki drzew bierz tylko z `obrazkiDrzew()`: to jedna para na stronę, więc nie wołaj na niej `dispose()` z myślą o zwolnieniu pamięci.
- **Widok zamiast kopii:** `new Float32Array(plik, od, ile)` trzyma na stronie cały plik. Małą tablicę, która ma zostać, bierz przez `slice()`.
- **Dane partii okrętu** (`d.glb.partie[i].nor`, `col`, `idx`…) istnieją tylko do odsłonięcia gry. Późniejszy odczyt kończy się błędem z nazwą pola. Kto ich potrzebuje, liczy swoje przy budowie; `d.glb.trafienia` zostają.
- **Rysunki pośrednie** (`setIndirect`) są już bezpieczne w pierwszej klatce: kernel sprawdzający rekordy przeglądarka buduje pod kurtyną.

## Złożenie etapu 2

Wszystkie prośby między częściami są zrobione. Co z nich wynika dla następnych zmian:

- **Cień miasta** (`cienMiastaB.js`, `zestaw.js`): po oddaniu kopii zostają zwarte siatki cienia (`zwartyWzorCienia`, 24 MB), więc zmiana „Światła Słońca” w F2 przelicza mapę. Pilnuje tego `tests/miastoBCien.test.mjs`.
- **Ludzie z klocków** nie wchodzą do zestawu gry (`budynki/wypiek.py: bez_ludzi`, `kolo_wyspy.py`). W obrazach projektu zostają. Nowy taras potrzebuje tylko kodu posadzki, sylwetki staną na nim same.
- **Wstęgi ekranów na siodłach Koła** (`kolo_obrecz.py: wstega`, `_oprawa_wstegi`, program `siodlo`): 900 m obwodu, 56 m wysokości, szew od strony obręczy. Siodło lustrzane ma własny arkusz, bo odbity napis byłby od tyłu.
- **Światło od spodu** w materiale zestawu i kolejki jest w Zapadlisku ciepłe (`WYGLAD.zOtchlani`), nad laguną turkusowe (`zWody`).
- **Kaskada** (`morze/wypiek.py: kaskada`) idzie korytami modelu i spada za gzymsem każdej półki. Kto rusza `PIETRA`, `KURTYNA` albo `GZYMS`, puszcza oba wypieki: `morze/wypiek.py` i `eksport.py zapadlisko`.
- **Podłogi i ekrany** kładą barwę także na belce i wagonach „Golfsztromu” (`lunaMiasta(W)` w `materialKolejki.js`).
- **Ruch uliczny ringu** (`transport21.js`) liczy tylko auta na widocznych kawałkach tras. Bufory są te same co do bitu, a klatka strony krótsza o ok. 0,9 ms.
- **Kadry narzędzia** (`scripts/webgpu/miasto-b.mjs`): `promenada` patrzy z kamery projektu, doszły `hologram`, `hologram-kolo`, `korona`, `wybrzeze`, `marina-projekt`, `wachlarz-projekt`, `lej`. `--slad 1` mówi, skąd są najdłuższe klatki pierwszego przelotu.
- **Nawa toru** (`src/gra/miastoB/modul.js: POD_KANALEM`): dopóki okręt na platformie jedzie pod dnem kanału, miasto jest schowane i nie liczy list.
- **Po eksporcie zestawu** zawsze: `node scripts/miasto-b-bryly.mjs`, `node scripts/miastoB-ruch.mjs` (ma wypisać „czysto”).
