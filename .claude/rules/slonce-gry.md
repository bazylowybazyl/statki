---
paths:
  - "src/3d/slonce/**"
  - "src/gra/slonce/**"
  - "tests/slonce.test.mjs"
  - "tests/smugiSlonca.test.mjs"
---

# Nowa gra: Słońce — tarcza, korona, blask, sonda zasłonięcia, znacznik w alfie i smugi

> Reguła obszaru (wydzielona z reguły `planety` 2026-12-15 — limit rozmiaru reguły). Dawne Słońce (kula `DirectSun` z gry 2D,
> „SŁOŃCE GIGANTYCZNE”) zostaje w regule `planety`; cień ciał 3D na okrętach (`src/3d/slonce/cienCial.js`) — reguły `core3d`
> i `gra-3d`. Stan i zasady w czasie teraźniejszym; liczby i A/B — `docs/nowa-gra/SLONCE-2026-12-14.md`,
> `docs/nowa-gra/SMUGI-slonca-2026-12-14.md`.

## Nowa gra: Słońce i blask

- Słowa użytkownika 2026-12-14 (o wzorcu Worldsmith): „tam jest też bardzo fajne słońce — fajnie świeci z daleka i oślepia —
  w naszej grze słońce jest »do kitu«, stara wersja pod 2D”. Kod PRZETŁUMACZONY z GLSL na TSL (utwór zależny — nota i pełna
  licencja MIT, © 2026 Ovidiu Ionescu: `docs/ZASLUGI.md`, sekcja Worldsmith / „Słońce i blask”): `src/render/sky.js`
  (`SUN_FS`, `starAppearance`) i `src/render/post.js` (`lensFlareOf`, `PROBE_FS`, `project`).
- TYLKO za flagą jednego świata (`Core3D.jedenSwiat`, kamera perspektywy): `DirectSun` tworzy `SlonceNowe`
  (`src/3d/slonce/slonceNowe.js`) i przy wariancie „nowe” chowa dawną kulę i pierścień korony (`mesh.visible`, bez przebudowy).
  Core3D buduje blask i kernel sondy tylko przy fladze (`_createPost` — `start.js` ustawia ją zaraz po `init()`, post powstaje
  z urządzeniem): bez flagi (dema, inne strony) „uber” dostaje `blask: null` — WGSL postu bajt w bajt jak przed Słońcem,
  bez pipeline'u compute sondy (strażnik `tests/fxCore3D.test.mjs`).
- TARCZA: kula jednostkowa 384 × 192 na warstwie ring-planet, nieprzezroczysta, zapis głębi (planeta przed Słońcem je
  zasłania, ring za nim nie wychodzi na tarczę), środek w `group.position` (duże liczby na CPU), odsiew kadru włączony. Graf
  (`slonceNowe.tsl.js`): pociemnienie brzegowe wzorca 1 − (0,50; 0,62; 0,78)(1 − μ^0,8) (μ^0,8 przez exp / log), fotosfera
  od ~7 px promienia (płynnie 5–9 px): granulacja z komórek w pokoleniach 19 / 62 / 200 komórek na promień, każde gaśnie
  poniżej ~3 px na komórkę i od `GRANULACJA_PX_MAX` 40–80 px (następne już jest), bez granulacji przy brzegu (μ 0,2–0,35);
  najgęstsze pokolenie szuka komórek 2 × 2 × 2 (`slonceKomorki8`); cętkowanie, plamy z półcieniem i włóknami w pasie
  średnich szerokości (oś obrotu = pion sceny), pochodnie ku brzegowi. Pole plam i niskie oktawy cętkowania liczone
  w WIERZCHOŁKACH. Zegar animacji zawija się co `OKRES_CZASU_SLONCA` (doba gry — szum nie jest okresowy, przeskok raz na dobę).
- KORONA: kwadrat w płaszczyźnie środka Słońca prostopadłej do linii oko → środek (`Matrix4.lookAt`), addytywnie
  (One, One), test głębi bez zapisu — przód kuli zasłania jego środek. Wysokość h = kąt od środka / promień kątowy (z
  położenia w kwadracie i dR = odległość / promień). Pół boku = 1,2 × zasięg tego, co widać (`zasieg` struktury, korona
  zewnętrzna i aureola do 0,002 HDR — `zasiegKorony`), nie dalej niż `KORONA_H` 18 h i 1,3 rad; korona i aureola gasną do
  zera przy brzegu kwadratu (`hMax`). Korona wewnętrzna e^(−8(h−1)), zewnętrzna h^−3,1 ze strugami równikowymi (zgięte
  jednym szumem kierunku — wzorzec: odkształcenie polem szumu) i drobnymi promieniami (szum w (kierunek, log h), tylko do
  `zasieg`), aureola; na dużej tarczy (10–40 px promienia) chromosfera i sześć protuberancji (stałe z haszu) z żywopłotem.
- WYGLĄD Z ROZMIARU (`wygladSlonca`, `slonceWybory.js`): promień kątowy od ~0,004 rad (Neptun przy orbitach ×10) do
  ~0,6 rad (Merkury ×1); rysowany promień ≥ 1,7 px z zachowaniem energii (jasność × (r / r_rys)²), jasność powierzchni
  110 · (0,0047 / r)^1,75 w [`jasnoscMin` 1,1; `jasnoscMax` 60] — wzorzec [1,7; 220] ma bloom ~14 × słabszy: u nas przy
  1,7 duża tarcza była białą plamą bez granulacji, a punkt z Neptuna ×10 (146) plamą, w której znikał okręt; duża tarcza ma
  głębszy odcień (barwa^(1 + 1,9 · duża)).
- RZUT Z KĄTÓW (`rzutTarczy`, czysty, test): kąt środka od osi θc i najbliższego brzegu θn = θc − kąt; środek na kadrze
  w odległości tg(min(θc, 1,48)) / tg(pół FOV), promień = ta odległość − tg(θn) / tg(pół FOV) (koło styczne do
  PRAWDZIWEGO najbliższego brzegu), wygaszenie z odstępu tego brzegu od kadru (`krawedzBlasku`, zapas 0,35 pół wysokości).
  Duża tarcza ze środkiem daleko poza kadrem (Merkury, środek 70° w bok przy 32:9) wchodzi brzegiem — blask, welon
  i sonda są; promień ekranowy z osi i odstęp środka gasiły je do zera.
- BLASK w JEDNYM poście (`blaskSlonca.js`, „uber” — po rulonie, przed nakładką i ACES): poświata od BRZEGU tarczy (wzorzec
  liczy od środka — u nas duża tarcza świeci wokół brzegu; tylko do 4 pół wysokości od brzegu), gwiazda dyfrakcji 6 ramion
  (gaśnie na dużej tarczy), drobne promienie, smuga, odbicia soczewki (każde tylko w swoim kole) i pierścień widma (tylko
  w swoim pasie) — wzorzec; zasłona dużej tarczy (blask owija brzeg) na pikselach tarczy (jasność sceny wobec tarczy)
  i na zasłaniających × widoczność² — okręt przed tarczą zostaje sylwetką, nad planetą przy wschodzie blask pełny; WELON
  (nasze, na całym ekranie): szeroka poświata rosnąca z rozmiarem kątowym (0,05–0,5 rad) — z Merkurego zalewa kadr. Siła
  `silaBlasku(promień kątowy, widoczność, poziom, krawędź)` — czysta, monotoniczna, z sufitem, liniowa w widoczności
  (test). Core3D liczy rzut i siłę po `syncCamera` (`_updateSunGlare`, stan `Core3D.slonceNowe` z `SlonceNowe.update`);
  `SLONCE_STAN.bezBlasku` — tylko narzędzia (pomiar „nowe bez blasku”).
- SONDA ZASŁONIĘCIA (wzorzec `PROBE_FS`): kernel compute(1) dopięty do JEDNEGO `renderer.compute(lista)` bloomu (bez
  passa renderu i celu), 64 próbki tarczy (do 0,78 promienia) w obrazie sceny PO rozwiązaniu MSAA, jasność wobec
  oczekiwanej (radiancja × pociemnienie brzegu), próg 0,2–0,55 — planeta, ring, kadłub przed tarczą (~1) wobec tarczy.
  Od smug (2026-12-14) widoczność próbki = ZNACZNIK TARCZY w alfie (niżej), nie jasność; próbki do 0,97 promienia.
  Głębi nie czyta (cel MSAA — dług „mgła atmosfery za okrętem”, reguła `gra-3d`). Wynik w buforze storage vec4:
  widoczność wygładzona (τ = `sondaTau` 0,08 s — narasta i gaśnie płynnie), ŚRODEK widocznej części (blask ze skrawka
  wschodzącego zza limbu, promień skuteczny R · √widoczność — bez pierścienia nad zasłoniętym środkiem), zmierzona.
  Próbki poza kadrem pominięte, wszystkie poza kadrem — wartość poprzednia. Brzeg za płaszczyzną boczną albo daleko za
  kadrem — bez sondy. ŚRODEK (od przeglądu smug rundy 7): spirala + gęsty PIERŚCIEŃ przy brzegu (64 próbki r 0,9–0,99,
  waga 0,3 — trafia skrawek cieńszy niż 0,15 R), próbki poza kadrem liczone do środka jako widoczne (tarcza w połowie za
  krawędzią — źródło nie ucieka do kadru), po klatce bez widoczności (zmierzona 0) środek wprost — wschód z przeciwnej
  strony bez dojazdu ze starego miejsca; widoczność (blask) dalej tylko ze spirali w kadrze. Lustro CPU `sondaCpu`.
- ZNACZNIKI W ALFIE (nowa gra): tarcza nowego Słońca (nieprzezroczysta, własny `fragmentNode` — three wymusza alfę 1
  tylko w zwykłym potoku materiału) pisze w alfę celu sceny `ZNACZNIK_TARCZY` (−1024), a sfera nieba kamer 3D (tylko przy
  `jedenSwiat` — `createSkySphereMeshMaterial(U, { alfa })`, bez flagi WGSL bajt w bajt jak przed znacznikiem — test ze skrótem
  wzorca z main, `tests/helpers/nieboWgsl.mjs`) `ZNACZNIK_PUSTKI` (−128,
  `slonceWybory.js`), a kwadrat TŁA ZA SŁOŃCEM (`materialTlaZaSloncem`, płaszczyzna środka Słońca, test głębi bez zapisu,
  kolor (Zero, One), alfa (One, Zero), pół boku = tarcza + 1,1 × zasięg mgiełki smug; głębia ŚCIŚLE mniejsza — przy Słońcu daleko przód kuli i płaszczyzna środka kwantują się do tej samej głębi) ustawia znacznik pustki na
  nieprzezroczystym ZA Słońcem — ciało po drugiej stronie nie rzuca klina w poświacie (alfa nie zna głębi). PLANETY liczą swoją stronę
  same: `alfaCiala()` w materiale kuli i w pełnej pokrywie Wenus (`zaSloncem.tsl.js`, uniform `SLONCE_OD_OKA` z `SlonceNowe.update`,
  w = 0 poza nową grą). Test głębi tego nie rozstrzyga: krok głębi to odległość² / (bliska · 2²⁴), przy orbitach ×600 Słońce znad Ziemi ma
  krok 240 tys. km, a cała orbita Merkurego (203 tys. km) mieści się w dwóch krokach, więc na nocnej stronie zostawały rzędy czarnych
  kresek. Kwadrat zostaje dla reszty i jest odsunięty od oka o 8 kroków, bo sam rzut w float32 gubi z daleka do 1,7 kroku na kwadracie
  i tyle samo na kuli, a wtedy nadpisywał ciało stojące PRZED Słońcem. Chmury planet nie zmieniają
  alfy celu (Zero, One). Księżyce i ringi zostają przy kwadracie: z tej odległości to pojedyncze piksele. MIEJSCE PUNKTU CIAŁA względem oka
  tylko z `WIDOK_CIALA` (`cienCial.js`), nigdy z `positionView`: materiały ciał mają własny `vertexNode` (głębia), a wtedy three odtwarza je
  z rzutu i ze 100 tys. km myli się o 14 tys. km. Znacznik nie działał, a cień ciał (`sunVisibility({ wlasnaKula })`) kładł na dziennej
  stronie planety jej własny cień w czarnych plamach. Jedna siatka
  na warstwach PASSÓW CIAŁ 3 / 5 / 6 (planety, poświaty, ring-planety), w każdym pierwsza wśród przezroczystych
  (`renderOrder` −1000), po nieprzezroczystych passa. Skutek (świadomie, bez głębi przezroczystych nie da się lepiej):
  przezroczyste z passów 5 / 6 (atmosfery planet z ringiem) zasłaniają częściowo; przezroczyste z passa planet (pierścień
  Saturna, atmosfery zwykłych planet, poświaty limbu) w zasięgu kwadratu NIE zasłaniają — kasują je kwadraty passów 5 / 6
  (kadr `18-saturn`: pierścień w mgiełce bez cienia, poza zasięgiem kwadratu — zasłona; przejście leży tam, gdzie
  mgiełka jest już ~0, więc bez szwu w obrazie). Wszystko
  nieprzezroczyste przed Słońcem nadpisuje alfę swoją (1), addytywne (korona — alfa 0, dysze, pociski,
  atmosfera) dokładają kilka jednostek, zwykłe mieszanie daje a = α + znacznik · (1 − α), MSAA — część piksela. Widoczna
  część TARCZY = clamp((1 − a) / (1 − ZNACZNIK_TARCZY)) (`widocznoscZAlfy`: niebo daje ~0,06 — pod progiem `naDysku`);
  PUSTKA piksela (nic nie zasłania źródła — niebo albo tarcza; `pustkaZAlfy(a, ρ)`): poza tarczą clamp((1 − a) /
  ((1 − ZNACZNIK_PUSTKI) · 0,8)) — zapas 0,8: do ~100 jednostek alfy dokładanej addytywnie (ok. 100 warstw emiterów
  o alfie 1 na warstwę — iskry, cząstki, dysze) na niebie nie udaje zasłony, dym α — pustka ~1 − α; W RZUCIE TARCZY skala znacznika
  tarczy (jak `widocznoscZAlfy`) — kadłub na części próbek MSAA albo dym przed tarczą to ułamek, nie „pusto” — poza pasem
  `PUSTKA_BRZEG_PX` 1,5 px przy brzegu (przejście 1 px, liczone W PIKSELACH z promienia rzutu): tam piksele mieszają
  tarczę z niebem i zostaje skala nieba, więc bez zasłon P = 1 dokładnie także przy tarczy kilku pikseli (tarcza
  ≤ ~2,5 px ma wszędzie skalę nieba; test lustra 1,7 / 3 / 6 / 18 px, kadr `3-czysty-neptun`). Kula ognia i gęsty dym wybuchu bomby czytają się jako zasłona (pustka ~0 — podgląd kadru
  `17-bomba`): świadomie, ognisty obłok przed Słońcem zasłania poświatę. Tarczę czytają sonda
  i `naDysku`, pustkę — maska smug i sylwetka w „uber” (z SUROWEJ alfy sceny — w `sceneColor.a` „uber” jest już bloom).
  „Uber” daje na wyjście max(a, 1) (`zastosujBlaskSlonca`, poza gałęzią blasku): przed znacznikami alfa za niebem była
  zawsze ≥ 1. Bloom (rozmycia piszą alfę 1) i kilwater (czyta rgb) znaczników nie widzą; czynników mieszania z alfą
  celu (DstAlpha) w `src/3d` nie ma (stan 2026-12-15; `DstAlpha = One` kwadu wybuchu niżej tylko dodaje). Nowy materiał rysowany w passach świata, który pisze alfę bez
  mieszania: nieprzezroczysty — 1 (zasłania), tło — znacznik pustki; bez nieba (sfera schowana, czyste 0) wszystko
  czyta się jako zasłona.
- PRZESUNIĘCIE ZA WYBUCHEM REAKTORA (promienie wybuchu, reguła `zniszczenia-kadluba`): w trakcie wybuchu jego kwad odejmuje 16
  (`PRZESUNIECIE_WYBUCHU`) od alfy wszystkiego, co leży ZA wybuchem — nieprzesunięte stoi przed nim. Każdy odczyt znacznika
  Słońca idzie przez `alfaBezWybuchu(B, a)` (smugiSlonca.js; lustro `bezPrzesuniecia`): pod progiem −7 dodaje
  `B.uPrzesWybuchu` (16 w renderze z wybuchem, inaczej 0 — te same liczby co bez promieni). Nowy czytelnik alfy sceny woła to samo.
- SMUGI („god rays”, `src/3d/slonce/smugiSlonca.js`; słowa użytkownika 2026-12-14: „patrzę na słońce, przed kamerą jest
  statek — chcę mieć piękne shafty”; 2026-12-15 o wachlarzu rundy 5: „nie ma ich, ruszę lekko kamerę i jest dużo, ale
  jakby w 2D, a nie 3D” — ODRZUCONE: wzór promieni z szumu po kącie przyklejony do Słońca, włączany progiem; nie wraca):
  CIEŃ BRYŁY W PRZESTRZENI EKRANU w stałej, słabej MGIEŁCE, jeden model, dwa poziomy siły. ŹRÓDŁO (`zrodloSmug`): środek
  WIDOCZNEJ części tarczy z sondy (`sondaW.yz`, wygładzony) i PEŁNY promień tarczy; promienie maski idą od widocznego
  skrawka (wschód zza limbu bez czarnych wcięć po bokach; tarcza schowana — korona 1,5 / 2 R wokół miejsca, gdzie
  znikła, wychodzi nad krawędź). MASKA BIEGUNOWA wokół źródła (`SMUGI_MASKA` 1024 kąty × 128 promieni: 32 liniowo w tarczy, reszta
  logarytmicznie do końca mgiełki, ln ρ końca liczony w shaderze z promienia źródła), 3 kernele compute na liście `extra`
  passa compute bloomu (po sondzie): (1) PUSTKA E z 6 odczytów alfy sceny wzdłuż promienia teksela (poza kadrem —
  pusto); (2) PRZEPUSZCZALNOŚĆ: źródło = tarcza + ciasna korona — średnia ważona (`zrodloWagi`) iloczynów
  pustki od startów `zrodloStarty` 1 / 1,5 / 2 R (wagi 1 / 1 / 0,8); start 1 × średnia pustki tarczy wzdłuż kąta ważona
  polem (ρ), zasłona w tarczy wchodzi do iloczynu z wagą rosnącą od ½ R do brzegu, starty korony miękkie (`zrodloMiekkosc` ½ R);
  „w tarczy”, waga zasłony w tarczy i starty korony liczą się z ρ względem PRAWDZIWEJ tarczy (kanał g maski), nie
  z koła wokół przesuniętego źródła — półksiężyc nieba za brzegiem to droga (antena tam daje cień jak przy całej tarczy) — obiekt przechodzący brzeg
  albo start przyciemnia promień stopniowo, nie w 1–2 px; co zasłonięte za startem, zostaje w cieniu do końca promienia;
  kanały: ostry, średnie sąsiednich kątów ±1,2° i ±7°, w — średnia pustki tarczy; do bufora kątów
  (`slonceSmugiZaslona`) — t POCZĄTKU ZASŁONY (ostre T < 0,9); (3) STAN: zasłonięta część tarczy (64 kąty), wygładzona
  (zasłona `naTarczy` blasku). Lustro CPU `profilTCpu` / `odczytTCpu`, `rhoZT` / `tZRho`. „Uber” (`smugiWUber`): T
  w pikselu z PÓŁCIENIEM Z GEOMETRII — odległość od początku zasłony na promieniu piksela (`polcienOd` 0,06 → ±1,2° do
  0,22 → ±7° od 0,3 do 0,9 pół wysokości kadru): tuż za masztem ostra linia, dalej rozmywa się w mgiełce; własna pustka
  piksela (sylwetka). (a) Poświata, drobne promienie i welon blasku × (1 − ciemne · e^(−odl. / zasięg klinów) · (1 − N))²
  — ciemne kliny; `ciemne` gaśnie z wygaszeniem za kadrem mocniej niż mgiełka (zasłona ucięta krawędzią kadru nie robi
  cienia ramy). (b) MGIEŁKA o STAŁEJ sile (tylko poziom i widoczne źródło — bez obecności zależnej od zasłonięcia, która
  pulsowała przy ruchu kamery): `mgielka(re)` (ogon e^(−re / 0,35) + rdzeń e^(−re / 0,07), do zera 1,5–2 pół wysokości) ×
  barwa Słońca × `jasne` × T × pustka² piksela (nie na kadłubie, nie w tarczy), sufit 1 HDR. Poziomy (`POZIOMY_SMUG`):
  subtelne — mgiełka 0,12 HDR, kliny 0,65; mocne — 0,28 / 0,92 (gwiazdy i mgławica czytelne; cienie widać dzięki
  kontrastowi). Czysty widok przy włączonych smugach NIE jest już kryterium (mgiełka stała); „wyłączone” — obraz dokładnie
  jak bez smug (kernele nie idą). Siła `silaSmug` (poziom, wygaszenie za kadrem jak blask, gaśnie przy promieniu rzutu
  0,55–1,3 pół wysokości). Przełącznik „Smugi Słońca: wyłączone / subtelne / mocne” (`slonceSmugi`, na żywo, DOMYŚLNIE
  MOCNE — decyzja sesji smug 2026-12-15). Rozgrzewka `Core3D: smugi Słońca (compute)`. Podgląd narzędzi
  `Core3D.smugiPodglad` = 1 (R 1 − N, G N) / 2 (pustka sceny z alfy). Bez flagi jednego świata nic z tego nie powstaje.
  Kamera ZABLOKOWANA (40° od pionu) Słońca nie widzi — leży ~25° nad górną krawędzią kadru; smugi są w kamerze wolnej.
  Liczby i braki: `docs/nowa-gra/SMUGI-slonca-2026-12-14.md`.
- PRZEŁĄCZNIKI (decyzja użytkownika 2026-12-14 — wariant do oceny = przełącznik w grze): „Słońce: dawne / nowe”,
  „Blask Słońca: słaby / średni / mocny”, „Barwa Słońca: dzisiejsza / cieplejsza / pomarańczowa” i „Smugi Słońca: wyłączone / subtelne / mocne” (na żywo, panel F2) — wpisy `src/gra/slonce/przelaczniki.js`, rejestruje je moduł
  `src/gra/slonce/modul.js` (przed panelem w `MODULY_GRY`; zapisany wybór działa od pierwszej klatki), stan w
  `slonceWybory.js` (`SLONCE_STAN`; domyślnie nowe, średni, cieplejsza — decyzja użytkownika 2026-12-14: „nowe, średni jest
  OK, słońce mogłoby być troszkę mocniej pomarańczowe, bo jest trochę za białe”).
- BARWA (`BARWY_SLONCA`, `slonceWybory.js` — JEDNO źródło dla tarczy, korony, blasku i welonu): `baza` (liniowa, szczyt 1;
  dzisiejsza 1 / 0,92 / 0,85 = wzorzec, cieplejsza 1 / 0,80 / 0,58, pomarańczowa 1 / 0,66 / 0,36), `glebia` (duża tarcza
  z bliska: baza^(1 + glebia · duża); 1,9 / 1,0 / 0,5 — cieplejsze mniej, żeby z bliska nie zejść w czerwień) i `poKrzywej`.
  LUMINANCJA tarczy (Rec. 709) każdej barwy = luminancja dzisiejszej tego samego rozmiaru (`wygladSlonca` mnoży barwę —
  czerwień bywa > 1): barwa przesuwa odcień, nie przyciemnia tarczy, bloomu ani korony (bez tego −11% / −24%).
  Sama barwa w HDR NIE wystarcza: ACES gry ścina każdy kanał osobno, więc tarcza jaśniejsza niż ~3 HDR (z Ziemi i dalej
  przy skali ×10) i najbliższy blask wychodzą czysto białe w każdej barwie. BARWA PO KRZYWEJ (`barwaTarczyPoKrzywej`,
  `blaskSlonca.js`; „uber” PO krzywej tonów, przed sRGB, waga z gałęzi blasku): piksel przy tarczy (do ~3 promieni od
  brzegu, × widoczność z sondy, × siła blasku — smoothstep(0; 0,25; siła + welon): gaśnie razem z blaskiem przy brzegu
  kadru, bez skoku), mający PRZED krzywą barwę Słońca (MASKA „to Słońce”: odchylenie zieleni i błękitu wobec barwy do
  ~0,12 pełne, od ~0,3 zero — tarcza, jej bloom, blask i welon tak, biały kadłub, błysk, smuga, dysza, białe jądro wybuchu,
  niebieski limb — nie), wypalony (najjaśniejszy kanał 0,7 → 0,97) i bielszy niż barwa Słońca MNOŻY się przez
  barwę (`uBlaskKolor`) — mnożenie zostawia różnicę tarcza / blask tuż przy niej, jądro wypalone we wszystkich kanałach
  dostaje barwę o 40% bliżej bieli (gorący środek w cieplejszym blasku — ta sama barwa na tarczy i blasku zlewała je
  w plamę), a piksel, który barwę już ma (duża tarcza z bliska, ~1 HDR), nie dostaje jej drugi raz (z tym tarcza
  z Merkurego wychodziła płaskim pomarańczem bez granulacji). Dzisiejsza ma `poKrzywej` 0 — obraz jak przed
  przełącznikiem. Uniform `uBlaskTarcza` (gaszony z resztą blasku w `_updatePostUniforms`) — zmiana barwy bez pipeline'u;
  `uBlaskAB` — A/B narzędzi (2 = bez maski i wygaszania, jak przed rundą 2 przeglądu; scena `slonce`, `--barwyR2 1`). Tryb
  narzędzi „nowe bez blasku” wyłącza cały post Słońca, także barwę po krzywej — tarcza jest w nim biała (tylko pomiar kosztu).
  Liczby barw w zrzutach: `docs/nowa-gra/SLONCE-2026-12-14.md`, „Runda 3: barwa”. Narzędzia przełączają przez hak `window.__gra.slonce.ustaw`
  (rejestr, jak panel), bez parametru adresu.
- Planeta 21 z atmosferą i chmurami Atlasa trafia na warstwę 6. Niebo z chmurami (kolejność 10)
  zapisuje alfę po `SlonceNoweTloZa`. Jego głębia leży za horyzontem terenu i przed tarczą,
  żeby zasłona dotyczyła jednocześnie koloru, sondy i smug. Nie ustawiaj Z = 1 dla tej płaszczyzny.
  Sprawdzenie z perspektywy gruntu w `atlas-planeta21.mjs --ladowanie --lawica`.
- Światło sceny bez zmian: kierunek i barwa światła słońca, cienie, strona dzienna planet i atmosfera liczą się z tego
  samego środka co tarcza; przełącznik „Barwa Słońca” zmienia tylko obraz Słońca (tarcza, korona, blask), nie światło
  na okrętach i planetach. Kokpit i znaczniki (DOM) leżą nad blaskiem.
- Rozgrzewka: wpis `Słońce nowe i dawne (jeden świat)` (warstwa 6, kamera perspektywy) — tarcza i korona nowego oraz kula
  i pierścień dawnego Słońca WSZYSTKICH żywych egzemplarzy (dawne jest ukryte od pierwszej klatki, a przełącznik „dawne”
  nie może kompilować w klatce); kernel sondy — `Core3D: sonda Słońca (compute)` przy poście (tylko przy fladze).
  Narzędzie liczy pipeline'y synchroniczne po przełączeniach nowe ↔ dawne i każdej sile blasku (ma być 0).
- KOSZT (stan przyjęty przez sesję prowadzącą 2026-12-14): Słońce w kadrze z Ziemi przy 5120 × 1440 +0,36 ms GPU wobec dawnego
  (blask ~0,12, tarcza i korona ~0,24; cel ~0,3 ms — przekroczony, przyjęty), poza kadrem bez różnicy; tabela z kwartylami:
  `docs/nowa-gra/SLONCE-2026-12-14.md`, „Runda 2”. Korona zostaje z 3 oktawami strug i promieni (decyzja: nie tniemy
  wyglądu dla ~0,06 ms). DŹWIGNIA NA PÓŹNIEJ: korona w połowie rozdzielczości (kwadrat korony do własnego celu ½ × ½
  i złożenie — dziś nie zrobione).
- DŁUGI (przegląd 2026-12-14): (dług „sonda porównuje kolor” zdjęty znacznikiem tarczy w alfie) przy promieniu tarczy < ~3 px blask może lekko pulsować przy ruchu kamery (próbki trafiają między piksele); przy
  rozdzielczości dynamicznej granulacja i jasność małej tarczy lekko się zmieniają (próg w px i promień minimalny
  z rozmiaru bufora); DUŻA TARCZA TUŻ ZA BRZEGIEM KADRU (Merkury ×1, środek ~86° w bok): blask i welon biorą
  źródło ze środka widocznej części z sondy, a gdy wszystkie próbki są poza kadrem, sonda trzyma wartość poprzednią — przy
  obrocie kamery w tę stronę poświata potrafi mieć twardą pionową krawędź w pół kadru (zrzut
  `.tmp/slonce/r2-po/20-slonce-x1-r2-brzeg-przed.png`, przegląd rundy 2 barwy; do poprawki w rundzie blasku); stan Słońca
  (`SLONCE_STAN`) żyje po stronie strony — do workera renderu w migawce (notatka `AGENT:` w `slonceWybory.js`); zasługi w paczce wydania — reguła `electron-wydanie`.
- Jak sprawdzić: `node --test tests/slonce.test.mjs`; zrzuty `node scripts/webgpu/gra-zrzuty.mjs --sceny slonce
  [--query orbity=10] [--rozm 5120x1440] [--bezKosztu 1 | --tylkoKoszt 1 | --tylkoBarwy 1] [--rundy N]` (trzy barwy z Ziemi,
  Wenus, Merkurego, Jowisza i przy kamerze zablokowanej — `*-barwa-*`, położenie tarczy w `raport.sceny.slonce.wyniki.barwy`;
  pary dawne / nowe z Merkurego,
  Ziemi, Jowisza, Neptuna; Merkury bokiem; kamera zablokowana; wschód zza Ziemi z odczytem sondy; za ringiem; za kadłubem;
  poziomy blasku; pipeline'y po przełączeniach (także barw); czytelność DOM — panel F2, kokpit i znaczniki planet przy tarczy, blask średni / mocny, `dom-*`; koszt GPU / CPU w JEDNYM przebiegu — warianty dawne / nowe / nowe bez
  blasku na zmianę, mediana i kwartyle); odczyt sondy w stronie (narzędzia, bufor storage) `new Float32Array(await
  Core3D.renderer.getArrayBufferAsync(Core3D._blask.bufor))` — [widoczność, środek x, y, zmierzona], liczniki
  `Core3D.slonceStats`. Pomiary i zrzuty: `docs/nowa-gra/SLONCE-2026-12-14.md`. SMUGI: `node --test tests/smugiSlonca.test.mjs`;
  `node scripts/webgpu/gra-zrzuty.mjs --sceny smugi [--query orbity=10] [--rozm 5120x1440] [--smugiBezKosztu 1 |
  --smugiTylkoKoszt 1] [--smugiRundy N]` (za burtą Atlasa: część tarczy, cała, obok; wschód zza Ziemi; za krawędzią kadru;
  przez ring; dziobem; krawędź kadłuba z bliska i z daleka; zza Bellatora — każdy wyłączone / subtelne / mocne, podglądy;
  seria 8 klatek przesuwu okrętu przez tarczę z odczytem stanu; obrót kamery 8 klatek; pipeline'y po przełączeniach;
  koszt GPU wył. / mocne na zmianę, liczniki `Core3D.smugiStats`).
- PRZEŁĄCZNIK „Smugi Słońca” JEST TYMCZASOWY (zasada z `AGENTS.md`): czeka na decyzję użytkownika po obejrzeniu wersji „cień
  bryły” (w `main` od 2026-12-15) — który poziom zostaje na stałe (oba to jedna technika, różnią się jasnością mgiełki; rekomendacja
  sesji: „mocne”) i czy jasność mgiełki wystarcza (0,28 HDR; zapas do 0,35). Po decyzji poziom staje się stałą, wpis znika z panelu.
  NIE WRACAJ do wachlarza promieni z szumu po kącie (użytkownik: „nie ma ich, ruszę lekko kamerę i jest dużo, ale jakby w 2D, a nie 3D”).
