# Zasięgi broni pod 3D — nastawy, pomiary, propozycja liczb (2026-12-14)

Zadanie użytkownika (Atlas, cel przy ringu Ziemi w 5,6 km, pociski gasną w połowie drogi): „na pewno trzeba też zwiększyć
zasięgi broni pod 3D — obecnie na tym screenie strzelam do połowy odległości. Tempesty, Yamato, na pewno jest potrzebny nowy
balans.” Zasady i API: reguła `walka-3d`, § „Zasięgi pod 3D”. Tu liczby z przebiegów.

## Co jest

- Mnożnik w rdzeniu (`src/okrety-szkielet/walka/bronie.js`: `NASTAWY_WALKI`, `nastawyWalki`, `lotBroni`), rozkaz
  `nastawyWalki`, przełączniki w grze (panel F2): „Zasięg dział” ×1 (dawny) / ×2 / ×3 / ×4, „Zasięg rakiet” ×1 / ×1,5 / ×2,
  „Prędkość pocisków” rośnie z zasięgiem / stała. Przełączniki domyślnie ×2 / ×1,5 / rośnie z zasięgiem; rdzeń bez rozkazu — ×1
  (liczby karty). Karta `MASTER_WEAPONS` bez zmian.
- Rakiety: wcześniej lot ucinał się po stałych 9 s (~15 tys. j. — dalej niż karta); teraz czas lotu z zasięgu po mnożniku
  (zasięg × 1,6 / v + 1,3 s): ×1 — 6,6 s, ×1,5 — 9,3 s (≈ jak dawniej), ×2 — 12 s. Prędkość rakiet z karty w obu trybach.
- Kadr efektów (`WeaponFx`) i początek pul przy kamerze gry idą za celem kamery (okręt gracza), pół boku
  max(16 tys., 4 × odległość oka) — `src/3d/fx/fxFrame.js`.

## Scena w grze (`gra-zrzuty.mjs --sceny zasiegi`, `.tmp/gra-zasiegi/`, zrzuty 19a–19h)

Sam Atlas, Bellator burtą 5600 j. od niego (przed dziobem, lekko w prawo, 120 j. niżej), seria dział 1,5 s, salwa baterii.
„Trafienia celu” — zdarzenia trafienia w Bellatora (`walka.stats().fx.trafieniaOkretow`).

| stopień | Tempest: zasięg / prędkość | Tempest: strzały / trafienia celu | Yamato L: zasięg / prędkość | Yamato: strzały / trafienia celu | cel po salwie |
|---|---|---|---|---|---|
| ×1 (dawny) | 2250 / 8000 | 24 / 0 | 3000 / 9000 | 10 / 0 | nietknięty |
| ×2 (domyślny) | 4500 / 16000 | 24 / 4 (tylko bliższy koniec kadłuba: pocisk gaśnie po 4950 j.) | 6000 / 18000 | 10 / 10 | 20 belek, 47 płyt |
| ×3 | 6750 / 24000 | 24 / 21 | 9000 / 27000 | 10 / 10 | 25 belek, 90 płyt |

Cel w ruchu (150 j/s w poprzek), ×3, seria dział, kamera wolna oddalona (oko ~40 tys. j. od okrętu): 20 / 20 trafień, 20
trafień narysowanych, 10 / 10 pocisków w kadrze efektów. Ten sam przebieg z dawnym kadrem (12 tys. j. wokół oka): 0 / 10
pocisków w kadrze (`.tmp/gra-zasiegi-przed-kadrem/`).

WNIOSEK dla zrzutu użytkownika (5,6 km): ×2 wystarcza baterii Yamato (6000 j.), Tempesty sięgają tam dopiero od ×3
(6750 j.).

## Celność (rdzeń bez przeglądarki: `node scripts/walka-celnosc.mjs [--cel bellator | frachtowiec]`)

Atlas stoi, cel burtą na 50% i 90% zasięgu PO mnożniku, stoi albo leci w poprzek linii strzału 150 / 300 j/s; 2 s obrotu
wież, 10 s spustu, pociski liczone do końca lotu. Odsetek = trafienia celu / strzały grupy. Rozrzut kątowy z karty
(Tempest 0,018 rad, Yamato 0,005 rad) bez zmian.

| broń | stopień | tryb prędkości | zasięg [j.] | prędkość [j./s] | lot do 90% [s] | rozrzut na 90% [±j.] | Bellator 50%: stoi / 150 / 300 | Bellator 90%: stoi / 150 / 300 | frachtowiec 50%: stoi / 150 / 300 | frachtowiec 90%: stoi / 150 / 300 |
|---|---|---|---|---|---|---|---|---|---|---|
| Tempest Mk II | ×1 | rośnie z zasięgiem | 2250 | 8000 | 0.25 | 18.2 | 100% / 100% / 65% | 100% / 95% / 46% | 78% / 94% / 55% | 89% / 78% / 36% |
| Tempest Mk II | ×2 | rośnie z zasięgiem | 4500 | 16000 | 0.25 | 36.4 | 100% / 100% / 100% | 100% / 100% / 90% | 86% / 94% / 95% | 78% / 83% / 71% |
| Tempest Mk II | ×2 | stała | 4500 | 8000 | 0.51 | 36.4 | 100% / 100% / 100% | 100% / 100% / 87% | 89% / 94% / 94% | 75% / 81% / 66% |
| Tempest Mk II | ×3 | rośnie z zasięgiem | 6750 | 24000 | 0.25 | 54.7 | 100% / 100% / 100% | 99% / 99% / 99% | 83% / 89% / 90% | 58% / 55% / 55% |
| Tempest Mk II | ×3 | stała | 6750 | 8000 | 0.76 | 54.7 | 100% / 100% / 100% | 99% / 99% / 98% | 83% / 90% / 90% | 58% / 56% / 50% |
| Yamato L | ×1 | rośnie z zasięgiem | 3000 | 9000 | 0.30 | 6.8 | 100% / 100% / 77% | 100% / 100% / 75% | 63% / 91% / 46% | 71% / 39% / 46% |
| Yamato L | ×2 | rośnie z zasięgiem | 6000 | 18000 | 0.30 | 13.5 | 100% / 100% / 100% | 100% / 100% / 100% | 42% / 77% / 39% | 42% / 50% / 62% |
| Yamato L | ×2 | stała | 6000 | 9000 | 0.60 | 13.5 | 100% / 100% / 100% | 100% / 100% / 100% | 50% / 65% / 42% | 54% / 96% / 46% |
| Yamato L | ×3 | rośnie z zasięgiem | 9000 | 27000 | 0.30 | 20.3 | 100% / 100% / 100% | 100% / 100% / 100% | 39% / 85% / 77% | 54% / 58% / 46% |
| Yamato L | ×3 | stała | 9000 | 9000 | 0.90 | 20.3 | 100% / 100% / 100% | 100% / 100% / 100% | 46% / 92% / 58% | 50% / 73% / 50% |

Odczyt:
- Rozrzut kątowy NIE odbiera celności na dużym okręcie: Bellator na 90% zasięgu ×3 dostaje 98–100% w obu trybach.
- Mały cel (frachtowiec) — jedyny wyraźny skutek zasięgu: Tempest na 90% ×3 (6075 j., rozrzut ±55 j.) spada do 50–58%
  z 75–89% przy ×1–×2. Yamato na frachtowcu skacze 39–96% BEZ związku ze stopniem (×1 też 39–91%): punkt celowania (środek
  modelu) leży między modułami ładowni — pocisk przechodzi przez przerwę (frachtowiec ma tam tylko kręgosłup i szyny).
- Spadki przy ×1 z celem 300 j/s (Bellator 46–77%) to geometria, nie celność: w 10 s cel przejeżdża 3000 j., blisko wychodzi
  z łuku wież i chowa się za własnym kadłubem Atlasa. Przy większym zasięgu ten sam ruch to mniejszy kąt.
- Obrót wież nie ogranicza ognia na żadnym stopniu (dalszy cel = mniejsza prędkość kątowa).
- Tryb „stała” (czas lotu do 0,9 s) przy tych celach trafia prawie tak samo — wyprzedzenie liczy prędkość względną;
  różnica wyjdzie przy celu, który manewruje (zmienia kurs w locie pocisku) — tego tu nie mierzono.

## Propozycja liczb do karty, gdy użytkownik wybierze stopień

Mnożnik siedzi w nowej grze; karta zostaje dla dem. Po wyborze stopnia — albo nowa tabela zasięgów nowej gry (np.
`src/data/zasiegiNowejGry.js`, karta dem bez zmian), albo zmiana karty po sprawdzeniu dem. Liczby (zasięg [j.] / prędkość
[j./s]):

| broń (gniazda) | karta | ×2 rośnie | ×3 rośnie | ×2 stała | ×3 stała |
|---|---|---|---|---|---|
| Tempest Ion Mk I (`railgun_mk1`) | 2000 / 7000 | 4000 / 14000 | 6000 / 21000 | 4000 / 7000 | 6000 / 7000 |
| Tempest Ion Mk II (`railgun_mk2`) | 2250 / 8000 | 4500 / 16000 | 6750 / 24000 | 4500 / 8000 | 6750 / 8000 |
| Yamato L (`special_yamato_l`) | 3000 / 9000 | 6000 / 18000 | 9000 / 27000 | 6000 / 9000 | 9000 / 9000 |
| Yamato (`special_yamato_cannon`, Iron Skull) | 3500 / 9000 | 7000 / 18000 | 10500 / 27000 | 7000 / 9000 | 10500 / 9000 |
| Helios PD (`laser_pd_mk1`, wiązka) | 1000 | 2000 | 3000 | 2000 | 3000 |

Rakiety (`missile_rack`): ×1 — 6000 j. (lot do 9600 j., 6,6 s), ×1,5 — 9000 j. (14 400 j., 9,3 s), ×2 — 12 000 j.
(19 200 j., 12 s).

## Co jeszcze zależy od zasięgu i NIE jest przeskalowane

- Czujniki okrętów (`src/data/ships.js`: wykrycie, namiar `lockRange` 50–62 tys. j. dla okrętów kapitałowych) — dalej niż
  broń przy każdym stopniu (zasada „wzrok dalej niż broń” trzyma).
- Radar kokpitu (zakres 20 tys. j. w kopule, `ZASIEG_RADARU`) — przy ×4 Yamato (12 tys. j.) jeszcze mieści zasięg broni;
  znaczniki zasięgu broni na radarze (`zasiegiBroni` w module interfejsu) są dziś puste — `walka.grupy()` podaje już
  zasięg po mnożniku.
- AI (krok 5) — jeszcze nie strzela; ma brać `sc.walka.lot(bronOkretu(id))` — zasięg i prędkość po mnożniku (reguła `walka-3d`).
- Obrona punktowa (Helios PD, 76 małych gniazd Atlasa) — bez celów do kroku 5; jej zasięg mnoży „Zasięg dział”.
- Rozrzut kątowy — bez zmian (decyzja użytkownika po pomiarze).
