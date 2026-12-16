# Wybuch reaktora — wersja Fable: pomiary (2026-12-16)

Zlecenie `docs/BRIEF-wybuch-reaktora.md`, wzór `docs/nowa-gra/WZOR-wybuch-nexus-2026-12-16.md`, stan i zasady — reguła
`zniszczenia-kadluba`. Kod: `src/3d/wybuchReaktora/fable/`, klej `src/gra/wnetrznosci/wybuchReaktora.js`.

## Barwy wobec wzoru

Mediana sRGB na okręgu r / L, czas OD BŁYSKU, Bellator, 1280 × 720, okręt 180 px (wzór → gra). Tło gry w tym miejscu to jasna
mgławica i ring Ziemi (~60–80 na kanał), nagranie ma prawie czarne — stąd różnice na dalekich okręgach.

| t [s] | 0,34 L | 0,8 L | 1,3 L | 1,7 L | 2,3 L |
|---|---|---|---|---|---|
| 0,36 | 255 254 200 → 255 248 195 | 255 241 83 → 255 243 146 | 240 192 55 → 244 217 93 | 208 165 55 → 222 184 74 | 188 157 93 → 182 147 76 |
| 1 | biel → biel | biel → biel | biel → 255 255 254 | 254 255 244 → 255 255 252 | 238 244 211 → 251 250 244 |
| 3,7 | biel → biel | biel → biel | 254 254 209 → 255 253 246 | 246 245 186 → 252 249 235 | 227 224 163 → 239 232 197 |
| 5,7 | biel → 255 255 232 | 255 255 148 → 255 255 235 | 248 224 104 → 244 229 135 | 229 208 90 → 230 208 106 | 190 167 70 → 202 177 94 |
| 7,7 | 255 255 178 → 255 242 133 | 254 216 69 → 253 234 106 | 220 159 40 → 224 170 48 | 181 126 31 → 194 135 45 | 129 86 29 → 149 110 66 |
| 8,7 | 255 236 103 → 254 235 111 | 234 174 40 → 248 206 64 | 165 117 29 → 195 128 39 | 122 82 25 → 153 99 44 | 77 59 23 → 112 88 69 |
| 9,7 | 247 189 52 → 252 231 104 | 184 122 27 → 241 184 52 | 96 66 25 → 153 94 38 | 62 50 24 → 111 76 50 | 36 36 21 → 89 79 76 |
| 10,7 | 175 114 28 → 220 131 34 | 87 63 22 → 170 81 23 | 37 40 26 → 71 49 37 | tło | tło |

Świadome odejścia: pierwsze ~0,2 s po błysku jaśniejsze niż wzór (błysk po ciemnym początku ma uderzyć), pierścień przy
błysku prawie usunięty (jedyną falą jest dysk), chmura ~15% większa niż w tabeli promieni — z porównania plansz.

## Koszt GPU (5120 × 1440, zatrzymany obraz, pary faz z wybuchem / bez na przemian, dolny kwartyl fazy)

Wersja końcowa, 5 par na chwilę; mediana różnicy (kwartyle, skrajne), ms:

| Chwila | Koszt | Kwartyle | Skrajne |
|---|---|---|---|
| dysk 0,3 s od detonacji | 0,11 | 0,10–0,12 | 0,09–0,14 |
| kula 1,1 s od detonacji, z bliska | 0,16 | 0,14–0,19 | 0,14–0,20 |
| plateau 1,5 s, cały kadr | 0,43 | 0,42–0,43 | 0,41–0,44 |
| chmura 5,7 s, cała wysokość kadru | 0,72 | 0,72–0,73 | 0,72–0,74 |
| chmura 8,2 s, cała wysokość kadru | 0,75 | 0,74–0,76 | 0,35–0,80 |
| chmura 5,7 s, zbliżenie × 1,9 | 0,73 | 0,71–0,75 | 0,56–0,78 |
| chmura 8,2 s, zbliżenie × 1,9 | 0,97 | 0,57–0,99 | 0,45–1,01 |

Cel ~0,7 ms trzyma się poza stygnącą chmurą na cały kadr (0,75) i jej zbliżeniem (do ~1,0). Karta była w czasie pomiaru zajęta
w różnym stopniu przez inne programy; chwile z szerokim rozrzutem czytać jako górną granicę.

## Pasy na drugim wybuchu (zgłoszenie użytkownika)

Numer wybuchu szedł do fragmentu zwykłym varyingiem float; dla numeru 1 bywał 0,9999999, a `int()` ucinał go do 0 i część
pikseli czytała wiersze pierwszego wybuchu. Odsetek pikseli odstających od sąsiada nad i pod sobą, trzy wybuchy naraz,
1600 × 900: przed poprawką do 3,5%, po niej 0,17–0,97% (jeden wybuch 0,26–0,28%). Ostatnie ~1% brało się z kratki rozsiewu
głębi — potem węższej i przesuwanej z czasem obrazu.

## Promienie i światło na kadłubach (12-16)

Opis i zasady — reguła `zniszczenia-kadluba`. Koszt promieni „zwykłe” wobec „wyłączone” (`--wrPromienie 1 --wrPomiar 10
--rozm 5120x1440`, obraz zatrzymany, 10 par na przemian, mediana różnicy czasu GPU i ćwiartki):

| chwila | różnica [ms] | ćwiartki |
|---|---|---|
| dysk 0,3 s | 0,125 | 0,09 – 0,15 |
| kula 1,1 s, blisko | 0,05 | −0,02 – 0,08 |
| błysk + 0,3 s | 0,14 | 0,12 – 0,16 |
| zalanie + 1,5 s | 0,13 | 0,12 – 0,15 |
| chmura + 5,7 s | 0,08 | 0,07 – 0,10 |
| chmura + 8,2 s | 0,12 | 0,08 – 0,24 |
| chmura + 5,7 s, blisko | 0,16 | 0,06 – 0,18 |
| chmura + 8,2 s, blisko | 0,04 | 0,02 – 0,05 |

Pomiar zrobiony przy mocy światła kadłubów 100 (światło jest włączone po obu stronach porównania — jego kosztu osobno nie ma).
Próby odrzucone po zrzutach: znacznik w płaskiej płaszczyźnie środka (przecinał kadłub stojącego obok Atlasa — czarny dziób),
barwa mgiełki z rampy stygnięcia (cytrynowa na złotym zalaniu — teraz barwa zalania na 2,2 L), małe źródło 0,4 L w zalaniu (za mocne
cienie przy okręcie zasłaniającym środek — teraz ~1 L).
