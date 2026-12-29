---
paths:
  - "src/okrety-szkielet/dok/**"
  - "src/3d/dok/**"
  - "src/gra/dok/**"
  - "scripts/blender/dok21/**"
  - "assets/terra-nova/dok21/**"
---

# Dok okrętu w porcie R01 i w stoczni wojskowej: dokowanie, naprawa, wymiana broni, paliwo

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Port i ring: `ring-terra-nova-21`; tor, z którym dok dzieli prowadzenie okrętu:
> `tor-ringu`; wieże: `walka-3d`; zasilanie: `zasilanie-okretu`; kamera: `kamera`.

## Co ma gracz

- Dok działa w portach R01 na ringu Terra Novy, w pochylniach D01 i D02. I przed bramą prosi o stanowisko, potem okręt prowadzi stacja. Uchwyty chwytają burty,
  okręt gaśnie i otwiera się panel z trzema częściami: naprawa, uzbrojenie, paliwo. I odlatuje, ] przełącza części panelu.
- GNIAZDO N1 w stoczni wojskowej (reguła `ring-do-ziemi`) jest strojone pod Veloxa (`fregata-tn`, 167 m) i bierze okręty do 332 × 150 m: naprawa i paliwo jak w R01, bez wymiany broni, bo nie ma tam suwnicy. Z F2 „Miasto wojskowe: dok startowy”
  gra zaczyna się od razu w jego uchwytach, a I odlatuje jak zawsze.
- Rezygnacja i odlot działają zawsze. Broń, która wisi na suwnicy albo na dronach, trafia najpierw na gniazdo, a dopiero potem puszczają uchwyty (rozkaz jest
  zapamiętany, następnych sztuk nikt nie zaczyna). Odlot przerywa naprawę i zostawia to, co już zrobione.
- NAPRAWA: „Napraw wszystko” albo „Tylko układy” (wieże, silniki, dysze, rdzeń razem z tym, na czym stoją). Czas i koszt są podane przed startem.
- BROŃ: panel mówi, co stoi na gniazdach, i otwiera zbrojownię (`src/gra/uzbrojenie/`, reguła `ekrany-gry`). Kilka rodzajów broni to kilka wymian po kolei: panel pokazuje
  „Wymiana 2 z 3” i czas całości, a „Przerwij” i odlot kasują resztę. Pod otwartym ekranem I oraz ] nic nie robią.
- PALIWO: w nowej grze nic go nie zużywa. F2 → „Paliwo”: bez zużycia (domyślnie) / zużywa podróż (tylko warp i hipercruise). Pytanie zadane użytkownikowi,
  odpowiedzi nie ma; rekomendacja sesji: podróż, żeby nikt nie utknął w próżni.
- KOSZT jest tylko pokazany: nowa gra nie ma jeszcze portfela gracza.
- F2, TYMCZASOWE: „Dok okrętu w porcie R01” (`dokOkretu`, przeładowuje) i „Dok okrętu: szybka próba” (`probaDoku`: start przed bramą z uszkodzonym
  okrętem) czekają na ocenę użytkownika. Potem dok zostaje na stałe, a próba znika. „Głośność doku” (`glosnoscDoku`) zostaje.

## Części i ich granice

- RDZEŃ `src/okrety-szkielet/dok/` (czysty, worker): `dok.js` fazy i rozkazy (`miejsca`, `dok`, `napraw`, `stopNaprawy`, `tankuj`, `stopPaliwa`, `bron`,
  `stopBroni`, `paliwo`, `uszkodz`, `start`), `stanowiska.js` wymiary i osie doku, `naprawa.js` harmonogram brygad, `odbudowa.js` zmiany w okręcie, `uzbrojenie.js`
  bronie, barka i droga broni, `paliwo.js`. Migawka `fiz.dokStan`; daleko od doku i bez doku jest pusta.
- OBRAZ `src/3d/dok/`: `ruchDoku.js` (czysty) liczy z migawki macierze maszyn, `dok3D.js` je rysuje. Nic z obrazu nie wraca do rdzenia.
- KLEJ `src/gra/dok/`: `modul.js`, `opisDoku.js` (treść panelu, czysta), `panelDoku.js` (DOM w piśmie, skali i barwach interfejsu, reguła `interfejs-gry`), `stanDoku.js` (przełączniki, zapis, kamera), `dzwiekDoku.js`.
- WYMIARY MA STANOWISKO (`w`, kształt `WYMIARY_R01`): ściany, postój, strefa, prędkości prowadzenia, podajniki, największy okręt. Bez `w` obowiązuje R01. `tylem: true` znaczy jeden wylot: okręt stoi
  dziobem na zewnątrz i cofa się na miejsce. Nowe stanowisko to wpis w `stanowiska.js` i układ sprzętu w `ruchDoku.js`, a nie warunek w fazach.
- `start` (id stanowiska) stawia okręt w zamkniętych uchwytach, zgaszony. Woła go tylko strona na początku gry i przy F9 (`modulDoku.naStart`).
- OSIE DOKU: `d` wzdłuż, od planety w kosmos, `b` w bok, `z` w górę. W doku stoi POCZĄTEK MODELU okrętu, a rama okrętu liczy od środka masy, więc przeliczenie
  zawsze dodaje `com` (`RuchDoku._wPorcie`, `podajnik`).

## Prowadzenie

- Okręt prowadzi ta sama kinematyka co na torze (`prowadz`, `przestawiony`, `pilnujNapedu` z `naped/tor.js`, `dojedz` z `kolejkaToru.js`): ciało dostaje
  prędkość i obrót, nigdy samą pozycję. Każda oś ma własny sufit przyspieszenia. W uchwytach okręt jest duchem i nie ma ciągu.
- ŚCIANY PORTU: osie jadą przez `StrazScian` (`ring/straz.js`, reguła `kolizje-ringu`). Oś, która weszłaby w mur, czeka. Gdy okręt utknie nad murami, leci objazdem
  na innej wysokości i schodzi dopiero przed bramą. Bez drogi oddaje stery z `BRAK_DROGI_DOKU`. Przez to rezygnacja zawsze puszcza okręt w wolnym miejscu, a `naped.zatrzymaj`
  gasi prędkość prowadzenia.
- Każde zejście z doku zostawia okręt włączony (`zdejmijDok`): odlot, rezygnacja, F9, śmierć, przestawienie. Nowa ścieżka też przez nią przechodzi.

## Naprawa = przeszczep

- `przeszczep` daje okrętowi świeży szkielet silnika belek z wpisanymi dzisiejszymi szkodami (węzeł k i belka e mają te same numery co w modelu), a potem cofa
  je na miejscu: węzły prostują się, belki zrastają, części wracają. `zakoncz` przywraca masę i tensor fabryczny co do bitu. Fizyka po naprawie to
  więc fizyka nowego okrętu, a nie łatana stara.
- Część wraca do kadłuba jako rekord lotu z prędkością (`prowadzObiekt`), dlatego obraz jest gładki przy każdej liczbie klatek. Siada dopiero, gdy stoi cały
  szkielet pod nią; wcześniej czeka nad miejscem.
- Harmonogram ten sam na sucho i naprawdę: zapowiedź w panelu to prawdziwy czas. Większe szkody dostają szybszą pracę, nie dłuższą: najwyżej ok. 100 s.
- TRAFIENIE W CZASIE NAPRAWY: ciało ma `noSplit`, bo rozpad zagęszcza magazyny i naprawa pisałaby w cudze węzły. Odcięte kawałki schodzą po pracy. HP płyt
  i rdzenia rośnie przyrostami (nowy ubytek zostaje), a część bez podpory wraca do ściany (`mozna`, `stracone`).
- Prostowanie „do zera” i świeże HP belek dostaje tylko okręt naprawdę cały (`zakoncz`, `pelna`). Powietrze wraca do szczelnego kadłuba, nie po każdej naprawie.
- `naZewnatrz` bierze pokład i dno z mapy kadłuba w danym miejscu. Środek całego okrętu się nie nadaje: nadbudowa Atlasa robiła z pokładu spód i ramiona nie spawały.
- Porównanie z nowym okrętem: silnik sprawdza rozpady co `splitCheckInterval` kroków, więc test wyrównuje rytm obu, zanim porówna szkody.
- Każda zmiana listy płyt w locie albo stanu płyt podnosi `wersjaWolnych` / `wersjaStanu`, inaczej lustro strony się rozjedzie.

## Broń

- Lista wież modelu jest wspólna dla wszystkich okrętów typu. Zmiana broni pisze w KOPII na okręcie (`ok.walka.def`), w rdzeniu i w lustrze tą samą funkcją
  `ustawBron`. Kto pyta o broń okrętu, bierze `wiezeNaOkrecie(ok)`, nie `wiezeModelu(ok.d)`; pamięć podręczna sprawdza `W.wersjaBroni`.
- Nowa wieża dostaje skalę, w której pasuje na tę samą podstawę (`wygladBroni`, `PIERSCIEN`: promień pierścienia rodziny). Nowa rodzina wieży potrzebuje wpisu w `PIERSCIEN`.
- WYMIANA: barka przypływa z nową bronią na łożach. Stara wieża ląduje na wolnym łożu, nowa rusza ze swojego. Baterię główną na pokładzie nosi suwnica portu,
  resztę drony. `drogaBroni` jest wspólna dla rdzenia i obrazu, a test pilnuje, żeby broń nie przechodziła przez kadłub.
- `doZamiany` to jedno sito dla rozkazu, ceny, czasu i poboru mocy w panelu. Gniazdo trafione w kolejce jest pomijane.
- Dok, który znika w połowie wymiany (F9, przestawienie), oddaje broń na gniazda (`porzuc`, pole migawki `dokBron`). F9 zachowuje broń i paliwo
  sprzed chwili (`ScenaSzkieletu._zachowajWyposazenie`, w rdzeniu i w lustrze). Paliwo gracza idzie osobnym polem migawki `paliwo`, także z dala od doku.
- ZAPIS `hullfall.gra.wyposazenie` w localStorage: różnice od wyposażenia fabrycznego po nazwie gniazda i stan paliwa, osobno na okręt. Wpis, który nie pasuje, jest pomijany.

## Obraz

- ZESTAW `assets/terra-nova/dok21/dok21.glb` buduje `scripts/blender/dok21/zestaw.py` (polecenie w nagłówku). Osie części: +X od ściany ku okrętowi. Barwy
  i kody powierzchni jak w porcie R01. Nic nie stoi na posadzce: wózki wiszą na szynach, dolnej (uchwyty, paliwo) i górnej (ramiona).
- Zespół (wózek, cztery człony, głowica…) to jedna siatka z KOŚCIAMI, macierze leżą w jednym buforze. Wszystkie zespoły mają jeden materiał i jeden pipeline. Nowa
  część: wpis w `ZESPOLY` i kość w `ruchDoku.js`.
- Materiał ma światło kadłuba (`zastosujSwiatloKadluba`), lampy portu i cień jego ścian liczony wzorem, bo mapa cienia gry ścian nie zna.
- SUWNICA to zakres indeksów zlewki portu. Na czas pracy zakres gaśnie, a rusza kopia z tym samym materiałem. Plik portu nie jest zmieniany.
  Jej cień na ścianach zostaje w miejscu postoju, na kadłubie jest prawdziwy. Pod chwytakiem wisi ZAWIESIE (`_zawiesie`): pierścień z zaciskami i cztery liny, bo
  sama wieża między szczękami wyglądała na zawieszoną w powietrzu.
- Broń na barce, suwnicy i dronach rysuje partia wież okrętów (`WiezeObraz.wolne`).
- W czasie naprawy próg świateł siatki na kadłubie (liczy się tylko przy dawnym świetle, reguła `gra-3d`) idzie ponad pełne Słońce (`SWIATLO_KADLUBA.swiatlaOd / swiatlaProg`), żeby łuki świeciły na poszyciu. Tor robi to
  samo i w tym samym czasie nie może działać.
- METALE I LAKIERY mają własne kody w alfie barwy (stal, tytan, grafit .44–.48, granat .50, szampan .52), czyta je tylko `materialDoku.js`. Pasy `aqua` świecą
  mocno tylko przy pracy (`iDok.z`), w spoczynku ledwo: krytycy słusznie nie wiedzieli, co jest czynne.
- SPAWANIE (`RuchDoku._robota`): każda osadzona płyta, belka i blacha to spoina, którą ramię obchodzi palnikiem parę sekund; między nimi czeka tam, gdzie zaraz
  siądzie płyta. Spodu pilnują pary dronów. Test wymaga łuku przez większość naprawy.
- RAMIONA wychodzą od ściany tylko na czas naprawy, w spoczynku stoją złożone. Pusty dok po 14 s przestaje się liczyć (`RuchDoku.stoi`).
- W doku znika pas walki i znaki w świecie (`body.w-doku` w `panelDoku.js` i `widac()` interfejsu), a lampy doku nad okrętem świecą mocniej (`modulStoczni.dok.mnoznik`).
- Jasność lamp nad okrętem i łuków zależy od jasności kadłuba (`jasnosc.js`): moc dobrana pod Atlasa przepalała białą Aquilę i jacht.
- KAMERA: ten sam rig co w ringu (`prowadzDok` w `rozpoznajRing`), okiem od strony kosmosu, gdzie nie zasłania jej suwnica. W czasie wymiany
  kadr podchodzi do gniazda i barki (`miejscePracy` → `kuPracy`, `przybliz` w rigu), bo z całego okrętu w kadrze nie widać, co robi suwnica.
- PRZESKOK okrętu (szybka próba, narzędzia) przechodzi przez `kameraNa`: kamera ringu czeka na okręt w `ring.start` i bez tego nie prowadzi aż do klawisza Alt.
- LPM w doku nic nie robi: moduł walki, który stoi na liście przed dokiem, oddaje go, a dok go zjada, więc okręt nie strzela i nie wskazuje celów.

- MAŁE STANOWISKO ma te same maszyny w pomniejszonym układzie (`UKLAD_GNIAZDA`, skala 0,13): grupa obrazu niesie skalę, a `RuchDoku` mnoży metry okrętu przez `m`. Liczby w `ruchDoku.js` zostają
  dzięki temu w metrach R01. Nowa liczba z okrętu (miejsce, wymiar płyty) musi przejść przez `_wPorcie` albo `m`. Siatki zespołów leżą na karcie raz dla obu portów.

## Jak sprawdzić

- `node --test tests/dokOkretu.test.mjs` (rdzeń w prawdziwej scenie z lustrem strony), `HULLFALL_TESTY_DLUGIE=1 node --test tests/dokObraz.test.mjs` (ruch sprzętu na
  prawdziwym przebiegu: szczęki na burtach, palnik przy spoinie, prędkości części, WGSL).
- Gra: `node scripts/webgpu/dok-gra.mjs [--okret atlas|supercapital-tn|supercapital-mars|jacht-tn] [--dok 1]`: cała droga gracza, zrzuty faz, czasy klatek, zapis po F5.
- Bez gry: `node scripts/dok-ujecia.mjs <okręt>`, potem `scripts/blender/dok21/ujecie.py` (układ maszyn w prawdziwym porcie, na procesorze).
- Hak `__gra.dok`: `stan()`, `dane()`, `opis()`, `akcja(nazwa, wartosc)`, `rozkaz(nazwa, dane)`, `ustaw(dok, d)`, `obraz()`, `zapis()`.
