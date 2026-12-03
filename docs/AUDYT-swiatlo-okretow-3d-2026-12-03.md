# Audyt: światło okrętów 3D w grze a rendery Cycles (2026-12-03)

Cel: obraz modeli okrętów z Blendera (Bellator, flagowiec, niszczyciel, fregata TN) w grze bliżej renderów Cycles
sesji modeli, bez wyraźnego kosztu klatki. Baza: ton paneli i AO z `COLOR_0` (gałąź `claude/goofy-faraday-736118`,
commit 162d3d31). Prototypy: gałąź `claude/dazzling-goodall-cffa32`, moduł `src/3d/ships3d/shipLight3D.tsl.js`.

## 1. Jak świeci scena Blendera, a jak gra

Scena renderów (np. `.tmp/blender/pancernik-tn/scena.py`, tak samo flagowiec):

| | Blender (Cycles) | Gra (przed zmianą) |
|---|---|---|
| Słońce | SUN 8,5 W/m², ciepłe (1; 0,87; 0,70), kąt 1,2° (miękki brzeg), elewacja 33–38°, kontra 3/4 do kamery | `DirectionalLight` 1,45 (0xffeedd), elewacja ~49° (2600 / 3000 od kamery w stronę słońca), z mapą cienia 4096 px |
| Wypełnienie | świat dla promieni rozproszonych: (0,42; 0,46; 0,60) × 0,07; „Odbicie” 0,30 chłodne od spodu, „Kontra” 0,45 | mapa otoczenia PMREM × 3,5 (ciemny gradient, chłodny pas, ciepła plama w STAŁYM kierunku), AmbientLight 0x1b2c80 × 0,5 + biały 0,02, fioletowe słońce Core3D 0,1 |
| Odbicia | świat dla promieni połysku: ku górze ciepły i jasny (1; 0,90; 0,78) × 0,87, ku dołowi chłodny ciemny × 0,12 | ta sama mapa otoczenia co rozproszone — ciemna, niebieskawa ku górze |
| Cienie | śledzenie promieni: cień własny nadbudówek, wież, płyt; AO i odbicia międzyobiektowe | modele NIE rzucają cienia (brak `castShadow`), dostają tylko cień stacji / planet z mapy słońca i maskę słońca (planety, ring, sylwetki kadłubów) |
| Krzywa tonów | AgX, look „High Contrast”, ekspozycja +0,5 EV | ACES gry (Narkowicz bez ÷0,6), sRGB |

Skutek w grze (zrzuty `tnPancernik_z2`, `gracz_z1` sesji tonu): kadłub jednolicie jasnoszary, ściany w słońcu i w cieniu
prawie tej samej jasności, nadbudówki nie cieniują pokładu, metal ciemny. Proporcja klucz : wypełnienie — Blender ~30 : 1
(8,5 × 1,41 kontra ~0,3 wypełnienia), gra ~1,7 : 1 (słońce 1,45 kontra mapa otoczenia 3,5 na całej półkuli).

## 2. Krzywa tonów: ACES gry kontra AgX High Contrast

Wartości sRGB (0–255) tej samej liniowej jasności (AgX three r183 z lookiem kontrastu 1,4 i ekspozycją ×1,414):

| liniowo | ACES gry | AgX HC |
|---|---|---|
| 0,01 | 12 | 6 |
| 0,03 | 38 | 42 |
| 0,18 | 141 | 150 |
| 0,60 | 214 | 217 |
| 1,0 | 232 | 235 |
| 2,0 | 245 | 248 |
| pancerz TN × 0,15 | 93, 86, 74 | 105, 98, 87 |
| pancerz TN × 1 | 214, 210, 200 | 217, 212, 204 |

Na szarościach i bieli pancerza obie krzywe różnią się o kilka poziomów; AgX ma głębszą czerń i łagodniej odbarwia
nasycone światła. Płaskość obrazu NIE bierze się z krzywej tonów. Zmiana krzywej obejmuje CAŁY obraz gry (planety,
efekty, bloom), a niebo tła jest wypiekane pod odwrotność ACES (`src/3d/skybake/skyGameColor.js` — obraz → tekstura →
obraz) — po zmianie zmieniłoby wygląd. Prototyp: `?ton=agx`, `Core3D.setToneMapping({ mode, exposure, contrast })`.

## 3. Najważniejsze odkrycie: przy Ziemi okręty stoją w cieniu planety

Zrzuty, na których kadłuby wyglądają płasko i szaro (sesja tonu `tnPancernik_z2`, `gracz_z1`; moje pierwsze A/D),
powstały przy Ziemi — w miejscu startu gry. Tam maska słońca (`sunShadowMask.js`, tarcza Ziemi) daje widoczność słońca 0:
materiał nie dostaje światła bezpośredniego WCALE, świeci tylko mapa otoczenia (chłodna, bez kierunku). Test w workerze
(`scripts/webgpu/swiatlo-okretow-gra.mjs`): przy Ziemi zmiana siły słońca 0 → 3 nie zmienia obrazu (różnica 0,1 / 255), w głębi
przestrzeni zmienia go całkowicie (59 / 255). W słońcu (głąb przestrzeni) biel TN jest ciepła i z cieniowaniem — dużo bliżej
renderów Blendera niż kadry spod Ziemi.

Wniosek: dla „wyglądu jak w Cycles” liczą się dwa przypadki osobno — okręt w słońcu (klucz, cienie, odbicia) i okręt w cieniu
planety (samo wypełnienie). Sceny Blendera mają tylko pierwszy.

## 4. Propozycje (prototypy za flagami adresu)

| # | Zmiana | Flaga | Obraz | Koszt | Ryzyko pipeline'ów |
|---|---|---|---|---|---|
| 1 | Proporcja klucz / wypełnienie — tylko materiały modeli: słońce × 1,5, rozproszone z mapy otoczenia × 0,45, odbicia × 1,5, otoczenie sceny × 0,45, część AO na słońcu 0,6 (szczeliny między płytami); w cieniu planety wypełnienie jak dziś (`mix(1, fill, sunVisibility)`) | `?statkiSwiatlo=1` | w słońcu wyraźniejsze płyty i szczeliny, jasność pokładu podobna; w cieniu planety bez zmian | kilka mnożeń i dwie próbki maski słońca na piksel | brak: uniformy grupy renderu, jeden program na wariant grafu |
| 2 | Niebo odbić jak w scenach Blendera (ciepłe jasne ku górze, chłodne ku dołowi) | `?statkiNiebo=1` | metal i stal z ciepłym połyskiem | 0 (ta sama PMREM raz przy starcie) | brak: ta sama tekstura i program |
| 3 | Cień własny: marsz promienia ku słońcu po mapie wysokości modelu (rzut z góry, komórka = długość / 1024; 20 próbek, półcień ~1,7°) — tylko światło słońca | `?statkiCien=1` | nadbudówki i stopnie płyt cieniują pokład | GPU: 20 próbek tekstury na piksel kadłuba w słońcu (pomiar niżej); najmniejszy LOD bez cienia | brak: bramka uniformem, tekstura per model (`teksturaObiektu`) |
| 4 | Światło efektów na modelach (siatka świateł gry: błyski luf, trafienia, wybuchy, dysze rakiet) | `?statkiSiatka=1` | błyski i wybuchy oświetlają kadłuby | GPU: pętla po światłach komórki na pikselu kadłuba (zależy od liczby świateł) | brak: bramka `gridLightsGate` w `lightGrid.js` |
| 5 | AgX High Contrast w poście | `?ton=agx` | cały obraz: głębsza czerń, łagodniejsze nasycone światła; niebo tła inne | kilkanaście działań na piksel | brak: gałąź za uniformem w „uber” |

Mapa cienia słońca dla modeli (zamiast mapy wysokości) — odrzucona w prototypie: łapacz cienia passa gry
(`Core3D.shadowCatcher`, płaszczyzna z = −2, bez testu głębi, rysowana po nieprzezroczystych) kładłby cień okrętu na
jego własny pokład; do tego każdy okręt w kadrze to dodatkowy rysunek w passie cienia (~15–25 µs CPU). Mapa wysokości
nie zna wież gry (rzucają cień tylko bryły modelu) i deformacji skóry (cień liczony w pozycji spoczynku).

Oświetlenie wolumetryczne: sceny Blendera go nie mają (świat bez objętości) — nie ono robi różnicę. Maska słońca
(smugi cienia planet, ringu i kadłubów na tle) już jest; tanich dodatków dla zbliżenia do Cycles nie ma.

## 5. Wyniki A/B

Zrzuty: `node scripts/webgpu/swiatlo-okretow-gra.mjs [--gleboko 1] --kadry gracz@0.5,gracz@1,tnPancernik@2 --warianty '<JSON>'`
(render w workerze, wygląd ustawiany w module workera, świat na pauzie — warianty jednego kadru na tej samej pozie),
katalogi `.tmp/swiatlo/final-gleboko` (głąb przestrzeni, słońce) i `.tmp/swiatlo/final-ziemia` (start przy Ziemi, cień planety).
Warianty: A — dziś; B — proporcja (słońce × 1,5, wypełnienie × 0,45, odbicia × 1,5, AO na słońcu 0,6) + niebo Blendera (UWAGA: przełączanie
nieba w biegu w narzędziu nie działało — wszystkie warianty na zrzutach miały DAWNE niebo; niebo Blendera ustawione od startu
wartościami wprost przepalało kadłub na biało, po skali × 0,2 nieocenione);
C — B + cień własny; D — C + słońce na modelach 35°; E — D + AgX.

- W słońcu: B ≈ A o podobnej jasności, wyraźniejsze płyty i szczeliny; C dokłada cienie rzucane (wieża flagowca na pokład,
  stopnie płyt, barbety), D wydłuża je (35° jak w scenach Blendera) — największa zmiana w stronę Cycles; E (AgX) ≈ D.
- W cieniu Ziemi: A = B = C = D (bez słońca nie ma czego cieniować; wypełnienie celowo bez zmian).
- Pipeline'y synchroniczne: 0 (strona i worker) we wszystkich przebiegach.
- Cień własny: punkt pod nawisem (ściana pochylona na zewnątrz, ściana pod szerszym dachem) leży w kolumnie mapy wysokości —
  bez poprawki cała ściana od strony słońca była czarna; marsz liczy zasłonę dopiero od wyjścia promienia z własnej kolumny.

Koszt (`scripts/webgpu/koszt-klatki.mjs`, 1920 × 1080, tryb off; warianty przełączane uniformem w tej samej stronie):

| Scena | A | cień własny | światło efektów | proporcja | AgX |
|---|---|---|---|---|---|
| kosmos (flagowiec na cały kadr, zoom 1) — CPU / GPU [ms] | 0,67 / 0,424 | 0,675 / 0,424 | 0,675 / 0,424 | 0,66 / 0,423 | 0,66 / 0,431 |
| bitwa-duza (120 okrętów, zoom 0,1) — CPU / GPU [ms] | 3,18 / 1,22 | 3,27 / 1,25 | 3,12 / 1,22 | 3,11 / 1,43* | — |

\* bitwa idzie w czasie rzeczywistym, okna wariantów przypadają na inne chwile walki (GPU okien 0,6–2,4 ms) — różnice ±0,2 ms
GPU i ±0,5 ms CPU to szum; proporcja to same mnożniki uniformów. Gałąź bez prototypów (162d3d31, `--root`) kontra gałąź
z prototypami wyłączonymi uniformami — CPU 2,94 / 2,76 ms kontra 2,63 / 2,88 ms, GPU 0,76 / 0,76 kontra 0,61 / 0,77 ms
(po dwa przebiegi na przemian) — bez różnicy ponad szum.

## 6. Rekomendacja i decyzja

Decyzja użytkownika (2026-12-03): „D lepiej wygląda” — wariant D jest domyślny (dawny wygląd: `?statkiSwiatlo=0`), z dawnym niebem
odbić — takim, jakie miały oceniane zrzuty (niebo Blendera: `?statkiNiebo=1`, do oceny);
„cień planety = czarno, kadłub czarny i oświetlany tylko przez światła własne” — osobna sesja (kadłub w cieniu planety).


1. Włączyć domyślnie D bez AgX: proporcja światła na modelach (słońce × 1,5, wypełnienie × 0,45 tylko w słońcu, odbicia
   × 1,5, AO na słońcu 0,6), niebo odbić scen Blendera, cień własny z mapy wysokości, słońce na modelach na 35°. Koszt
   w granicy szumu, 0 nowych pipeline'ów w grze.
2. AgX — nie: na szarościach i bieli TN prawie to samo co ACES gry, a zmienia cały obraz (niebo wypiekane pod ACES).
3. Światło efektów na modelach (siatka świateł) — osobny krok: koszt przy wyłączonej bramce 0, obraz z wybuchami jeszcze
   nieoceniony na zrzutach (wymaga sceny bitwy z kamerą przy okręcie).
4. Okręty w cieniu planety (start przy Ziemi) — tu żaden z kroków nic nie zmienia; propozycja na później: kierunkowe
   chłodne „światło od planety” (jak „Odbicie” w scenach Blendera) tylko w cieniu — kilka działań na piksel.
5. Oświetlenie wolumetryczne — nic nie dokładać (sceny Blendera go nie mają).
