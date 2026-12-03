# Pomiar: myśliwce 3D — decyzje po E4 (2026-12-03)

Decyzje użytkownika z 2026-12-03 (reguła `mysliwce`, „Broń w 3D” i „Obraz 3D”):

1. ZAPALNIK ZBLIŻENIOWY CIWS przeciw maszynom — pocisk działka obrony punktowej (CIWS gracza i NPC) wybucha, gdy na
   odcinku kroku w ruchu względnym minie kulę maszyny o `ciwsFuse` 20 j., i rani ją; torpedy i rakiety bez zmian.
2. Walka myśliwców między sobą (−25…37% po E4) — bez zmian.
3. Malowanie piratów — ta sama czerwień co okręty pirackie (paleta `SHIP_GLB_PALETTES.pirate`).

Obrona Atlasa (−12% trafień pirackich myśliwców po E4) — bez zmian (pytanie użytkownika otwarte).

## Zapalnik CIWS: trafienia obrony punktowej w maszyny (40 s, dwa przebiegi przed i po)

Narzędzie: `node scripts/webgpu/mysliwce-zachowanie-gra.mjs --scen atak,obrona --czas 40` (tryb `off`, maszyny i cele
nieśmiertelne). „Przed” — kod scalenia z `main` (`db2cd07f`, ta sama broń co E4), „po” — zapalnik 20 j. Przebiegi po
kolei: przed-1, po-1, przed-2, po-2; rozrzut dwóch przebiegów tego samego kodu jak w E4 (do ~2×).

| scena | przed (2) | po (2) |
|---|---|---|
| atak — CIWS pirackiego pancernika w eskadry gracza | 182 / 101 | 417 / 411 |
| obrona — CIWS okrętu gracza (flagowiec) w piratów | 76 / 60 | 147 / 145 |
| obrona — flak okrętu gracza w piratów | 1066 / 850 | 1021 / 1106 |

Licznik `Weapons3DStats.ciwsFuse` (trafienia, które bez zapalnika byłyby pudłem) w tych przebiegach liczył kandydatów,
nie rozstrzygnięte trafienia (zawyżony — poprawiony po pomiarze: liczy się przy trafieniu); rząd wielkości: w ataku
~80% trafień CIWS po zmianie pochodzi z zapalnika.

Odniesienia z E4 (`docs/POMIAR-mysliwce-3d-E4-2026-12-02.md`): atak — 1015 trafień przy trafieniach 2D (E3), 158 / 156
po E4; obrona — flak / CIWS 1296 / 309 przy trafieniach 2D.

Wnioski: CIWS trafia maszyny ~2–4 × częściej niż po E4 (atak: ~410 zamiast ~100–180; obrona: ~145 zamiast ~60–75), dalej
~2,5 × rzadziej niż przy trafieniach 2D; flak zostaje główną bronią przeciw maszynom (obrona: ~7 × więcej trafień niż
CIWS). Trafienia eskadr gracza w pancernik na minutę lotu bez zmian (171 / 174 → 170 / 175 — maszyny nieśmiertelne).
Płasko (`?mysliwcePlasko=1`) — bez zapalnika, bit w bit (test `tests/fighterWeapons3D.test.mjs`: ślad płaskiej sceny).
