---
paths:
  - "src/game/cityBuilder/*da*.js"
  - "src/game/cityBuilder/budzetBudowy.js"
  - "dema/budowa-miasta/ui/p*"
  - "src/game/cityBuilder/budowleBudowy.js"
  - "src/game/cityBuilder/wzrostBudowy.js"
  - "src/game/cityBuilder/*r*z*.js"
  - "dema/budowa-miasta/ui/*.js"
---
# Gospodarka miasta w city builderze

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Stan i zasady w czasie teraźniejszym.

Zlecenie użytkownika 2026-12-27: „mieszkańcy, praca, prąd, woda, zadowolenie i renoma w nowych plikach, bez agentów na drogach”.
Builder ma być podobny do SimCity i oparty na agentach. Logika działa w Node i ma testy, strona budowy (`dema/budowa-miasta.js`, `gosp`) woła ją co klatkę.

## Moduły (`src/game/cityBuilder/`, czysty JS)

- `gospodarkaBudowy.js` — stan `G`, krok, odczyt dla paska, zapis. W nagłówku lista miejsc do wpięcia na stronie.
- `gospodarkaLiczby.js` — wszystkie liczby (`GOSPODARKA`) i pojemność budynków. Pojemność wynika z klocka katalogu, nie z wysokości
  modelu. Nowa budowla osobna dostaje wpis tutaj i w `BUDOWLE`, pilnuje tego test.
- `gospodarkaDojazdy.js` — sieć dróg zwinięta do skrzyżowań i łączy, czasy w minutach. `gospodarkaMedia.js` — prąd i woda.
  `gospodarkaLudzie.js` — ludzie. `gospodarkaZadowolenie.js` — zadowolenie, renoma, chętni na statek.

## Zasady

- Każdy człowiek ma STAŁY dom i STAŁĄ pracę. Traci je tylko, gdy budynek zniknie, zakład stoi bez prądu lub wody ponad minutę albo
  zerwie się droga. Prąd i woda to bilans sieci dróg, nie agenci.
- Statek z kosmosu przywozi najmniejszą z trzech liczb: wolne mieszkania, miejsca, chętni. Chętni zależą od renomy i wolnej pracy.
- Za mało prądu lub wody odcina najdalsze budynki sieci. Odległość liczy się po pustych drogach (`T0`), bo korek nie zatrzymuje
  prądu. Dojazdy ludzi i służb liczą się z korkiem (`T`). Budowle osobne dostają pierwsze. Stacja mediów bez prądu nie daje wody.
- WIATR (`gospodarkaWiatr.js`). Moc źródła mnoży się przez `czynnik` miejsca: wysokość względem okolicy 250–500 m i las. Na lądowiskach
  Planety 21 doliny dają ok. 50%, typowe miejsce 80%, najlepszy grzbiet 140–170%. Budowla z `wiatr: true` w `GOSPODARKA.budowle` bierze
  go sama, a `zapowiedzBudowli` podaje go graczowi przed postawieniem.
- BRZEG (ten sam plik): ujęcie wody daje pełną moc do 120 m od brzegu, zero od 220 m. Wpis z `brzeg: true`. Oczyszczalnia (`odzysk`) oddaje
  razem najwyżej połowę zużycia miasta i działa daleko od rzeki.
- MAŁA USŁUGA (przychodnia, posterunek) ma w `GOSPODARKA.budowle` własny `zasieg` w minutach i liczy się jak duża, tylko bliżej.
- PORT KOLONISTÓW: każdy czynny port to 150 miejsc na statku więcej, najwyżej dwa porty. Miejsca liczy `miejscaTeraz(G)`, nie goły
  `miejscaStatku`. Bez portu statek ląduje przy cytadeli jak dotąd. Port dowozi ludzi do wolnych etatów: bez wolnej pracy
  przylatuje tylu, co zwykłym statkiem, inaczej dwa porty zalałyby miasto bezrobotnymi.
- SŁUŻBY: zasięg straży, policji i szpitala liczy się po pustych drogach (`T0`), bo jadą na sygnale; szkoła i sklep w korku (`T`). Prawdziwy
  czas przyjazdu mierzą agenci (`G.sluzby`, tylko do odczytu, poza zapisem). Powyżej 5 minut średnio dom traci do 8 punktów, a uwaga mówi,
  co dostawić. Bez ruchu ulicznego pola nie ma i liczy się sam zasięg.
- LOTY DO PRACY (`gospodarkaLoty.js`, budowla `stacja-aut`): lata ten, kto ma czynną stację do 400 m pieszo od domu i DRUGĄ tak blisko pracy, gdy lot
  jest krótszy niż ulica. Czyli tam, gdzie są korki. 250 osób na stację. Człowiek ma flagę `LATA`, a stacje wynikają z domu i pracy. Ruch uliczny
  bierze to przez `lotDoPracy(G, i)`. Czas dojazdu zmieniaj razem z sumą domu (`ustawMin`).
- CZY BUDYNEK DZIAŁA: pytaj tylko `dziala(b)`, nie wprost o prąd i wodę. Obejmuje też pożar i naprawę (`zamkniety`: ludzie i załoga zostają,
  nikt nowy się nie wprowadza) i ruinę (`spalony` razem z `plac`: ludzie wracają po odbudowie). Pola ustawiają pożary, gospodarka je czyta. Krok pożarów
  idzie w fazie rozrywki, gdy `G.pozaryCzynne` (stała `SA_POZARY`, włączona). Próba, która ma mierzyć coś innego, ustawia `false`.
- PRZERWA W PRĄDZIE do 60 s nic miastu nie robi. Potem zakłady zwalniają i ludzie odchodzą: po 3 minutach jedna trzecia miasta. Zdarzenie, które
  zatrzymuje elektrownię, ma trwać krócej.
- SKLEP BEZ TOWARU: `G.dostawy` zapisują agenci (`agenciDostawy.js`), gospodarka czyta je po zmianie `wersja` do `G.puste`. Taki sklep nie liczy
  się w zasięgu ani w obsłudze klientów, ale nikogo nie zwalnia. Nowy kod, który pyta o czynne sklepy, sprawdza `G.puste`.
- RATUSZ (`jedna: true` w `BUDOWLE` — najwyżej jeden w mieście, pilnuje `problemBudowli`): czynny, z połową załogi, daje każdemu domowi
  +4 zadowolenia. Wydziałów i rozbudowy modułami nie ma w logice.
- SZKOŁA to czwarta usługa domów (od 3,5 tys. mieszkańców). Kara za jej brak działa dopiero, gdy szkoła jest w pasku budowy: gracza nie karze
  się za coś, czego nie może postawić. Poziom 3 zabudowy jej nie wymaga (`USLUG_POZIOMU`). UCZELNIA to ta sama usługa z zasięgiem 16 minut
  zamiast 8, za cenę trzech szkół.
- NOWA BUDOWLA OSOBNA wchodzi do `BUDOWLE` i `GOSPODARKA.budowle` naraz i dopiero, gdy model leży w `dema/budynki-miasta/tn2/`.
  Strona wczytuje na starcie wszystkie modele z katalogu. Buduj tylko to, co ma rolę w działającej logice.
- Zadowolenie to suma punktów z opisem. Nowy powód dopisz w `punktyDomu`, wtedy pokaże go klik w dom. Pusty dom ocenia się z taką
  szansą na pracę, jaką ma reszta miasta. Bez tego w mieście bez usług nikt się nie wprowadza, choć mieszkania stoją puste.
- Poziom strefy rośnie, gdy pozwoli `wolnoPoziom`: 1 prąd i woda, 2 praca i sklep, 3 straż, policja i szpital w zasięgu, 4 renoma od 70.
  Klasa drogi zostaje sufitem.
- PRZEBUDOWA. Rozebrany budynek zostaje rekordem `plac` z listą budynków swojej grupy przejścia (`nowe`). Ludzie mają dalej dom i pracę,
  a gdy nowy budynek stanie, przechodzą do niego przed wszystkimi innymi. Każda pętla po budynkach musi pomijać `plac`.
  Dom, w którego miejscu nic nie powstaje (droga, zieleń), oddaje ludzi do dowolnego nowego budynku strefy. Rezydencja przechodzi na
  pierwszy pusty nowy dom swojej grupy (`nowaRezydencja`), jeśli nie jest za duży.
- Krok trwa 1 s i dzieli się na sześć równych części. Budynki zmieniają się tylko w pierwszej. Praca bez granicy ma limit porównań
  (`naKrok`), nie limit czasu, bo czas zepsułby powtarzalność. Koszt mierz z kilku powtórzeń tej samej rozgrywki, biorąc najkrótszy czas
  każdego kroku. Pojedynczy przebieg pokazuje głównie szum komputera. Punkt odniesienia: 1,5 tys. budynków do 1 ms na część,
  4,7 tys. budynków i 20 tys. ludzi do 3 ms, a tuż po zmianie dróg do 6 ms.
- WCZYTANIE ZAPISU liczy dojazdy i całą mapę wartości naraz, w dużym mieście 0,3–0,4 s. Strona woła `przygotujGospodarke(G, miasto, W)` razem
  z resztą wczytywania, inaczej zapłaci za to pierwsza klatka gry. Teren jest w tym najdroższy, więc nowy składnik mapy wartości czyta
  wysokość przez `wysokoscKomorki` (wspólna dla sąsiadów), nie wprost.
- ZMIENIASZ UKŁAD STREF (podział, wymiary, drogi osiedli)? Klucze stref w zapisach użytkownika przestają pasować. `uzgodnijStrefy`
  (`wzrostBudowy.js`) przy wczytaniu przepina stojące budynki do nowych stref po miejscu, z tym samym id, więc ludzie i praca zostają.
  Test na prawdziwym starym zapisie: `tests/dane/miasto-handel-laczony.json`. Po zmianie układu dodaj własny zapis zrobiony starym kodem.
- KOREK: ruch uliczny zmienia `T` łącza i woła `noweCzasy(G)`, niczego innego w `G` nie rusza. Dojazdy odświeżają się po trochu, nikt nie
  traci przez korek pracy, a prąd i woda liczą się dalej po `T0`.
- `pilne` w `GOSPODARKA.budowle` to część załogi obsadzana przed innymi (bank: połowa). Bez tego w mieście bez bezrobotnych stałby pusty.
- Budynek poznaje się po id, a po zmianie klucza strefy po klocku i miejscu, żeby przebudowa drogi obok nie wyrzucała ludzi z domów.

## Linie energetyczne i rury

Zlecenie użytkownika 2026-12-28: „rury - tez trzeba moc budowac / ulice domyslnie maja rury i prad. / ale gdybym chcial wybudowac osiedle dalej od
cytadeli to musze pociagnac i prad i rury”.

- `polaczeniaBudowy.js`: zapis (`stan.polaczenia`), przyciąganie końców, zdania o złej trasie, koszt. `trasaPolaczen.js` (słupy i podpory) prowadzi
  strona budowy. `gospodarkaPrzeplywy.js`: przepływy, wąskie gardła i wszystkie zdania dla gracza.
- Każda ulica niesie prąd i wodę. Połączenie spina OSOBNE części sieci dróg albo źródło z siecią. Bez połączeń nic się nie liczy inaczej niż dotąd.
- Kolejność: część najpierw zaspokaja siebie, nadwyżka płynie dalej, potem oddają magazyny energii, na końcu się ładują. Koniec linii jest w
  osobnej dzielnicy źródłem, więc przy braku gasną budynki najdalej od niego.
- Linia może podpiąć się do linii tego samego rodzaju. Dzieli ją wtedy na odcinki, a wspólny odcinek niesie prąd dla obu. Odnoga bez końca nic nie
  psuje. Widok sieci bierze dane z `siecMediow(G, co)`, najwyżej dwa razy na sekundę.
- Stan do lampek i podpowiedzi: `stanPolaczen(G)`. Awaria to tylko `stan: 'urwane'`. Linia `'zbedne'` też ma `czynna: false`, ale nic się nie
  zepsuło, bo oba końce łączą już ulice. Słupy, podpory i małe przepompownie na trasie to sam obraz, gospodarka ich nie liczy.
- Linia 8 MW, rury 2000 m³ na dobę, równoległe się sumują. Razem kosztują połowę ulicy tej samej długości (test tego pilnuje): droga z mostem daje
  też dojazd, więc drożej nikt by linii nie ciągnął.
- OSIEDLE BEZ DROGI żyje: ludzie przeprowadzają się tam z cytadeli, ale praca, sklepy i usługi muszą być na miejscu. Szansa na pracę liczy się
  osobno w każdej części miasta. Nowe pytanie o całe miasto sprawdź na mieście z osobną dzielnicą (`G.siec.glowna`, `kot[i].c`).
- Sprawdzenie: `node --test tests/cityBuilderPolaczenia.test.mjs`. Próba nad rzeką po 20 minutach: bez połączenia 0 mieszkańców, z linią i rurami
  427 (57 tys. kr), z wiatrakiem i stacją mediów 197 (105 tys. kr). Droga z mostem kosztowałaby 114 tys. kr.

## Energia przez dobę

Decyzja użytkownika 2026-12-28 (przekazana przez sesję główną): „tak, robimy dobę ze zmieniającym się niebem”. Doba trwa 30 minut przy 1×.

- `gospodarkaEnergia.js`: krzywe, magazyn, prognoza. Godzinę podaje strona jako ostatni argument `krokGospodarki`. Bez niej farma daje
  średnią z doby, a zużycie jest szczytowe. Nowy kod, który pyta o moc albo zużycie „teraz”, podaje `G.pora`.
- Szczyt zużycia to liczby z `GOSPODARKA.zuzycie`, krzywe pory dnia nie przekraczają 1. Dzięki temu miasto na samej elektrowni nigdy nie
  potrzebuje więcej prądu niż bez doby. Pilnuje tego test: z dobą i bez niej ci sami ludzie, praca i nastrój.
- Farma słoneczna (`slonce: true`) daje w południe 10,2 MW, w nocy nic, średnio 4,5 MW. Kształt idzie za torem Słońca z `dobaMiasta.js`.
  W nocy nadal jest źródłem, tylko z mocą 0. Inaczej o świcie i zmierzchu zmieniałaby się kolejność odcinania.
- Magazyn energii (`magazyn` we wpisie, stan `b.energia` w kWh, w zapisie): 45 MWh i 6 MW, tyle, żeby jeden magazyn przeprowadzał przez noc
  jedną farmę. Gdy ktoś jest bez prądu, magazyn się nie ładuje, bo budynki na końcu sieci mrugałyby co kilka sekund (jest test).
- Gracz dowiaduje się o nocy, ZANIM zgaśnie światło: `podsumowanie(G).prad.prognoza` (`opis`: „w nocy zabraknie 3,0 MW”), zdanie w `uwagi`
  i `zapowiedzBudowli(…, G)` przy stawianiu. Prognoza bierze dzisiejsze zużycie i nie zgaduje wzrostu miasta.

## Trzy grupy i wartość miejsca

Decyzja użytkownika 2026-12-27: „ludzie, roboty i "szlachta" wartosc miejsca tez potrzebna”, „Tak, robimy”. Grupy ciągną w różne strony:
miasto może być robotnicze, zwykłe albo dworskie. Każde działa i każde ma własną słabość.

- WARTOŚĆ MIEJSCA (`gospodarkaWartosc.js`): 0–100, siatka 52 m w pasie dróg, każdy składnik osobno. Nowy wpływ dopisz w `wplyw` i
  `SKLADNIKI`. Zmiana psuje świeżość komórek tylko w swoim zasięgu. `opisWartosci` daje powody, `nakladkaWartosci` tablicę dla mapy.
  Korek czyta czas łącza `T` wobec pustej drogi `T0`: ruch podnosi `T` i `G.wersjaKorkow`.
- Zwykłemu domowi wartość dodaje tylko WIDOK (woda i wzgórze). Parki, usługi i fabryki ma już w innych punktach.
- ROBOTY (`gospodarkaGrupy.js`) to liczniki na bazę i fabrykę, nie rekordy ludzi. Obsadę zakładu czytaj przez `obsada(b)`, bo `b.pracuje` to
  sami ludzie. Roboty składa i trzyma baza (`baza-robotow`), bez niej ich nie ma. Decyzje użytkownika 2026-12-27: roboty wypychają
  ludzi POWOLI, fabryki składają je za darmo, miasto płaci za bazę, prąd i naprawy. Pusty etat robot bierze od razu, całą załogę zakładu
  wypiera przez 5 miesięcy (`wymiana`), a ostrzeżenie w `uwagi` wychodzi przed odlotami. Tempo to część etatów zakładu, nie stała na miasto.
- PATRYCJUSZE mieszkają tylko w rezydencjach (`b.grupa`), liczą zadowolenie po swojemu i nie pracują. Rezydencja ma naraz mieszkania i
  etaty służby, więc pętla rozpoznaje zakład po `b.p > 0`, a dom po `b.m > 0`, nigdy jedno z braku drugiego.
- Przełącznik „przyjmuj patrycjuszy” (`ustawPatrycjuszy`, domyślnie włączony, decyzja użytkownika). Wyłączony: nowi nie przylatują, obecni
  wyprowadzają się po ok. 3% co 30 s, a pusta rezydencja znów jest zwykłym domem. Nikogo nie wyrzucaj naraz.
- DWA RODZAJE ROBOTÓW (decyzja użytkownika: „Humanoidalne i ciężkie na kołach”) wynikają z miejsca pracy: fabryka daje humanoidalne, magazyn
  i później kopalnia ciężkie (`ciezkie` w `GOSPODARKA.budowle`). Baza jest wspólna. Gracz niczego nie ustawia.
- PRZYWILEJE (`gospodarkaPrzywileje.js`): od 20 patrycjuszy żądanie co 4 miesiące, na zmianę bal, ulga i gala. Brak odpowiedzi to odmowa.
- Rezydencja powstaje tylko tam, gdzie patrycjuszowi będzie dobrze (`ocenaPatrycjusza`), a długo pusta wraca do ludzi. Bez tego puste
  rezydencje zajmowały najlepsze domy na zawsze. Sąsiedzi płacą droższe czynsze, a zwykłych osadników przylatuje mniej.
- `b.wartosc` ma każdy dom, wygładzoną w czasie. Zasięgi parków, kasyn i hałasu są w `OKOLICA` (`rozrywkaLiczby.js`).
- Technik i służba mają pierwszeństwo przy zatrudnianiu (`pilna`). Bez tego odległa baza stoi pusta, dopóki bliżej jest wolna praca.
- Grupa nie zależy od poziomu zabudowy: poziom to wysokość. Nazwy grup są w `NAZWY_GRUP_LUDZI`.

## Podatki

Decyzja użytkownika 2026-12-27: płacą mieszkańcy i obsadzone miejsca pracy, nie budynki. „podatki rozlegle, caly system podatkowy”.

- `podatkiLiczby.js`: wszystkie liczby (`PODATKI`). `podatkiMiasta.js`: stawki, reakcje, kto ile płaci, ulgi, danina, zapis. Nie importuje
  gospodarki, bo gospodarka importuje jego. `podatkiBudzetu.js`: miesiąc, bilans, prognoza, historia, ostrzeżenia, dane panelu.
  Panel: `dema/budowa-miasta/ui/podatki.js` i `podatki.css`. Stan to `G.podatki` i zapisuje się razem z gospodarką.
- Płacą tylko dorośli: pracujący całość, bezrobotny czwartą część. Nie płacą dzieci i starsi, ludzie w cytadeli, zakład bez prądu lub
  wody albo w przebudowie, budowle miejskie i port.
- Stawki 0–20% osobno dla mieszkańców, handlu z biurami i przemysłu, dla firm także na poziomy 1–4. Zwykła to 10% i nie ma żadnych skutków,
  więc nowa kolonia rośnie tak jak bez podatków.
- Mieszkaniec zarabia według WARTOŚCI MIEJSCA domu, nie poziomu (`PODATKI.zarobek`). Liczby są dobrane tak, że płaskie miasto bez
  parków i robotów ma po ok. 26 minutach przychód jak przy dawnym zarobku z poziomu. Pilnuj tego przy zmianie wag wartości miejsca.
- Patrycjusze i roboty to dwie kolejne grupy podatników. Śpią, dopóki nie ma ich w mieście: bez suwaka, wiersza i skutków, a wyniki są
  wtedy takie same jak bez nich (test). Patrycjusz płaci od majątku zależnego od wartości miejsca i mocniej reaguje na stawkę.
- Podatek od robota to kredyty na miesiąc, nie procent. Firma płaci też zwykły podatek od etatów, które robot zajmuje, inaczej wymiana
  ludzi na roboty opróżnia kasę. Stawka ustala, ilu robotów firmy chcą (`czescRobotow`). Bazy i naprawy to osobny wiersz kosztów.
- Patrycjusz kosztuje miasto (`kosztDworu`) więcej, niż płaci, a zwraca się renomą; dworskie miasto ma być najbiedniejsze z trzech. Bal
  idzie prosto z konta (`bale` w historii), a ulga jako przywilej liczy się średnią z miesiąca, jak stawki.
- Miasto reaguje na stawkę ODCZUWANĄ, która dochodzi do ustawionej (`tau`). Nowy skutek licz z `odczute` i `odczuteUlgi`, inaczej
  wyskoczy od razu.
- Przychód to podstawa z końca miesiąca razy ŚREDNIA stawka i ulga miesiąca. Bez średniej opłaca się podbić stawkę na ostatnią sekundę.
- Strefa firm rośnie, gdy odłoży na rozbudowę (`kapital`, pod kluczem strefy). Zmiana drogi obok zmienia klucz, dlatego oszczędności
  przechodzą przez `G.noweKlucze`.
- Prognoza ma się zgadzać z rozgrywką. Po zmianie reakcji porównaj ją z bliźniaczym miastem bez zmiany stawki (jest taki test). Przy
  skrajnych 20% zaniża przychód o ok. jedną piątą.
- Wpływy z rozrywki (`rozrywkaPanel.js`: kasyna, hotele, bilety) to osobne wiersze przychodu, a imprezy idą prosto na konto i mają swoje
  pole w historii. Miasto bez `G.rozrywka` liczy je jako zero.
- Dług: trzy rozliczenia z rzędu poniżej zera to bankructwo. Pierwsze ratuje Terra Nova (konto 150 tys., renoma −25), drugie kończy
  kolonię. Czeka na potwierdzenie użytkownika, tak samo jak trudność. Liczby: `BUDZET.dlug`, `PODATKI.pomocRenoma`.

## Rozrywka

Zlecenie użytkownika 2026-12-27: „parki male srednie duze”, „wesole miasteczko”, „stadion z mozliwoscia organizowania imprez, maly duzy,
ogromny galaktyczny”, „kasyna (…) system rodem z simcity”, „hotele stawiane”, turystyka kosmiczna „na pozniej jak wdrozymy agentow”.

- `rozrywkaLiczby.js`: `MIEJSCA`, `IMPREZY` i siły skutków. `rozrywkaMiasta.js`: stan `G.rozrywka`, krok, punkty domów, zapis.
  `rozrywkaPodroze.js`: wizyty i tłum na drogach. `rozrywkaImprezy.js`, `rozrywkaGoscie.js`. `rozrywkaPanel.js`: wpływy i dane panelu
  (`dema/budowa-miasta/ui/imprezy.js`).
- Szczęście to dalej jedno zadowolenie domu. Rozrywka dokłada klucze `KLUCZE_ROZRYWKI`, każdy ze zdaniem. Nie dodawaj drugiego wskaźnika.
- POTRZEBA zaczyna się od 1 tys. mieszkańców i rośnie z miastem oraz poziomem domu. Zaspokaja ją suma różnych miejsc: najlepszy park
  w zasięgu spaceru, park innej wielkości (część), wesołe miasteczko, niedawne imprezy, kasyno. Drugi taki sam park zmniejsza tylko tłok.
- Brak wypoczynku nikogo nie wypędza (decyzja użytkownika 2026-12-27). Zniechęca chętnych na statek (`mnoznikRozrywki`) i wstrzymuje
  poziomy 3 i 4, więc miasto bez rozrywki staje przy ok. 8 tys., a nie pustoszeje. Rozrywka działa dopiero, gdy park ma przycisk
  (`G.rozrywkaCzynna`), a potrzeba nie przekracza `R.strop`, czyli tego, co da się postawić. Testy włączają wszystko przez `odblokujRozrywke`.
- KASYNA dzielą te same pieniądze, a długi i przestępczość rosną z każdym następnym. Decyzja użytkownika 2026-12-27: „trzy kasyna. Małe
  na rogu, duże miejskie i luksusowe z fontanną”. Małe ma krótki zasięg i najmocniej zadłuża sąsiadów, miejskie bierze całe miasto
  i imprezy, ale potrzebuje policji, luksusowe żyje z przyjezdnych i zarabia dopiero przy wysokiej renomie i luksusowym hotelu obok.
  Przy każdym gracz widzi zysk albo stratę i jeden powód (`powodKasyna`). Nowy hamulec wpływów dopisz tam. Czwarte, „Łodzik” (decyzja
  użytkownika 2026-12-28: „Tak może wrócić.”), jest eleganckie: droższe od małego, mało zadłuża i kusi gości hoteli (`zHotelu`).
- DOBA (decyzja użytkownika 2026-12-28; `rozrywkaDoba.js`, godzina z `G.godzina`): imprezy zaczynają się o 21:00, sport i festyn także
  o 13:00. Parki żyją w dzień, wesołe miasteczko po południu i wieczorem, kasyna wieczorem i nocą. Rytm zmienia tylko wyjazdy i widoczny
  tłum. Pieniądze i zadowolenie liczą się ze średniej doby, bo miesiąc budżetu trwa 2 minuty i bilans skakałby bez powodu.
- IMPREZA ma trzy etapy: zjazd 330 s, wydarzenie 180 s, rozjazd 90 s (`ROZRYWKA.imprezy`), i przez wszystkie zajmuje stadion. Razem
  najwyżej 600 s, bo tyle dzieli termin 13:00 od 21:00. Koszt
  schodzi z konta przy zamówieniu, bilety wpadają po wydarzeniu (`odbierzKase`). Prognoza i wynik liczą się tą samą funkcją `policz`,
  różni je tylko los stały dla numeru imprezy. Nowa przeszkoda to nowy wpis w `czynniki`.
- WIDZOWIE są policzeni raz, przy otwarciu bram, i wtedy powstaje pełna lista ich wyjazdów (`e.wyjazdy`, `wyjazdyWidzow`), co do osoby równa
  wynikowi. Agent rusza według `kiedy`, wraca dopiero, gdy pozwoli `moznaWracac`. Spóźniony agent nie zmienia wyniku. Obraz stadionu
  bierze wszystko ze `stanStadionu` (etap, scena, zapełnienie). Czasy etapów sprawdzaj z agentami: `.tmp/system-rozrywki/agenci-impreza.mjs`.
- NIEUDANA jest tylko impreza PRZERWANA brakiem prądu lub wody (decyzja użytkownika 2026-12-27: „za malo ludzi to tylko tracimy kase”).
  Cena, dojazd, policja, noclegi i renoma zmieniają liczbę widzów, nigdy nie odejmują renomy ani nastroju. Bez prądu impreza stoi
  i czeka `przerwa` s z odliczaniem dla gracza, dopiero potem przepada.
- Liczba miejsc na stadionie jest z modelu, a kolonia jest mała. Dlatego frekwencja (`stanStadionu`) jest wobec oczekiwań imprezy, a nie
  wobec wszystkich krzesełek.
- PATRYCJUSZE mają własną potrzebę, niezależną od wielkości miasta (`ROZRYWKA.patrycjusze`): duży park, luksusowe kasyno, gala, luksusowy
  hotel. Grają tylko w kasynie luksusowym i nie zadłużają się. Roboty nie są mieszkańcami, więc rozrywka ich nie widzi.
- Wpływ miejsc na WARTOŚĆ MIEJSCA stoi w jednej tabeli `OKOLICA` (`rozrywkaLiczby.js`). Stały hałas i kasyno obok zwykły dom odczuwa przez
  punkty rozrywki, a patrycjusz tylko przez wartość miejsca. Nowy taki wpływ dopisz po obu stronach, inaczej policzy się dwa razy.
- GOŚĆ to jedno pojęcie: partia { rodzaj, skad, osob, od, do, kr, gdzie } w `rozrywkaGoscie.js`. Wchodzi tylko przez `przyjmijGosci`.
  Dziś są to załogi statków i ekipy imprez. Turystyka ma dodać rodzaj `turysta` tym samym wywołaniem. Osadnik bez domu nie jest gościem,
  hotel daje mu tylko łóżko.
- STYK Z AGENTAMI to `rozrywkaPodroze.js`: `wizyty` (strumienie osób na miesiąc) i `podroze(G, od, do)` (te same strumienie jako
  wyjazdy: skąd, dokąd, kiedy, powrót, ile osób, po co, pieszo). Agenci biorą wyjazdy stamtąd i nie losują własnych. Wynik dalej liczy
  strumień. Zwrotnie działa tylko czas: korek zwiększa `T` łącza i podbija `G.rozrywka.wersjaCzasow`.
- Miejsce ma tablicę minut `m.t` do każdego budynku, liczoną po dwa miejsca na sekundę. Czytaj ją przez `minutyDo`, bo nowy budynek może
  mieć numer poza tablicą, a `undefined` zamienia renomę w NaN.
- Nowe miejsce: wpis w `MIEJSCA` (sam trafia do `BUDOWLE` i `GOSPODARKA.budowle` z `czeka: true`), a po dodaniu modelu do `tn2/` nazwa
  w `MODELE_GOTOWE`. Parki biorą model z `WPISY_PARKOW` (`parkiBudowy.js`).
- Rozgrywka próbna, ok. 80 minut gry: bez rozrywki miasto staje przy 7–8 tys., z samymi parkami przy ok. 12 tys., z pełną rozrywką rośnie
  dalej i zarabia dwa razy więcej. Same kasyna dają zadowolenie ok. 50, a ich zysk topnieje z każdym następnym. Pilnuje tego
  test `DLUGI` w `tests/cityBuilderRozrywka.test.mjs`.

## Bank i pożyczki

Słowa użytkownika z 2026-12-10: „przychod koszta roznica i pozyczki (jesli wybudowany bedzie bank)”.

- `bankMiasta.js`: liczby (`BANK`), ocena, oferty, raty. `bankPanel.js`: dane panelu, wzięcie, spłata. Panel: `ui/bank.js` i `bank.css`.
  Stan to `G.podatki.bank`.
- Nową pożyczkę daje tylko bank z prądem, wodą i połową załogi. Zburzony albo ciemny bank: raty idą dalej, spłata przed czasem działa.
- Ocena kolonii to część renomy i historia spłat. Ustala oprocentowanie, dostępne oferty i limit długu, a limit zależy też od wpływów.
- Bankructwo ma JEDNĄ ścieżkę: rata schodzi z konta, resztę robi zwykły dług. Pomoc Terra Novy rozkłada pożyczki na dwa razy dłużej,
  ale ich nie umarza. Nie dodawaj osobnych kar za zaległą ratę.
- Równowaga (`.tmp/podatki-miasta/bank-gra.mjs`, 40 minut): pożyczka przyspiesza dzielnicę o ok. 7 minut i daje na koniec więcej ludzi
  i zysku, ale mniej gotówki niż gra bez banku. Pożyczka, która leży, tylko kosztuje. Branie co się da kończy się pomocą i długiem.

## Czego nie ma

- Agentów na drogach. Ruch ma brać ludzi z `G.L` i jeździć po łączach `G.siec`, wtedy zator to większy czas łącza `T`.
- Towarów, śmieci, zdarzeń (pożar, przestępstwo) i obsady jako warunku działania usług. Usługa działa, gdy ma prąd i wodę.

## Sprawdzenie

`node --test tests/cityBuilderGospodarka.test.mjs tests/cityBuilderEnergia.test.mjs tests/cityBuilderLoty.test.mjs tests/cityBuilderPolaczenia.test.mjs tests/cityBuilderPodatki.test.mjs tests/cityBuilderBudzet.test.mjs tests/cityBuilderBank.test.mjs`. Liczby ruszaj razem z rozgrywką próbną: miasto z pracą, sklepami, elektrownią
i usługami ma dojść do 5 tys. mieszkańców w ok. 25 minut gry, bez elektrowni stanąć przy ok. 1,5 tys., bez fabryk przy ok. 1 tys.

Trzy miasta na jednym planie: `node .tmp/builder-gospodarka/miasta.mjs robotnicze | zwykle | dworskie [awaria] [odmowa]`. Porównuj tylko
na tym samym planie ulic. Zatwierdzony podział sił i wynik po 35 minutach: robotnicze ma najwięcej pieniędzy i najniższe zadowolenie
(6,4 tys. ludzi, +77 tys. kr, 66), zwykłe najwięcej ludzi (7,0 tys., +68 tys. kr, 85), dworskie najwyższą renomę, ale mniej ludzi i pieniędzy
(6,1 tys. i 165 patrycjuszy, +40 tys. kr, renoma 94).
