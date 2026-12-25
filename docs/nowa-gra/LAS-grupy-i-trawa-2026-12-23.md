# Gęsty las i trawa bez granicy na Planecie 21 — rozpoznanie i projekt (2026-12-23)

Prośba użytkownika po demie „Nanite Forest” (`threejs-nanites`, kod MIT): „ten las nawet fajny, ale nie podoba mi się
draw distance trawy – za szybko jej nie widać”. Stan dzisiejszy: reguła `planeta-seamless`, `LAS-po-horyzont-2026-12-21.md`.

Oznaczenia: [Z] zmierzone, [K] przeczytane w kodzie, [S] szacunek do sprawdzenia na karcie.

## 1. Dziś

Narzędzie: `node scripts/webgpu/las21-gra.mjs --pomiar --czesci`. RTX 5080, 2560 × 1440, pełna ostrość, 10% najkrótszych
klatek w ms. Karta była dzielona z inną sesją, więc różnice poniżej ok. 0,2 ms to szum [Z].

| Kadr | Cała planeta | Bez drzew 3D | Bez obrazków drzew | Bez trawy | Bez roślin |
|---|---|---|---|---|---|
| `grunt`, oko 2 m, łąka po las | 5,50 | 5,43 | 5,28 | 5,41 | 5,28 |
| `zmierzch`, oko 2 m, łąka | 4,31 | 4,31 | 3,94 | 4,25 | 3,86 |
| `nisko`, oko 12 m, łąka | 6,02 | 5,80 | 5,64 | 5,52 | 5,50 |
| `korony`, oko 25 m, las | 5,88 | 5,93 | 5,66 | 5,65 | 5,50 |
| `lot120`, oko 120 m | 5,55 | 5,72 | 5,54 | 5,42 | 5,29 |
| `lot300`, oko 300 m, łąka | 5,37 | 5,50 | 5,26 | 5,25 | 5,04 |
| `las300`, oko 300 m, las | 5,49 | 5,37 | 5,37 | 5,62 | 5,13 |
| `wys2000`, oko 2 km | 5,14 | 5,12 | 4,81 | 5,16 | 4,97 |

- Wszystkie rośliny razem kosztują 0,2–0,5 ms. Reszta to chmury, grunt i niebo. Na ładniejszy las jest miejsce.
- W pełnej grze (`--gra`, kadr `lot120`) narzędzie działa, bez błędów i kompilacji w klatce, ale czasy skakały od 4,9 do 9 ms
  przez inne programy na karcie. Porównanie w pełnej grze trzeba powtórzyć przy wolnej karcie.
- Z 120 m widać łuk na ok. 700 m: bliżej stoją kępy, dalej jest gładka plama. Barwa gruntu już się prawie zgadza, zdradza go
  faktura.
- DALEKA TRAWA NIE STOI NA NARYSOWANYM GRUNCIE. Siatka gruntu gubi z odległością drobne nierówności (na 860 m odstęp
  wierzchołków ma 13–19 m), a korzenie liczy `probka` z pełną rzeźbą. Rozjazd (rms) rośnie do 0,3–0,4 m na 172 m,
  1,2–2,3 m na 860 m i ponad 5 m na 3 km, razy waga rzeźby 0,3–0,9 [Z, teren syntetyczny]. Kępa ma 0,4–1 m, więc część
  tkwi pod gruntem, a część wisi. Samo zwiększenie zasięgu nic by nie dało.
- Las jest rzadki: pień co ok. 16 m, między koronami widać łąkę. Korona z bliska to 110 kartek po ok. 3 m.
- Jedna `probka` na procesorze trwa 1,8 µs [Z].

## 2. Jak robi to demo [K]

- Trawa: cztery pierścienie źdźbeł do 16, 40, 90 i 200 m, oczka po 9–72 cm. Od 90 do 160 m barwa źdźbeł przechodzi w barwę
  gruntu, a na 200 m trawa się kończy. Pierścienie dzielą te same źdźbła, dalsze są rzadsze i szersze. Źdźbło wyrasta
  stopniowo według własnego losu. Dopiero to usunęło autorowi „linię widoczną tylko w ruchu”.
- Drzewa: kora w grupach po 128 trójkątów, każda uproszczona o połowę na poziom, brzegi grup zablokowane. Liście to kartki,
  których nie da się upraszczać: każdy poziom zostawia połowę kartek i powiększa je tak, żeby zasłaniały tyle samo co przedtem
  (rośnięcie do równego POLA zalewało korony).
- Wybór na karcie: drzewo (kadr, zasłonięcie), potem grupa (błąd na ekranie, kadr, zasłonięcie), rysunek pośredni. Poniżej
  ok. 20 px drzewo zamienia się w obrazek, każde w innym miejscu.
- Zasłonięcie pomaga przy gruncie (−1,5 ms), z góry nie. Wyłącza się powyżej 150 m.
- Koszt u autora (RTX 4070 Ti, 1920 × 1080): drzewa 1,6 ms przy gruncie, 4,8 ms nad koronami przy 7,5 mln trójkątów.
  Dlatego jego gęstości kartek nie bierzemy.

## 3. Projekt

### Trawa (pierwsza, osobna całość)

| | Dziś | Nowe |
|---|---|---|
| źdźbła | do 172 m, od 120 m wszystkie naraz maleją | do ok. 170 m, od 40 m coraz rzadsze i szersze, każde znika w innym miejscu |
| kępy | do 860 m, od 600 m wszystkie maleją | jw., w pasie 100–900 m |
| szerokie kępy | brak | 600–3000 m, coraz rzadsze i szersze |
| dalej | gładki kolor łąki | grunt z barwą, jasnością, ziarnem i falą wiatru trawy, po horyzont |

- Powyżej 1,3 km kępa ma przy 1440 wierszach poniżej 1 px wysokości, więc dalej rozstrzyga grunt, a nie geometria.
- Jedna funkcja barwy i światła dla źdźbła i dla gruntu. Podmuch rozjaśnia oba w tej samej fazie, więc fala biegnie bez szwu.
- Korzeń niesie wkład drobnych oktaw w dwóch pasmach. Wierzchołek odejmuje to, czego siatka z tej odległości nie rysuje, i roślina
  stoi na narysowanym gruncie. To samo dla drzew.
- Cień chmury liczony w wierzchołku źdźbła, nie w pikselu.
- Siew zostaje na procesorze. Nowy pierścień to ok. 900 korzeni na sekundę przy 300 m/s, z pomiarem stoku ok. 0,02 ms na klatkę
  przy 240 kl/s [S].

### Drzewa

- Trzy odmiany buka z Easy Tree od nowa: 3500–4000 kartek po 0,6–0,8 m i gałęzie, razem ok. 8–10 tys. trójkątów (dziś 1260).
  Wypiek istniejącym skryptem w Blenderze, nic nie trzeba pobierać. Atlas obrazków wypieczony z nowych modeli.
- Grupy po 128 trójkątów, ok. 7 poziomów, próg 1–1,5 px. Pełny model do ok. 130 m, dalej coraz grubszy, geometria do
  ok. 1,6–2 km (dziś 0,5–0,8 km), obrazki do 6,9 km, potem las w pikselu gruntu jak dziś.
- Las ok. 2,5 raza gęstszy w środku płatu, żeby korony się stykały. Skraje i polany zostają, gdzie są. Gęstość wchodzi też do
  obrazków i do `dalekiLas.js`, tylko w nowym wariancie.
- Moduł `src/3d/odsiew/`: budowa poziomów (kora przez meshoptimizer bez `Prune`, kartki przez krycie), wybór w kernelach,
  rysunek „instancja = grupa”. Bez wiedzy o lesie. Sklejanie indeksów dla ringu opisuje `projekt-grupy.md` sesji Nanite,
  poziomy i kernel wyboru są wspólne.
- Zasłonięcie z głębi poprzedniej klatki tylko nisko (do ok. 150 m).

### Co zostaje

Dzisiejszy las w całości, jako druga opcja przełącznika. Wspólne dla obu: siew płatami, mapy cienia koron, chmury kończące
marsz na liściu, mgła, `dalekiLas.js`.

### Koszt [S]

| | Dziś | Cel przy 2560 × 1440 |
|---|---|---|
| łąka, oko 2–120 m | 0,2–0,5 ms | do 0,8 ms |
| las przy gruncie | 0,3–0,4 ms | do 1,5 ms |
| tuż nad koronami (najgorszy) | 0,4 ms | do 2,5 ms |

Trójkątów w kadrze nad koronami ok. 2–3 mln. Gdy pomiar przekroczy cel, rośnie próg błędu i skraca się zasięg geometrii, zanim
ucierpi gęstość. Przełącznik „Płynność nad planetą” dostaje ten próg jako kolejny stopień.

## 4. Kolejność i sprawdzanie

1. Trawa z przełącznikiem F2, ocena użytkownika. 2. Modele i grupy. 3. Wybór na karcie, gęstość, obrazki. 4. Zasłonięcie.
- Granicę trawy mierzy profil jasności i faktury łąki w funkcji odległości: nie może mieć skoku. Do tego lot nisko nad łąką.
- Przeskoki drzew: różnica kolejnych klatek lotu wobec samego przesunięcia obrazu.
- Pomiar dawne / nowe na zmianę w jednym uruchomieniu, na końcu w pełnej grze.

## 5. Trawa — zrobione (2026-12-23, `trawa.js`, F2 „Trawa na Planecie 21”)

Zasady: reguła `planeta-seamless`, „NOWA TRAWA”. Różnice wobec projektu z § 3:
- Kępy sięgają 760 m zamiast 900 (tańszy siew), szerokie kępy od 270 m do 3,2 km.
- Wybór kęp poszedł od razu na kartę: siew co 6,4 m daje 73 tys. korzeni, za dużo na przepisywanie bufora przy każdym obrocie kamery.
- Runo nie ma własnego siewu, bo to był najdroższy fragment dawnej trawy. Niskie źdźbła stoją w siatce kępy.

### Granica w ruchu

Średnia zmiana obrazu (0–255) między klatkami lotu co 2 m, w pasmach odległości. `las21-gra.mjs --lot 16 --krok 2`, 1600 × 900 [Z].

| Oko 120 m | 140–190 | 190–260 | 260–350 | 350–480 | 480–650 | 650–900 m |
|---|---|---|---|---|---|---|
| dzisiejsza | 13,5 | 16,6 | 17,6 | 14,3 | 6,8 | 0,8 |
| nowa | 11,0 | 9,7 | 8,4 | 5,7 | 3,2 | 2,7 |

Dzisiejsza trawa mieni się najmocniej tuż przed końcem, a potem zmiana spada 20 razy. Nowa słabnie równo.
Przy oku na 12 m dzisiejsza ma skok na 100 m (z 8,6 do 13,7), nowa idzie od 8,1 przez 10,4 do 10,7.

### Czas karty

RTX 5080, 2560 × 1440, lekka strona, wersje na przemian, 10% najkrótszych klatek (mediana) w ms [Z].

| Kadr | Nowa | Dzisiejsza | Różnica |
|---|---|---|---|
| `grunt`, 2 m | 5,46 (5,63) | 5,51 (5,81) | −0,05 |
| `nisko`, 12 m | 5,78 (5,95) | 5,95 (6,01) | −0,17 |
| `lot120` | 6,00 (6,10) | 5,52 (5,73) | +0,48 |
| `lot300` | 5,71 (5,88) | 5,29 (5,61) | +0,42 |
| `las300` | 5,63 (5,81) | 5,63 (6,20) | 0,00 |

Cel z § 3 (łąka do 0,8 ms) jest dotrzymany. W pełnej grze przed ostatnimi poprawkami: +0,20 ms (`nisko`) i +0,35 ms (`lot120`).

### Ocena na ślepo

Fable 5.2 i Astra 6.3 dostali cztery pary (2, 12, 120 i 300 m) w losowej kolejności. Oboje w każdej parze wybrali nową. W dzisiejszej
oboje wskazali łuk końca trawy na 120 i 300 m, w nowej nikt nie znalazł granicy (ocena „brak granicy”: 8 / 10 u obojga).
Najsłabiej wypadły źdźbła z bliska (5 i 4 / 10) i zbyt jednolita murawa. Po ocenie doszły: zgięte i cieńsze źdźbła, płaty bujniejszej
i wyższej trawy, postrzępione brzegi suchych łat, półcień w lesie. Tej wersji krytycy już nie widzieli.

Recenzja kodu (Astra) znalazła m.in. porzucanie rozpoczętych płatów w szybkim locie i gołą łąkę po przełączeniu F2. Poprawione, z testem.
Zostawione: okno 11 × 11 płatów nie obejmuje całego koła tuż przy biegunie (tak samo jak w dawnej trawie), a grunt nie ma odpowiednika
kęp w kanionach i na tundrze.

### Procesor (siew w locie, Node, teren z testu, ms na klatkę przy 240 kl/s) [Z]

| | 300 m/s | 1000 m/s |
|---|---|---|
| dzisiejsza (źdźbła, kępy, runo) | 0,61 | 2,09 |
| nowa (trzy piętra) | 0,51 | 1,73 |

Obie są rozłożone przez `zegarSiania`, więc w szybkim locie siew się spóźnia, zamiast zabierać klatkę. Pod spóźnionymi kępami leży
grunt w tej samej barwie, więc nie widać pustego brzegu.

## 6. Drzewa — zrobione (2026-12-24, `gestyLas.js`, F2 „Las na Planecie 21”)

Decyzja użytkownika 2026-12-25: gęsty las zostaje w grze razem z kosztem karty podanym niżej. Dzisiejszy las jest dalej pod F2.

Zasady: reguła `planeta-seamless`, „GĘSTY LAS”. Różnice wobec projektu z § 3:
- Drzewo ma ok. 1750 kępek po dwie gałązki zamiast 3500–4000 kartek, a na najdalszym poziomie 14. Pełny model kończy się przy
  ok. 100 m, geometria między 1,24 a 1,62 km.
- Próg błędu to 2 px. Zrzuty przy 1 i 2 px w skali 1 : 1 nie różnią się na oko, a grup w kadrze jest trzy razy mniej.
- Kora upraszcza się z rur gałęzi (mniej boków, mniej pierścieni, cienkie gałązki znikają), bez meshoptimizera.
- Zasłonięcia z głębi nie ma. Zamiast niego płaty i grupy idą od bliskich do dalekich.
- 42 pnie w zagajniku 63 m zamiast 16. Ta sama gęstość w obrazkach i w lesie w pikselu gruntu.

### Czas karty [Z]

RTX 5080, 2560 × 1440, trawa „Nowa”, lasy na przemian, 10% najkrótszych klatek (mediana) w ms. Pipeline'ów w klatce 0.

| Kadr | Gęsty | Dzisiejszy | Różnica |
|---|---|---|---|
| `grunt`, 2 m | 5,56 (5,70) | 5,42 (5,60) | +0,14 |
| `nisko`, 12 m | 6,04 (6,21) | 5,80 (5,93) | +0,24 |
| `korony`, 25 m | 6,78 (6,96) | 5,85 (6,00) | +0,93 |
| `lot120` | 6,39 (6,56) | 5,78 (5,86) | +0,61 |
| `las300` | 7,14 (7,27) | 5,61 (5,65) | +1,53 |
| `wys2000` | 6,00 (6,14) | 5,28 (5,32) | +0,72 |
| pełna gra, `nisko` | 6,39 (6,54) | 5,59 (5,76) | +0,80 |
| pełna gra, `korony` | 7,83 (8,01) | 6,01 (6,20) | +1,82 |
| pełna gra, `lot120` | 6,21 (6,38) | 5,48 (5,75) | +0,73 |

Dzisiejszy las sam kosztuje 0,2–0,7 ms (§ 1), więc najgorszy kadr mieści się w celu 2,5 ms, a łąka w pełnej grze jest na jego granicy.
Kosztują piksele zajęte przez drzewa, nie trójkąty: obrazki rosną wprost z liczbą drzew, a wygładzanie krawędzi nic nie dokłada.
Kernele mieszczą się w szumie. Karta była dzielona z innymi sesjami.

### Przeskoki w locie [Z]

Reszta zmiany między klatkami lotu nisko nad łąką (co 6 m) po odjęciu ruchu obrazu, w blokach 32 × 24 px z drzewami:

| | mediana | 90% | 99% |
|---|---|---|---|
| dzisiejszy | 0,27 | 1,24 | 2,44 |
| gęsty | 0,19 | 0,89 | 1,41 |

Nad lasem (300 m, co 12 m) oba są równe (99%: 0,90 i 0,87). Zmiana obrazu w pasmach odległości nie ma skoku.

### Procesor [Z]

Siew w locie 300 m/s: drzewa 12 ms i zagajniki 3 ms na sekundę lotu, w porcjach przez `zegarSiania`. Mapa cienia koron najwyżej ok. 0,4 ms
w klatce, w której się składa.

### Ocena na ślepo

Fable 5.2 i Astra 6.3 dostali pięć par (2, 12, 25, 120 i 300 m, trawa dzisiejsza) w losowej kolejności. Oboje w każdej parze wybrali gęsty las,
z różnicą 2–3 na 3. Całość ocenili na 5 i 6 / 10. Wytknęli jednolity dywan z góry, skraj jak szpaler, słaby cień pod drzewami, sterczące
gałęzie, strzępy liści nad koronami i jasne pnie w dali. Na to odpowiadają: drzewostany co kilkaset metrów, młode drzewa i pojedyncze
pnie przed skrajem, mocniejszy cień, gałęzie w cieniu liści, kurczenie się kartek widzianych z boku, ciemniejsze dalekie pnie. Tej wersji
krytycy już nie widzieli. Nie ma krzewów ani podszytu.

Recenzja kodu (Astra) znalazła m.in. cień z płatów w trakcie siewu, NaN w przesunięciu mapy cienia, oba lasy w jednej klatce i zagajniki ucinane
na stromiźnie. Poprawione. Zostawione: dosiewanie na oczach po skoku w odległe miejsce, okno przy biegunie, pojedyncze dalekie
obrazki bez drzewa z bliska przy rzekach i granicy śniegu.
