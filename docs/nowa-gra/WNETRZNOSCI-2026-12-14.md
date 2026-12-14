# Wnętrzności okrętu w nowej grze — przebieg i pomiary (2026-12-14)

Zadanie sesji prowadzącej nowej gry (słowa użytkownika: „»wnętrzności« statków — rdzeń, silniki oraz dym (ten co był
wcześniej, jak statek ginął) / Myślę też, że trzeba dodać rozszczelnienie”; „tak z urwanym stanowiskiem broni, ale bez prądu
z rdzenia”; „gaz nie impuls”). Opis stanu i zasad: reguła `zniszczenia-kadluba`, § „Nowa gra: »wnętrzności« okrętu”.

## Liczby rdzenia (stan po strojeniu)

Komora reaktora (`RDZENIE_MODELI`, `src/okrety-szkielet/wnetrznosci/dane.js`):

| model | środek (gra, układ modelu) | promień komory | wytrzymałość | belek komory |
|---|---|---|---|---|
| Atlas | x −690, y 0, z — środek kadłuba (pod wieżą rufową) | 56 j. | 6000 | 196 |
| Bellator | x 14, y 0, z 25 (części `czesc__rdzen`) | 26 j. | 900 | 21 |
| Iron Skull | x −70, y 0, z — środek kadłuba | 28 j. | 1000 | 21 |
| frachtowiec TN | x −180 (maszynownia), y 0, z — środek | 20 j. | 450 | 58 |

Ciężkie trafienia (broń dema `ciezka` = Yamato L, 450 obrażeń) w TO SAMO miejsce, prosto w komorę, do śmierci od rdzenia
(Node, `strzelM`, rozrzut ±3 j.):

| model | przez burtę | z góry przez pokład |
|---|---|---|
| Bellator | 18 | 3 |
| Iron Skull | 4 | 6 |
| frachtowiec | 2 | 2 |
| Atlas | 45 | 111 |

W grze (`gra-zrzuty.mjs --sceny wnRdzen`: bateria główna Atlasa, 8 × Yamato L, celowana w punkt komory Bellatora 1,5 km
od burty): śmierć od rdzenia po 8 (cel na północ, burta prosto) i 32 trafieniach (cel na wschód — część pocisków idzie
w płyty i belki obok toru) w 5–17 s ognia. Lekka broń (Tempest) przez całe poszycie do komory nie dochodzi (test).

Wybuch reaktora (Node): Bellator — ~470 zerwanych belek, ~900 płyt w locie (przy promieniu płyt 1,0; w grze 0,65), kadłub
w 3 częściach, ciało główne 105 z 336 węzłów; Iron Skull — 404 belki, kadłub w 2 częściach; Atlas — 1228 belek, kadłub
w jednym kawałku (komora przy rufie, Atlas 1700 j.).

## Silniki → ciąg (Node, Atlas, 5 s z W, od zera)

| stan | udział ciągu | droga naprzód | znos w bok | skręt 5 s W + D / W + A |
|---|---|---|---|---|
| komplet 19 / 19 | 1,00 | 1576 j. | 0 | 74,8° / 74,8° |
| bez lewej burty 11 / 19 | 0,68 | 1137 j. | 114 j. (w stronę martwych dysz) | 68,3° (ku żywym) / 74,7° |
| bez silników 0 / 19 | 0 | 0 (dryf) | 0 | 62,4° / 62,4° (obrót z RCS × 0,6) |

W grze (`wnSilnik`): Bellator po odstrzeleniu silników prawej burty 6–7 / 12, ciąg 0,5–0,59; AI włączone — leci i trzyma
dystans (pilot poprawia znos sterami; nowego mózgu nie ma).

## Koszt (bitwa: gracz + 3 wrogie Bellatory z AI, ogień wszystkich grup gracza, 1600 × 900, mediana z 25 s)

Pierwszy przebieg (wł. / wył. na przemian, każdy od resetu; RTX 5080, maszyna współdzielona z innymi sesjami):

| przebieg | krok fizyki med / max [ms] | GPU klatki med / max [ms] | CPU klatki [ms] | kl/s |
|---|---|---|---|---|
| wł. | 1,96 / 6,5 | 2,83 / 4,8 | 3,31 | 271 |
| wył. | 1,08 / 2,7 | 1,55 / 4,0 | 2,30 | 383 |
| wł. | 2,02 / 4,0 | 3,08 / 14,7 | 3,86 | 242 |
| wył. | 1,64 / 6,2 | 1,54 / 4,4 | 2,47 | 361 |

Rozkład kosztu obrazu (A/B wybuchy na gazie / efekty zniszczeń): § niżej.

Drugi przebieg z rozkładem obrazu (ta sama scena; w tym czasie na karcie GPU szły dwa harnessy innych sesji — liczby
GPU niosą ich szum, ±0,5 ms między przebiegami tego samego wariantu; limity wyrw już ostrzejsze: 2 / okręt, 6 w bitwie):

| wariant | krok fizyki med / max [ms] | GPU klatki med / max [ms] | CPU klatki [ms] | kl/s |
|---|---|---|---|---|
| wł. | 2,02 / 15,0 | 3,34 / 5,7 | 4,08 | 229 |
| wył. | 1,19 / 3,5 | 3,41 / 6,6 | 3,82 | 242 |
| wł., bez wybuchów na gazie | 2,14 / 7,9 | 3,18 / 5,3 | 3,71 | 252 |
| wł., bez efektów zniszczeń z dema | 1,73 / 10,0 | 3,24 / 5,2 | 3,66 | 257 |
| wł. | 1,45 / 9,7 | 3,48 / 5,8 | 3,85 | 239 |
| wył. | 1,02 / 2,9 | 2,64 / 4,9 | 3,27 | 279 |

Wnioski:
- KROK FIZYKI rośnie o ~0,3–0,9 ms (mediana) — nie przez sam krok wnętrzności (pętla po okrętach, bez alokacji), tylko przez
  skutki: wybuch reaktora odrywa setki płyt (lot i zderzenia odłamków) i dzieli kadłub na części; wrak z okrętem w kilku
  kawałkach kosztuje silnik belek więcej. Szczyty (do 10–15 ms) — krok, w którym wybucha reaktor (zerwanie setek belek,
  rozpad ciał w `processSplits`).
- GPU: mediana z wnętrznościami 2,8–3,5 ms wobec 1,5–3,4 ms bez — przy szumie innych harnessów różnica 0–1,3 ms; wyłączenie
  wybuchów gazu albo efektów zniszczeń z dema daje po ~0,1–0,3 ms. Pomiar przy 5120 × 1440 i bez obcych harnessów — do
  zrobienia (`--rozm 5120x1440 --sceny wnKoszt`).

## Poprawki z przeglądu (12-14, drugi przebieg)

Koszt kroku przy śmierciach (Node, Atlas + Bellator + 10 okrętów dodanych w biegu, śmierć od rdzenia co 2 s; mediana /
najdłuższy krok [ms]):

| stan | przed poprawką (fala w 1 kroku, płyty zawsze ze zderzeniami) | po poprawce (fala w 3 krokach, płyty bez zderzeń po 6 s) |
|---|---|---|
| przed śmierciami | 0,26 / 0,8 | 0,25 / 1,8 |
| kroki 1. śmierci | 8,7 / 38,8 | 10,7 / 34 (pierwsza śmierć w procesie — JIT i pierwszy rozpad ciał) |
| kroki 5. śmierci | 4,3 / 8,4 | 2,9 / 7,1 |
| kroki 10. śmierci | 6,1 / 9,9 | 3,6–4,5 / 6,6–8,3 |
| 2 s po 10. śmierci | 4,5 / 8,5 | 2,3–2,5 / 3,7 |
| 7 s ciszy po 10 śmierciach | — | 0,41 / 0,73 (12,9 tys. płyt w locie, 27 części wraków) |

Fala w 3 krokach ROZKŁADA koszt (płyty i belki w pasmach), ale go nie zmniejsza: najdroższe są zderzenia świeżych płyt
w locie (~10 µs na płytę na krok, ~800 płyt na śmierć Bellatora), nie zerwanie belek. Stały koszt płyt w locie zdejmuje
`zderzeniaDoS` = 6 s. Dalsze obniżenie szczytu kroku śmierci — mniej płyt w wybuchu (`plytyPromien`, ocena siły wybuchu
przez użytkownika) albo rozbijanie drobnych płyt w chwili wybuchu.

## Koszt w 5120 × 1440 (po poprawkach z przeglądu, bez obcych pomiarów — zgłoszony START / KONIEC)

Ta sama bitwa (gracz + 3 Bellatory AI, ogień wszystkich grup), mediana z 25 s, wł. / wył. na przemian:

| przebieg | krok fizyki med / max [ms] | GPU klatki med / max [ms] | CPU klatki [ms] | kl/s |
|---|---|---|---|---|
| wł. | 1,55 / 7,5 | 5,22 / 7,4 | 6,73 | 140 |
| wył. | 1,22 / 3,8 | 4,82 / 5,9 | 6,31 | 149 |
| wł. | 2,24 / 4,6 | 5,89 / 8,1 | 7,13 | 131 |
| wył. | 1,91 / 10,9 | 5,21 / 8,1 | 6,82 | 138 |

Wnętrzności: GPU +0,4–0,7 ms (mediana), krok fizyki +0,3 ms. Bitwa bez wnętrzności w 5120 × 1440 sama nie mieści się
w 4,17 ms klatki 240 Hz (GPU ~4,8–5,2 ms) — budżet klatki to sprawa całej sceny, nie tego zadania.

## Sceny narzędzia pod wnętrznościami i odwrót AI (2026-12-15, runda 3)

Przyczyna padających scen (`aiPojedynek`, `aiOdwrot`, `kadrOdwrot` — wnętrzności domyślnie wł.): sceny celowały
w Bellatora w punkt [40, 0, 10] — to brzeg komory reaktora (x 14, z 25, r 26). Bateria Yamato przez pokład zabija rdzeń
po ~3 trafieniach, więc wróg ginął w ostrzale albo zaraz po wejściu w odwrót:

- `aiOdwrot` (przed poprawką): odwrót po 3,8 s przy tarczy 0%, potem od razu wrak — cykl pusty (najdalej 0, powrót brak).
- `kadrOdwrot` (przed poprawką): próbki „podejście” → „wrak” w 4,5 s; scena brała tryb „wrak” (≠ „odwrót”) za powrót do
  walki — stąd „najdalej 5,6–6,4 tys. j., powrót po ~4 s, walka kadru przerwana 1×”. Silniki NIE były przyczyną (12/12).
- `aiPojedynek`: po 10 s ognia wszystkich grup w [40, 0, 10] wróg jest wrakiem („rdzeń reaktora”, 1080 płyt), więc
  przełącznik zasięgu nie zmieniał dystansu trupa.

Poprawki (tylko sceny, nic w grze): cel `DZIOB_BELLATORA` [200, 0, 10] w scenach odwrotu; wrak w trakcie sceny = błąd
z powodem, nie „powrót”; `aiPojedynek` mierzy zasięg na świeżym wrogu z F3, gdy pierwszy jest wrakiem albo ciąg < 0,9;
log stanu wnętrzności wroga w trzech scenach. Wyniki po poprawce: `aiOdwrot` — wyjście z zasięgu po 9,1 s, najdalej
15,4 tys. j., powrót przy 71% tarczy po 23,7 s (jak przebieg sesji tarcz bez wnętrzności); `kadrOdwrot` — najdalej 8,5 tys. j.,
powrót po 24,9 s, przerw walki kadru 0; `aiPojedynek` — świeży wróg ×4 5,5 tys. j. → ×1 1,9 tys. j.

Blokada napędu przy uszkodzonych silnikach (`napedZablokowany`) dotyczy TYLKO automatu napędu gracza (skok,
hipercruise; `wpiecie.js`) — pilot NPC dostaje sam mnożnik ciągu, zwykły lot AI nie jest blokowany.

ODWRÓT POD CIĄGŁYM OGNIEM (scena `odwrotProby`, 10 prób na rodzaj ognia, gracz strzela bez przerwy do końca próby;
Bellator z AI 9 tys. j., tarcze wł., zasięgi domyślne — dział 12 tys. j.):

| ogień gracza | wejście w odwrót | odszedł żywy poza zasięg | zginął | uwagi |
|---|---|---|---|---|
| automat Tempestów (grupa 1, sam wybiera cele) | 10 / 10 | 10 / 10 | 0 | odwrót po 32–50 s walki, rdzeń ≥ 0,96, silniki 12/12 |
| bateria Yamato w środek kadłuba [0, 0, 20] | 9 / 10 | 9 / 10 | 1 (rdzeń reaktora po 5,7 s, przed odwrotem) | odwrót po 3,7–10,4 s, wychodzi z zasięgu ~9,5 s później; silniki 9–12/12, ciąg 0,76–0,99 |

Wniosek: odwrót z wnętrznościami działa — uszkodzone silniki (do −24% ciągu) nie zatrzymują ucieczki. Jedna próba na 10
z Yamato kończy się śmiercią od rdzenia, zanim padnie tarcza do progu odwrotu (balans Bellatora: rdzeń HP 900 — sprawa
dla użytkownika, progu odwrotu nie ruszałem).
