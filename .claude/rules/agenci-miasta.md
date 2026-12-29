---
paths:
  - "src/game/cityBuilder/agenci*.js"
  - "src/game/cityBuilder/zegarMiasta.js"
  - "dema/agenci-miasta/**"
  - "dema/agenci-miasta.html"
  - "dema/budowa-miasta/ruchUlic3D.js"
  - "dema/budowa-miasta/piesi*.js"
  - "tests/cityBuilderAgenci.test.mjs"
  - "tests/cityBuilderKola.test.mjs"
  - "tests/cityBuilderZegar.test.mjs"
  - "tests/ruchUlic3D.test.mjs"
  - "tests/piesi3D.test.mjs"
---
# Agenci miasta: ludzie, roboty, auta, służby i loty

> Reguła obszaru. Projekt, liczby i pułapki: `docs/PLAN-agenci-miasta.md`. Zasady przekrojowe i indeks: `AGENTS.md`.

- Każdy pracujący jeździ do swojej pracy z gospodarki. Jedno auto to kilka osób z jednego domu (`razem`, `autobus` w `agenciLiczby.js`).
- Do gospodarki wraca tylko czas łącza `T` (najwyżej `AGENCI.czasy.maks` × `T0`, 1 wyłącza karę) przez `noweCzasy(G)`. Korek nikogo nie zwalnia i niczego nie zamyka.
  Dwa pola są tylko do odczytu, skutki ustala gospodarka: `G.dostawy` (zapas sklepów i lista pustych, `wersja` po zmianie) i `G.sluzby` (minuty od zgłoszenia do przyjazdu).
- Podróż ma jeden kształt dla pracy, zakupów, rozrywki, robotów, patrycjuszy, służb, dostaw i turystów. Nowy powód jazdy to nowe podróże w `noweWyjazdy`, nie nowy rodzaj
  auta. Podróżny nie musi mieć domu: robot ma bazę, a gość hotel.
- KTO CZYM (decyzje użytkownika z 27 i 28.12): ludzie jeżdżą i chodzą; latają patrycjusze, policja, karetki, kurierzy i goście luksusowych hoteli.
- ROBOTY CHODZĄCE („roboty wszystkie, zeby byly rozne rodzaje”): numery modeli 15–18 (`ROBOTY`), o rodzaju decyduje praca (`agenciRoboty.js`), nigdy los. Chodzący nie wsiada
  do auta, a przy pracy stoi obok wjazdu, nie w nim (`wObieStrony`).
- CIĘŻKIE TO MECHY („zaSTAPIC JE CIĘZKIMI MECHAMI”), które pracują na miejscu, a towar wiozą ciężarówki. Ładowacz (palety) i Przemysłowy (kadzie) pracują na placach fabryk i magazynu
  (`agenciPlac.js`): przenoszą ładunki z końca na koniec i z powrotem, więc nic nie znika. Dźwigowy i Budowlany czekają na nowe kadłuby; w próbach włącza je `utworzAgentow({ mechy: true })`.
  Ulicą zmieści się tylko Ładowacz. Kolejność dalszych prac: plan, rozdział 2.
- DŁUGI WÓZ (ciężarówka, autobus) jedzie tylko tam, gdzie zmieści się za bramą (`miesciSie` w `agenciMiasta.js`, wolny plac `glab` z `wjazdyFabryk.js`). Przed małą fabryką
  ciężarówka staje przy krawężniku (`dobierzWoz`, `podBrama`): najwyżej jedna, z bramą po prawej, na prostej i tak, żeby odjechać bez zawracania. Gdzie się nie da, jedzie dostawczy. Nowa budowla z płotem musi mieć wpis w `wjazdyFabryk.js`; czego tam nie ma, to przyjmuje każdy wóz.
- MIEJSCA MECHÓW: prostokąty z `agenciPlaceLiczby.js` i trasy `AGENCI.plac.trasy` są zmierzone na modelach. Po zmianie modelu fabryki, magazynu, portu albo cytadeli i po dodaniu wariantu
  fabryki puść test: czyta bryły z pliku i pokaże, które miejsce przestało pasować. Plac leży na podłodze budynku, więc strona podaje `podloga` (`podlogaBudynku.js` i `podnies` partii: fabryki stoją 5 cm wyżej), a nie teren.
- BUDOWA DOMU Z KONTENEREM (`agenciBudowa.js`, próba na jednym domu, prowadzi ją sesja druku): wóz wjeżdża na chodnik pod stojącego mecha, po torze zależnym tylko od drogi (`bokToru`), i staje
  co do milimetra; po pusty kontener cofa, bo szoferka się pod nim nie zmieści. Docelowo druk czeka na wóz (`B.woz.zaIle`), nie odwrotnie. Obok maszyn nic nie jedzie: `zamknijPas` zamyka skrajny pas na długości stanowiska, także bez zamówienia wozu (`zajmijSkraj` tylko odsuwa auta).
  Po zmianie dróg zamknięcie przepada, więc woła się je z nowym miejscem. Stanowisko
  czytaj z `B.miejsce`: po zmianie dróg liczy się na nowych pasach.
- `id` w `ROBOTY` to NAZWA MODELU w zestawie, po niej szuka go strona; czego nie ma w zestawie, tego nie rysuje.
- SŁUŻBY STAJĄ NA WIDOKU (`agenciPostoj.js`): na drodze osiedla przed budynkiem, a gdy się tam nie mieszczą, przy krawężniku po jego stronie. Kto stoi, tego nie ma na pasie.
  Nie zastawiają podjazdu (`zastawia`), a załoga stoi od krawężnika, bo lewą stroną wóz omijają auta. Ten sam postój ma ciężarówka przed małą fabryką (`staje` zamiast `sygnal`).
- POŻAR liczy `pozaryMiasta.js`, ruch niczego w nim nie zmienia poza trzema meldunkami: `wozWyjechal`, `wozNaMiejscu` (dopiero z wodą), `wozOdjechal` (także gdy wóz utknie).
  Obraz wody bierze `agenci.gasza`, wylot lufy jest z modelu wozu (`postoj.dysza`, pilnuje test), a obraca ją obraz (`celujDzialko`). Wóz wracający pusty bierze następne wezwanie z drogi
  (`skieruj` w `agenciJazda.js`), bez tego jedna remiza nie nadąża.
- NA JEZDNI: pieszy przechodzi namalowanymi pasami i czeka przy krawężniku, a skrzyżowanie nie daje przejazdu przez zajęte pasy (`A.naPasach`, dwa numery na łuk).
  Nowe miejsce, w którym auto albo pieszy czeka, sprawdź na blokadę wzajemną: `node scripts/agenci-miasta-piesi.mjs srednie` liczy auta w ludziach i najdłuższe czekanie.
- PRZESIADKI (`agenciStacje.js`): spacer, przejazd, spacer. Nowy rodzaj przejazdu (autobus, kolej) to wiersz w `AGENCI.przejazdy` i odpowiedź gospodarki, kto z niego korzysta
  (jak `lotDoPracy`), nie nowy kod. Próbny rodzaj i wybór ludzi podasz w `utworzAgentow({ przejazdy, przesiadka })`.
- CYTADELA: w młodym mieście prawie wszystko jedzie przez jej port, a piesi przechodzą z bramy do bramy (`T.ukryte`). Zmiany jazdy sprawdzaj też na mieście „gwiazda” z testu.
- TŁOK: kto w kimś idzie albo stoi, tego `rozsun` (`agenciPiesi.js`) odsuwa na szerokość ramion, ale tylko w buforze. Auta, pasy i bramy liczą z trasy. Kto czeka na pasy, ma kurs przez ulicę.
- PIESZY to jedna osoba. O spacerze decyduje prawdziwa droga (`dojdzie` w `agenciMiasta.js`), znana zanim grupa rozejdzie się na pojedynczych pieszych. Skrócenie progu
  zamienia pieszych w auta i potrafi zatkać całe miasto.
- Moduły: sieć pasów, trasy, jazda, koła, osiedla, piesi, loty, podróże, służby, postój, dostawy, stacje, roboty, plac, miejsca mechów, budowa, liczby, bufor, opis. `agenciMiasta.js` to jedyne wejście dla kroku. Strona czyta tylko
  `agenciBufor.js` i `agenciOpis.js`; nowe pole agenta dla obrazu dopisz w buforze, nie w podróży.
- NA SYGNALE: wóz jedzie korytarzem między lewym pasem a resztą, a auta z `bokiT` robią miejsce. Trasę bierze po pustych ulicach (`drzewoPuste`). Korytarz jest jeden: przejazd dostaje wóz
  z przodu (`wozI`), inaczej dwa czekają na siebie i stoi całe skrzyżowanie. Podejrzany korek sprawdzisz po ruchu o 4:00 (`scripts/agenci-miasta-miasta.mjs --sprawdz`).
- KOŁA (`agenciKola.js`; użytkownik 28.12: „mozna zaprogramowac fizyczne skrecanie, tak jak sa osi,kola?”): jazda podaje punkt na torze (`celAuta`, `celNaTorze`), a auto dojeżdża tam na kołach, od poprzedniej pozy
  z bufora. Kto stoi, ten się nie obraca. Nowy ruch w bok przesuwa TOR, nigdy gotową pozę. `pozaAuta` i `pozaNaTorze` są dla logiki i dla wozu z kontenerem na stanowisku. Po zmianie:
  `node --test tests/cityBuilderKola.test.mjs`.
- SKRĘT DO BRAMY zaczyna się zawsze w tym samym miejscu. Kto musi przepuścić ruch z naprzeciwka, hamuje zawczasu (`mozeSkrecic` w `agenciJazda.js`): z miejsca 3 m dalej trafiłby w słupek.
- BRAMA OSIEDLA przepuszcza 15–20 aut na minutę. Układ osiedli z jedną bramą na kilkaset miejsc pracy zatyka miasto, choćby ulice były puste.
- ZEGAR (`zegarMiasta.js`): jedna godzina 0–24 dla nieba, prądu, rozrywki i ruchu, doba 30 minut przy 1×. Czas podróży idzie z `gosp.czas` (`utworzAgentow({ czas: gosp.czas })`),
  inaczej widzowie nie wyjadą na imprezę. Kto przewija gospodarkę, przewija też zegar i agentów (`hak.przewin`).
- OBRAZ na stronie budowy: `ruchUlic3D.js` miesza dwa ostatnie stany bufora, więc jest o jeden krok (0,1 s) za logiką. Wysokość z `NaN` bierze
  z gruntu miasta, na moście i w tunelu daje ją bufor. Robota rysuje model `B.rodzaj[i]`, a gdy go jeszcze nie ma, `B.model[i]` (15); `B.ladunek[i]` mówi, czy mech coś niesie,
  a `B.pracaOd[i]` i `B.pracaDo[i]` od kiedy do kiedy bierze (6) albo stawia (5). Ładunek na ziemi to osobne miejsce z numerem mecha, zawsze dalsze niż jego.
- Kolejność `POJAZDY` to numery modeli z manifestu pojazdów (0–13), potem roboty (14–21), ładunki (22 paleta, 23 kadź, 24 kontener) i wygląd wozu (25 kontenerowiec, jeździ jako 6). Nowy model dopisuj na końcu, przed ludźmi (od 32).
- Po zmianie jazdy: `node --test tests/cityBuilderAgenci.test.mjs` i podgląd `dema/agenci-miasta.html` (cztery miasta). O 4 rano jeżdżą dostawy i roboty,
  od 30 do 60 aut. Gdy jest ich sto i większość wraca do domu, coś się zatkało. Po zmianie układu osiedli zapisz miasta próbne od nowa:
  `node scripts/agenci-miasta-miasta.mjs` (pokazuje też najgorszą bramę i ruch o 4:00).

## Piesi w obrazie (`piesi3D.js`)

- Modele od `MODEL_LUDZI` rysują trzy siatki na cały tłum (pełna postać od 46 px wzrostu, uproszczona od 16, figurka od 1,5) i czwarta na cienie.
  Wierzchołek sam wybiera postać, klatkę i trójkąt z bufora, więc liczba rysunków nie zależy od tego, kto idzie. Miejsce na chodniku dają agenci
  (`pieszoBok`), obraz niczego nie przesuwa.
- KROK IDZIE Z DROGI, nie z czasu: klatki chodu w pliku mają nierówne tempo, więc `tempoKroku` mierzy, o ile cofa się noga podporowa, i z tego
  układa zegar kroku. Równe odtwarzanie ślizga stopę o 5–13 cm. Nowa postać w pliku dostaje swoje tempo sama.
- WYGLĄD (`wygladOsoby`) zależy tylko od ziarna, grupy i celu: ten sam człowiek co dzień wygląda tak samo, dzieci nie idą do pracy. Ubrania mają
  być jaśniejsze, niż podpowiada zdjęcie: ciemne giną w cieniu budynków i nocą. Poniżej 70 px wzrostu człowiek jaśnieje jeszcze trochę (`DAL`).
- STANIE (`CZYNNOSC.stoi`): człowiek zostaje w klatce kroku, w której się zatrzymał, i w 1/3 sekundy przechodzi w spokojną postawę. Składa ją
  `spokojneStanie` przy wczytaniu, bo klatki stania z pliku to gesty rozmowy (dostaje je tylko `pracuje`). Gdy bufor zmieni mu kurs, obraca się w miejscu, w czasie; idący skręca na przebytej drodze.
- CIEŃ OD SŁOŃCA na ziemi waży się tym, ile Słońca dochodzi (`output` białego materiału), od progu 0,42: niżej jest samo światło nieba. Na końcu zeruje `diffuseColor`, inaczej świeci barwą lamp i ognia
  (reguła `pojazdy-miasta`, „CIEŃ MA ZOSTAĆ CZARNY”).
- KLIK: człowiek trafiony wprost (3 px), potem auto, człowiek w pobliżu, budynek. Kogoś za budynkiem pod kursorem klik nie łapie.
- Po zmianie: `node --test tests/piesi3D.test.mjs`.
