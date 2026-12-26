# Merkury i Luna bez map (od 2026-12-26)

Zlecenie prowadzi sesja `local_75a7096f-439c-4ca3-b9ae-9162be5b40c8`, gałąź `claude/merkury-luna-bez-map-c04875`. Decyzja użytkownika i zasady: reguła
`planety-z-regul`. Pilotem była Ziemia (`ZIEMIA-bez-map-2026-12-25.md`), narzędzie jest to samo. Pytania idą do sesji prowadzącej.

## Stan

- [x] Etap 1: reguły, tabele, podgląd na procesorze, test. Plansze: `.tmp/ml/plansze/merkury-*.jpg`, `luna-*.jpg` (kopie w folderze notatek sesji). Czeka na ocenę.
- [ ] Etap 2: zestaw na kartę, kula i grunt w grze, zejście bez skoku, czas karty i pamięć obu wersji.
- [ ] Etap 3: przełącznik F2 domyślnie na generator, stare mapy się nie wczytują, scalenie z `main`, testy.

## Pliki

- `src/3d/planetaReguly/bezPowietrza.js`: wspólna rzeźba ciał bez powietrza. Kratery i fale są TE SAME co w terenie pod okrętem (`regolit.js`, `regolitTSL.js`), bo czytają tę samą kostkę szumu.
  Do tego lawa, promienie młodych kraterów, drobne rozbryzgi, osypiska, cienie.
- `src/3d/planetaReguly/siecObiektow.js`: trasy jako krzywe liczone w punkcie (ostre na każdej odległości) i obiekty z siatką „kto w pobliżu”. Wspólne dla następnych planet.
- `src/3d/regolitLot/`: `budowle.js` (odkrywka, zagony, hale, dzielnice, lampy), `daneMerkurego.js` i `daneLuny.js` (krainy, młode kratery, obiekty), `regulyMerkurego.js` i `regulyLuny.js`.
- `src/data/merkuryPrzemysl.js`, `src/data/lunaBazy.js`: położenia. Robi je `scripts/planety/tabele-regolitu.py` z tego samego ziarna co dawne mapy, więc huty, kopalnie, bazy i trasy stoją tam, gdzie stały.
- `mercury_cechy.bin`, `luna_cechy.bin` (0,9 i 0,8 MB): poziom zalania lawą i nierówność okolicy, `scripts/planety/morza-lawy.py`.

## Skąd są liczby

- Morza Luny: tabela położeń (nazwa, półosie) i pomiar. Morze to miejsce niższe niż poziom, do którego lawa zalała nieckę, więc brzeg idzie po stokach. Zgodność z ciemnymi miejscami
  dawnej mapy (IoU) 0,64. Ta ocena niczego do danych nie wnosi.
- Krainy Merkurego: 31 elips. Większość ciemnych i jasnych obszarów nie ma nazw, więc ich miejsca i jasność odczytałem z rozmytej dawnej mapy, jak z atlasu. W grze zostaje sama tabela.
- Położenia kopalń wybrał kiedyś generator, który w jednej czwartej wagi patrzył na jasność zdjęcia. Zostały bez zmian.
- Młode kratery: nazwy i współrzędne IAU, sprawdzone z dawną mapą.

## Czego pilnować

- Przewyższenie rzeźby w świetle rośnie z pikselem (1 przy 40 m, potem na Lunie 3 od 320 m i 7 od 6 km, na Merkurym 6,5 i 10), bo uśrednione stoki są łagodniejsze, a pomiar Merkurego gładszy.
  Przy wysokim Słońcu samo pochylenie daje kilka procent jasności, więc strome ściany są też jaśniejsze z barwy, jak na zdjęciach. Dawna mapa miała w tym miejscu cienie wypalone ze zdjęcia. Bez tego z daleka znikały kratery. Cienie liczą się z 1,3.
- Bez powietrza kula nie ma własnego wygaszenia za linią cienia: przewyższone zbocza świeciłyby po nocnej stronie. Pilnuje tego `cienGor` (pełny cień za terminatorem).
- Grzbiety lawy są wyższe niż jej poziom. Gdzie okolica jest gładka, poziom się podnosi, inaczej na morzach wychodzą jasne wyspy.
- Obiekty nakładają się według numeru, nie odległości. Kolejność według odległości zmienia się na granicy komórek i tnie zwał prostą krawędzią.
- Szum w odkrywce ma stałą długość w metrach. W misie 90 km bez osłabienia (`drga`) tarasy falują jak słoje drewna.
- Szerokość pasów liczy `pokrycie` (dokładna średnia z piksela), więc droga węższa od piksela blednie, a nie znika. Sieć magistral z całej tarczy niesie dodatkowo ciemny nalot rudy wzdłuż trasy.

## Sprawdzenie

- `node scripts/planety/reguly-podglad.mjs --planeta merkury|luna --kadry tarcza,huta400,trasa140 [--skala 0.999] [--mapa]`: 4–12 s na kadr 1280 × 720. Lista kadrów: `KADRY_CIAL`.
  `--mapa` potrzebuje rozpakowanych dawnych map w `.tmp/ml/ref/<ciało>-color.rgb` (RGB, pełny rozmiar; też `-normal`, `-night`).
- `node --test tests/regolitReguly.test.mjs` (12 s): wysokość kontra `probkaRegolitu`, ta sama jasność przy pikselu 90 m, 700 m i 5 km (do 12%), krainy, złączenia tras.

## Do etapu 2

- Zestaw na kartę: tekstury rzeźby (jest w terenie), kostka szumu, nachylenia, cechy, krainy, młode kratery, łuki, obiekty i dwie siatki. Z obliczenia ok. 30 MB na ciało ponad rzeźbę; niezmierzone.
- Kernel kafli jest cięższy niż na Ziemi (10–12 oktaw kraterów po 8 komórek, 28–34 młode kratery). Koszt zmierzyć najpierw.
- Grunt (`regolitTSL.js`) bierze z kafli barwę i noc, a rzeźbę liczy sam. Żeby zejście było bez skoku, dostaje to samo przewyższenie od piksela. Nachylenia budowli musi wziąć z kafli.
- Kopalnie i doki są namalowane: teren pod nimi jest płaski. Z bliska (poniżej ok. 30 km) trzeba zdecydować, czy to wystarczy.
