---
paths:
  - "src/game/tor21/**"
  - "src/gra/tor/**"
  - "src/3d/tor21/**"
  - "src/okrety-szkielet/naped/tor.js"
  - "src/okrety-szkielet/naped/kolejkaToru.js"
  - "src/okrety-szkielet/naped/dokowanieToru.js"
  - "src/okrety-szkielet/naped/stacjeToru.js"
  - "src/game/ringStocznia/krawedziePrzerwy21.js"
  - "src/3d/ringStocznia/kadlubPrzerwy21.js"
  - "assets/terra-nova/tor21/**"
  - "assets/terra-nova/tor21-statki/**"
  - "assets/terra-nova/tor21-drzewa/**"
  - "scripts/blender/tor21/**"
  - "scripts/tor21-*.mjs"
  - "scripts/webgpu/tor-gra.mjs"
  - "scripts/webgpu/tor-stacja.mjs"
  - "tests/tor21*.test.mjs"
---

# Tor szybkiego ruchu na ringu Terra Novy

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Umowa między częściami: `docs/nowa-gra/KONTRAKT-tor-w-grze.md`,
> wymiary, odcinki i wygląd: `docs/nowa-gra/KONTRAKT-tor-ringu-planety21.md`. Ring: `ring-terra-nova-21`, `duzy-uklad`; rozmycie:
> `rozmycie-ruchu`; kamera ringu: `kamera`; szyby: `szklo`.

## Co ma gracz

- Kolej stoi w ringu od razu, razem z miastami, dworcami i dokiem (użytkownik 2026-12-24: „a czemu to wszystko nie jest »naraz« w ringu?”).
  Gra zaczyna się tam, gdzie wskazuje lista miejsc startu. Pozycja „Stacja kolei ringu” stawia okręt w kanale miasta A, 5,2 km przed STACJĄ przy
  Bramie (sekcja „Stacja”): U zamawia platformę, po dokowaniu W rusza. Pozycja „Platforma toru” omija dokowanie: okręt leży
  w WYRZUTNI 2900 m przed krawędzią, między jarzmami, z otwartymi uchwytami, a pierwsze W zamyka je i gasi okręt. Platforma jedzie
  przez łuk Bramy, zejściem w dół na odkryty tor. S hamuje, F9 wraca na wybrane miejsce startu, Alt i kółko działają jak w ringu.
  Przejazd trwa ok. 50 s: wyrzutnia, Brama, przedmieście, Struna, pas fabryczny, Struna, Akwedukt, Klif, tunel, nawa, rampa, puszczenie
  w kanale miasta B przy Koronie z prędkością 500 m/s. Działa nad Ziemią (świat domyślny) i nad Planetą 21, bez ringu Terra Novy nic nie robi.
- ROZJAZDY I DODATKOWE PASY (F2 → „Rozjazdy i dodatkowe pasy toru”, `torRozjazdy`, domyślnie włączone; opis w sekcji niżej): przed miastem B
  zwrotnica. Bez wyboru platforma z miasta A jedzie do PALMA NOVA (Klif, tunel, rampa; `wybor: 'zjazd'`). E przełącza na pętlę powrotną i z powrotem
  (`'prosto'`, OBWÓD): zakręt na prawej burcie z planetą nad głową, wielki pas z naprzeciwka i puszczenie na wysokości kanału, 9 km przed Bramą miasta A,
  ok. 60 s od startu. Dalej znaczy do następnego miasta, a pętla to powrót (użytkownik 2026-12-25: „ktorym sie zmienia tor? czeby jechac dalej? boz
  awsze mnie wracalo do miasta w prawo na loopie”).
- PRĘDKOŚĆ (słowa użytkownika 2026-12-23: „trzeba podkrecic predkosc po wylocie z miasta dac kopa z 30kms nawet do 60 - 90 i dodac jakis
  efekt zeby bylo bardziej czuc predkosc”): wyrzutnia do 4 km/s przy Bramie, rozpęd na zejściu do 30 km/s, kop przy kotwicy 239 do 60, pas fabryczny 60, kop przy kotwicy 509
  do 90 (trzyma je ok. 3,3 s), mocne hamowanie na Akwedukcie od przęsła 772 do 851, tunel 26.
- F2 → „Efekt pędu na torze” (`pedToru`, na żywo): wyłączony / umiarkowany / mocny (domyślnie). PRZEŁĄCZNIK TYMCZASOWY: czeka na ocenę
  siły przez użytkownika, potem wybrana wartość zostaje stałą, a wpis znika.
- OKRĘT JEDZIE WYŁĄCZONY (słowa użytkownika 2026-12-23: „nie uzywamy silnikow statku […] statek nalezy wylaczyc wpinajac sie , wlaczyc na koncu
  przejzadzki”): dysze, światła, tarcza i broń gasną z zamykaniem uchwytów jak pod klawiszem −, pęd dają cewki i platforma. Rozruch zaczyna się 6,2 s
  przed Koroną, na rampie, więc stery wracają do okrętu, który już pracuje. Klawisz − na platformie odmawia z komunikatem.
- F2 → „Tor szybkiego ruchu” (`torRingu`, przeładowuje grę, domyślnie włączony, zapis w polu `torRingu.wRingu`): wyłączony daje ring bez przerwy
  i bez kolei. PRZEŁĄCZNIK TYMCZASOWY: czeka na ocenę dokowania przez użytkownika (sam przejazd: „OK”), potem wpis znika, a kolej zostaje.
- KOLEJ NIE RZĄDZI STARTEM: domyślne miejsce i zapis listy są te same co bez niej, a start nad inną planetą („Lot planetarny”) działa jak zwykle.
  Moduł stawia okręt na platformie tylko przy starcie przy ringu (`startPrzyRingu`). Nowe miejsce startu nie może wypaść w przerwie (przęsła 160–858,
  nie ma tam kanału ani miasta): pilnuje tego `tests/tor21Klej.test.mjs`.

## Ląd Ziemi

- Tylko szeroki ring (`orbita.ladRingu`, flaga w `daneToru`). `siec21.js` dołącza `T.siec.lad` i nowe numery z `DROGI_LADU`. W PORT wezwij platformę przez U. Gdy stacja prowadzi okręt lub trzyma go przed wyruszeniem, E zmienia cel w kolejności Palma Nova, Dookoła, Na ląd. Rusz W.
  Można też wystartować od razu na zjeździe (`tor('start', L.start)`, F9) lub na rondzie (`L.rondo.s0`). E ustawia kierunek z tablicy. Bez wyboru tor główny mija rondo
  przy 90 km/s. Na pełną pętlę wybierz E na dojeździe do ronda i ponownie E na samym rondzie. S zatrzymuje, drugie S na postoju na głównym uruchamia okręt i unosi go o 420 m.
- `lad21.js` liczy metry po osi szyny, wraz z krzywizną walca. Odcinek 5 wyprowadza z dawnej Struny nad pasami i przechyla na ląd. 6 to zamknięty tor główny na z = −75 km.
- PROFIL TORU GŁÓWNEGO (decyzja użytkownika 2026-12-28: „wysoko tam gdzie musi być wysoko, tunel tam gdzie wymagany tunel”): `profilToru.js` podaje wysokość osi nad zerem lądu dla każdego miejsca, a liczby stoją w `profilGlownego.js`,
  który układa wypiek terenu. Równina 2000 m (spód toru ok. 0,9 km nad gruntem), morze i wyżyna 2920 m, miasta tunelem 1650 m pod zerem z portalami 25 km od środka, góry tunelem na wylot na poziomie równiny, małe jeziora niską estakadą.
  Spadek najwyżej 2,8°, podjazd co najmniej 60 km. Przy zjeździe z portu, rondzie i powrocie odnogi tor jest poziomy na 2000 m: tam, i tylko tam, dochodzą inne odcinki.
  Miejsce na ringu i droga szyny to nie ta sama liczba: przeliczaj przez `glowny.zRingu(s)` i `glowny.naRing(u)`. W tunelu (`wTunelu`) rdzeń nie przyjmuje zejścia z platformy.
  7–9 to dojazd, pełne rondo 4,6 km niżej (12 km/s) i powrót. 16 współdzieli z rondem pierwszą ćwiartkę, potem przechodzi przez przełęcz, obiega dolną krawędź
  po łuku R = 13,5 km, idzie po plecach i wraca drugim takim łukiem. Kierunek i przechył przy pionowym dziobie czytaj z całej ramy. Droga bez końcowej stacji ma `zostalo = Infinity`.
- `szynyLadu.js` korzysta z szyn i kila wirażu. Na głównym poziome przęsła mają jedno wspólne wygięcie, przęsła podjazdów własne, a miejsca wszystkich leżą w tablicy policzonej raz. Widać je do 440 km od oka. Na łącznikach skraca modele, aż odchyłka krawędzi spadnie poniżej 1 m.
  Na odnodze `wezly` wyznaczają styki prostych i łuków, a zarazem końce przęseł. Przed pierwszym węzłem widać tylko wspólną ćwiartkę ronda i na nią przechodzi fala cewek.
  Pule szyn i kila z lądem mają po 220 miejsc, żeby w kadrze ronda zmieścić obie łącznice, koło, tor główny i odnogę.
  `kadrLadu.js` obraca kadr z rigu z poziomu obręczy do pełnej ramy okrętu z obrazu, także pod Altem. Na dojeździe do przewrotu kamera przesuwa się na bok i poszerza pole widzenia. Baza kadru podąża za okrętem z tej samej klatki. Alt wygasza ruch na bok. Na głównym obrót zgadza się z horyzontem t = −1. Gdy okręt się unosi, otwarta płyta zostaje na szynie.
- Sprawdzenie: `node --test tests/tor21Lad.test.mjs tests/tor21KadrLadu.test.mjs tests/tor21ObrazLadu.test.mjs`, z `HULLFALL_TESTY_DLUGIE=1` także skrajnia Atlasa na polu kolizji.

## Stacja: zamówienie, kolejka, dokowanie

- PRZEBIEG: panel „Kolej ringu” pojawia się 16 km przed wyrzutnią. U zamawia platformę ze strefy stacji (12 km przed i 1,3 km za miejscem postoju,
  ± 1450 m w bok, ± 1500 m w pionie). Pusta platforma nadjeżdża kanałem pod okrętem, a gdy ma już miejsce na szynie, stacja prowadzi okręt nad nie
  (`naprowadza`), sadza go (`opada`, 5,5 s), uchwyty się zamykają i okręt gaśnie. W rusza, gdy droga jest wolna.
- REZYGNACJA (U) działa do chwili ruszenia: w powietrzu stery wracają od razu, w zejściu i na platformie okręt najpierw się włącza i unosi 420 m. Pusta
  platforma odjeżdża torem. Poza strefą zamówienie przepada po 20 s.
- KOLEJKA `kolejkaToru.js` (czysta, w workerze): jedna lista platform od Bramy do tyłu. Statki nadjeżdżają nisko nad dnem kanału, wchodzą na dziób szyny,
  ustawiają się przed miejscem gracza i ruszają co 8 s tym samym `trasa.krok` co gracz. Kto się nie mieści na szynie, czeka przed jej dziobem. Przy
  małej platformie (jacht) mieści się pięć, przy dużej dwa do trzech, więc jacht dokuje od razu i czeka już na platformie. Zwykły ruch trwa też bez zamówienia.
- KOLIZJE (reguła `kolizje-ringu`): na platformie i w dojeździe okręt się nie zderza, po puszczeniu tak. Pierwszy statek nie rusza, gdy okręt gracza zagradza szynę przed
  kolejką (`tor.js: zaslaniaTor`), a panel mówi mu wtedy, żeby się odsunął. Czekający nad miejscem postoju niczego nie zagradza, inaczej zatrzymałby kolejkę, w której stoi.
  Po zmianie modeli toru puść `node scripts/kolizje21-miasto.mjs tor`; miejsca części (stacja B, most, iglice) liczy z trasy `bryly21/tor21.js`, a iglice w polu rusza rdzeń (`ring/budowa.js`).
- PO OBWODZIE i po powrocie z miasta B okręt schodzi z toru 1750 m od osi kanału, na wprost filara Bramy, a na samej osi stoi kolejka statków do wyrzutni. Ze ścianami ringu dysze zsuwają go na oś NAD
  kolejką i dopiero za ostatnim statkiem wraca na płaszczyznę gry (`tor.js: ustawNaOs`, `naOs.nad`). Ster pilota przerywa to od razu, sam ciąg naprzód nie.
- KOLEJKA NIE MOŻE STANĄĆ. Kolejność na liście to miejsce na torze, nie chwila dopisania. Kto dostał wjazd na szynę (`naSzyne`), nie traci go, a kto wraca
  z boku, zajmuje miejsce tam, gdzie stoi. Dopóki tył platformy gracza nie minie Bramy (`tylGracza` w `krok`), nikt za nią nie rusza i nikt nie wraca z boku.
  Po rezygnacji platforma gracza zostaje na liście jako `pusta` i odjeżdża sama. Zmianę zasad sprawdza test losowych przebiegów (zastoje, wjeżdżanie w siebie).
- PRAWO PRZEJAZDU `PRAWO_PRZEJAZDU` (słowa użytkownika 2026-12-23: „"normalny" ruch pusci gracza jesli ten jest w wojskowym statku-ma priority. gracz
  bedzie mial malo repa w grze -czek a w kolejce”): okręt wojskowy omija zwykły ruch, ale dopiero od życzliwej reputacji u Terra Novy. Przy małej czeka jak
  wszyscy: nieprzychylna 6 statków, neutralna 5, życzliwa 2, sojusznik 1, wroga — odmowa. Najdłużej 60 s, pilnuje tego test. Łączenie obu warunków i 60 s to
  rekomendacja sesji, użytkownik jeszcze nie odpowiedział. Reputacja decyduje tylko o kolejce. Na torze zwykły ruch ustępuje każdemu okrętowi
  wojskowemu, który wsiadł (`naTorze` → `fiz.torStan.priorytet`). Kto ustępuje, schodzi z szyny 770 m w bok i wraca za graczem. Okręt wojskowy, który już stoi na szynie, nie ustępuje.
- REPUTACJA w nowej grze nie istnieje: F2 → „Kolej ringu — reputacja u Terra Novy” (`reputacjaKolei`, na żywo, domyślnie mała) podaje ją do próby.
  TYMCZASOWY: znika, gdy gra zacznie liczyć reputację. Tabela `factions.js` daje dziś na start 15 u Terra Novy, czyli „Życzliwy”.
- DOKOWANIE `dokowanieToru.js` prowadzi kinematycznie w osiach toru (droga, bok, wysokość, kurs, pochylenie, przechył), każda oś z własnym sufitem
  przyspieszenia, od prawdziwej prędkości okrętu. Oś, która weszłaby w ścianę, czeka (`ring/straz.js`), a gdy czekają wszystkie, okręt leci objazdem
  na innej wysokości przed jarzma, w mieście B 1000 m obok szyny od strony planety (`zbiorka`), bo tam szyna opada w obie strony i spod niej nie ma drogi prosto w górę.
  Bez drogi oddaje stery z komunikatem. Między jarzma wlatuje dopiero na osi. Ciało dostaje prędkość i obrót tą samą funkcją `prowadz` co na szynie.
  Okręt jest wtedy duchem, a `t.prowadzi` blokuje napęd podróżny tak jak `trzyma`.
- DWIE STACJE, JEDEN KOD: `stacjeToru.js` podaje kolejce, dokowaniu i jeździe dane stacji (`t.st`: `slot`, `brama`, `jarzma`, `zwrot`, `kol`). Położenia są zawsze w drodze jazdy z tej stacji,
  więc „przed graczem” znaczy w obu to samo, a na oś ringu przelicza je `st.naRing` (kto bierze z rdzenia miejsca platform, jak `ruchRingu/stan.js`, odwraca też kurs i prędkość o `zwrot`).
  Wolny okręt należy do bliższej, a wracający z miasta B od początku pasa powrotnego (`naObwodzie`) już do stacji A. Nowe miejsce, które pyta o stację, bierze `t.st`, nie `T.sStart`. Opis stacji B: sekcja „Powrót z miasta B”.
- KONIEC JAZDY (słowa użytkownika 2026-12-23: „po przyjeździe wózek spada a jak się obroce to tor znika”): szyna nie urywa się przy Koronie. Schodzi za nią pod
  kanał odbiciem rampy (`trasa.osPustej`, `sPustych`), przez drugi otwór w dnie. Pusta platforma (`t.pusta`, migawka `pusta`) trzyma prędkość 1,6 s, żeby szyna
  opadła jej spod okrętu, hamuje do 220 m/s, zjeżdża, składa palce i znika 6,5 km za końcem zjazdu, pod miastem. Krócej się nie da: przy wcześniejszym hamowaniu kadłub
  Atlasa zahacza o siodło. `trasa.os` za Koroną zostaje poziome, bo czytają ją okręt i kamera. Shader gnie szynę trzecim członem tej samej krzywej (`U.rampa`).
- OTWORY W DNIE KANAŁU są listą `otworyDna21` (rampa, zjazd pustych, klapa kolejki): z niej biorą kadłub, żebra bez płyty dna i płyty przy brzegach.
  Nowa rzecz, która przechodzi przez dno, dostaje tam wpis i obramienie `rampa-wylot`. Platformy kolejki wynurzają się klapą w przęśle 153 (`KLAPA_KOLEJKI`),
  pod nią jest zamknięty szyb z kurtyną. Zmiana drogi dojazdu w `kolejkaToru.js` musi zostać w jej otworze, pilnuje tego test.
- KAŻDE ZEJŚCIE Z PLATFORMY zostawia okręt włączony: puszczenie, rezygnacja, F9, przestawienie. Robi to `tor.js` (`zgas`, `obudz`, `ustawZasilanie`);
  nowa ścieżka, która zdejmuje okręt z toru, idzie przez `zdejmijTor`.
- PANEL: treść `opisKolei.js` (czysta), DOM `panelKolei.js`, akcja `tor.zamow` (U) w `akcje.js`. Gracz ma z niego zawsze wiedzieć: dokąd, ile czasu, ilu przed nim i co nacisnąć. Stoi w lewym górnym rogu pod przyciskami F2
  i bitwy testowej (te zajmują 8–34 px od góry), bo na środku zasłaniał Bramę i czoło kolejki; ustępuje w bok panelom z tej samej kolumny. Na stacji zastępuje napis przejazdu (`napisPrzejazdu.js`). Bez ozdobnych napisów.
- KLAWISZE: U zamawia i rezygnuje, W rusza, S hamuje. E zmienia cel dopiero, gdy okręt prowadzi stacja (`E_ZMIENIA`), bo w wolnym locie i w kolejce to lot w bok; myszą cel zmienia się zawsze.
- SŁOWA: bez „sieci”, numerów budowli i kilometrów ringu. Rdzeń nazywa miejsca po swojemu („brama G0002”, „Kolej, km 114”, „KOMORA ROZRZĄDOWA”), a klej tłumaczy je dla gracza: `nazwaMiejsca`, `tekstOdmowy` i `czemuNie`
  w `opisKolei.js`, `nazwaOdcinka` w `stanToru.js`. Pilnuje tego `tor21Panel`.
- WYGLĄD (`wyglad.js`). Panel używa wspólnych barw z `interfejs/barwy.js`. Arkusze pisane barwami Marsa przyjmują barwy okrętu gracza
  (także Terra Novy i Złomiarzy). Pismo i skalę ustala `wyglad.js`. Ciemna obwódka liter zapewnia czytelność na jasnym ringu.
- PLATFORMA dobiera się z wymiarów kadłuba (`platforma.js`) z opisu po `zSiecia21`. Zapas 8%, co najmniej 8 m, uwzględnia zaokrąglenie obrysu do siatki mapy i dodatkową komórkę.
  Fregata, niszczyciel i pancernik TN mają własne siodła. Custos i Hasta jadą na platformie niszczyciela, Bellator na platformie Atlasa, Aquila i Mars na platformie Aquili.
  Okrętu większego niż 1,9 km × 0,8 km (Augusta) kolej nie wiezie. Panel wyjaśnia odmowę (`zaDuzy`), a `rozkaz` w `modul.js` nie puszcza zamówienia do rdzenia.
- CEL „STACJA KOLEI” na liście podróży ma pole `ring: true`, w `N.cele` i w `naped.celeSwiata()`. Interfejs nie podpisuje takiego celu w świecie ani przy krawędzi, dopóki gracz go nie wybrał, bo kolej ma własny znacznik.
- MIEJSCE NA EKRANIE: napis przejazdu i tablica rozjazdu
  zgłaszają swoje prostokąty (`strefyToru.js`, `ctx.tor.strefy`) jako ciche strefy interfejsu: podpisy i groty ciał, które by na nie wypadły, znikają. Nowy napis
  toru na ekranie dostaje tam własny prostokąt. Interfejs bierze te obiekty raz, przy starcie: cztery, trwałe, w układzie { x0, y0, x1, y1 } px okna (napis przejazdu, tablica, znacznik, podpis celu „Stacja kolei”).
- STATKI KOLEJKI rysuje `rozklad21.js` jako gości pasa głównego (`rozklad.goscie`, wypełnia klej co klatkę), tymi samymi siatkami co pasy boczne. Gość na osi
  dostaje `bok` = 2 m, bo przy zerze palce otwierałby mu uchwyt platformy gracza. Pusta platforma gracza idzie z `kolejka.plyta`.
- Przęsła 157–239 pasa głównego należą do kolejki. Notatka o styku z pasami: `fiz.torStan.priorytet` mówi, czy ruch ma ustąpić graczowi.

## Rozjazdy, obwód i ruch

Słowa użytkownika (2026-12-23): „wiecej pasow - mysle ze jeden z naprzeciwka wiecej ruchu […] fajnie jakby widziec jakies zakrety/zjazdy - ze mozesz
zjechac do miasta albo gnac dalej. gnasz dalej?> fajny zakret obracajacy sie 9 stopni zeby tatek byl na prawo”. „9 stopni” to literówka, ma być 90 (użytkownik, 2026-12-23: „nie chodzilo mi o 90 stopni dobrze zrozumiales, zjadlo mi 0.”).

- PASY (oś Y od pasa głównego, planeta −): +1550 mały z naprzeciwka, 0 gracz, −1550 mały z lotem, −2200 mały z naprzeciwka, −3550 WIELKI z
  naprzeciwka (ten sam przekrój szyny co pas główny, jeżdżą nim Atlas, Aquila, pancernik i frachtowce), −5150 mały dolny, 1450 m niżej, szybki, z
  lotem. Trzy ostatnie istnieją tylko z rozjazdami i tylko na przęsłach 160–857: przy miastach wchodzą w portale z kurtyną światła.
- OBWÓD `src/game/tor21/obwod21.js` (czysty; lustro `koncepcje/trasa/obwod.py`, test porównuje liczby): łuk od przęsła 800, w prawo ok. 230°, promień 90 km,
  przechył 90° na prawą burtę, najniżej 181 km pod ringiem (169 km nad gruntem), potem łuk w lewo na pas −3550 przy przęśle 629 i zjazd w górę przed
  miasto A. Długości łuków wylicza Newton dla promienia ringu, więc obwód domyka się na każdej planecie.
- DROGA na obwodzie to `S_OBWODU` (1e8) + metry od zwrotnicy. `poza`, `os`, `limit`, `krok` i `nastepnyKop` przyjmują ją tak samo jak drogę na ringu,
  `sRingu(s)` daje miejsce na ringu, `koniecJazdy(s)` — gdzie kończy się ta jazda. Kod, który porównuje `s` z krawędzią miasta, najpierw pyta
  `naObwodzie(s)`: 1e8 jest „za” każdym miastem.
- ZWROTNICA: dwie platformy nie mijają się jedna nad drugą, dopóki szyny nie rozejdą się na 1000 m, a to trwa 37 km. Pierwsze 20 przęseł obwodu jest
  więc giętką iglicą: podniesiona prowadzi na obwód, opuszczona chowa się cała w szynie głównej (`LUK.iglica`). Stoi opuszczona, w położeniu
  „do miasta”, a podnosi ją tylko wybór powrotu. Kierunek jest zablokowany 2,9 s przed zwrotnicą, żeby iglica zdążyła (`ROZJAZD` w `src/gra/tor/rozjazd.js`). Prędkość na zwrotnicy jest ta sama w obie strony (36 km/s).
- KIERUNEK BEZ WYBORU daje rdzeń (`bezWyboru` w `tor.js`) przy każdym wejściu na platformę; strona tylko wysyła zmianę. Pusta platforma też jedzie do miasta B.
- TABLICA przed zwrotnicą: „Palma Nova, jedziesz dalej, prosto” i „Powrót, do miasta, z którego jedziesz”, pod nią podpowiedź E albo potwierdzenie po blokadzie
  (`opisRozjazdu`). „E  zmień cel” stoi też w linii klawiszy napisu przejazdu, dopóki zmiana działa (`zmienny()`) i nie ma tablicy.
- PRZECHYŁ w rdzeniu to trzeci kąt pozy (`naped/torPrzechyl.js`). Platforma, pudło rozmycia, smugi i światła pędu biorą go z ramy okrętu.
- KAMERA NA OBWODZIE (`src/gra/tor/kadrObwodu.js`): to samo ramię co na torze, ale „góra” to góra szyny, więc okręt stoi w kadrze, a planeta
  przechodzi nad głowę. Nadpisuje pozę rigu, a rig liczy się dalej. `c.naObwodzie` wyłącza na ten czas obrót kamery pionem planety (łuk schodzi poniżej 310 km).
  Za końcem obwodu niski kadr zostaje aż do Bramy (`wlotDoMiasta`).
- OBRAZ OBWODU (`src/3d/tor21/luk21.js`): przęsła są proste, a gnie je shader (`ustawienie`, `TRYB.wiraz` + numer miejsca w buforze `U.wiraz`: przechył,
  skręcenie, krzywizna, pochylenie). Lustro na procesorze to `wygnijPunkt`. Nowa rzecz jadąca po obwodzie dostaje własne miejsce w buforze.
  Na obwodzie nie ma mapy cienia: Słońce liczy się z normalnych, a cień platformy z bryły.
- RUCH `src/game/tor21/ruch21.js` (czysty): pas ma prędkość zależną od miejsca, a statek — stałą chwilę wjazdu, więc przed miastem sznury same się zagęszczają
  i nikt na nikogo nie wpada. Gęstość stroi się w `sznury`, tempo w tabelach `V_…`. Statki z lotem jadą 3–8 km/s wolniej od gracza, żeby przez kilka
  sekund widać było sylwetkę obok, a nie błysk. Gorąca pętla (`zbierz`, `ustap`) czyta i pisze tablice, bez obiektów.
- USTĘPOWANIE: co trzeci statek z pasa −1550 jedzie pasem gracza i zjeżdża na swój, gdy gracz jest 52–15 km za nim, z bursztynowymi błyskami. Działa, dopóki gracz ma
  pierwszeństwo: pole `priorytet` stanu toru, prawdziwe dla każdego okrętu wojskowego (`prawoPrzejazdu`, `naTorze`). Bez pierwszeństwa (jacht) gracz jedzie tempem
  ruchu. Zwykły ruch na pasie gracza zaczyna się od przęsła 240, bo wcześniej stoi tam kolejka platform (`rozklad.goscie`, wypełnia ją klej).
- PUSTY PAS POWROTNY: gracz jedzie nim do 90 km/s, a wielkie okręty 22, więc przed nim nie może być nikogo (`oproznijPowrot`). Statek rozpoznaje się po chwili wjazdu na pas (`WE[3]`),
  więc nikt nie znika ani nie wyskakuje w zasięgu wzroku: pas opróżnia się, gdy gracz jest na łuku ponad 170 km od ringu.
- DROGĘ PLATFORMY zmienia nie tylko `krok`: kto przesuwa `s` sam (hamowanie), woła `naZwrotnicy`, inaczej okręt mija zwrotnicę prosto mimo podniesionej iglicy.
- ŚWIATŁA PROWADZĄCE (`prowadzenie` w `rozklad21.js`): bursztynowe lampy na krawędziach szyny obwodu, turkusowe na drodze do miasta, błysk biegnie w stronę jazdy. Wybrany kierunek świeci
  pełną mocą, drugi słabo. Te same barwy mają linie na czubkach żeber zakrętu (lewa turkusowa, prawa bursztynowa), żeby było widać obrót całej konstrukcji.
- PRZECHYŁ KAMERY jedzie 11 km za okrętem (`KADR_OBWODU.opoznienie`): okręt kładzie się pierwszy.
- ŚWIATŁO KADŁUBA NA ŁUKU: na 135–160 km pokład odbija w kamerę środek PLANETY (Słońce przy przechyle ponad 45° mija ją o co najmniej 53°). Za jasny pokład to więc połysk poświaty
  planety. Model klasy liczy ją jak punktową lampę, a planeta z bliska zajmuje pół nieba, więc bez granicy błysk był ok. 20 × jaśniejszy od samej planety (biały Atlas). Granica
  to jasność tarczy × Fresnel w materiale kadłuba (`odbicieTarczy` w `swiatloKadluba.js`). Moduł toru nie rusza odbić kadłuba: przygaszanie ich na przechyle leczyło objaw i zabierało odbicia wybrane przez użytkownika.
- BEZ ROZJAZDÓW ruch jest dawny: dwa pasy, stałe tempo, 16 i 8 statków na 240 km (`PASY_DAWNE`).
- SILNIKI statków na platformach są zgaszone (użytkownik: „nie uzywamy silnikow statku”): żar dysz gasi eksport `statki_gry.py`.
- ŁĄCZNICE `src/game/tor21/lacznice21.js` (czyste; lustro `koncepcje/trasa/lacznice.py`, test porównuje liczby): w przęsłach 217, 452 i 575 z dolnego pasa odchodzi ku
  planecie druga szyna, wspina się do dworca i po 45 przęsłach wraca. Jeździ nią co trzeci statek tego pasa (`zjezdza`). Droga jest funkcją miejsca na ringu, więc statek nie
  zmienia tempa ani kolejności. Gracz tam nie zjeżdża. Bryły: `lacznice_bryly.py` (trzy dworce, dźwigar), przęsła gnie ten sam bufor co obwód.
- DRZEWA DALEKO OD OSI: miejsce drzewa mieści ± 4 km, więc części przy pasach od planety (y do −5600) dostają `bloki` jak czoła miast. Ich pozycje w pliku mają 20 bitów zamiast 18.
- ŚWIATŁA RUCHU (`swiatlaRuchu.js`, jeden rysunek): reflektory i czerwone tylne lampy mają na ekranie dolną granicę rozmiaru, więc sznur widać z kilkudziesięciu kilometrów.
- BRYŁY: `powrot.py` (szyny nowych pasów i to, co je niesie, po otoczeniach), `wiraz_bryly.py` (przęsła łuku, słup zjazdu, znaki), `wiraz.py` (wygięcie w
  Blenderze), `obwod_scena.py` (`obwod=1` w poleceniu renderu), `kadry.py` (widoki `rozjazd`, `wiraz`, `przekroj`). Części mają w `tor21.json` pole `obwod`:
  bez rozjazdów gra ich nie wczytuje.
- PRZEŁĄCZNIK TYMCZASOWY `torRozjazdy` czeka na ocenę użytkownika.
- KONIEC OBWODU: szyna biegnie dwa przęsła za miejsce puszczenia i opada o 500 m (`ZA_KONCEM`, `O.pozaPustej`). Pusta platforma hamuje i staje na niej, a trzecie przęsło
  weszłoby w portal pasów przy Bramie. Znika dopiero, gdy gracz jest dalej niż 120 km.

## Powrót z miasta B

- CO MA GRACZ (z rozjazdami): przy wyjeździe z rampy, na wierzchołku szyny przy Koronie, stoi druga stacja. Ten sam panel, U i W. Platforma zjeżdża rampą, wraca tunelem, wypada z Klifu,
  mostem przechodzi na wielki pas powrotny i kończy przed Bramą miasta A tak jak obwód. Jazda trwa ok. 45 s. Bez rozjazdów (`torRozjazdy`) powrotu nie ma.
- DROGA `src/game/tor21/powrotB21.js` (czysta): `S_POWROTU` (2e8) + metry od Korony, ujemne na dojeździe spod dna. Na końcu łuku obwodu (przęsło 629) droga sama przechodzi na `S_OBWODU`,
  więc od tego miejsca wszystko jest wspólne. Trzy drogi rozróżniają `naObwodzie(s)` i `naPowrocie(s)`; ile zostało do końca, mówi `doKonca(s)`, a miejsce na ringu `sRingu(s)`. Kod, który
  porównuje surowe `s` z krawędzią miasta, na powrocie zawsze się myli.
- MOST (`MOST_POWROTU`, przęsła 856–828): 1170 m nad osią pasów, żeby minąć statki małych pasów, a potem w dół pod szyną obwodu, która wisi tam 2150 m nad pasem powrotnym. Od strony planety
  Akwedukt jest otwarty, więc nic więcej nie stoi na drodze. Zmiana liczb: `tests/tor21Powrot.test.mjs` sprawdza oba prześwity na wymiarach z zestawu.
- Wybór drogi i pomiar skrajni: `docs/nowa-gra/PLAN-powrot-z-miasta-B.md`.
- MOST NIE MA WŁASNYCH MODELI: to `wiraz-szyna` i `wiraz-kil` z obwodu, wygięte tym samym buforem (`luk21.js`). Przęsła mostu leżą osią X w stronę ROSNĄCEJ drogi ringu, bo tak leżą szyny
  obu pasów, z którymi się stykają. Oba końce to iglice (`iglicaMostu`): opuszczone leżą w szynach pasów i nie rysują się, podnosi je ruszenie z miasta B, 280 km wcześniej.
- JAZDA W DRUGĄ STRONĘ W OBRAZIE: `miejsceNaLuku(trasa, s, wy)` przelicza drogę gracza na `luk`, `u`, `sr` (miejsce na ringu) i `zwrot`. Kierunek fali i efektu pędu niesie znak typu cewek
  (`typCewek`) i uniform `U.zwrot`, a `bok` = `POD_PRAD` odwraca osie platformy gracza w materiale (światła tunelu). Z tunelu przez portal Klifu widać odkryty tor (`zamkniete()`).
- KOLEJKA B: platformy wjeżdżają szyną spod dna drugim otworem i stoją na zboczu rampy. Gdy gracz jedzie do miasta B albo jego pusta platforma dopiero się chowa, szyna jest zajęta (`zajetaSzyna`):
  kolejki nie ma, a zamówienie czeka. Przy bliskim graczu lista zbiera się od zera, żeby nikt nie wyskoczył mu przed dziobem, a statków nadjeżdża
  tylko tylu, żeby czekanie nie przekroczyło minuty (`brakuje`). Po samym przyjeździe dochodzi do tego ok. 40 s, aż pusta platforma zniknie pod dnem.
- WIELKI PAS jest pusty od chwili, gdy platforma stoi w mieście B (`oproznijPowrot`): 600 km dalej, za tunelem, nikt tego nie widzi.
- KAMERA: w kanale, na rampie i w tunelu ten sam rig co na torze, tylko droga rośnie w drugą stronę (`prowadzTor`). Od końca tunelu prowadzi kadr obwodu (`PRZED_MOSTEM`).
  Za mostem oko przejeżdża pod żebrami obwodu, które wiszą 665 m nad osią pasa, więc kadr schodzi tam do 490 m (`KAMERA_TORU.podObwodem`). Zmiana łuku obwodu albo jego żeber wymaga nowego pomiaru.
- STACJA stoi w jarzmach `wyrzutnia-jarzma` z miasta A, postawionych na wierzchołku. Rzeczy toru nad dnem kanału za początkiem rampy dostają światło kanału (`wKanale` w materiale).

## Części i ich granice

- TRASA `src/game/tor21/trasa21.js` (czysta): jedyne miejsce, które zna oś, prędkość, odcinki i ruch statków. Liczą z niej rdzeń, obraz,
  kamera i napisy. Lustro w Blenderze: `scripts/blender/tor21/wspolne/trasa.py` i `koncepcje/trasa/odcinki.py`, zmiana idzie w obu.
  Pochylenie `kat` to CIĘCIWA pod platformą (± 800 m), nie styczna: styczna wchodzi na rampę z prędkością obrotu 16°/s od razu.
- PRZERWA `src/game/tor21/przerwa21.js`: `ustawPrzerwe21(orbita)` musi zadziałać przed `ukladStoczni`, bo kadłub i listy miasta czytają
  ją przy budowie. Robi to `otworzPrzerwe` w `modulStoczni.start`; plan ringu dużej Ziemi powstaje wcześniej (`duzyUklad.js`), ale to ten
  sam obiekt orbity. Nowa rzecz ringu pyta `wPorcie21` albo `wPrzerwie21(o, s, r)` z promieniem swojego obrysu, adres przęsła pyta
  `montaz.obecny` (działki miasta mają adresy poza przęsłami, więc `obecny` ich nie odsiewa). Co przecina krawędź, znika w całości.
  Krawędzie domykają gładkie, ciemne ściany z otworami (`kadlubPrzerwy21.js`), przed którymi stoją czoła miast z Blendera.
- RDZEŃ `src/okrety-szkielet/naped/tor.js`: rozkazy workera `tor('trasa' | 'start' | 'jedz' | 'przerwij' | 'gracz' | 'zamow' | 'rezygnuj')`, stan w migawce
  `fiz.torStan` (`stan`, `s`, `v`, `czas`, `zostalo`, `uchwyt`, `trzyma`, `hamuje`, `pusta`, `priorytet`, `kolejka`), pole tylko w grze z torem. Okręt jedzie kinematycznie:
  ciało dostaje prędkość i obrót, nigdy samą pozycję (czytają je rozmycie ruchu i pociski). Okręt jest wyłączony, napęd
  podróżny odmawia. `krokToru` zastępuje krok automatu napędu, dopóki `trzyma`. Kamera, napisy i blokady patrzą na `trzyma`, nie na
  `stan`: po puszczeniu stan `puszcza` trwa jeszcze 4 s, a pusta platforma jedzie dalej sama (`pusta`). Rozkazy ze strony ustawiają też obraz:
  po `start` klej zapisuje ramę dwa razy, żeby okręt nie przeleciał przez kadr ze starego miejsca.
- OBRAZ `src/3d/tor21/`: przęsła, tunel, rampa, platformy i statki z zestawu `assets/terra-nova/tor21/` w trzech poziomach i wstędze.
  Próg poziomu jest odległością PIKSELA od oka, więc przy 30 km/s nic nie wyskakuje. Materiały nie czytają planu miasta (`posrednie`,
  `swiatloUlicy`, `latarnie`, `cienDzielnicy`): plan o przerwie nie wie i tor dostałby cienie domów, których nie ma.
- KLEJ `src/gra/tor/`: `stanToru.js` (przełączniki, przerwa, miejsca startu, napisy; czysty), `opisKolei.js` i `panelKolei.js` (panel stacji), `napisPrzejazdu.js`, `wyglad.js` (barwy i pismo; czysty), `platforma.js` (która płaszczka wiezie okręt; czysty),
  `kadrToru.js` (kamera; czysty), `modul.js`. Moduł stoi na
  liście `MODULY_GRY` po stoczni, bo bierze z niej ring i grupę sceny, a przed rozmyciem ruchu.

## Wyrzutnia, zejście i czoła miast

- UKŁAD: miasto A (mieszkalne, z portem R01) kończy BRAMA na przęśle 160, miasto B (rozrywka) zaczyna KLIF na 858 (decyzje:
  `docs/nowa-gra/PLAN-miasta-ringu-2026-12-23.md`). Przez wielki łuk Bramy okręt wyjeżdża kanałem na wysokości 0; pasy boczne wychodzą z jej
  portali na −3600, a środkowy portal zamykają wrota.
- PRZEKRÓJ MIASTA na krawędzi A jest na obu planetach ten sam (różnica do 12 m), na B różni się od A o dziesiątki metrów, a między planetami o ok. 100.
  Liczby Bramy: `czolo_brama_wymiary.py`, `NA_A`. Po zmianie planu miasta albo numerów krawędzi trzeba je zmierzyć na nowo
  (`przekrojTarasu21`), inaczej zostanie szpara przy zagięciu tarasu albo ucięta półka.
- CZOŁO W ZESTAWIE: `czola` w `tor21.json`, po cztery części według Y, każda z własnym poziomem według najbliższego punktu. Poziomy mają własne
  siatki, nie pule: w puli każdy egzemplarz płaci za największą część. Progi `czolo…` w `PROGI_TORU`; pełny model razem z drzewami do 26 km,
  bo korony z brył są dopiero w poziomie 1. Drzewa czoła idą blokami z własnym początkiem (`bloki`), miejsce drzewa mieści tylko ± 4 km.
- ŚWIATŁO CZÓŁ: Brama stoi od strony toru w cieniu, więc jej wygląd robi łuna lamp i zacienienie zakamarków wypieczone w eksporcie (`wypiek` w
  `tor21-gry.mjs`; w grze czwarta składowa normalnej). Cień Słońca daje mapa głębi czoła (`mapyCzola`), liczona przy wczytaniu; rzuca go też na
  szyny, przęsła i statki do 5 km od krawędzi. Numer warstwy mapy cienia i numer czoła jadą przez varying: zaokrąglij przed `int()`.
- WODA kaskad ma kod 0,88 i płynie w `materialToru.js`; mgła kaskad to warstwa `para`.
- ZEJŚCIE (przęsła 160–191): szyna główna to prosty odcinek, który na opadającą oś gnie shader, tą samą funkcją co rampa (`TRYB.rampa`, `U.rampa`). Domy stoją
  na tarasach (`wysokosci`). Uproszczone poziomy całego przęsła wozi jego konstrukcja (sierpy, widełki), pozostałe części mają tylko pełny.
  Kto czyta geometrię przęsła (cień, wstęga), bierze ją przez `naMiejscach` w `tor21.js`, bo surowa część nie zna wysokości.
- ŚWIATŁO KANAŁU mają w wyrzutni rzeczy toru do Bramy (`wKanale` w materiale), za nią samo Słońce. Szyby pasów bocznych pod miastem A są bez Słońca
  (warstwa cienia −2), a statki pojawiają się i znikają w kurtynie na ich końcu, na przęśle 157.
- RUCH KANAŁU: szlaki statków miasta A od przęsła 146 wznoszą się i odchodzą w kosmos (`src/game/tor21/objazd21.js`), więc nic nie przelatuje przez
  jarzma. W mieście B (przęsła 997–1011) wznoszą się nad obudowę rampy na z −310. Nowy ruch w kanale przy krawędzi A albo nad rampą pyta `objazdWyrzutni21`.
- KADR WYRZUTNI: na starcie zwykły kadr kanału, niski kadr narasta z zamykaniem uchwytów i drogą (`niskoNaTorze`), żeby oko minęło łuk Bramy
  (prześwit 1600 m) już nisko. Skrajnia oka obowiązuje od Bramy.
- EKRANY CZÓŁ są w `obraz.ekrany` z polami `czolo`, `nazwa` i `przesloCzola`, bez przęseł, U w metrach w stronę czytania. Hasła i widoki daje moduł
  propagandy (reguła `propaganda`, „Ekrany na czołach miast”). Nowy ekran w zestawie potrzebuje wpisu w `EKRANY_CZOL` i `TASMY_CZOL`: `pokazEkrany(false)` chowa wszystkie własne tafle, więc bez wpisu zostanie pusta wnęka.

## Prędkość i efekt pędu

- TABELA `RUCH_TORU` w `trasa21.js`: etapy (`od` — przęsło kotwicy, `v`, `a`, `kop`), hamowanie przed miastem (`do`, `hamulec`), tunel, rampa.
  Pasmo kopa zależy od PRĘDKOŚCI (`napedz`), a kotwica tylko je odblokowuje: po S i W okręt dostaje oba kopy tam, gdzie akurat jest. Etapy bez `kop` nie mają ładowania.
  Hamowanie przed miastem jest prostą w drodze, więc gryzie mocno na początku i samo słabnie. S hamuje mocniej przy większej prędkości
  (`PLATFORMA_TORU.hamowanie` + `hamowanieV` · v). Po zmianie tabeli: `predkosc` w `trasa.py`, `tests/tor21Trasa.test.mjs`, czas 46–52 s.
- STAN PĘDU `src/gra/tor/pedToru.js` (czysty) liczy raz na klatkę z migawki (`v`, `a`, `s`): `ped`, `ladunek`, `pchniecie`, `hamulec`,
  `kopWiek`. Z niego biorą wszyscy: kamera (`kadrPedu` w `kadrToru.js`, nakłada `krokKamery`), cewki i szyny (`U.ped`, wzory w
  `falaToru.js`), smugi, iskry, fala refrakcji i światła (`src/3d/tor21/pedObraz21.js`), migawka rozmycia. Nowy element efektu
  bierze ten stan, nie liczy własnego; wszystko narasta i gaśnie, nic nie wyskakuje. W tunelu stan jest bliski zera.
- KAMERA: oko i cel przesuwają się RAZEM wzdłuż toru, więc wysokość oka i strop się nie zmieniają. Kop zostawia je do 760 m w tyle i
  dodaje 12° pola widzenia, bieg podchodzi o 280 m i dodaje 9°, hamowanie dogania okręt. Kod, który odsiewa kadrem, bierze `cam.fov` klatki,
  nie `KAMERA_GRY.fov`.
- WZORY W RAMIE OKRĘTU: pulsy ładowania i światła na kadłubie biegną względem okrętu z tempem o stałym suficie, a pył jest rozsiany losowo.
  Rzecz o rytmie 1892 m jadąca z prawdziwą prędkością przy 60 kl./s stałaby albo się cofała.
- STROBOSKOP: przy 90 km/s i 60 kl./s klatka to 0,79 przęsła. `migawkaToru` wydłuża wtedy migawkę rozmycia do całego przęsła i rytm znika w
  ciągłej smudze (przy 144–240 kl./s najwyżej × 1,35). Działa także z wyłączonym efektem pędu, a przy wyłączonym rozmyciu w F2 — nie.
- ŚWIATŁA: przy dawnym świetle (F2 „Światło tylko ze źródeł”) kadłub czyta siatkę świateł gry tylko w cieniu planety, więc w pędzie klej podnosi `SWIATLO_KADLUBA.swiatlaOd / swiatlaProg` ponad
  pełne Słońce i oddaje je po przejeździe. Te same światła widzą platforma, szyny i mijane konstrukcje (`walka`).
- Grupa `PedToru` stoi w scenie obok `RingStocznia`, nie w niej: przezroczyste rzeczy ringu smuży post. W tunelu jej nie ma.

## Zasady

- PLATFORMA ZALEŻY OD OKRĘTU (`wybierzPlatforme`): najmniejsza płaszczka zestawu, której statek wzorcowy (`tor21.json`: `statki`) jest nie
  mniejszy od kadłuba gracza; bez takiej — platforma Atlasa z początkiem modelu na osi toru (Atlas, Mars, Aquila). Jacht jedzie na
  „platforma-jacht”. Małe płaszczki są z pasów bocznych, a tam wierzch szyny leży 200 m wyżej, więc na pasie głównym platforma zjeżdża o tę
  różnicę (`pod`), a okręt leży w jej siodle (`nad`, ujemne). `nad` idzie do rdzenia w danych trasy, z `pod` obraz liczy platformę
  z ramy okrętu. Od wybranej platformy zależą też cień, pudło rozmycia, zasięg fali cewek i poświata na szynach: nowa rzecz przy platformie
  bierze wymiary z `PG` w `tor21.js`, nie z Atlasa. Wysokość osi to `G.z − G.pod`.
- PALCE otwiera obrót wokół zawiasu każdego palca (`znakujPalce`: odległość zawiasu w czwartej składowej normalnej). Ta sama siatka wozi
  statki na pasach bocznych, więc obraca się tylko egzemplarz na osi (`tor3.z` = 0).
- PO PUSZCZENIU MAŁY OKRĘT jest ok. 320 m pod płaszczyzną gry. Po 4 s rdzeń włącza mu powrót do płaszczyzny, ten sam co
  klawisz Home; R / F przerywa.
- PLATFORMA GRACZA JEDZIE W RAMIE OKRĘTU z tej samej klatki obrazu (`okr3d.obrazGracza().rama`, początek modelu, nie środek masy). Liczona
  z osi trasy drgałaby względem kadłuba przy 240 Hz. Pusta platforma idzie z trasy, cofnięta o część kroku.
- RUCH NA PASACH BOCZNYCH liczy się z `fiz.czas` (biegnie też na postoju), nie z czasu jazdy.
- KAMERA: ten sam rig co w ringu (`stepCameraRigRing`), z pełnym prowadzeniem i niskim kadrem na całej trasie (`prowadzTor`, wołany na
  początku `rozpoznajRing`). Wzór to `kamera_gry` z `trasa.py`, więc kadry w grze i na obrazach koncepcji są te same. Ramię pochyla się
  z torem (`r.pochyl`, dodawane do kąta w `kamera.js`), strop maleje o nadwyżkę na końcach rampy, a prowadzenie trwa jeszcze 2,6 km za
  Koroną, dopóki oko nie zjedzie z krzywizny. Na następnych 14 km (`wygasanie`) niski kadr przechodzi w zwykły kadr kanału: `waga` spada
  z drogą od 1 do 0 i nigdy nie rośnie, a `wygasTor` domieszkuje ją do wyniku `rozpoznajRing`. Kąt zmienia się o mniej niż 1,3°/s.
  Mały okręt zaczyna z kadrem na miarę swojej długości (`kadrStartuToru`) i może podejść kółkiem bliżej niż w ringu (`r.najblizej`).
  Pod stropem mieści się także górny brzeg bliskiej płaszczyzny kamery. Wolna kamera (Alt) obraca się razem z torem. Na starcie kadr
  wskakuje dopiero, gdy rdzeń trzyma okręt (`ring.start.czeka`), inaczej dojeżdżałby na oczach gracza.
- DYSZE na platformie są ciemne razem z całym okrętem. Obrazy koncepcji ze świecącymi dzwonami są w tym nieaktualne (słowa użytkownika wyżej).
- ROZMYCIE RUCHU: platforma gracza jest ostra razem z okrętem, dwanaście najbliższych statków ma własne pudła (`tor.bryly`). Rytmy, które
  migałyby w biegu, wygasza materiał przęseł: próg liczy się z drogi na KLATKĘ (`krokObrazu`), więc przy 144–240 kl./s okna zostają ostre
  dłużej niż przy 60.
- MIASTO W BIEGU: przy 26–90 km/s każda klatka przekracza próg przebudowy list miasta (`metropolia21.js`), a budowa naraz to 16–20 ms. Na torze
  powyżej 3 km/s listy powstają porcjami, spóźnione o kilka kilometrów (`BUDZET_MIASTA.ciagle`, `szybko()` w `modul.js`). Pod miastem B
  porcje trwają przy każdej prędkości aż do zejścia platformy (4 s po puszczeniu): na rampie lista spóźnia się zwykle o 100–500 m, najwyżej o
  kilometr, a kadr z listą cofniętą o kilometr wygląda tak samo. Na postoju i po F9 lista idzie naraz. Gdy oko jest w szybkim tunelu, przęsła i miasto są schowane
  i nic nie liczą (`podMiastem` → `KlockiStoczni3D.przekroj`). Wracają przed nawą, bo jej studnie otwierają się na kanał: żebra nad nimi nie mają płyty dna (`studniaNawy`), a dno daje jednostronna płyta w `kadlubPrzerwy21.js`.
- TUNEL jest widoczny do ok. 200 km, aż łuk ringu schowa oś za ścianą (`ZASIEG_TUNELU`). Ucięty bliżej miał na końcu czarną dziurę.
- W tunelu nie ma pyłu kosmicznego (`podDachem`), a na platformie kreski wysokości okrętu.
- RAMPA W MIEŚCIE B stoi w kanale na 2,7 km wysoko, więc widać ją po przyjeździe z całego kanału, z boku i z góry (użytkownik: „jak sie obroce to tor znika”). Rysuje się dla każdego oka
  powyżej dna (`E.widacRampe`), a tunel pod dnem tylko tam, gdzie widać go przez otwór rampy albo studnię nawy (`przezOtwor`). `E.naRampie` chowa wyłącznie tor na zewnątrz.
- OBUDOWA RAMPY w kanale: jej ściany zwrócone ku planecie nie widzą Słońca ani lamp, więc dostają stałe światło odbite
  (`ODBICIE_KANALU` w `materialToru.js`), tylko one. Bez niego grafit jest czarny i wygląda jak szczelina.
- PUSZCZENIE: okręt schodzi z rampy z dziobem 1,3° w górze. Rdzeń prostuje go kątem zadanym po paraboli (`prostujDziob`) i zeruje pion, bo
  zwykły regulator robił to jednym błyskiem dysz na całą rufę. Test pilnuje, żeby dysze pracowały poniżej połowy mocy.
- EKRANY (zejście, Akwedukt, tunel, nawa, czoła) wypełnia moduł propagandy (reguła `propaganda`, „Ekrany toru szybkiego ruchu”): bierze `obraz.ekrany`, kadr i progi z `obraz.rozklad`, po rozgrzewce woła `pokazEkrany(false)`.
- WYŁĄCZONY TOR nie zmienia niczego: bez przerwy, bez pól w migawce, bez rysunków i bez wczytanych plików `src/3d/tor21/`.
- ZESTAW MODELI: po zmianie koncepcji w `scripts/blender/tor21/koncepcje/trasa/` jedno polecenie Blendera (nagłówek
  `eksport_gry.py`) odtwarza cały katalog razem z poziomami. Rozkład przęseł bierze się z funkcji `odmiana(n)` modułów Blendera, nigdy
  z drugiej tabeli w JS. Statki pasów bocznych powstają przez `statki_gry.py`, potem `node scripts/tor21-statki.mjs`.
  Fregata, niszczyciel i pancernik korzystają z płyt `*-tn-aquila`. Po zmianie ich kształtu najpierw odtwórz modele i mapy burt w Blenderze
  (`wspolne/statki.py -- fregata niszczyciel pancernik`), potem statki oraz odpowiadające im platformy w obu kierunkach
  (`eksport_gry.py -- tylko=fregata,niszczyciel,pancernik` i dla pancernika w stronę Bramy `koncepcje/lewa/eksport_lewa.py -- tylko=platforma`).
- DRZEWA nie są w siatce przęsła. Eksport zapisuje miejsca (`assets/terra-nova/tor21/drzewa.bin`, zakres części w `tor21.json`:
  `drzewa` = [od, ile]), a `drzewaToru.js` stawia tam obrazki szesnastu gatunków z `assets/terra-nova/tor21-drzewa/`, jednym rysunkiem na kadr,
  z listą i progiem pełnego modelu. Bryły koron zostają tylko w poziomach 1 i 2 (z daleka) i w podglądzie Blendera.
  - Sadzi się wspólną funkcją `koncepcje/trasa/zielen.py` (`drzewa`, `zwisy`, `bryly`), z niej korzystają też `drzewa` / `gaj` / `szpaler` z
    `o_grzbiet_narz.py`, `struna_bryly.drzewa` i `akwedukt_tor.aleja`. Nowa zieleń na torze i w czołach miast woła ją zamiast własnych brył.
    Korony z brył trzeba owinąć w `with zielen.bryly():` razem z `R.z_warsztatu`, inaczej w grze stoją w środku prawdziwych drzew.
  - Nowy gatunek: na końcu listy w `scripts/blender/tor21/drzewa/gatunki.py` i w `zielen.GATUNKI` (numer siedzi w danych), potem
    `drzewa/wypiek.py` (sam procesor, ok. 2 minuty). Jasność i przeświecanie: `WYGLAD_DRZEW`.

## Czego jeszcze nie ma

- Trasy podróży i radar dalej traktują ring jako pełny pierścień.

## Jak sprawdzić

- `node --test tests/tor21*.test.mjs`: trasa, zestaw, obraz (budżet, zero pipeline'ów w biegu), jazda w prawdziwej scenie fizyki, przerwa
  i klej (oba ringi, wybór platformy, kamera w skrajni klatka po klatce i jej wygasanie, wyłączony tor).
- `tests/tor21Obwod.test.mjs` (droga, jazda w scenie fizyki, ruch, wygięcie przęseł), `tests/tor21Kamera.test.mjs` (kadr na obwodzie klatka po klatce),
  `tests/tor21ObrazObwodu.test.mjs` (budżet, listy, WGSL, zero pipeline'ów w biegu). Budżet dodatkowych pasów i rozmiar zestawu z nimi pilnuje `tor21Zestaw`.
- `tests/tor21Ped.test.mjs`: krzywe pędu przy 60 / 144 / 240 kl./s, kamera w skrajni razem z efektem, migawka, WGSL smug.
- `tests/tor21Kolejka.test.mjs` (prawo przejazdu, czas czekania dla każdej reputacji, ruch platform bez wjeżdżania w siebie), `tests/tor21Dokowanie.test.mjs`
  (prawdziwa scena fizyki: naprowadzenie z różnych miejsc i prędkości, zasilanie przez cały przejazd, rezygnacja w każdej fazie).
- `tests/kolizjeRinguStacje.test.mjs`: pełny obieg A → B → A na prawdziwym polu ścian, dokowanie przy Koronie z kilkunastu miejsc, zasłanianie toru.
- `tests/tor21Powrot.test.mjs`: droga powrotu, prześwity mostu, kolejka i dokowanie w mieście B, cała jazda pod Bramę w scenie fizyki; kadr powrotu jest w `tor21Kamera`.
- `HULLFALL_TESTY_DLUGIE=1 node --test tests/tor21Przejazd.test.mjs`: cały przejazd przez prawdziwy klej strony bez karty (stacja, obwód, F9, stacja, miasto B, powrót pod Bramę; Atlas i jacht, 30 s).
  Puszczaj po każdym scaleniu, bo łączy klej, rdzeń i listy obrazu.
- Stacja w grze: `node scripts/webgpu/tor-stacja.mjs [--okret jacht-tn] [--sceny dok,jazda,priorytet,rezygnacja,widoki]`, osobno `--sceny koniec` (odjazd pustej platformy) i `--sceny tablica` (krótko: lista celów i podpisy przy rozjeździe), `--sceny odbicia` (źródła światła kadłuba gaszone po kolei w tych samych kadrach), `--sceny powrot` (stacja w mieście B i cała droga pod Bramę) (klawisze jak u gracza, zrzuty faz,
  skoki kamery klatka po klatce, stan zasilania, pipeline'y).
- Kolejne klatki i rytm: `tor-gra.mjs --fps 60 --seria 700:6` (zegar strony co 1/60 s, sześć klatek po sobie), `--kadry kop-2,hamowanie`
  (same wybrane kadry), `--pedToru wylaczony`.
- Obwód w grze: `tor-gra.mjs --sceny obwod` (kadry co kilkadziesiąt km, czasy klatek na odcinkach, oko w skrajni, puszczenie przed Bramą), `--postoj o150` — zrzut 150 km za zwrotnicą.
- Gra: `node scripts/webgpu/tor-gra.mjs [--uklad dzisiejszy]` (cały przejazd, zrzuty na odcinkach i granicach, czasy klatek i karty, oko
  w skrajni, jasność tunelu, F9, Alt), `--postoj 214.5,528.5` (same zrzuty w wybranych przęsłach z czasem karty; `161@180:75:.3:0:-15000:4000` — wolna kamera, opis w nagłówku), `--f2 1` (droga gracza: włączenie w F2,
  lista miejsc startu, wyłączenie), `--okret jacht-tn` (mała platforma), `--bez 1` (wyłączony tor nie zostawia śladów). Obrazy porównuj z `.tmp/blender/tor21/trasa/*.png` w pełnym rozmiarze.
- ZACIĘCIA: `tor-gra.mjs` wypisuje najdłuższe klatki z przęsłem i najdroższym modułem (`zaciecia` w raporcie). Moduł bywa niewinny: ok. 40 ms w przypadkowym
  module to odśmiecanie pamięci. Winnego pokazuje próbkowanie sterty (CDP `HeapProfiler.startSampling` z obiektami zebranymi przez GC).
- Bez karty: `node scripts/tor21-podglad.mjs gra <nr przęsła> | dal <nr> | bok <id> | miara [id]`.
- Hak `__gra.tor`: `stan()`, `jedz()`, `przerwij()`, `start()`, `zamow()`, `rezygnuj()`, `panel()`, `przestaw(n)`, `trasa()`, `kierunek('zjazd' | 'prosto')`, `rozjazd()`.
