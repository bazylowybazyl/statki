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
---

# Światło tylko ze źródeł: okręty i ring w nowej grze

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Wygląd kadłuba, cień planet i lampy okrętów: `gra-3d`. Ring: `ring-terra-nova-21`.

Słowa użytkownika (2026-12-24, po locie): „źródłami światła powinny być lampy, neony, źródła światła i oczywiście słońce”, „statki powinno oświetlać wiele rzeczy, pociski, światła ringu, budowli”, „sam ring powinien […] mieć prawdziwe cienie”.

- ZASADA. Jasno jest tam, gdzie świeci Słońce (z cieniem prawdziwych brył), lampa, neon, okno, ekran, silnik, pocisk, wybuch albo tarcza planety w dzień. Stałej jasności „znikąd” materiał nie dostaje: nowa stała w `colorNode` to błąd, a odbicie bez źródła mnoży się przez `ZRODLA`.
- PRZEŁĄCZNIK. F2 → „Światło tylko ze źródeł” (nowe / dawne, na żywo, domyślnie nowe). Jeden uniform dla ringu i okrętów: `ZRODLA.nowe` (`src/3d/swiatloZrodel.js`), pomocnik `zeZrodel(dawne, nowe)`. Czeka na ocenę użytkownika: potem „nowe” zostaje stałą, a dawne gałęzie, wpis i ten plik modułu znikają.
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
