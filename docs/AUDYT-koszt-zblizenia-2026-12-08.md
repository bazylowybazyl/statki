# Koszt zbliżenia kamery — gra i demo `statki-3d` (2026-12-08 / 09)

Zgłoszenie użytkownika: „w grze też zauważyłem spadki przy zbliżeniu kamery” (5120 × 1440, Ultra, 240 Hz — budżet klatki 4,2 ms).
Rozpoznanie (agent pomiarowy, 2026-12-08): winna karta, nie procesor; z bliska koszt to cieniowanie pikseli kadłuba przy
gęstej geometrii (trójkąty ~2 px przy MSAA 4 i skali 1,25), a worker budował pełną geometrię i skóry także okrętom poza
kadrem. Decyzja użytkownika: zmiany bez straty na obrazie — od razu; zmiany obrazu — jako przełączane warianty w opcjach
grafiki, domyślnie bez zmian, do oceny na żywo.

Narzędzie pomiaru: `.tmp/koszt-zblizenia/zbl.mjs` (tryb gracza — render w workerze, 5120 × 1440, Ultra, flota 10 okrętów
przypięta w miejscu, kamera przypięta; GPU z sondy `scripts/webgpu/sondaGpuWorkera.mjs`, każda klatka ze znacznikami —
liczby GPU są przez to wyższe niż w zwykłej grze, porównywać tylko A z B). Plany: `przejscie` (skok zoomu 0,07 → 3,2:
klatki, kolejka skór, pamięć), `rozbicie` (A/B wariantu w JEDNYM przebiegu, na zmianę A, B, B, A), `dyn` (rozdzielczość
dynamiczna), `zrzutyAB` (kadry A/B). Seria ze strażnikiem ciszy: `.tmp/koszt-zblizenia/seria.sh` + listy
`lista-3.txt`, `lista-4.txt`, `lista-5.txt`. Wyniki: `.tmp/koszt-zblizenia/raport-*.json`, `log-*.txt`, kadry `ab-zr3-*.png`,
`kadr-dyn3-*.png`, demo — `.tmp/koszt-zblizenia/demo/e1/`.

Uwaga o warunkach: 2026-12-08 wieczorem karta była zajęta przez długą serię innej sesji (100% GPU, pojedyncze klatki
13–21 s, raz „Device Lost”) — te przebiegi odrzucone. Liczby niżej z 2026-12-09 rano, karta cicha (6–8% przed startem).

## Wyniki

### A. Kadr modeli w workerze (WDROŻONE — bez zmiany obrazu)

Worker podawał `syncShipModels3D({ inView: null })`, więc każdy okręt z listy dostawał poziom szczegółów wg samego zoomu
— przy zbliżeniu pełną geometrię i budowaną skórę FFD także poza kadrem. Teraz test kadru z migawki (`shipModelInView`,
`src/render/drawBox.js`; pudło rysowania strony `fillHexCullInfo` — z pochyleniem i obrotem kadru; zapas = promień encji,
najmniej 300 j., + 96 px + 15% kadru; okręt z poprzedniej klatki wypada dopiero za +35% kadru). A/B: `?statkiKadr=0`.

Przejście zoom 0,07 → 3,2 na Bellatorze (cel `tnPancernik`), dwie pary przebiegów na zmianę (dawne, nowe, dawne, nowe):

| miara | dawne (`statkiKadr=0`) | nowe |
|---|---|---|
| okręty na pełnej geometrii po przejściu | 10 / 10 | 3 / 3 |
| skóry gotowe po | 4,22 / 3,30 s | 1,64 / 1,43 s |
| pamięć skór zbudowanych (`shipModels3DStats().skinMB`) | 342 / 342 MB (14 skór) | 157 / 157 MB (12) |
| bufory karty (żywe, sonda) | 309 / 309 MB | 124 / 124 MB |
| najdłuższa klatka workera w przejściu | 233 / 162 ms | 156 / 107 ms |
| klatki workera > 100 ms | 4 / 2 | 1 / 1 |

GPU w kadrze (wszystkie skóry już zbudowane; A/B przełączany w jednym przebiegu, 2 rundy, mediana ms): Bellator
z 0,5: 6,06 → 5,89 (−3%), z 1,6: 6,75 → 6,37 (−6%), z 3,2: 11,46 → 10,96 (−4%); Atlas z 0,5: 4,69 → 4,60 (−2%),
z 1,6: 7,58 → 6,77 (−11%, rozrzut A 6,9 / 8,3), z 3,2: 17,40 → 16,94 (−3%). Trójkąty kadłubów na klatkę przy 3,2:
2,78 mln → 0,64 mln (Bellator), 67 tys. (Atlas). Pipeline'y synchroniczne w trybie gracza (`statki3d-gra.mjs --query
renderWorker=1 --gleboko 1 --kadry tnPancernik@3.2,gracz@3.2,gracz@0.5,flota`): 0 na stronie i w workerze, bez błędów.

### B. Pełna geometria dopiero z bardzo bliska (WARIANT — opcja „Próba: pełna bryła okrętu z bliska”)

Dziś przy geometrii „Wysokiej” pełny plik (`_pelny`) wchodzi od 450 px długości okrętu (px CSS). Wariant `shipFullPx:
'late'`: pełna geometria od 1875 px BUFORA (≈ 1500 px CSS przy skali 125%; próg w px bufora, więc przy niższej skali —
także z rozdzielczością dynamiczną — wchodzi później), niżej plik LOD0, histereza jak poziomów. Bellator (620 j.) dostaje
pełną geometrię dopiero od zoomu ~2,4; flagowiec (1550 j.) od ~1; Atlas — bez zmian (jego LOD0 to ten sam plik).

| zoom | Bellator w kadrze (cel `tnPancernik`) | Atlas w kadrze (cel `gracz`) |
|---|---|---|
| 0,5 | 6,12 → 5,26 ms (−14%) | 4,58 → 3,73 ms (−19%, rozrzut B 4,02 / 3,43; zysk z innych okrętów w kadrze) |
| 1,6 | 6,48 → 5,71 ms (−12%) | 8,42 → 8,32 ms (−1%) |
| 3,2 | 11,48 → 11,33 ms (−1%) — Bellator dalej na pełnej | nierozstrzygnięte (jedna próbka A) |

Kadr (`ab-zr3-pelnaPozno-*`, wycinek `ab-pelnaPozno-bellator-z1.6-wycinek.png`): przy 1,6 widać uproszczenie LOD0 —
okrągłe włazy jako ośmiokąty, grubsze linie płyt, mniej drobnych listew; 1,8% pikseli kadru różni się o > 8/255.
Pomiar B szedł po przebiegu kadru A w tym samym oknie przeglądarki z włączonymi modelami wszystkich okrętów (błąd w
przełączniku narzędzia) — różnica A / B wariantu jest prawdziwa, wartości bezwzględne o ~3–6% wyższe niż przy kadrze.

### C. Rozdzielczość dynamiczna w workerze przy 5120 × 1440 / 240 Hz (WARIANT — wartość „240 FPS (próba)”)

Rozdzielczość dynamiczna działa w workerze (próbki GPU z RET, nowy stopień rekordem obrazu). Ultra: skala 1,25, drabina
1,25 → 1 → 0,85 → 0,75 (najwyżej 3 stopnie). Zbliżenie 3,2, 20 s od włączenia (`kadr-dyn3-*`):

| cel | Bellator: zmiany skali [s → skala] | Bellator na końcu | Atlas: zmiany | Atlas na końcu |
|---|---|---|---|---|
| 120 FPS (opcja dziś) | 3,7 → 1; 5,6 → 0,85; 7,1 → 0,75 | 0,75, GPU 5,96 ms (~165 kl/s) | 6,5 → 1; 11,1 → 0,85; 15,7 → 0,75 | 0,75, GPU 6,87 ms (~145 kl/s) |
| 240 FPS (próba) | 1,3 → 1; 4,2 → 0,85; 7,1 → 0,75 | 0,75, GPU 5,99 ms | 10,1 → 1; 14,2 → 0,85; 16,1 → 0,75 | 0,75, GPU 8,64 ms |
| stała 1,25 | — | GPU 10,95 ms (~90 kl/s) | — | 16,59 ms (~60 kl/s) |
| stała 1,0 | — | GPU 8,25 ms (~120 kl/s) | — | 12,38 ms (~80 kl/s) |

Bez pompowania: tylko kroki w dół, przewidywanie kroku w górę (× (s↑/s)²) zawyżone. Przy 3,2 oba cele kończą na dnie
drabiny (0,75) — budżet 4,2 ms jest poza zasięgiem nawet tam (Bellator przy ¼ pikseli wczoraj ~3 ms, czyli skala ~0,6).
Głębsza drabina dla 240 nie została dodana: zysk 1–1,5 ms przy obrazie wyraźnie miększym. Kadry 1,25 / 1,0 / 0,75:
`kadr-dyn3-<cel>-skala1.25.png`, `-skala1.png`, `-dyn120.png`.

### D. Tańszy cień własny z bliska (WARIANT — opcja „Próba: cień własny okrętu z bliska”)

`hullSelfShadowNode` (`shipLight3D.tsl.js`) — 20 próbek promienia po mapie wysokości. Wariant `selfShadow: 'cheap'`:
8 próbek (`HULL_SELF_SHADOW.cheapSteps`) na okręcie dłuższym niż 1000 px bufora. Jeden graf i pipeline: uniform per
obiekt wybiera JEDNĄ z dwóch pętli o stałej długości gałęzią przed pętlą, domyślna ścieżka to dawna pętla bez zmian (nic
nowego do rozgrzewki). Pierwsza wersja (pętla 20 kroków z gałęzią „krok < liczba próbek obiektu” w każdym kroku) dokładała
~0,7 ms do DOMYŚLNEGO obrazu przy 3,2 — odrzucona.

| | Bellator z 1,6 | Bellator z 3,2 | Atlas z 1,6 | Atlas z 3,2 |
|---|---|---|---|---|
| cień własny wyłączony (całkowity koszt cienia) | −0,79 ms (−17%) | −1,15 ms (−11%) | −0,36 ms (−6%) | −2,40 ms (−15%) |
| tańszy (8 próbek) | 4,81 → 4,57 (−5%) | 10,01 → 9,48 (−5%) | 6,48 → 6,24 (−4%) | 15,30 → 14,54 (−5%) |

Kadr (`ab-zr3-cienTani-*`, wycinek `ab-cienTani-atlas-z3.2-wycinek.png`): różnica ledwo widoczna — krawędzie cieni nadbudówek
na pokładzie mniej dokładne; największe różnice pikseli w kadrach to migające lampy nawigacyjne (inna chwila zrzutu).

### Atlas: poziom pośredni (bez wdrażania)

Atlas nie ma lżejszego poziomu z bliska: LOD0 to plik pełny (61,5 tys. trójkątów), LOD1 z brył (~32 tys.). Z bliska kadłub
to ~12,7 z 14,3 ms GPU (pomiar 12-08: bez kadłuba 1,6 ms), wymuszony LOD1 −42%. U Bellatora pełny → LOD0 (239 → 72 tys.
trójkątów, odchudzanie) dało −20%, LOD0 → LOD1 (72 → 20 tys., bryły) −54%: koszt spada głównie z mniejszą liczbą
nakładających się drobnych części (nakrywanie pikseli, quady 2 × 2 na krawędziach), mniej z samą liczbą trójkątów.
Szacunek dla Atlasa: poziom pośredni ~35–40 tys. trójkątów z zachowanym detalem pokładu ≈ 15–25% kosztu kadłuba z bliska
(~2–3 ms przy 3,2 w 6400 × 1800). Droga: w Blenderze (sesja modelu Atlasa, `.tmp/blender/atlas/`) poziom `-lod0` z brył
głównych mas + płyty pokładu jako proste pudła (wzór `gra/lod_bryly.py` Reavera) i wpis `zrodlaLod: { 0: … }` (narzędzie
`scripts/statki-glb-gry.mjs` dziś bierze z brył tylko LOD1 / LOD2 — trzeba dopisać poziom 0); samo zmniejszenie budżetu
LOD0 w tabeli `MODELE` (odchudzanie pełnego modelu z tysięcy płyt) grozi rozsypaniem jak u Reavera.

### E. Demo `dema/statki-3d` — kolejność rysowania warstw (WDROŻONE — bez zmiany obrazu)

Zasłonięte wnętrze (szkielet, systemy, rdzeń) było cieniowane, zanim pancerz je przykrył (~6 ms w zbliżeniu po taranie).
Teraz wnętrze ma `renderOrder` 1 (`KOLEJNOSC_WNETRZA` w `obraz/okret.js`; siatki warstw, kopie wraków, odłamki, bryły,
obraz bryły w `bryla.js`) — pancerz, detal i emisja rysują się pierwsze i ich głębia odrzuca wnętrze. Reszta sceny
(bryły złomu, płyty i arkusze sterty, ruda — 0; pył i iskry — przezroczyste) bez zmian. Wstępnego passu głębi nie
robiłem: materiały mają `discard` (żywe zniszczenia), więc pass główny musiałby dostać test głębi „równa” bez `discard` —
większa zmiana; sama kolejność dała większość zysku. Hak strony: `__statki3d.fizyka.kolejnosc('dawna' | 'warstwy')`.

Scenariusz `o1=pancernik&o2=frachtowiec-m&fizykaZiarno=7`, taran 800 j/s, 1,5 s po taranie (90 kroków), widok
`{ kat: 40, obrot: 30, cel: [0, 0, 20], zoom: 6 }`, 5120 × 1440, `gpuCzas(40)`, cztery pary na zmianę
(`.tmp/koszt-zblizenia/demo/etapy-e.json`):

| kolejność | ms na rysunek sceny |
|---|---|
| dawna | 17,85 / 17,22 / 18,30 / 17,98 (śr. 17,84) |
| warstwy (nowa) | 14,06 / 14,08 / 13,82 / 14,07 (śr. 14,01, −21%) |

Kadr: zrzut „dawna” przed i po „warstwy” identyczny bit w bit (scena zatrzymana); „warstwy” różni się od „dawna” w 213 px
(0,003% kadru, najwyżej 40/255) — cienkie linie na dwóch krawędziach, gdzie ściana wnętrza i powłoki leżą na tej samej
głębokości (`demo/e1/roznica-kadru.png`). Kod wyjścia 1 harnessu — znane 3 pipeline'y bloomu (nie błąd strony).

### Baza wyżej niż 12-08

Bellator przy 3,2 dziś ~10,0 ms (12-08: 8,0), Atlas ~15,3–17,5 (12-08: 14,3–15,9) przy tym samym narzędziu. Wnętrze ran
(`woundInterior` innej sesji) wyłączone w biegu: ±0 (10,37 → 10,39 ms; Atlas w rozrzucie). Pierwsza wersja wariantu D
dokładała ~0,7 ms — naprawione (koszt cienia własnego znów 1,15 ms jak 12-08: 1,23). Reszta różnicy — zmiany innych sesji
od 12-08 albo warunki przebiegu; nie rozstrzygnięte.

### Dopisek 2026-12-09: czas CPU workera (HEAD kontra drzewo robocze) i +2 ms GPU od 08.12

Narzędzie `.tmp/koszt-zblizenia/zbl-root.mjs` (`--root <eksport>`, `--sonda 0|1`; czasy klatek workera p50 / p95 / maks.
i klatki na sekundę), eksport HEAD `.tmp/head-wnetrze` (8c6c2127), kolejka `.tmp/koszt-zblizenia/lista-h.txt`, Bellator,
klatki workera na sekundę i mediana `renderSingle` (CPU) w oknach 5 s, dwie rundy na przebieg:

| | zoom 3,2: kl/s workera | zoom 3,2: `renderSingle` p50 | zoom 0,2 (flota, CPU): kl/s | zoom 0,2: `renderSingle` p50 |
|---|---|---|---|---|
| HEAD, bez sondy (2 przebiegi) | 105 / 110 / 132 / 93 | 8,4 / 8,2 / 1,5 / 9,3 ms | 299 / 316 / 316 / 334 | 2,5 / 2,5 / 1,9 / 1,8 ms |
| drzewo robocze, bez sondy | 108 / 94 / 132 / 100 | 7,9 / 8,6 / 7,2 / 8,9 ms | 278 / 305 / 330 / 351 | 2,6 / 2,6 / 1,8 / 1,7 ms |
| kadr modeli A/B w jednym przebiegu (wył. → wł.) | 111 / 108 → 120 / 118 (+8%) | 7,9 / 7,9 → 7,3 / 7,1 ms | 343 / 350 → 350 / 355 (+1%) | 1,79 / 1,75 → 1,74 / 1,72 ms |

Bez sondy oba drzewa mają ten sam `renderSingle` (~8 ms przy 3,2) i te same klatki na sekundę w rozrzucie; przy karcie
jako wąskim gardle worker czeka na kartę w wywołaniach WebGPU w `renderSingle` (zapis do kolejki, ustawienie pipeline'u)
albo — w części okien, także w HEAD (1,5 ms) — poza nim, przy tym samym okresie klatki. Kadr modeli tego nie pogarsza:
w A/B tego samego przebiegu daje +8% klatek przy 3,2 i niższy `renderSingle`. Wolniejszego rysowania ani nowego czekania
w ścieżce klatki nie ma — poprawka niepotrzebna.

+2 ms GPU: stan `daeca134` (ostatni commit przed moim pomiarem 08.12 o 20:57 → 21:04) kontra HEAD, sonda włączona,
Bellator przy 3,2: 7,88 / 7,97 / (9,11) ms kontra 9,71 / 10,11 / (9,04) ms (trzecia para — skóry niegotowe w obu, 2,49 mln
trójkątów zamiast 2,93 mln, nierozstrzygnięta); Atlas bez różnicy w rozrzucie (14,3–16,2 ms). Na pierwszym rodzicu między
punktami są tylko: scalenie warpa „kilwater” etap A `1f40a409`, narzędzia `75538f6d` i jeden wiersz `ksztalt.js`
(`8c6c2127`) — koszt przyszedł ze scaleniem `1f40a409`. Siedzi w passie `ortho` (7,07–7,09 → 8,1–9,0 ms), nie w passie
kilwatera (w zwykłym locie go nie ma), masce słońca ani poście. Z kodu nie widać nic, co byłoby włączone w zwykłym locie
(pass kilwatera i siatki tafli gated `setKilwaterLayerActive` / `visible` poza fazą DRIFT; `ORTHO_PASS_LAYERS` zyskał
warstwy 13 i 14) — do sprawdzenia przez sesję warpa (np. A/B `?warp=stary`).
