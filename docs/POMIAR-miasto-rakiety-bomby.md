# Pomiar: rakiety i bomby nad miastem (demo lotu Bellatorem)

Strona `dema/miasto-razem.html`, moduły `dema/miasto-lot/rakietyIBomby.js` (rakiety, bomba atomowa, bomba plazmowa;
reguła `grunt-miasta`). Sprzęt: RTX 5080. Harness `scripts/webgpu/miasto-zniszczenia.mjs` (Chrome bez okna, własny Vite
na 5611), `--query gpuCzas=1` (znaczniki czasu GPU: `stats().gpu`, pierścień 120 odczytów), kadr Centrum, zoom lotu
1,11 px/m przy 1440 px wysokości, bomba w punkt 1150 m na północ i 700 m na wschód od okrętu.

## 2026-12-06 — 5120 × 1440 (miasto przed poziomami zabudowy i wypełnieniami)

- Przed zrzutem: odstęp klatek p50 5,4–5,8 ms, GPU 5,1–5,25 ms. Bez światła wybuchu w scenie (`?swiatloBomb=0`):
  4,94 ms — stały koszt jednego PointLight w materiałach miasta ~0,15–0,3 ms.
- Salwa rakiet (54 rakiety): odstęp p50 5,8 / p95 7,6 ms, GPU 5,15 / 5,5 ms.
- Bomba atomowa w trakcie i po fali: odstęp p50 12,3 / p95 15,8 ms, GPU do ~12 ms (51 budynków w solverze, 169 tys.
  węzłów, do 1290 kłębów naraz). Bomba plazmowa: p50 9,6 / p95 13,2 ms, GPU do ~11 ms (35 budynków, 111 tys. węzłów).
- Budowy NodeBuildera w klatce 0, sfery obejmujące > 1 ms 0, pipeline'y w klatce 0 (`--slad 1`). Najdłuższe ciągi pracy
  CPU (profil bez artefaktu startu profilera) 40–93 ms w chwili zapłonu salwy / wybuchu — render sceny i cienia przy
  pierwszych rysunkach nowych obiektów; fala 12 ms w najgorszej klatce przy budżecie pobudek 24 tys. węzłów na klatkę.

## 2026-12-07 — 5120 × 1440, A/B kosztu po wybuchu (`--abPoBombie 1`)

Miasto z poziomami zabudowy i wypełnieniami. Polecenie:
`node scripts/webgpu/miasto-zniszczenia.mjs --rozm 5120x1440 --scenariusz atom,plazma --zoomyBomby lot --chwileBomby 26
--abPoBombie 1 --query gpuCzas=1 --out .tmp/miasto-zniszczenia/bomby-5120-ab`.

- Przed zrzutem: GPU p50 6,1–6,2 ms, odstęp p50 6,1–6,5 ms, 13,2–13,7 mln trójkątów, 368–370 rysunków.
- Atom: 164 budynki w solverze, 109 bez solvera, do 173 obudzonych naraz (150 tys. węzłów — zakres puli tyle samo), do
  1776 kłębów naraz. Najgorzej: GPU p95 16,5 ms (11 s po wybuchu), odstęp p95 22 ms, pojedyncza klatka 47 ms w chwili
  wybuchu, CPU renderu do 10,4 ms. Pula nigdy pełna, pipeline'y w klatce 0.
- Plazma: 117 budynków w solverze, 51 bez solvera, 13 cięć kulą, do 119 obudzonych (111 tys. węzłów), do 870 kłębów.
  Najgorzej: GPU p95 12,5 ms, odstęp p95 20,8 ms, pojedyncza klatka 33 ms. Pipeline'y w klatce 0.
- Wyparowanie: w obu przebiegach (i we wszystkich z 12-06) `para` = 0 — przed poprawką z 12-07 (niżej).

A/B ~26 s po wybuchu (gruz osiadł, część zamrożona): grupa siatek schowana maską warstw, odczyt GPU p50 po 3,5 s.
Baza: atom 9,28 ms, plazma 8,35 ms.

| Schowane | Atom Δ p50 [ms] | Plazma Δ p50 [ms] |
|---|---|---|
| kostki wokseli (gruz w solverze i zamrożony) | −1,46 | −0,90 |
| gruz i pył wokseli | −0,15 | −0,28 |
| kawałki siatek budynków (39 modeli) | −1,59 | −1,08 |
| dym bomb i rakiet (kłęby, smugi, poświaty) | −0,01 | −0,17 |
| kule bomb | +0,07 | −0,06 |
| ślad bomby na gruncie | +0,06 | −0,12 |
| przewroty bez solvera (39 modeli) | +0,09 | +0,29 |
| kratery w gruncie | +0,59 | +0,12 |
| wszystko powyżej naraz | −4,08 (5,20 ms) | −3,06 (5,29 ms) |
| bez cienia gruzu (`castShadow` kostek, gruzu i kawałków) | −1,45 | −1,16 |
| mapa cienia nie co klatkę | −2,34 | −1,98 |
| baza na końcu A/B | +0,01 | −0,38 |

Wniosek: po wybuchu dodatkowy koszt GPU (3–4 ms przy 5120 × 1440) to OBRAZ GRUZU WOKSELI — kostki i kawałki siatek
budynków, żywe i zamrożone; ~1,2–1,5 ms z tego to ich cień. Efekty bomb (dym, kule, ślady), przewroty bez solvera
i kratery po ~26 s nie kosztują nic mierzalnego (różnice do ±0,6 ms to szum odczytu). Solver (compute) 0,03–0,07 ms na
klatkę — zamrażanie osiadłego gruzu (`zniszczenia.zamrozGruzFali`) zdejmuje pracę solvera, nie koszt obrazu. Wszystko
schowane daje mniej niż przed zrzutem (5,2 ms wobec 6,1), bo zburzone budynki zniknęły z partii miasta. Dźwignie są po
stronie obrazu gruzu (sesja etapu 2: `wokseleObraz.js`, `kawalkiBudynkow.js`): cień zamrożonego gruzu, mniej trójkątów
kostek z daleka.

## 2026-12-07 — poprawka wyparowania pod kulą ognia (atom)

Front fali dochodzi do środka szybciej, niż kula ognia rośnie: w pierwszej klatce po wybuchu front jest ~65 m od
epicentrum, a kula atomu sięga gruntu dopiero po ~0,05 s (środek 170 m nad gruntem); przy 0,1 s front ma 279 m,
a ślad kuli na gruncie 150 m. Budynek pod kulą dostawał więc falę (przewrót na zewnątrz) przed zakryciem i nie
wyparowywał nigdy. Teraz budynek, który kula w pełnym rozmiarze zakryje CAŁY (od gruntu po dach, dalszy brzeg rzutu do
240 m), czeka bez znacznika fali i znika w klatce, w której kula go zakrywa (`paraAtomu` w `bomby.js`, `kulaZakrywa`
w `bombyFala.js`, odłożenie w `zniszczenia.falaWybuchu`); wieża wyższa niż kula (~450 m przy osi) przewraca się jak
dotąd. Plazma bez zmian: budynki w kuli budzą się i kula wycina je kraterem w solverze (cięcie po powierzchni kuli,
widoczne przez przezroczyste wnętrze kuli).

Sprawdzenie (1600 × 1000, `--scenariusz atom --nagraj 1`, `.tmp/miasto-zniszczenia/bomby5`): 25 budynków wyparowanych
na bombę (zoom lotu i z daleka), 109 / 152 w solverze, 139 / 96 bez solvera, pipeline'y w klatce 0, pula nigdy pełna.
Klatki screencastu co ~0,01–0,06 s wokół epicentrum (0,06–0,35 s po wybuchu): znika tylko to, co leży pod
nieprzezroczystym środkiem tarczy kuli; wieże przed kulą (na południe od epicentrum, bliżej kamery) stoją dalej
i przewraca je fala.
