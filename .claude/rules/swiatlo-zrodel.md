---
paths:
  - "src/3d/swiatloZrodel.js"
  - "src/3d/slonce/kaskadySlonca.js"
  - "src/game/slonce/kaskady.js"
  - "src/3d/ringStocznia/cienPortu21.js"
  - "src/3d/ringStocznia/poleSwiatla21.js"
  - "src/game/ringStocznia/poleSwiatla21.js"
  - "src/3d/okretySzkielet/swiatloKadluba.js"
  - "src/3d/okretySzkielet/swiatlaWlasne.js"
  - "src/gra/swiatlo/**"
  - "scripts/ring21-pole-swiatla.mjs"
  - "scripts/okret-podglad-swiatla.mjs"
  - "src/3d/swiatloKanalu.js"
  - "src/3d/ringStocznia/cienTarasu21.js"
  - "src/game/ringStocznia/cienPortuCpu.js"
  - "scripts/ring21-podglad-swiatla.mjs"
  - "tests/kaskadySlonca.test.mjs"
  - "tests/helpers/kaskady.mjs"
  - "dema/swiatlo-odbite*.html"
  - "dema/swiatlo-odbite/**"
  - "tests/swiatloOdbite*.test.mjs"
  - "scripts/webgpu/swiatlo-odbite-*.mjs"
---

# Światło tylko ze źródeł: okręty i ring w nowej grze

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Wygląd kadłuba, cień planet i lampy okrętów: `gra-3d`. Ring: `ring-terra-nova-21`.

Słowa użytkownika (2026-12-24, po locie): „źródłami światła powinny być lampy, neony, źródła światła i oczywiście słońce”, „statki powinno oświetlać wiele rzeczy, pociski, światła ringu, budowli”, „sam ring powinien […] mieć prawdziwe cienie”.

- ZASADA. Jasno jest tam, gdzie świeci Słońce (z cieniem prawdziwych brył), lampa, neon, okno, ekran, silnik, pocisk, wybuch albo tarcza planety w dzień. Stałej jasności „znikąd” materiał nie dostaje: nowa stała w `colorNode` to błąd, a odbicie bez źródła mnoży się przez `ZRODLA`.
- Gra włącza światło ze źródeł przy starcie. Jeden uniform dla ringu i okrętów `ZRODLA.nowe` (`src/3d/swiatloZrodel.js`), pomocnik `zeZrodel(dawne, nowe)`.
- W cieniu planety pozostaje czerń z własnymi lampami. Odbicia × 3, moc lamp i wzmocnienie poświaty × 8 pozostają. Wariant 3D uwzględnia widoczność źródła odbić i wielkość tarczy z bliska.

## Okręty

- SŁOŃCE. F2 „Światło Słońca” → „prawdziwy kierunek 3D” (`swiatloSlonca=0`, domyślny w grze) łączy kierunek tarczy z `SWIATLO_KADLUBA.kierunek3D`. Ocenie podlega ten wariant względem 30° i 49°, które zachowują dawne wypełnienie. Na płytach i wieżach łuna PMREM w cieniu własnym zależy od normalnej, tej samej próbki cienia three co światło kierunkowe i zasłony ringu. Słaby rozproszony blask mapy w cieniu to 8%. Poświata planety dla mocy m = faza × wzmocnienie i pola p = (R/d)² dostaje wspólny czynnik 1/(1+m·p) na rozproszenie i połysk. Lampy, broń i emisja mają osobne źródła.
- PRÓBA. `node scripts/webgpu/gra-zrzuty.mjs --sceny pokladSlonce --rozm 1600x900 --swRozklad 1 --query okretGracza=supercapital-tn --out .tmp/poklad` porównuje 49° i 3D w pauzie przy tej samej pozie i kadrze. Ze zmianą okrętu w locie obejmuje obie jednostki. Bez niej dla Marsa uruchom z `--query okretGracza=supercapital-mars --out .tmp/poklad-mars`. Sprawdza kąt względem normalnej pokładu, zgodność z tarczą oraz wysokość mapy cienia. Opcja `--swRozklad 1` wyłącza po kolei lampy, odbicia i poświatę na czas zdjęcia. Testy `kierunekSwiatlaSlonca`, `swiatloZrodelOkrety`, `cienCial`.

- WALKA. Siatka świateł gry oświetla kadłub zawsze, także w Słońcu. Pętla rusza tylko w ramce świateł klatki (`obejmijSwiatlaKadluba`). Suma
  błysków idzie osobno (`K.walka`) i dostaje zapas do bieli w dwóch krokach: pojedyncze światło ściska się z jasności, jaką płyta miałaby zwrócona do niego
  wprost (`scisnijNaPlycie`, dzięki temu biała burta zachowuje bryłę), a suma dochodzi łagodnie do sufitu razem z połyskiem (`wZapasie`), tuż pod progiem
  bloomu. Oba kroki tylko rosną, gdy dochodzi światło: mnożnik wspólny dla wszystkich świateł przyciemniał płytę obok silnego błysku na płask (test).
  Oślepia dopiero pojedyncze światło od mocy `walkaOslepia` (bomba). Na kadłubie błysk gaśnie z odległością szybciej niż na ringu (`walkaSpadek`): jasna
  plama przy trafieniu, ciemno kilka płyt dalej. Krótkie błyski (do 960 m zasięgu) tracą przez to mniej. Własne lampy okrętu mają w siatce właściciela `MODEL_LIGHT_OWNER` i omijają to
  ściskanie, bo ich moc ma zostać (decyzja). Nowa lampa kadłuba dodawana do siatki bierze tego właściciela, błysk nie.
- RING. Lampy, neony, okna i ekrany świecą na okręt z WYPIEKU (`poleRingu`: `src/3d/ringStocznia/poleSwiatla21.js`, układ bloków
  i odczyt na procesorze `src/game/ringStocznia/poleSwiatla21.js`, plik `assets/terra-nova/pole-swiatla-21.bin`, jedna tekstura 3D, 18 MB na karcie). Punkt pola co
  160–250 m niesie barwę i stronę, z której świeci, oraz ile nieba widać. Miasto pod okrętem świeci z planu ulic. Zmiana lamp, ekranów, modeli
  albo układu przęseł = zmiana `emisja` / `lampy*` w narzędziu i nowy wypiek: `node scripts/ring21-pole-swiatla.mjs` (ok. 15 min, bez karty).
  Nową lampę materiału licz tym samym wzorem w `lampy*`, inaczej ściana jest jasna, a okręt obok niej nie.
  Pole jest stałe: zniszczona lampa ringu dalej świeci na kadłub, a hasło na ekranie nie miga. Za skrajem siatki w stronę kosmosu ostatni punkt świeci
  dalej i przygasa z kwadratem odległości (`GRANICA.kosmos`), więc okręt przed bramą ma na dziobie światło jej czoła. Od strony planety światło miasta
  kończy pancerz (`ZA_MIASTEM`). Mnożnik reflektorów doku (`mocDoku`) działa tylko wokół okrętu w uchwytach.
  Barwa lamp na kadłubie ma zdjęte nasycenie (`POLE_RINGU.nasycenie`, `barwaLamp`): z pełną barwą biały pancerz był nocą jednolicie żółty, choć ściany obok są
  na ekranie prawie białe.
  Nieba za skrajem pola nie miesza materiał, tylko `niebo(n, poza)` i `nieboKu(d, poza)`: drugie mieszanie z tą samą wagą zostawiało go na skraju za dużo.
- OPRAWY OBOK OKRĘTU. Pole ma punkt co 160–250 m i wie, ile światła jest dookoła, ale nie zna snopa z lampy tuż przy burcie: pancerz w doku i w kanale
  wychodził płaski i brunatny. Dlatego para opraw (żebra bramy, krawędzie kanału, reflektory stanowiska w doku: `oswietlWlot`, `oswietlPochylnie`,
  `poleKanalu`) świeci razem z polem, z częścią mocy `SWIATLO_KADLUBA.lampyPary`, a w uchwytach doku z całą.
  W otwartym kanale przy nowym świetle para stoi tam, gdzie naprawdę świecą ściany (moc × pole trójkątów wypieku): od portu ciepła na 400 m, od miasta chłodna na
  −875 m, cztery razy słabsza. Wyżej od miasta nie świeci nic. Oprawa 655 m nad kanałem oświetlała pokład tak samo jak burty i kadłub miał jeden bursztynowy nalot. Bez pliku pola para ma pełną moc i dawne miejsce. Kierunek z pola liczy się osobno dla każdej barwy
  wzorem z `poleSwiatla21.js` (ten sam na karcie i na procesorze); zwykła suma `c + 2 · m·n` spłaszczała bryłę.
- CIEŃ I NIEBO. Słońce × cień planet × cień brył ringu (`cienRinguNaOkret`). Dach zabiera tyle odbicia nieba i poświaty planety, ile nieba
  zasłania; cień planety gasi oba (decyzja). Stałego otoczenia sceny nie ma. Lampy okrętu zapalają się też pod dachem bramy (`cienRinguCpu`), także przy F2 „Cień planet: wyłączony”.
- ŹRÓDŁA OKRĘTÓW. Silnik MAIN (jedno światło za rufą, moc z ciągu), płomień i wybuch rakiety (`smugiRakiet.js`, `trafieniaRakiet.js`: trafienia
  salwy obok siebie łączą się w jedno, mocniejsze) dokładają się do siatki, więc widzi je kadłub, ring i grunt. Limit świateł liczy tylko przyjęte: odrzucone
  poza kadrem wypychały trafienia przy burcie gracza.
- MATERIAŁ Z WŁASNYM ŚWIATŁEM (belki, maszyny) bierze wszystko z `swiatloProste(N, grid)`, szyba okrętu z `szkloTSL({ okret })`.
- SPRAWDZENIE bez karty: `node scripts/okret-podglad-swiatla.mjs okret=atlas sceny=bitwa,cien,brama,kanal,noc,miasto` rysuje prawdziwe płyty prawdziwym WGSL na procesorze (także `start`, `dok`, `kanalnoc`, `wlotnoc`; `moc=` i `pary=` stroją lampy bez zmiany kodu)
  (dawne i nowe obok siebie, ok. 5 s na kadr). Testy `swiatloZrodelOkrety` (piksel kadłuba, `helpers/pikselKadluba.mjs`) i `poleSwiatla21`. W grze:
  `scripts/webgpu/swiatlo-zasada.mjs`, strojenie `__gra.swiatlo.ustaw({ nastawy: { walka, walkaSufit, … }, pole: { mocOpraw, mocMiasta, odbite } })` (`lampyPary` jest w `nastawy`).

## Ring

- CIEŃ BRYŁ. Port, bramy, przęsła, kanał, doki, kadłub ringu, skorupa miasta i dworce (ich scalona daleka postać) rysują się od strony Słońca do czterech map
  głębi wokół miejsca, na które patrzy kamera (`kaskadySlonca.js`, teksel 2,5 / 10 / 40 / 160 m, zasięg do 123 km). Bryły stoją, więc mapa zostaje na karcie i liczy
  się od nowa, gdy oko odjedzie, zmienią się przęsła w puli, montaż albo kierunek Słońca. Naraz jeden poziom, po jednej porcji na klatkę (`src/game/slonce/kaskady.js`), nie
  w klatce z kawałkiem mapy miasta. Dalej ring bierze średnią `sredniaWidocznosc`, a od 150 km od osi ringu mapa nie pracuje.
- KTO RZUCA, wybiera `rzucajacyPortu` po nazwach i znacznikach siatek w scenie (`adresyTN`, `postoj`). Zbiera je pierwsza klatka pod kurtyną, gdy stoją już wszystkie
  moduły ringu. Nowa nieruchoma bryła = warunek w tej funkcji. Siatka, której materiał skaluje mały model (`iB` klocków stoczni), musi podać `promien` największego
  egzemplarza, inaczej odpada z każdej mapy jako za mała (dach hali C nie rzucał cienia). Między halami bramy `Portal` i `Przelot` jest szczelina 285 m w dachu:
  zasłania ją bryła tylko do cienia (`lacznikDachow`), bo cienki pasek Słońca na posadzce wyglądał jak błąd. Po zamknięciu szczeliny w modelu jest zbędna. Ruch (promy, suwnica M03, pociągi) cienia nie rzuca: zostałby w starym miejscu. Rysunek idzie z buforów,
  które obraz ma na karcie, więc tablice na stronie wolno oddać, a geometrii cienia nie wolno zwalniać (`dispose` zabrałby bufory siatkom obrazu). Zmiana sektora
  przerywa daleką mapę w połowie rysunku (`przerwijRysunek`), bo pula przęseł przepisała właśnie te bufory.
- MATERIAŁ RINGU woła `swiatloPortu(n, L, moc, dawneOtoczenie, kanal, { wlasny, punkt })`. Gdy potrzebuje cienia także gdzie indziej (połysk, obwódka, nisza), bierze raz
  `sloncePunktu(n)`: V — zza planet, `s` — zza brył i okrętów, `okolica` — ile miejsca przed ścianą jest w Słońcu, `niebo` — mnożnik dawnych stałych „odbicia nieba”.
  Rzecz z własną mapą cienia (dworzec, tor) podaje `wlasny` i dostaje z kaskad samą okolicę. Cień wpisany w `moc` psuje światło odbite, bo liczy się z `moc`.
- W CIENIU świecą planeta, Słońce odbite od brył obok (`posrednieRingu`, 0,8–3,4% Słońca) i lampy materiału. Posadzka pod dachem bramy jest co najmniej 6 razy
  ciemniejsza niż przed bramą (test). Dawna stała, która ma źródło, zostaje w części przez `zostawZrodla(ile)`, bez źródła znika przez `zeZrodel(stala, 0)`.
- LAMPY są wzorami w materiałach, w metrach modelu. Między nimi ma być półcień: rytm opraw (`rytmLamp`, `lampyCzola`), nie równy pas. Moc świecących listew bez zmian.
- LAMPY W DZIEŃ. Latarnie placów i ogrodów na otwartym niebie gasną razem z nadejściem Słońca (`swiatlaTarasow` × `okolica`): przy pełnej mocy świeciły jak Słońce
  i plac nie miał cienia. Lampy bram, kanału, doków i stanowisk palą się zawsze.
- KOSZT CIENIA to piksele w pasie półcienia (pełny filtr, `PROBEK` × 4 odczyty). Szerokość pasa trzymają razem `NAJSZERZEJ` i pierścień sąsiedztwa w kernelu:
  każdy teksel więcej to więcej pikseli z pełnym filtrem. Po zmianie jednego z nich mierz BRAMA w `swiatlo-zasada.mjs` (limit 1,0 ms przy 2560 × 1440).
- MIASTO bierze budynki z `mapaSlonca` (reguła `ring-terra-nova-21`), a dach zamkniętej dzielnicy ze wzoru: `widocznoscMiasta(rel)` zamiast `widocznoscSlonca3D(rel)`
  (`cienTarasu21.js`). Dach działa jak planeta: pod nim gasną Słońce i odbicia, a zapalają się okna i latarnie. Wzór nie zna odległości, więc bliski i daleki taras są
  tak samo jasne. Szkło wież odbija nocą sąsiednie okna i ulice (`MIASTO_ZE_ZRODEL.szklo`): bez tego między oknami zostawała czerń. Zmiana `krawedzTarasu21` = zmiana tutaj. Udziały dawnych stałych: `MIASTO_ZE_ZRODEL`, `STALA_ZE_ZRODEL`, `GZYMSY`, w Palma Nova `ZE_ZRODEL`.
- HALA C (`klockiStoczni3D.js`) ma dach, więc jej ściany i pokłady świecą lampami sufitu, szyldami i oknami z tego samego wypieku, co okręty (`poleRingu`, moc
  `LAMPY_HALI`), z odczytem 90 m przed ścianą, tylko w cieniu i do 30 km od oka (odczyt pola na wszystkich klockach kosztował w hali 0,3 ms). Tak samo zrób
  każdą zamkniętą bryłę bez własnych wzorów lamp.
- OKRĘT NA RINGU. Cień okrętów na posadzkach to mapa cienia Słońca gry (`Core3D.cienSlonca`), czytana tylko w kołach ośmiu okrętów najbliższych oka (`ustawOkretyCienia`).
- PUŁAPKA. Tekstura głębi bez własnego celu bierze w three r183 liczbę próbek z celu, który akurat się rysuje: w passie z MSAA shader dostawał teksturę wielopróbkową.
  Zastępcza głębia w materiale musi mieć `RenderTarget`.
- PUŁAPKA. Filtr cienia porównuje sąsiednie teksele z powierzchnią odbiorcy pochyloną do Słońca (`g` w `swiatlo`). Bez tego posadzka zasłania samą siebie i brzeg cienia
  przesuwa się o pół półcienia.
- BRAKI. Palma Nova i czoła toru nie rzucają cienia na kanał, budynki miasta na port też nie. Promy i pociągi nie mają cienia na sobie nawzajem. Cień wieżowca urywa się
  950 m od gruntu wzdłuż promienia (`MAPA_SLONCA.PONAD`).
- OSTROŚĆ. Słońce widać stąd jako tarczę o promieniu 6,7° i wierny cień rozpływa się po kilkuset metrach. Port, okręty na posadzkach i miasto biorą jedną
  mniejszą tarczę 1,2° (`KASKADY.ALFA`), żeby cienie były ostre jak w próżni. W mieście to stała kerneli, więc działa też przy F2 „dawne”.
- SPRAWDZENIE bez karty: `node scripts/ring21-podglad-swiatla.mjs start,brama,kanal,dok,zewn,taras,huta [noc=1] [stany=dawne,nowe]` rysuje prawdziwe przęsła i porty prawdziwym WGSL
  z kaskadami policzonymi na procesorze (ok. minuty na kadr; miasto zastępuje szara skorupa). Test `kaskadySlonca` (z `HULLFALL_TESTY_DLUGIE=1` także brama z trójkątów GLB).

## Demo: światło odbite jak w idTech 8 (niewpięte)

- `dema/swiatlo-odbite.html` uruchamia prawdziwą stronę budowy miasta na płaskim terenie, wczytuje miasto próbne i dokłada promień na piksel. Plików miasta nie
  zmienia: `model.js` podmienia na tej jednej stronie światło otoczenia w modelu światła three. W grze ma to iść polami `widokNieba` i `aoNode`, jak w
  `dema/budowa-miasta/swiatloMiasta.js` (sondy co 8 m w mieście na planecie).
- PRZEPIS (T. Sousa, SIGGRAPH 2025). WebGPU nie ma sprzętowych promieni, więc zamiast trójkątów są WOKSELE: trzy poziomy 256 × 256 (bok 0,5–2 m, potem
  4 i 16 razy większy), wypełniane rysunkami miasta z 25 kierunków, najgrubszy z 9. Woksel pamięta światło, które oddaje, sondy stoją w sześciu kaskadach 16³ i liczą się po jednej na klatkę,
  a piksel w połowie rozdzielczości puszcza jeden promień: ekran, woksele, sondy. Potem łączenie klatek i cztery przebiegi wygładzania.
- DUŻE MIASTO (użytkownik 2026-12-28: „optymalizacje wdyajnosciowe bez utraty jakosci? miasto bedzie szlo w ogromny teren”, „Zrób punkty 1–3”). Koszt światła nie może
  rosnąć z miastem. Panel „Obliczanie”: „Szybkie” (domyślne) albo „Poprzednie”; przełącznik czeka na jego ocenę, potem „Poprzednie” znika.
  - KOSTKI. Do siatki rysują się tylko budynki, które leżą w układanym poziomie (`budynkiKostek.js`, z pełnej listy `P.zrodlo`, więc także te za kamerą; obraz może
    znów odrzucać resztę). Kostek z samego modelu nie da się użyć bez straty: okna, szyldy i barwy losuje ziarno budynku. Każdy poziom układa się i podmienia
    osobno; `U.przod`, `U.tyl` i `U.zestaw` to maski z bitem na poziom. Na 1 km lotu 20–50 razy mniej rysunków budynków, a przy mieście cztery razy większym tyle samo.
  - KOLEJNOŚĆ (`poziomDoUlozenia`; użytkownik 2026-12-29: „miasto z kostek nie przebudowywuje sie na biezaco jak kamera sie rusza”). Poziom wyprzedza kamerę o drogę,
    którą ta przejedzie, zanim on powstanie. Po skoku idą od najgrubszego. W ruchu starcza 9 widoków z 25, a poziom, który i tak by nie zdążył, czeka na zwolnienie.
    Miasto w ruchu ma 20–40 klatek na sekundę, więc czas licz z długości klatki (`srodek.klatka`), nie z liczby klatek.
  - PIKSELE biorą położenie z głębi gotowego obrazu poprzedniej klatki, a kierunek powierzchni z jego drugiego celu (`prowadnicaObrazu`), bez drugiego rysunku sceny. Punkt głębi leży obok środka połówkowego piksela, więc każde
    przejście z miejsca na numer piksela idzie przez `naSiatce` (`U.probka`): bez tego światło uciekało w lewo o ćwierć piksela na klatkę. Materiał szuka światła po swoim
    położeniu (`odczyt(P, n)`), a miejsca odsłonięte w tej klatce i liście biorą je z sond. Liście czytają sondy wprost.
    KIERUNEK (`normalneObrazu.js`, RG8, 10 bajtów na piksel przy czterech próbkach, ok. 0,1 ms przy 1280 × 720) dokłada się do passa strony bez zmiany jej plików: przezroczyste
    piszą zero z krokiem mieszania zero, materiał z własnym `fragmentNode` dostaje drugie wyjście, a rozgrzewki strony to samo ustawienie. Zgadywanie go z głębi dawało na
    ażurowych balkonach i listwach losowe kierunki, które przy ruchu kamery pełzły po ścianach (użytkownik 2026-12-29: „cos "spada" jakby desz pikseli na dachach
    iscianach budynku”), i schodki na okrągłym cokole cytadeli.
    Liść poznaje się po alfie obrazu (`ALFA_LISCIA`, wpisuje ją `model.js`).
  - SONDY. `wybierz` liczy w każdym obiegu te przy powierzchniach, a wiszące w powietrzu i te z wnętrza brył co ósmy obieg. Nowa sonda liczy się od razu.
    Żadna nie może zostać bez światła: biorą je liście drzew, których akurat nie ma w kostkach, i auta. Dobór z normalną kostki dawał 2% sond mniej, a gubił
    krawędzie domów.
  - SPOKÓJ (użytkownik: „drzewa zachowuja sie tak jakbys postawil na podldoze reflektory i zapalal je i gasil pokolei”). Drzewa czytają sondy wprost, więc każdy skok sondy
    widać na całej koronie. Pięć zasad, każda z pomiaru na karcie:
    światło sondy to zwykła średnia z 96 obiegów (przy zmianie pory i Słońca z 3, `ileNaj`), nie wygładzanie z wieczną wagą 6%;
    o tym, czy sonda siedzi w bryle, decyduje średnia z zapasem w obie strony, bo sonda przy ścianie zmieniała zdanie co obieg;
    niespokojna sonda (`SPOKOJNA`) liczy się co obieg, także w powietrzu;
    nowa zaczyna od światła grubszej kaskady, więc kaskady idą od najgrubszej;
    materiały i nowe piksele czytają wygładzoną kopię `sondyP` (`pokaz`), nie samą sondę.
    Mierz mruganie RAZEM z jasnością: raz las przestał mrugać, bo zgasł.
  - PO SKOKU w nowe miejsce (ponad 250 m w klatce) najgrubszy poziom staje cały w pierwszej klatce, wszystkie kaskady liczą się co klatkę, a pamięć jest krótka, dopóki
    siatka nie obejmie miejsca (`dogania`, `naMiejscu`). Bez tego miasto rozjaśniało się z czerni przez pół sekundy.
  - KOLOR. Sonda uśredniana przez wiele obiegów zapisuje się w 9 bitach na składową, więc zapis zaokrągla LOSOWO (`doE5(c, losy(…))`). Zwykłe zaokrąglenie gubiło małe zmiany
    i przy małym czerwonym neonie zielony i niebieski wychodziły 1,4 raza za mocne. Każdy nowy zapis uśredniany w `doE5` robi tak samo.
  - KROKI. Promień ma 320 kroków (setnej części trzeba ponad 150). `marsz` oddaje `urwany`, gdy ich zabraknie: taki nie jest ani niebem, ani Słońcem, piksel pyta wtedy sondy.
  - KROPKI. Pierwszy przebieg wygładzania ucina piksel do jasności sąsiadów z tej samej powierzchni, a samotnemu (szczelina na styku trójkątów, główka śruby) daje średnią
    otoczenia: samo wygładzanie omija błysk, bo nie miesza różnych jasności. Próba: `scripts/webgpu/swiatlo-odbite-kropki.mjs`, a najazd na bloki w `swiatlo-odbite-mruga.mjs`.
  - KRESKI „JAK DESZCZ” (użytkownik 2026-12-29: „widzisz te paski? ich jest wszedzie pelno”). Numer piksela obrazu licz tylko na liczbach całkowitych
    (`prowadnicaObrazu`). Ułamek razy bok z ucięciem w dół myli się na karcie o jeden (przy wysokości 1080 nawet w 114 z 540 wierszy), a taki wiersz w każdej klatce,
    także przy stojącej kamerze, bierze połowę światła z wiersza wyżej. Zależy to od wielkości okna: przy 1280 × 720 błędu prawie nie ma, więc próbuj też przy 1920 × 1080.
    Drugi krok to `rozlej`: promień rozlewa się na okolicę przed pamięcią klatek, tym szerzej, z im dalszego światła przyszedł. Robi to wymianą (piksel oddaje sąsiadom
    tyle, ile bierze), bo dzielenie przez sumę wag gasiło plamy przy lampach. Koszt ok. 0,08 ms.
  - PRAWDZIWA NOC wstrzymuje mapę cienia: nic jej nie używa, a w ruchu brała ok. 20 ms procesora na klatkę.
  - PRÓBY NA KARCIE: `scripts/webgpu/swiatlo-odbite-ruch.mjs` (jazda klawiszem: o ile kostki zostają w tyle, profil procesora) i `swiatlo-odbite-mruga.mjs` (90 kolejnych
    klatek: samo mruganie, bez ruchu i powolnych zmian).
  - ZMIANA PRZYBLIŻENIA nie unieważnia sond. Kaskada leży w buforze według boku komórki (`miejsceKaskady`, `ustawBok`), więc po zmianie kostek od nowa liczy się
    tylko jedna. Wcześniej gasły wszystkie naraz i las w nocy mrugał kwadratami (użytkownik 2026-12-28: „las mrygal zapal sie gasl albo pojawialo sie na im czarny kwadrat”).
  - PUŁAPKA. Mapa cienia odświeża się w pierwszym rysunku klatki, więc `doSiatki` musi ją wstrzymać: budynki z listy kamery są tam ukryte i straciłyby cienie.
  - THREE r188 (w głównym folderze od 2026-12-29, sprawdzone na karcie): strona wczytuje się w 21–24 s zamiast 31–35 s. Kernele przez `computeKernel`, rozmiar w zleceniu.
    W `model.js` światło nieba bez lamp otoczenia (miara dla odbić) to `irradianceNieba` z `src/3d/three/zgodnosc.js`; całe światło pośrednie jest w `irradiance`.
  - Zostało na później (decyzja użytkownika: „pamięć i postój później”): rzadka pamięć siatki (dziś ok. 360 MB) i bezczynność, gdy nic się nie rusza.
  - Test `tests/swiatloOdbiteSzybkie.test.mjs`.
- WOKSEL ŚWIECI TYLKO W STRONĘ SWOJEJ NORMALNEJ. Promień, który trafia go od tyłu, bierze samo światło z sond. Bez tego paski na krawędziach balkonów oświetlały
  ścianę za sobą i noc była jaśniejsza od dnia. To samo dotyczy pikseli branych z ekranu.
- WŁASNE ŚWIATŁO WOKSELA TO ŚREDNIA z jego powierzchni (`usrednij`), bo pasek 15 cm zajmuje ułamek kostki.
- Niebo bierze liczby miasta na planecie (`SWIATLO_MIASTA`). Ciepłe niebo dema statków żółciło białe ściany w cieniu.
- CYTADELA (użytkownik 2026-12-28: „mimo ze swieci jak pojebana to malo oswietla okolice”). Siatka musi sięgać nad najwyższe światło: okna są do 316 m, a siatka
  kończyła się na 124 m i promień na 220 m, więc 300 m dalej nie docierało nic. Pilnuje `tests/swiatloOdbiteCytadela.test.mjs` (wynik wobec dokładnego
  rachunku dla walca). Druga połowa: okna mają na ekranie jasność 1,4, żeby nie wypalić obrazu, więc jako źródło dostają mnożnik `U.cytadela.w`
  (6 na stałe: użytkownik wybrał „Mocno”, przyciski usunięte). Ziemia odbija ok. 8% światła, więc trawa zostaje ciemna nawet przy mocnym źródle.
- PRAWDZIWA NOC jest domyślna (użytkownik 2026-12-28: „domyslnie dodaj prawdziwa noc w demie”). `ustawNoc` gasi księżyc, wypełnienie, mapę nieba i blask horyzontu
  we mgle, a uniform `ksiezyc` mnoży nocne stałe `NIEBO[…][1]` z `dema/propy-miasta/material.js` (liście świeciły same, `nocKorony` 2,4). Zostają lampy, okna, neony
  i cytadela. Drzewa (Lambert) dostają wtedy nowe światło z SOND, nie z promieni: każdy liść ma inną normalną i rusza się, więc promienie by migotały.
  „Z księżycem” to dawna noc do porównania. Nowa rzecz z wpisaną nocną jasnością = mnożnik `ksiezyc`, inaczej świeci w czerni.
- Ocena użytkownika 2026-12-28: „dobrze to wyglada chociaz mysle ze w nocy budynki sa za jasne - ale to chyba wina tego ze wszedzie maja swiatlo, paski
  neonow/ledow”. Po prawdziwej nocy: „z nocą o wiele lepiej, blask lamp pełny” — pełny jest stały, przycisk
  usunięty. Czeka na decyzję, czy przenieść promień na piksel do miasta.
- RING (`dema/swiatlo-odbite-ring.html`, `ring.js`; użytkownik 2026-12-28: „pokaz mi kolejną scene - ring”): Palma Nova na Core3D, bez okrętu, planety i reszty
  ringu, jak `dema/miasto-b.js`. Jej materiały (`MeshBasicNodeMaterial`) liczą światło same, więc:
  - woksele biorą GOTOWĄ barwę miasta (`utworzSwiatlo({ gotowe: true })`), a nie barwę powierzchni, i nie liczą Słońca drugi raz. Normalna wychodzi z głębi:
    w każdej osi strona, której dwa piksele przedłużone do środka trafiają w jego głębię. „Bliższy sąsiad” mylił się u podnóża ścian;
  - wynik wraca do materiału drogą światła wybuchów (`siatkaRingu.js`, `ustawSiatkeRingu` przed budową materiałów). W grze ta siatka jest zajęta przez
    wybuchy, więc tam światło odbite ma wejść osobnym członem obok `walka`;
  - rachunek idzie w ramie miasta, bo początek sceny leży 6,7 tys. km dalej. Listy budynków układa procesor dla jednego oka, więc każdy z 59 widoków do
    kostek ma własne listy: jeden widok na klatkę, po ruchu o ok. 180 m;
  - światło jest DOKŁADANE do dawnego. Hologramy i ekrany świecą w kostkach tylko tam, gdzie leżą na bryle; przezroczyste są pominięte.
  - OCENA (użytkownik 2026-12-28): „roznica jest bardzo mala, dawne wrecz wyglada gdzieniegdzie lepiej - moze dlatego ze rting juz mial odpicowywane swiatlo?”. Tak:
    kręgi pod latarniami, łuna podłóg i blask wody są tam dobrane ręcznie, a nowe światło liczy je drugi raz. Przy „Bardzo mocno” plac jest ok. 2 razy
    jaśniejszy, różnica między kręgiem latarni a przerwą spada z 2,2 do 1,6 raza, a ciepły kamień zielenieje od wody. Światła odbitego nie dokładaj do sceny,
    która ma własne odpowiedniki: albo zastąp je, albo zostaw scenę.
    DECYZJA (2026-12-28): „Zostaw dawne”. Ring zostaje przy swoim świetle, a strona ringu w demie służy tylko do porównań.
  Neony jako źródło mają mnożnik (`zrodla`, domyślnie 3, przyciski „Neony oświetlają okolicę”). Test: `tests/swiatloOdbiteRing.test.mjs`
  (wszystkie materiały miasta z `HULLFALL_TESTY_DLUGIE=1`).
- Test `tests/swiatloOdbite.test.mjs` liczy prawdziwy kod karty w Node. Zrzuty: `node scripts/webgpu/swiatlo-odbite-demo.mjs`.
