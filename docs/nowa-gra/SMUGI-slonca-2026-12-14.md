# Smugi Słońca („god rays”) — nowa gra (2026-12-14)

Słowa użytkownika: „system cieniowania i shaftów — patrzę na słońce, przed kamerą jest statek — chcę mieć piękne shafty”,
„efekciarsko i AAA”. Stan i zasady: reguła `planety`, § „Nowa gra: Słońce i blask”, akapit SMUGI. Kod:
`src/3d/slonce/smugiSlonca.js` (kernele, odczyt w „uber”), `src/3d/slonce/blaskSlonca.js` (wpięcie w blask),
`src/3d/slonce/slonceWybory.js` (`POZIOMY_SMUG`, `SMUGI_TUNE`, `silaSmug`, `zasiegSmug`, `pierscienSmug`,
`sumaSmugBezZaslon`), `src/3d/core3d.js` (`_updateSunGlare`, `_renderPost`, rozgrzewka), przełącznik
`src/gra/slonce/przelaczniki.js` (`slonceSmugi`).

## Co zrobione

- Tylko nowa gra (`Core3D.jedenSwiat`, perspektywa, Słońce nowe zgłoszone w klatce). Bez flagi nie powstaje nic: ani
  kernele, ani tekstury, ani gałąź w „uber” (smugi budują się w `_createPost` razem z blaskiem, który bez flagi jest `null`).
- 4 kernele compute w JEDNYM passie compute bloomu (lista `extra`, po sondzie zasłonięcia): maska zasłonięcia i trzy
  przebiegi rozmycia promieniowego. Żadnych nowych passów renderu, celów ani composerów.
- MASKA (¼ bufora sceny): O = pokrycie tarczą × (1 − widoczność). Pokrycie liczone z kąta między kierunkiem piksela
  a kierunkiem do Słońca (atan2 iloczynu wektorowego i skalarnego) — dokładne także dla tarczy daleko od osi, gdzie koło
  `rzutTarczy` wystaje bokami poza prawdziwą tarczę (tam koło dawało fałszywe zasłony). Widoczność: 4 odczyty sceny na
  teksel (siatka NaN / Inf), jasność wobec jasności tarczy z pociemnieniem brzegu, próg 0,12–0,4 i GÓRNY próg 1,7–2,6.
  Zasłony liczą się tylko w zewnętrznym pierścieniu tarczy (ρ ≥ 0,6 dla tarczy ≥ 12 tekseli promienia, płynnie do całej
  tarczy przy ≤ 3 tekselach).
- ROZMYCIE: próbki w s + (p − s) · e^(−t), przebiegi z krokiem Λ/8, Λ/64, Λ/512 po 8 próbek — złożenie to 512 próbek
  równo w t ∈ [0, Λ), bez pasów i bez szumu (bez jittera — nic nie pełza w ruchu). Przebieg z maski czyta tylko próbki przy
  tarczy. Λ = ln(najdalszy róg kadru / promień) + 0,25, w [1,5; 7].
- Suma bez zasłon jest ANALITYCZNA (Gb: część próbek trafiająca w pierścień), więc N = 1 − Ob / Gb wynosi dokładnie 1, gdy
  nic nie zasłania — zwykły widok Słońca bez „dziury” i bez zmian w poświacie.
- „Uber”: poświata (`glare`), drobne promienie i welon × (1 − ciemne · (1 − N)) × (1 − ciemne · Z), gdzie Z to piksel
  w tarczy, ciemny wobec tarczy (pełna rozdzielczość) — okręt przed tarczą jest ostrą, ciemną sylwetką (zdjęty dług
  „okręt na tle tarczy dostaje blask” z `SLONCE-2026-12-14.md`), od jego końców i nadbudówek rozchodzą się kliny cienia
  w poświacie. Jasne snopy: Rb = Gb − Ob × barwa Słońca × siła × zanik od brzegu (skala 0,25 · R + 0,25 pół wysokości),
  × 0,3 → 1 z zasłonięciem tarczy z sondy (wygładzonym w czasie — snopy narastają, gdy okręt wchodzi na tarczę).
- Siła: `silaSmug(poziom, R, kraw)` — subtelne (jasne 0,3, ciemne 0,65), mocne (0,7; 0,92); wygaszenie za kadrem jak blask;
  tarcza zalewająca kadr (promień rzutu 0,55 → 1,3 pół wysokości) — gaśnie płynnie (Merkury ×1 bokiem: ~0,25).
- Przełącznik w grze „Smugi Słońca: wyłączone / subtelne / mocne” (panel F2, na żywo, domyślnie mocne). Wyłączone —
  kernele nie idą, gałąź „uber” za uniformem pominięta.
- Rozgrzewka: `Core3D: smugi Słońca (compute)` (pusty przebieg na teksturach 1 × 1 przy poście). Pipeline'y synchroniczne
  po przełączeniach smug, wariantu i blasku: 0 (scena `smugi`, ×1 i ×10).
- Tekstury `rgba16float` (`StorageTexture`, jak bloom compute) idą za rozmiarem `composerTarget` (`przygotuj(W, H)`
  w `_renderPost` — `setSize` i liczba wątków kerneli przy zmianie).
- Podgląd narzędzi: `Core3D.smugiPodglad = 1` (R — zasłonięcie rozmyte × 4, G — jasne snopy, B — suma bez zasłon) i `= 2`
  (jasność sceny wobec środka tarczy / 2; zielone — poniżej progu).

## Liczby

- Koszt (Chrome headless, 5120 × 1440, Słońce z Ziemi ×1 w kadrze z okrętem, wyłączone / mocne na zmianę na tej samej
  stronie, 8 rund × 5 próbek, mediana `Core3D.gpuComputeMs` — pass compute bloomu z kernelami smug):
  - maska w ½ bufora: 0,74 → 1,40 ms (+0,66 ms) — ponad budżet 0,3 ms;
  - maska w ¼ bufora (stan domyślny): 0,71 → 0,81 ms (+0,10 ms);
  - Słońce poza kadrem: 0,51 / 0,39 ms — kernele nie idą (różnica to szum).
  Czas GPU całej klatki ma kwartyle 3–16 ms (maszyna dzielona z innym podagentem) — liczby orientacyjne; czas compute jest
  stabilniejszy. Wybór ¼: smugi są rozmyte promieniowo, a sylwetka liczy się w pełnej rozdzielczości w „uber”.
- Stabilność (obrót kamery o 0,03° na klatkę, 8 klatek, średnia różnica sąsiednich klatek 0–255 na kanał): ×1 bez smug
  ~2,65, mocne ~2,60; ×10 bez ~3,66, mocne ~3,68 — smugi nie dokładają migotania.
- Λ w kadrach: ×1 (Ziemia, promień rzutu ~0,44 pół wysokości) ~1,8; ×10 (~0,04) ~4,2.

## Znane braki

- Maska porównuje KOLOR (głębi celu MSAA nie da się czytać): rzecz o jasności w przedziale tarczy (np. słabo świecąca
  dysza, kilwater) liczy się jako tarcza, a plamy słoneczne i ciemne szczeliny granulacji mogą dać drobne kliny przy dużej
  tarczy (próg dobrany tak, by w zrzutach ich nie było).
- Rzecz przed tarczą POZA kadrem nie rzuca klinów (maska zna tylko kadr); okręt na krawędzi kadru przed Słońcem tuż za
  krawędzią — klin urywa się na krawędzi.
- Przy małej tarczy (skala ×10, promień ~18–30 px) smugi są słabe — nie ma czego gasić (poświata mała, bez welonu);
  efekt widać głównie jako ciemną sylwetkę i krótkie snopy.
- Kadłub poza tarczą przy jej brzegu dostaje poświatę wg promienia do pierścienia; w tarczy sylwetka jest ciemna — przy
  bardzo dużej tarczy widać na kadłubie granicę „w tarczy / poza tarczą” (słabą).
- Smugi to zjawisko obrazu (soczewka / oko), bez ośrodka — nie rysują się na tle przed okrętem bliżej niż tarcza w sensie
  głębi; to samo dotyczy blasku.

## Zrzuty

Scena `smugi` narzędzia `scripts/webgpu/gra-zrzuty.mjs` (`--out .tmp/smugi/x1`, `--query orbity=10 --out .tmp/smugi/x10`,
koszt `--rozm 5120x1440 --smugiTylkoKoszt 1`): `30-smugi-x<skala>-<kadr>-<wylaczone|subtelne|mocne>.png`, podglądy
`*-podglad1.png` / `*-podglad2.png`, seria `*-obrot-*`.
