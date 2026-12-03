# Pomiar: myśliwce 3D, etap E4 — broń w 3D (2026-12-02)

Narzędzie: `node scripts/webgpu/mysliwce-zachowanie-gra.mjs --scen atak,obrona,kociol,role --czas 40` (prawdziwa gra,
tryb `off`, każdy krok fizyki każdego myśliwca; Atlas, maszyny i cele nieśmiertelne). Kolumny:

- **przed E3** — przebiegi E3 „przed” (`?mysliwcePlasko=1`: lot płaski, trafienia 2D; `.tmp/mysliwce-3d/e3/przed*`,
  liczby jak w `docs/POMIAR-mysliwce-3d-E3-2026-12-02.md`; tamto narzędzie nie miało liczników obrony punktowej),
- **E3** — ten sam harness (z licznikami E4) na eksporcie commita `551247aa` (lot 3D, bramka ognia 3D, trafienia 2D),
- **E4 A** — dwa przebiegi E4 z pierwszym strojeniem (`strafeSpeed3D` 0,66, seria bomb, `bombInset` 35),
- **E4** — dwa przebiegi kodu końcowego (dodatkowo `diveLead` 1,3).

Przebiegi po kolei, nigdy dwa naraz; narzędzie biegnie w czasie rzeczywistym, a równolegle pracowały sesje innych
zadań — liczba kroków fizyki przebiegu się różni (role: 23 872 … 42 688 próbek), dlatego porównania niżej idą na
trafieniach NA MINUTĘ LOTU (czas torów myśliwców strony). Rozrzut dwóch przebiegów tego samego kodu: 10–30%.

## Trafienia myśliwców na minutę lotu

| scena / strona | przed E3 (2) | E3 | E4 A (2) | E4 (2) |
|---|---|---|---|---|
| atak / eskadry gracza na pancernik | 122 / 171 | 139 | 163 / 162 | 170 / 181 |
| obrona / piraci na Atlasa | 116 / 116 | 82 | 86 / 89 | 104 / 100 |
| kocioł / gracz | 8,0 / 8,2 | 7,0 | 6,0 / 5,2 | 5,9 / 6,2 |
| kocioł / piraci | 43 / 34 | 27 | 24 / 29 | 26 / 23 |
| role / kanonierki | 242 / 243 | 236 | 215 / 243 | 239 / 242 |
| role / torpedy na min lotu torpedowców | 8,2 / 7,0 | 6,8 | 7,2 / 7,4 | 7,0 / 6,8 |
| role / bomby na kadłub na min lotu bombowców | 6,3 / 5,6 | 5,1 | 6,8 / 4,7 | 5,9 / 6,8 |

Surowe (40 s): torpedy odpalone / w kadłub + w tarczę / zestrzelone — przed E3 34/20+6/4, 30/18+5/7; E3 29/18+6/5;
E4 30/19+6/3, 29/17+6/3. Bomby zrzucone / na kadłub / chybione — przed E3 28/26/2, 31/24/7; E3 23/22/1; E4 33/25/8,
31/29/2. Celność działek na okręt (trafienia / strzały) w E4: atak 99%, obrona 88–91% (każde trafienie w tarczę
Atlasa — god mode), kanonierki 99%.

## Obrona punktowa i flak w maszyny (trafienia w 40 s, wysokość celu p50)

| scena | E3 (trafienia 2D) | E4 (2 przebiegi) |
|---|---|---|
| atak — PD pirackiego pancernika w eskadry gracza (CIWS) | 1015 (z 107) | 158 (106) / 156 (113) |
| obrona — PD Atlasa w piratów (flak / CIWS / laser) | 1645: 1296 / 309 / 40 | 1428 / 1501 (flak ~90%, CIWS 60–70, laser 40–46) |
| kocioł — PD Atlasa w piratów | 417 | 231 / 192 |
| role — PD pancernika w bombowce / torpedowce | 456 | 159 / 191 |
| role — PD w torpedy lotnicze (z p50) | 49 (z 0) | 39 / 28 (z 28 — w pasie celu) |

## Rozgrywka 3D (liczniki `window.Weapons3DStats`, E4, 40 s)

- atak: trafienia pocisków 3D w kadłub / tarczę / maszynę — 5931 / 407 / 158 i 6442 / 415 / 159; z nich wejście w pas
  nad pokładem (nurkowanie) ~6200–6800 — prawie każde trafienie przelotu idzie z góry w pokład. Kroki przelotu pocisku
  nad / pod pasem (odcinek w 2D przecinał obwiednię): ~20 tys. / ~10 tys. (liczone na krok, nie na pocisk).
  Broń płaska pominęła maszynę nad pasem przy wyborze celu (`flatSkip`) ~180–190 tys. razy (na skan działa).
- obrona: tarcza Atlasa (w pasie) 1102 / 1051, wszystkie z wejścia w pas nad obrysem tarczy.
- role: kadłub / tarcza / maszyna — 684 / 24 / 159 i 662 / 51 / 191 (maszyna = PD pancernika w bombowce i torpedowce).
- Tryb workera (`renderWorker=1`, kod końcowy): na minutę lotu atak 180, obrona 101, kocioł 6,5 / 34, kanonierki 222, torpedy 5,6, bomby na kadłub 7,2 — jak `off`, 0 błędów strony i workera; zrzuty
  `mysliwce-obraz-gra.mjs --etapy bitwa` (off, `izo=0`, worker): 0 pipeline'ów synchronicznych, 0 błędów.

## Koszt (bitwa bez myśliwców)

`node scripts/profil-bitwy-flot.mjs --sklad 20,8,3,0 --trwanie 60 --profile 20:10,40:10 --seed 7` — eksport `551247aa`
i E4, jeden przebieg każdy (bitwa chaotyczna — porównanie na koszcie NA POCISK): czas pętli pocisków PerfHUD
(`projectileTime`) / liczba pocisków w próbkach bitwy — przed 1,64 µs (mediana; średnio 1,86), po 1,38 µs (średnio
1,67) przy 105 / 165 pociskach. Bez regresji (różnica w szumie przebiegów).

## Wnioski

- Atak (przelot nad okrętem z nurkowaniem), kanonierki, torpedy i bomby wróciły do wartości sprzed E3 albo powyżej.
  Bomby po przejściu na prawdziwy spadek trafiały mniej (punkt upadku ~700 j. przed bombowcem, takt mózgu 20 Hz,
  obrót celu w czasie spadku) — pomogły zapas `bombInset` w głąb obrysu i gęstsza seria.
- Obrona (piraci na Atlasa): z −29% (E3) do −12% wobec sprzed E3 — wolniejsze podejście w 3D (`strafeSpeed3D` 0,66)
  i wcześniejsze nurkowanie (`diveLead` 1,3). Dalej trzeba by poszerzyć bramkę ognia (zakaz: nos poziomo nad pokładem).
- Kocioł: −25…−35% wobec sprzed E3 (gracz ~6 / min, piraci ~24 / min, jak w E3 dla piratów) — kula 3D zamiast koła:
  manewrująca maszyna ucieka z toru w dwóch osiach; strojenie podejść tego nie zmienia.
- Obrona punktowa: CIWS w 3D trafia maszyny dużo rzadziej (pancernik w ataku: −85%), flak prawie jak dawniej (kula
  odłamków) — skutek modelu (cel manewruje w pionie, pocisk musi trafić kulę). Myśliwce są przez to silniejsze wobec
  okrętów bez flaku.
