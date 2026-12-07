# Budynki miast na planecie — zestaw modeli z generatora w Blenderze (demo, niewpięte)

Budynki do miast planet generatora (`src/3d/planetGen/`, cele oblężenia z `planetGenSiege.js`) powstają GENERATOREM
W BLENDERZE (skrypty Pythona: ziarno + parametry → bryła), a three.js tylko stawia gotowe pliki. Decyzja użytkownika
(2026-12-01): generator w Blenderze, nie w three.js; światła nocne po stronie gry (materiał TSL), żeby mogły gasnąć
po trafieniu i różnić się między kopiami.

- Strona pokazu: `dema/budynki-miasta.html` (`?model=<nazwa>`, `?pora=dzien|noc`, `?arkusz=1`,
  `?arkusz=cele|wieze|arkologie|kwartaly|nabrzeza|kompleksy|zespoly`, `?miasto=1` — miasto z brył, sekcja „Miasto z brył (krok 3a)”). Lista w panelu bierze wszystkie pliki `modele/*.glb` sama (nowy
  model nie wymaga zmian strony) i ma na początku pozycje arkuszy (zestaw, cele, wieżowce, arkologie, kwartały, nabrzeża).
  Model bez węzłów `ruch__*` działa — `?wieza=` / `?lufa=` są wtedy bez skutku (uwaga w `stats().uwagi`).
- Modele: `dema/budynki-miasta/modele/<nazwa>.glb` + `<nazwa>.json` (raport eksportu).
- Skrypty generatora (poza gitem, katalog bywa czyszczony): `.tmp/blender/budynki-miasta/` — `README.md` tam opisuje
  uruchomienie mostu Blendera i odbudowę modelu.

## Skala

1 jednostka modelu = 1 m. Początek = środek rzutu na poziomie gruntu, przód budowli = +X (Blender), góra = +Z
(w pliku glTF góra = +Y). Rzut budowli-celu mieści się w kole o promieniu z `TARGET_SPEC` (`planetGenSiege.js`):
bateria 260 m, osłona 340 m, baza 550 m, kapitol 600 m. Kondygnacja = 4 m, komórka okna 3,4 × 4 m.

## Umowa pliku GLB (wersja 1)

- Węzły `<grupa>__<nazwa>`: `bryla__*` — część stała, `ruch__wieza` — obrót wokół pionu (początek na osi obrotu),
  `ruch__kolyska` — dziecko wieży, podniesienie luf wokół osi poprzecznej (plik niesie pozę domyślną).
  Każdy węzeł to JEDNA siatka z jednym materiałem pliku `budynek` (materiał glTF nie jest używany do rysowania).
- `COLOR_0` (VEC4, liniowo): R = ton elementu × 0,5 + 0,5, G = id materiału / 15, B = rodzaj światła / 8,
  A = ziarno światła 0…1 (losowe na oprawę / ścianę okien). Wartości id są stałe na trójkącie.
- Materiały (id → barwa liniowa, szorstkość, metal) i rodzaje świateł są w `<nazwa>.json` (`materialy`, `swiatla`):
  światła 1 okna, 2 lampa ciepła, 3 lampa biała, 4 lampa czerwona, 5 neon A (cyjan), 6 neon B (magenta), 7 żar.
- Okna: `TEXCOORD_0` niesie komórki okien (u wzdłuż ściany, v w górę; eksporter odwraca v). Szyba w komórce:
  0,13 < fract(u) < 0,87 i 0,20 < fract(v) < 0,84; które komórki świecą nocą — hasz komórki i ziarna w materiale gry.
- `lampy` w JSON: do 32 lamp rzucających światło (pozycja w układzie budynku, barwa, moc, zasięg) — materiał gry
  dolicza je analitycznie (emisja w three nie oświetla otoczenia). `moc` = natężenie w odległości 1 m: oświetlenie
  = moc · n·l / (d² + 1), gładko do zera na `zasieg`, bez cieni. Pozycje są WIRTUALNE (wyżej niż oprawy): lampa
  punktowa tuż nad powierzchnią daje przepaloną plamę. Oprawy bez wpisu w `lampy` tylko świecą (emisja + bloom).
- Strona i materiał: `dema/budynki-miasta.js`, `dema/budynki-miasta/material.js` (jeden `MeshStandardNodeMaterial`
  na wszystkie węzły i modele; uniformy `uNoc`, `uZiarno`, `uZasilanie`; moce emisji w `MOC_SWIATEL`). Scena, kamera
  i post są importowane z dema statków 3D (`dema/statki-3d/obraz/`). Zrzuty:
  `node scripts/webgpu/budynki-zrzuty.mjs --model bateria-01 [--widok "{zoom:1.95}"]` → `.tmp/budynki-miasta/<model>/`.
- Lampy wielu budynków: jedna tablica uniformów (`MAKS_LAMP_SUMA` = 512) w układzie ŚWIATA — strona przelicza pozycje
  z układu budynku przy każdej zmianie pozy (`wpiszPozycjeLamp`). Siatka budynku czyta tylko swój zakres lamp
  (najwyżej `MAKS_LAMP` = 32 na budynek) i swoją macierz świat → budynek z `object.userData.bm` (`uniform().onObjectUpdate`
  — graf materiału jeden, wartości per obiekt); grunt czyta wszystkie lampy sceny.
- Palety: każdy model rysuje się SWOIMI tabelami (`materialy`, `swiatla`, `okna`), także w arkuszu obok modeli innych
  stylów. Tablice uniformów mieszczą `MAKS_PALET` = 16 palet (modele o identycznych tabelach dzielą paletę; ponad 16
  różnych — paleta 0 i uwaga), siatka wybiera swoją przez `uPaleta` (`object.userData.bm.paleta`, `onObjectUpdate`).
  Graf i liczba buforów uniformów te same co przy jednej palecie. Moce emisji zostają w `MOC_SWIATEL` w materiale
  (wspólne dla wszystkich stylów). `stats().palety` — palety sceny z listą modeli. Próba bez plików stylów:
  `?paletaTest=1` (co drugi budynek arkusza, a pojedynczy model zawsze, dostaje w pamięci strony tabele „terra” z drugą
  barwą okien).

## Umowa pliku GLB — wersja 1.1 (pola w `<nazwa>.json`)

Brak pola = zachowanie wersji 1.

- `"styl"`: `"neon"` | `"terra"` | `"mars"` | `"zlom"` — opis (arkusze układają rzędy po nazwach plików;
  materiał stylu nie zna, tylko tabele).
- `"okna"`: `{ "udzial": 0.45, "barwa2": [r, g, b] albo null, "udzial2": 0.12 }` — `udzial` = udział komórek okien
  świecących nocą (wersja 1: 0,55), `barwa2` = druga barwa światła okien dla części świecących komórek (`udzial2` z
  nich; bez `barwa2` — 0). Barwa okien to `swiatla` id 1 z odchyłką komórki (dla barwy neonu = dawne odcienie).
- Id materiału 11 `ogrod` (zieleń, dach techniczny — zwykła powierzchnia jak beton); tabela działa dla każdego id 0…15.

## Umowa pliku GLB — wersja 1.2 (osiedla: `kompleks`, `zespol`)

Tylko rodzaje `kompleks` i `zespol`; pozostałe modele zostają na 1.1. W osiedlu każda wieża ma w Blenderze własne
ziarno (proporcje, liczba brył, zwieńczenie, lustro, obrót, odcień, wzory okien).

- JSON: `"umowa": "1.2"`, `"podium": 16` (wysokość podium [m]), `"wieze": [{ "nr", "x", "y", "h", "kat" }]` — numer
  wieży 1…12, środek rzutu w układzie Blendera modelu [m], wysokość szczytu [m], obrót [rad].
- `COLOR_0.A` = (numer wieży + 0,02 + 0,96 · ziarno światła) / 16; numer 0 = część wspólna (podium, skrzydła, mosty,
  kładki), 1…12 = wieża. Odczyt: `nr = floor(A · 16)`, ziarno światła = `fract(A · 16)` (kolory to znormalizowany
  ushort, margines 0,02 wystarcza). W modelach 1.1 A to samo ziarno światła — tam numeru się NIE odczytuje: strona
  ustawia flagę umowy w rekordzie instancji (`flagaUmowy` w `uklad.js`: kompleks / zespół z niepustym `wieze`).

## Szkło i światło dnia (materiał strony)

- Szyby (komórki okien rodzaju 1, materiały 5 `szklo` i 8 `okna`) za dnia odbijają niebo analitycznie: gradient
  dół → horyzont → zenit po kierunku odbicia, Fresnel Schlicka z F0 szkła powlekanego (0,2), stałe w `NIEBO`
  (`material.js`). Kamera patrzy z góry, więc pionowa szyba odbija kierunek w dół — „dół” gradientu jest jasny
  (rozświetlone miasto i mgiełka), zenit widzą szyby pochyłe (arkologie) i kopuły. Odbicie ≤ 0,6 (pod progiem bloomu).
- Komórki okien różnią się: jasność odbicia 0,6…1,4 i w ~20% komórek roleta (jasna tkanina od góry szyby do losowej
  wysokości) — z haszu komórki i ziarna, bez `Math.random`. Rama okna zostaje ciemna (0,055). Nocą świecenie jak
  w wersji 1 (+ `udzial`, `barwa2`); odbicia i światło nieba gasną z `uNoc`.
- Beton był ciemniejszy i bardziej płaski niż w Blenderze, bo scena jest z dema statków: mapa otoczenia ma jasną tylko
  czaszę nieba, horyzont ciemny (kosmos) — ściany dostawały samo słońce i słabe wypełnienie (cień prawie czarny),
  a Blender ma jasny świat ze wszystkich stron. Materiał dokłada światło nieba (emisja = albedo × (1 − metal) ×
  irradiancja z `NIEBO.otoczenie*`: ściana 0,33, dach 0,10 — dach ma już czaszę mapy, spód 0,05). Oprawy świateł
  go nie dostają. Białe ściany `terra` (0,66) w słońcu zostają pod progiem bloomu.

## Arkusze

Wiele modeli we wspólnej skali na jednym obrazie, do oceny zestawu. Bez napisów w obrazie. Pliki wybierają się po
nazwach: styl `neon` bez wrostka (`wieza-03`, `bateria-01`), style frakcji z wrostkiem (`wieza-terra-03`,
`bateria-mars-01`); style w kolejności `neon`, `terra`, `mars`, `zlom`; odmiany klocka w kolejności numeru. Brakujący
plik, rząd albo blok — pominięty, uwaga w `stats().uwagi` (strona działa przy każdym podzbiorze plików).

Wspólne zasady układu (z `zakres` każdego modelu): budynek obraca się (`?obrot=`, przeciąganie) wokół środka swojego
rzutu; odstęp w rzędzie = 40 m + 10% sumy promieni rzutu; odstęp rzędów = 90 m + wysokość przedniego rzędu × tg(kąt
kamery) — wysoki budynek nie zasłania rzędu za sobą. Kamera: ten sam rzut co kadr pojedynczy (`?kat=`, domyślnie 40°),
cały arkusz w kadrze — skala wynika z rozmiaru arkusza (arkusz rodzaju bez stylów frakcji = jeden rząd, więc kadr jest
szeroki i niski); `?pora=`, N, F, kółko działają jak dla modelu. Szum gruntu w układzie świata (ciągły pod arkuszem);
mapa cienia domyślnie 8192 (`?cien=`).

| Adres | Zawartość | Zrzut → `.tmp/budynki-miasta/…` |
|---|---|---|
| `?arkusz=wieze` | wieżowce: rząd na styl od góry kadru — `wieza-NN`, `wieza-terra-NN`, `wieza-mars-NN`, `wieza-zlom-NN` | `--arkusz wieze` → `arkusz-wieze/` |
| `?arkusz=arkologie` | arkologie (~450 m), rząd na styl: `arkologia[-<styl>]-NN` | `--arkusz arkologie` → `arkusz-arkologie/` |
| `?arkusz=kwartaly` | kwartały (224 × 154 m), rząd na styl: `kwartal[-<styl>]-NN` | `--arkusz kwartaly` → `arkusz-kwartaly/` |
| `?arkusz=nabrzeza` | nabrzeża (140 × 300 m + keje w +X), rząd na styl: `nabrzeze[-<styl>]-NN` | `--arkusz nabrzeza` → `arkusz-nabrzeza/` |
| `?arkusz=kompleksy` | kompleksy (płyta 720 × 516 m, 3 × 3 oczka, 7–12 wież na podium 16 m), rząd na styl: `kompleks[-<styl>]-NN` | `--arkusz kompleksy` → `arkusz-kompleksy/` |
| `?arkusz=zespoly` | zespoły (płyta 470 × 336 m, 2 × 2 oczka, 3–5 wież na podium 16 m), rząd na styl: `zespol[-<styl>]-NN` | `--arkusz zespoly` → `arkusz-zespoly/` |
| `?arkusz=cele` | cele oblężenia: wiersz = styl, kolumna = bateria, osłona, baza, kapitol (`<cel>[-<styl>]-01`); brakująca pozycja = puste miejsce w kolumnie, szerokość kolumny z największego promienia | `--arkusz cele` → `arkusz-cele/` |
| `?arkusz=1` | pełny arkusz, PRZEGLĄD: blok na styl (kolumny obok siebie, odstęp 360 m, wyrównane do góry), w bloku rzędy: cele, wieże, arkologie, kwartały, nabrzeża; rząd szerszy niż 4200 m łamie się na równe części (dziś arkologie 2 × 4) | `--arkusz` → `arkusz/` |

Pełny arkusz przy kompletnym zestawie (~150 modeli) jest mały (wieżowiec rzędu 10 px) — szczegóły dają arkusze
rodzajów. Lampy rzucające światło mają wspólną tablicę 512 (`MAKS_LAMP_SUMA`): w pełnym arkuszu po jej wyczerpaniu
dalsze budynki nie oświetlają otoczenia (oprawy i okna dalej świecą; uwaga „lamp razem … ponad pojemność”).

Zrzut: `node scripts/webgpu/budynki-zrzuty.mjs --arkusz [<nazwa>]` → `dzien.png`, `noc.png` (domyślnie 2400 × 1500;
`--rozm`, `--kadry`, `--obrot`, `--out` jak dla modelu; `--arkusz` z `--model` — błąd użycia). Raport: `raport.json`
w tym katalogu, `stats().budynki` — położenie, promień rzutu, wysokość, styl, paleta i zakres lamp każdego budynku.

## Miasto z brył (krok 3a)

Strona `dema/budynki-miasta.html?miasto=1` (pozycja „miasto z brył” na liście panelu): gotowe bryły z tego katalogu
stawiane z REKORDU MIASTA jako partie instancji, ze stanami zniszczenia i trafieniami oblężenia. Kod:
`budynki-miasta/uklad.js` (układ, czysty JS, test `tests/budynkiMiastaUklad.test.mjs`), `budynki-miasta/miasto.js`
(okno, partie, trafienia), materiał partii w `material.js` (`materialBudynku(U, { partia: true })`). Pliki generatora
planet (`planetGenCities.js`, `planetGenSiege.js`) są tylko importowane.

- **Rekord**: przykładowy w kodzie (`MIASTO_PRZYKLAD` w `miasto.js`, kształt `planetCities`): stolica, `radiusKm` 9,
  `sea` = (0,8; −0,6), `rot` 0,35, `seed` 417,3, bez wypieku planety. Cele: `cityTargets([rekord], 6000)` — kapitol,
  2 osłony, 2 bazy, 4 baterie w swoich `local` z obrotem `rot`. Świat dema: x = wschód, y = północ [m].
- **Układ** (`ukladMiasta`, deterministyczny z ziarna, bez `Math.random`) — miasto z OSIEDLI, nie z pojedynczych
  klocków (uwaga użytkownika 2026-12-01: „brakuje skupisk — wieżowce to kompleksy, powinny się łączyć w osiedla,
  jedne kształty, coś jak na ringu”):
  - siatka ulic obrócona o `rot`, oczko = kwartał 224 × 154 m + ulica 26 m; oczka łączą się w BLOKI 3 × 3 na
    wspólnej kracie 750 × 540 m (środek bloku = oczko (3a, 3b)); blok mieści kompleks, arkologię albo osiedle
    kwartałów;
  - DZIELNICE: komórki Voronoia wokół punktów z haszu (krata ~3 × 2,6 km z przesunięciem co drugi rząd, rozrzut
    ±34%), blok należy do dzielnicy najbliższego punktu (miasto 9 km: 31–34 dzielnice). Dzielnica ma ZESTAW
    KSZTAŁTÓW: jedną odmianę kompleksu (w śródmieściu czasem drugą), dwie odmiany kwartału i odmianę arkologii
    (obrót — z bloku, akapit „Ziarno egzemplarza”) — sąsiednie dzielnice dostają inne odmiany kompleksu i kwartału. Zespoły 2 × 2 mają kształt
    kompleksu dzielnicy (odmiana NN kompleksu / zespołu = kształt `wieza-…-NN`);
  - ALEJE: na granicy dwóch dzielnic dalsza od środka oddaje skrajny rząd oczek bloku — zostaje pusty pas szerszy niż
    ulica (lista `uklad.aleje`, liczba `liczby.aleje`). Pod alejami jaśniejszy pas gruntu: jedna siatka z płaskich
    kwadów pełnych oczek (`miasto.js`, materiał gruntu, własna paleta — grunt zestawu × 1,45 + 0,025, `JASNOSC_ALEI`);
    kwad tylko dla oczka alei w zabudowie (w sąsiedztwie 8 co najmniej jedno oczko zajęte przez klocek albo pole celu —
    bez ogonów w pustym polu i za obrysem) i tylko w oknie zabudowy (indeks siatki przepisywany razem z oknem);
  - TYP dzielnicy z ρ środka (w promieniach obrysu) i stylu: śródmieście — kompleksy gęsto (pełny blok
    z prawdopodobieństwem `kompS`), arkologia w pełnym bloku najbliżej punktu dzielnicy (`arko`); mieszkaniowa —
    osiedla kwartałów i dominanta: ZESPÓŁ 2…`kompMaks` kompleksów wokół bloku najbliżej środka dzielnicy (przeszukanie
    wszerz po pełnych blokach) albo — z prawdopodobieństwem `domZespol` — zespół 2 × 2; obrzeża — same osiedla
    kwartałów (najmniejszy wzór 3 × 2), rzadko pusty blok (zieleń, `zielenBrzeg`). Przy kapitolu (do `zespKapitol`
    od krawędzi jego pola, poza obrzeżami) każdy pełny blok to kompleks — śródmieście przy kapitolu jest wysokie;
  - KOMPLEKS (`kompleks[-<zestaw>]-NN`, płyta 720 × 516 m, przód +X wzdłuż u): stoi na kracie bloków, więc sąsiad
    w zespole jest dokładnie o 750 m w u albo 540 m w v — kładki modelu na poziomie podium (krótkie boki w y = 0,
    długie w x = ±180 m) spotykają się nad ulicą i łączą zespół w jedno osiedle. Odmiana jedna na zespół. Zajętość
    liczy się z oczek, nie z `zakres` modelu (kładki wychodzą poza płytę);
  - ZESPÓŁ (`zespol[-<zestaw>]-NN`, płyta 470 × 336 m na polu 2 × 2 oczka 500 × 360 m, 3–5 wież kształtu kompleksu
    dzielnicy, kładki w środkach czterech boków): tam, gdzie blok 3 × 3 się nie mieści. Wolne oczka bloków
    niepełnych (pole celu, brzeg, aleja, obrys) i bloku dominanty-zespołu idą do PULI dzielnicy; pola 2 × 2 z puli
    stoją na jednej kracie dzielnicy (parzystość oczek z największą liczbą pól), więc sąsiednie zespoły są dokładnie
    o 500 m w u albo 360 m w v i stykają się kładkami; drugi przebieg bierze pola innej parzystości z resztek puli
    (wąskie pasy przy celach), ale tylko niedotykające postawionych. Pole → zespół: przy kapitolu (do `zespKapitol`)
    zawsze poza obrzeżami, przy celach w śródmieściu (do 600 m) zawsze, poza tym z prawdopodobieństwem `zespS` /
    `zespM` (śródmieście / mieszkaniowa; obrzeża — nigdy). Reszta puli: spójne grupy oczek (także przez granice
    bloków) → kwartały jednej odmiany, oczko samotne puste;
  - POJEDYNCZYCH WIEŻ (`wieza-NN`) w układzie NIE MA. Zapas bez plików (`miasto.js` wykrywa `kompleks-NN` /
    `zespol-NN`; `ukladMiasta(…, { kompleksy: false, zespoly: false })`): blok kompleksu = 4–5 wież, pole zespołu =
    3–4 wieże tej samej odmiany;
  - OSIEDLE KWARTAŁÓW: pełny blok w jednym z wzorów — 3 × 3, pierścień wokół placu, 3 × 2 / 2 × 3 z pasem zieleni
    (obrzeża: 3 × 3, 3 × 2, 2 × 3), jedna odmiana i obrót na cały blok. Żaden kwartał nie stoi bez sąsiada tej samej
    odmiany;
  - OBWIEDNIA WYSOKOŚCI dzielnicy (jak na ringu): kompleks i zespół dostają mnożnik `k` wysokości NAD podium 16 m
    (`WYSOKOSC`: 1 przy środku dzielnicy, 0,78 na jej skraju, liniowo z odległością / promieniem dzielnicy, rozrzut
    z haszu ±0,04); reszta klocków 1. Materiał partii: z' = min(z, 16) + max(z − 16, 0) · k (pass sceny i cienia) —
    podium i kładki bez zmian, więc styki się nie rozjeżdżają; stan 2 ściska wynik jak dotąd;
  - brzeg = cięciwa koła miasta za najdalszym ku morzu celem (najmniej 0,55 promienia); wzdłuż niego pas nabrzeży
    (płyta 140 × 300 m, przód +X ku morzu; odmiana zmienia się co 3–5 płyt), oczka przy brzegu wolne. Pod celami
    wolne pole o promieniu celu;
  - STYLE (`STYLE_UKLADU`): `neon` — szerokie śródmieście (ρ ≤ 0,45), kompleksy gęsto, zespoły do 6 w dzielnicach
    mieszkaniowych, arkologie; `ziemski` — wąskie śródmieście, przewaga osiedli kwartałów, zespoły 2–3 kompleksów
    jako dominanty; `monument` — aleja 320 m wprost od przodu kapitolu (oczka, które jej dotykają, puste), punkty
    dzielnic odbite lustrzanie względem osi alei, decyzje bloków z haszu bloku-odbicia (zabudowa prawie symetryczna;
    siatka ulic nie jest równoległa do alei, więc symetria jest przybliżona), pełne bloki do 1,4 km od osi alei —
    kompleksy po obu stronach.
  Wynik: `pozycje` (pola `dzielnica`, `k`), `dzielnice` (typ, zestaw kształtów, sąsiedzi, `rMax`), `aleje`, `liczby`
  (`kompleks`, `zespol`, `aleje`, `dzielnice`).
- **Ziarno egzemplarza** (`pozycje[].ziarno`, w rekordzie `iBmB.x`; różne dla każdej instancji — test): z niego
  i z ziarna ściany / oprawy wynikają wzory zapalonych okien, rolety i brud (każda kopia). W osiedlach 1.2 dodatkowo
  (flaga `iBmB.w` = 1, numer wieży z `COLOR_0.A`): SYLWETKA — wieża `nr ≥ 1` dostaje mnożnik wysokości nad podium
  `kt` = mix(0,80; 1,0; hasz(ziarno, nr)), więc dwie kopie tego samego osiedla mają inne wysokości poszczególnych
  wież (z' = min(z, 16) + max(z − 16, 0) · k · kt, pass sceny i cienia; skrzydła i mosty — tylko `k`); NEONY —
  połowa wież / egzemplarzy zamienia rodzaje światła 5 ↔ 6 (barwa i moc emisji). ODCIEŃ (przesunięcie tonu ścian
  w kanale R, tylko powierzchnie nieświecące): wieża (hasz(ziarno, nr) − 0,5) · 0,16, część wspólna osiedla
  i wszystkie inne klocki (kwartały, arkologie, nabrzeża) (hasz(ziarno) − 0,5) · 0,08; cele oblężenia bez zmian
  (flaga −1); siła — `MNOZNIK_ODCIENIA` w `material.js`. OBRÓT 0 / π — z haszu bloku (kompleks, osiedle kwartałów),
  pola 2 × 2 (zespół) i grupy kwartałów z puli, nie jeden na dzielnicę (kładki są symetryczne — styki zostają).
- **Okno zabudowy**: instancje tylko w kole 2,5 km wokół punktu w środku kadru (`?okno=<m>`); środek okna na kracie
  250 m, przeliczenie po odejściu kamery o 375 m (wtedy też bryła cienia jedzie za oknem). Reszta miasta — płaski
  grunt; morze — druga półpłaszczyzna materiału gruntu z paletą morza (barwa w `TABELE_MORZA`).
- **Partie**: jedna siatka na model-odmianę (`Mesh` + `InstancedBufferGeometry`, pułapka 24; części GLB scalone
  w jedną geometrię w układzie budynku z pozą węzłów z pliku), JEDEN materiał partii dla wszystkich (palety per
  siatka jak w arkuszu). Rekord instancji: `InstancedInterleavedBuffer` 8 liczb (pułapka 42) — `iBmA` (x, y, cos, sin),
  `iBmB` (ziarno egzemplarza, stan, mnożnik wysokości k — 0 albo 1 bez zmian, flaga umowy: 1 — osiedle 1.2,
  0 — inny klocek, −1 — cel). Pozycja i normalna w `positionNode` (także pass cienia). Cele: osobna siatka na cel
  z jedną instancją na wspólnej geometrii modelu i własnym zakresem lamp z JSON (`lampy`); klocki świecą samą emisją.
  Lampy tylko stojących celów w oknie (≤ 9 × 32 < 512). Rozgrzewka: każda partia z licznikiem ≥ 2 na czas kompilacji
  i klatek pod kurtyną (pass sceny i mapy cienia) — 0 pipeline'ów w klatce po odsłonięciu.
- **Stany** (atrybut instancji): 0 cały, 1 uszkodzony — ~55% okien i połowa opraw gaśnie, osmalenie (ciemniej, plamy
  sadzy z szumu), szyby odbijają słabiej; 2 zniszczony — bryła ściśnięta w pionie do 10–20% wysokości (hasz komórki
  14 m, pojedyncze wyższe resztki), spalona ciemna barwa, bez świateł, nocą słaby żar w kilku miejscach.
- **Trafienie** (klik w kadr bez przesuwu; hak `__budynki.trafienie(x, y)`): `siegeHit` dla celów — zniszczone → 2,
  uszkodzone → 1, kapitol trafiony → 1 (nie pada); klocki wg odległości od punktu (środek − ½ promienia klocka):
  < `HIT_RADIUS_KM` — 2, < `HIT_RADIUS_KM × HIT_DAMAGE_REACH` — 1; KOMPLEKS (płyta 720 × 516 m) i ZESPÓŁ
  (470 × 336 m) wg rzutu (`szkodaKlocka` w `uklad.js`): zniszczony, gdy krater sięga wewnętrznej połowy płyty
  (360 × 258 / 235 × 168 m wokół środka, gdzie stoją wieże — trafienie w środek zawsze niszczy), uszkodzony, gdy
  zasięg uszkodzeń sięga płyty, dalej — bez szkód. Punkt pod stojącą osłoną (także sam emiter):
  klocki bez szkód, cele tylko wg `siegeHit` (trafienie pochłonięte albo trafiony generator). Panel: stan obrony
  (`siegeStatus`). Klawisze: R — odbudowa wszystkiego, F — widok startowy, N — dzień / noc; ciągnięcie — przesuw,
  kółko — zoom.
- **Adres**: `?zestaw=neon|terra|mars|zlom` (zestaw brył; brakujący plik → plik `neon` i uwaga),
  `?styl=neon|ziemski|monument` (styl miasta), `?okno=`, `?pora=`, `?kat=`, `?panel=0`. Domyślne mapowanie frakcji
  na zestaw (`ZESTAW_FRAKCJI` w `uklad.js`): `terra_nova` → `terra`, `mars` → `mars`, `belt_union` / `pirates` →
  `zlom`, pozostałe → `neon`; styl miasta — `cityStyleFor` generatora (`CITY_STYLE_BY_FACTION`).
- **Hak**: `__budynki.setView({ pora, miejsce: 'srodek' | 'nabrzeze' | 'trafienia' | 'przeglad' | 'styk' | 'srodmiescie', zoom, cel })`
  (`przeglad` — kadr ~10 km, kilka dzielnic naraz; okno zabudowy na ten czas 5,6 km — `PRZEGLAD` w `miasto.js`),
  `serieTrafien()` (otwarty teren, pod osłoną — pochłonięte, 2 × emiter najbliższej osłony), `odbuduj()`,
  `stats().miasto` (układ, okno: instancje, trójkąty, siatki, lampy; cele, stany, obrona).
- **Zrzuty**: `node scripts/webgpu/budynki-zrzuty.mjs --miasto [--zestaw terra] [--styl monument]` →
  `.tmp/budynki-miasta/miasto-<zestaw>[-<styl>]/`: `dzien`, `noc` (środek), `nabrzeze`, `przeglad`, `styk`, `styk-noc` (z bliska: ulica między dwoma sąsiednimi kompleksami jednej dzielnicy — kładki),
  `srodmiescie` (kapitol z otoczeniem z bliska), `po-trafieniach-noc`,
  `po-trafieniach-dzien`; `raport.json` — instancje, rysunki i trójkąty na kadr, wyniki trafień. Przy 1600 × 1000 (kompleksy 14,6–28, zespoły 5,8–14,4 tys. tr.):
  okno w środku miasta `neon`: 102 instancje, 20 siatek z instancjami, 37 rysunków, 0,61–0,85 mln trójkątów
  (zależnie od zestawu; `ziemski` 0,60, `monument` 0,58); kadr `przeglad` (okno 5,6 km): 685 instancji, 51 rysunków,
  3,0–4,4 mln trójkątów (najwięcej `mars`).

Czego NIE ma: zgodności ulic i obrysu z mapą planety rysowaną w `planetGenCity.tsl.js` (krok 3b, po stronie sesji
planety — tu rekord przykładowy, bez rzeźby terenu i rzek); modeli gruzu (gruz = ściśnięta bryła); kraterów, dymu,
błysku i fali trafienia; dróg i jezdni na gruncie; LOD i miasta poza oknem (płaski grunt); odbić w morzu; zapisu stanu.

## Próba: wieże z kupionego generatora (`ccg`)

Wieże z kupionego generatora miasta do Blendera (Cyber City Generator; źródło ~0,9 mln trójkątów i shader
proceduralny na wieżę) wypieczone w Blenderze na lekkie bryły z teksturami — do porównania z naszymi klockami.
PRÓBA: osobny moduł `budynki-miasta/ccg.js`, parametr adresu; bez `ccg` wygląd miasta bez zmian.

- **Umowa `ccg-1`** (katalog `budynki-miasta/ccg/`): `ccg-wieza-NN.glb` (NN = 01…05; `01p` — prostsza bryła wieży
  01, tylko arkusz) — sama geometria (węzeł `bryla__korpus`, POSITION, NORMAL, TEXCOORD_0, bez materiału
  i COLOR_0; glTF +Y w górę, 1 j. = 1 m, początek = środek rzutu), 5–11 tys. trójkątów, rzut do ~104 × 75 m,
  wys. 165–293 m; tekstury 2048² `-albedo.jpg` (sRGB), `-emisja.jpg` (sRGB; liniowo × `emisjaSkala` z JSON — HDR),
  `-orm.jpg` (liniowo: R = AO, G = szorstkość); UV glTF (`flipY = false`); relief elewacji wypieczony promieniami
  z góry (52°) — dobry z kamery gry, nie z niskiego kąta.
- **Materiał** (`materialCcg`): ten sam rekord instancji i uniformy sceny co klocki; barwa = albedo × mix(1; AO; 0,7),
  szorstkość z ORM, słońce, cień i otoczenie jak klocki; za dnia odbicie nieba (wzór szyb `material.js`) ważone
  gładkością (szorstkość 0,22 → 0,45 gasi) i światło nieba na ścianach; emisja × `emisjaSkala` × zasilanie, za dnia
  × 0,25 (`EMISJA_DZIEN` — ekrany widać, nie dominują); stany 1 / 2 jak klocki (gaśnie ~55% komórek UV 48 × 48,
  osmalenie, gruz 10–20%, żar); bez mnożnika wysokości `k`. Próba: materiał na model (6 grafów); docelowo jeden
  materiał — tekstury wszystkich wież w `DataArrayTexture` / skompresowanej tablicy (warstwa = model, numer warstwy
  w rekordzie instancji) albo w atlasie.
- **Tryby**: `?miasto=1&ccg=1` — każdy `zespol` → siatka 4 × 3 wież (krok 117 × 112 m w układzie bloku), `?ccg=2` —
  także każdy `kompleks` → 6 × 4 (117 × 125 m); model 1…5, obrót 0 / 90 / 180 / 270° i ziarno z haszu położenia
  (`CCG` w `uklad.js`); trafienie — klocek `ccg` (`PROMIEN_RODZAJU.ccg` = 90: odległość środka − 45 m). Arkusz:
  `?arkusz=ccg` (01, 01p, 02…05 w rzędzie). Zrzuty: `budynki-zrzuty.mjs --miasto --ccg 1|2` (dokłada kadry `ccg`,
  `ccg-noc` — kwartał wież generatora najbliżej środka, z bliska; katalog `miasto-<zestaw>-ccg<n>`), `--arkusz ccg`.
- **Liczby** (1600 × 1000, zestaw `neon`):
| `ccg` | środek: instancje / rysunki / trójkąty / CPU `render()` | `przeglad`: instancje / rysunki / trójkąty / CPU |
  |---|---|---|
  | 0 | 102 / 37 / 0,60 mln / 1,7 ms | 685 / 51 / 2,95 mln / 1,4 ms |
  | 1 | 336 / 37 / 2,68 mln / 1,2 ms | 1291 / 49 / 8,42 mln / 1,5 ms |
  | 2 | 682 / 32 / 5,65 mln / 1,0 ms | 3392 / 42 / 26,4 mln / 1,3 ms |

  Tekstury: 2048² RGBA8 + mipmapy = 22,4 MB na mapę, 3 mapy × 5 wież = 320 MiB w mieście (arkusz z `01p` —
  384 MiB). 0 pipeline'ów kompilowanych w klatce, 0 błędów konsoli. Czas GPU niezmierzony (headless bez zapytań
  znaczników czasu w tej stronie).

## Budowle łączone z generatora (`lz`, umowa `ccg-2`)

Następca próby `ccg`: miasto z BUDOWLI ŁĄCZONYCH wypieczonych w Blenderze z kupionego generatora — kwartał
z podwórkiem, landmark, megabudynek, centrum — zamiast pojedynczych wież i dawnych klocków. Bez `?lz=1` miasto
bez zmian (`?ccg=` działa jak dotąd; razem z `?lz=1` — pominięte).

- **Umowa `ccg-2`** (katalog `budynki-miasta/lz/`, pliki dokłada sesja Blendera): `spis.json` = `{ umowa: 'ccg-2',
  modele: [{ nazwa, rodzaj, oczka: [nu, nv], rzut: [dl, gl], wysokosc, trojkaty }] }` — strona bierze listę modeli
  ze spisu (`lz.js`: `wczytajSpisLz`, `sprawdzSpisLz`). Pliki modelu i materiał jak `ccg-1` (`wczytajCcg`,
  `materialCcg` — katalog z prefiksu nazwy, `katalogModelu`), ale model ma własną płytę (chodnik, podwórko,
  krawężnik 0,5 m); X modelu = oś u siatki (250 m), Y = oś v (180 m), początek = środek rzutu płyty.
  Rodzaje: `kwartal`, `landmark` — 1 × 1 oczko (płyta 224 × 154); `megabudynek` — 2 × 1 (474 × 154) albo 2 × 2
  (474 × 334); `centrum` — 2 × 2.
- **Tekstury `lz` — KTX2 z kompresją blokową GPU.** Plik każdej mapy bierze się z JSON-a modelu:
  `tekstury.<albedo|emisja|orm> = { plik, bajty, format, rozmiar: [w, h], poziomy, bajtyGpu, psnr }` (bez wpisu —
  dawna konwencja `<nazwa>-<rodzaj>.jpg`; próba `ccg/` ma JPG i wpisy `{ plik, bajty }`). Kontener KTX 2.0,
  superkompresja zstd (każdy poziom osobno), pełny łańcuch mipmap do 1 × 1 w pliku, pierwszy wiersz danych = góra
  obrazu (ta sama orientacja co JPG z `flipY = false`). Albedo — `bc1-srgb` (`VK_FORMAT_BC1_RGB_SRGB_BLOCK`, 132;
  0,5 B na piksel), emisja — `bc7-srgb` (`VK_FORMAT_BC7_SRGB_BLOCK`, 146, same bloki trybu 6; 1 B na piksel), ORM —
  `bc5` (`VK_FORMAT_BC5_UNORM_BLOCK`, 141, liniowo: R = AO, G = szorstkość, kanału B nie ma — materiał go nie czyta;
  1 B na piksel). Emisja NIE w BC1: materiał mnoży ją × `emisjaSkala` (12), a końce 5:6:5 formatu BC1 gubią czerwień
  i błękit wartości 1–3 / 255 — słaba poświata pasów okien wychodziła nocą ciemniejsza i zielonkawa (pomiar na
  zrzutach: kadry nocne −1,3…−3,3% jasności); BC7 trzyma końce 8-bitowe i tego nie robi.
  Megabudynki i centra: 4096² + 4096² + ORM 2048²; kwartały i landmarki: 2048² + 2048² + ORM 1024².
  Czytnik `ktx2bc.js` (`teksturaZKtx2(bufor, { pominPoziomy })` → `CompressedTexture`; moduł czysty — bez DOM
  i renderera, działa w workerze i w Node; `ktx-parse` i `zstddec` z `three/addons/libs/`; formaty BC1 i BC7 sRGB /
  UNORM, BC4, BC5, superkompresja zstd albo brak, inne → błąd z nazwą pliku). `wczytajCcg` (`ccg.js`): `.ktx2` → `fetch`
  + czytnik, inne rozszerzenie → `TextureLoader`; próbnik ten sam (clamp, anizotropia 8, albedo i emisja sRGB, ORM
  `NoColorSpace`). `?teksturyPoziom=N` (całkowite 0–4, bez parametru 0; inne → ostrzeżenie i 0; w kodzie
  `ustawPoziomTeksturCcg(n)` przed wczytaniem) pomija N najwyższych poziomów KTX2 BEZ ich rozpakowania: 1 = połowa
  wymiaru i ćwierć pamięci (baza zostaje całymi blokami 4 × 4); JPG bez zmian; wartość i pamięć —
  `stats().tekstury` (`poziom`, `wsparcieBc`, `ccg` / `lz`: `{ modele, mb, skompresowane, zwykle, poziom }`; `mb` —
  prawdziwe bajty: KTX2 suma poziomów, JPG RGBA8 × 4/3). Urządzenie WebGPU musi mieć `texture-compression-bc`
  (strona sprawdza `renderer.hasFeature` po `renderer.init()`); bez niej wczytanie modelu z KTX2 kończy się błędem
  z nazwą pliku — bez zapasu na JPG. Konwerter jest poza gitem, w `.tmp/blender/miasto-ccg/`: `python tekstury_bc.py`
  (własny koder BC1 / BC5 / BC7 w numpy, kontener przez `ktx-parse`), potem `python zbierz_lz.py`; źródłem są JPG
  z wypieku w `out/lz` (jedyne oryginały — w katalogu strony ich nie ma). Do zrobienia przy wpięciu w grę: dane
  poziomów (`mipmaps[i].data`) zostają w pamięci JS po wysłaniu na kartę (tyle samo co na karcie) — zwalniać po
  wysłaniu, bajty do statystyk zapisać wcześniej.
- **Układ** (`uklad.js`, `opcje.lz = { modele }`; stałe `LZ`, funkcja `budowleLaczone`): przetworzenie gotowych
  pozycji na końcu `ukladMiasta` (bloki, dzielnice, aleje, nabrzeża i cele bez zmian). `kwartal` → kwartał
  (w śródmieściu 1,2% — landmark, nie obok innego); `zespol` 2 × 2 → centrum (przy kapitolu 60%, śródmieście 45%,
  mieszkaniowa 8%, obrzeża 3%) albo megabudynek 2 × 2 / dwa 2 × 1 jeden nad drugim / 2 × 1 + dwa kwartały / cztery
  kwartały; `kompleks` i `arkologia` (blok 3 × 3, wzór w układzie bloku) → (a) 2 × 2 w narożniku + 2 × 1 + trzy
  kwartały, (b) landmark w środku + osiem kwartałów, (c) dwa 2 × 1 + pięć kwartałów. Obrót = obrót bloku + 0 / π
  z haszu (bez lustra). Kwartały: model z haszu oczka, inny niż u sąsiadów w u i v. Duże budowle (megabudynek
  2 × 1 / 2 × 2, centrum): model z haszu oczka, inny niż u budowli tej samej kategorii stykającej się bokiem
  (dlatego każda kategoria ma co najmniej dwa modele). Brak modeli jakiegoś rodzaju /
  rozmiaru → jego oczka wypełniają kwartały; brak kwartałów → tryb wyłączony (`lzUwaga`, uwaga strony). Pozycja:
  `rodzaj: 'lz'`, `lz` (rodzaj modelu), `model`, `rzut`, `oczka`, `k: 1`; trafienie (`szkodaKlocka`) wg rzutu płyty
  jak kompleks; `liczby.lz` — budowle wg rodzaju i modelu.
- **Strona**: `?miasto=1&lz=1` (w panelu „miasto z budowli łączonych”) — partia na model, materiał `materialCcg`
  z `partia: true`; `stats().miasto.lz` — liczby, pamięć tekstur; kadry `setView({ miejsce: 'lz' | 'lz-mega' })`.
  Arkusz `?arkusz=lz` — modele ze spisu (kwartały po 5 w rzędzie, landmarki, megabudynki, centra osobno).
- **Zrzuty**: `node scripts/webgpu/budynki-zrzuty.mjs --miasto --lz 1` (kadry miasta + `lz`, `lz-noc`, `lz-mega`,
  `lz-mega-noc`; katalog `.tmp/budynki-miasta/miasto-<zestaw>[-<styl>]-lz`), `--arkusz lz` (dzień i noc).
- **Szkło za dnia** (wszystkie tryby `materialCcg`: `lz`, `ccg`, arkusze `lz` i `ccg`): jeden zestaw uniformów modułu
  `SZKLO_CCG` (`ccg.js`) — `f0` odbicia nieba, `maks` (sufit odbicia), `emisjaDzien` (moc świateł za dnia). Zestawy
  w `ZESTAWY_SZKLA_CCG`: `ciemne` 0,05 / 0,25 / 0,35 — DOMYŚLNY (decyzja użytkownika 2026-12-02: ciemne wieże jak
  w renderach Blendera, widać ekrany i okna); `jasne` 0,2 / 0,6 / 0,25 (stałe szyb klocków i `EMISJA_DZIEN`) — wygląd
  sprzed tej decyzji, elewacje szaroniebieskie od odbicia nieba. Strona: `?szklo=jasne` (`?szklo=ciemne` = domyślny);
  `?szkloF0=`, `?szkloMaks=` (0–1), `?emisjaDzien=` (0–2) nadpisują pojedyncze wartości wybranego zestawu. W biegu:
  `__budynki.szkloCcg({ f0, maks, emisjaDzien })`; bieżące — `stats().szkloCcg`, zestaw startowy —
  `stats().szkloCcgStart.zestaw`. Noc w obu zestawach jest identyczna.
- **Test**: `tests/budynkiMiastaUklad.test.mjs` (tabele wzorcowe 16 i 20 modeli w teście; spis z dysku — tylko kształt);
  `tests/budynkiMiastaTekstury.test.mjs` — każdy model spisu: trzy wpisy tekstur, pliki o rozmiarze `bajty`, KTX2
  zgodne z JSON-em (format, przestrzeń barw, wymiar, poziomy, `bajtyGpu`, ostatni poziom 1 × 1), pominięcie poziomu,
  uszkodzony plik → błąd.
- **Zestaw 2026-12-02** (`lz/`, 20 modeli, 121,5 MB na dysku z teksturami KTX2; z JPG było 79,8 MB): 12 kwartałów (`lz-kwartal-01…12`, 1,7–5,2 tys. trójkątów,
  wys. 229–404 m, tekstury 2048²), 2 landmarki (`lz-landmark-01 | 02`, 3,6 tys., 609 / 654 m), 4 megabudynki
  (`lz-mega-01…04`: 01 i 03 — 2 × 1, 02 i 04 — 2 × 2; 3,6–5,6 tys., 512–597 m, 4096²), 2 centra (`lz-centrum-01 | 02`,
  7,5 / 6,4 tys., 565 m, 4096²). Miasto `neon` (zrzuty 1600 × 1000): 2437 budowli — 2168 kwartałów, 12 landmarków,
  219 megabudynków, 38 centrów; okno środka ~0,77 mln trójkątów w 37–39 rysunkach, przegląd 4,07 mln; pipeline'y
  w klatce 0; gotowość strony 5,5 s (z JPG 6,4 s). Tekstury zestawu na GPU: 355 MB (KTX2: BC1 + BC7 + BC5; z JPG
  było 1824 MB), z `?teksturyPoziom=1` 89 MB. Porównanie zrzutów JPG ↔ KTX2: PSNR 39–50 dB, jasność kadrów bez zmian
  za dnia, nocą do −1,1%; bez najwyższego poziomu kadry zwykłe prawie bez różnicy, z bliska (4 px/m) wyraźnie
  mniej ostre. Pliki są większe niż JPG — mniejsze daje tylko niższa rozdzielczość (bez najwyższego poziomu ok.
  30 MB). Znane: w płaskich, bardzo ciemnych polach emisji koder BC7 gubi do 1 poziomu w kanale (nocą do ~6 / 255
  w jednym kanale na ciemnych ekranach) — do poprawy w `bcn.py` (blok jednobarwny z interpolacją końców).

## Pierzeja gięta (`lz`, rodzaj `pierzeja`, 2026-12-06)

Budynki GIĘTE po łuku (zabudowa łukami — strefy przy rondach, węzłach i placu miasta, każda strefa planszy kształtów;
algorytm `src/game/cityPlan/zabudowaLukow.js`, reguła `plan-miasta`; strona i panel — reguła `grunt-miasta`).

- **Element** = PROSTY szereg kamienic z kupionego generatora (`lz-pz-<L>-<klasa>`: L 24 / 32 / 44 / 60 / 80 m frontu
  kamienic, klasa `n` 4–8 pięter, `w` 8–14 z trzonem z ekranami, `h` pary smukłych wież 22–40 pięter, L 32 / 44 / 60),
  wypieczony bez płyty kwartału, z jednym cokołem sklepów pod całym szeregiem i bryłą pociętą pionowo co 4 m.
  Układ: X wzdłuż frontu, front = najmniejsze Y (−Y patrzy na ulicę), początek = środek rzutu na gruncie.
- **Umowa** (dodatek do `ccg-2`): wpis spisu `{ nazwa, rodzaj: 'pierzeja', oczka: [0, 0], rzut: [dl, gl], klasa: 'n' | 'w'
  | 'h', luk: { yF, xMin, xMax } }` — `yF` y frontu, `xMin…xMax` zasięg wzdłuż frontu (z cokołem); JSON modelu dodatkowo
  `luk: 1`, `ciecie`, `front`, `xMin`, `xMax`. `sprawdzSpisLz` przyjmuje element tylko z poprawnym `luk` i `klasa`;
  `kategorieLz` go pomija (kategorie siatki), katalog elementów daje `katalogPierzei` (`uklad.js`).
- **Pozycja** w układzie: `rodzaj: 'lz'`, `lz: 'pierzeja'`, `model`, `rzut`, `luk: { kappa, yF, xMin, xMax }` — (x, y, obrot)
  jak zwykła instancja (środek prostego rzutu, kierunek osi X), `kappa` — krzywizna gięcia [1/m] (> 0: środek łuku po
  stronie budynku). Obrót bez losowego π (front zawsze na ulicę).
- **Obraz**: `materialCcg(U, n, raport, tekstury, { partia: true, giecie: true })` — wygięcie w `positionNode` przed
  obrotem instancji (wzór `giecieBudynkow.js`, normalne obrócone o κ·x); partia giętego modelu ma rekord 12 liczb
  (`iBmC` = κ, yF, 0, 0), `miasto.modele.get(plik).material` zostaje materiałem PROSTEJ partii, wariant gięty —
  `materialGiety`. Zniszczenia wokselowe (`dema/miasto-lot/zniszczenia.js`) i dalekie miasto pomijają elementy gięte
  (szablon z prostej siatki — do zrobienia na wygiętej siatce pozycji).
- **Zestaw 2026-12-06**: 13 elementów, 200–1900 trójkątów, tekstury 1024² (ORM 512²), KTX2 13,2 MB na dysku, 30 MB na GPU.

## Modele

| Plik | Rodzaj | Uwagi |
|---|---|---|
| `bateria-01` | bateria planetarna (cel `bateria`, R = 260 m) | wieża z dwiema lufami (`ruch__wieza`, `ruch__kolyska`) |
| `oslona-01` | generator osłony (cel `oslona`, R = 340 m) | 41 451 tr., 2,6 MB, 26 lamp; kopuła, emiter (stos tarcz z cyjanowym rdzeniem, iglica 400 m), 6 ramion z 3 pierścieniami; neon A = światło pracy emitera |
| `baza-01` | baza wojskowa (cel `baza`, R = 550 m) | 32 795 tr., 2,4 MB, 32 lampy; mur z wieżami, plac, sztab, 6 koszar, lotnisko z hangarami, skład paliwa, bunkry, park pojazdów; przód (lotnisko) = +X, brama od −X |
| `kapitol-01` | kapitol (cel `kapitol`, R = 600 m) | 34 616 tr., 2,7 MB, 32 lampy; trzy tarasy, schody i plac od +X, wieża 625 m z latarnią pod miedzianą kopułą, 4 baszty |
| `wieza-01` … `-08` | wieżowiec stylu `neon` (megamiasto neutralne), wersja 2 | 1007–2578 tr., 88–218 kB, 1–3 lampy; osiem kompozycji brył: 01 wiązka skrzydeł, 02 bliźniak z mostami, 03 kręgosłup z modułami, 04 płyta z bramą, 05 plan Y, 06 megawieża z egzoszkieletem, 07 stos przesuniętych brył, 08 okrągła z pierścieniami; wys. 327–675 m z iglicą; ściany lite, okna w polach wyrównanych do komórek; szyld neonowy w 02, 05, 07 |
| `wieza-terra-01` … `-08` | wieżowiec stylu `terra` (Terra Nova: białe czyste miasta) | 1692–2998 tr., 122–195 kB, 2–3 lampy; wys. 309–595 m; obłe białe bryły, szkło w pasach, ogrody z drzewami, złote akcenty, chłodne białe okna: 01 igła z płatkami, 02 żagiel, 03 bliźnięta ze skośnymi szczytami, 04 kaskada tarasów, 05 pierścienie, 06 lotos, 07 atrium z ogrodami, 08 kielich z parkiem |
| `wieza-mars-01` … `-08` | wieżowiec stylu `mars` (czerwony cyberpunk) | 1675–3100 tr., 145–256 kB, 2–3 lampy; wys. 307–607 m; ciemna rdza i karmazyn, neon na krawędziach (czerwień, magenta), szyldy z bloków światła, dobudówki, anteny; okna pomarańczowe z zimnymi komórkami (`okna.barwa2`): 01 monolit ze szczeliną światła, 02 kapsułowiec, 03 megablok z kanionem, 04 iglica neonowa, 05 wieża-reaktor, 06 zrost pięciu wież, 07 wspornikowiec, 08 wieża nadawcza (kratownica) |
| `wieza-zlom-01` … `-08` | wieżowiec stylu `zlom` (złomiarze, asteroidy) | 1255–2828 tr., 94–158 kB, 1–3 lampy; wys. 196–379 m; budowle ze złomu: łaty z blachy, kratownice, żurawie, kominy z żarem, odciągi, skąpe bursztynowe światło: 01 kadłub na sztorc z dyszami u szczytu, 02 wieża kontenerowa, 03 silosy, 04 regał z budami, 05 huta, 06 maszt z wraków, 07 dźwig-miasto, 08 blaszak |
| `kompleks-01` … `-08` | osiedle wieżowców stylu `neon` (rodzaj `kompleks`) | 14,6–17,8 tys. tr., 1,2–1,5 MB, 3 lampy; wys. 349–552 m; płyta 720 × 516 m (3 × 3 oczka), 7–12 wież kształtu `wieza-NN` na wspólnym podium 16 m, skrzydła i mosty między wieżami, kładki-porty do sąsiadów (krótkie boki y = 0, długie x = ±180 m); podium z pasami okien i gzymsem, skrzydła z ogrodami na dachach, park ze ścieżkami i obeliskiem, lądowisko; układy: 01 dwa kwartały, 02 zygzak, 03 podkowa, 04 szeregi, 05 korona, 06 ość, 07 obwodnica, 08 amfiteatr |
| `kompleks-terra-01` … `-08` | osiedle wieżowców stylu `terra` (rodzaj `kompleks`) | 24,0–27,2 tys. tr., 1,5–2,0 MB, 3 lampy; wys. 302–466 m; płyta 720 × 516 m (3 × 3 oczka), 7–12 wież kształtu `wieza-terra-NN` na wspólnym podium 16 m, skrzydła i mosty między wieżami, kładki-porty do sąsiadów (krótkie boki y = 0, długie x = ±180 m); białe podium ze złotą linią, skrzydła z ogrodami i drzewami, park ze stawem i rotundą, aleja drzew na obrzeżu; układy: 01 podkowa, 02 szeregi, 03 zygzak, 04 korona, 05 ość, 06 amfiteatr, 07 dwa kwartały, 08 obwodnica |
| `kompleks-mars-01` … `-08` | osiedle wieżowców stylu `mars` (rodzaj `kompleks`) | 22,7–28,1 tys. tr., 1,9–2,4 MB, 3 lampy; wys. 314–468 m; płyta 720 × 516 m (3 × 3 oczka), 7–12 wież kształtu `wieza-mars-NN` na wspólnym podium 16 m, skrzydła i mosty między wieżami, kładki-porty do sąsiadów (krótkie boki y = 0, długie x = ±180 m); ciemne podium z neonem na krawędzi, skrzydła z szyldami i dobudówkami, plac targowy z pylonem szyldów, bilbordy; układy: 01 szeregi, 02 obwodnica, 03 dwa kwartały, 04 zygzak, 05 amfiteatr, 06 podkowa, 07 korona, 08 ość |
| `kompleks-zlom-01` … `-08` | osiedle wieżowców stylu `zlom` (rodzaj `kompleks`) | 18,2–25,1 tys. tr., 1,4–1,8 MB, 3 lampy; wys. 223–373 m; płyta 720 × 516 m (3 × 3 oczka), 7–12 wież kształtu `wieza-zlom-NN` na wspólnym podium 16 m, skrzydła i mosty między wieżami, kładki-porty do sąsiadów (krótkie boki y = 0, długie x = ±180 m); podium z łat z żółtym rantem, skrzydła z blach z kontenerami na dachach, złomowisko z leżącym kadłubem, warsztaty, żurawie, kominy; układy: 01 zygzak, 02 amfiteatr, 03 ość, 04 korona, 05 szeregi, 06 podkowa, 07 dwa kwartały, 08 obwodnica |
| `zespol-01` … `-08` | mały zespół wież stylu `neon` (rodzaj `zespol`) | 5,7–9,3 tys. tr., 0,5–0,7 MB, 3 lampy; wys. 365–482 m; płyta 470 × 336 m (2 × 2 oczka), 3–5 wież kształtu `wieza-NN` na wspólnym podium 16 m, skrzydła, kładki-porty w środkach boków; układy: 01 litera L, 02 piątka, 03 litera L, 04 piątka, 05 czworobok, 06 przekątna, 07 przekątna, 08 czworobok |
| `zespol-terra-01` … `-08` | mały zespół wież stylu `terra` (rodzaj `zespol`) | 9,3–12,1 tys. tr., 0,6–0,9 MB, 3 lampy; wys. 301–435 m; płyta 470 × 336 m (2 × 2 oczka), 3–5 wież kształtu `wieza-terra-NN` na wspólnym podium 16 m, skrzydła, kładki-porty w środkach boków; układy: 01 litera L, 02 piątka, 03 piątka, 04 czworobok, 05 przekątna, 06 czworobok, 07 litera L, 08 przekątna |
| `zespol-mars-01` … `-08` | mały zespół wież stylu `mars` (rodzaj `zespol`) | 8,6–14,4 tys. tr., 0,7–1,1 MB, 3 lampy; wys. 317–440 m; płyta 470 × 336 m (2 × 2 oczka), 3–5 wież kształtu `wieza-mars-NN` na wspólnym podium 16 m, skrzydła, kładki-porty w środkach boków; układy: 01 piątka, 02 przekątna, 03 litera L, 04 piątka, 05 czworobok, 06 litera L, 07 czworobok, 08 przekątna |
| `zespol-zlom-01` … `-08` | mały zespół wież stylu `zlom` (rodzaj `zespol`) | 8,2–11,5 tys. tr., 0,6–0,9 MB, 3 lampy; wys. 204–387 m; płyta 470 × 336 m (2 × 2 oczka), 3–5 wież kształtu `wieza-zlom-NN` na wspólnym podium 16 m, skrzydła, kładki-porty w środkach boków; układy: 01 piątka, 02 czworobok, 03 przekątna, 04 czworobok, 05 piątka, 06 litera L, 07 litera L, 08 przekątna |
| `arkologia-01` … `-08` | arkologia trójtarasowa (styl `neon`) | 1680–2624 tr., 141–211 kB, 4 lampy; rzut 380–510 m, wys. 213–343 m; listwa neonu (magenta / cyjan na przemian) na krawędzi każdego tarasu |
| `kwartal-01` … `-08` | kwartał niski (styl `neon`) | 854–2368 tr., 73–200 kB, 2–3 lampy; rzut 224 × 154 m, wys. do 61 m; szyld neonowy w odmianach 01, 04, 06 |
| `nabrzeze-01` … `-08` | nabrzeże portu (styl `neon`) | 2172–2923 tr., 173–240 kB, 3 lampy; płyta 140 × 300 m (początek = jej środek), woda i keje od +X (zakres X do 185 m), żurawie, magazyny, kontenery, w części statek |
| `arkologia-terra-01` … `-08` | arkologia stylu `terra` | 2566–3328 tr., 174–235 kB; białe tarasy o szklanych stokach, pierścienie ogrodów, korona: kopuła / iglica / lotos / park |
| `arkologia-mars-01` … `-08` | arkologia stylu `mars` | 1558–3638 tr., 134–300 kB; piramida korporacji: pochyłe pola okien, neon na żebrach, szyldy; korona: wieże / bilbord / anteny / kominy (`okna.udzial` 0,45) |
| `arkologia-zlom-01` … `-08` | arkologia stylu `zlom` | 2102–3024 tr., 140–238 kB; leżący kadłub z wręgami / kopiec z blach / hala rozbiórki / zbiorniki kuliste |
| `kwartal-terra-01` … `-08` | kwartał stylu `terra` | 972–2410 tr., 64–139 kB; osiedle-ogród: domy na łuku, rotundy, stawy, drzewa |
| `kwartal-mars-01` … `-08` | kwartał stylu `mars` | 1696–3422 tr., 147–295 kB; gęsta zabudowa na nieregularnej siatce, szyldy na dachach, mosty, ulica targowa |
| `kwartal-zlom-01` … `-08` | kwartał stylu `zlom` | 1616–2546 tr., 129–211 kB; osiedle z kontenerów wokół warsztatu, sterty złomu, żuraw |
| `nabrzeze-terra-01` … `-08` | nabrzeże stylu `terra` | 2194–2548 tr., 172–193 kB; czysty port: hale pod łupinami, białe żurawie, promy, latarnia |
| `nabrzeze-mars-01` … `-08` | nabrzeże stylu `mars` | 2873–3387 tr., 224–269 kB; port przemysłowy: miedziane zbiorniki, rury, wieża kontroli, szyldy |
| `nabrzeze-zlom-01` … `-08` | nabrzeże stylu `zlom` | 2265–2675 tr., 176–211 kB; stocznia złomowa: cięty kadłub na pochylni, suwnica, sterty blach, piec |
| `bateria-terra-01` | cel `bateria` stylu `terra` | 5036 tr., 0.3 MB, 12 lamp; WŁASNA bryła: działo szynowe pod białą kopułą, okrągła platforma z wałem zieleni, sześć kulistych zasobników (`ruch__wieza`, `ruch__kolyska`) |
| `bateria-mars-01` | cel `bateria` stylu `mars` | 12775 tr., 0.8 MB, 9 lamp; WŁASNA bryła: kolos — schodkowy bunkier z neonem na żebrach, cztery wieże przeciwlotnicze, niska wieża z trzema lufami (`ruch__wieza`, `ruch__kolyska`) |
| `bateria-zlom-01` | cel `bateria` stylu `zlom` | 3480 tr., 0.2 MB, 6 lamp; WŁASNA bryła: łatana wieża z pancernika na kopcu z blach, dwie różne lufy, żurawie, kominy (`ruch__wieza`, `ruch__kolyska`) |
| `oslona-terra-01` | cel `oslona` stylu `terra` | 8434 tr., 0.4 MB, 14 lamp; WŁASNA bryła: lotos pola — trzy białe płatki nad szklaną kopułą, świetlna kula w ognisku, dwa pierścienie |
| `oslona-mars-01` | cel `oslona` stylu `mars` | 10358 tr., 0.7 MB, 9 lamp; WŁASNA bryła: pylon z czterech pochyłych płyt wokół żarzącego rdzenia, piramida emitera, bunkier sterowni, cztery wieże mocy |
| `oslona-zlom-01` | cel `oslona` stylu `zlom` | 6152 tr., 0.4 MB, 12 lamp; WŁASNA bryła: reaktor ze złomu — kadłub na sztorc z czterema dyszami świecącymi na zielono, pierścień na kratowych wieżach |
| `baza-terra-01` | cel `baza` stylu `terra` | 10440 tr., 0.6 MB, 13 lamp; WŁASNA bryła: garnizon-kampus — mur o obłych narożach, koszary na łuku wokół owalnego placu, sztab pod kopułą, hale pod łupinami |
| `baza-mars-01` | cel `baza` stylu `mars` | 11718 tr., 0.9 MB, 20 lamp; WŁASNA bryła: forteca-blok — pochyły mur z wieżami, megabloki koszar, piramida dowodzenia, schrony hangarowe, pole silosów |
| `baza-zlom-01` | cel `baza` stylu `zlom` | 12142 tr., 1.0 MB, 19 lamp; WŁASNA bryła: obóz — mur z kontenerów i blach, kratowe wieże strażnicze, korweta jako sztab, szopy łukowe, baraki z kontenerów |
| `kapitol-terra-01` | cel `kapitol` stylu `terra` | 37076 tr., 2.8 MB, 32 lamp; pałac `kapitol-01` w bieli ze złotymi kopułami + ogrody i aleje drzew |
| `kapitol-mars-01` | cel `kapitol` stylu `mars` | 15391 tr., 1.2 MB, 17 lamp; WŁASNA bryła: cytadela korporacji (dwustopniowa piramida z polami okien, monolit ze szczeliną światła, aleja pylonów z szyldami) |
| `kapitol-zlom-01` | cel `kapitol` stylu `zlom` | 10887 tr., 0.8 MB, 16 lamp; WŁASNA bryła: pałac przy wraku (leżący kadłub jako nawa z wejściem przez wręgi dziobu, wieża z kadłuba na sztorc, kopce z blach, targ z kontenerów) |
| `proba` | sprawdzian toru eksportu | wszystkie materiały i rodzaje świateł na jednej prostej bryle |
