# Światło i geometria ringu Terra Novy „jak w dużych silnikach” — plan etapów (2026-12-22)

Zamówienie użytkownika 2026-12-22: „okej rozwiazmy te problemy, z tej tabelki damy rade to robic tak jak zaawansowane
silniki? dorabiamy global illumination i system wzorowany nanite?”. Tabela: światło liczone osobno w każdym materiale,
lampy i wybuchy nie oświetlają ringu, uproszczone cienie, brak przyciemnienia zakamarków i światła odbitego, brak łączenia
klatek, listy widocznych obiektów układane na procesorze.

## Co wykorzystujemy

Miasto to JEDEN plan 36 864 × 18 432 m powtarzany po obwodzie, z mapą wysokości dachów (`miasto-21.bin`, kanał A) i nocnym
rzutem świateł (kanał B). Wszystko, co zależy tylko od planu (lampy, zasłonięcie nieba, barwa odbicia), liczy się RAZ
i działa na całym ringu. Unreal nie może tego założyć, my tak — dlatego te same efekty wychodzą taniej.

## Etapy

| Etap | Co | Odpowiednik | Koszt w klatce |
|---|---|---|---|
| 1 | Wspólny moduł światła ringu, latarnie z listą na komórkę planu, światła walki z `Core3D.fx.grid` | MegaLights | odczyt komórki na piksel, procesor 0 |
| 2 | Zasłonięcie nieba i światło odbite: sondy w układzie planu wokół oka, promienie po mapie wysokości (compute), odbicie Słońca i lamp z planu | Lumen | compute w porcjach |
| 3 | Cienie: blisko mapa cienia Słońca z kaskadami (okręty też rzucają cień na miasto), daleko mapa wysokości; zakamarki w poście (GTAO) | Virtual Shadow Maps | mapa bliska odświeżana przy ruchu |
| 4 | Łączenie klatek: wektory ruchu z siatek ringu i okrętów, TRAA, potem mniejsza rozdzielczość liczenia | TSR | 1 pass |
| 5 | Wybór widocznych obiektów na karcie: odsiew kadrem i piramidą głębi, rysunki pośrednie na poziom szczegółowości | HZB | compute, zdejmuje przebudowę list z procesora |
| 6 | Modele dzielone na grupy ~128 trójkątów z ciągłym wyborem szczegółu (doki, wieże, przęsła z Blendera) | Nanite | compute, na wynikach etapu 5 |

KOLEJNOŚĆ PRAC: 1 → 2 → 5 → 6, potem 3 i 4. Użytkownik 2026-12-22: „po ringu odpowiednik nanite chyba”. Numery etapów
zostają. Etap 6 potrzebuje odsiewu z etapu 5, więc idą razem jako jeden blok. Etapy 3 i 4 potrzebują tylko wspólnego światła
z etapu 1, a cienie skorzystają z odsiewu. Każdy etap ma przełącznik w F2 do decyzji użytkownika i pomiar czasu karty na
zmianę w jednym uruchomieniu.

## Czego nie robimy

- Kopii Nanite 1:1: WebGPU nie ma 64-bitowych operacji atomowych na teksturze ani mesh shaderów, więc rasteryzacji
  programowej drobnych trójkątów nie ma. Grupy trójkątów rysuje zwykły `drawIndexedIndirect`.
- Sprzętowego ray tracingu: promienie idą po mapie wysokości planu, nie po trójkątach.

## Etap 1 — ustalenia

- Siatka świateł walki dzieli płaszczyznę XY na słupy, a zasięg sprawdza w 3D (`LightGrid.loop`), więc działa też na
  zakrzywionym ringu. Prostokąt siatki obejmuje ±16 km od okrętu gracza (`FX_GRA_SWIATLA_HALF`).
- Latarnie nie idą do tej siatki: jest ich kilkadziesiąt tysięcy na okres planu. Mają własne listy w układzie planu.
- Błąd osi w `materialMetropolii.js`: oś Y działki to w planie (sin, −cos), a odczyt mapy wysokości brał (−sin, cos), czyli
  punkt odbity względem osi domu. Domów skośnych jest 192 790 z 199 628.

## Etapy 5 i 6 — odpowiednik Nanite, zaraz po świetle ringu

Stan na 2026-12-22 (`assets/porty-c.glb`, `assets/terra-nova/orbita-21.glb`): `R01-Arc` to jedna siatka 521 tys. trójkątów,
`R01` 238 tys., `R01-Tunel` 72 tys. Zespoły ringu mają 5–30 tys. trójkątów, najlepszy model domu 1728. Listy miasta układa
procesor: 4–6 ms na przebudowę, w porcjach. Rysunki pośrednie są już w grze (`worldSkinBatch.js`, `woksele/obraz.js`).

1. POMIAR: ile trójkątów i pikseli liczy się na darmo w `ALEJA`, `CENTRUM`, `DZIELNICA` i w doku R01. Od wyniku zależy,
   czy zaczynamy od miasta, czy od stoczni.
2. ODSIEW NA KARCIE (etap 5): kadr i piramida głębi z poprzedniej klatki, rysunek pośredni na poziom szczegółowości.
   Progi z `lodDomow21.js` i przenikanie zostają, znika układanie list na procesorze.
3. GRUPY TRÓJKĄTÓW (etap 6): narzędzie w Node tnie modele na grupy ok. 128 trójkątów i liczy uproszczenia ze wspólnymi
   brzegami. Pierwszy kandydat to `R01-Arc`, potem `R01`, wieże i przęsła.
4. GĘSTSZE MODELE z Blendera dopiero po 3. Sam podział nie dodaje szczegółu, pozwala go tylko dodać bez kosztu z daleka.

WYNIK POMIARU (2026-12-23, `nanite-rozpoznanie/pomiar.md`): ograniczają piksele, nie trójkąty. Użytkownik wybrał start od stoczni, przebieg głębi doku R01 jest
zrobiony (D01 1,90 → 0,94 ms). Odsiew do kadru dałby ok. 0,2 ms w mieście, grupy trójkątów przy dzisiejszych modelach prawie nic. Dalsza kolejność czeka na decyzję.

Ryzyko: drobne trójkąty z daleka migoczą bez łączenia klatek (etap 4), więc próg grupy trzymamy powyżej ok. 1 piksela
błędu i oceniamy w ruchu. Zniszczenia wymagają zgodności z `montazTN.js` (część = zakres indeksów): grupa należy do
jednej części. Moduł nie zakłada planu ringu, żeby przyjął też miasta na planecie i okręty.

## Powierzchnia planety — po ringu

Użytkownik 2026-12-22: „nie zapomnij o planecie - na powierzchni tez sie bedzie dzialo - moze potem”. Kolejność poniżej
to propozycja, termin do jego decyzji. Kierunek rozgrywki na powierzchni (ostrzał, desant, RTS) opisał wcześniej.

Stan na 2026-12-22: scena planety (`dema/planeta-seamless/`, `src/gra/planeta21/`, `src/3d/ziemiaLot/`) ma cień gór
(`cienGor`) i przyciemnienie nieba z wysokości grzbietów (`pasma.js`). Siatki świateł walki `Core3D.fx.grid` nie czyta,
więc wybuchy i strzały nie oświetlają gruntu, lasu ani miasta. Światła odbitego nie ma.

1. ŚWIATŁA WALKI na gruncie, roślinach i budynkach. `walka(N, rel)` z `swiatloRingu.js` nie zależy od planu ringu. Trzeba
   ją wydzielić do wspólnego modułu i dać materiałom planety. Najmniejszy krok, od razu widoczny przy ostrzale.
2. MIASTA. Miasto stoi, więc niebo i noc można wypiec jak na ringu, osobno dla każdego planu miasta. Kernele biorą dziś
   wymiary i zawijanie planu ringu na stałe, więc to ma być parametr. Zburzony budynek wymaga przeliczenia kawałka
   wokół siebie (okno odbić już liczy się porcjami kolumn).
3. TEREN. Powierzchnia jest za duża na jeden wypiek. Potrzebne jest okno wokół oka: widoczność nieba w dolinach i odbicie
   od stoków z tej samej mapy wysokości, z której korzysta `cienGor`.
4. ETAPY 3–6 piszemy od początku także dla planety. Kaskady cieni, GTAO, łączenie klatek, odsiew na karcie i grupy
   trójkątów należą do Core3D i nie mogą zakładać planu ringu.
