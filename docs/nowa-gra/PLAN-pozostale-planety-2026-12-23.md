# Wenus i cztery olbrzymy: plan i podział pracy (2026-12-23)

Zlecenie użytkownika z 23.12, dosłownie: „Jedna sesja jedną planeta, spawnuje sobie opusów a sam ich kontroluj.”
Odpowiedział tak na listę planet: nowe są Mars, Ziemia, Merkury i Luna, a zostały Wenus, Jowisz, Saturn, Uran i Neptun.
Księżyce olbrzymów, Tytan, Ceres i Pluton nie wchodzą w ten etap.

Prowadzi sesja `local_75a7096f-439c-4ca3-b9ae-9162be5b40c8` (dalej: prowadzący). Sprawdza wyniki, wpina gotowe gałęzie do `main`
za zgodą użytkownika i zbiera decyzje, które należą do niego. Ten plik zmienia tylko prowadzący.

## Punkt wyjścia

- Domyślny świat gry to duży układ (`src/gra/duzyUklad.js`, tabela `CIALA_DUZE`, reguła `duzy-uklad`). Wszystkie planety mają już
  w nim docelową wielkość, a teren mają cztery ciała z `PLANETY_LOTU` (`src/gra/planeta21/planetyLotu.js`).
- Wenus (R 6051,8 km) to kula z mapą bez gruntu. Olbrzymy są pomniejszone: Jowisz 14 158 km, Saturn 13 321, Uran 10 097, Neptun 9998.
  To propozycja sesji od układu, nie decyzja użytkownika. Ciążenie, ciśnienia i wysokości chmur bierzcie prawdziwe.
- Jowisz i Saturn mają żywą mapę z ruchem pasów na wspólnym silniku `src/3d/gasGiantAtmosphere.js` i `.tsl.js`. Uran i Neptun mają
  po jednej nieruchomej mapie 2048 × 1024.
- Dane terenu ma na karcie najwyżej jedna planeta naraz (`src/gra/planeta21/wymiana.js`), a shadery wszystkich powstają na ekranie
  ładowania.
- Otwarte ustalenia o tych planetach: `docs/nowa-gra/AUDYT-planety-silnik21-2026-12-22.md` (`silnik-1`, `-2`, `-9`, `dane-4`, `k4`, `k9`).

## Sesje i ich pliki

| Sesja | Własne pliki | Część wspólna, którą robi dla innych |
|---|---|---|
| `wenus-p21` | `src/game/planeta21/wenus*.js`, `profilWenus.js`, `scripts/planety/wenus-lot.py`, reguła `wenus.md` | powietrze ciała |
| `jowisz-p21` | `src/game/olbrzymy/`, `src/3d/olbrzymy/`, reguła `olbrzymy.md` | silnik olbrzymów |
| `saturn-p21` | `src/game/pierscienie/`, `src/3d/pierscienie/`, `src/data/pierscienie.js`, `src/game/olbrzymy/profile/saturn.js`, reguła `pierscienie.md` | pierścienie |
| `uran-p21` | `scripts/planety/uran.py`, `src/data/uranAtmosfera.js`, `src/3d/uranAtmosfera.js`, `src/game/olbrzymy/profile/uran.js` | nic |
| `neptun-p21` | `scripts/planety/neptun.py`, `src/data/neptunAtmosfera.js`, `src/3d/neptunAtmosfera.js`, `src/game/olbrzymy/profile/neptun.js` | nic |

W plikach wspólnych każda sesja zmienia tylko wiersz swojej planety: `CIALA_LOTU` (`src/game/planeta21/uklad.js`), `PLANETY_LOTU`,
`CIALA_DUZE`, `PLANET_MAPS` (`src/3d/planetMaps.js`), `ATMOSFERY_PLANET` (`src/data/atmosferyPlanet.js`), `BUILDERS`
(`src/3d/planet3d.assets.tsl.js`). Silnik planet skalistych (`dema/planeta-seamless/`) zmienia tylko Wenus, a `obraz.js`, `modul.js`
i `lotPlanetarny.js` pod ciało bez gruntu tylko Jowisz. Wiersza do indeksu w `AGENTS.md` nie dopisujcie, podajcie go w raporcie.

## Części wspólne

**Powietrze ciała (Wenus, pierwszy krok, osobny commit).** Fizyka lotu zna dziś jedno ziemskie powietrze pomnożone przez liczbę.
Nowy czysty moduł `src/game/planeta21/powietrzeCial.js`:
- `POWIETRZE_CIAL[id] = { gaz, kappa, warstwy: [[z, T, p], …], kres }`, jednostki SI: `gaz` to stała gazu w J/(kg·K), `z` może być ujemne;
- `powietrzeCiala(k, z, out)` wpisuje `out.temp`, `out.rho`, `out.cis` i `out.dzwiek`. Czyta to `aerodynamika.js` i panel lotu;
- ciało bez wpisu daje co do bitu dzisiejszy wynik (Planeta 21, Ziemia, Mars, Luna, Merkury), co pilnuje test.

**Silnik olbrzymów (Jowisz).** Jedna scena chmur bez gruntu dla czterech planet, z tym samym kontraktem co `scenaRegolitu`
(`{ scena, ustaw, wczytaj, zwolnij, tekstury, uniformy }`).
- Graf shadera jest JEDEN dla wszystkich olbrzymów. Różnice siedzą w uniformach i teksturach profilu, bo każdy osobny graf wydłuża
  ładowanie i zajmuje pamięć.
- Profil planety to jeden plik w `src/game/olbrzymy/profile/`: piętra chmur, mgła i jej barwa z głębokością, wiry, wiatr, pioruny,
  wiersz powietrza, głębokość graniczna.
- Barwy pasów i miejsca wirów pochodzą z tych samych danych co mapa z orbity, więc plama widziana z góry jest w tym samym miejscu
  po wlocie.
- Baza to pierwszy odcinek pracy: jedno piętro chmur, ciągłe przejście z orbity do środka, lot i powrót, opis formatu profilu.

**Pierścienie (Saturn).** Jeden moduł dla Saturna, Urana i Neptuna: dysk z daleka, bryły lodu wokół okrętu, cień pierścieni na
planecie i planety na pierścieniach. Wiersz planety w `src/data/pierscienie.js`, graf jeden.

**Mapy i ruch pasów (Uran, Neptun).** Nowe modele na istniejącym `gasGiantAtmosphere.*`. Zmianę samego silnika pasów uzgadnia się
z `jowisz-p21`. Docelowo oba lodowe olbrzymy mają jeden graf 'lodowy' (`src/3d/lodowyOlbrzym.*` z gałęzi Neptuna): Urana przenosi na niego
jego sesja na początku etapu 2, bez zmiany wyglądu.

## Kolejność

1. Teraz: Wenus od powietrza ciała, Jowisz od bazy silnika, Saturn od pierścieni, Uran i Neptun od map i ruchu pasów.
2. Gdy powietrze ciała jest zapisane, `wenus-p21` pisze do `jowisz-p21` (numer commita). Jowisz scala go do swojej gałęzi.
3. Gdy baza silnika działa, `jowisz-p21` kończy turę raportem. Prowadzący ją sprawdza i pisze do Saturna, Urana i Neptuna, z której
   gałęzi ją wziąć. Do tego czasu te trzy sesje nie zaczynają wlotu w chmury ani własnej wersji silnika.
4. Potem każda planeta dostaje swój profil, dopieszczenie i ocenę obrazu.

## Stan (prowadzący), 23.12 godz. 14

WPIĘTE do `main` i do folderu gry ok. 13:50 (`f3a97048`), na słowo użytkownika „Zapisz i wpinaj”: Ziemia 1:1 z ruinami (`2400c890`), Jowisz,
pierścienie Saturna i Urana, Neptun i pierwsze wersje chmur trzech planet (`503eb438`), Wenus (`f3a97048`). Sprawdzone: 6925 testów z 7071
(8 niezaliczonych bez związku), gra bez przeładowania nad siedmioma planetami bez błędów i kompilacji w klatce. Łączenie robi się na gałęzi
`orch/planety` w worktree `statki/orch-planety`, a cudze niezapisane pliki w folderze gry łączone są trójstronnie.

WPIĘTE 23.12 o 23:31 na słowo użytkownika („wpinaj poprawki”), `main` = `d980488a`, bez push:

- etap 2 Saturna, Urana i Neptuna: cztery olbrzymy na jednym silniku (`cbe5daf6`);
- plamki na tarczach planet z daleka (`219a42f6`): chmury i atmosfery przesunięte o cztery kroki głębi ku oku, pełna pokrywa Wenus to jedna kula;
- czarne kreski na nocnej stronie Merkurego (`d980488a`, zgłoszenie użytkownika): kula planety sama liczy, czy leży za Słońcem (`zaSloncem.tsl.js`),
  a kwadrat tła za Słońcem ma zapas 8 kroków głębi. Reguła `slonce-gry`.

24.12 o 0:09 druga część poprawki Merkurego, `main` = `345ed559`: przy własnym `vertexNode` materiału three odtwarza pozycję piksela z rzutu i ze
100 tys. km myli się o 14 tys. km. Planeta lądowała we własnym cieniu (czarne plamy po dziennej stronie), a znacznik „za Słońcem” nie działał.
Pozycja jest teraz z wierzchołka (`WIDOK_CIALA`), dla wszystkich planet i księżyców.

Testy: pełny zestaw na `d980488a` 7126 z 7272, 8 niezaliczonych to te same co wcześniej. Na `345ed559` testy planet, Słońca, ringu i strażników
(1013, wszystkie dobre). W kolejce: zdjęcia sześciu planet i Merkurego ze 100 tys. km (`.tmp/planety-przeglad/merkury2`) i próba całej gry
bez przeładowania (`statki/merkury-slonce/.tmp/po-wpieciu`).
Kopia nadpisanych plików: scratchpad prowadzącego, `kopia-wpiecie-2332`. Foldery robocze do sprzątnięcia po wszystkim: `statki/orch-planety`
i `statki/merkury-slonce` (najpierw zdjąć dowiązanie `node_modules`; w drugim leży kopia cudzej niezapisanej pracy, nie zapisywać jej).

24.12 ok. 0:18: romby na Ziemi (zgłoszenie użytkownika) to powłoka powietrza bez swojej skali, błąd z wersji `glebiaCial.js` z 0:11. Poprawione w folderze gry
(plik `uklad-p21`, niezapisany), test w `tests/glebiaCial.test.mjs`. Spokojna kopia gry dla użytkownika: `statki/merkury-slonce`, port 5190.
24.12 0:55, zdjęcia z folderu gry (`.tmp/planety-przeglad/merkury2`, 0 błędów, 0 kompilacji w klatce): Merkury czysty od 20 do 200 tys. km, ze startu
nocna strona pod poświatą, powietrze Ziemi, Marsa i Wenus na całej tarczy, bez rombów. Zostały ciemne kropki na przednim pierścieniu Saturna ze 113 tys. km
(u `uklad-p21`). Próba całej gry bez przeładowania dalej w kolejce.
Do decyzji użytkownika: ostrzejsza Ziemia widziana z ringu. Mapa ma 4,9 km na piksel, a z 368 km piksel ekranu 1440p to 0,24 km.

Odległości planet ×600 (`uklad-p21`) są w folderze gry, niezapisane. Ta sesja pilnuje też, żeby bliższa planeta zasłaniała dalszą (`glebiaCial.js`).

Potem: Jowisz, etap 2 (Wielka Czerwona Plama jako bryła, wieże burz, pioruny); wstrzymany, bo limit tygodniowy jest na 89% (odnowienie 27.12, 20:00). Znane drobiazgi: powtarzalne „podkowy” wydm na Ziemi, ciemne
dołki nad odkrywkami z 45 km.

## Planety bez map (decyzja użytkownika 25.12)

Użytkownik: „chcialem pozbyc sie map - tak jak planeta 21 nie miala map - tak miec w grze”. Wcześniejsza Ziemia „1:1” dopasowała grunt do mapy i to było złe
odczytanie jego słów, z winy zlecenia prowadzącego.

1. Pilot: Ziemia, sesja `ziemia-bez-map` (`local_04ea3100-f18c-48c9-beb8-02367e60a837`, własny worktree). Trzy bramki: widok z ringu, cała Ziemia, gra z przełącznikiem F2.
   Bramka 1 przyjęta 25.12 ok. 22:30 (`5aebfc5e`, gałąź `claude/ziemia-bez-map-831ad1`): start 2,89 ms z generatora i 3,00 z mapą przy 2560 × 1440,
   4,53 i 3,82 przy 5120 × 1440. Plansza u użytkownika, jego ocena czeka. Bramka 2 przyjęta 25.12 ok. 23:55 (`2e54db50`): reguły liczą się raz, do kafli
   przyklejonych do planety. Start 2,66 ms (z mapą 2,91) przy 2560 × 1440 i 3,10 (3,82) przy 5120 × 1440, jeden czysty pomiar. Tekstury Ziemi ok. 300 MB zamiast 885.
   Bramka 3 w toku: zwalnianie kafli po odlocie, brzeg i noc chmur, scalenie z `main`, przełącznik domyślnie na generator, pełny lot. Potem wpięcie na słowo użytkownika.
   WPIĘTA 26.12 o 15:18 na jego słowo („jak nie to wpinaj”), `main` = `3bcc7b36`, F2 „Ziemia”: domyślnie z generatora. Lot próbny z folderu gry bez błędów, zero plików
   map Ziemi. Nocne chmury z bliska (szare, łuna od miast) i kłęby w masach ze 100 km wpięte 26.12 po 16:11 (`b0a8cd9a`). Została jego ocena i lot ze sterami. Etap 1 Merkurego i Luny (podgląd z procesora) przyjęty 26.12, etap 2 (karta i gra, F2) przyjęty 26.12 o 17:10 (`1fb83adf`), etap 3 w toku: grunt Merkurego z 400 km, promienie Kopernika, scalenie, domyślnie generator. Kopalnie i doki namalowane, bryły osobno po wpięciu. Wpięcie na słowo użytkownika. Następne: Merkury i Luna, sesja `merkury-luna-bez-map`, od `main`.
2. Tym samym narzędziem: Merkury i Luna, Wenus, Mars. Każda sesja wychodzi z gałęzi Ziemi, z jej bramki 3 (wersja z kaflami i ich zwalnianiem), i czyta regułę `planety-z-regul`
   („Co musi podać następna planeta”). Większość pracy idzie na podglądzie procesora, bez kolejki Chrome. Start po resecie tygodniowego limitu
   (25.12 wieczorem 96%): Merkury i Luna do `merkury-i-luna-l-dowanie`, Wenus do `wenus-p21`, Mars po chmurach i wodzie Ziemi, w nowej sesji.
3. Olbrzymy: pasy i wiry z tabel w `src/data` zamiast zdjęć z Cassini i Hubble'a. Potem księżyce olbrzymów.
4. Usunięcie plików map z gry i pomiar pamięci.
   Razem z mapami odchodzą `src/3d/mapyPlanet.js` i jego worker, `src/3d/mapyBc7.js` (gałąź `claude/pamiec-7gb-da716a`) oraz `tests/mapyPlanet.test.mjs`.

Kompresja map (`pamiec-7gb`) może wejść tylko na czas przejściowy. Wpina prowadzący, rzadko i paczkami, bo zapis w folderze gry przeładowuje użytkownikowi stronę.

## Zasady pracy

- Pracujesz we własnym worktree i na własnej gałęzi. Commit po każdym skończonym kroku, bez push i bez scalania do `main`.
  Folder główny `C:\Users\Szymon\Documents\GitHub\statki` tylko czytasz, pracują w nim inne sesje. Nigdy `git stash`.
- Na starcie: `git merge-base --is-ancestor a1140489 HEAD` (baza ma zawierać duży układ jako domyślny), potem dowiązanie
  `node_modules` (`cmd //c mklink /J node_modules C:\\Users\\Szymon\\Documents\\GitHub\\statki\\node_modules`). Skopiuj, nie dowiązuj:
  `dema/budynki-miasta/drzewa-liscie/` (bez niego gra przy ringu nie wstaje) i potrzebne dane z `.tmp/planety-dane/`. Python:
  `C:\Users\Szymon\Documents\GitHub\statki\.tmp\venv-planety\Scripts\python.exe -I`. Nie usuwaj swojego worktree, bo kasowanie
  przechodzi przez dowiązanie i czyści `node_modules` gry.
- Podagenci na Opusie (`model: "opus"`, effort `medium` albo `high`), najwyżej trzech naraz, z wąskim zleceniem i osobnymi plikami.
  Wynik podagenta sprawdzasz sam. Bez narzędzia Workflow.
- Limit tygodniowy konta był 23.12 rano na 74% i odnawia się 27.12. Czytaj celowanymi fragmentami, mierz raz, nie powtarzaj pełnych
  zestawów. Stan i następny krok trzymaj w `docs/nowa-gra/<PLANETA>-2026-12-23.md`, żeby pracę dało się przerwać i wznowić.
- Najpierw testy w Node i WGSL bez karty (`scripts/webgpu/wgsl-planety.mjs`), Chrome dopiero do zrzutów i pomiaru. Kolejka wpuszcza
  dwa Chrome na cały komputer, więc po jednym przebiegu na sesję i cierpliwie. Czas karty: na przemian warianty w tym samym kadrze
  i dolny kwantyl, bo inni też liczą. Pełny zestaw testów raz, na koniec etapu.
- Obraz oceniają na ślepo dwaj krytycy, raz na etap: Fable (podagent `model: "fable"`) i Astra 6.3 przez Codex. Użytkownik zgodził się
  22.12 wysyłać Astrze zrzuty z gry; wywołanie opisują notatki `image-critics-fable-astra` i `codex-image-generation` w pamięci
  projektu (`C:\Users\Szymon\.claude\projects\C--Users-Szymon-Documents-GitHub-statki\memory\`). Krytyk nie usuwa efektów, które
  użytkownik już widział.
- Pytań do użytkownika nie zadajesz (także przez AskUserQuestion). Wybierasz wariant zgodny z tym planem, jedziesz dalej i wpisujesz
  decyzję do raportu. Pilne pytanie albo spór o wspólny plik: `SendMessage` do prowadzącego. Gdy użytkownik sam napisze w Twojej
  sesji, odpowiadasz mu normalnie: po polsku, na „ty”, zwykłym językiem.
- Raport na koniec tury, krótko: co widać i gdzie w F2, commit, wyniki testów, czego nie sprawdzono, decyzje do podjęcia, ścieżki zrzutów.

## Gotowe, gdy

- F2 → „Lot planetarny” ma jeden nowy wpis na planetę, ze startem nad ciekawym miejscem. TRAVEL TO z miejsca startu gry też
  prowadzi do wejścia, bez przeładowania strony.
- Z orbity do środka i z powrotem nie widać skoku barwy, jasności ani położenia.
- Zero błędów konsoli i zero pipeline'ów kompilowanych w klatce. Ładowanie gry i klatka przy starcie nie gorsze niż przed zmianą,
  klatka nad planetą nie gorsza niż nad Marsem w tej samej rozdzielczości.
- Shadery Planety 21, Marsa, Ziemi, Merkurego i Luny bez zmian, chyba że zmiana jest zamierzona i opisana.
- Testy obszaru zielone, wiedza w regule obszaru, liczby w `docs/`.

## Decyzje użytkownika, które obowiązują

- Planety klasy AAA, dopieszczane element po elemencie. Planeta jest celem, nie przeszkodą do przelotu nad nią.
- Jowisz: planeta gazowa bez infrastruktury (statki zasysają gaz), animowana atmosfera z wielkim wirującym okiem (8.10).
- Saturn: animowana atmosfera z cyklonami; pierścienie przecinające płaszczyznę gry, pod kątem, z asteroidami (9.10).
- Planety mają pokazywać swoją rolę w gospodarce gry (8.10). Na Wenus są to fabryki, huty i kopalnie na wyżynach, ze światłami w nocy.
- Warianty do oceny trafiają do F2 (`src/gra/przelaczniki.js`), nie do adresu strony. Efekty narastają, nie wyskakują.

## Do decyzji użytkownika (zbiera prowadzący)

- Co czeka okręt głęboko w olbrzymie. Na razie: od ok. 10 barów ostrzeżenia, głębiej narastające uszkodzenia kadłuba, bez dna.
- Chmury Wenus: pełna pokrywa (domyślna) albo przerwy, przez które z orbity widać fabryki. Oba warianty są w F2 na jej gałęzi.
- Wenus: przy gruncie kadłub czuje ok. 5 kg/m³ zamiast prawdziwych 65, żeby zejście trwało 2,5 minuty, a nie 5.
- Wielkość olbrzymów (dziś pomniejszone) i skala pierścieni.
- Jowisz: pył kosmiczny w chmurach wyłączony (decyzja prowadzącego).
- Saturn: warstwa pierścieni gruba na 3 km (naprawdę ok. 10 m), oś i pierścienie nachylone o 26,7° jak w rzeczywistości.
- Uran: oś 55° od kierunku na Słońce, księżyce prawie pionowo na 2,15–2,35 promienia, pasy kontrastowe bardziej niż naprawdę.
- Neptun: głęboki błękit ze zdjęć Voyagera zamiast bledszej prawdziwej barwy, biegun południowy u góry, księżyce na 2,65–2,85 promienia.
