---
paths:
  - "src/gra/interfejs/**"
  - "src/data/miejscaPlanet.js"
  - "tests/graInterfejs.test.mjs"
  - "tests/skanPlanety.test.mjs"
  - "src/ui/radar3d/**"
  - "tests/radar3d*.test.mjs"
  - "scripts/webgpu/radar3d-*"
  - "scripts/webgpu/interfejs-*"
  - "scripts/webgpu/gra-lekka*"
  - "src/gra/perf/**"
  - "tests/perfGry.test.mjs"
  - "src/3d/hologram/**"
  - "src/okrety-szkielet/wnetrznosci/strefy.js"
  - "tests/hologramOkretu.test.mjs"
  - "tests/hologramCelu.test.mjs"
  - "tests/ukladInterfejsu.test.mjs"
  - "tests/skupienieOgnia.test.mjs"
  - "src/okrety-szkielet/walka/czesci.js"
  - "dema/hologram-okretu*"
  - "dema/hologram-okretu/**"
  - "dema/interfejs-frakcji*"
  - "dema/interfejs-frakcji/**"
---

# Interfejs nowej gry: pas walki, radar, znaki w świecie, celownik, skan, namiar

> Reguła obszaru. Ekrany na całe okno i wezwania (mapa układu, uzbrojenie, przyzywanie okrętów) — reguła `ekrany-gry`.
> Powłoka i jeden świat 3D — `gra-3d`; broń — `walka-3d`, `superbronie-gry`; napęd — `naped-gry`. Stan w czasie teraźniejszym.

## Decyzje użytkownika (2026-12-25)

- Powód przebudowy: „przebudowac UI gry […] zauwaz ze to look starej gry 2d”. Z propozycji wybrał: „Oznaczenia: terra nova
  (twoja)”, „lot i walka: MARS”, wezwania w stylu Empire at War, uzbrojenie z modelem 3D i przeciąganiem.
- INTERFEJS JEST JEDEN, FRAKCJE RÓŻNI TYLKO KOLOR: „to co bedzie roznilo frakcje to kolor interfejsu a nie caly interfejs”.
  Kolor idzie za okrętem gracza. `barwyOkretu` czyta z `MODELE_SZKIELETU` pole `mars` dla Marsa i `zlomiarze` dla Złomiarzy.
  Pozostałe okręty gracza mają barwy Terra Novy.
- „Jako domyślne w grze nie pod f2”: przełącznika starego kokpitu nie ma i nie wraca. Stary wygląd żyje tylko w demach.
- Obowiązuje dalej: przy kursorze sam pierścień przeładowania, bez napisów (2026-12-27); bez pudełek i ramek w walce; bez ozdobnych napisów; bez heksów, wypukłych
  klawiszy i neomorfizmu; wróg czerwony, swój zielony, neutralny niebieski na każdym okręcie; radar 3D „Zostaje A”; hologram
  okrętu zamiast pasków. Technicznych skrótów na ekranie nie ma („640 m wyżej”, nie „Δz +640”), liczby po polsku (`naTekst`).

## Co gracz ma

- PAS WALKI na dole ekranu (`pas.js`), od lewej: TAŚMA BRONI 1–8 wchodząca w bok wieżyczki, WIEŻYCZKA z radarem, lot (tryb,
  prędkość, wysokość, pion, kurs), OKRĘT z góry w obrysie tarczy, klawisze systemów. Nad taśmą komunikaty (`ctx.komunikat`),
  nad wieżyczką podróż w toku z postępem albo świeżo wybrany cel.
  - Miejsce na taśmie = klawisz na zawsze: 1 działa, 2 bateria, 3 rakiety, 4 i 8 superbronie, 5–7 bomby. Okręt bez danej broni ma
    tam puste ogniwo. Broń w ręce (strzela lewy przycisk) wysuwa się z taśmy; słowa AUTO / RĘKA / SALWA / GOTOWA to stan. Grupa bez sprawnej
    lufy i cała broń zniszczonego okrętu: zgaszony kafel BRAK, wrak nie ma celownika.
  - ENERGIA I AMUNICJA (`walka/zasoby.js`, F2 „Energia i amunicja”): szyna nad taśmą to akumulator okrętu, tylko gdy okręt ma broń na energię. Broń,
    której nie starcza na strzał, ma BRAK MOCY i wypełnienie z tego, co już zebrane; rakiety z limitem mają obok kresek liczbę pełnych salw,
    puste wyrzutnie PUSTE. Pas czyta lustro (`ok.walka.zasoby`) i `walka.grupy()`, niczego nie liczy sam.
  - Systemy: X skan, Z myśliwce, V tarcze, O hipercruise, 9 warp, M mapa, G wezwania. Nazwa miejsca i uwagi („Stabilizacja
    wyłączona, włącz: L”) pokazują się tylko wtedy, gdy coś wymaga uwagi.
  - Klik wysyła TEN SAM KLAWISZ co klawiatura (`klawisz(akcja)`), więc nie ma drugiej drogi akcji. Bomba leci w punkt pod kursorem,
    dlatego kliknięta tylko przypomina klawisz.
- RĘCZNY HIPERCRUISE (`hiper.reczny3D`). Przy planecie pas pokazuje wysokość i pion względem jej powierzchni.
  `naped/hudHiperu.js` rysuje w nakładce prędkość, nastawę, limit i drogę hamowania. Rzut końca hamowania przechodzi
  przez `fizykaNaScene` z dodanym `zStartu` i przez `widok.projectScene`. Przy ringu widać ograniczenie bez prowadzenia do bramy.
  Kamera za rufą jest ta sama co w zwykłym locie (`kadr/czynnosci.js`, reguła `kamera`). Wznoszenie i zniżanie R/F zachowują kurs dzioba.
- ZNAKI W ŚWIECIE (`znakiSwiata.js`): wróg — czerwony romb, swój — zielone koło, neutralny — niebieski kwadrat, wrak — szary
  krzyżyk; te same na radarze, mapie i w ekranach (`godlo`). Nad okrętem i przy krawędzi kadru wypełnienie od dołu pokazuje
  stan kadłuba, a długość niebieskiej obwódki (`obwodkaTarczy`) — stan tarczy. Obwódka rośnie od dołu w obie strony,
  przy 50% zajmuje dwa dolne boki rombu, przy 0% znika. Na radarze wypełnienie oznacza rozpoznanie kontaktu. Duży okręt ma znak nad sobą na
  nóżce, mały — dwie otwarte połówki po bokach. NAMIERZONY: złote łuki i nitka do opisu (nazwa, odległość, klasa, tarcza, kadłub),
  który staje tam, gdzie nie zasłania innych okrętów ani celownika. Poza kadrem — ostrza przy krawędzi: cel, wskazani, 6
  najbliższych wrogów (do 60 km), 4 swoich od 5 do 15 km (eskortę tuż obok widać na radarze, przy krawędzi robiłaby tłok). Tłum neutralnych: pełny znak ma 14 najbliższych do 9 km, dalej mały kwadrat, za
  40 km nic. Myśliwce: mały romb tylko przy wrogich.
- CELOWNIK (`celownik.js`, dane: `wiezeWRece.js`): prosty krzyżyk i pierścień przeładowania, BEZ NAPISÓW I SKOSÓW (decyzja użytkownika 2026-12-27: „za dużo, tekst
  tam niepotrzebny oraz wszystko jest pochylone […] wolałem coś w stylu starego kursora, który pokazywał CD broni”). Jedna wieża broni w ręce = jeden odcinek, prawa
  połowa to prawa burta. Czerwony napełnia się z przeładowaniem, zielony strzeli od razu, przygaszony zielony się obraca, cienki szary nie sięga kursora albo
  zasłania go własny kadłub (to wie dopiero przy wciśniętym spuście), błękitny ładuje strzał, żółty czeka na energię, ciemny jest pusty albo zniszczony. Broń szybsza
  niż 1,5 s tylko przygasa. Powyżej 16 wież sąsiednie dzielą odcinek. Druga grupa w ręce: drugi pierścień na zewnątrz. Poza zasięgiem cały pierścień jest cienki,
  a w skoku i hipercruisie zostaje cienki krąg z ładowaniem napędu. Wskazywanie celów: cztery narożniki. Barwy koła nie idą przez barwy frakcji.
  Stoi w PUNKCIE CELOWANIA walki (`walka.punktCelowania()`, punkt sceny; bez niego celownika nie ma i zostaje kursor strony), w skoku przy myszy.
  Superbroń rysuje własny (`ctx.superbronie`) tym samym `kursorPelny`: zielony strzeli, cienki szary nie, błękitny się ładuje.
  - Komunikaty walki (`ctx.komunikatWalki`) i podpowiedzi idą w wiersz NAD TAŚMĄ BRONI (`komunikatyWalki` w `modul.js`), nigdy przy myszce.
  - „Poza zasięgiem” = pocisk nie doleci do KADŁUBA celu: odległość środków − promień celu > największy zasięg broni w ręce. Zasięg tylko
    z `walka.grupy()` (po mnożniku); interfejs nie liczy go z tabeli broni.
- SKAN X: impuls z wysokością okrętu, zasięg i prędkość fali z tabeli czujników; kontakt odkryty w chwili dotarcia fali dostaje na
  kilka sekund podpis z nazwą i odległością. Wymaga zasilania.
- SKAN ORBITALNY X działa razem ze skanem okrętów na wysokości od `k.atm` do mniej niż dwóch promieni nad powierzchnią ciała z lotem.
  `skanPlanety.js` odmierza 4 s od bieguna północnego do południowego i 10 s na podgląd. Odlot, zejście pod granicę orbity,
  skok lub brak zasilania kasują wynik. `falaPlanety.js` rzutuje przez widok gry łuk do horyzontu, siatkę za nim i widoczne miejsca.
  W kadrze ringu zamiast siatki na konstrukcji zostają oba rzuty w `polkule.js`. Na obu widokach punkt pojawia się wraz z falą.
  Na globie i obu półkulach każdy fragment siatki gaśnie przez sekundę od przejścia fali. PPM nie odtwarza siatki.
  Po skanie przytrzymanie PPM (300 ms) przywołuje wynik i czujkę planety (`czujkaPlanety.js`). Puszczenie w kierunku strzałki
  lub klik PPM na numerze bądź wierszu przypina namiar. Za horyzont wskazuje styczna do krótszego łuku, odległość po powierzchni.
  Esc lub ponowny wybór zwalnia namiar. Przeciągnięcie w wolnej kamerze przed progiem przytrzymania nadal obraca kamerę.
  Namierzony nieznany sygnał ujawnia źródło po 1,6 s niskiej orbity (`k.atm`–`KRES`, 135–310 km). Nie wymaga drugiego X.
  `src/data/miejscaPlanet.js` trzyma długość wschodnią i szerokość w stopniach jak `PLANETY_LOTU`. Olbrzymy mają obrót `k.bazaMapy`.
  Ziemskie ruiny leżą na polach Żniwiarzy, sól i lód na warstwach z `earth_lot.bin`, miasta Marsa na światłach nocnej mapy.
  Funkcje handlowe portów, nazwy osad i złoża poza Ziemią są przykładowe. Wraki, SOS, bazy wojskowe, baterie obrony,
  placówki badawcze i tajemnicze sygnały to znaczniki. Modele do wykonania są w § 5 `docs/PLAN-nowa-gra-3d.md`.
- NAMIAR: T — cel pod kursorem, bez niego najbliższy wróg, T na celu zwalnia; Tab — następny; klik w kontakt radaru. Spada przy celu
  martwym albo dalej niż 1,15 × zasięg; zasięg = max(`lockRange`, 1,1 × największy zasięg broni gracza). Tylko okręty, nie maszyny.
  Lewy Ctrl / C trzymany + LPM — wskazanie kilku celów, dostają numery przy znakach.
- PLANETY POD KURSOREM (prośba 2026-12-14: „jak przytrzymam na niej celownik, niech się »naładuje«, planeta oznaczy i mogę ją wtedy
  prawy klik — warp-to”): cele = lista napędu (`naped.celeSwiata()`), ładowanie ~0,7 s, wybór = ten sam wybrany cel co N / B i klik na
  mapie, PPM klik (bez przeciągnięcia, < 300 ms) = TRAVEL TO; trwającej podróży nie przerywa. Okręt pod kursorem ma pierwszeństwo, przy LPM,
  ŚPM i przeciąganiu ładowanie stoi. Poza kadrem grot przy krawędzi, też się ładuje i klika (rysunek i trafienie biorą TEN SAM punkt `r.kraw`). Ciała przy przecięciu
  płaszczyzny oka nie mają obrysu, zostaje podpis. Namiar trwa 0,7 s. W F2 zostają `namiarEtykiety` i `namiarGroty`. Logika `namiarCial.js`,
  rysunek `cialaSwiata.js`.
- PAUZA (Pause, `` ` ``) pokazuje ŚCIĄGĘ KLAWISZY (`pauza.js`): nazwy są tam, klawisze z rejestru akcji. Nowa akcja gracza → wiersz w `SCIAGA`.
  Pod ściągą stoją OPCJE (`OPCJE`): „Układ interfejsu” (sekcja niżej).
- Esc zamyka najpierw warstwę, potem ekran. H chowa cały interfejs. F2 i „Bitwa testowa” (`[`) stoją w lewym górnym rogu, bo dół
  należy do pasa.

## Układ interfejsu gracza (prośba 2026-12-27)

- Słowa użytkownika: „zrob mozliwosc resizowania ui w opcjach. Wyswielt po kliknięciu makietę i pozwól graczowi przenosić poszczególne elementy
  oraz zmieniać ich rozmiar”. Wejście: Pauza → Opcje → „Układ interfejsu”. Ocena w grze czeka.
- MAKIETA (`edytorUkladu.js`) ma skalę 1:1: pod ramkami leży prawdziwy pas tego okrętu, a to, czego teraz nie ma na ekranie, stoi narysowane
  (namierzony okręt, kolej w widoku „W ringu”, przyrządy w widoku „Przy planecie”, znak i kursor). Przeciągnięcie przenosi, róg i kółko zmieniają
  rozmiar, brzegi doskakują do krawędzi, sąsiadów i miejsca z projektu. „Zapisz” zachowuje, Esc i „Anuluj” cofają wszystko.
- UKŁAD (`ukladGracza.js`, czysty; `Kokpit.uklad`): element bez wpisu stoi jak w projekcie. Wpis trzyma odstęp od najbliższej krawędzi albo środka
  ekranu w jednostkach projektu i rozmiar 50–250%, zapis `hullfall.gra.ukladInterfejsu`. Do tego rozmiar całości (najwyżej tyle, ile mieści się w oknie)
  i rozmiar znaków z kursorem (`E.u` nakładki).
- MIEJSCE ELEMENTU bierz z `uklad.miejsca[id]`: punkt projektu (a, b) leży w (x + a·s, y + b·s). Nie licz go z `E.W / 2` i `E.s`, bo gracz mógł go przestawić.
  Przy otwartych wezwaniach radar i komunikaty wracają między karty (`Kokpit.miejsce`).
- Nowy element na ekranie → wpis w `ELEMENTY`: pas przez własną kanwę (`ELEMENTY_PASA`, `kanwaElementu` w `pas.js`), panel DOM przez selektor
  (`arkuszPaneli` stawia go arkuszem, także panele, które dopiero powstaną). Czego nie widać stale, to dostaje rysunek w makiecie.
- Element odsunięty od pasa ma własny miękki cień zamiast wspólnego klina i własną strefę (`I.osobne`). Przy górnej krawędzi uwagi lotu i podróż schodzą
  pod element, przy prawej komunikaty równają się do niej.
- Nie da się przestawić panelu doku, napisów przejazdu koleją, F2, bitwy testowej i nakładki wydajności.

## Barwy frakcji (`barwy.js`)

- Wzorcem jest Mars: kod kanwy i arkusze pisz JEGO kolorami, a zestaw frakcji zamienia każdy na swój z zachowaniem jasności (OKLCH).
  Kanwa — `C('#ff7d1f')` albo `B.zar`, arkusz — `przebarw(css)`. Nie wpisuj barw Terra Novy ręcznie. Tekst barwy musi być stały
  (wynik jest pamiętany); zmienną przezroczystość daje `globalAlpha`.
- Przez zamianę nie przechodzi to, co ma znaczyć to samo wszędzie: `STRONA`, `TARCZA_ZNAKU`, `ZLOTO`, `BARWA_KLASY`. Nowa frakcja = wpis w `ZESTAWY` i `SCENY`.
- Złomiarze mają grafitowe tło i żółte akcenty (`#e0a31f`). Barwy okrętu określają również rezerwę pod G, a o wrogości decyduje osobno strona z rdzenia.
- Po zmianie okrętu w F2 interfejs zmienia barwy, obrys i hologram. Hologram pobiera trójkąty z `trafienia.zagiete` po oddaniu partii GLB. Po wymianie zwalnia poprzedni model i cele po zakończeniu rozgrzewki.
  Hologram Bellatora bierze ten sam wariant LOD co kadłub w grze (wybór „Grodzie Bellatora”). Dla obu wariantów klucz modelu to `bellator`.

## Pliki i rytm

- Czyste (bez three, DOM i okna; strażnik w `tests/graInterfejs.test.mjs` przechodzi cały graf importów, wyjątki starych modułów są tam
  wyliczone z powodem): `encje.js` (lustro fizyki → encje interfejsu w układzie gry; obiekty trwałe, tożsamość = okręt lustra),
  `widok.js` (jeden rzut dla całego HUD-u przez `rzutNaEkran` / `promienEkranu` kamery gry), `radar.js`, `terenRadaru.js`, `skaner.js`, `skanPlanety.js`,
  `namierzanie.js`, `namiarCial.js`, `stanPasa.js` (dane gry → obiekt, który rysuje pas), `ukladNapisow.js`, `ukladGracza.js`, `barwy.js`, `liczby.js`, `czujka.js`.
- Strona: `modul.js` (klej, kolejność w klatce, hak `__gra.interfejs`), `kokpit.js` (DOM pasa: kanwa na element, płótno radaru, przezroczyste guziki
  `clip-path`), `pas.js`, `edytorUkladu.js` (makieta układu), `nakladka.js` (kanwa `#interfejs-nakladka`: kolejność i wspólny układ napisów), `znakiSwiata.js`, `celownik.js` + `wiezeWRece.js`,
  `skanSwiata.js`, `cialaSwiata.js`, `radar3d.js`, `hologram.js` + `powloka.js`, `pauza.js`.
- Wspólne dla ekranów: `rysik.js` (pismo, skosy, klocki, godła, `ustawEkran`), `kroj.js` (własny krój nagłówków), `arkusz.js` (`utworzSekcje`:
  sekcja z arkuszem w barwach i skali), `ekran.js` (jeden ekran naraz, warstwa nad walką, Esc).
- SKALA: `ustawEkran` daje `u` (px na jednostkę przy 1080 wysokości — znaki, celownik) i `s` (pas i ekrany, 1900 jednostek na szerokość).
  Wszystko w jednostkach projektu; nowy element sprawdź przy 1366 × 768, 1920 × 1080 i 5120 × 1440.
- RYTM: skan, namiar, czujniki — `poKrokuFizyki` (czas fizyki); pozy encji — `poKamerze` z obrazu tej klatki; nakładka co klatkę; pas ~30 Hz;
  radar ~10 Hz i przy obrocie widoku. Bez alokacji w klatce: obiekty wejścia trwałe, napisy powstają przy zmianie wartości, szerokość tekstu tylko
  przez `szerTekstu` (pamiętana), a kanwa rysowana co klatkę zapisuje swoją skalę w `g._skala` (cień pisma nie pyta wtedy o macierz).
- CZYTELNOŚĆ (decyzja 2026-12-14): interfejs czyta się na czarnym niebie i na białej tarczy Słońca bez przygaszania obrazu. Każdy znak
  i napis bez podkładu ma ciemną obwódkę `OBW` (parametr `obw` / `cien` w `tekst`, `odcinek`, `luk`, `godlo`); przygaszenie gasi
  wypełnienie, nie obwódkę. Pod drobnym pismem pasa leży klin cienia bez krawędzi, z miękkim otworem nad okrętem.
- UKŁAD NAPISÓW (zgłoszenie 2026-12-14: podpis celownika i celu jeden na drugim): każdy napis nakładki zajmuje prostokąt (`uklad.umiesc` /
  `zajmij`), następny szuka miejsca albo znika. Kolejność: pas i panele → celownik → opis celu → planety → podpisy po skanie. Napis pamięta
  swój wiersz (`pam`), więc nie skacze. Strefa z `cicha: true` (tablica rozjazdu toru) kasuje podpis ciała, zamiast go przesuwać.
- STREFY `I.strefy` [px CSS]: 0 taśma, 1 prawa część pasa, 2 panel kolei, 3 wieżyczka, 4–5 F2, 6–7 bitwa testowa, 8 panel doku, 9+ tor, półkule skanu i elementy odsunięte od pasa. Strefa 1 to najwyższa część przy dolnej krawędzi (kadr bitwy bierze z niej wysokość pasa). Omijają je napisy, ostrza, namierzanie
  planet i kadr bitwy (`strefyUi()`). Nowy panel nad polem walki → nowa strefa.
- Skan i namiar liczą się na STRONIE z póz obrazu. Zanim AI albo broń zacznie z nich korzystać, logika przechodzi do rdzenia (moduły są czyste).
- Haki dla modułów: `ctx.komunikat(txt, 'info' | 'ok' | 'warn', sekundy)`, `ctx.encjeDodatkowe` (maszyny), `ctx.celeFabuly`, hak `namiarOkret()`,
  `namiarOkretObj()`, `celNamiaru()`, `zasiegNamiaru()`, `swiat()`, `strefyUi()`. Nowych globali okna nie dokładaj.

## Radar 3D w wieżyczce (prośba 2026-12-21, wybór 2026-12-22 „Zostaje A”)

- Słowa użytkownika: „radar 3d na srodku zamiast tego starego 2d - proste a sktuteczne. […] bedzie mozna na nim wykryc smugglera i go
  namierzyc.” Porównanie i liczby: `docs/nowa-gra/RADAR-3D-2026-12-22.md`.
- OBRAZ „dysk z nóżkami”: pochylony dysk na wysokości własnego okrętu, nachylenie stałe (`DYSK`). Kontakt = znak strony, pionowa nóżka i
  stopa na dysku; nad płaszczyzną nóżka pełna, pod nią przerywana. Skala wysokości logarytmiczna (`scisnijWysokosc`).
  - TŁUM: od 24 neutralnych symbole maleją, od ~42 są kropkami bez nóżek; wróg, swój, namierzony i cel misji mają pełny rysunek. Myśliwce,
    rakiety i drony nóżek nie mają, śladów i wektorów prędkości nie ma nikt („przy dużych walkach robi się za dużo kresek”).
  - Napisy szukają wśród ośmiu miejsc wokół symbolu tego, które najmniej zasłania (`uklad.js`, wagi — `zaslania` w `obraz.js`). Podkład i fala skanu
    są przycinane rachunkiem (`koloWDysku`), nie `clip`: planeta bywa 12 razy większa od zasięgu.
  - Łuk zasięgu broni w ręce (`we.zasiegBroni`), listwa pod szybą: ilu wrogów, swoich, neutralnych i zasięg.
- PLIKI `src/ui/radar3d/`: `wejscie.js` (czysty: wejście `we`, kadr `SZYBA`, barwy, zasady obrazu — nagłówek), `widok.js` (`RadarKokpitu`: krok
  śledzenia ~30 Hz, `klatka()` co klatkę gry), `obraz.js`, `rzut.js`, `dysk.js`, `podklad.js`, `uklad.js`, `napisy.js`, `plotno.js` (DOM i mysz). Klej
  gry `src/gra/interfejs/radar3d.js`. Obraz czyta tylko `we`; nowe dane = pole w `utworzWejscie` wypełnione w `widok.js`. Zbieranie
  (`radarFeed`) i śledzenie (`radarTracker`) są wspólne ze starym radarem 2D z dem.
- MYSZ: klik = namiar, kółko = zasięg 5–60 km, listwa na dole = orientacja: jak kamera (domyślna) → dziobem w górę → północą w górę
  (zapis `hullfall.radar3d.orientacja`).
- CELE FABUŁY: `ctx.celeFabuly` — Map klucz → `{ okret: id okrętu świata | entity: encja albo punkt { x, y, z }, label }`; radar pokazuje je
  własnym znakiem także poza zasięgiem i śledzi stale.
- W osobnym drzewie roboczym start przy ringu Terra Novy wymaga KOPII modeli budynków spoza gita (`dema/budynki-miasta/tn2`), nie dowiązania.

## Okręt w obrysie tarczy (hologram, wybór 2026-12-22 „Jeden hologram”)

- Okręt gracza widziany z góry, dziobem w prawo, na prawej części pasa (`OKRET` w `pas.js`). Rysuje `src/3d/hologram/` rendererem Core3D po
  poście, POD kanwą pasa; tarcza to obrys sylwetki na kanwie (`powloka.js`: wypiek raz na okręt i rozmiar okna), nie płytki.
- CO ZNACZY OBRAZ: barwa płyty (stal → bursztyn → czerwień) = zużycie nośności w jej miejscu (9 × 3 strefy) albo ubytek HP płyty, gdy większy.
  Oderwana płyta odlatuje i zostawia dziurę, odcięta część znika, rdzeń reaktora widać dopiero, gdy coś mu grozi. Tarcza ma jedną pulę HP,
  więc obrys jest jednym paskiem: ubytek zjada go skosem od dziobu, a trafienie rozbłyska w miejscu uderzenia.
- DANE: HP płyt i belek żyje tylko w workerze; strefy liczy rdzeń (`wnetrznosci/strefy.js`) i dosyła bajty `uszkodzenia` w paczce migawki po
  zmianie. Hologram niczego w lustrze nie zmienia. Po przerwie (H, ekran, reset) `przywiaz` bierze stan od nowa, bez odlotów.
- RYTM ~60 Hz, kwad z ostatnim obrazem w każdej klatce; w pauzie stoi. Rozgrzewka pod kurtyną (`Core3D.warmup.run`). Brak plików LOD 1 / 2
  albo tarczy modelu, błąd w klatce → na pasie zostają same liczby, powód w `stats().uwagi`. Nowy okręt gracza potrzebuje obu plików LOD.
- Demo wariantów `dema/hologram-okretu.html` ma własne kopie starego kokpitu (`dema/hologram-okretu/kokpit*.js`).

## Hologram namierzonego celu (prośba 2026-12-27)

- Słowa użytkownika: „Namierz statek z T, statek się pojawia w UI, mogę […] wybrać, co fokusują bronie, albo klikać LPM, strzelić tam, żeby celować
  w konkretną rzecz, przy okazji Gungnir i inne superbronie”. Wybrał hologram zamiast obrazu z kamery i reaktor widoczny dopiero po
  rozbiciu poszycia. Bez przełącznika, ocena w grze czeka.
- OBRAZ: z prawej nad pasem (`MIEJSCE_CELU`, gracz może go przestawić), bez ramki, okręt widziany od strony gracza i trochę z góry (`kierunekWidoku`). Kropki to broń: im większa,
  tym cięższa, barwa mówi, ile jej zostało, zasłonięta kadłubem celu jest przygaszona. Silniki i reaktor świecą same. Obrys to pole
  siłowe, ubywa od góry w obie strony jak obwódka znaku w świecie. Zniszczony okręt rozpada się na hologramie jeszcze ~3 s.
- MENU nad okrętem (`menuCelu.js`, użytkownik 2026-12-27: „pokaż kategorie, takie menu, w którym można kliknąć też bronie, bo dużo kropek jest trochę
  nieczytelne; fajnie, gdybyśmy mogli sortować / filtrować — spójrz na UI z Nexusa”). Zakładki Działa / Rakiety / Obrona / Napęd, pod nimi kafle typów:
  liczba sztuk i klocek na sztukę, powyżej 14 jeden pasek. Kropki i chwyt myszą tylko z wybranej kategorii, a przy najechanym albo wybranym kaflu tylko
  z jego typu. Klik w kafel: ogień w ten typ sztuka po sztuce (`skup.typ`, `kolejna`: odsłonięta, potem najbardziej ranna, potem najbliższa), drugi klik zdejmuje.
  Kolejność kafli przełącza napis z prawej (najgroźniejsze / uszkodzone / odsłonięte); pod kursorem kafle się nie przestawiają. Kategoria i kolejność zostają
  przy zmianie celu. Nad menu jest zwykły kursor, klik nigdy nie strzela, także przy wybranej superbroni. Nowa grupa broni → `KATEGORIA_GRUPY`.
- MYSZ (moduł walki): krótki klik (do 200 ms) wskazuje część dla automatu i rakiet, ponowny zdejmuje, klik w goły kadłub wskazuje punkt.
  Przytrzymany lewy przycisk strzela bronią w ręce tam, gdzie kursor. Swojego okrętu nie da się wskazać, neutralny wchodzi wtedy na
  listę celów i schodzi z niej razem ze wskazaniem (`pilnujSkupienia`). Zmiana celu zdejmuje wskazanie. Rdzeń w sekcji
  niżej, superbronie w `superbronie-gry`.
- OBRÓT (użytkownik 2026-12-27: „może niech będzie 3D i że można go obracać? lub niech sam się obraca?”): przeciągnięcie PRAWYM przyciskiem po hologramie, dookoła i prawie
  do pionu. Obrócony stoi względem okrętu, sam klik prawym albo nowy cel oddaje widok od strony gracza. Przygaszenie kropek dalej mówi, w co
  gracz może trafić ze swojego miejsca. Samoczynnego kręcenia nie ma, bo części uciekałyby spod kursora. Przy wybranej superbroni
  przeciągnięcie obraca, a sam klik prawym ją anuluje.
- PLIKI: `hologramCelu.js` (panel, mysz, znaki na nakładce), `menuCelu.js` (czysty: menu), `czesciCelu.js` (czysty: nazwy, typy, stan, zasłonięcie, wybór pod kursorem, obrys),
  `src/3d/hologram/`: `HologramOkretu` z `pojemnosc` to jeden obiekt na wszystkie modele. Materiały kompilują się pod kurtyną na pustej bryle, a `ustawModel`
  podmienia geometrie, więc T niczego nie buduje. Bryłę modelu (50–700 ms) liczy wątek `bryla.worker.js`, gdy jego okręt pojawia się
  w świecie (`bryly.js`). Nowy model okrętu potrzebuje LOD 1 i 2, bez nich hologramu celu nie ma (powód w `stats().uwagi`).
- Uszkodzenia celu dosyła rdzeń tylko dla okrętu z hologramu (`F.podglad`, `zbierzPodglad`). Miejsce na ekranie jest strefą `cicha`, ostatnią w `I.strefy`.
- Koszt: ~0,25 ms na klatkę, rysunek okrętu 30 razy na sekundę. Celownik nad hologramem ma skalę 0,6.

## Celowanie w część okrętu (rdzeń)

- CZĘŚCI (`walka/czesci.js`): wieże i wyrzutnie (numer jak w `Walka`), działa osiowe, silniki, reaktory. `czesciOkretu(ok)` daje listę z miejscami
  spoczynkowymi (raz na szkielet), `punktCzesci` bieżące miejsce w ramie M albo `false`, gdy części już nie ma.
- SKUPIENIE OGNIA: rozkaz `skupienie(id, cel, rodzaj, nr, x, y, z)` (`F.skupienie`, cel −1 kończy). Wieże na automacie, które sięgają części, biją dokładnie
  w nią, reszta w kadłub jak dotąd. Salwa rakiet leci w nią bez przesuwania punktu w głąb kadłuba. Działa tylko na okręt z listy wskazanych.
  Gdy część padnie, rdzeń sam zdejmuje skupienie (`skupCel` −1 w migawce). Bez skupienia losowanie punktu zostaje bez zmian, NPC go nie używają.
- REAKTOR widać i da się wskazać, gdy przynajmniej na jednym z 80 promieni od komory nie ma zewnętrznego poszycia albo gdy jest już
  ranny (`odslonieteRdzenie`). Warunek na wszystkie warstwy płyt nie odsłaniał reaktora Marsa do końca walki. Zmierzone w Node na okrętach
  klasy Capital bez tarczy: ciężka salwa w okolice komory odsłania go po ~1 s z burty i z góry, od rufy TN dopiero po 13 s; skupiony ogień
  Atlasa zabija wtedy po 5–22 s. Mniejsze okręty giną od pierwszej salwy, zanim cokolwiek się odsłoni.
- Sprawdzenie: `node --test tests/skupienieOgnia.test.mjs`.

## Czego nie ma

- MGŁA WOJNY wyłączona (post mgły i wzrok liczą się z płaszczyzny; ścieżka jednego świata — reguła `gra-3d`).
- CZUJKA OKRĘTÓW / GRANICE / KONTAKTY niewpięte (sekcja niżej). Namiar miejsc na planetach działa niezależnie.
- Łączność, dziennik rozmów i lista misji — bez danych, więc bez miejsca na ekranie. Alt należy do kamery.

## Czujka, granice wykrycia, kontakty — niewpięte do rundy perspektywy

- Obraz czujki `src/3d/czujniki/` (reguła `kontakt-czujnikow`) rysuje się tylko kamerą ortograficzną, a gra ma JEDNĄ kamerę
  perspektywy (decyzja użytkownika 2026-12-13; stan zablokowany ma być PPM = czujka, wolny — PPM = obrót). Do rundy „czujka
  w perspektywie” moduł interfejsu NIE importuje `czujniki3D.js` / `czujkaView.js` / `sensorPicture.js`: zero wpisów
  rozgrzewki, kroku `Core3D.fx` i pipeline'ów czujki okrętów w grze. Scena `czujka` narzędzia pilnuje nieruchomej kamery
  i braku modułów obrazu czujki okrętów w grafie strony.
- Gotowe i niezależne od kamery (`czujka.js`, test `graInterfejs`): adaptery `createSensorPicture` na encjach
  (13 — strony z `encje.js`, czujniki z tabeli, ślad z klasy, osłona otwarta, identyfikacja zawsze — mgła wyłączona, ciąg
  gracza ze sterów), ciała błony z kul świata (`cialaCzujki`), kierunek struny z promienia kamery (`kierunekCzujki`).
  Przy wpięciu: krok `updateSensorPicture` w rytmie fizyki (`poKrokuFizyki`, impuls X zdradza gracza —
  `noteSensorPicturePing`), widok `czujkaView.js` i `Czujniki.submit` w haku `poKamerze`.
- PLAN CZUJKI W PERSPEKTYWIE (osobna runda — rozpoznanie 2026-12-13; trzy moduły TSL `src/3d/czujniki/` ~1,5 tys. linii +
  pass Core3D):
  1. Core3D: warstwa NAKŁADKI (`_renderOverlayLayer`) rysuje się dziś kamerą ortho i jest wyłączona przy
     `freePerspective` — włączyć ją dla perspektywy (kwady pełnoekranowe, kamera bez znaczenia dla pozycji, ale typ
     kamery jest w kluczu pipeline'u → wpis rozgrzewki z kamerą perspektywy); to samo DIST (refrakcja błony i tafli).
  2. Shadery: zamiast `planePx(screenCoordinate)` (px płaszczyzny ortho) punkt płaszczyzny GRY NA WYSOKOŚCI OKRĘTU pod
     pikselem — promień kamery ∩ płaszczyzna z = zOkrętu (wzór: post mgły `fogOfWarPost.js`, `fogRelPoint`: przecięcie ze
     znakiem wysokości oka, łagodne wygaszenie przy promieniu ślizgającym się po płaszczyźnie `FOG_PERSP_GRAZE`, niebo
     bez nakładki); współrzędne względem okrętu (małe liczby we float32), uniform: oko względem okrętu, baza kamery,
     tg(FOV/2), wymiary bufora.
  3. Jednostki: dziś bloki niosą środki i promienie w px bufora (`_toBuf`, × `zoomBuf`) — przejść na j. świata względem
     okrętu; szerokości kresek, pasy liczenia i wzory „w px” przeliczać lokalną skalą px / j. z pochodnej punktu
     płaszczyzny (`fwidth` PRZED gałęziami — pułapka 15) albo z głębokości; wzory zakotwiczone w świecie (oktawy zoomu
     `zoomOctaves`) — oktawa z lokalnej skali, nie z zoomu kamery.
  4. Odrzucanie CPU (`ringInView`, kontakty poza kadrem) — z rzutu perspektywy (punkty koła / pudła kontaktu), nie z
     prostokąta płaszczyzny.
  5. Wysokość: płaszczyzna na z okrętu (dawne przesunięcie ortho `naPlaszczyzne` usunięte 2026-12-14); kontakty na swoim z —
     ich środek z rzutu 3D albo z punktu płaszczyzny pod nimi (do decyzji przy obrazie: koło granicy leży na płaszczyźnie).
  6. Sprawdzanie: WGSL w Node (`tests/kontaktyCzujnikow.test.mjs` — bez `pow`, stałe nazwy bloków, czas budowy), scena
     `czujka` w `gra-zrzuty.mjs` w stanie zablokowanym i wolnym, 0 pipeline'ów synchronicznych, koszt GPU przy 5120 × 1440.

## Nakładka wydajności (P)

- Panel „Bitwa testowa” (`[`, reguła `ai-gry`) pozwala przełączyć nakładkę. „Nowa bitwa” zeruje okno pomiaru.
  Do oceny ustalonej walki poczekaj na pełne 5 s po rozstawieniu, żeby koszt pierwszych klatek wypadł z okna.

- PROŚBA UŻYTKOWNIKA 2026-12-15: „perf (klawisz p) pokazujacy fps i spike'i” — gra w 5120 × 1440 przy 240 Hz bez narzędzi.
  P (akcja `perf.nakladka`, `src/gra/perf/akcje.js`) pokazuje / chowa nakładkę; stan w `localStorage` (`hullfall.gra.perf`).
  PAUZA przeszła z P na `Pause` i `` ` `` / `~` (`gra.pauza` w `src/gra/akcje.js`; F10 zajęty przez „usuń dodany”).
  H chowa też nakładkę (`body.bez-hud`).
- MIEJSCE: lewy bok ekranu od 18% wysokości (lewy górny róg — F2 i „Bitwa testowa”, dół — pas walki),
  skala `--pf` = wysokość okna / 1000 (1–1,4; 5120 × 1440 → 532 × ~630 px), bez myszy, z-index 45 (nad pasem i F2,
  pod kurtyną i błędami), wysokość przycięta nad dolnymi panelami. Po otwarciu F2 nakładka przesuwa się obok
  panelu przełączników, żeby można było porównać koszt LOD. Przy szerokości poniżej 928 px wraca po zamknięciu F2.
- POKAZUJE: kl/s z pętli (`S.fps`) i medianę odstępu; okno 5 s — średnie kl/s, 1% low (1000 / p99 odstępu), najgorszą
  klatkę; ekran wykryty z rAF (5. procentyl odstępu przyciągnięty do znanej częstotliwości ±6%, pamięć najkrótszego) i
  budżet klatki, zgubione klatki ekranu (Σ round(odstęp / okres) − 1); WYKRES 5 s (kanwa 2D, kolumna = maksimum, skoki
  na czerwono, linia budżetu i próg skoku); SKOKI: liczba w oknie, próg i 4 ostatnie (wiersz: ms, kiedy, PRZYCZYNA;
  rozbicie: CPU z dwiema największymi częściami, najwolniejszy moduł, karta, krok fizyki); wiersze stałe — krok
  fizyki (śr. / maks. z okna, walka, AI, maszyny), karta (`gpuFrameMs` + `gpuComputeMs`, „co 4. klatka”), pipeline'y w
  klatce od startu, CPU klatki, okręty / pociski / maszyny / małe cele z lustra, bufor rysowania i `pxScale`.
- SKOK = odstęp > max(1,9 × mediana okna, mediana + 6 ms) (240 Hz: 10,2 ms — jedna zgubiona klatka ekranu nie, dwie
  tak; 60 Hz: 31,7 ms); od mediany, nie od budżetu — limit klatek albo gra stale wolniejsza niż ekran nie robi skoków
  (nowa pętla nie ma dziś limitu klatek). Odstęp > 1 s (karta w tle) — przerwa, nie próbka; pierwsze 30 próbek bez
  wykrywania. PRZYCZYNA (`ocenPrzyczyne`): pipeline skompilowany w klatce (dwie ostatnie klatki — przestój bywa klatkę
  po utworzeniu) → CPU strony ≥ 60% odstępu (część największa; przy widocznej nakładce też najwolniejszy moduł) → karta
  ≥ 60% odstępu → „poza pętlą JS (przeglądarka, GC, karta)”. Próbka klatki N niesie pracę klatki N−1 (to ona opóźniła N).
- CZĘŚCI CPU (`S.czesci` w `start.js`, 6 znaczników `performance.now()` na klatkę): wejście i moduły przed krokiem,
  lustro fizyki (`F.klatka` z `poKrokuFizyki`), obraz okrętów, kamera + świat + moduły, `Core3D.render`, po renderze
  (interfejs, HUD). `S.msCpu` obejmuje od 2026-12-15 też `hud.aktualizuj`. Czas modułów w hakach
  (`CZASY_MODULOW` w `moduly.js`, `hakModulow(…, czasy)`) — tylko przy widocznej nakładce (2 wywołania zegara na
  moduł i hak).
- KARTA: znaczniki GPU są co `gpuTimerSampleEvery` (4) klatek Core3D i wracają po kilku–kilkudziesięciu klatkach — skok
  dostaje numer klatki zegara (`Core3D.gpuFrameId`), a czas karty jego klatki (największy z klatek fid−2…fid) dochodzi
  po rozliczeniu (`Core3D.gpuFrameMsOf` → `zegarGpuKlatki.msKlatki`: ≥ 0, −1 bez próbki, −2 nierozliczona); bez
  próbki — „karta ~X (bez próbki tej klatki)” ze średniej. GC: Chrome nie daje stronie zdarzeń odśmiecania — nie
  wykrywane osobno, ląduje w „poza pętlą”.
- KOSZT: zbieranie działa zawsze (lista skoków sprzed włączenia) — pierścień tablic typowanych, histogram 0,25 ms,
  pula rekordów skoków, BEZ ALOKACJI (strażnik w `tests/perfGry.test.mjs`; pułapki V8 tej ścieżki: liczba double
  w zmiennej domknięcia, metoda zwracająca double, wyrażenie z `Infinity` — każde pakowało wynik). DOM i wykres —
  co 250 ms i tylko przy widocznej nakładce (`poRenderze`; lista skoków — przy nowym skoku albo co 1 s). Zmierzone
  (5120 × 1440, headless): haki nakładki 0,010 ms na klatkę, zegar czasu modułów 42 × 0,25 µs = 0,011 ms na klatkę,
  odświeżenie DOM i wykresu z wymuszonym układem 0,33 ms (z listą 0,48 ms) raz na 250 ms; różnica średniego CPU
  klatki z nakładką i bez ginie w szumie headless. Moduł `perf` jest PIERWSZY w `MODULY_GRY` (jego
  `przedKrokiem` otwiera klatkę). Hak narzędzi `__gra.perf`: `stan()`, `pokaz(wl)`, `wymusSkok(ms)`, `wyczysc()`,
  `kosztOdswiezenia(n)`, `prostokat()`.

## Jak sprawdzić

- `node --test tests/graInterfejs.test.mjs tests/radar3d.test.mjs tests/radar3dObraz.test.mjs tests/hologramOkretu.test.mjs tests/hologramCelu.test.mjs tests/ukladInterfejsu.test.mjs tests/perfGry.test.mjs`
  (encje, rzut w obu stanach kamery, skan, namiar, planety pod kursorem, stan pasa, układ napisów, opis celu, barwy frakcji, ściąga, czystość,
  radar; strefy uszkodzeń i miejsce okrętu na pasie; nakładka wydajności).
- W GRZE: `node scripts/webgpu/interfejs-gra.mjs [--sceny start,cel,skan,orbita,bitwa,hologramCelu,podroz,pauza,uklad,okno,koszt] [--okret supercapital-mars] [--rozm 5120x1440]
  [--start kosmos]` → zrzuty i raport w `.tmp/interfejs/`; kod 1 przy błędzie, brakującym znaku albo pipeline'ie w klatce. `--zywo <minuty>` zostawia grę
  otwartą i wykonuje polecenia z pliku (opis w nagłówku narzędzia) — jedna kolejka Chrome na wiele prób.
- Sceny `gra-zrzuty.mjs` od interfejsu: `namiarSalwa`, `kierowanie`, `cialaNamiar`, `napisy` (napisy parami się nie nakładają), `czytelnosc`, `perf`.
- BEZ KOLEJKI CHROME: `scripts/webgpu/gra-lekka.html?okretGracza=supercapital-mars&gpu=1&planety=1` w panelu przeglądarki aplikacji (Vite albo zwykły serwer
  plików z drzewa) — prawdziwa fizyka i wszystkie moduły interfejsu, okręty, Słońce i planety, bez ringu i pasa; ~2 GB zamiast ~11. Klatki puszcza
  skrypt (`await klatki(n)`, `pompuj(true)`), błędy w `__bledy`. Najpierw tu, potem w prawdziwej grze: `interfejs-lekka.js` puszcza w niej te same
  sceny z tymi samymi warunkami co `interfejs-gra.mjs`.
- Sam radar bez gry: `node scripts/webgpu/radar3d-podglad.mjs [--sceny …] [--koszt 1]`; w grze `radar3d-gra.mjs`.
- WZÓR WYGLĄDU: `dema/interfejs-frakcji.html` (karta „Wybrane” w barwach Marsa i Terra Novy — to zatwierdził użytkownik; pozostałe karty to propozycje).
