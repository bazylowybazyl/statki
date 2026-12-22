# Zlecenie: planeta „seamless” po przeglądzie etapu 1 (2026-12-13)

Dla: Astra, która prowadzi prototyp `dema/planeta-seamless.html`. Autor: Fable, przegląd na prośbę użytkownika.
Zasady repo: `AGENTS.md`; reguły obszaru: `planeta-seamless`, `generator-planet`, `webgpu-tsl`.

## Po co to jest

Użytkownik chce planety, nad którą się leci, a nie „dwukliku na planetę”: jeden lot z orbity do gruntu, potem lądowanie
cytadeli i budowa miasta w tym samym miejscu. Poprzeczka obrazu to zdjęcia z Google Earth. Prototyp ma się docelowo
połączyć z nową grą 3D (`docs/PLAN-nowa-gra-3d.md`).

## Kolejność etapów i gdzie jesteśmy

Kolejność zaproponowała Astra, przekazał ją użytkownik. Stan po przeglądzie:

| Etap | Zakres | Stan |
|---|---|---|
| 1 | Prototyp ciągłej planety 3D z prawdziwymi górami | Fundament gotowy. „Prawdziwych gór” jeszcze nie ma — zadanie C. |
| 2 | Płynny zoom od kosmosu do powierzchni, bez cięcia sceny | Bez cięć, ale obraz faluje przy ruchu i zoomie (F). Do domknięcia także chmury z daleka (A) i mgła powietrza (D). |
| 3 | Spójne rzeki, jeziora, wybrzeża i biomy | Następny — zadanie E. |
| 4 | Skały, lasy, trawa i woda zależne od terenu | Poza tym zleceniem; warunkiem wejścia jest pomiar z zadania B. |
| 5 | Lądowanie cytadeli w rzeczywistym miejscu | Poza tym zleceniem — uwagi na końcu. |
| 6 | Budowanie miasta na nierównym terenie | Jak wyżej. |
| 7 | Widoczność wybudowanego miasta z orbity | Jak wyżej. |

## Co jest dobre i zostaje

- Jedna siatka pod kamerą od 12 000 km do 2 m. Sprawdzone na 9 wysokościach w trzech miejscach: bez przełączania,
  doczytywania i skoków. (Pierwsza wersja tego zlecenia mówiła, że przy ruchu kamery teren stoi w miejscu. To było
  sprawdzone za słabo i nie jest prawdą w górach — zadanie F.)
- Dokładność przy gruncie (baza styczna, fazy szumu w double na CPU) jest rozwiązana poprawnie.
- Chmury oglądane z ich pułapu (6,7 km, miejsce „Wybrzeże”) to najlepszy kadr dema. Zachód słońca i noc działają.
- Kod jest zwarty, w TSL, na rendererze Core3D; 6 testów `tests/planetaSeamless.test.mjs` przechodzi, konsola czysta.

Nie przebudowuj tego przy okazji kolejnych zadań.

## Zadania, w kolejności

### A. Chmury (w toku)

Co widać dziś:

- Z 400–2000 km chmury wyglądają jak piana: równe kłęby jednej skali, koliste zawijasy jak odcisk palca, widoczne
  ziarno. Nad miejscem „Góry” z 400 km kadr jest prawie cały biały.
- Z bliska (95 km i niżej) ziarno z przesunięcia startu marszu jest widoczne w półcieniach.
- Koszt: pętla do 158 kroków na piksel w pełnej rozdzielczości (`chmury.js`, `objetosc`), do 4 próbek światła na
  krok, do tego 5 kroków cienia chmur na każdy piksel gruntu (`cienChmur`).

Czego użytkownik nie lubi w chmurach (zgłaszał to przy poprzednim demie planety): ziarna, piany, kształtu, który
zmienia się w trakcie zbliżania.

Gotowe, gdy:

- Z 400–2000 km widać układy chmur z czystym niebem pomiędzy, a nie równą pianę. Zawijasów i okresu kafla szumu nie
  widać.
- Ten sam układ chmur jest rozpoznawalny na każdej wysokości. Zbliżenie dokłada szczegół, nie zmienia układu.
- Ziarna nie widać w kadrze 1:1 ani z orbity, ani z pułapu chmur.
- Koszt mieści się w poprzeczce z zadania B.

Wskazówki — te same błędy były już przerabiane w `src/3d/planetGen/planetGenCloudVolume.tsl.js` (bierzesz z niego
dziś tylko `cloudRegime`). Wnioski są spisane w regule `planeta-z-bliska`, sekcja „Widok orbitalny”:

- Piana bierze się z samego pokrycia w progu. Pomaga MASA = pokrycie + szum skupisk o skali ok. 3× większej niż kłąb.
- Ziarno bierze się ze światła liczonego w każdej próbce przy losowym starcie. Tam światło słońca liczy się raz na
  piksel na wierzchu chmury, a przesunięcie startu jest częściowe (`CLOUD_JITTER`).
- Gęstość próbki to średnia z kroku, a nie wartość w punkcie. Szczegół drobniejszy niż krok czytany w kolumnie.
- Tamten marsz ma 20–44 kroków, liczbę kroków z długości odcinka w powłoce i pomija odcinki o zerowym pokryciu.
- Wypiek planety daje gotową mapę pokrycia z frontami i cyklonami (`baked.maps.clouds`). Dziś `lot.js` ją wyrzuca
  (`baked.dispose()` zaraz po pobraniu spływu).

Nie musisz przenosić tamtego modułu. Jeśli zostajesz przy własnym modelu, dopisz w regule, czym się różni i dlaczego.

### B. Pomiar klatki (przed zamknięciem A)

Co jest dziś: demo nie pokazuje czasu klatki (`lot.js` ustawia `renderer.backend.trackTimestamp = false`), a w
`.tmp/planeta-ciagla/` nie ma żadnego pomiaru. Koszt jest nieznany.

Do zrobienia:

- Odczyt czasu GPU na klatkę w panelu dema i w `__seamless.stats()`. Wzór rozliczenia znaczników:
  `src/3d/zegarGpuKlatki.js` (reguła `core3d`, „Zegar GPU na klatkę”); wzór narzędzia pomiarowego:
  `scripts/webgpu/generator-planet-pomiar.mjs`.
- Tabela: czas GPU w kadrach odniesienia (niżej) przy 5120 × 1440, z chmurami i bez.
- Narzędzie, które robi serię kadrów odniesienia i pomiar jednym poleceniem (`scripts/webgpu/…-demo.mjs` na wspólnym
  rdzeniu `scripts/webgpu/wspolne.mjs`), żeby każdy kolejny etap dało się porównać z poprzednim.

Poprzeczka robocza (propozycja Fable, nie decyzja użytkownika): gra przy 240 Hz ma 4,2 ms na całą klatkę, więc chmury
powinny brać najwyżej około połowy, 2 ms, w każdym kadrze odniesienia. Jeśli nie da się tego osiągnąć bez widocznej
straty, przygotuj dwa warianty przełączane w demie (pełny i tani, np. chmury w połowie rozdzielczości) z liczbami.
Wybiera użytkownik.

Pułapka pomiaru: karta musi być cicha. Podczas przeglądu aplikacja ChatGPT trzymała kartę na 96% (zapewne podgląd
dema) i pomiar w drugim oknie nie nadawał się do niczego. Jedna kopia dema naraz, przed startem `nvidia-smi`.

### C. Góry (domknięcie etapu 1)

Co widać dziś:

- Z 20–95 km góry to białe plamy z niebieskim cieniem. Mylą się z chmurami. Grzbietów i dolin nie ma.
- Z 1–3 km rzeźba jest miękka, bez krawędzi; z 2 m grunt to rozmyte plamy.

Gotowe, gdy:

- Z 20–95 km widać pasma z grzbietami i dolinami, a śnieg leży na szczytach, nie na całym paśmie.
- Z 1–3 km stoki mają czytelne ściany i żleby; cień terenu rysuje doliny przy niskim słońcu.
- Kształt jest ten sam w próbniku CPU (`pole.js`) i w TSL (`planeta.js`) — kamera nie wchodzi w grunt ani nad nim nie
  wisi.

Wskazówki z reguły `generator-planet`, sekcja „Spójność między poziomami zbliżenia i góry”:

- Pasmo o niskiej częstości grzbietów jest kopułą i całe leży nad linią śniegu — stąd biała plama. Tam profil to
  przedgórze + grzbiet², czyli wąskie szczyty.
- Śnieg z progu temperatury, ostra linia, bez śniegu na ścianach powyżej ok. 30% nachylenia.
- Rozkład wysokości sprawdza się odczytem (udział lądu w pasach co 1 km), nie na oko.
- Masz już graf spływu. Doliny wycięte wzdłuż biegu rzek dają pasmu układ, którego sam szum nie da.

### D. Mgła powietrza (małe)

Co widać dziś: na 3–10 km ląd pod kamerą robi się niebieskozielony jak morze (miejsce „Rzeka”, 6 km).

Gotowe, gdy: barwy lądu pod kamerą są rozpoznawalne na każdej wysokości, a mgła rośnie z odległością ku horyzontowi.

### E. Etap 3: rzeki, jeziora, wybrzeża i biomy

Co widać dziś:

- Barwy to własna paleta pięciu kolorów z wysokości, temperatury i wilgotności. Z orbity planeta jest uboższa niż
  ta sama planeta 21 w `dema/planeta-zblizenie.html`.
- Rzeka to wstęga stałej szerokości z jasną obwódką na pustej równinie. Jezior nie ma.
- Plaża to szeroki rozmyty pas.

Gotowe, gdy:

- Z orbity planeta nie jest uboższa niż w `dema/planeta-zblizenie.html` na tym samym ziarnie. Porównanie obok siebie.
- Rzeka ma szerokość z przepływu, meandry i dolinę; dopływy są cieńsze niż rzeka główna.
- Brzeg morza, bieg rzek i płaty lasu są w tym samym miejscu na każdej wysokości.

Nie pisz tego od zera — generator planety to już ma:

- Wynik `bakeSystem` zawiera `maps.day` (mozaika biomów z ostrymi granicami klas, rzeki z meandrami, dna dolin,
  smugi osadu przy ujściach, plaże), `maps.relief` (wysokość, nachylenia, szorstkość), `maps.spec`. Dziś `lot.js`
  bierze tylko `baked.drainage` i resztę wyrzuca.
- Okna mapy w wyższej rozdzielczości pod kamerą: `PlanetGenPatches` (`src/3d/planetGen/planetGenPatch.js`),
  wypiek okna `PlanetGenBaker.bakePatch`.
- Klasy pokrycia i klimat: `earthClimate`, `earthColor` w `src/3d/planetGen/planetGenSolid.tsl.js` (graf
  `day:terran`). Geometria rzek: `planetGenDrainage.js`, opis w regule `generator-planet`, sekcja „Rzeki ze spływu
  wody i mozaika biomów”.
- Zasada z tej reguły: próg, który decyduje o klasie piksela (morze / ląd, las / łąka, śnieg), nie może zależeć od
  rzeczy liczonych inaczej na każdej wysokości.

Ograniczenie: moduły `src/3d/planetGen/*` służą innym demom. Zmiany tylko przez dokładanie; mapa planety z
`bakeSystem` zostaje bez zmian, testy `tests/planetGen*.test.mjs` mają przechodzić.

### F. Stabilność obrazu przy ruchu kamery i zoomie (diagnoza 2026-12-13)

Zgłoszenie użytkownika: przy poruszaniu kamerą i zoomowaniu wszystko drga i się deformuje, teren i chmury.

Co wykluczyłem pomiarem na demie (kanwa 1221 × 1104, obraz czytany z kanwy):

- Kamera w miejscu: dwie klatki są identyczne (teren; chmury też, gdy czas pogody stoi). Obraz sam z siebie nie drga.
- Sam obrót kamery: po wyrównaniu o 3 px zostaje 0,24–0,64 średniej różnicy (skala 0–255), a błąd wyrównania o 1 px
  daje 1,6–3,1. Obrót jest czysty, także z chmurami (1150 m). Migotania głębi nie widać.
- Przesunięcie kamery nad równiną (3 km, miejsce „Rzeka”): różnica 0,05. Precyzja współrzędnych nie jest przyczyną.

Przyczyny, od najmocniejszej.

**1. Siatka terenu ślizga się pod kamerą, a rzeźba jest dla niej za drobna.**
Dysk pierścieni jest przyklejony do kamery (`planeta.js`, `grunt`: `odleglosc` z `u.start = 0,12 · wys`), więc każdy
ruch i każda zmiana wysokości przesuwa wierzchołki po gruncie. Oktawa o komórce `l` ma pełną wagę do odległości
26 · `l` i gaśnie dopiero przy 100 · `l`. Odstęp pierścieni wynosi tymczasem około odległość / 27 przy 2 m nad
gruntem, / 41 przy 300 m, / 67 przy 30 km. Na jedną komórkę najdrobniejszej pełnej oktawy przypada 0,9–2,4
pierścienia, a grzbiet potrzebuje co najmniej czterech. Siatka za każdym razem odtwarza inny kształt.

Emulacja wzorów z `pole.js` i `planeta.js` (`.tmp/planeta-ciagla/przeglad/teren-alias.mjs`, amplituda gór, kadr
1440 px): gdy kamera przejedzie pół odstępu pierścieni, punkt gruntu przeskakuje w pionie kadru o 10–13 px przy
2 m nad ziemią, 5–12 px przy 30 m, 2–7 px przy 300 m, 1,5–3 px przy 3–30 km. Przy locie 10 m/s tuż nad ziemią to
falowanie kilka razy na sekundę.

Na demie: przesunięcie kamery o 3 px (widok z góry, góry, 20–100 km) zostawia po wyrównaniu tyle różnicy, co błąd
o 0,5–0,6 px, a paralaksa tłumaczy najwyżej 0,1–0,2 px. Nad równiną (miejsce „Rzeka”) różnica jest bliska zeru —
skala problemu idzie za amplitudą rzeźby.

To samo dotyczy wartości liczonych w wierzchołku i rozciąganych po trójkącie: odległości od rzeki, wysokości dla
progu wody, śniegu i piasku, normalnej. Brzeg rzeki i linia śniegu pływają razem z wierzchołkami.

Poprawka: wagi oktaw z LOKALNEGO odstępu siatki (promieniowy `(odleglosc + start) · log / pasy`, obwodowy
`odleglosc · 2π / katy`, większy z dwóch): pełna waga dopiero od 4 odstępów na komórkę, zero poniżej 2. Oktawy,
których siatka nie udźwignie, przechodzą do światła liczonego w pikselu — pochodne szumu już są (`oktawa`), wystarczy
gasić je rozmiarem piksela zamiast stałą odległością. Progi wody, śniegu i rzeki liczone w pikselu albo o szerokości
nie mniejszej niż odstęp siatki. Jeśli przy ziemi zabraknie wtedy szczegółu w sylwetce, trzeba dołożyć pierścieni
albo inaczej je rozłożyć (dziś 15–45% pierścieni leży w promieniu `wys` pod kamerą).

**2. Kształt gór zależy od wysokości kamery.**
`jakosc = max(odleglosc, wys)`: przy zoomie cały kadr naraz zmienia wagi oktaw. Ten sam obszar gór sfotografowany
z góry z dwóch wysokości i sprowadzony do jednej skali zgadza się tylko w 0,83–0,94 (25 → 50 → 100 → 200 km);
wybrzeże bez gór — w 0,997–1,0. Po poprawce z punktu 1 oktawa będzie wchodzić, gdy ma kilka pikseli, a nie 15–60,
więc zmiana przestanie być widoczna jako deformacja.

**3. Kamera jedzie po każdym garbie.**
`lot.js`, `ustawKamere`: kamera stoi dokładnie `wys` nad gruntem z próbnika CPU ze wszystkimi oktawami, bez
wygładzania. W górach grunt pod kamerą zmienia się o 30 m na 200 m drogi, 268 m na 2 km i 663 m na 20 km, miejscami
0,64 m na metr. Przy locie na 300 m (129 m/s) cała scena pompuje o kilkadziesiąt procent wysokości w kilka sekund.
Nad równiną 0,7 m na 200 m — stąd objaw tylko w górach.

Poprawka: kamera nad gruntem wygładzonym w skali własnej wysokości (tylko oktawy o komórce większej niż ok. `wys`)
i z filtrem w czasie; pełny próbnik zostaje tylko jako dolny ogranicznik, żeby nie wejść w zbocze.

**4. Chmury: pogoda zależy od promienia, nie od miejsca.**
`chmury.js`, `objetosc`: pogoda (`pogoda`) jest liczona w dwóch punktach — na wejściu promienia w warstwę i na końcu
odcinka — a próbki między nimi dostają mieszankę (`lokalna = mix(pog, daleki, …)`). Odcinek ma do 44 km od dołu
i do 480 km z góry, a pole pogody zmienia się co kilka kilometrów. To samo miejsce na niebie ma więc inne pokrycie
i inną wysokość podstawy zależnie od tego, skąd się na nie patrzy. Obrót tego nie rusza (ten sam promień), ruch
i zoom tak.

Na demie, czas pogody zamrożony: przesunięcie o 3 px z 300 km nad wybrzeżem daje z chmurami 0,36 średniej różnicy
przy 0,04 dla samego terenu; błąd o cały piksel to 0,69, a paralaksa chmur powinna dać ok. 0,05 px.

Poprawka: pogoda jako funkcja miejsca. Najtaniej z mapy przypiętej do planety, czytanej w każdej próbce — generator
ma taką mapę (`baked.maps.clouds`) i jej ruch z wiatrem (`PlanetGenWeather`).

**5. Chmury: inny obraz na każdej wysokości.**
- `dal` (120–650 km) przenika dwa RÓŻNE modele: bryłę i płaską średnią z innego szumu. Nad wybrzeżem pokrycie tego
  samego obszaru spada z 54% na 400 km do 24% na 800 km; zgodność układu chmur między kolejnymi wysokościami od
  100 km w górę to 0,64–0,78.
- `ponad` (12–72 km) zmienia zasięg marszu z 44 na 480 km, a z nim długość kroku, miękkość progu (`filtr`) i erozję
  brzegów. `widocznosc` wycina chmury, do których promień ma dalej niż 15–58 km.
- Próbki stoją w stałych odległościach od kamery albo od wejścia w warstwę, kroki mają 80 m – 7 km, próg gęstości
  jest wąski, a szum zawsze czytany z poziomu 0 (`n3`). Ruch kamery przesuwa próbki po polu i wynik faluje.

Poprawka: jeden model na wszystkich wysokościach, w którym daleki obraz jest uśrednieniem tej samej gęstości;
poziom mipmapy szumu z długości kroku i rozmiaru piksela; zasięg i widoczność z odległości w świecie, nie
z wysokości kamery.

**6. Zoom nie leci tam, gdzie patrzysz.**
Kółko zmienia wysokość nad punktem pod kamerą, a pochylenie rośnie samo z 0° do 87°. Od ok. 25° ten punkt jest
już poza dołem kadru. Rzecz ze środka ekranu na 6 km (5,5 km przed kamerą) po zejściu do 2 m jest dalej 5,5 km
przed kamerą, przy horyzoncie. To decyzja o sterowaniu, nie błąd obrazu — do rozmowy z użytkownikiem.

Kolejność: 3 (mała zmiana w `lot.js`, duży skutek w górach), 1 razem z 2, potem 4 i 5 w ramach zadania A.

Gotowe, gdy: te same pomiary (przesunięcie o 3 px z góry, zgodność obszaru przy zoomie ×2, emulacja siatki) dają
w górach to, co dziś nad równiną, a układ chmur nad tym samym obszarem zgadza się między wysokościami.

**Stan po poprawkach Fable (2026-12-13, wieczór): punkty 1–3 i 6 zrobione, 4–5 u Astry.**

Punkt 6 (decyzja użytkownika: przerobić): kółko trzyma pod kursorem ten sam punkt gruntu (`lot.js`: `trafienie`,
`zakotwicz`, `trzymajPunkt`, `ustawKamere(korekta)`). Kursor na niebie, lot, przesuwanie i obrót zwalniają kotwicę
i zoom idzie w pion jak dawniej. Sprawdzone na demie: z góry 800 → 400 km kamera przesuwa się o 70,1 / 51,4 km przy
oczekiwanych 69,1 / 51,8; nad równiną 6 km → 300 m o 4502 m przy oczekiwanych 4508.

Co zmienione:

- `pole.js`: stałe siatki `KATY` = 768, `PASY` = 640 (było 384 pierścienie), `PROBEK_MIN` = 3, `PROBEK_PELNA` = 6,
  `GRAN` = 1,2; `odstepSiatki`, `wagaOktawy`; `probka(…, skala)` zwraca dodatkowo `gladka`.
- `planeta.js`, `grunt`: waga oktawy z lokalnego odstępu siatki, grań zaokrąglona w skali siatki; nowy varying
  `vSiatka` (odległość, amplituda). `krajobraz`: blok normalnej liczy w pikselu oktawy, których siatka nie niesie
  (dawny `szlif` z czterech oktaw o stałych odległościach wygaszenia zniknął). `ustaw`: podstawa `s.baza ?? s.h`.
- `lot.js`, `ustawKamere`: kamera nad `gladka` z filtrem 0,22 s i dolnym ogranicznikiem; `klik` i `view` na tej
  podstawie.
- `tests/planetaSeamlessSiatka.test.mjs` (4 testy), reguła `planeta-z-bliska`.

Pomiar po zmianie (te same testy, kanwa 1034 × 1104, czas pogody zamrożony):

| Miara (góry) | Przed | Po |
|---|---|---|
| Emulacja: falowanie przy ruchu o pół odstępu, kadr 1440 px | ok. 4 px średnio, do 17 px | 0,1–0,4 px średnio, do 3,4 px |
| Przesunięcie o 3 px z góry, 100 km: reszta jako część błędu o 1 px | 0,55 | 0,11 |
| To samo, 20 km | 0,63 | 0,11 |
| To samo, 3 km | 0,61 | 0,14 |
| Piksele zmienione o więcej niż 8 / 255 (100 / 20 / 3 km) | 3,2% / 6,8% / 2,7% | 0,9% / 0,6% / 0,2% |
| Zgodność obszaru przy zoomie ×2 (25 → 50 → 100 → 200 → 400 km) | 0,94 / 0,91 / 0,83 / 0,98 | 0,96 / 0,93 / 0,88 / 0,99 |
| Szarpanie toru kamery na 300 m (2 km drogi) i 3 km (20 km drogi) | 224 m / 1894 m | 20 m / 65 m |

Reszta po przesunięciu (0,11–0,14 px) to już poziom paralaksy rzeźby. Obraz ma przy tym więcej szczegółu w świetle:
błąd o 1 px daje teraz 6,0 zamiast 2,7.

Co zostaje:

- Zgodność przy zoomie 100 → 200 km to dalej 0,88. Winne są progi BARW, nie kształt: `detal(…)` gasi plamy stałą
  odległością (40–190 km), a śnieg i skała zależą od `stok`, czyli od szczegółu normalnej, który znika z rozmiarem
  piksela. To zasada z zadania E (klasa piksela nie może zależeć od rzeczy liczonych inaczej na każdej wysokości)
  i najlepiej załatwić ją razem z barwami z generatora.
- Rzeka i brzeg wody dalej liczone w wierzchołku (`vWarunki`), więc daleko od kamery wstęga rzeki pływa. Też do
  zadania E.
- Koszt nie zmierzony na 5120 × 1440. Siatka ma 491 tys. wierzchołków (było 295 tys.), a piksel gruntu liczy zwykle
  3–6 oktaw (po dwa odczyty tekstury). W karcie 1034 × 1104 demo trzyma 240 klatek na sekundę z chmurami i bez.
- Sylwetki przy ziemi są gładsze niż przed poprawką: w kształcie zostają nierówności większe niż ok. 1/8–1/15
  odległości, drobniejsze są tylko w świetle. Więcej szczegółu w sylwetce = więcej pierścieni (`PASY`), po pomiarze
  kosztu.

### G. Przebijanie chmur przez statek

Czego chce użytkownik (2026-12-14): statek przelatujący przez chmury ma je fizycznie przebijać i rozganiać, tak jak
robi to samolot. Ma to być widać także z ziemi, przy patrzeniu w górę. Cel: efektowne lądowania z kosmosu, z „pełną
aerodynamiką statku”. Wcześniej (2026-12-11), przy scenie lądowania cytadeli, powiedział to samo inaczej: chce pod
tym prawdziwej fizyki i wolumetrycznego powietrza, a nie przybliżeń.

Na prośbę użytkownika z 18 grudnia działa prototyp w demie lądowania Cytadeli. Opis w sekcji
„Odpowiedź Astry”. Poniżej pierwotne założenia dla wspólnego modelu statków.

Ograniczenia wyjściowego modelu chmur

- Model klasyczny: gęstość to wzór (`gestosc` w `chmury.js`). Nic nie może go zmienić.
- SDF: wypiek tego samego wzoru w komórkach o boku 480 m (`chmurySdf.js`: `DX = 0.48`, 32 poziomy). Cytadela ma około
  310 m wysokości, czyli mniej niż jedna komórka. Ta siatka zostaje narzędziem do pomijania pustki, dziury po statku
  w niej nie będzie.

Szkic docelowy (propozycja Fable do dyskusji, nie decyzja):

1. Bryła powietrza przy statku. Drobna siatka 3D o boku rzędu 1,5–2 km, przesuwana ze statkiem. Prędkość powietrza
   jest symulowana, kadłub jest przeszkodą, dysze są źródłami pędu (lista `EngineFrame`). Gęstość chmury startuje
   z `gestosc` i jest unoszona przez przepływ. Rozmiar komórki i liczba komórek do pomiaru. Solver gazu na siatce 3D
   jest w repo: `src/3d/gas/` (`gasGrid.js`), reguły `wybuchy-gaz` i `pyl-hal-k7`.
2. Ślad za statkiem. Zapis toru (odcinki z promieniem i wiekiem), który wycina wzór i zarasta w ciągu minut. Bryła
   nie obejmie kilkudziesięciu kilometrów zejścia, a dziura ma zostać.
3. Efekty obok, poza chmurą: fala uderzeniowa jako refrakcja, plazma wejścia, kondensacja.

Wymogi już teraz:

- **G.1 Jedno wejście gęstości z miejscem na zaburzenie.** Każdy odczyt gęstości chmur ma przechodzić przez jedno
  miejsce, do którego później da się dołożyć lokalną zmianę (zastąpienie w bryle statku, wycięcie przez ślad). Dotyczy
  marszu widoku, marszu do słońca, cienia na terenie (`cienChmur`), wypieku SDF i światła oraz bryły orbitalnej. Dziś
  `gestosc` jest wołana wprost w sześciu miejscach `chmury.js` (14 grudnia: wiersze 203, 233, 290, 389, 434, 445), a
  `chmuryOrbity.js` ma własną. Zaburzenia nie trzeba pisać. Wystarczy hak, który domyślnie nic nie robi i nie dokłada
  kodu do WGSL. Cień i światło nieba z wypieku SDF dziury nie zobaczą, więc nie zakładaj w kodzie, że cień pochodzi
  wyłącznie z wypieku. Jak to rozwiązać w bryle statku, rozstrzygnie prototyp.
- **G.2 Skoki SDF nie omijają obszaru statku.** Usunięcie chmury jest bezpieczne: odległość z wypieku jest wtedy za
  mała, więc skok jest krótszy, a nie błędny. Dołożenie chmury tam, gdzie wypiek ma pustkę (wał przed dziobem,
  zawinięte brzegi dziury, kondensacja), skok by przeskoczył. Marsz ma umieć potraktować zadany obszar (bryła, odcinki
  śladu) jako zajęty: w nim stały krok bez skoków. Podobnie wyłączasz dziś skoki przy częściowej wadze 23–40 km.
- **G.3 Tańszy marsz ma obszar bez historii klatek.** Jeśli do 2 ms dojdziesz przez marsz w niższej rozdzielczości
  i składanie klatek, to rzecz szybko zmienna (dziura, wał, podmuch dysz) rozmaże się albo zostawi smugę. Od początku
  przewidź maskę, w której historia jest odrzucana, a piksel liczony w całości. Bez statku maska jest pusta i nic nie
  kosztuje.
- **G.4 Z orbity dziura zostaje widoczna.** Bryła orbitalna czyta ten sam ślad co bliska. Wystarczy, że G.1 obejmie
  też `chmuryOrbity.js`.

Gotowe na dziś, gdy:

- W odpowiedzi jest wskazane jedno miejsce, w które wejdzie zaburzenie, i lista odczytów, które przez nie przechodzą.
- Hak domyślny nie zmienia obrazu: kadry odniesienia przy zatrzymanym czasie bez różnicy, koszt bez zmian.
- Jest opisane, jak marsz SDF traktuje obszar zajęty (G.2).
- Jeśli robisz tańszy marsz ze składaniem klatek, jego projekt uwzględnia G.3.

Poza zakresem teraz: symulacja powietrza, ślad, statek w scenie.

### H. Ta sama ilość chmur na każdej wysokości (decyzja użytkownika 2026-12-14)

Co widać dziś. Zrzuty użytkownika są w `.tmp/planeta-ciagla/uwagi-12-14/`, to samo miejsce z góry na trzech
wysokościach:

- `zoom-1-daleko.webp`: nad lądem między dużymi masami nie ma małych chmur.
- `zoom-2-blizej.webp`: małe chmury pojawiają się jako pojedyncze białe piksele rozsiane po całym lądzie.
- `zoom-3-blisko.webp`: małych kłębów jest dużo, nad terenem, który z daleka wyglądał na bezchmurny.

Użytkownik zapytał, czy tak zostawić. Decyzja: nie zostawiać.

Skąd to jest. `widoczneKleby` w `chmury.js` mnoży krycie dolnego piętra z niskiej orbity (`niskieZOrbity`) i jego
cień (`cienChmur`) przez czynnik, który maleje z rozmiarem piksela: połowa przy ok. 0,3 km na piksel, zero przy
1,6 km. Udział może mieć też waga przejścia między modelem lotu a bryłą orbitalną (40–360 km). Sprawdź wszystkie
miejsca, w których krycie zależy od odległości albo od wysokości kamery.

Dlaczego to zły wybór dla gry:

- Miejsce lądowania i budowy wybiera się z orbity. Teren, który wygląda na czysty, nie może okazać się zachmurzony.
- Dziura po statku ma być widoczna z orbity (G.4). W warstwie, której z orbity nie ma, nie będzie jej widać.
- To jest warunek z zadania A: zbliżenie dokłada szczegół, nie zmienia układu.
- Białe piksele ze środkowego zrzutu to ziarno, którego użytkownik nie chce.

Zasada: ilość chmur nad danym terenem nie zależy od wysokości kamery. Oddalanie uśrednia, a nie usuwa. Pole małych
kłębów widziane z daleka to blade, plamiste zmętnienie o tej samej łącznej jasności i z tym samym średnim cieniem na
ziemi. Pojedynczy kłąb jest rysowany osobno dopiero wtedy, gdy ma kilka pikseli.

Wskazówka, nie nakaz. Gdy kłąb jest mniejszy niż kilka pikseli, zamiast progu na szumie można rysować oczekiwane
krycie: część piksela, w której szum przekracza próg, czyli dystrybuantę szumu odczytaną z sygnału skupiska.
Wystarczy do tego tablica 1D albo dodatkowy kanał mapy frontów ze średnim kryciem małych chmur.

Ilość małych chmur. Jeśli widok z orbity wyjdzie przez to za mleczny, właściwą gałką jest mniej małych chmur
w rejonach ładnej pogody na każdej wysokości, a nie chowanie ich odległością. Przygotuj w demie dwa warianty ilości
przełączane przyciskiem. Wybiera użytkownik.

Gotowe, gdy:

- `--zoom` mierzy też średni wkład chmur nad tym samym obszarem (ten sam sygnał chmur co w korelacji F.5, średnia
  zamiast korelacji). Stosunek między kolejnymi wysokościami ×2 mieści się w 0,85–1,15 w całym zakresie
  25–1600 km. To poprzeczka robocza Fable, nie decyzja użytkownika.
- W kadrze 1:1 nie ma pojedynczych białych pikseli. Kłąb rysowany osobno ma co najmniej 3–4 px.
- Cień małych chmur zachowuje się tak samo: średnie przyciemnienie terenu zostaje, plamy cienia pojawiają się razem
  z kłębami.
- Jest seria zrzutów tego samego miejsca na sześciu wysokościach obok siebie, do oceny przez użytkownika.

Osobno, prążki. Na `zoom-3-blisko.webp` w półprzezroczystych płatach (dół kadru i prawa strona) widać faliste,
równoległe prążki podobne do słojów. Przyczyna nie jest sprawdzona. Do znalezienia i usunięcia, z kadrem przed i po.

## Kadry odniesienia

Wywołanie: `__seamless.view(wysokośćM, indeksMiejsca)`, potem `await __seamless.frames(n)`.

| Miejsce | Wysokości | Co sprawdzają |
|---|---|---|
| 0 „Góry” | 12 031 km, 2000 km, 400 km, 95 km, 20 km, 3 km, 1,2 km, 120 m, 2 m | chmury z daleka (A), góry (C) |
| 1 „Rzeka” | 60 km, 6 km, 600 m, 8 m | rzeka i dolina (E), mgła (D) |
| 2 „Wybrzeże” | 25 km, 6,7 km, 40 m | brzeg (E), chmury z pułapu (A) |

Każdy kadr z chmurami i bez. Seria sprzed zmiany i po zmianie.

## Jak oddać zadanie

- Seria kadrów odniesienia przed i po w `.tmp/planeta-ciagla/<zadanie>/`, tabela czasu GPU.
- `node --test tests/planetaSeamless.test.mjs` przechodzi; nowe zachowanie ma test tam, gdzie da się je sprawdzić
  bez GPU.
- Reguła `planeta-z-bliska`, sekcja „Ciągły lot z orbity do gruntu”, opisuje nowy stan w czasie teraźniejszym.
  Historia i liczby idą do `docs/`.
- Pytania i decyzje, które należą do użytkownika, trafiają do rozmowy z nim, z rekomendacją. Nie do plików.
- Commit dopiero na słowo użytkownika.

## Uwagi do etapów 4–7

- Etap 4 (skały, lasy, trawa) dokłada geometrię. Wchodzi dopiero z pomiarem z zadania B, inaczej nie będzie wiadomo,
  ile wolno wydać. Budowa miasta ma już drzewa i trawę — sprawdź je przed pisaniem nowych.
- Etapy 5–7 dotykają rzeczy, które są w repo i które budowały inne sesje: budowa miasta (`dema/budowa-miasta.html`),
  miasta na planecie widoczne z orbity (`planetGenCities.js`, `planetGenCity.tsl.js`; reguła `planeta-z-bliska`,
  sekcja „Miasta na planecie”).
- Prototyp rysuje dziś wprost na kanwę (`renderer.render`), obok passów i postu Core3D, z ACES w materiale i kamerą
  w środku świata. Przed etapem 5 trzeba go przenieść na passy Core3D, inaczej lądowanie i miasto powstaną obok
  silnika. Tego kroku nie ma na liście etapów; do ustalenia z użytkownikiem przed etapem 5.
- Etap 5 (lądowanie) ma zawierać przebijanie chmur przez statek. Wymogi wobec kodu chmur, które obowiązują już
  teraz, są w zadaniu G.

## Odpowiedź Astry

### F.4 — pogoda w miejscu próbki (14 grudnia 2026)

W obu bryłach widok, oświetlenie i cień na terenie odczytują pogodę w kierunku od środka planety do
każdej próbki. Usunęłam interpolację między końcami promienia. Przy starcie `mapaPogody` wypieka na GPU
mapę ośmiościenną 3072² RGBA8 (36 MiB). Ma zapas jednego teksela na brzegach. Zawiera fronty skręcone
wokół czterech niżów, rodzaj pogody, siłę niżu oraz przekrój skupisk z `cloudShape`. Wiatr przesuwa
współrzędne odczytu. Małe kłęby nadal poruszają się w polu 3D.

Sama mapa dała niewielką zmianę. Przy patrzeniu w dół od 19 km próbki bliskiego modelu zajmują stałe
ułamki odcinka od stropu do podstawy (32 kroki w pełnej jakości, 16 w lekkiej). W pionie zniknęło
losowe przesunięcie między pikselami. Przy horyzoncie nadal jest potrzebne, żeby ukryć prążki.

Wybrzeże, 1440 × 900, czas materiałów zatrzymany, ta sama siatka po poprawkach Fable. Pomiar to średnia
bezwzględna różnica kanałów RGB (0–255) w środkowej połowie szerokości i wysokości po wyrównaniu o 3 px.
Zawiera także paralaksę. Kolumna „Przed” pochodzi już z wersji z objętościową orbitą, więc różni się
od pierwotnego pomiaru Fable z płaską warstwą.

| Pułap | Bez chmur | Przed | Sama mapa | Mapa i stabilizacja kroków | Po zmianie skupisk i przejścia F.5 |
|---|---:|---:|---:|---:|---:|
| 300 km | 0,025 | 0,076 | 0,095 | 0,061 | 0,218 |
| 95 km | 0,016 | 3,365 | 3,356 | 1,565 | 1,469 |
| 25 km | 0,019 | 2,684 | 2,660 | 1,746 | 1,357 |

Na 300 km koszt zachowania drobnych kłębów jest widoczny w wyniku. Rośnie też kontrast obrazu.
Przy celowo błędnym wyrównaniu o 2 px różnica tam rośnie z 0,559 do 2,110. Na 25 km przesunięcie
chmur o 4 px daje 1,278, nieco mniej niż przy 3 px dla terenu. Jedno przesunięcie nie wyrówna obu planów.
Serie w `.tmp/planeta-ciagla/` to kolejno `f4-przed-siatka`, `f4-po`, `f4-ruch-final`, `chmury-ruch`.

### F.5 — ciągłość przy zoomie (częściowo)

Płaską średnią z zakresu 120–650 km zastąpiła orbitalna bryła z `cloudShape`, jak w `planeta-zblizenie`.
Oba modele korzystają z tych samych skupisk. Wzmocnienie pionu na orbicie nie rozciąga już skali szumu.
Wagę przejścia liczę z pierwiastka wysokości w przedziale 40–360 km. Model lotu zachowuje własną erozję
i oświetlenie wnętrza. Drobne kłęby nadal zanikają, szczególnie między 200 a 400 km.

Pomiar `--zoom` nad wybrzeżem porównuje jasne chmury w tym samym obszarze. Od obrazu z chmurami
odejmuję grunt bez chmur, sumę różnic RGB dzielę przez 250 i ograniczam do 0–1. Liczę korelację Pearsona
średnich z pól 16 × 16 px w niższym ujęciu i 8 × 8 px w centrum wyższego. To przybliżenie bez korekty
paralaksy i krzywizny planety. Nie mierzy odsetka pokrycia. Obie serie zawierają już poprawkę F.4.

| Wysokości w km | 25–50 | 50–100 | 100–200 | 200–400 | 400–800 | 800–1600 |
|---|---:|---:|---:|---:|---:|---:|
| `f5-zoom-przed` | 0,601 | 0,714 | 0,135 | 0,931 | 0,949 | 0,963 |
| `chmury-zoom` | 0,605 | 0,726 | 0,763 | 0,694 | 0,954 | 0,963 |

### B — pomiar GPU i przełącznik Q

RTX 5080, Chrome WebGPU, 5120 × 1440, czas materiałów 0, po 7 odczytów znacznika GPU na wariant
i kadr. W tabeli są mediany czasu rysowania sceny w ms. Dwie ostatnie kolumny to koszt samych chmur
po zmianie, czyli różnica względem tego samego kadru bez chmur. Wartości zaokrąglam po odjęciu.
Serie `.tmp/planeta-ciagla/f4-5120-przed/` i `.tmp/planeta-ciagla/chmury-5120/` zawierają PNG, wyniki
i log konsoli. Przebiegi szły kolejno. W tle zmieniało się obciążenie GPU, więc wyniki są orientacyjne.

| Miejsce | Wys. w m | Przed bez | Przed pełna | Po bez | Po pełna | Po lekka | Koszt pełnej | Koszt lekkiej |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Góry | 12031000 | 0,85 | 6,36 | 0,86 | 7,18 | 4,28 | 6,32 | 3,42 |
| Góry | 2000000 | 1,68 | 11,98 | 1,77 | 11,34 | 6,79 | 9,57 | 5,02 |
| Góry | 400000 | 2,25 | 12,57 | 2,41 | 12,05 | 7,71 | 9,64 | 5,30 |
| Góry | 95000 | 1,91 | 17,68 | 2,06 | 21,31 | 11,65 | 19,25 | 9,59 |
| Góry | 20000 | 1,77 | 24,22 | 1,90 | 13,98 | 7,78 | 12,07 | 5,88 |
| Góry | 3000 | 1,67 | 14,04 | 1,70 | 17,21 | 9,27 | 15,51 | 7,56 |
| Góry | 1200 | 1,59 | 13,24 | 1,61 | 14,75 | 7,98 | 13,14 | 6,37 |
| Góry | 120 | 1,27 | 6,88 | 1,30 | 7,86 | 4,47 | 6,56 | 3,18 |
| Góry | 2 | 0,90 | 7,22 | 0,94 | 7,91 | 4,27 | 6,97 | 3,33 |
| Rzeka | 60000 | 1,89 | 15,76 | 2,03 | 14,76 | 8,54 | 12,73 | 6,51 |
| Rzeka | 6000 | 1,63 | 16,22 | 1,76 | 16,74 | 9,39 | 14,98 | 7,63 |
| Rzeka | 600 | 1,31 | 12,32 | 1,40 | 13,44 | 7,81 | 12,04 | 6,41 |
| Rzeka | 8 | 0,71 | 18,61 | 0,72 | 19,83 | 11,17 | 19,10 | 10,45 |
| Wybrzeże | 25000 | 1,81 | 13,74 | 1,96 | 9,16 | 5,59 | 7,20 | 3,63 |
| Wybrzeże | 6700 | 1,64 | 15,22 | 1,77 | 14,04 | 8,01 | 12,27 | 6,24 |
| Wybrzeże | 40 | 0,86 | 15,47 | 0,90 | 14,87 | 8,22 | 13,97 | 7,32 |

Mediana kosztu chmur dla 16 kadrów to 12,15 ms przed zmianą, 12,17 ms po zmianie w pełnej jakości
i 6,30 ms w lekkiej. Żaden wariant nie osiąga proponowanych 2 ms w tej rozdzielczości. Pełna jakość
pozostaje domyślna. Q zmniejsza liczbę kroków widoku, oświetlenia i cienia, co upraszcza krawędzie kłębów.
Rozdzielczość sceny jest stała. `?gpu=1` udostępnia czas renderu na panelu oraz `gpuMs` i licznik
`gpuProbki` w `window.__seamless.stats()`. Pomiar nie obejmuje startowego wypieku.

Polecenia do odtworzenia serii na bieżącym kodzie

```sh
node scripts/webgpu/planeta-seamless-demo.mjs --probki 7 --out .tmp/planeta-ciagla/pomiar-gpu
node scripts/webgpu/planeta-seamless-demo.mjs --ruch --probki 7 --out .tmp/planeta-ciagla/pomiar-ruch
node scripts/webgpu/planeta-seamless-demo.mjs --zoom --probki 3 --out .tmp/planeta-ciagla/pomiar-zoom
```

### SDF — sprawdzenie techniczne po wiadomości Fable

W repo jest już przykład zapisu tekstury 3D w TSL. `src/3d/gas/gasGrid.js` tworzy `Storage3DTexture`
i zapisuje do niej przez `textureStore`. Uruchomiony test WGSL w `tests/gasGrid.test.mjs` potwierdza
generowanie zapisu RGBA16F i próbkowania w Node. Nie mierzy kosztu wypieku SDF na karcie.

W [metodzie UHawk](https://blog.uhawkvr.com/rendering/rendering-volumetric-clouds-using-signed-distance-fields/)
pole odległości pozwala pomijać puste odcinki. Na wygląd krawędzi i głębię cieni wpływają też warstwy
detalu, światło kierunkowe i okluzja. U nas detale przemieszczają się z różnymi prędkościami. Bezpieczny
skok musi uwzględniać pełny zasięg tych detali oraz błąd interpolacji, inaczej może ominąć brzeg chmury.
Sam SDF nie usuwa zmiany pokrycia podczas przechodzenia między modelami w F.5.

### F.5 — dolne piętro z niskiej orbity

W lukach między dużymi masami pozostaje widoczny ten sam model kłębów, przez który przelatuje kamera.
Przepuszczalność górnej warstwy decyduje, czy trzeba próbkować dolną. Wygaszenie szczegółu zależy od
rozmiaru piksela na warstwie. Osobno liczony jest też wkład tych niskich chmur w cień.

Korelacja dla wybrzeża przy 1440 × 900, tą samą metodą co w tabeli F.5 powyżej

| Wysokości w km | 25–50 | 50–100 | 100–200 | 200–400 | 400–800 | 800–1600 |
|---|---:|---:|---:|---:|---:|---:|
| Przed, `chmury-zoom` | 0,605 | 0,726 | 0,763 | 0,694 | 0,954 | 0,963 |
| Po, `orb-skok-zoom` | 0,606 | 0,730 | 0,807 | 0,906 | 0,923 | 0,954 |

Największa poprawa przypada na 200–400 km. Na 400–800 km korelacja nieco spadła. Różnice RGB przy
przesunięciu kamery o 3 px (`orb-skok-ruch`) wyniosły 0,267 na 300 km, 1,418 na 95 km i 1,357 na 25 km.
Na 300 km drobne chmury zwiększają też różnicę po celowym błędzie wyrównania o 1 px z 2,110 do 5,293.
W tym samym kadrze koszt GPU chmur na 400 km w serii zoomu wyniósł 2,315 ms wobec poprzednich 1,603 ms.

### Próba SDF w locie

`?widok=przelot&sdf=1&gpu=1` otwiera wybrzeże. B przełącza modele na tej samej kamerze, Q zmienia jakość.
Zwykły adres pozostawia model klasyczny. Wariant do porównania używa dwóch lokalnych tekstur 3D RGBA16F
o łącznym rozmiarze 24,5 MiB. Rzut styczny na sferę pozwala uniknąć powtarzalnego kafla. Przy przesuwaniu
środka o ponad 6 km siatka przemieszcza się o całe komórki względem wiatru. Wypiek odświeża się również
po zmianie rodzaju chmur i po 85 sekundach czasu materiałów. Zmiana słońca uruchamia tylko etap światła.

Pierwsza wersja z kształtem bezpośrednio interpolowanym z komórek zaokrąglała kłęby. W bieżącej wersji
SDF pozwala pomijać puste przedziały. W zajętym obszarze działa ta sama erozja co w klasycznym locie.
Bliski cień powstaje w pikselu, długi cień i dostęp światła nieba pochodzą z wypieku. Na brzegach mogą
znikać cienkie włókna, które nie weszły w wycinek 3D. Waga pola maleje od 23 do 40 km n.p.m.
Obie wersje korzystają z jednego marszu, również podczas zmiany wagi.

#### Porównanie przy nachyleniu 79°

Ta sama kamera, czas 0, RTX 5080, pełna rozdzielczość sceny. Od mediany czasu GPU odejmuję medianę
bez chmur. Pierwsza seria to 9 próbek, druga 7. Koszt odświeżenia pola jest osobnym pojedynczym
odczytem compute. W kolumnie „Spadek” punktem odniesienia jest klasyczna pełna jakość. Obciążenie
karty przez inne procesy zmieniało się w trakcie testów, więc porównanie jest orientacyjne.

| Rozdzielczość | Ujęcie | Wys. w m | Klasyczny w ms | Lekki w ms | SDF w ms | Wypiek w ms | Spadek |
|---|---|---:|---:|---:|---:|---:|---:|
| 1440 × 900 | Wybrzeże | 6750 | 4,13 | 2,06 | 1,22 | 0,42 | 70% |
| 1440 × 900 | Rzeka | 6750 | 4,08 | 2,05 | 1,80 | 0,45 | 56% |
| 1440 × 900 | Cyklon | 6750 | 3,82 | 1,89 | 1,92 | 0,50 | 50% |
| 1440 × 900 | Góry | 3950 | 5,20 | 2,55 | 3,54 | 0,51 | 32% |
| 5120 × 1440 | Wybrzeże | 6750 | 21,22 | 11,02 | 6,30 | 0,53 | 70% |
| 5120 × 1440 | Rzeka | 6750 | 21,02 | 11,08 | 9,66 | 0,57 | 54% |
| 5120 × 1440 | Cyklon | 6750 | 23,12 | 12,04 | 11,18 | 0,61 | 52% |
| 5120 × 1440 | Góry | 3950 | 25,00 | 12,43 | 16,76 | 0,63 | 33% |

Najwięcej zyskują kadry z długimi pustymi odcinkami. W gęstych chmurach w górach tryb lekki jest
szybszy od SDF w pełnej jakości. Przy 5120 × 1440 żaden z tych kadrów nie spełnia roboczego celu 2 ms.
Zdjęcia i dane są w `.tmp/planeta-ciagla/sdf-wspolny/` i `.tmp/planeta-ciagla/sdf-wspolny-5120/`.
Lokalny podgląd `.tmp/planeta-ciagla/porownanie-sdf.html` odwołuje się do tych dwóch zestawów PNG.

```sh
node scripts/webgpu/planeta-seamless-demo.mjs --lot --probki 9 --out .tmp/planeta-ciagla/sdf-wspolny
node scripts/webgpu/planeta-seamless-demo.mjs --lot --width 5120 --height 1440 --probki 7 --out .tmp/planeta-ciagla/sdf-wspolny-5120
```

#### Kontrola w kadrach odniesienia

5120 × 1440, automatyczne pochylenie kamery, po 7 próbek. Pierwsze cztery kolumny czasowe dotyczą
całej sceny w ms, ostatnie dwie samej warstwy chmur. Kreska oznacza pułap poza zasięgiem SDF.
Pomiar `node scripts/webgpu/planeta-seamless-demo.mjs --sdf --probki 7 --bezPng --out .tmp/planeta-ciagla/sdf-wszystkie`.

| Miejsce | Wys. w m | Bez | Klasyczny | Lekki | SDF | Koszt klasycznego | Koszt SDF |
|---|---:|---:|---:|---:|---:|---:|---:|
| Góry | 12031000 | 0,85 | 7,19 | 4,30 | — | 6,34 | — |
| Góry | 2000000 | 1,75 | 11,34 | 6,88 | — | 9,59 | — |
| Góry | 400000 | 2,40 | 14,51 | 9,48 | — | 12,11 | — |
| Góry | 95000 | 2,09 | 23,37 | 13,01 | — | 21,28 | — |
| Góry | 20000 | 1,91 | 14,74 | 8,23 | 15,66 | 12,83 | 13,75 |
| Góry | 3000 | 1,70 | 18,17 | 10,11 | 12,55 | 16,47 | 10,85 |
| Góry | 1200 | 1,77 | 16,27 | 8,77 | 11,50 | 14,49 | 9,72 |
| Góry | 120 | 1,42 | 8,61 | 4,90 | 6,53 | 7,19 | 5,11 |
| Góry | 2 | 1,00 | 8,70 | 4,74 | 6,32 | 7,70 | 5,32 |
| Rzeka | 60000 | 2,11 | 17,48 | 10,32 | — | 15,37 | — |
| Rzeka | 6000 | 1,93 | 18,55 | 10,40 | 8,51 | 16,62 | 6,58 |
| Rzeka | 600 | 1,53 | 13,88 | 7,96 | 6,74 | 12,34 | 5,20 |
| Rzeka | 8 | 0,73 | 20,83 | 11,61 | 8,73 | 20,10 | 8,01 |
| Wybrzeże | 25000 | 2,05 | 10,21 | 6,20 | 11,62 | 8,16 | 9,57 |
| Wybrzeże | 6700 | 1,94 | 15,83 | 9,05 | 4,79 | 13,89 | 2,85 |
| Wybrzeże | 40 | 0,97 | 16,66 | 8,83 | 10,25 | 15,69 | 9,28 |

SDF obniżył koszt w 9 z 11 porównywalnych kadrów. Nad górami na 20 km i nad wybrzeżem na 25 km
klasyczny marsz z góry jest tańszy. W przejściu od 23 do 40 km oba źródła oświetlenia mają udział
w wyniku, a skoki są wyłączone przy częściowej wadze, aby nie pomijać klasycznej części gęstości.
Wersja próbna z dwoma pełnymi marszami dawała przy 20 km nad górami 35,00 ms za chmury. Wspólna
pętla obniżyła ten wynik do 13,75 ms. Z tego względu SDF pozostaje wariantem do porównań z bliska.

### F.5 — wierzchołki i stabilność w warstwie (14 grudnia 2026)

Na ławicy z 18 km oraz na ścianie cyklonu z 35 km przy zatrzymanym czasie widać było gładkie
ścięcia i regularne prążki. Profil wysokości i dodatkowe odrzucanie próbek dawały sąsiednim
kolumnom prawie wspólny pułap. Teraz lokalny wierzchołek zmienia się z położeniem na sferze,
a próg gęstości narasta pod kopułą. Światło i wypiek SDF korzystają z tej samej gęstości.

W oku cyklonu rozrzut zależał od numeru piksela, a układ kroków od położenia kamery.
Próbki mają teraz stałe odniesienie do świata i wiatru. Pominięcie pustego środka zachowuje
podział, również w locie nad stropem. Z góry próbki stopniowo wyrównują się do powłoki.
Ostre przełączanie podziału przy jednym kącie zostawiało cienki łuk w locie nad rzeką.

Pomiar `node scripts/webgpu/planeta-seamless-demo.mjs --stabilnosc --sdf` w 1024 × 640
z zatrzymaną pogodą. W tabeli jest średnia bezwzględna różnica kanału RGB w skali 0–255.
Przy obrocie porównujemy dokładnie te same promienie na dwóch wierszach odległych o 9 px.
W locie porównujemy środkowe 40 × 40 px po przesunięciu o 90 m wzdłuż osi widoku.
Ten drugi pomiar obejmuje również paralaksę. Dla 16,5 km jest tylko pomiar po zmianie.

| Model | Obrót przed | Obrót po | Lot 6,75 km przed | Lot 6,75 km po | Nad chmurami 16,5 km po |
|---|---:|---:|---:|---:|---:|
| Klasyczny | 5,346 | 0,009 | 1,478 | 0,470 | 0,367 |
| SDF | 4,594 | 0,015 | 0,561 | 0,522 | 0,413 |

W próbie `--ruch` nad wybrzeżem po przesunięciu o 3 px na wysokościach 300 / 95 / 25 km
wynik klasyczny zmienił się z 0,267 / 1,418 / 1,357 na 0,230 / 1,209 / 1,177.

Koszt samych chmur w ms na RTX 5080, 1440 × 900. Od mediany klatki z chmurami odejmujemy
medianę bez chmur. Punktem odniesienia jest powyższa seria SDF. Nowa seria używa ustawień
`--lot --probki 7`. Wypiek jest osobny. W trzech kadrach stabilizacja podniosła koszt.

| Ujęcie | Klasyczny przed | Klasyczny po | SDF przed | SDF po |
|---|---:|---:|---:|---:|
| Wybrzeże | 4,134 | 5,179 | 1,220 | 1,758 |
| Rzeka | 4,085 | 5,783 | 1,801 | 2,676 |
| Cyklon | 3,824 | 4,461 | 1,917 | 2,644 |
| Góry | 5,203 | 4,938 | 3,542 | 3,177 |

### G.1–G.4 — wspólne wejście gęstości (14 grudnia 2026)

`gestoscChmur` w `dema/planeta-seamless/poleChmur.js` przekazuje bieżący punkt, wartość bazową
i rodzaj odczytu do opcjonalnej funkcji `gestosc(km, baza, odczyt)` z czwartego argumentu
`scenaPlanety`. Współrzędne są w kilometrach od środka planety, przed odjęciem dryfu wiatru.
Na orbicie wysokość próbki w rozciągniętej powłoce wraca do fizycznego przedziału 1,24–11,6 km.
Pierzaste mają własne piętro na 12,35 km i przekazują krycie.

| Ścieżka | Odczyty |
|---|---|
| Lot i widok z ziemi | `widok`, `slonce`, `grunt`, `pierzaste` |
| Dolne piętro z niskiej orbity | `niskie-widok`, `niskie-slonce` |
| Wypiek SDF | `sdf-masa`, `sdf-slonce`, `sdf-niebo` |
| Bryła orbitalna | `orbita-widok`, `orbita-slonce`, `orbita-grunt` |

Mapa frontów powstaje raz na planetę. Jej kanał skupisk opisuje pogodę bazową. Włączenie tam
lokalnego śladu utrwaliłoby go na cały czas lotu. Wypiek odległości uwzględnia sumę obszarów
zajętych przez wzór bazowy i zmienioną gęstość. Wyrwa w chwili wypieku nie wydłuży więc skoku,
gdy chmura wróci. Do wypieku światła trafia gęstość bazowa, a zmiana jest nakładana raz w każdej próbce.
W wariancie z aktywnym wejściem oświetlenie w locie i cień na gruncie korzystają z bieżącego pola
w całym kadrze. To zachowawcze rozwiązanie może kosztować więcej. Promień światła może przechodzić
przez obszar zmiany, nawet gdy promień widoku go omija.

`zajetyOdcinek` wywołuje `przecina(odKm, doKm)` przed pierwszym skokiem, na odcinku przyciętym do
warstwy, zasięgu marszu i gruntu. Przy trafieniu marsz odwiedza kolejne przedziały
na całym odcinku. Waga SDF wynosi 0, maska gęstości 1, skok 0. Wyłączone są również skrót przez oko
cyklonu i odrzucanie próbek powyżej lokalnego profilu. Dzięki temu skok nie może zacząć się przed
obszarem i ominąć jego wnętrza. Bez czwartego argumentu funkcja zwraca pustą maskę już przy budowie grafu.

**Ograniczenia i uwagi do szkicu.** Obszar ochrony powinien obejmować też przemieszczoną masę poza
kadłubem. Sam brak skoków nie gwarantuje trafienia w detal mniejszy od odstępu próbek. W locie
odstęp płaszczyzn w pełnej jakości wynosi 312,5 m przed podziałem bliskich komórek, a z orbity
ślad może być węższy niż piksel. Przy ewentualnym składaniu klatek ta sama maska musi objąć
również poprzednie położenie zmiany. Takie piksele wymagają pełnej rozdzielczości i odrzucenia
historii. Nie ma jeszcze składania klatek, symulacji przepływu, śladu ani statku.

**Sprawdzenie wariantu domyślnego.** Seria `--sdf --lekkaPng --probki 7` w 5120 × 1440 na RTX 5080,
czas pogody 0. Katalogi `.tmp/planeta-ciagla/g-przed` i `.tmp/planeta-ciagla/g-po`. Wszystkie
59 par PNG jest identycznych bajt w bajt. W 15 parach plików WGSL dla gruntu, nieba, mapy frontów
i SDF nie zmienił się żaden bajt. Kolumny podają medianę czasu całej klatki GPU w ms przed i po
zmianie. Po odjęciu czasu bez chmur mediana różnic w parach wyniosła −0,004 ms w pełnej jakości,
−0,002 ms w lekkiej i −0,003 ms dla SDF. Pojedyncze pomiary zmieniały się do 4,9%.
Kod GPU jest ten sam, te różnice nie świadczą o przyspieszeniu.

| Kadr | Bez chmur | Pełna jakość | Lekka | SDF |
|---|---:|---:|---:|---:|
| Góry 12 031 000 m | 0,852 → 0,866 | 7,355 → 7,347 | 4,417 → 4,410 | — |
| Góry 2 000 000 m | 1,756 → 1,754 | 11,838 → 11,844 | 7,140 → 7,120 | — |
| Góry 400 000 m | 2,325 → 2,325 | 14,625 → 14,653 | 9,635 → 9,635 | — |
| Góry 95 000 m | 1,980 → 1,972 | 24,800 → 24,667 | 14,457 → 14,445 | — |
| Góry 20 000 m | 1,832 → 1,852 | 12,945 → 12,929 | 7,619 → 7,602 | 13,818 → 13,849 |
| Góry 3000 m | 1,638 → 1,646 | 13,513 → 13,512 | 7,592 → 7,605 | 8,616 → 8,658 |
| Góry 1200 m | 1,548 → 1,562 | 10,667 → 10,728 | 6,665 → 6,671 | 7,881 → 7,865 |
| Góry 120 m | 1,262 → 1,274 | 6,319 → 6,318 | 4,200 → 4,226 | 4,568 → 4,572 |
| Góry 2 m | 0,918 → 0,921 | 6,945 → 6,963 | 4,280 → 4,289 | 4,928 → 4,950 |
| Rzeka 60 000 m | 1,950 → 1,956 | 19,827 → 19,787 | 11,703 → 11,694 | — |
| Rzeka 6000 m | 1,691 → 1,696 | 17,005 → 17,072 | 9,401 → 9,435 | 7,997 → 7,999 |
| Rzeka 600 m | 1,366 → 1,371 | 11,686 → 11,692 | 6,551 → 6,570 | 7,672 → 7,660 |
| Rzeka 8 m | 0,723 → 0,727 | 15,849 → 15,833 | 8,423 → 8,398 | 9,674 → 9,674 |
| Wybrzeże 25 000 m | 1,874 → 1,885 | 11,001 → 10,985 | 6,570 → 6,570 | 12,279 → 12,286 |
| Wybrzeże 6700 m | 1,697 → 1,703 | 13,371 → 13,928 | 7,662 → 7,960 | 4,917 → 5,073 |
| Wybrzeże 40 m | 0,889 → 0,926 | 13,460 → 14,113 | 7,167 → 7,220 | 9,512 → 9,675 |

**Sprawdzenie ochrony w locie.** W próbie WebGPU w 800 × 500 włączyłem wejście bez zmiany gęstości
i predykat badający środek każdego odcinka. Wybrzeże, rzeka i cyklon na 6750 m oraz góry na 3950 m
dały po 0 różnych pikseli między klasycznym marszem i aktywnym SDF z ochroną. Po wyłączeniu samej
ochrony różniło się odpowiednio 41 403, 35 753, 25 801 i 65 003 pikseli. Obrazy i wyniki są w
`.tmp/planeta-ciagla/g-aktywny`. Test obejmuje decyzję o pomijaniu próbek, bez symulacji statku.

W drugiej próbie obszarem zajętym była kula o promieniu 450 m ze środkiem 1,5 km przed kamerą.
W tych samych czterech kadrach wewnątrz rzutu kuli liczba pikseli różniących się od marszu
klasycznego wyniosła 0. Na zewnątrz liczba pikseli różniących się od SDF bez ochrony również
wyniosła 0. Przy porównaniu wyłączyłem pas ±2 px wokół obliczonego obrysu. Wyniki są w
`.tmp/planeta-ciagla/g-sfera`. Modele różnią się detalem, więc przy rzeczywistym użyciu maski
warto wygasić wpływ SDF w pasie na zewnątrz chronionego obszaru, żeby ukryć granicę przejścia.

### H. Kłęby i cień przy zmianie skali

**Odtworzenie.** Zakole dopasowałem do przebiegu rzeki z materiałów użytkownika. Środek
jest przybliżony, bo w obrazie brakuje pozy kamery. W demie to punkt 4, adres
`dema/planeta-seamless.html?widok=zakole&czas=0`. Przyciskiem „Kłęby” lub K przełącza się
A (liczne, ustawienie początkowe) i B (rzadkie, także `&kleby=rzadkie`). W B próg jest wyższy
do 0,048 w pogodnych rejonach na całej drodze od gruntu do orbity. Wpływ maleje pod frontem,
w ławicy i burzy. Zmiana trafia też do cienia i odświeża lokalne pole SDF.

**Zależność od kamery.** W starym ujęciu zakola wkład chmur spadał do 39,4% przy przejściu
z 200 do 400 km i do 43,8% przy następnym podwojeniu. `widoczneKleby` wygaszało dolne piętro
w obrazie i w cieniu. Dodatkowo przejście na orbitę zmieniało wzajemny udział dwóch przybliżeń
tej samej bryły. Po zmianie rozmiar piksela na warstwie steruje dokładnością marszu i szerokością
filtra. Osobno nakładam górne piętro z jego przepuszczalnością. Waga 40–360 km i przejście
155–330 km po promieniu skośnym dotyczą dużych mas. Średnia szumu w czterech skalach zajmuje
1 MiB w teksturze 3D. Szersze przejście przez próg gęstości przybliża pokrycie po usunięciu
drobnego kontrastu. Dla częściowego pokrycia jest też korekta jasności po uwzględnieniu krzywej ACES.

Pozostają ograniczenia dla horyzontu. W locie nisko nad gruntem koniec marszu wygasa
na granicy zasięgu, a odległy początek warstwy (15–58 km) ma mniejszy udział do pułapu
18 km. Na orbicie dolne piętro zanika dla odcinków **wewnątrz** powłoki długich na 25–60 km.
Pierzaste łagodnie gasną na stycznej. Te ograniczenia nie działają w pionowym pomiarze H.
Przesłonięcie gruntem, mgła, zmierzch i ciemna strona planety nadal wpływają na widoczność.

**Ziarno i prążki.** Pierwsza próbka przekraczająca próg potrafiła przełączyć światło całej
wysokiej kolumny. Oświetlenie liczę w punkcie ważonym wkładem w krycie i przepuszczalnością
przed próbką. Bliski i daleki odcinek cienia są rozłączne. Wygładzam też drobną erozję i połysk.
Osobna próba z wyłączonymi tylko pierzastymi potwierdziła pochodzenie falistych prążków
(`.tmp/planeta-ciagla/h-bez-pierzastych`). Odpowiadało za nie silne rozciągnięcie drobnego
szumu po wygięciu współrzędnych. Nieregularny detal moduluje teraz szerokie pasma pogody.
Porównanie z 50 km nad morzem jest w `.tmp/planeta-ciagla/zoom-pierzaste.png`.

**Pomiar nad tym samym obszarem.** `node scripts/webgpu/planeta-seamless-demo.mjs --zoom --miejsce 4 --out .tmp/planeta-ciagla/zakole-a`.
Dla B dodaj `--rzadkie` i zmień katalog. Zatrzymana pogoda, pełna jakość, pionowy widok
1440 × 900. Każdy punkt porównania to średnia dodatniej różnicy jasności z chmurami i bez nich
z F.5 (`clamp(ΣΔRGB / 250, 0, 1)`). Pole 16 × 16 px w bliższym kadrze odpowiada 8 × 8 px
w środkowej części dalszego. Tabela pokazuje iloraz średniej dalszej i bliższej. Jeden oznacza
ten sam wkład w obraz. To przybliżenie uwzględniające wpływ tła, paralaksy i oświetlenia.
Nie mierzy bezpośrednio objętości wody w chmurach.

| Miejsce i wariant | 25 → 50 km | 50 → 100 | 100 → 200 | 200 → 400 | 400 → 800 | 800 → 1600 |
|---|---:|---:|---:|---:|---:|---:|
| Zakole A | 1,030 | 1,017 | 1,031 | 1,002 | 0,942 | 0,954 |
| Wybrzeże A | 0,943 | 1,058 | 1,037 | 1,054 | 1,033 | 1,012 |
| Rzeka A | 1,044 | 0,869 | 1,100 | 1,088 | 1,081 | 1,058 |
| Góry A | 1,137 | 1,129 | 0,896 | 0,950 | 0,915 | 0,970 |
| Zakole B | 0,940 | 0,993 | 1,008 | 0,960 | 0,881 | 0,900 |
| Wybrzeże B | 0,916 | 1,082 | 0,996 | 1,040 | 1,003 | 0,955 |
| Rzeka B | 1,041 | 0,872 | 1,099 | 1,085 | 1,071 | 1,034 |
| Góry B | 1,136 | 1,131 | 0,902 | 0,959 | 0,911 | 0,947 |

**Oddzielny pomiar cienia.** W diagnostycznej kopii materiału na gruncie wyprowadziłem
`1 − cienChmur` bez bryły wysokiej, barw gruntu, ACES i chmur przed kamerą. Po odwróceniu
sRGB policzyłem te same średnie dla przyciemnienia. Przy przejściu od 200 do 400 km nad
zakolem w B przyciemnienie wynosi 1,452% i 1,296%. Wyniki w `h10-cien` i `h10-cien-b`.

| Miejsce i wariant | 25 → 50 km | 50 → 100 | 100 → 200 | 200 → 400 | 400 → 800 | 800 → 1600 |
|---|---:|---:|---:|---:|---:|---:|
| Zakole A | 1,010 | 1,003 | 0,958 | 0,938 | 1,009 | 0,929 |
| Wybrzeże A | 1,018 | 1,002 | 0,963 | 0,978 | 1,028 | 0,921 |
| Rzeka A | 1,003 | 0,991 | 1,000 | 1,014 | 1,039 | 1,000 |
| Góry A | 0,997 | 0,983 | 0,962 | 0,948 | 1,005 | 0,974 |
| Zakole B | 1,018 | 1,022 | 0,944 | 0,893 | 0,983 | 0,907 |
| Wybrzeże B | 1,029 | 1,010 | 0,938 | 0,966 | 1,024 | 0,901 |
| Rzeka B | 1,003 | 0,992 | 1,003 | 1,017 | 1,038 | 1,001 |
| Góry B | 0,997 | 0,984 | 0,963 | 0,953 | 1,010 | 0,973 |

**Kontrola detalu.** `bialePunkty` liczy piksele o średniej RGB co najmniej 180/255 i przyroście
sumy kanałów o co najmniej 80 względem wersji bez chmur, gdy żaden z ośmiu sąsiadów nie osiąga
160/255. Przed zmianą nad zakolem na 100 km było ich 23. W obu nowych seriach było ich 0 w 56 kadrach.
Druga kontrola liczyła spójne jasne plamy z takim rdzeniem, z sąsiedztwem ośmiokierunkowym,
progiem brzegu 145/255 i pominięciem plam urwanych przez ramkę obrazu. Najmniejsza miała
4 piksele w A i 3 w B. To pole plamy w pikselach, nie jej średnica. Wyniki w `wyspy-barwa.json`.

**Materiały do porównania** w `.tmp/planeta-ciagla/`. Interaktywna galeria `zoom-kleby.html`
daje powiększenie 1∶1, zmianę wariantu i wysokości w tym samym oknie. Plansze `zoom-land.png`,
`zoom-river.png`, `zoom-coast.png` mają po siedem wysokości w trzech wierszach.
Katalogi sprzed zmiany to `h-lad-przed` (zakole pod indeksem 2), `h-rzeka-przed` i `h-przed`.
Po zmianie `h10` i `h10-b` mają zakole pod indeksem 4. W porównaniu obu ustawień wykorzystałem
te same ujęcia bez chmur z `h-po`. W trybie `--zoom` narzędzie pobiera obie wersje za każdym razem.

**Czas GPU.** Mediana siedmiu próbek całej klatki w ms, 5120 × 1440, czas pogody 0,
`--sdf --lekkaPng --probki 7`. Seria sprzed zmiany jest w `g-po`, po zmianie w `h-referencje`.
Po ostatniej korekcie szerokości filtra powtórzyłem jedyny kadr tej serii w zmienionym
zakresie skali (400 km, katalog `h10-400`, bez SDF, który przy tym oddaleniu jest nieaktywny).
Tabela uwzględnia powtórkę. Wszystkie 16 PNG bez chmur jest identycznych bajt w bajt z serią
sprzed zmiany. Testy obszaru i strażników z włączonymi długimi próbami przeszły 67/67.

| Miejsce | Wys. (m) | Bez chmur po | Pełna przed → po | Lekka przed → po | SDF przed → po |
|---|---:|---:|---:|---:|---:|
| Góry | 12031000 | 0,85 | 7,35 → 7,93 | 4,41 → 5,55 | – |
| Góry | 2000000 | 1,69 | 11,84 → 19,72 | 7,12 → 13,34 | – |
| Góry | 400000 | 2,48 | 14,65 → 17,73 | 9,63 → 11,72 | – |
| Góry | 95000 | 1,92 | 24,67 → 24,39 | 14,45 → 14,86 | – |
| Góry | 20000 | 1,77 | 12,93 → 15,01 | 7,60 → 8,66 | 13,85 → 16,46 |
| Góry | 3000 | 1,57 | 13,51 → 16,17 | 7,61 → 8,99 | 8,66 → 10,29 |
| Góry | 1200 | 1,50 | 10,73 → 12,83 | 6,67 → 7,88 | 7,87 → 9,35 |
| Góry | 120 | 1,22 | 6,32 → 7,32 | 4,23 → 4,78 | 4,57 → 5,06 |
| Góry | 2 | 0,90 | 6,96 → 7,75 | 4,29 → 4,76 | 4,95 → 5,30 |
| Rzeka | 60000 | 1,89 | 19,79 → 23,03 | 11,69 → 13,35 | – |
| Rzeka | 6000 | 1,64 | 17,07 → 20,43 | 9,44 → 11,11 | 8,00 → 9,41 |
| Rzeka | 600 | 1,36 | 11,69 → 11,95 | 6,57 → 6,84 | 7,66 → 7,50 |
| Rzeka | 8 | 0,72 | 15,83 → 16,89 | 8,40 → 8,91 | 9,67 → 9,79 |
| Wybrzeże | 25000 | 1,81 | 10,98 → 13,20 | 6,57 → 7,74 | 12,29 → 14,95 |
| Wybrzeże | 6700 | 1,75 | 13,93 → 16,00 | 7,96 → 8,96 | 5,07 → 5,73 |
| Wybrzeże | 40 | 0,90 | 14,11 → 14,50 | 7,22 → 7,63 | 9,68 → 9,88 |

Największa różnica przypada na widok z 2000 km. Wcześniej w tej skali znikało całe dolne
piętro wraz z cieniem. Dziś kosztuje marsz w lukach górnej warstwy i filtrowanie gęstości.
Budżet zadania B pozostaje otwarty. Do porównań kolejnych optymalizacji należy zachować pomiar
H, żeby redukcja liczby próbek nie usuwała skupisk.

#### 14 grudnia · Wariant B, profil terenu i zasięg roślinności

Użytkownik wybrał B. Na zakolu (`--zoom --miejsce 4`, 1440 × 900, czas 0) stosunek średniego wkładu
chmur nad wspólnym obszarem dla kolejnych podwojeń od 25 do 1600 km wyniósł 0,9465 / 0,8824 / 0,9939 /
0,9609 / 0,8908 / 0,9086. We wszystkich siedmiu kadrach licznik izolowanych białych pikseli wyniósł 0.

Pomiar GPU na tej samej nowej rzeźbie i wariancie B, 16 kadrów odniesienia, 1440 × 900, po 7 próbek.
Porównanie dotyczy tylko zmiany próbkowania chmur. Wersja odniesienia używa poprzednich `chmury.js`
i `filtrKlebow.js`. Koszt to różnica median z chmurami i bez nich w danym kadrze. Średnia tych różnic
spadła z 3,43 do 3,15 ms w pełnej jakości i z 2,01 do 1,84 ms w lekkiej. Najdroższe ujęcie z 2000 km
spadło z 7,66 do 6,00 ms, na 95 km koszt wzrósł z 4,55 do 4,80 ms. Inne sesje obciążały GPU.
To pomiar orientacyjny. Cel 2 ms przy 5120 × 1440 pozostaje otwarty. Kształt ogranicza przedział
próbek światła, cień przerywa marsz po nasyceniu, a filtr pomija odczyt przy zerowej wadze.

Na tej samej mapie spływu porównano po 4096 punktów w kwadracie. Różnica wysokości między 5. i 95.
percentylem w górach (miejsce 0, bok 30 km) rośnie z 1173 do 2409 m. Na wyżynie (miejsce 4, bok 400 m)
rośnie z 7 do 34 m. Profil jest wspólny dla CPU i GPU. Zmiana dotyczy prototypu ciągłej planety.
Budowa miasta nadal liczy drogi i działki na płaskim gruncie.

Na planecie model buka i odległy atlas pochodzą z dema miasta. W oddaleniu grupa przyjmuje wysokość
środka, przez co na stromym zboczu dokładność przy ziemi jest mniejsza. Cienie koron są przybliżone.
Po przeskoku najpierw powstają płaty przy kamerze, do 6 na warstwę w jednym wywołaniu.
W demie budowy kępy sięgają 462 m zamiast 132 m i działają w kamerze gry. W próbie z 2,6 km
licznik instancji lasu poza kartkami zmienił się z 0 do 1130. Sprawdzono też drogę, osobną działkę,
cofnięcie, tunel i zjazd. Lokalna galeria porównań jest w `.tmp/planeta-ciagla/teren.html`.

Przebieg `--teren` przy zejściu z orbity wykrył 7 synchronicznych kompilacji po ekranie ładowania.
Po przeniesieniu konwersji sRGB do materiałów i rozgrzaniu ukrytych siatek ten sam przelot wykazał 0.
Na 22 obrazach różnica po zmianie konwersji wyniosła średnio 0,019 i najwyżej 1 na składową RGB w skali 0–255.

Weryfikacja końcowa w 5120 × 1440, wariant B, bez SDF, 16 kadrów po 7 odczytów (`.tmp/planeta-ciagla/c-5120`).
Mediana kosztu chmur wyniosła 12,62 ms w pełnej jakości i 6,57 ms w lekkiej. Najdroższy kadr z 95 km
kosztował odpowiednio 22,19 i 12,92 ms za same chmury. To wynik bieżącej wersji w trakcie pracy innych
sesji. Do porównań zmian w samych chmurach służy powyższy pomiar na identycznej rzeźbie.

### Zbocza i powierzchnia gruntu (15 grudnia 2026)

Wycinek użytkownika odpowiada lewemu zboczu kadru `0-900-0.png` z serii `--teren`.
W obrazie 1440 × 900 lewy górny róg to w przybliżeniu (334, 396), a rozmiar 425 × 331 px.
Porównanie korzysta z serii `.tmp/planeta-ciagla/c-teren2` i `.tmp/planeta-ciagla/d-teren`.

Zygzaki dawał ostry profil grani nakładany również na drobne oktawy interpolowane w sześcianie.
Na ścianach komórek zanikała składowa spadku prostopadła do ściany. Dla 2048 próbek
z testu w `planetaSeamless.test.mjs` stosunek skutecznego nachylenia na ścianie i obok niej
wynosił 0,00086. Na polu gradientowym w czworościanach wynosi 1,00028. Dla czterech największych
skal zachowany jest grzbiet. Rozdzielenie adresu i fazy ułamkowej usuwa także schodki widoczne
z wysokości oczu przy małym przesunięciu względem komórki o szerokości kilkunastu kilometrów.

Pomiar CPU, siatka 64 × 64 wokół pozycji kamery, różnica percentyli 95 i 5 w metrach.

| Obszar | Bok próbki | Przed | Po |
|---|---:|---:|---:|
| Pasmo górskie | 30 km | 2409,15 | 2414,77 |
| Zbocze | 400 m | 28,99 | 31,51 |
| Wyżyna | 400 m | 33,50 | 35,59 |

Zmiana drobnych oktaw przesuwa lokalną wysokość, np. grunt pod punktem górskim
z 2993,92 do 3016,29 m. Przejazd z testu siatki na wysokości 300 m daje sumę bezwzględnych
drugich różnic wysokości podstawy kamery 133,30 m wobec 147,63 m przed zmianą. Pełny profil
nowego terenu ma na tej trasie 589,82 m. Filtr czasowy i zakotwiczenie kółka pozostały bez zmian.

Przelot `--teren --probki 8` objął 11 ujęć w 1440 × 900. Konsola WebGPU bez błędów,
0 synchronicznych kompilacji po ekranie startowym. Mediana czasu GPU bez chmur to 0,653 ms
wobec 0,486 ms w serii odniesienia. W kadrze zbocza z 900 m odpowiednio 0,577 i 0,445 ms.
Przebiegi dzielił czas, a inne sesje także korzystały z karty. Wyniki są orientacyjne.

### Roślinność i rzeźba w skali regionu (15 grudnia 2026)

Pozostałe cztery duże oktawy otrzymały to samo pole gradientowe co mniejsze skale.
Tylko dwa najszersze pasma tworzą granie i tylko na górnym ramieniu profilu.
W kwadracie 30 km wokół celu górskiego różnica percentyli 95 i 5 wzrosła z 2414,77 m
do 2855,65 m. Punkt górski ma 3023,24 m, a „Łąka” 710,47 m n.p.m. Kadry z 95 i 190 km
pokazują zmianę na punktach referencyjnych. Wycinki użytkownika nie zawierały współrzędnych.

Źdźbła sięgają teraz 172 m, kępy 860 m, a osobne korony do 6,9 km. Dalszy obraz
zachowuje wspólny rozkład zieleni i suchych łąk. Trzy odmiany buków dzielą materiał
z modelem uproszczonym. W atlasie odległej grupy wysokość bierze się ze środka płatu,
więc na stromym zboczu część pni może odstawać od gruntu. Przycisk „Korony” prowadzi na 25 m.

Porównanie przed ograniczeniem wysyłki trawy do pola widzenia i po nim dało 29 identycznych
PNG. W kadrze 2 m mediana GPU spadła z 1,574 do 1,368 ms. W osobnej serii po dopracowaniu
kęp (`--roslinnosc --probki 8`, 1440 × 900) mediana z 29 ujęć wyniosła 1,125 ms wobec
0,697 ms przed całą zmianą rzeźby i roślinności. Obciążenie karty między seriami było różne.

Seria `--teren` ujawniła, że drzewa przed chmurą i za nią miały takie samo krycie. Teraz
promień widoku kończy się również na roślinach i odłamach. To dodatkowy koszt w mgle.
Na 1,2 km nad łąką zmiana osi próbkowania tworzyła dwie proste linie. Po uśrednieniu
faz po okręgu średnia bezwzględna różnica jasności sąsiednich pikseli na linii spadła
z 9,19 do 1,83 na 255 (1074 przecięcia), 8 px obok wynosi 1,90–1,92.
W `--stabilnosc --sdf` różnica przy obrocie wyniosła 0,015 dla klasycznych i 0,008 dla SDF.
Po przelocie 90 m wyniosła odpowiednio 0,517 i 0,599, a nad warstwą 0,406 i 0,470.
Wszystkie 11 kadrów bez chmur pozostało identycznych po poprawieniu ich zasłaniania.
W obu seriach terenu WebGPU zgłosiło 0 błędów i 0 synchronicznych kompilacji po starcie.

### H. Powtórki kłębów między orbitą a regionem (15 grudnia 2026)

Na równiku przy 90°E udało się odtworzyć regularne rzędy ze zrzutów. Pole skupisk
wracało co 1 / 0,017 km (58,8 km), detal co 1 / 0,072 km (13,9 km). Filtr przestrzenny
uśredniał detal, eksponując regularny układ skupisk.

`polePrzeplywu` zajmuje 1 MiB. Jeden dodatkowy odczyt 3D daje wektor przesunięcia
i lokalną zmianę pokrycia. Próbka leży na stałym promieniu sfery i porusza się z wiatrem.
Kanały w różnej kolejności przesuwają skupiska, kopuły i mniejsze kłęby. Wszystkie korzystają
z tego samego pola na każdej wysokości, także w cieniu i wypieku SDF. Zmieniają się miejsca
pojedynczych chmur względem wcześniejszej wersji. Mapa frontów pozostaje bez zmian.

`node scripts/webgpu/planeta-seamless-demo.mjs --zoom --miejsce 5 --probki 8`, 1440 × 900.
W tabeli dodatnia korelacja detalu po usunięciu tła, maksimum z przesunięć o okres ±3 px.

| Pułap | Okres w px | Poziomo przed | Poziomo po | Pionowo przed | Pionowo po |
|---|---:|---:|---:|---:|---:|
| 200 km | 277 | 0,459 | 0,036 | 0,370 | 0,061 |
| 400 km | 139 | 0,479 | 0,033 | 0,465 | 0,008 |
| 800 km | 69 | 0,596 | 0,000 | 0,658 | 0,019 |
| 1600 km | 35 | 0,452 | 0,000 | 0,628 | 0,021 |

Przy kolejnych podwojeniach pułapu od 25 do 1600 km stosunek średniego wkładu chmur
nad wspólnym obszarem wynosi 0,859–1,078 nad oceanem i 0,907–1,042 nad łąką.
Na 50 km nad oceanem licznik odnotował jeden izolowany punkt w obu wersjach. W pozostałych
kadrach tych dwóch serii po zmianie było ich zero. Na 400 km koszt chmur wyniósł 2,67 ms
wobec 2,55 ms przed zmianą, na 800 km 3,64 wobec 3,54 ms. W `--stabilnosc --sdf` różnica
przy obrocie to 0,020 i 0,018 na 255, w locie 0,780 i 0,759 (klasyczny i SDF).

### C. Pasma widziane z orbity (15 grudnia 2026)

Przy wysokości 12 031 km i obrazie 1440 × 900 środkowy piksel obejmuje ok. 12,75 km.
Najdalsza próbka lokalnego cienia w `cienGor` leży 6,72 km od wierzchołka. Odstęp siatki
na orbicie wygasza ten cień oraz większość lokalnych oktaw. Zostawały głównie plamy śniegu.

`pasma.js` odczytuje wysokość lądu z `p.mapa` po wypiętrzeniu. Tekstura R16F z mipami
zajmuje 5,33 MiB na GPU. Dwa zasięgi nachylenia, wysokość względem sąsiedztwa oraz
sześć próbek w stronę słońca (do 279 km) wyznaczają światło grani, wypełnienie dolin
i udział skał w zaśnieżonym paśmie. Horyzont uwzględnia krzywiznę planety. To przybliżenie
w płaszczyźnie stycznej z ograniczeniem korekty długości geograficznej przy biegunach.
Wzmocnienie dotyczy obrazu. Wysokości fizyczne, kamera, cień chmur i spływ pozostają wspólne.
R przełącza rzeźbę. C odsłania ląd, L przesuwa słońce.

`node scripts/webgpu/planeta-seamless-demo.mjs --pasma` przełącza R w siedmiu kadrach
z zatrzymaną pogodą. W 1440 × 900 różnica w środku kadru na 12 031, 4200, 1600, 400 i 95 km
wyniosła odpowiednio 12,62, 24,02, 29,04, 29,42 i 11,14 na 255. Na 20 i 3,6 km całe obrazy
były identyczne. Zero synchronicznych kompilacji po starcie i błędów WebGPU.
W oddzielnych przebiegach bez chmur czas GPU na pełnej tarczy wyniósł 0,30 → 0,33 ms,
na 400 km 1,05 → 1,12 ms. Czasy orientacyjne przy równoległej pracy innych sesji.

### B. Pomijanie pustych fragmentów chmur (17 grudnia 2026)

W pełnej rozdzielczości zachowane są położenia próbek, filtr kłębów, cienie i oświetlenie.
`wZasiegu` ogranicza spód i wierzch kolumny również w marszu widoku. Zerowy profil pozwala
pominąć szczegóły kłębu. Wewnątrz chmury promień światła korzysta tylko z pierwszego testu,
bo ponowne rozgałęzienie kosztowało więcej w gęstych partiach. Smugi omijają przedziały
nad warstwą pyłu, a bryła orbitalna z własnym dryfem pomija obroty pasów wiatru.

Chrome WebGPU, 5120 × 1440, 16 ustawień kamery. Średnia różnic między medianami czasu GPU
z chmurami i bez nich w ms (12 odczytów przed, 18 po). Pełna jakość 15,68 → 13,59,
lekka 8,90 → 7,66. Nad rzeką na 600 m pełna 13,50 → 4,59. Nad górami do 3 km sam koszt
chmur wzrósł o 0,07–0,25 ms, czas całej sceny zmienił się o najwyżej 0,05 ms.
Wyniki są orientacyjne i zależą od obciążenia karty.

W `.tmp/koszt-chmur/` serie `przed-duze` i `po-duze` mają 48 identycznych par PNG
po rozkodowaniu, w tym 16 bez chmur. Osobno 24 pary 1440 × 900 i 16 par 1024 × 640
w ruchu, z klasycznym modelem i SDF, również bez różnic. Aby powtórzyć kontrolę, uruchom
`node scripts/webgpu/planeta-seamless-demo.mjs --lekkaPng --out .tmp/po --wzorzec .tmp/przed`
po zapisaniu serii odniesienia z tymi samymi opcjami. Dla ruchu użyj `--stabilnosc --sdf`.

### F.5. Widok podczas lądowania i spod chmur (18 grudnia 2026)

Pod warstwą początek całej siatki próbek przesuwał się z punktem przecięcia promienia
z podstawą chmur. Przy niskim kącie nad horyzontem ruch oka o kilka metrów przesuwał
próbki o dziesiątki metrów. Dodatkowy rozrzut wewnątrz kroku zmieniał fakturę kłębów.
Teraz przy zejściu strome promienie próbkują stałe poziomy wysokości. Przy małym kącie
odstęp wzdłuż promienia ma górną granicę. Każda próbka wypada w środku przedziału,
a drobne skale na krawędzi kłębu są filtrowane zależnie od jego długości.
W demie lądowania punkt odniesienia leży nad wybranym celem, także przy obrocie pod Altem.

`node scripts/webgpu/planeta-seamless-demo.mjs --stabilnosc --sdf --out .tmp/stalosc`
mierzy średnią bezwzględną zmianę kanałów RGB (0–255). Poniższe wyniki dotyczą kadru
1024 × 640 z zatrzymaną pogodą. W trzech próbach kamera przemieszcza się o 40 m wzdłuż
osi widoku, a pomiar obejmuje środkowe 42 × 42 px. Przy horyzoncie oko unosi się o 4 m,
a pomiar obejmuje pas o wysokości 42 px. Zmiana zawiera również naturalną paralaksę.

| Ujęcie w okolicy Doliny Nery | Przed | Po | Po z SDF |
|---|---:|---:|---:|
| Zejście pod kątem 40° od pionu | 3,534 | 0,621 | 0,650 |
| W warstwie | 1,436 | 0,812 | 0,879 |
| Horyzont | 3,107 | 0,884 | 0,852 |
| Od dołu, 13° nad horyzontem | 0,383 | 0,390 | 0,543 |

Kadry porównawcze dotyczą wspólnego renderera planety. Osobno
`node scripts/webgpu/ladowanie-cytadeli-demo.mjs --ciagly --bezPanelu`
sprawdza przelot i zapisuje widoki lądowania, w tym dwa po obrocie wolnej kamery.

### G. Przebicie przez Iglicę B (18 grudnia 2026)

Prototyp działa w `dema/ladowanie-cytadeli.html`. G w czasie lotu lub po lądowaniu
przełącza na stanowisko obok lądowiska. Domyślna ławica nad celem jest opcjonalna.
Przy naturalnej pogodzie ślad widać tylko tam, gdzie tor przecina chmury.

`sladChmur.js` odczytuje z trajektorii przejście osłony przez każdy poziom co 50 m.
Siła oporu i boczny udział strug hamujących dzielone przez prędkość pionową dają
impuls na metr wysokości. Model całkuje rozszerzanie się zanikającego podmuchu
w każdym przekroju, z uwzględnieniem gęstości atmosfery i rozłożenia klap. Przekroje
dryfują z wiatrem. Od 35 do 180 s po przelocie napływ powietrza zamyka prześwit.
Powrót do mapy kończy symulację lądowania.

`przeplywChmur.js` przesyła na GPU 257 przekrojów w jednej teksturze RGBA16F.
Dla próbek objętościowych odtwarza położenie źródłowe kropel i mnoży gęstość
przez pochodną pola źródłowego względem docelowego. Tak powstaje zagęszczony
brzeg, który wpływa też na światło i cień. W odczytach gotowej masy z orbity
i wysokich chmur stosuje tylko mnożnik gęstości. Ślad ma wspólne współrzędne
z pogodą, niezależne od pozycji oka i liczby wyrenderowanych klatek.

Model śladu zakłada pojedyncze zejście przez dany poziom. Poza otoczeniem
kadłuba transport jest poziomy, z profilem pogody kolumny docelowej. Udziały
pędu, czas mieszania i limit promienia 900 m są parametrami demonstratora.

`node scripts/webgpu/ladowanie-cytadeli-demo.mjs --slad --bezPanelu`
porównuje na pauzie niebo po lądowaniu i po zarośnięciu śladu. Stoją zarówno
kamera, jak i pogoda. `--orbitalny` uruchamia ten sam zestaw kadrów dla łuku.

### G. Przepływ w otoczeniu kadłuba (18 grudnia 2026)

W obrębie 576 × 576 × 864 m wokół Iglicy `tunel.js` wyznacza ruch powietrza
na siatce 3D o kroku przestrzennym 9 m. Dolna granica leży 144 m poniżej
podstawy. Prędkość, ciśnienie i wirowość wynikają z poprzedniego stanu gazu,
napływu, przeszkód i źródeł pędu na wylotach dysz. Na obrzeżu siatki wpływ
lokalnego przemieszczenia zanika płynnie. Oś domeny podąża za pochyleniem
kadłuba na łuku. Próbki gęstości dla widoku i oświetlenia uwzględniają
również pionowe przenoszenie kropel. Zagęszczenie na brzegu i długi ślad
po opuszczeniu obszaru nadal liczy model przekrojów.

To przybliżenie nieściśliwego przepływu za falą uderzeniową. Siły toru wynikają
z bilansu na osi osłony. Lokalne wiry z GPU nie zmieniają trajektorii.
Pasmo żaru biegnie z prędkością 0,78 prędkości lotu do 2450 m/s w czasie
pokazu. Napływ w solverze jest spowolniony za falą i ograniczony do 910 m/s.

Do sprawdzenia służy `node scripts/webgpu/ladowanie-cytadeli-demo.mjs --turbulencje --film`.
Pole zachowuje stan na pauzie. Przeskok o ponad osiem kroków lub cofnięcie
w narzędziu rozpoczyna lokalną symulację od świeżego napływu z rozbiegiem
12 kroków. Pozycja, faza włókien i ślad w skali kilometrów wynikają z trajektorii.

### Gaz za falą Iglicy

W obu trybach wejścia `lot.js` przekazuje składową prędkości normalną do osłony
do `hipersonika.js`. Na osi osłony obowiązują [równania skoku na fali normalnej](https://www.grc.nasa.gov/www/BGH/normal.html).
Do Mach 2 gaz ma stałe ciepła właściwe. Powyżej tej prędkości bilans entalpii
obejmuje [drgania i energie wiązań azotu oraz tlenu](https://ntrs.nasa.gov/api/citations/19980237039/downloads/19980237039.pdf#page=33).
Udziały rozpadu wynikają z [modelu gazu dysocjującego](https://www.icas.org/icas_archive/ICAS1958/Page%20287%20Monaghan%20et%20al_opt.pdf#page=4)
stosowanego oddzielnie dla N₂ i O₂. Metoda Illinois zamyka bilans energii,
a iteracja Newtona rozwiązuje równanie pędu dla zmiennej liczby cząstek.

Na dużym Machu przyjmujemy [odstęp fali jak dla kuli](https://ntrs.nasa.gov/api/citations/19710014348/downloads/19710014348.pdf#page=9)
o promieniu osłony 104,5 m. Odstęp maleje wraz ze wzrostem sprężenia.
Do ciśnienia za falą dodajemy ciśnienie dynamiczne pozostałego strumienia.
Przyjęty dla Iglicy współczynnik 0,745 przelicza nadciśnienie na osi na
średni nacisk. Jego rzut wzdłuż i w poprzek toru daje opór i nośność.
Strumień Suttona–Gravesa ma ograniczenie dostępnej energii kinetycznej
i przybliżoną korektę o wzrost entalpii przy gorącej ściance. Osłona gromadzi
ciepło i oddaje je przez promieniowanie oraz konwekcję.

Produkcja elektronów obejmuje [reakcję N + O → NO⁺ + e⁻, wiersz 12 tabeli I](https://ntrs.nasa.gov/api/citations/20000028375/downloads/20000028375.pdf#page=45).
Dla rekombinacji bierzemy [wartość zmierzoną w 300 K](https://journals.aps.org/pra/abstract/10.1103/PhysRevA.57.3627)
i zakładamy zależność β = 4·10⁻¹³ √(300 K / T) m³/s. Na osi czas reakcji
to odstęp fali podzielony przez prędkość za falą. W polu 3D rozwiązujemy
dnₑ/dt = P − βnₑ² po adwekcji, przy lokalnym T i koncentracji atomów.
Tekstura RGBA16F przechowuje nadwyżkę temperatury w K, nₑ w jednostkach
10¹⁷ m⁻³, √(n_N n_O) w jednostkach 10²¹ m⁻³ i zanikającą poświatę.

To model z jedną reakcją jonizacji i jedną temperaturą gazu. Nie obejmuje
pełnej kinetyki plazmy, ablacji ani promieniowania widmowego. Kształt barku
fali, chłodzenie w śladzie i kolory są przybliżeniami na potrzeby obrazu.
Na pionowym torze gorący gaz świeci mimo śladowej jonizacji. Na łuku widać
też niebieskobiałą warstwę przy osłonie. W panelu wartość w ppm opisuje
stosunek liczby elektronów do liczby ciężkich cząstek na osi.
