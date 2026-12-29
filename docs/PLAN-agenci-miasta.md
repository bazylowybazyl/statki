# Agenci miasta: ludzie, auta i piesi w city builderze

Stan na 2026-12-28: projekt przyjęty, próba działa w całości: drogi osiedli, trzy grupy, służby na sygnale, dostawy, loty i dojazd do pracy powietrzną taksówką.
Na stronie budowy jeżdżą już auta, chodzą piesi, a straż gasi prawdziwe pożary wodą z wozów. Roboty czekają na modele.

- Kod: `src/game/cityBuilder/agenci*.js` (czysty JS, bez three i DOM, bez losowania z gry).
- Podgląd z góry: `dema/agenci-miasta.html` (cztery miasta próbne, klik w auto, pieszego, budynek i drogę).
- Testy: `node --test tests/cityBuilderAgenci.test.mjs` (69 testów, jeden z pomiarem czasu), zegar: `tests/cityBuilderZegar.test.mjs`.
- Nagranie i obrazy: `.tmp/agenci-miasta/podglad/` (`agenci-miasta.mp4` pierwsza próba, `agenci-miasta-sluzby.mp4` karetka, loty i nocne dostawy).

## 1. W skrócie

1. **Każdy pracujący naprawdę jeździ albo chodzi do swojej pracy.** Gospodarka zna jego dom i zakład, agenci dokładają porę i drogę.
   Nie ma losowych aut „dla ruchu”.
2. **Korek bierze się z jazdy.** Auta trzymają odstęp, czekają na światłach, zmieniają pas i nie wjeżdżają na skrzyżowanie, za którym
   nie ma miejsca.
3. **Do gospodarki wraca jedna rzecz: czas przejazdu ulicy.** Z niego gospodarka sama liczy dojazdy, zadowolenie, zasięg straży, policji
   i szpitala oraz liczbę gości na imprezie.
4. **Jeden korek nie kładzie miasta.** Nikt nie traci przez niego pracy, wydłużenie ma sufit, a kto stoi za długo, wybiera inną drogę
   i na końcu zjeżdża do garażu.
5. **Auto rusza spod bloku.** Jedzie drogą osiedlową do ulicy, ulicami i drogą osiedlową pod drugi budynek. Pieszy wychodzi z drzwi
   i idzie ścieżką oraz chodnikiem, a jezdnię przechodzi pasami. Auta go przepuszczają.
6. **Są trzy grupy.** Ludzie jeżdżą i chodzą, roboty czterech rodzajów chodzą chodnikami także nocą, patrycjusze latają nad ulicami.
7. **Miasto działa dzięki ruchowi.** Ciężarówki uzupełniają zapas sklepów, a czas dojazdu karetki, straży i policji jest prawdziwy.
8. **Jest tanio.** W mieście na 20 tys. ludzi krok kosztuje średnio 0,6 ms razem z przygotowaniem obrazu, a kroków jest dziesięć na sekundę.
   Zmieści się w klatce gry bez osobnego wątku.

## 2. Kto jest agentem

Zasada: podróż jest **prawdziwa**, gdy coś w mieście na nią czeka (człowiek w pracy, towar w sklepie, straż przy pożarze). Reszta to
**obraz**: ma pokazać stan, który miasto i tak policzyło.

| Kto | Skąd i dokąd | Rodzaj | Co zmienia | Kiedy |
|---|---|---|---|---|
| Mieszkaniec do pracy i z powrotem | dom, zakład | prawdziwa | zajmuje drogę, więc wydłuża dojazd innym | jest w próbie |
| Mieszkaniec do sklepu | dom, jeden z 6 najbliższych sklepów | obraz, ale zajmuje drogę | jak wyżej | jest w próbie |
| Mieszkaniec po rozrywkę | dom, park, kasyno, stadion | obraz wizyt, które liczy rozrywka | jak wyżej, a dłuższy czas zmniejsza liczbę wizyt | jest w próbie |
| Robot chodzący, cztery rodzaje | zależnie od pracy (tabela niżej) | obraz liczby sprawnych robotów | nic, idzie chodnikiem | jest w próbie |
| Ciężarówka między halami i na budowę | baza, fabryka, magazyn, plac budowy, w młodym mieście cytadela | obraz | zajmuje drogę | jest w próbie |
| Ciężki mech | plac fabryki, magazynu, portu, budowa | obraz | nic, nie wychodzi z placu | Ładowacz i Przemysłowy pracują, czekają na modele w zestawie; Dźwigowy i Budowlany dostają nowe kadłuby |
| Patrycjusz | rezydencja, inna rezydencja, luksusowe miejsca, cytadela | obraz, a wizyty w kasynie i na gali liczy rozrywka | nic, omija korki | jest w próbie |
| Dostawa | fabryka albo magazyn (bez nich port cytadeli), sklep | prawdziwa | uzupełnia zapas sklepu | jest w próbie |
| Straż | remiza, płonący budynek | prawdziwa | ogień słabnie dopiero od wody z wozu | jest w próbie |
| Karetka, radiowóz | stacja, miejsce zgłoszenia | prawdziwa | mierzy czas od zgłoszenia do przyjazdu | jest w próbie |
| Gość i turysta | port, hotel, atrakcja | prawdziwa | wydaje pieniądze tam, dokąd dojedzie | po turystyce |
| Karetka lotnicza | szpital, dom dalej niż 1,5 km | prawdziwa | jak karetka na drodze, tylko prosto i dwa razy szybciej | jest w próbie |
| Patrol, kurier, gość luksusowego hotelu | dach, dach | obraz | nic, omija korki | jest w próbie |
| Mieszkaniec lotem do pracy | dom, stacja aut latających, druga stacja, zakład | prawdziwa | ubywa go z ulicy, dojeżdża szybciej | jest w próbie |

**Jedno auto, kilka osób.** Mieszkańcy z jednego domu do tego samego zakładu jadą razem. W aucie siedzą dwie osoby i jeszcze jedna na każde 1250
mieszkańców miasta, najwyżej osiem, a do parku i kasyna przynajmniej cztery. Od 8 tys. grupa od 9 osób jedzie autobusem zakładowym, a do małej fabryki busikami po najwyżej 14. Doba jest 48 razy krótsza od prawdziwej, więc bez łączenia
ludzi przez każdą ulicę przejeżdżałoby w minucie 48 razy więcej aut niż naprawdę. Nikt nie znika z rachunku, a klik w auto pokazuje, kto w nim siedzi.
Pieszy to zawsze jedna osoba.

**Trzy grupy** (decyzja użytkownika 27.12: „ludzie, roboty i szlachta”, roboty „humanoidalne i ciężkie na kołach”, od 28.12 mechy zamiast kół). Każda podróż ma pole `grupa`.
Nie każdy podróżny ma dom: robot ma miejsce pracy, a gość hotel. Służba w rezydencjach to zwykli ludzie, dla których miejsce pracy jest zarazem domem kogoś innego.

**Roboty chodzące** (decyzja użytkownika 28.12: „roboty wszystkie, zeby byly rozne rodzaje”). O rodzaju decyduje praca, a nie los (`agenciRoboty.js`):

| Nr | Rodzaj | Skąd | Dokąd i po co | Naraz w mieście 5 / 20 tys. |
|---|---|---|---|---|
| 15 | Pierścień | baza, budowle miejskie | budynek w okolicy, naprawia na widoku 20–45 s | 13 / 17 |
| 16 | Kapsuła | szpital, przychodnia, szkoła, park, hotel | domy w okolicy, z hotelu sklepy i kasyna | 9 / 10 |
| 17 | Nosiciel | sklep | dom, oddaje zakupy przy drzwiach i wraca | 17 / 22 |
| 18 | Smukły | biuro, sklep, hotel, kasyno | to samo w okolicy | 12 / 27 |

- Jest ich tyle, ile sprawnych robotów mają bazy. Do domów chodzą do 750 m, reszta do 500 m, bo od sklepu albo szpitala do najbliższego domu bywa 600–700 m drogi.
- Model może przyjść później: obraz bierze `B.rodzaj`, gdy ma taki numer, a inaczej `B.model` (15).
- Karta po kliknięciu mówi, co robot robi teraz, na przykład „Robot Nosiciel 96-347. Niesie zakupy do domu”.

**Ciężkie mechy.** Użytkownik 28.12: „ciezkie na kolach zmienic - zaSTAPIC JE CIĘZKIMI MECHAMI.” Wózków na kołach nie ma już nawet w kodzie. Towar, surowiec i materiał na budowy
wiozą zwykłe ciężarówki, a mech pracuje na miejscu. Po obejrzeniu planszy użytkownik nie miał uwag do Ładowacza i Przemysłowego, więc te dwa wchodzą, a Dźwigowy i Budowlany dostają nowe
kadłuby bez ludzkich głów. Wymiary z modeli:

| Nr | Mech | Praca | Długość × szerokość × wysokość | Prędkość pusty / z ładunkiem | Ile jezdni zostaje obok niego na ulicy |
|---|---|---|---|---|---|
| 14 | Ładowacz | palety na placach fabryk i magazynu, później rozładunek ciężarówek | 4,8 × 3,9 × 4,6 m | 2,4 / 2,0 m/s | 3,3 m |
| 19 | Przemysłowy | kadzie przed halą huty, odlewni i kombinatu | 5,4 × 5,2 × 6,6 m | 2,3 / 1,8 m/s | 2,0 m |
| 20 | Dźwigowy | kontenery w magazynie, porcie i bramach cytadeli | 8,9 × 5,9 × 6,3 m | 2,5 / 2,0 m/s | 1,3 m |
| 21 | Budowlany | plac budowy | 8,5 × 5,7 × 5,6 m | 2,2 / 1,7 m/s | 1,5 m |

Ulica ma 7,5 m jezdni w jedną stronę, dojazd 3,5 m, a autobus jest szeroki na 3 m. Z tego wynika:

- **Ulicą chodzi tylko Ładowacz.** Zajmuje jeden pas, a drugim przejedzie nawet autobus. Idzie poza szczytem i do 300 m, czyli przez dwie minuty. Na dojazd, pod wiadukt
  i do tunelu (4,2 m wysokości) nie wchodzi.
- **Trzy większe nie wychodzą z miejsca pracy** i ładują się tam, gdzie stoją. Na zwykłej ulicy nie minęłaby ich żadna ciężarówka.
- **Ładowacz i Przemysłowy mają pracę** (`utworzPrace` w `agenciPlac.js`). Każda fabryka Terra Novy i magazyn mają w modelu ogrodzony plac, a na nim puste miejsce
  (`agenciPlaceLiczby.js`, 24 miejsca w 15 modelach). Mech przenosi 2–4 palety albo 1–2 kadzie z jednego końca na drugi, odpoczywa pół minuty i przenosi z powrotem. Nic więc nie
  pojawia się znikąd i nie znika. Pełny cykl trwa od 2 do 7 minut gry.
- **Jeden ruch:** podchodzi, podnosi (7 s), odchodzi tyłem, obraca się w miejscu, idzie, stawia (7 s), odchodzi tyłem. W buforze ma czynności 6 (bierze) i 5 (stawia), a `B.pracaOd`
  i `B.pracaDo` mówią, od kiedy do kiedy. Ładunek na ziemi to osobne miejsce w buforze (22 paleta, 23 kadź) z numerem mecha. W połowie ruchu znika z ziemi, a w rękach rysuje go model mecha.
- **Ilu ich jest:** tyle, ile robotów gospodarka postawiła w zakładzie, najwyżej tyle, ile ma on miejsc. W średnim mieście 40, w dużym 92. Gdy zakład nie ma prądu albo się pali, mech kończy
  turę i czeka, bo ma akumulator. Znika razem z budynkiem.
- **Dźwigowy ma już trasy** (`AGENCI.plac.trasy`): cztery w magazynie, dwie w porcie i po jednej z obu stron każdej bramy cytadeli, dopóki droga w niej jest wąska. Mija wszystko
  o co najmniej 0,4 m, czego pilnuje test na prawdziwych modelach. Przód i tył ma takie same, więc nie zawraca: w jedną stronę niesie kontener, a wraca tyłem i wtedy `droga`
  w buforze maleje. W próbach włącza go `utworzAgentow({ mechy: true })`.
- **Rozładunek ciężarówki przez Ładowacza** to następny krok. Ciężarówka stanie tak jak wóz straży (`agenciPostoj.js`), a mech w 3–4 kursach weźmie z niej skrzynie. Potrzebuje koła 6 m,
  więc zmieści się na placu, na drodze strefy przemysłowej (8 m) i przy ulicy z chodnikiem 5,5 m. W osiedlu (droga 5,5 m) rozładowuje kierowca. Model ciężarówki musi mieć otwierane drzwi z tyłu.
- **Bramy fabryk.** Podjazd trafia we wjazd w płocie (`wjazdyFabryk.js`, sesja osiedli). Za bramą huty i kombinatu jest 12–43 m placu, a zakładu, warsztatów i odlewni tylko 5–9 m, więc
  ciężarówka (10 m) i autobus (12 m) wjeżdżają tylko do tych pierwszych. Przed małą fabryką ciężarówka staje przy krawężniku (decyzja sesji głównej z 28.12): 13–14 m przed bramą, 2 m od osi
  drogi, z bramą po prawej, najwyżej jedna naraz, na 50 s i ze światłami awaryjnymi. Towar z małej fabryki też odbiera wóz z drugiego końca, więc żaden nie pojawia się na ulicy znikąd. Do tego trzeba
  32 m prostej drogi bez bocznych wylotów i wyjazdu bez zawracania. Ma to 47 z 97 małych fabryk w małym mieście, 28 z 86 w średnim i 81 ze 146 w dużym, a do reszty jedzie dostawczy.
- **Budowlany** stoi na działce od strony ulicy, gdy dom się drukuje. Między gotowe budynki (odstęp 4,4 m) się nie zmieści.
- **Budowa domu z kontenerem** (`agenciBudowa.js`, próba na jednym domu, zatwierdzona przez użytkownika 28.12, prowadzi ją sesja druku). Dźwigowy stoi rozstawiony na chodniku, a wóz wjeżdża pod
  niego i oddaje kontener. Potem odjeżdża 28 m chodnikiem do przodu i czeka. Po pusty podjeżdża tyłem, bo mech unosi kontener tylko o 1,25 m i szoferka się pod nim nie zmieści. Między stopami
  mecha (3,5 m) wóz ma po 0,3 m zapasu, a pod mechem staje zawsze co do milimetra w tym samym miejscu. Tor omija latarnie, a mech czeka do 11,5 m od kontenera, z przodu albo z tyłu, zależnie
  od tego, gdzie nie stoi latarnia. Takie miejsce ma prawie każdy dom przy ulicy z szerokim chodnikiem (89 z 91 w średnim mieście). Na czas budowy skrajny pas jest zamknięty
  (`zamknijPas`, prośba sesji głównej po próbie z 28.12): auta zjeżdżają na sąsiedni do 110 m wcześniej, obok maszyn jadą 30 km/h, a kto miał bramę za nimi, jedzie naokoło. Przy aucie co 2,4 s
  przejazd wydłuża się o kilka sekund i nie robi się korek. Tylko wozy na sygnale mogą tamtędy przejechać środkiem jezdni. Piesi czekają przed mechem, a wozowi schodzą z drogi. Docelowo druk poczeka na wóz, bo z cytadeli jedzie się od pół minuty do 3 minut; w próbie wóz jest czystą funkcją czasu.
  Tempo wybierze użytkownik po obejrzeniu próby. Pierwszych mieszkańców może potem przywieźć autobus pod drzwi.
- **Dźwigowy będzie w dwóch wersjach.** Zwykły na jeden kontener ma dzisiejsze wymiary i trasy, a z nowych ruchów: podnosi i odstawia z ziemi (8 s), chodzi bokiem, rozstawia nogi nad wozem i
  obraca się w miejscu. Ulepszony niesie dwa kontenery obok siebie: 8,9 × 9,2 × 7,0 m, na razie tylko bryła. Sesja modeli sprawdziła go na dzisiejszych trasach
  (`node .tmp/roboty/szeroki-na-placu.mjs 8.9 9.2 7.0`). Magazyn: trasa 4 pasuje, trasa 3 po przesunięciu o 0,2 m na zachód, trasa 1 o 0,8 m na wschód, trasa 2 nie. Port kolonistów: obie za
  wąskie. Bramy cytadeli: trasa 0,7 m dalej od drogi.
- **Numery modeli** uzgodnione z sesją modeli: 24 kontener, 25 kontenerowiec (wóz z niską ramą, jeździ jak zwykła ciężarówka), 26 i 27 rozkładany kontener, 28 szeroki Dźwigowy. Numery ruchów
  Dźwigowego są przy `CZYNNOSC` w `agenciBufor.js`. Gdy zacznie się obracać w miejscu, ma to robić wolniej od Ładowacza: 0,42 rad/s pusty i 0,34 z kontenerem.
- **Kolejność:** palety i kadzie (gotowe), kontenery na placach (trasy i nowy Dźwigowy gotowe, kontener ma jeszcze leżeć na ziemi jak paleta), rozładunek ciężarówek przez Ładowacza (stają już
  przed małymi fabrykami), zawracanie wozów na trzy zamiast obrotu w miejscu, budowy, na końcu przejścia Ładowacza ulicą.

## 3. Plan dnia i natężenie

**Doba trwa 30 minut przy prędkości 1×** (`AGENCI.doba`), razem z niebem, prądem i rozrywką. Godzinę prowadzi jeden zegar miasta (`zegarMiasta.js`). Musi być długa, bo auto jedzie przez miasto 2–3 minuty zegarowe. Przy dobie
krótszej niż ok. 20 minut ludzie spędzaliby w autach pół dnia. Miesiąc budżetu (2 minuty) zostaje osobnym zegarem.

- Wyjazdy do pracy: 4:48–10:05, powroty: 14:24–20:10, najwięcej w środku. Fabryki i służby mają jeszcze zmianę popołudniową i nocną.
- Każdy przejazd ma stałą porę i pięć dni pracy na siedem, więc jutro o tej samej godzinie spotkasz tę samą osobę. Każdy ma wolne kiedy indziej, więc codziennie jedzie ok. 5 z 7.
- Zakupy głównie po pracy, dostawy w nocy i rano, po rozrywkę po południu i wieczorem.
- Ciężarówki między halami i naprawy robotów cztery razy częściej w nocy niż w godzinach szczytu, dlatego nocne ulice nie są puste. Kurierzy i pomocnicy chodzą w dzień. Patrycjusze latają
  od rana do późnego wieczora.
- Pieszo idzie, kto ma do 640 m prawdziwej drogi chodnikami, z narożami i przejściami. Próg jest czuły: przy 450 m chodziłby co piąty pracujący, a aut byłoby prawie dwa razy więcej.
  Piesi wychodzą o godzinę wcześniej niż kierowcy, żeby wracali przed nocą.

Zmierzone na trzech miastach próbnych (jedna doba, prawdziwa gospodarka):

| | 1 tys. | 5 tys. | 20 tys. |
|---|---|---|---|
| Osób w aucie | do 2 | do 6 | do 8, autobus od 9 |
| Podróże w dobie, tam i z powrotem: auta / piesi / loty | 400 / 772 / 0 | 1026 / 2027 / 221 | 2200 / 1831 / 656 |
| Aut naraz w szczycie / średnio | 65 / 26 | 214 / 96 | 601 / 323 |
| Pieszych naraz w szczycie / średnio | 209 / 100 | 514 / 262 | 427 / 243 |
| Robotów naraz najwięcej, w tym mechy na placach | 0 / 0 | 120 / 40 | 205 / 92 |
| Średni przejazd ulicami / bez korka | 78 / 67 s | 114 / 74 s | 210 / 106 s |
| Stoi naraz najwięcej | 3 | 38 | 164 |
| Wszystkich w ruchu między 1:00 a 5:00 | 68 | 96 | 198 |

**Młode miasto wokół cytadeli.** Pierwsze ulice wychodzą z bram cytadeli, więc prawie wszystko jedzie przez jej port. W takim mieście na 2400 osób, gdy nikt nie
chodzi pieszo, stało naraz 286 z 400 aut, a dziś najwyżej 34 z 282. Pomogły trzy rzeczy: auta czekają na wyjazd w środku portu, a nie przed bramą, garaże nie zatrzymują
ulicy, gdy i tak nie mogą wyjechać, i w aucie siedzi o jedną osobę więcej. Do tego piesi przechodzą teraz przez cytadelę z bramy do bramy, więc wielu w ogóle nie wsiada. Pilnuje tego test.

Nocą jeżdżą dostawy i roboty. W dużym mieście do 3:00 wracają jeszcze ludzie z największych biurowców, bo przez trzy bramy wyjeżdża tam 4 tys. osób (rozdział 11).

**Nikogo nie trzeba wybierać ani udawać.** Do 20 tys. mieszkańców jadą wszyscy, także poza kadrem. Rysują się tylko auta w kadrze i to robi już
moduł pojazdów. Strumień statystyczny (liczba aut na godzinę zamiast aut) wejdzie dopiero, gdy miasto przekroczy ok. 130 tys. mieszkańców.
Wtedy dalekie dzielnice przejdą na strumień, a czas przejazdu dalej będzie jedną liczbą na ulicę, więc reszta się nie zmieni.

## 4. Jazda

- **Pasy** (`agenciSiec.js`) powstają z tego samego planu co grunt. Test porównuje je z pasami, które rysuje grunt: różnica 0,00 m.
- **Odstęp**: model IDM z dema autostrady. Auto patrzy na poprzednika także za skrzyżowaniem. Test pilnuje, że nic nie skacze: 0 skoków na
  470 tys. położeń.
- **Skrzyżowanie** rozdaje przejazd torami. Dla każdej pary torów wiadomo, w którym miejscu się przecinają, i następny rusza, gdy poprzedni zdąży je minąć.
  Auto wjeżdża dopiero, gdy za skrzyżowaniem jest dla niego miejsce razem z odstępem. Dlatego korek na jednej ulicy nie zamyka drugiej.
- **Światła** mają aleje i arterie. Zielone dostaje faza, w której naprawdę ruszy najwięcej aut, a waga rośnie z czasem od ostatniego zielonego. Trwa tyle, ile
  potrzebuje najdłuższa kolejka, od 6 do 28 s, więc przejedzie cała kolumna autobusów, a boczna ulica też się doczeka.
- **Brama osiedla** przepuszcza 15–20 aut na minutę w każdą stronę. Auta wyjeżdżają jedno za drugim po tym samym łuku, a gdy w kolejce stoi ich więcej, kierowcy
  na ulicy wpuszczają je na zmianę. Budynek wybiera spośród pięciu najbliższych bram, także przy tej samej ulicy, i patrzy na kolejki. Gdy czeka już czternaście aut, następni zostają w budynku.
- **Na sygnale** (`agenciSluzby.js` i jazda) wóz jedzie korytarzem między lewym pasem a resztą. Auta przed nim odsuwają się o 0,85 m i zwalniają, z bram nikt nie
  wyjeżdża, a na skrzyżowaniu nikt nowy nie dostaje przejazdu w poprzek. Trasę wybiera po pustych ulicach. W porannym korku dużego miasta średnio 15 m/s
  i ani jednego postoju na 24 wozy naraz.
- **Rondo**: pierwszeństwo ma pierścień. **Mosty i tunele** to zwykłe drogi z wysokością, auta pod mostem i na moście się nie widzą.
- **Pas do skrętu**: kto nie może zmienić pasa, prosi o miejsce dopiero przed skrzyżowaniem. Gdy po czterech sekundach dalej stoi na złym
  pasie, jedzie tam, dokąd ten pas prowadzi, i wraca inną ulicą.
- **Trasa** (`agenciTrasy.js`) liczy się od celu: jedno drzewo na ulicę docelową, odświeżane po kilka na krok. Koszt nie zależy od liczby aut.
  Czekanie na skręt liczy się osobno, więc auta same omijają zapchany lewoskręt.
- **Parkowanie**: auto znika w garażu budynku, do którego dojeżdża drogą osiedlową (rozdział 9). Budynek bez takiej drogi ma zjazd prosto
  z ulicy, a duży kilka zjazdów.
- **Wielka budowla** (stadion, duży park) ma wjazdy z każdej ulicy, przy której stoi. Auto bierze ten, do którego jedzie najmniej innych.
- **Piesi** (`agenciPiesi.js`) idą chodnikiem, każdy trochę inaczej na jego szerokość, po rondzie zewnętrznym brzegiem. Wybierają taką stronę ulicy, żeby jak
  najrzadziej przechodzić przez jezdnię, i przechodzą dokładnie po namalowanych pasach (różnica z gruntem 0,00 m). Ich miejsce to wzór od czasu, a czekanie
  tylko przesuwa porę wyjścia.
- **Cytadela.** Auto przejeżdża przez port w 48 s, a pieszy przechodzi z bramy do bramy ok. 200 m. W środku nikogo nie widać. Do pracy w cytadeli też się chodzi.
- **Pieszy i auto.** Przed pasami pieszy staje, dopóki ktoś z przydziałem przez nie jedzie. Na małym skrzyżowaniu auta puszczają go po 2 s, na światłach wchodzi na
  początku swojej fazy, a skręcające auta czekają. Kto dochodzi do czekających, staje za nimi. Poza pasami przechodzi w przerwie między autami. Długi sznur ludzi robi co 10 s przerwę dla aut. Przed bramą
  piesi stają, gdy auto zaraz w nią skręci, a wyjeżdżające czeka, aż przejdą. W całej dobie na 5 tys. mieszkańców pieszy znalazł się pod jadącym autem 10 razy
  na milion położeń. Kosztuje to ruch: przejazd jest dłuższy o 2–10%.
- **Latające** (`agenciLot.js`) nie wchodzą do symulacji pasów. Lecą nad ulicami, tą samą drogą co pieszy, na wysokości 46–73 m. Wschód, północ, zachód
  i południe mają osobne piętra, więc nikt nie leci na czołowe. Karetka lotnicza leci prosto do celu 130 m nad ziemią. Start i lądowanie są na dachu, z przechyłem na zakrętach. Cały lot liczy się przy
  starcie, a miejsce to odczyt z tabeli.

- **Przesiadki** (`agenciStacje.js`): spacer na stację, przejazd, spacer. Rodzaj przejazdu to wiersz w `AGENCI.przejazdy`: lot z płyty na płytę, pojazd na ulicy albo
  kolej pod ziemią. Dziś jest jeden, powietrzna taksówka na cztery osoby. Kto lata, wybiera gospodarka: stacja blisko domu, druga blisko pracy i lot krótszy niż ulica.
  Na stacji jest sześć płyt, na każdej naraz jedno auto. Nikt nie czeka na komplet dłużej niż 20 s, a taksówka zabiera ludzi także w drugą stronę albo wraca pusta.

- **Koła** (`agenciKola.js`). Pasy i odstępy liczą się po torze, a na obrazie auto jedzie za nim jak z kierowcą: kierownica obraca się najwyżej o 63° na sekundę (długi wóz o 54°), koła skręcają do 34°
  (długi do 43°). Autobus, ciężarówka i straż biorą zakręt przodem szerzej, więc tył nie wchodzi na chodnik ulicy. Zmierzone w szczycie, najgorszy krok 0,1 s: skok kąta kół 45° → 6°, zjazd tylnej osi w bok
  91 cm → 0,01 cm. Koszt ok. 0,03 ms na krok w mieście na 20 tys. Przejazd wydłużył się z 210 do 215 s, a najwięcej stojących aut naraz ze 164 do 184 (średnio w dobie 57,7 → 58,6), bo długi wóz
  zmienia pas na 27 m zamiast 16 m, a rogi na drogach osiedli są łagodniejsze. Po poprawce hamowania przed skrętem w lewo do bramy wychodzi 214 s i 160 stojących.

## 5. Skutki i zabezpieczenia

**Co robi korek.** Ruch mierzy czas przejazdu każdej ulicy i co 15 s oddaje go gospodarce jako `T` łącza. Dalej wszystko dzieje się samo:

| Skutek | Kto liczy |
|---|---|
| Dłuższy dojazd psuje zadowolenie domu | gospodarka, punkty domu |
| Straż, policja i szpital mają mniejszy zasięg, więc dom traci ochronę i strefa nie dojdzie do poziomu 3 | gospodarka, zasięg usług |
| Sklep dalej od domu, gorsze zadowolenie | gospodarka |
| Mniej gości w kasynie, gorsza ocena imprezy | rozrywka |
| Niższa wartość miejsca przy zapchanej ulicy | gospodarka, wartość miejsca |

**Czego korek nie robi.** Nikt nie traci pracy ani domu, zakład nie staje, prąd i woda płyną jak zwykle.

**Bezpieczniki** (wszystkie w `agenciLiczby.js`):

- wydłużenie ulicy najwyżej 4×, wygładzone w ok. 40 s, więc chwilowy zator nie zmienia miasta;
- nikt nie wjeżdża na skrzyżowanie bez miejsca za nim;
- czoło kolejki po 55 s szuka innej drogi, po 140 s zjeżdża do garażu, a jego ludzie są na miejscu;
- przed bramą osiedla staje najwyżej kilkanaście aut, reszta czeka w budynku;
- kto spóźnił się do pracy, wraca później, a gdy nie zdąży przed następnym dniem, opuszcza ten dzień. Aut nigdy nie przybywa bez końca.

**Próba: zamknięty most.** Dwa brzegi, dwa mosty, 2 tys. mieszkańców. Po zamknięciu jednego mostu:

| | Dwa mosty | Jeden most |
|---|---|---|
| Średni przejazd ulicami | 158 s | 189 s |
| Średni dojazd w gospodarce | 4,8 min | 5,5 min |
| Zadowolenie | 54 | 53 |
| Bez pracy przez korek | 0 | 0 |

W dużym mieście poranny szczyt wydłuża najgorszą ulicę ok. dwa razy, a średni dojazd z 4,2 do 4,9 minuty.

Po otwarciu mostu korek rozchodzi się w ok. 10 minut gry. W gęstej siatce ulic zamknięcie jednej drogi prawie nic nie zmienia, bo auta mają
objazd. To dobra lekcja dla gracza: jedna droga między dzielnicami to ryzyko.

**Dostawy** (`agenciDostawy.js`). Sklep ma zapas na dwie doby i zamawia, gdy zostaje mu mniej niż na jedną: zwykle w nocy i rano, a prawie pusty o każdej porze.
Towar wozi auto z jednej z najbliższych fabryk, dwie na pięć dostaw z magazynu, a w kolonii bez fabryk auto z portu cytadeli. Ciężarówka, która nie dojechała, nic nie
przywiozła. Gospodarka dostaje `G.dostawy`: zapas każdego sklepu i listę pustych. Pusty sklep nikogo nie zwalnia, ale nie liczy się jako sklep w zasięgu, dopóki
nie odbierze towaru na pół doby. W trzech miastach próbnych średni zapas trzyma się między 52 a 64% i żaden sklep nie jest pusty.

**Straż i prawdziwe pożary** (użytkownik 28.12: „pozary i ogien. / potrzebe zeby dzialal straz pozarna”). Ogień liczy `pozaryMiasta.js`, ruch tylko pyta, dokąd jechać
(`wezwania`), i melduje wozy:

1. Do każdego pożaru jedzie jeden wóz, od najstarszego. Dopiero potem drugi i trzeci do większych.
2. Auta robią miejsce, a wóz staje na drodze osiedla przed płonącym budynkiem albo na chodniku obok ulicy, po jego stronie. Pasy zostają wolne, a piesi obchodzą go łukiem.
   W osiedlu szuka miejsca, w którym nie zastawi niczyjego podjazdu, zwykle ok. 12 m przed podjazdem tego budynku.
3. Troje z załogi wysiada od strony krawężnika, bo drugą stroną wóz omijają auta. Potem z działka na dachu idzie woda i dopiero od tej chwili ogień słabnie.
4. Wóz stoi, aż pożaru nie ma. Załoga wsiada, wóz na drodze osiedla zawraca w miejscu i wraca do remizy.
5. W drodze powrotnej może dostać następne wezwanie, gdy dojedzie szybciej niż wóz z remizy. Tak samo radiowóz, a karetka nie, bo wiezie chorego.

Ile to daje, zmierzone na prawdziwych pożarach z jedną remizą: w mieście na 12 tys. tracony budynek zdarzał się 4,3 raza na dobę, a teraz raz na trzy doby, w mieście na 20 tys.
6,5 raza na dobę, a teraz ani razu przez dwie. Woda leci po 170–240 s zamiast 400–460 s. Panel obiecuje czas z tej samej trasy, którą wóz pojedzie: 10 s + 0,9 × czas pustych ulic + droga osiedla.

Gdy po drodze zniknie ulica, wóz jedzie objazdem, a karta mówi „Droga jest zerwana, jedzie objazdem”. Gdy przejazdu nie ma wcale, gasi sygnał i wraca, a pożar wie, że nikt
do niego nie jedzie. Obraz ognia dostaje z ruchu listę `agenci.gasza`: gdzie stoi wóz, skąd idzie woda (wylot lufy z modelu wozu), dokąd i czy właśnie leci. Lufę obraca za oknem sam obraz (`celujDzialko`). Bez pożarów w mieście (przed pierwszym ostrzeżeniem
albo wyłączonych przez gracza) straż jeździ do losowych zgłoszeń. W podglądzie budynek podpala przycisk w jego karcie.

**Policja i karetka** (`agenciSluzby.js`). Zgłoszeń na 1000 mieszkańców i dobę: policja 0,9, karetka 1,1 (straż bez pożarów 0,35). Jedzie najbliższy wolny wóz ze stacji, która ma
prąd, wodę i załogę, staje tak samo jak straż, a po kilkudziesięciu sekundach wraca. Remiza ma trzy wozy, komisariat cztery, szpital pięć i jedną karetkę
lotniczą. Gdy wszystkie są w terenie, zgłoszenie czeka i to liczy się do czasu dojazdu. Zmierzone średnio od zgłoszenia do przyjazdu:

| | 5 tys. | 20 tys. (po jednej stacji) |
|---|---|---|
| Karetka | 2,8 min | 3,2 min |
| Policja | 1,5 min | 6,5 min, brakuje radiowozów |
| Straż (bez pożarów) | 1,0 min | 2,2 min |

Gospodarka czyta `G.sluzby`: powyżej 5 minut średnio dom traci trochę zadowolenia, a gracz widzi, że brakuje wozów.

## 6. Śledzenie podróży

Klik działa w podglądzie i ma ten sam kształt dla gry:

- **auto i pieszy**: imię i nazwisko, z kim jedzie, skąd, dokąd, po co, ile trwa, ile zostało, spóźnienie przez ruch, trasa na mapie od garażu
  do garażu;
- **budynek**: ilu jego ludzi jest teraz w domu, w drodze i w pracy, oraz linie do miejsc, z których dojeżdżają;
- **droga**: ile razy wolniej jedzie się niż bez korka, przycisk zamknięcia.

Imię wynika z domu, zakładu i numeru auta, więc nie zajmuje pamięci i jest zawsze to samo. „Zostało” bierze obecny ruch. Rano, gdy korek
dopiero rośnie, zwykle zaniża o ok. jedną piątą.

## 7. Koszt i wątek

Najkrótszy czas z powtórzeń tej samej rozgrywki, Node, godziny szczytu:

| | 1 tys. | 5 tys. | 20 tys. |
|---|---|---|---|
| Sam ruch, krok 0,1 s gry: średnio / 99% / najwięcej | 0,03 / 0,29 / 0,38 ms | 0,13 / 0,78 / 1,06 ms | 0,24 / 1,44 / 2,28 ms |
| Razem z buforem do rysowania | 0,07 / 0,40 / 0,41 ms | 0,26 / 1,11 / 1,22 ms | 0,55 / 1,89 / 1,95 ms |
| Nowa sieć pasów po zmianie dróg | 0,3 ms | 1,5 ms | 6,3 ms |
| Dla porównania gospodarka (0,1 s gry), średnio | 0,02 ms | 0,05 ms | 0,19 ms |

Mechy z ładunkami to 0,1 ms na krok w mieście na 20 tys. (92 mechy).

Najdłuższy jest krok, w którym mija pełna sekunda gry, bo wtedy liczą się nowe wyjazdy. Da się go rozłożyć na dziesięć kroków tak samo, jak
gospodarka dzieli swój na sześć.

Granica: sztuczna siatka 576 skrzyżowań i 5 tys. aut naraz to 4,5 ms na krok (do 9 ms, gdy komputer jest zajęty). Tyle jeździłoby w mieście na ok. 130 tys. mieszkańców.

**Budżet: 2 ms na krok, dziesięć kroków na sekundę przy 1×, trzydzieści przy 3×.** Krok idzie najwyżej raz na klatkę, a między krokami auta
przesuwają się płynnie między dwiema migawkami.

**Wątek: na razie bez osobnego.** Stan miasta i gospodarka żyją na wątku strony i zmieniają się po każdym poleceniu gracza. Sam ruch w wątku
wymagałby kopiowania tego wszystkiego. Podgląd pokazuje, że całość (miasto, gospodarka, ruch) działa w wątku i oddaje same migawki, więc
przeniesienie jest możliwe wtedy, gdy miasto urośnie ponad ok. 50 tys.

**Dane do rysowania** (`agenciBufor.js`, uzgodnione z sesją strony budowy i sesją pojazdów). Auta, roboty, piesi i latający leżą w jednym buforze: 8 liczb
na agenta (położenie, kurs, przebyta droga, skręt kół albo czynność, światła, model) w dwóch stanach odległych o 0,1 s, a obraz przechodzi między
nimi płynnie. Obok stoją klasa, grupa, ziarno wyglądu, numer do kliknięcia, a u robotów rodzaj i ładunek. Agent ma to samo miejsce od garażu do garażu. Podgląd 2D rysuje się
z tego samego bufora, więc sprawdza dokładnie to, co dostanie obraz 3D.

**Skąd wygląd.** Auta i latające: 14 modeli sesji pojazdów. Ludzie: 16 postaci Microsoft Rocketbox z `assets/ludzie`, rysowane tłumem jak w mieście B, z barwą
ubrania z ziarna. Roboty: osiem modeli sesji pojazdów pod numerami 14–21, dochodzą po jednym. Zmierzone przez sesję pojazdów: 5 tys. egzemplarzy to 0,1–0,14 ms na
ułożenie i ok. 0,08 ms karty.

## 8. Jedna podróż dla wszystkich

Praca, zakupy, rozrywka, dostawy, roboty, patrycjusze, służby i turyści używają tego samego kształtu:

```js
{ skad, dokad, kiedy, powrot, osob, poCo, grupa, pieszo, lot, gosc, sygnal }   // skąd i dokąd to budynki, kiedy i powrót w sekundach czasu gry
```

- Rozrywka już tak oddaje wyjazdy (`podroze` w `rozrywkaPodroze.js`). Agenci biorą je bez własnego losowania. Sprawdzone z parkiem i kasynem.
- Jedna osoba na ulicy stoi za 40 wizytami, bo rozrywka liczy wizyty na dwuminutowy miesiąc, a doba trwa 30 minut. W mieście z dwoma
  parkami, wesołym miasteczkiem i dwoma kasynami wychodzi niecałe pół wizyty dziennie na mieszkańca. Nocą ruch po rozrywkę prawie zamiera, a suma wizyt w dobie zostaje.
- Turysta wejdzie tą samą drogą: moduł turystyki dopisze podróże z `gosc: 'turysta'` i pierwszą z portu do hotelu. W agentach nic się nie zmieni.
- **Impreza**: widzów i godziny wyjazdu ustala rozrywka, a agent przed powrotem pyta `moznaWracac`. Sprawdzone na koncercie: w mieście na 5 tys. wszyscy zdążają na
  start i nikt nie wraca za wcześnie. W zakorkowanym mieście na 9–22 tys. zdąża 40–77%, średnio 60%, a prawie cała reszta dojeżdża w trakcie. Wyniku imprezy to
  nie zmienia.

## 9. Drogi osiedli

Uwaga użytkownika z 27.12: „jak zbuduje ci się duże osiedle, to w środku jest blok obok bloku, nie ma ścieżek i dróg dojazdowych (…) na pewno
będziesz musiał to uwzględnić w pathfindingu”.

Sieć dróg i ścieżek buduje osobna sesja (`drogiOsiedli.js`): wjazdy z ulicy, drogi, ścieżki, garaż i drzwi każdego budynku. Agenci już po niej
jeżdżą (`agenciOsiedla.js`). Podróż autem ma trzy części, a numer auta jest ten sam przez całą drogę:

1. **z garażu drogą osiedlową do ulicy.** Auto jedzie po gotowym torze, zwalnia na zakrętach i ustawia się w kolejce przed wyjazdem;
2. **ulicami**, z pełną jazdą na pasach;
3. **od wjazdu pod blok**, prawą stroną drogi, aż za bramę garażu.

Pieszy idzie od drzwi ścieżką, chodnikiem drogi osiedlowej i dalej ulicą. Między blokami tego samego osiedla nie wychodzi na ulicę. Osiedle
z kilkoma wjazdami daje wybór: auto bierze szybszy. Budynek bez drogi wewnętrznej zostaje przy zjeździe prosto z ulicy, więc stare
miasta działają bez zmian.

Miasta próbne mają zabudowę osiedli ułożoną wprost modułem tej sesji (`zabudujOsiedle`). Po każdej zmianie układu trzeba je zapisać od nowa (`node scripts/agenci-miasta-miasta.mjs`): budynki z dawnego układu
stają na nowych wjazdach i zostaje jedna brama na całe osiedle. Strona gry poda agentom tę samą sieć, którą i tak liczy do obrazu (`utworzAgentow({ siecOsiedla })`).

## 10. Wejście do gry

Każdy etap daje coś, co widać, i da się go wyłączyć jednym przełącznikiem.

| Etap | Co widać | Pliki i właściciel | Gotowe, gdy |
|---|---|---|---|
| 1. Auta na ulicach i w osiedlach | prawdziwe auta jadą spod bloku do pracy, korek wydłuża dojazd, patrycjusze latają | strona: `krokAgentow` po `krokGospodarki`, sieć osiedli, bufor do modułu pojazdów | 20 tys. mieszkańców, krok do 2 ms, 0 nowych potoków w klatce |
| 2. Piesi i roboty | ludzie i osiem rodzajów robotów, auta przepuszczają pieszych na przejściach | agenci i obraz tłumu: gotowe; zostają modele robotów | tłum 500 osób w kilku rysunkach |
| 3. Klik i korki | karta podróży, linie dojazdów, nakładka korków | panel strony | klik trafia w auto z kamery budowniczej |
| 4. Dostawy | sklep zależy od ciężarówek | agenci: gotowe, gospodarka czyta `G.dostawy` | pusty sklep wypada z zasięgu, ale nikogo nie zwalnia |
| 5. Służby | wozy na sygnale, korytarz w korku | agenci, skutek w gospodarce i pożary z wodą: gotowe; zostaje przestępstwo jako zdarzenie | czas dojazdu widać w karcie, skutek ma sufit |
| 6. Powietrze | patrole, kurierzy, karetka lotnicza, taksówki do pracy | agenci i gospodarka: gotowe; strona: przycisk stacji i puste płyty modelu | dwie stacje zabierają ludzi z zakorkowanej ulicy |
| 7. Komunikacja zbiorowa | zajezdnia autobusowa, potem kolej podziemna (rozdział 11) | czeka na decyzję użytkownika | autobusy zmniejszają liczbę aut |
| 8. Turyści | goście z portu do hoteli i atrakcji | rozrywka albo turystyka | ta sama podróż, bez zmian w agentach |

**Zaczepy.**

- Gospodarka: ruch zmienia `T` łącza i woła `noweCzasy(G)`. Do odczytu zostawia `G.dostawy` i `G.sluzby`.
- Gospodarka oddaje ruchowi `trasyRobotow(G)`, liczbę sprawnych robotów i flagę latających (`gospodarkaLoty.js`). Place budowy agenci biorą z rekordu wzrostu miasta (`stan.wzrost`).
- Strona: obraz z bufora, wysokość dachów dla latających, przechył na stoku.
- Zegar: strona podaje godzinę gospodarce (`krokGospodarki(…, zegar.godzina)`), a agenci biorą ją z `G.godzina`.
- Skok zegara: kto jest w domu albo w pracy, trafia tam, gdzie powinien o nowej porze. Przegapionych wyjazdów nikt nie nadrabia.
- Zapis gry: ruchu się nie zapisuje. Po wczytaniu każdy jest tam, gdzie powinien o tej porze, a auta ruszają od nowa.

## 11. Komunikacja zbiorowa (propozycja z 28.12, czeka na decyzję użytkownika)

- **Skala.** W mieście na 20 tys. 10 tys. dojeżdżających to 850 pojazdów: 320 aut i 530 autobusów zakładowych. Pełne osiedle poziomu 4 mieści średnio 25 tys. osób
  i ma 3–4 bramy, a brama przepuszcza w porannym szczycie ok. 130 pojazdów. Kłopot zaczyna się przy ok. 10 tys. mieszkańców w jednym osiedlu.
- **Autobusy.** Gracz stawia zajezdnię, przystanki pojawiają się same przy bramach osiedli i biurach, a autobus na 80 osób zabiera sąsiadów do tej samej dzielnicy. Gdyby
  jeździli tak wszyscy, z 850 pojazdów zostałoby ok. 180, a gdy przesiądzie się połowa, ubywa ok. 40%.
- **Najwyższy poziom.** Wspólny garaż nic nie da, bo te same auta wyjadą tymi samymi bramami. Pomoże kolej podziemna: stacja przy osiedlu i druga przy biurach.
- **Co już jest.** Wspólny mechanizm przesiadek (rozdział 4). Autobus albo kolej to nowy wiersz w `AGENCI.przejazdy`, budowla i odpowiedź gospodarki, kto z niej korzysta.
  Sprawdzone testem na próbnym autobusie i próbnej kolei, samych ich w grze nie ma.
- **Uwaga do zasięgu.** Spacer 600 m trwa 6,5 minuty gry, czyli pięć godzin doby. Dla przystanków i stacji lepszy będzie zasięg ok. 400 m.
- **Pytania:** przystanki same czy stawiane ręcznie, kolej pod ziemią czy widoczna na słupach.

## 12. Decyzje

Przyjęte w projekcie:

- Jadą wszyscy, bez statystycznego tłumu. Jedno auto to w dużym mieście do ośmiu osób.
- Ruch zostaje na wątku strony, dopóki miasto jest mniejsze niż ok. 50 tys.
- Sklep bez dostaw i dom bez straży obniżają zadowolenie, ale niczego nie zamykają.

Decyzje użytkownika:

- 27.12: trzy grupy (ludzie, roboty, patrycjusze), roboty humanoidalne i ciężkie na kołach.
- 28.12: „tak, robimy dobę ze zmieniającym się niebem”, doba 30 minut przy 1×.
- 28.12: „roboty wszystkie, zeby byly rozne rodzaje”; podział prac przekazała sesja główna.
- 28.12: „ciezkie na kolach zmienic - zaSTAPIC JE CIĘZKIMI MECHAMI.”; mech pracuje na miejscu, towar wiozą ciężarówki.
- 28.12, po obejrzeniu planszy: „budowlany i dzwigowy maja smieszne glowy”, więc oba dostają nowe kadłuby. Do Ładowacza i Przemysłowego uwag nie było i te dwa wchodzą do miasta.
- 28.12: „pozary i ogien. / potrzebe zeby dzialal straz pozarna”.
- 28.12 (przekazane przez sesję główną): próba pełnej budowy jednego domu z kontenerem, za przełącznikiem.
- 28.12 (przekazane przez sesję główną): latają patrycjusze, policja, karetki, kurierzy i goście luksusowych hoteli.

Zrobione po mojemu, bez wprost wydanej zgody, więc łatwe do zmiany:

- **Korek karze łagodnie.** Cała kara to `AGENCI.czasy.maks` (dziś 4). Wartość 1 wyłącza ją zupełnie.
- **Wóz zawraca w miejscu** na drodze osiedla, bo osiedlowa uliczka jest dla niego za wąska.
- **Chodzące roboty nikomu nie zabierają pracy.** W gospodarce robot zajmuje etat tylko w fabryce i magazynie, a w biurze, sklepie i hotelu jest pomocnikiem.
- **Autobusy z przystankami** później (rozdział 11). Na razie autobusy zakładowe jeżdżą same (`AGENCI.autobus`).

## 13. Co wzięte z gotowych rzeczy

- Z autostrady wokół Ziemi: odstęp i prędkość (IDM), uprzejmość przy zmianie pasa.
- Z gruntu miasta: miejsce pasów, łączników, linii stopu i przejść.
- Z pojazdów miasta: modele, wymiary, przyspieszenia i rysowanie partiami.
- Z miasta B: miejsce jako wzór od czasu, dla pieszych i latających.
- Z gospodarki i rozrywki: ludzie, domy, zakłady, wizyty.
- Nie pasował ruch ulic ringu: auta krążą tam po stałych torach, bez celu i bez kolejek.

## 14. Pułapki

- Czas w drzewie tras trzymaj w `Float64Array`. Zaokrąglenie do 32 bitów gubiło połowę węzłów i auta „nie miały drogi”.
- Punkt, w którym ktoś się zatrzymuje, żeby wpuścić auto z garażu, musi leżeć dalej, niż wymaga wolne miejsce do wyjazdu. Inaczej oba stoją
  bez końca. Pilnuje tego test całej doby.
- Prośba o miejsce przy zmianie pasa tylko na ostatnich 110 m. Wcześniejsza zatrzymywała auta na środku wolnej ulicy.
- Światła licz z początku każdej kolejki, a nie z sumy aut. Kto stoi za kimś, kto w tej fazie nie rusza, też nie ruszy.
- Próbuj też młodego miasta: kilka ulic z bram cytadeli i garaże prosto przy ulicy. Miasta próbne mają gęstą siatkę i nie pokazały korka, który stawał na planecie.
- Kto wyjeżdża z garażu w lewo, najpierw czeka na miejsce na pasie docelowym, a dopiero potem zatrzymuje bliższą jezdnię. Odwrotnie kilka garaży trzymało całą ulicę.
- Długiego przejazdu (port, 48 s) nie rezerwuj miejscem na jego końcu. Jeden pas przepuszczał wtedy 9 aut na minutę zamiast 30.
- Zielone nie może kończyć się przed kolejką. Przy zmianach co 6 s w każdej fazie ruszał jeden autobus i skrzyżowanie traciło większość przepustowości.
- Auto bez przydziału, które zmieniło pas przed auto z przydziałem, blokuje cały tor. Temu drugiemu trzeba przydział odebrać.
- Pieszy i auto nie mogą czekać na siebie nawzajem. Gdy pieszy poprosił o przepuszczenie, nie patrzy już na auta, które przez tę prośbę stoją, choć mają zielone.
- Szukając przerwy między autami, zatrzymaj się na pierwszym, które stoi i przepuszcza. Następne jadą za nim i nie dojadą.
- Auto skręcające do bramy nie czeka na pieszych, bo każde stojące na pasie zatyka ulicę. To piesi stają ok. 2 s wcześniej, a ci w bramie zdążą wyjść.
- Ulica przy porcie cytadeli też jest ramieniem skrzyżowania. Bez niej część tras pieszych znikała po cichu, a ludzie wsiadali do aut.
- Kolejność aut na pasie zawsze idzie za położeniem. Dwa wozy na sygnale, które zamieniły się miejscami tylko na ekranie, czekały na siebie bez końca.
- Dwa wozy na sygnale przed skrzyżowaniem jadą jednym korytarzem, więc przejazd dostaje najpierw ten z przodu. Gdy dostał go ten z tyłu, stały oba do końca doby, a z nimi 330 aut
  i piesi. Ruch o 4:00 w mieście na 20 tys. to było wtedy 522 auta zamiast 137. Na wszelki wypadek przejazd, z którego nikt nie korzysta, przepada po 20 s.
- Światła nie mogą czekać, aż opustoszeje całe skrzyżowanie. Czerwone dla wszystkich trwało wtedy połowę czasu. Bezpieczeństwo dają tory, nie światła.
- Czekanie na zielone licz dla skrętu, nie dla pierwszego auta. Auto, które zmienia trasę, zaczynało liczyć od zera i boczna ulica nie dostawała zielonego przez minutę.
- Miejsce za skrzyżowaniem to długość auta RAZEM z odstępem. Bez tego autobus stawał tyłem na skrzyżowaniu i blokował wszystkie kierunki.
- O spacerze decyduje prawdziwa długość drogi, nie linia prosta (chodnikami wychodziło nawet 2,8 km), i trzeba ją znać, ZANIM grupa rozejdzie się na pojedynczych pieszych.
  Inaczej z jednej wyprawy robi się sześć aut.
- Wóz na sygnale wybiera trasę po pustych ulicach. Według korków jechał objazdem 2,7 km.
- Zmiana układu osiedli zmienia przepustowość miasta. Po niej sprawdź `node scripts/agenci-miasta-miasta.mjs`: pokazuje najgorszą bramę i ile aut jest na drogach o 4 rano.
- Skręt do garażu bez zatrzymania. Auto, które zwalniało tam prawie do zera, stawiało cały pas.
- Domownicy wychodzą razem i tą samą drogą, więc rano średnio cztery pary na 330 osób szły jedna w drugiej, niektóre ponad minutę. Rozsuwa ich dopiero obraz (`rozsun`), najwyżej
  o 45 cm: logika pasów i bram liczy dalej z trasy, bo ruch musi zostać powtarzalny.
- Wóz służb nie może stanąć naprzeciw podjazdu. Auta stamtąd przeskakiwały przez niego na drugą stronę drogi, w mieście na 12 tys. ok. 10 razy na dobę. Omijanie stojącego
  wozu ma też narastać z jazdą, bo wóz staje i odjeżdża w jednej chwili. Załoga stoi od krawężnika, inaczej omijające auta przejeżdżają przez ludzi.
- Wjazd osiedla przy samym skrzyżowaniu (4 z 380 w miastach próbnych): ulica przyjmuje auta dopiero kilkanaście metrów dalej. Auto ma wtedy trzymać się drogi do końca i skręcić przy ulicy.
  Wcześniej ścinało na skos przez całą sąsiednią działkę, także przez plac fabryki.
- Lądowisko: odlot nie może kasować rezerwacji następnego lądowania, a taksówka, która już stoi, odlatuje na czas. Gdy u celu jest zajęte, leci wolniej. Inaczej dwie stawały na jednej płycie.
- Tył i przód ładunku liczy się od środka mecha, a obrót z ładunkiem zajmuje koło (`promien`). Miejsce pracy węższe od tego koła wpuściłoby mecha w ścianę, chociaż sama trasa jest pusta.
- Droga może zniknąć w każdej chwili, a listy miejsc odświeżają się co kilkanaście sekund. Każdy numer budynku z takiej listy sprawdź przed użyciem (`G.B`, `G.kot`): po rozebraniu ulicy robot
  szukał celu w odciętym budynku i cały krok ruchu kończył się błędem.
- Wóz, który rusza od krawężnika, skręca dopiero, gdy jedzie. Ruch w bok z miejsca obracał go w jednej chwili o kilkanaście stopni.
- Nazwa w tabeli `AGENCI` musi być wolna. Druga tabela o tej samej nazwie po cichu zastępuje pierwszą: tak zniknęły dni wolne i w dużym mieście przybyło jedna piąta aut, a żaden test tego nie
  widział. Po każdej zmianie w ruchu porównaj dobę dużego miasta z tabelą w rozdziale 3. Powtórzonych nazw i dni wolnych pilnują teraz testy.
- Pierwszy dzień gry ma numer −1, bo północ była przed startem zegara. Reszta z dzielenia wychodzi wtedy ujemna: pierwszego dnia wolne miał co siódmy zamiast dwóch na siedmiu.
- Stan, który zależy od czasu i czasem ma stać, zatrzymuj na początku kroku. Zatrzymany po policzeniu obrazu był o krok cofnięty na karcie po kliknięciu.
- Po zmianie dróg auta przechodzą na nową sieć tam, gdzie stoją, także w trakcie skrętu. Kto stał na rozebranej ulicy, kończy podróż, a jego ludzie są na miejscu.
- Kolejność importów: moduły rozrywki i zadowolenia gospodarki czytają się nawzajem, dlatego `gospodarkaBudowy.js` importuj pierwszy.
- Pas na łuku drogi jest dłuższy albo krótszy od osi. Miejsce wjazdu licz po punktach osi (`drogaNaLuku`), a nie proporcją.
- W podglądzie zmiana cudzego pliku przeładowuje stronę przez Vite. Do nagrań używaj spokojnej kopii bez Vite.
- Garaż bywa dwa metry za bramą osiedla. Wóz, który ma stanąć na widoku, mieści się tam dopiero, gdy droga jest dłuższa od niego, inaczej staje przy krawężniku.
- Strefę domu bierz z rekordu (`b.klucz`), a nie z początku id: po przebudowie drogi dom zostaje pod starym id, a należy już do nowej strefy.
- Kto pracuje na chodniku przed budynkiem, staje 6 m obok kotwicy, bo w kotwicy auta skręcają do garażu. Robot przy naprawie zagradzał bramę na pół minuty.
- Sąsiad w linii prostej bywa dwa razy dalej chodnikami. Losuj cel spaceru z listy, z której wypadają za dalecy, inaczej kurier prawie nigdy nie wyjdzie.
- W mieście próbnym nikt nowy nie przylatuje, więc technicy, którzy odlecieli, zostawiali bazę pustą i po południu stawały wszystkie roboty. Pilnuje tego `ludzie.js`.
- Mierz na mieście z gęstą zabudową. Mniejsze domy to mniejsze grupy, więc przy tej samej liczbie ludzi jedzie prawie dwa razy więcej aut.
- Kierowca liczony co 0,1 s wpada w wężyk, gdy w jednym kroku przejeżdża tyle, ile ma między osiami. Im szybciej jedzie auto, tym łagodniej ma skręcać (`spokoj`), a długi wóz łagodniej wraca na tor (`powrotDlugi`).
- Łamana z dziesięciu odcinków wystarcza logice, ale nie kołom: kierunek skacze na każdym punkcie. Obraz czyta tor przez `gladkoNaElemencie` i `gladkoNaTorze`.
- Tył autobusu jest jeszcze kilka metrów w poprzednim torze, gdy przód jest już w następnym. Dlatego wyjazd z bramy pamięta drogę osiedla (`dane.torW`), a droga osiedla łuk z ulicy (`T.luk`).
- Ciężarówka w bramie prostopadłej do drogi zajmuje do 8 m szerokości, a prosto stoi dopiero 27 m za krawężnikiem. Dwunastometrowy autobus na jezdni osiedla 5,5 m zahacza o chodnik, bo na ten zakręt brakuje miejsca.
- Brama bliżej niż 9 m za skrzyżowaniem albo 11 m przed następnym dostaje zjazd z ulicy obok siebie, do 22 m dalej, i auto dojeżdża do niej chodnikiem (7 z 1578 budynków w miastach próbnych).
