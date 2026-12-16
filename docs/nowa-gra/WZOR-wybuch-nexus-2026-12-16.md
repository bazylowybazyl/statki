# Wzór: wybuch okrętu w Nexus: The Jupiter Incident (pomiar z nagrania, 2026-12-16)

Użytkownik (2026-12-14): „chciałbym, żeby nasze reaktory właśnie tak wybuchały”; 2026-12-16 podał nagranie i dwa miejsca:
`youtube.com/watch?v=RpGrzvMjwiY` — 4:49:23–4:49:36 (zielony) i 2:42:53 (pomarańczowy, dwa wybuchy: 2:42:53 i 2:43:02).
To jest OPIS i POMIAR (klatki 1440p60, piksele po tonowaniu gry i kompresji). Plików, tekstur ani klatek Nexusa w grze nie
używamy — efekt piszemy od zera. Plansze klatek do porównań leżą poza gitem: `.tmp/nexus-wybuchy/` głównego folderu.

L = długość ginącego okrętu na ekranie (pomarańczowy ~176 px, zielony ~145 px przy kadrze 1280 px). t = 0 — błysk.

## Przebieg

1. **Agonia (−5…0 s).** Kadłub staje się CZARNĄ SYLWETKĄ na tle ognia, który świeci zza niego i ze szczelin. Ognie
   wędrują i rosną, drobne iskry i krople żaru odpadają, okręt powoli się obraca. Napięcie przed wybuchem robi połowę wrażenia.
2. **Błysk (0–0,05 s).** Biało-żółte jądro 0,15–0,2 L z krótkimi, nierównymi promieniami. Pozioma smuga obiektywu: cienka,
   przez cały kadr, chłodna (niebieska) także przy ciepłym wybuchu.
3. **Pierścień (0,03–0,4 s).** Ostry świetlny okrąg zawsze twarzą do kamery (brzeg kuli). Najpierw w barwie wybuchu,
   po 0,1 s kremowobiały i najjaśniejszy (~0,15–0,2 s), potem szerszy i coraz bledszy; znika, gdy dogania go zalanie.
   Promień rośnie prawie równo: 0,07 s — 0,6 L; 0,11 — 0,85; 0,14 — 1,0; 0,18 — 1,3; 0,21 — 1,45; 0,26 — 1,7;
   0,31 — 2,0; 0,36 — 2,3 L (≈ 6 L/s). Grubość 0,15 → 0,5 L. Wnętrze koła od razu lekko wypełnione barwą.
4. **Zalanie światłem (0,2–0,6 s narasta).** Dwie warstwy: ciepła (żółć / bursztyn) rośnie od początku, biała wchodzi od
   0,4 s i przykrywa ją. Gwiazdy i tło znikają, sąsiednie okręty są prześwietlone.
5. **Plateau (0,6–3,5 s).** NAJWAŻNIEJSZA RÓŻNICA wobec zwykłych efektów: światło TRWA ~3 s bez zmiany. Biel do 1,5 L od
   środka, 2 L prawie biel, 2,8 L wciąż ~85%. Ani migotania, ani pulsowania.
6. **Chmura (od ~4 s).** Światło opada, a ze środka wyłania się kula z KALAFIORA — kłęby o twardym brzegu, jeszcze białe.
   Promień 0,75 L, rośnie wolno do ~1 L. W niej i wokół niej ciemne punkty — szczątki jako sylwetki.
7. **Stygnięcie (6–10 s).** Biel → jasna żółć → bursztyn → pomarańcz → brąz. W kłębach otwierają się ciemne dziury,
   chmura robi się poszarpana i przejrzysta od środka.
8. **Szczątki z dymem (widać od ~5 s).** 8–12 dużych kawałków leci promieniście (~0,2–0,3 L/s), na czele jasny płomyk,
   za nim DŁUGA CIEMNA SMUGA dymu od samej chmury — czytelna, bo tło jeszcze świeci. Do tego setki drobnych odłamków.
9. **Koniec (10–12 s).** Brązowa łuna, resztka chmury, potem nic. Całość ~12 s.

## Pomiar — wybuch pomarańczowy (2:43:02, środek kadru)

Mediana sRGB na okręgu o promieniu r (kąty z dala od poziomej smugi i sąsiedniego wybuchu):

| t [s] | 0,11 L | 0,34 L | 0,57 L | 0,8 L | 1,0 L | 1,3 L | 1,7 L | 2,3 L | 2,8 L |
|---|---|---|---|---|---|---|---|---|---|
| 0,01 | 254 253 166 | 113 99 56 | 47 57 36 | tło | tło | tło | tło | tło | tło |
| 0,11 | 255 255 251 | 255 213 69 | 194 138 42 | 207 190 152 | 133 122 91 | 55 54 28 | 30 40 29 | tło | tło |
| 0,18 | 255 255 253 | 255 246 73 | 249 179 41 | 197 136 26 | 188 158 108 | 242 236 223 | 77 63 32 | 40 39 24 | 24 33 26 |
| 0,26 | 255 255 235 | 255 255 154 | 255 225 58 | 251 191 43 | 225 160 31 | 189 134 45 | 192 166 127 | 101 77 38 | 66 54 27 |
| 0,36 | 255 255 251 | 255 254 200 | 255 255 98 | 255 241 83 | 254 214 68 | 240 192 55 | 208 165 55 | 188 157 93 | 133 113 58 |
| 0,51 | 255 255 253 | 255 255 251 | 255 255 211 | 255 255 189 | 255 254 170 | 254 246 151 | 241 228 129 | 214 199 109 | 188 180 118 |
| 0,71–2,7 | biel | biel | biel | biel | biel | biel | 254 255 244 | 238 244 211 | 220 229 206 |
| 3,7 | biel | biel | biel | biel | 255 255 246 | 254 254 209 | 246 245 186 | 227 224 163 | 203 207 158 |
| 4,7 | biel | biel | biel | 255 255 223 | 255 254 174 | 253 244 157 | 239 228 137 | 212 199 113 | 184 178 111 |
| 5,7 | biel | biel | 255 255 230 | 255 255 148 | 255 242 114 | 248 224 104 | 229 208 90 | 190 167 70 | 159 147 70 |
| 6,7 | 255 255 233 | 255 255 233 | 255 255 187 | 255 247 116 | 252 216 73 | 236 196 66 | 215 174 56 | 165 131 42 | 130 111 47 |
| 7,7 | 255 255 189 | 255 255 178 | 255 247 122 | 254 216 69 | 240 179 40 | 220 159 40 | 181 126 31 | 129 86 29 | 93 76 35 |
| 8,7 | 255 246 120 | 255 236 103 | 254 214 70 | 234 174 40 | 204 139 25 | 165 117 29 | 122 82 25 | 77 59 23 | 47 47 28 |
| 9,7 | 255 196 44 | 247 189 52 | 221 153 33 | 184 122 27 | 141 87 16 | 96 66 25 | 62 50 24 | 36 36 21 | tło |
| 10,7 | 201 132 29 | 175 114 28 | 126 82 25 | 87 63 22 | 58 42 15 | 37 40 26 | tło | tło | tło |
| 11,7 | 98 68 29 | 54 43 25 | tło | tło | tło | tło | tło | tło | tło |

## Pomiar — wybuch zielony (4:49:27)

Ten sam przebieg i czasy, inna paleta. Pierścień najpierw zielony (~97 133 55 → 100 230 90), potem biały. Plateau: środek biały,
0,7 L — 225 255 244 (chłodna biel z miętą), 0,9 L — 210 255 211, 1,5 L — 167 233 137, 2 L — 127 194 87, 2,8 L — 95 153 68;
bez zmian od 0,65 s do ~3,2 s. Potem mięta gaśnie pierwsza i zostaje żółta zieleń: 7,2 s — 254 255 225 w środku,
0,7 L — 188 216 94, 1,5 L — 88 100 20; 9,2 s — 0,35 L — 170 200 66, 0,7 L — 70 65 11. Chmura na końcu oliwkowa z dziurami.

## Nasz wybuch reaktora przed zmianą (2026-12-15, scena `wnRdzen`)

Kula ognia ~0,3–0,5 L, kilka niebieskich kłębów, drobne iskry, refrakcja bez świetlnego pierścienia; po ~1,3 s zostaje mały
ogień na wraku. Brakuje: świetlnego pierścienia, zalania światłem i jego TRWANIA, chmury z kłębów, ciemnych smug, agonii.
