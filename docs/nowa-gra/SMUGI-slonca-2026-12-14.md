# Smugi Słońca („god rays”) — nowa gra (2026-12-14)

Słowa użytkownika: „system cieniowania i shaftów — patrzę na słońce, przed kamerą jest statek — chcę mieć piękne shafty”,
„efekciarsko i AAA”. Stan i zasady: reguła `slonce-gry`, akapity ZNACZNIKI W ALFIE i SMUGI. Kod:
`src/3d/slonce/smugiSlonca.js` (kernele, odczyt w „uber”), `src/3d/slonce/blaskSlonca.js` (wpięcie w blask),
`src/3d/slonce/slonceWybory.js` (`POZIOMY_SMUG`, `SMUGI_TUNE`, `silaSmug`, `ksztaltSmug`), `src/3d/core3d.js`
(`_updateSunGlare`, `_renderPost`, rozgrzewka), przełącznik `src/gra/slonce/przelaczniki.js` (`slonceSmugi`).

## Poprawki przeglądu rundy 7 (2026-12-15, przed scaleniem)

- BLOKUJĄCE — zasłona w „półksiężycu”: przy źródle przesuniętym do skrawka koło ρ < 1 obejmowało niebo za brzegiem
  prawdziwej tarczy i zasłona tam liczyła się jak na tarczy (antena 0,15–0,45 R za brzegiem: T = 1 aż do ρ = 1, potem
  skok). Teraz maska zapisuje ρ względem prawdziwej tarczy (kanał g); „w tarczy”, waga zasłony w tarczy, starty korony
  i T = 1 w tarczy w „uber” liczą się z niej. Lustro CPU: antena w półksiężycu 0,286 tuż za sobą wobec 0,287 przy całej
  tarczy (0,643 po pierwszej poprawce, bo starty korony szły od przesuniętego źródła), bez skoku na łuku.
- Sonda: pierścień 64 próbek przy brzegu do środka, środek wprost po klatce bez widoczności, próbki poza kadrem
  widoczne dla środka (lustro `sondaCpu`, testy: limb 0,95 R, wschód z przeciwnej strony, tarcza w połowie za kadrem).
- Drobne: opis nagłówka (6 odczytów, bez „obecności”), nieużywany import, stan czyta widoczność tarczy z ostatniego
  teksela (przy źródle przesuniętym tarcza sięga dalej niż ρ = 1).
- Kadry (`.tmp/smugi-r8/`, „przed” — `.tmp/smugi-r8-przed/`, `.tmp/smugi-r8b*/`, 5120 × 1440 — `.tmp/smugi-r8-5k*/`):
  `20-kadlub-60` przed / po — różnica subtelna (cień przy prawej nadbudówce wyraźniejszy, łuna nad pokładem lekko
  słabsza); seria wschodu z przeciwnej strony (`wschod-przeciw-0…7`) — scena nie odtworzyła wcięć także „przed”
  (przypadek pokrywa test 2D); pipeline'y synchroniczne 0; testy obszaru 72 / 72.

## Runda 7 (2026-12-15) — cienkie cienie, źródło tarcza + korona, stała mgiełka, przegląd rundy 6 — stan obecny

Ocena sesji prowadzącej po rundzie 6: model przyjęty (`R6-7-dziob` najlepszy); słabe — nad pokładem gładka brązowa mgła bez
struktury, przy tarczy tuż za krawędzią światło znika prawie całkiem, poświata „oddycha” z obecnością zależną od
zasłonięcia. Przegląd kodu rundy 6 — dwa błędy blokujące (czarne wcięcia przy wschodzie zza limbu; skok, gdy obiekt
przechodzi brzeg tarczy od środka) i pięć nieblokujących.

- PÓŁCIEŃ Z GEOMETRII: kernel zapisuje na kąt początek zasłony (pierwszy teksel z ostrym T < 0,9); „uber” miesza kanały
  z odległości piksela OD ZASŁONY (ostry do 0,06, ±1,2° do 0,22, ±7° 0,3–0,9 pół wysokości kadru) — maszt daje linię,
  która rozmywa się dopiero daleko.
- ŹRÓDŁO = TARCZA + CIASNA KORONA: średnia ważona iloczynów pustki od startów 1 / 1,5 / 2 R (wagi 1 / 1 / 0,8; dobrane
  serią płynności: 1 / 0,6 / 0,35 — 24%, 1 / 0,85 / 0,65 — 19%, 1 / 1 / 0,8 — 18%; szersze miękkie starty 0,9 R — 28%,
  gorzej), start 1 × widoczność tarczy wzdłuż kąta (ważona polem), w tarczy zasłona wchodzi do iloczynu z wagą rosnącą od
  ½ R, starty korony miękkie (½ R). Środek źródła = środek WIDOCZNEJ części tarczy z sondy, promień pełny (przegląd,
  pkt 1: wschód bez czarnych wcięć; tarcza schowana — korona nad krawędzią); skala pustki dalej z prawdziwej tarczy
  (inaczej niebo przy skrawku czytało się jako zasłona — ciemny pierścień, złapany na kadrze 15).
- MGIEŁKA STAŁA: siła tylko z poziomu (mocne 0,28, subtelne 0,12 HDR) × T; obecność zależna od zasłonięcia usunięta.
  Kryterium „0 pikseli przy czystym widoku” dla włączonych smug odwołane; „wyłączone” = obraz bez smug — przy okazji
  znaleziony i poprawiony przeciek: po przełączeniu na „wyłączone” mgiełka zalewała cały kadr (uSila.x nieodświeżane,
  domyślny wynik smugWUber); bramka na „smugi w tym renderze” i gaszenie uSila.x co render.
- PRZEGLĄD RUNDY 6, nieblokujące: (3) ciemne kliny × wygaszenie za kadrem jeszcze raz — zrobione; (4) 6 próbek na teksel
  (było 4) — zrobione; (5) D ważone polem (ρ) — zrobione; (6) `uKier`, `uPosw` usunięte, JSDoc poprawiony; `uKsztalt.x/z`
  zostają zerami (jeden wektor), `sD[k]` jest teraz używane dla każdego sąsiada (źródło na kąt); (7) testy liczbowe:
  limb 0,3 / 0,5 / 0,8 R nad środkiem — T obok skrawka > 0,9 pod 8–40°; obiekt przechodzący brzeg od środka — największy
  skok T 0,15 na krok 0,04 R.

- Liczby rundy 7 (×10 1600 × 900 — `.tmp/smugi-r7h/`; 5120 × 1440 — `.tmp/smugi-r7-5k/`): pipeline'y synchroniczne 0.
  SERIA PŁYNNOŚCI (|mocne − wył.| luminancji na piksel, 16 klatek od „Słońce wyraźnie nad okrętem” do „tarcza i korona
  całe za pokładem”): 9,32 9,13 8,93 8,70 8,46 8,19 7,90 7,59 7,26 7,04 6,92 6,79 4,67 2,31 0,67 0,07 — największy skok
  25% maksimum (cel ≤ 15% NIE osiągnięty): tarcza z koroną do 2 R chowa się na ~2 R drogi = 4 krokach kamery (9,5 px,
  tarcza 36 px). Korona 4 startów (do 3,2 R) dawała 19%, ale maszt przy tarczy przepuszczał 2/3 światła (słabsze cienie
  — zrzut `1-czesc`) — wybrane 3 starty. DRYF małego okrętu od środka tarczy przez brzeg (16 klatek): 0,302–0,329,
  największy skok 6,9%. WSCHÓD (widoczna część tarczy 0,04–0,63): mgiełka wokół skrawka pełna, bez wcięć (`wschod-0…9`).
  KOSZT 5120 × 1440 (maszyna spokojniejsza: kwartyle wąskie; wył. / mocne na zmianę, 10 rund × 5 próbek, Słońce w kadrze):
  czas klatki 1,101 [1,052–1,140] → 1,127 [1,101–1,171] ms (+0,026), `gpuComputeMs` 1,212 → 1,277 ms (+0,065); poza kadrem
  bez różnicy. Cienkie maszty przy tarczy: w 5120 × 1440 cień wieży nadbudówki wyraźny, cienka antena — słabo (leży w pasie
  startów korony, przepuszcza ~½ światła).
- Testy: obszar (smugi 19/19, słońce, niebo, Core3D, przełączniki, AGENTS) zielone; pełny zestaw 5970 / 10 czerwonych —
  te same 10 co na main.

## Runda 6 (2026-12-15) — cień bryły w przestrzeni ekranu i mgiełka

Słowa użytkownika (do dwóch zrzutów z gry, poziom „mocne” rundy 5): „coś jest nie tak ze smugami — nie ma ich, ruszę lekko
kamerę i jest dużo, ale jakby w 2D, a nie 3D — widzisz?”. Zrzut 1: Słońce całe tuż nad Atlasem — zero smug; zrzut 2:
kamera odrobinę niżej, tarcza dotyka nadbudówki — pełny wachlarz ~40 szprych dookoła, także pod kadłub, kolisty „stempel”.

- ODRZUCONE I USUNIĘTE: promienie wyłaniania rundy 5 (bufor kierunków, szum po kącie, fazy, uniformy, testy) i jasne snopy
  szczelin z rund 2–4. Przyczyny (odtworzone w narzędziu, kadry `19-uzytkownik-a/-b`, seria płynności): (1) SKOK — obecność
  z progu zasłonięcia, a siła kierunku pełna wszędzie, gdzie widać tarczę: muśnięcie tarczy włączało cały wachlarz
  (seria „przed”: 0 0 0,009 0,19 0,56 1,17 2,08 3,09 3,57 4,25 5,57 2,22 …, największy skok 60% maksimum); (2) PŁASKOŚĆ
  — szprychy z szumu przyklejonego do ekranowej pozycji Słońca, niezależne od kształtu okrętu, wychodzące też zza
  kadłuba po drugiej stronie, kończące się na jednym promieniu.
- MODEL (jeden, dwa poziomy siły): przepuszczalność drogi P = Π pustki od brzegu tarczy na zewnątrz (co zasłonięte, zostaje
  w cieniu do końca promienia), półcień z uśrednienia P sąsiednich kątów rosnący z odległością; źródło = widoczna część
  całej tarczy (stan; najpierw D(θ) wzdłuż kąta — przy chowaniu tarczy za pokład skok 41% maksimum w jednej klatce,
  z widocznością całej tarczy 29,5%); MGIEŁKA (ogon e^(−re / 0,35) + rdzeń przy tarczy, do zera na 1,5–2 pół
  wysokości) × P × pustka² piksela; ciemne kliny w poświacie blasku z tego samego P; obecność mgiełki 1 − e^(−z / 0,05)
  z zasłoniętej części mgiełki ważonej jej jasnością — bez progów. Domyślnie „mocne” (mgiełka 0,45 HDR), „subtelne” 0,18.
- Czysty widok = nic w zasięgu mgiełki (~2 pół wysokości kadru — prawie cały kadr): kadry `3-czysty` i `3-czysty-neptun`
  z okrętem schowanym. Przy Neptunie kwadrat „tło za Słońcem” nadpisywał znacznik tarczy (przód kuli i płaszczyzna
  środka w tej samej 24-bitowej głębi) → tarcza „zasłonięta” w 0,5% → mgiełka na całym kadrze; poprawione ściśle
  mniejszą głębią kwadratu (stan z Neptuna: 0,00018 / 0,00002, 0 pikseli różnych).

- Liczby rundy 6 (×10, 1600 × 900 — `.tmp/smugi-r6d/`; ×1 — `.tmp/smugi-r6d-x1/`; 5120 × 1440 — `.tmp/smugi-r6d-5k/`):
  czysty widok 0 pikseli różnych (Ziemia ×10, ×1, 5120; Neptun ×10 R 3,8 px — wył. / subtelne i wył. / mocne);
  pipeline'y synchroniczne po przełączeniach 0; SERIA PŁYNNOŚCI (16 klatek kamery od „Słońce wyraźnie nad okrętem” do
  „całe za kadłubem”, dodana jasność na piksel mocne − wył.): 12,73 12,35 11,91 11,40 10,83 10,19 9,47 8,70 7,90 6,85
  4,61 0,87 0 0,01 0,01 0,01 — monotonicznie, największy skok 29% maksimum w klatkach, w których chowa się tarcza (krok
  kamery ~9,5 px, tarcza 36 px); przed: 0 0 0,009 0,19 0,56 … 5,57 2,22 …, skok 60%. Obrót kamery: różnica sąsiednich
  klatek mocne 3,56–3,61 wobec wył. 3,65–3,70; PARALAKSA (`paralaksa-0…7`) — cień kadłuba obraca się z sylwetką.
  Koszt przy 5120 × 1440: maszyna mocno obciążona (kwartyle „wył.” do 16 ms) — mediany czasu klatki 1,057 → 0,985 ms,
  `gpuComputeMs` 2,32 → 2,24 ms po odchudzeniu kernela stanu (przedtem 64 × 16 odczytów w jednym wątku: compute
  +0,75 ms w jednym przebiegu); w szumie, do powtórzenia na spokojnej maszynie.
- Testy: obszar (smugi 15/15, słońce, niebo, Core3D, przełączniki, AGENTS) zielone; pełny zestaw 5966 / 10 czerwonych —
  te same 10 co na main (budynki miasta ×3, spis dem, hullCutPush, hullDamageMap, portBuildingSkinBake ×2,
  reactorEditorCores, warpBezSkal, weaponFeelParity).

## Poprawki przeglądu rundy 5 (2026-12-15, przed scaleniem)

- CZYSTY WIDOK PRZY MAŁEJ TARCZY: pas skali znacznika tarczy (ρ 0,85–1) czytał piksele brzegu (tarcza + niebo przez
  MSAA i filtr) jako częściową zasłonę — przy tarczy ≤ ~3 px zasłonięta część źródła ~0,02–0,05, na „mocne” wachlarz wokół
  niezasłoniętego Słońca. Teraz skala nieba w pasie 1,5 px przy brzegu (przejście 1 px, w pikselach z promienia rzutu).
  Kadr `3-czysty-neptun` (×10): przy 1600 × 900 (R 3,8 px) wył. / subtelne i wył. / mocne — 0 pikseli różnych; przy
  800 × 450 (R 1,9 px) — 0 wokół Słońca (różnice tylko w kokpicie i panelu celów w DOM, które w małym oknie wchodzą
  w pas metryki). Lustro CPU: N = 1 dokładnie dla tarczy 1,7 / 3 / 6 / 18 px z brzegiem zmieszanym z niebem.
- Fazy struktury kątowej z CPU modulo okres (`fazyStruktury`) — bez przeskoku wzoru raz na godzinę; szum okresowy bez
  `mod` GPU (c − F · floor((c + 0,5) / F)); gałąź promieni wyłaniania bramkowana stanem (> 0,005) i odległością (koniec
  poświaty + zanik); komentarz bramki wagi f16 w lustrze; pomocnik skrótu WGSL nieba pokazuje stderr przy porażce.
- Kontrola: `3-czysty` (Ziemia) 0 pikseli, pipeline'y synchroniczne 0, para `15-tuz-za-krawedzia` przed / po — wachlarz
  ten sam w charakterze (wzór smug inny, bo fazy idą teraz z zegara bez zawijania).

## Runda 5 (2026-12-15) — promienie wyłaniania na „mocne” (odrzucone w rundzie 6)

Ocena sesji prowadzącej po rundzie 4: technika przyjęta, obraz za skromny („mocne” ma być efektowne; `2-cala` bez śladu
Słońca, `13-ironskull` — jeden równy snop jak z reflektora). Decyzja (sesja prowadząca, w ramach słów użytkownika
„efekciarsko i AAA”): „subtelne” zostaje uczciwe, „mocne” dostaje PROMIENIE WYŁANIANIA — artystyczne, zakotwiczone w masce.

- PROMIENIE WYŁANIANIA: kernel sumy szuka na każdym kącie pierwszej pustki r₀ i zapisuje do bufora kątów siłę kierunku
  e^(−max(r₀ − 1, 0) · R / 0,02) (wygładzoną w czasie); „uber” rysuje promień od r₀ z profilem e^(−s / 0,22) do zera na
  0,35–0,7 pół wysokości, ze STRUKTURĄ KĄTOWĄ (szum okresowy 37 / 97 / 233 komórek na obwód, stały względem środka
  tarczy, wolny dryf), × obecność z zasłoniętej części źródła (0 bez zasłon, najmocniej przy częściowej), × pustka²
  piksela, sufit 1 HDR. Snop szczeliny na „mocne” też ze strukturą i krótszy (e^(−s / 0,2)) — Iron Skull: wiązka smug
  zamiast reflektora. Pierwsze strojenie (siła 1,6, start 0,05) przepalało kadr i dawało wachlarz spod kadłuba przy
  tarczy głęboko za nim — zostało 0,5 / 0,02.
- UWAGI PRZEGLĄDU RUNDY 4 (zrobione): (1) pustka w rzucie tarczy (ρ ≤ 0,85, przejście do 1) w skali znacznika tarczy —
  kadłub na części próbek MSAA i dym przed tarczą to ułamek (testy: pół piksela → 0,5, 1 z 4 próbek → 0,75, dym α 0,5
  → ~0,5); (2) kwadrat „tło za Słońcem” w passach planet, poświat i ring-planet (jedna siatka na warstwach 3 / 5 / 6),
  pierwszy wśród przezroczystych; nieprzezroczyste ciało za Słońcem z każdego z tych passów — pusto. Kompromis
  (kadr `18-saturn`, podgląd pustki): kwadraty passów 5 / 6 kasują alfę przezroczystych z passa planet, więc pierścień
  Saturna i atmosfery zwykłych planet w zasięgu poświaty NIE zasłaniają (dalej — tak; przejście przy wadze poświaty ~0);
  przezroczyste z passów 5 / 6 zasłaniają. Pełne rozwiązanie wymaga głębi przezroczystych albo szablonu — nie w tej
  rundzie; wybrane, bo kula za Słońcem psuła czysty widok ×1 w zwykłym kadrze z Ziemi (kontrola ×1: kula za Słońcem —
  w rundzie 4 na passie ring-planet przepadała, po przeniesieniu tylko do passa planet wróciła, teraz 0 pikseli);
  (3) znacznik pustki −128 (było −64) — ~100 jednostek alfy dodawanej addytywnie na niebie nie udaje zasłony, komentarz
  poprawiony (warstwy, nie HDR); wybuch bomby w poświacie: kula ognia i gęsty dym czytają się jako zasłona (pustka ~0,
  kadr `17-bomba`) — świadomie, obłok przed Słońcem zasłania poświatę; czynników alfy wspólnego `blendAddytywnePremul`
  nie ruszałem (używa go dużo efektów i dem); (4) 128 tekseli promienia (32 + 96 log) — odstęp próbek w dalszej poświacie
  ~5 px przy 1440 (było ~8); (5) test „bez flagi” porównuje skrót WGSL nieba ze wzorcem z main 68c6abe8 (świeży proces,
  `tests/helpers/nieboWgsl.mjs`).
- PROMIENIE NIE NA ZASŁONACH: pierwszy przebieg pokazał wachlarz na ciemnej stronie Ziemi przy wschodzie — waga własnej
  pustki gasła z poświatą; promienie wyłaniania biorą SUROWĄ pustkę piksela (planeta, kadłub daleko od tarczy — bez
  promieni).

- Liczby rundy 5: czysty widok `3-czysty` wył. / mocne — 0 pikseli różnych przy ×10 (1600 × 900 i 5120 × 1440) i ×1
  (metryka bez paneli DOM: górne 7% i dolne 22% kadru); pipeline'y synchroniczne po przełączeniach 0, błędy konsoli 0.
  Seria wyłaniania ×10 (zasłonięcie całego źródła 0,62 → 0,08): różnica sąsiednich klatek mocne 1,99–4,06 (jeden skok
  przy pojawieniu się wachlarza) wobec wył. 1,73–2,53; obrót kamery 0,03° / klatkę: mocne 3,69–3,73 wobec wył.
  3,66–3,71 — wzór promieni nie pełza. Koszt przy 5120 × 1440 (Słońce w kadrze, wył. / mocne na zmianę, 10 rund × 5
  próbek, maszyna współdzielona): czas klatki +0,076 ms (1,082 [1,034–1,114] → 1,158 [1,121–1,197]) i +0,125 ms w drugim
  przebiegu (bardziej obciążonym), `gpuComputeMs` +0,059 / +0,032; poza kadrem bez różnicy — w celu 0,3 ms.
- Testy: obszar (smugi 15/15, słońce, niebo, Core3D, przełączniki, AGENTS) zielone; pełny zestaw 5910 / 10 czerwonych —
  te same 10 co na main (budynki miasta ×3, spis dem, hullCutPush, hullDamageMap, portBuildingSkinBake ×2,
  reactorEditorCores, warpBezSkal, weaponFeelParity).
- Zrzuty: `.tmp/smugi-r5e/` (×10, 1600 × 900, pełna scena z seriami i podglądami), `.tmp/smugi-r5e-x1/` (×1),
  `.tmp/smugi-r5f-5k/` (×10, 5120 × 1440), `.tmp/smugi-r5c/` (bomba w poświacie z podglądem pustki).

## Runda 4 (2026-12-15) — smugi z całej poświaty

Zlecenie sesji prowadzącej (użytkownik: „Tak, rób”): źródłem smug ma być nie tylko tarcza, ale cała poświata; okręt
w poświacie rzuca klin na zewnątrz, tarcza cała za kadłubem — promienie wokół sylwetki, czysty widok bez zmian.

- ZNACZNIK PUSTEGO NIEBA: w passie tła przy `jedenSwiat` piksele tła pokrywa sfera nieba kamer 3D (`Sky3D`,
  `createSkySphereMeshMaterial` — mgławica i gwiazdy są w jej materiale; czworokąt kamery z góry, kwady jasnych gwiazd
  i GameStars w nowej grze się nie rysują). Pisze w alfę `ZNACZNIK_PUSTKI` −64 (opcja `alfa` materiału, tylko przy
  fladze — bez niej WGSL bez zmian, test). Pustka = clamp((1 − a) / (65 · 0,8)): niebo i tarcza 1, nieprzezroczyste 0,
  emiter do ~13 HDR na niebie 1, dym α — ~1 − α (zapas 0,8 zawyża o ≤ 0,25). Tarcza dalej czyta `widocznoscZAlfy`
  (niebo daje ~0,06, pod progiem `naDysku` 0,2).
- AUDYT ALFY (uzupełnienie rundy 3): czynników mieszania czytających alfę celu (`DstAlphaFactor`,
  `OneMinusDstAlphaFactor`) w `src/3d` nie ma — wszystkie `blendDstAlpha` to One / OneMinusSrcAlpha (alfa celu po
  zwykłym mieszaniu = α + a · (1 − α), po addytywnym — a + dodatek); `DstColorFactor` tylko w tarczach (kolor, nie
  alfa). Czytają alfę sceny: bloom (rozmycia piszą 1), „uber” (`sampleScene` dokłada do alfy max(rgb) bloomu —
  dlatego pustka piksela w „uber” idzie z osobnego odczytu SUROWEJ alfy; mgła wojny miesza alfę do 1 — w nowej grze
  wyłączona; DIST i rozszczepienie przenoszą alfę), kanwa (`alpha: true`, premultiplied na czarnej stronie). Wyjście:
  „uber” daje max(a, 1) — przed znacznikami alfa za niebem była zawsze ≥ 1 (niebo pisało 1, mieszanie jej nie
  obniża), więc obraz na kanwie bez zmian także po mieszaniu znacznika z dymem czy mgłą. Przezroczyste na tle nieba
  (dym, gaz, tarcze okrętów 3D, pył, atmosfera) dają pustkę ułamkową — zasłaniają źródło częściowo. Czyste 0 (sfera
  nieba schowana — w nowej grze nie występuje) czyta się jako zasłona wszędzie.
- MASKA Z POŚWIATĄ: oś promienia maski 32 teksele liniowo w tarczy + 64 logarytmicznie do końca poświaty (`rhoKoniec`
  = 1 + 5 · 0,12 / R — przy ×10 z Ziemi R ≈ 0,04 pół wysokości: ~16 promieni tarczy, ~0,6 pół wysokości kadru od brzegu);
  waga źródła g(ρ): tarcza 1, poświata e^(−odl. / 0,12) z oknem, całka poświaty = całość tarczy. N = Σ g · E / Σ g od
  środka do piksela (cztery kanały z własnymi mianownikami — bez zasłon N = 1 bit w bit). Dawny odcinek [ρ − 0,2; ρ]
  w tarczy i pierścień [0,6; 1] poza nią zastąpiła suma narastająca + WŁASNA pustka piksela (sylwetka w tarczy
  i w poświacie przy niej). Snopy biorą siłę z widocznej części całego źródła (stan smug: zasłonięta część całości
  i osobno tarczy — tarcza steruje zasłoną `naTarczy`).
- Co widać (zrzuty `.tmp/smugi-r4/`, 1600 × 900, ×10): pokład na wysokości środka tarczy (`12-poklad-blisko`) — dolna
  połowa poświaty ciemnieje, pod kadłubem dwa słabe snopy z uskoków dolnej krawędzi (podgląd: N ~0,5 pod pokładem,
  szczeliny = realne uskoki sylwetki); tarcza cała za kadłubem (`2-cala`) — nad kadłubem cienkie snopy z wcięć
  nadbudówki, pod kadłubem miękka poświata zaglądająca spod dna (podgląd: N 0 na wysokości kadłuba, rośnie na zewnątrz);
  Iron Skull (`13-ironskull`) — długi snop z „paszczy” dziobu (podgląd pustki: prawdziwe wcięcie sylwetki); ring
  i limb Ziemi (`6-ring`, `4-wschod-b`) — szeroki klin po stronie planety, okręt przy ringu tnie wąski pas; dysze
  i pociski (`11-dysze-pociski`) — podgląd pustki pokazuje tylko kadłub, plazma dysz zasłoną nie jest; daleki mały okręt
  w poświacie (`9b`) — bez pasów. Każdy snop i klin z podglądu ma pokrycie w masce pustki (sprawdzone na kadrach
  1, 2, 6, 11, 12, 13).
- TŁO ZA SŁOŃCEM: kontrola ×1 pokazała ciało (szara kula przy brzegu dużej tarczy) rzucające klin, choć leżało ZA
  Słońcem — alfa nie zna głębi. Kwadrat w płaszczyźnie środka Słońca (`materialTlaZaSloncem`, `slonceNowe.js`: test
  głębi bez zapisu, kolor (Zero, One), alfa (One, Zero) := znacznik pustki, pół boku = tarcza + 1,1 × zasięg poświaty)
  ustawia „pusto” za Słońcem; to, co przed nim, odrzuca test głębi. Po tym czysty widok ×1: 0 pikseli różnych (przed:
  9113).
- Liczby (zrzuty 1600 × 900; koszt 5120 × 1440): czysty widok (`3-czysty`, okręt daleko pod Słońcem, środkowy pas kadru
  bez kokpitu w DOM) — ×10 0 pikseli różnych wył. / mocne, ×1 0 (różnice całego kadru to tylko etykieta przycisku
  przełączników i wartość TARCZA w kokpicie). Pipeline'y synchroniczne po przełączeniach: 0 (×1, ×10, 5120); błędy
  konsoli 0. Seria przesuwu ×10 (zasłonięcie CAŁEGO źródła z poświatą): 0,60 → 0,58 → 0,49 → 0,38 → 0,39 → 0,23 → 0,13 →
  0,08, różnica sąsiednich klatek mocne 1,86–2,49 wobec wył. 1,73–2,51 (bez skoków); obrót kamery: mocne 3,68–3,72
  wobec wył. 3,66–3,71 — bez migotania. Koszt (Słońce w kadrze, wył. / mocne na zmianę, 10 rund × 5 próbek, maszyna
  ZAJĘTA — drugi Chrome innej sesji, compute całości 1,5–2,9 ms wobec 0,24 w rundzie 3): `gpuComputeMs` +0,045 i +0,026 ms
  (dwa przebiegi), czas klatki −0,18 / +0,10 ms (kwartyle zachodzą) — w szumie, poniżej celu 0,3 ms; poza kadrem bez
  różnicy. Testy obszaru: smugi 12/12, słońce, niebo, Core3D, rozgrzewka, szew, GLSL — zielone. Pełny zestaw: 5906 / 11
  czerwonych — 10 znanych z main (budynki miasta ×3, spis dem, hullCutPush, hullDamageMap, portBuildingSkinBake ×2,
  reactorEditorCores, warpBezSkal, weaponFeelParity) + `capitalAiFlight` (przechodzi sam i na main — wrażliwy na obciążenie).
- KAMERA ZABLOKOWANA: poza 40° od pionu patrzy 25–75° pod horyzont, a Słońce leży w płaszczyźnie gry w nieskończoności
  (0° pod horyzontem) — w tej pozie Słońca w kadrze nie ma nigdy (kadr `14-zablokowana`: rzut tarczy poza kadrem, smugi
  wygaszone `silaSmug` · krawędź, obraz bez artefaktów). Smugi są widokiem kamery wolnej (Alt).


Uwagi sesji prowadzącej: (1) nalot na kadłubie przy dużej tarczy — maska zgadywała z koloru, a pokład w stylizowanym świetle
gry ma jasność dużej tarczy (~1,1 HDR); (2) jeden szeroki snop o twardych brzegach „z latarni”. Plus niezależny przegląd kodu.

- ZNACZNIK TARCZY W ALFIE celu sceny (`ZNACZNIK_TARCZY` −1024, `slonceWybory.js`): tarcza nowego Słońca pisze go w alfę
  (własny `fragmentNode` — three wymusza alfę 1 tylko w zwykłym potoku materiału, `NodeMaterial.setupDiffuseColor`,
  „OPAQUE”), wszystko nieprzezroczyste przed nią — alfę 1. Sprawdzone, kto czyta alfę: bloom (próg mnoży teksel przez
  alfę progu, rozmycia piszą alfę 1, „uber” bierze max(rgb) bloomu — znacznik nie przechodzi), „uber” (alfa sceny idzie na
  kanwę — `alpha: true`, premultiplied na czarnym tle strony; „uber” przywraca alfę 1 przy alfie < 0, poza gałęzią
  blasku), kilwater (czyta tylko rgb kopii), DIST i nakładka (własne cele). Co pisze w alfę na tle tarczy: korona —
  addytywnie z alfą 0; dysze, pociski, atmosfera — addytywnie (One, One), dokładają kilka jednostek (przy −1024
  widoczność ~0,99 — emitery są przezroczyste); zwykłe mieszanie (dym) — widoczność 1 − α; tło — pod tarczą (tarcza
  rysuje się w passie ring-planet po tle, okręty w passie gry po niej, wspólna głębia). Widoczność czytają maska smug,
  sonda zasłonięcia (próbki do 0,97 promienia, bez progów jasności) i `naDysku` blasku. Dług „sonda porównuje kolor”
  (jasny emiter przed tarczą liczony jako tarcza, plamy jako zasłona) — zdjęty.
- Skutek: maska przy czystej tarczy jest pełna (podgląd `x1-3-obok-podglad1`, `x10-3-obok-podglad1`), obraz wył. / mocne
  przy czystym widoku identyczny (środkowy pas kadru: 0 pikseli różnych przy ×10). Nalot na kadłubie przy ×1 zszedł
  (piksele kadłuba w tarczy: runda 1 → 3: 132 → 100, 139 → 55; zostaje bloom tarczy, którego smugi nie ruszają).
  Wachlarz cienkich snopów z rundy 2 (`x10-przesuw-mocne-3`) był w większości ARTEFAKTEM maski z koloru — jasne fragmenty
  kadłuba za wieżą czytały się jako „widoczna tarcza”; z alfą sylwetka wieży z tego kąta zasłania tarczę jednym kształtem
  bez luk (podgląd alfy), więc zostaje jeden prawdziwy snop i wachlarz poświaty.
- SNOP „Z LATARNI”: zanik e-krotny 0,65 pół wysokości kadru przy małej tarczy, sufit pojedynczego snopu (szczelina × 3, do 1),
  brzeg ostry przy tarczy, rozmyty po kącie (±1,2°) od ~0,1–0,6 pół wysokości.
- Liczby rundy 3 (5120 × 1440, wył. / mocne na zmianę, 8 rund × 5 próbek, maszyna spokojna): Słońce w kadrze —
  `gpuComputeMs` 0,244 [0,233–0,294] / 0,293 [0,259–0,323] ms (+0,05), czas klatki 1,807 [1,773–1,851] / 1,836
  [1,792–1,874] ms (+0,03); poza kadrem 0,216 / 0,218 ms compute. Pipeline'y synchroniczne po przełączeniach: 0 (×1 i ×10).
  Czysty widok (3-obok, środkowy pas kadru): ×10 — 0 pikseli różnych; ×1 — 25 pikseli, wszystkie w etykiecie kokpitu
  „KURS / KAMERA WOLNA” (DOM). Seria wyłaniania ×10: zasłonięcie 0,88 → 0,80 → 0,74 → 0,60 → 0,41 → 0,34 → 0,24 → 0,02.
- UWAGI PRZEGLĄDU: (1) smugi liczą się POZA bramką sondy (`If(vis > 0,002)`) — własna widoczność z maski; sonda próbkuje
  do 0,97 promienia; (2) dziura w środku tarczy — dzielnik bez podłogi 1/NR, odcinek ≥ 0,001; (3) zdjęte znacznikiem alfy
  i bramką zasłony `naTarczy` zasłonięciem ze stanu smug; (4) stan smug po przerwie bez wygładzania (`uPar.z` z Core3D),
  NaN / spoza [0, 1] odsiany, `atan2(0, 0)` osłonięte; (5) komentarz `AGENT:` o podzielonym ekranie przy `_renderPost`;
  (6) testy z lustrami CPU (`widocznoscOdcinkaCpu`, `katTeksela` / `uKierunku`), smugi poza bramką sondy, stan po przerwie,
  znacznik.

## Runda 2 (ten sam dzień)

Ocena rundy 1 (sesja prowadząca): duża tarcza przyjęta; do poprawy (1) zarys tarczy na zasłonach (jaśniejsze koło na
kadłubie przed tarczą, blady łuk obrysu na ciemnej stronie Ziemi), (2) MAŁA TARCZA — przy skali ×10 (widok domyślny,
z Ziemi ~18 px promienia) efektu prawie nie było, ma być „ujęcie z plakatu”, (3) ciemne kliny jak szare pasy dymu na
gwiazdach przy ×1.

- MASKA BIEGUNOWA zamiast maski i rozmycia w ¼ ekranu: tekstura 1024 kąty × 64 promienie wokół środka tarczy (stały
  rozmiar; rozdzielczość sama idzie za tarczą), próbki sceny w PEŁNEJ rozdzielczości (2 na teksel). Promień od piksela do
  środka tarczy przecina ją wzdłuż promienia o tym samym kącie — widoczność promienia piksela poza tarczą zależy tylko od
  kąta, w tarczy — od kąta i ρ. Kernele: maska (65 536 wątków), suma narastająca po ρ w 4 kanałach — ostry, ±1,2° po
  kącie, szeroko ~7° z lewej i z prawej (1024 wątki × 64 kroki), stan — zasłonięta część pierścienia (compute(1), 128
  kątów, wygładzona jak sonda). „Uber” robi 2 odczyty na piksel. Cienkie zasłony (maszty, luki między nadbudówkami) dają
  cienkie smugi — kąt teksela 0,35°.
- (1) ZARYS TARCZY: przyczyną był osobny człon „piksel zasłania tarczę” (Z) liczony TYLKO w tarczy oraz zasłona `naTarczy`
  z vis² (promieniowe przejście 0,55–1,35 R na zasłaniającym). Teraz jedna widoczność N odcinka promienia tuż przy
  pikselu: w tarczy [ρ − 0,2; ρ] (piksel zasłaniający sam siebie), poza nią pierścień [0,6; 1] — przejście ciągłe
  (`SMUGI_ODCINEK`, test ciągłości), cień = (1 − ciemne · (1 − N))² (sylwetka prawie czarna), a `naTarczy` ze smugami
  bierze tylko jasność piksela. W tarczy kanał rozmyty po kącie — oświetlony pokład przy dużej tarczy (~1,1 HDR) bywa
  jasny jak tarcza i ostry kanał rozciągał takie plamki w promieniste pasma na kadłubie.
- (2) MAŁA TARCZA: JASNE SNOPY = szczelina — widoczna, a zasłonięta z OBU stron (krawędź odsłoniętej części — zasłonięta
  z jednej — snopu nie daje; pierwsza próba z symetrycznym górnoprzepustowym dawała dwie fałszywe belki wzdłuż pokładu)
  × daleki zanik (`ksztaltSmug`: mała tarcza e-krotnie ~1,2 pół wysokości kadru, duża 0,4) × siła z zasłonięcia (0 bez
  zasłon, wzmocnienie 4z(1 − z) przy częściowym — wyłanianie) + krótka poświata odsłoniętej części; przy tarczy snop × N²
  piksela (kadłub przed tarczą go nie dostaje). Górny próg jasności 1,6–2,3 (okna i lampy to nie tarcza).
- (3) KLINY: kontrast klina × e^(−odległość od brzegu / zasięg klinów) (mała 0,4, duża 0,55 pół wysokości) — klin kończy
  się w poświacie.

### Liczby rundy 2

- Koszt (5120 × 1440, Chrome headless, wył. / mocne na zmianę, 8 rund × 5 próbek, Słońce z Ziemi ×1 w kadrze z okrętem):
  `gpuComputeMs` mediana 0,378 [0,286–0,450] wył. / 0,336 [0,295–0,420] mocne — różnica w szumie (< 0,05 ms); czas
  klatki 3,66 [3,13–4,44] / 3,52 [3,33–3,90] ms. Słońce poza kadrem: 0,232 / 0,235 ms compute (kernele nie idą).
  Maszyna dzielona z innymi sesjami (kolejka Chrome) — liczby orientacyjne.
- Pipeline'y synchroniczne po przełączeniach (smugi, wariant, blask): 0 przy ×1 i ×10.
- Seria wyłaniania ×10 (8 klatek, okręt zjeżdża w dół, tarcza wychodzi zza wieży nadbudówki): zasłonięta część pierścienia
  0,86 → 0,78 → 0,72 → 0,58 → 0,40 → 0,31 → 0,22 → 0,01 (płynnie, bez skoków); różnica sąsiednich klatek 3,2–4,2
  (mocne) wobec 1,6–3,4 (bez) — snopy jadą z okrętem, bez migotania.
- Obrót kamery (0,03° na klatkę): ×10 bez 3,65–3,68, mocne 3,60–4,17; ×1 bez ~2,65, mocne ~2,77.

### Braki rundy 2

- Maska dalej porównuje KOLOR: oświetlony pokład przy dużej tarczy (×1) bywa „widoczną tarczą” — na kadłubie zostaje
  słaby, rozmyty nalot; plamy słoneczne mogą dać cienkie kliny.
- Szczelinę widać tylko, gdy sylwetka ma luki w zasięgu tarczy — prosty pokład przed tarczą daje sam wachlarz poświaty bez
  snopów (to zgodne z fizyką, ale mniej „plakatowe”).
- Snop jest liniowym promieniem z ostrym brzegiem przy tarczy (kanał ostry) — przy bardzo małej tarczy (≤ 3 px) bywa
  „laserowy”.

## Runda 1 (historia)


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
