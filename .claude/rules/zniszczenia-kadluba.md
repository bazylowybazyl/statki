---
paths:
  - "src/3d/damageFx/**"
  - "dema/zniszczenia-webgpu.html"
  - "dema/zniszczenia-webgpu.js"
  - "dema/damage-fx-demo.html"
  - "tests/damageFx.test.mjs"
  - "src/okrety-szkielet/wnetrznosci/**"
  - "src/gra/wnetrznosci/**"
  - "src/3d/wybuchReaktora/**"
  - "tests/wnetrznosciRdzen.test.mjs"
---

# Efekty zniszczeń kadłuba: rozszczelnienie, silnik, hardpoint w dwóch stylach; „wnętrzności” okrętu w nowej grze

> STAN 2026-12-13: opis wpięcia w starą grę jest historyczny (tag `checkpoint-stara-gra-2026-12-13`); nowa gra — `docs/PLAN-nowa-gra-3d.md`.

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.

## Nowa gra: „wnętrzności” okrętu (2026-12-14)

- Bellator z F2 „Grodzie Bellatora” (domyślnie włączone, przeładowanie) korzysta z zestawu `pancernik-tn-grodzie`.
  Pole `rdzen` w obu `plyty.json` ustala środek komory (22, 0, −13,5). Promień 26 i 900 HP są w `RDZENIE_MODELI`.
  Wyłączenie przywraca środek z tabeli (14, 0, 25). Obręcze na grzbiecie są osprzętem. Tunel przechodzi przez kanał w pierścieniach.
  `wnetrznosci/moduly.js` odczytuje `d.moduly` (bez wpisu `null`). Kolejność `RODZAJE_MODULOW` wiąże rdzeń z obrazem.
  `obiekt` i `gniazdo` (−1 bez broni) to indeksy części, `srodek` jest w P0, `wymiary` są pełne. Każdy moduł lub odcinek
  tunelu odrywa się w całości. Klasa `modul` nie zwiększa nośności i nie zmienia obrysu taranu. Efekty trafień należą do obrazu.
  Generator i kontrola w `scripts/blender/grodzie_bellator/README.md` oraz `tests/grodzieBellatora.test.mjs`.

- DEKOMPRESJA okrętu z pomieszczeniami (dziś jacht: `przedzialy` w `plyty.json`): zdarzenie OTWOR, ciśnienia w migawce, mgła, lód
  i drobiazgi, porwani ludzie — reguła `jacht-tn`. Okręt bez `przedzialy` liczy powietrze jak niżej (WYRWA).

- Słowa użytkownika: „»wnętrzności« statków — rdzeń, silniki oraz dym (ten co był wcześniej, jak statek ginął) / Myślę też,
  że trzeba dodać rozszczelnienie”; skład: „tak z urwanym stanowiskiem broni, ale bez prądu z rdzenia”; styl: „gaz nie impuls”.
- RDZEŃ (czysty, worker; `src/okrety-szkielet/wnetrznosci/`, na scenie `sc.wnetrznosci`, stan okrętu `ok.wn`): `dane.js` —
  komora reaktora na model (`RDZENIE_MODELI`, jednostki gry w układzie modelu → rama P0; z bez wpisu — środek kadłuba z mapy
  wysokości; Atlas pod wieżą rufową, Bellator bez grodzi — części `czesc__rdzen`, Iron Skull x −70, okręty Marsa — tabela (reguła `superbronie-gry`), frachtowiec w maszynowni
  x −180, Custos i Hasta między kołami bębna z raportu Blendera, model bez wpisu — automat). W pancerniku, niszczycielu
  i fregacie Terra Novy środek rdzenia leży w osi pierścieni `systemy__reaktor` z Blendera. Szkielet komory
  (`KOMORA`: belki w kuli 1,6 r, najmniej 16 najbliższych), silniki
  (`czesc__silnik-*`: waga = masa części, ramię Y). U Custosa i Hasty siatka silników obejmuje też bęben i kopuły,
  więc eksport wyróżnia tylko bloki zawierające wyloty MAIN (Custos 2, Hasta 4). `wnetrznosci.js`:
  - OKRĘT ŻYWY (`zywy`): gracz niezniszczony albo NPC działający. Rdzeń, wyrwy i stanowiska — tylko żywe: okręt ginie RAZ
    (wrak po rozpadzie nie wybucha reaktorem — rozstrzygnięcie prowadzącej 12-14; wrak z trybu „wraki” też milczy).
  - Przy rozbiciu o Planetę 21 `uderzenieWGrunt` stosuje impuls lokalny w punkcie kontaktu
    lub mocowaniu podpory albo klapy. Silne uderzenie wyzwala raz ścieżkę rdzenia, słabsza
    katastrofa jedno zdarzenie śmierci. W obrazie detonacji gracza przy powierzchni rozmiar
    świetlnej kuli zależy od rozmiaru wybuchu w komorze, a gaz wytraca pęd. Zasięg fizycznej
    fali, zwykła walka i wybuchy innych okrętów pozostają wspólne. Szczegóły w regule `naped-gry`.
  - ZDERZENIA „KRUCHE” (2026-12-21; słowa użytkownika: „silnik fizyczny sprawia, że duże statki są sztywne i ciężko je
    zepsuć […] niszczenie Atlasa lub Mars vs Atlas trochę kuleje”, „jak spadam Atlasem, to powinienem się epicko
    roztrzaskać, a mam jakieś spowolnione, dziwne efekty”). Wariant sceny `ScenaSzkieletu.zderzenia`: 'kruche' (gra) |
    'sztywne' (dawne — domyślne w rdzeniu: testy, dema, narzędzia bez rozkazu); rozkaz workera `zderzenia(t)`
    (`ustawZderzenia` — w biegu, przeżywa reset), opcja konstruktora `zderzenia`. PRZEŁĄCZNIK TYMCZASOWY w grze (F2, na
    żywo, moduł wnętrzności): „Zderzenia dużych okrętów” kruche (nowe) / sztywne (dawne) — czeka na ocenę użytkownika
    (czy zostają i jak mocno; potem wpis i dawny wariant znikają). Trzy części:
    1) `ZDERZENIA_KRUCHE.sufitBelek` 1,25 (`scena.js`): twardość okrętu mnoży granice uplastycznienia i zerwania BELEK
    najwyżej tyle razy (`OkretSzkieletu.wytrzBelek`) — przy twardości 4 granica zerwania wychodziła ponad 100%
    odkształcenia i zgniot nie zrywał belek nigdy. Twardość dalej działa siłą: podział zgniotu pary, HP belek i płyt od
    broni, mocowania płyt. 2) `twardoscPary` 1: w styku okręt ↔ okręt (`StykOkretow._rozwiaz`) pancerz obu stron dzielony
    przez max(1, słabsza twardość pary / 1) — dwa superokręty gniotą się jak dwa pancerniki, para z okrętem słabszym bez
    zmian (Atlas ↔ Bellator: Atlas dalej bez draśnięcia). 3) GRUNT PLANETY: `rozpad` nie ścina prędkości
    (`ROZBICIE_KRUCHE` w `wrakPlanety.js`: `ped`, `oporGruntu`, `gaszenieObrotu`, `pancerzGruntu`), `_wrakGracza` nie
    przycina jej do limitu bojowego, udar pierwszego styku jest miejscowy (`WNETRZNOSCI.gruntUdar`), a przy v > 110 okręt
    ginie BEZ zdarzenia i reaktor wybucha dopiero, gdy komora dojdzie do gruntu (po wodowaniu — do lustra wody), pęknie
    albo minie czas dolotu (`_rdzenCzeka` / `_rdzenPrzyGruncie`, `gruntDolot`, `gruntNajpozniej` 2,5 s; stan `ok.wn.gruntDo`).
    Wolne rozbicie (v ≤ 110) — jak dawniej. Taran okrętu tej samej klasy dziobem zabija taranującego (utrata nośności).
    Liczby przed / po: `docs/nowa-gra/ZDERZENIA-duzych-okretow-2026-12-21.md`; testy `tests/zderzeniaKruche.test.mjs`
    (długie — `HULLFALL_TESTY_DLUGIE=1`); próby w Node przy strojeniu: `node scripts/okrety-taran.mjs [--cel
    supercapital-mars --v 150,400]`, `node scripts/okrety-rozbicie.mjs [--scena nurkowanie,plasko]` (`--zderzenia
    sztywne` — dawne prawo). Scena `rozbicie` narzędzia `atlas-planeta21.mjs` nurkuje strzałką ↓ sprzed zmiany na drążek
    (↑ = dziób w dół) — do poprawy w narzędziu.
  - KOMORA W BIEGU: środek z BIEŻĄCYCH belek komory (przesunięcie środka belek od spoczynku, `srodekBelek`); komora, której
    belki w większości nie są w ciele głównym (kadłub pękł) — nietrafialna.
  - KADŁUB (`ocenKadlub`, decyzja użytkownika 2026-12-18): kilka celnych salw Yamato po zdjęciu tarczy wystarcza do
    wyłączenia okrętu z walki. Rakiety otwierają pancerz. Trafienie reaktora może skrócić walkę.
    `ok.wn.kadlub` to pozostały zapas nośności od 1 do 0. Ubytek = utracony udział HP widocznych belek / 0,20
    + utracony udział HP płyt / (2/3). Liczy się uszkodzenie częściowe. Zerwane, odparowane i odcięte elementy
    tracą całą wartość raz. Osprzęt i ukryte stężenia nie zwiększają puli. Przeliczenie po trafieniu, oderwaniu,
    zerwaniu lub zmianie ciał. Przy zapisie częściowych obrażeń poza trafieniem ustaw `ok.wn.kadlubBrudny`, jeżeli
    istnieje stan wnętrzności. Przy zerze okręt staje się wrakiem z powodu utraty nośności, ze zdarzeniem `SMIERC`.
    W kroku wnętrzności zniszczenie rdzenia ma pierwszeństwo przed oceną nośności. Pomiar w `docs/nowa-gra/KADLUB-2026-12-18.md`.
    Ten sam wzór w strefach kadłuba liczy `strefy.js` dla okrętu na pasie walki (reguła `interfejs-gry`): zmiana wzoru = zmiana
    obu, zgodność pilnuje `tests/hologramOkretu.test.mjs`.
  - CO NISZCZY RDZEŃ: energia pocisku po trafionej płycie I po belkach na torze PRZED komorą (`belkiStrzalu(…, tRdzen)` →
    `przyRdzeniu`; ten sam tor i ta sama pamięć HP belek co cięcie szkieletu); wybuch rakiety — obrażenia z zanikiem MINUS
    HP belek na odcinku punkt trafienia → środek komory (`_przezSzkielet`, bez cięcia), liczony RAZ (większe z toru
    i wybuchu). Rakieta Cruise nie przebija po torze, a wewnętrzna fala jest osłabiona (`falaWewnatrz`).
    Zerwanie ≥ 50% belek komory także niszczy reaktor. Hak w `ScenaSzkieletu._trafienie`.
  - ŚMIERĆ OD RDZENIA: od razu (`ok.zniszczony`, `dzialajacy = false`, powód „rdzeń reaktora”) + WYBUCH REAKTORA w symulacji
    jako FALA w 3 krokach od środka (`_fala` → `_impuls` w pasmach promienia: belki w promieniu max(3,2 r, pół szerokości
    kadłuba) pękają z zanikiem — kadłub pęka w poprzek; płyty i części w 0,65 tego promienia odlatują od komory JAKO PŁYTY
    (lot `StanPlyt`); węzły — pchnięcie promieniste w pierwszym kroku). Impulsy bez alokacji: maska belek okrętu
    i `ModelSilnik.zerwijBelkiMaska` (nie `belkiStrzalu` / `zerwijBelki` — tablice i `Set`).
  - PŁYTY W LOCIE A KOSZT: każda śmierć dokłada setki płyt (~10 µs na płytę na krok w zderzeniach). Z wnętrznościami
    `StanPlyt.zderzeniaDoS` = 6 s (`odlamkiZderzeniaS`). Po 6 s od oderwania, odbicia lub powrotu fali płyta leci
    z rekordu analitycznego bez zderzeń. Wyłączone / demo — Infinity.
  - POWRÓT FALI bomb i rdzenia (`plyty/powrotFali.js`, `StanPlyt.powrotFali`) działa tylko na swobodne odłamki.
    W chwili przecięcia zmienia prędkość promieniową oraz obrót zależnie od rozmiaru. Jeden bit na falę, jeden impuls
    na odłamek i falę. Nowy odcinek lotu wędruje do obrazu zwykłą migawką, również dla starego odłamka.
  - ŻAR PANCERZA (`partia.js`) na twardych krawędziach fazy. Kanał 15 rekordu lotu to czas oderwania względem
    `tBazy` (dla części −1e6). Chłodzenie biel → pomarańcz → ciemna czerwień trwa 3,2–4,7 s od oderwania,
    odbicia i powroty nie zerują wieku. Sprawdzenie w `tests/powrotFali.test.mjs`.
  - ŚMIERĆ PRZEZ ROZPAD (`ocenRozbicie` lub `ocenKadlub`, także GRACZ — tylko z wnętrznościami): `smierc` → zdarzenie. Gracz zniszczony
    (`ScenaSzkieletu._wrakGracza`, raz): dysze i stery gasną, automat napędu staje (`resetuj` — skok, ładowanie,
    hipercruise, TRAVEL TO; gracz przestaje być duchem), prędkość przycięta do limitu bojowego; potem bez lotu (wrak
    dryfuje), broń zablokowana (`walka.js`: spust, automat wież, salwa rakiet — `salwaRakiet` odmawia, salwa w toku urwana),
    pole tarczy gaśnie (`_poleIstnieje`), AI go nie celuje (`mozg.js`); F9 — okręty od nowa. Pocisk zatrzymany na polu
    tarczy nie dochodzi do `_trafienie` — ani do rdzenia, ani do wyrwy (test). Urwane stanowisko zeruje cele automatu
    wieży (`rakC`, `celA`) i wypada z grup i licznika wyrzutni salwy (żywe wieże).
  - SILNIKI: część oderwana / rozbita / na odciętej części = bez ciągu. `ciagLotu(ok, s)` → model lotu (`lot.js`: `s.ciag`
    mnoży ciąg główny, WSTECZNY i HAMULEC, `s.znosCiagu` — składowa w bok, `s.momentCiagu` — moment po sterach z sufitem
    min(0,8; 0,9 · obrotK) × obrót tabeli — stery zawsze przeważają, `s.obrotK` — obrót × (0,6 + 0,4 · udział)); GRACZ skręca momentem dysz (reguła
    `naped-gry`, „Obrót kadłuba z dysz”), więc mnożnik `obrotK` dotyczy AI i trybu dawnego, a sufit momentu liczy się od jego całych dysz zamiast od tabeli. Udział
    < 0,3 (`progNapedu`) — automat napędu gracza nie startuje skoku ani hipercruise'u (`NapedGracza.ustawBlokadeSilnikow`
    z `wpiecie.js`; trwające przerwane, komunikat `BLOKADA_SILNIKOW` nad taśmą broni; linia HUD modułu). Gracz (scena) i NPC (pilot AI — ten sam model; poprawia kurs sterami, nowego
    mózgu nie ma). Domyślne pola lotu = dawny lot bit w bit.
  - ROZSZCZELNIENIE (bez ciśnienia i przedziałów): płyta (nie część) oderwana w kroku nad wnętrzem (mapa wysokości pod płytą
    > 14 j.) → zdarzenie WYRWA z normalną od osi przekroju; zapas powietrza okrętu 1 − 0,15 na wyrwę, ≤ 2 czynne na okręt (7 s), ≤ 6 czynnych w całej
    bitwie, odstęp 1,5 s na okręt, ≤ 2 na krok. Okręt zniszczony — bez wyrw.
  - URWANE STANOWISKO: wieża przestaje żyć (`walka.js` `_wieze` → `stanowisko(ok, w, B)`) → mały impuls przy czopie
    (promień 22 j. × skala wieży) i zdarzenie z rodzajem (`rodzajStanowiska`: rakiety → rakiety, plazma / wiązki → ogniwa,
    szyny / działka / reszta → naboje — Tempest strzela pociskami z magazynu; decyzja sesji 12-14), odstęp 0,4 s; okręt
    zniszczony — bez (setki wież giną w wybuchu reaktora). Zerwane rakiety — sam obraz, bez obrażeń.
  - ZDARZENIA kroku `TYP_WN` (RDZEN, SMIERC, SILNIK, WYRWA, STANOWISKO) — rekord `ZD_WN` (12 liczb, świat fizyki), stan
    okrętu `STAN_WN` (rdzeń, ciąg, silniki, powietrze, zniszczony, kadłub) — migawka `wn` (`zbierzWnetrznosci` / `zastosujWnetrznosci`
    → lustro `ok.wnStan`, `ok.zniszczony`, `sc.wnetrznosci.zdKroku`; pakiet tylko przy zmianie stanu, przełącznika albo
    przy zdarzeniach — lustro trzyma ostatni). Reset sceny czyści zdarzenia (`poczatekKroku`). Rozkazy `wnetrznosci(wl)`
    (przeżywa reset) i narzędziowy `zniszczRdzen(id)`; rdzeń domyślnie WYŁ. (testy, dema), gra wysyła stan przełącznika
    przy starcie i po resecie. Krok bez alokacji (test; bez `performance.now` — w Node alokuje).
- STRONA (`src/gra/wnetrznosci/`, w `MODULY_GRY` po walce): przełącznik w grze „Wnętrzności okrętu” (wł. / wył., na żywo),
  linia HUD (gracz zniszczony, rdzeń, silniki), uwagi na pasie walki i opis celu (rdzeń %, silniki n/m, „Okręt zniszczony”).
  `kolejkaWybuchow.js` (czysta): opóźnione wybuchy po OBIEKCIE okrętu lustra, czyszczona przy resecie (F9 — czas fizyki od
  0, id od 1); `ObrazWnetrznosci.poResecie` gasi też emitery efektów zniszczeń starych okrętów (pośrednik `removed`).
  WYBUCH REAKTORA (12-16, wzór z Nexus: The Jupiter Incident — `docs/nowa-gra/WZOR-wybuch-nexus-2026-12-16.md`, zlecenie
  i kontrakt modułu `docs/BRIEF-wybuch-reaktora.md`): `wybuchReaktora(…)` w `obraz.js` oddaje zdarzenie klejowi
  `wybuchReaktora.js` (lista `AUTORZY` — kolejny autor = jeden wpis; trwające wybuchy przechodzą do wybranego autora z tym
  samym czasem i ziarnem; dryf z prędkością okrętu z chwili detonacji). Moduł Fable `src/3d/wybuchReaktora/fable/`: `profil.js`
  (czysty: STROJENIE, krzywe czasu z pomiaru wzoru, palety, wiersze bufora, lustro CPU światła), `materialy.tsl.js`
  (jeden bufor storage wierszy, wzory cząstek z haszu numeru i ziarna — bez atrybutów instancji), `szum.js`, `index.js`.
  KOLEJNOŚĆ (decyzja użytkownika 2026-12-16 po obejrzeniu: „najpierw powinniśmy zobaczyć falę uderzeniową / okrąg / coś
  w stylu bomby Boba Fetta […] i chwilę po fali najpierw »kulę« środkową i to, jak statek się tam rozpada, a potem flash
  i mocne światło”; plateau, chmurę i stygnięcie chwali — nie ruszać): 0–0,1 s zapaść do punktu (soczewka do środka z puli fal
  bomb), 0,1–1,3 s cienki DYSK fali. Każdy wybuch losuje przy detonacji własną płaszczyznę
  (`normalnaDysku` w `start`). Dysk rozszerza się w niej bez kołysania i obrotu. Kamera zablokowana widzi go pod kątem,
  z boku widać linię. Refrakcja na krawędzi korzysta z własnej siatki DIST. 0,3–1,3 s KULA plazmy z prawdziwymi płytami jako sylwetkami (tył kuli rysowany za okrętem), kadr
  ciemny; błysk po `STROJENIE.blyskPo` 1,3 s i dalej przebieg wzoru. Krzywe od detonacji — lista `OD_DETONACJI`, reszta od błysku;
  tabela barw wzoru liczy się od błysku. Przy błysku pierścień twarzą do kamery to ledwie ślad (jedyną wielką falą jest dysk).
  AGENT: numer wybuchu we fragmencie tylko przez `numerWybuchu` (varying całkowity, płaski), indeks bufora zaokrąglany —
  zwykły varying float dał pasy na drugim wybuchu (zgłoszenie użytkownika, test pilnuje).
  Zasady obrazu: jedna liczba (prima) prowadzi barwę od brązu do kremu, biel osobno; światło ma krycie tła rosnące
  z jasnością i dwie warstwy zasłony PRZED wybuchem z głębią rozsianą na piksel (okręt wchodzi w blask bez linii cięcia);
  CIEŃ rysowany przed światłem gasi wrak i płyty przed środkiem — sylwetki; chmura to marsz po kuli z guzami Worleya w dwóch
  skalach, głębia między środkiem a powierzchnią; wszystkie koła liczone jako brzeg KULI (zgodne z falą refrakcji z boku
  szerokiego kadru); bloom gry słabnie w zalaniu (`STROJENIE.bloom`), inaczej biel zjada sylwetki. Skala czasu (L / 600)^0,25.
  Fala refrakcji: `ctx.impulsReaktora(…, dane)` — zapaść, powrót z ruchem blach i słaby front przy błysku, bez dawnego błysku,
  drobin i prześwietlenia.
  PROMIENIE („wybuch powinien oświetlać tak jak słońce — robić raysy”, 12-16; `src/3d/wybuchReaktora/promienie.tsl.js` — GPU,
  `promienieProfil.js` — poziomy i rachunki): technika smug Słońca, cień z prawdziwych sylwetek, nie szum po kącie. Kwad
  znacznika (`utworzKwadPromieni`, płytki lej: w źródle płaszczyzna środka, w bok cofa się do 1,3 L — płaska przecinała
  kadłub okrętu stojącego obok) przesuwa alfę tego, co za wybuchem; 2 kernele w passie compute bloomu (maska biegunowa 1024 × 96,
  światło źródła wzdłuż kąta = jasność sceny w kuli / chmurze × zasłony), w „uber”: cień gasi część piksela pochodzącą z zalania,
  w świetle dochodzi mgiełka barwy zalania. Siła, promień źródła i zasięg w czasie — krzywe `prom*` w `fable/profil.js`
  (długości w L). Jedno źródło naraz (`przejscieZrodla`: stare gaśnie, potem nowe narasta). Core3D bierze zgłoszenie klatki
  `Core3D.promienieWybuchu`; bez wybuchu kernele nie idą. ŚWIATŁO NA KADŁUBACH: do dwóch źródeł w haku `swiatloKadluba.js`
  (`SWIATLO_WYBUCHU`, `ustawSwiatloWybuchu` — klej podaje `kadluby` modułu, miejsce względem oka), bez bramki cienia ciał,
  krzywe `kadl*`, moc `STROJENIE.kadluby`; bryły belek go nie biorą. Przełącznik „Promienie wybuchu” (`promienieWybuchu`:
  wyłączone / zwykłe / mocne) czeka na wybór siły. Sprawdzenie: `node --test tests/promienieWybuchu.test.mjs`, scena
  `wybuchReaktora` z `--wrPromienie 1` (świat leci naprawdę; `--wrMaska 1` — podgląd maski, `--wrBurty 1` — bez światła na kadłubach, `--wrPomiar N` — koszt promieni).
  PRZEŁĄCZNIKI TYMCZASOWE: „Wybuch reaktora” (`wybuchReaktora`: nowy — Fable / dawny) i „Barwa wybuchu reaktora”
  (`barwaReaktora`: pomarańczowa / zielona / błękitna) — czekają na wybór autora (dojdą wersje Astry i Gemini) i barwy; potem
  wpisy i przegrane wersje znikają. Sprawdzenie: `node --test tests/wybuchReaktora.test.mjs`, scena `wybuchReaktora` narzędzia
  (`--wrSzybko 1` — przewijanie na zatrzymanym świecie, `--wrPoczatek 1` — dysk i kula, `--wrTrzy 1` — trzy wybuchy naraz); hak `__gra.wnetrznosci.reaktor.zamroz(s)`;
  liczby — `docs/nowa-gra/WYBUCH-reaktora-fable-2026-12-16.md`. Wariant DAWNY i pozostałe wybuchy: GAZ (`createExplosionFactory`, opcja `z` — kamery 3D: domena, źródła, żar na prawdziwej
  wysokości; hak `muzzleGas` WeaponFx zdejmowany — walka bez gazu z luf jak dotąd): RDZEŃ — `capital` (0,17 L, ≤ 240) + `cut`
  wzdłuż osi po 0,28 s + 2 × `escort` w płytach. Wyłącznie główna detonacja reaktora przekazuje punkt komory
  przez `ctx.impulsReaktora` do puli poświat i fal DIST (F2 „Wybuchy bomb i reaktorów”, reguła `walka-3d`, „Bomby”; przy
  nowym wybuchu ten przełącznik steruje tylko falami refrakcji).
  ŚMIERĆ — `capital` w środku (0,13 L, ≤ 180; drugi wybuch w tej samej domenie gazu dokarmia
  ogień — biała kula przez sekundy) + 3–4 wtórne `cruiser` /
  `escort` w losowych płytach przez ~2 s (punkty w ramie M — jadą z wrakiem). Efekty zniszczeń z dema (`DamageFx`, styl
  „Gaz”) na pośredniku encji okrętu (układ gry, poza z ramy obrazu co klatkę): `breach` (WYRWA), `engine` (SILNIK —
  lanca i wyciek), `hardpoint` (STANOWISKO, odmiana z rekordu).
- WYSOKOŚĆ W FASADZIE (`damageFx.js`, gra 3D): opcje `lz` (wysokość punktu względem z encji, do nośnika) i `dz` (pion
  normalnej / wydechu: `KIERUNEK_PIONU` w `recipes.js` — `E()` wpisuje go w paczkę); zerwane rakiety lecą na wysokości
  stanowiska tylko przy zdarzeniu z `lz` (`slot.zWys`). Bez opcji — płaszczyzna gry jak dawniej (test `damageFx`: paczki
  z pionem i wysokością nośnika; bez nich — kierunek w płaszczyźnie i dawna warstwa).
- Sprawdzenie: `node --test tests/wnetrznosciRdzen.test.mjs tests/wnetrznosciStrona.test.mjs`; strona `node
  scripts/webgpu/gra-zrzuty.mjs --sceny wnRdzen,wnRozpad,wnSilnik,wnWyrwa,wnStanowisko,wnGracz,wnKoszt --out .tmp/gra-wn`
  (`wnGracz` — śmierć gracza w hipercruise'ie i w ładowaniu skoku); `--sceny odwrotProby [--proby 10]` — odwrót AI pod
  ciągłym ogniem (Tempesty / Yamato, ile prób kończy się ucieczką, ile śmiercią). SCENY NARZĘDZIA, które mierzą ŻYWEGO
  wroga, nie celują w Bellatora w [40, 0, 10] (brzeg komory — Yamato zabija rdzeń w ~3 trafieniach), tylko w
  `DZIOB_BELLATORA`; tryb „wrak” w trakcie sceny to błąd z powodem, nie „wyjście z odwrotu”. Pomiary i liczby:
  `docs/nowa-gra/WNETRZNOSCI-2026-12-14.md`.
- Znane braki: analityczne źródła refrakcji w perspektywie się nie rysują (działają siatki DIST, w tym fala reaktora — reguła `gra-3d`); emitery
  efektów zniszczeń nie gasną z płytą pod sobą (gasną z okrętem usuniętym / po czasie); wydech MAIN okrętów w nowej grze
  nie istnieje — zniszczony silnik nie ma czego gasić; brak przeszkód gazu z kadłubów (dym przenika przez wrak).

## Stan

- Zamówienie użytkownika (2026-11-25): odnaleźć stare demo zniszczeń („silnik, kadłub, powietrze”), „odpicować” efekty, potem wdrożyć do gry. Stare demo to `dema/damage-fx-demo.html` (WebGL, GLSL, three z CDN — do gry nie wchodzi): urwany hardpoint z odpalającą się amunicją, rozerwany silnik, rozszczelnienie poszycia z upustem powietrza.
- Nowa wersja powstaje element po elemencie, każdy do oceny użytkownika przed następnym: **1. rozszczelnienie z upustem powietrza — zrobione** (użytkownik po obejrzeniu: „tak, rób silnik” — bez uwag); **2. silnik (utrata kontencji dyszy MAIN) — zrobiony** (użytkownik po obejrzeniu: „okej, teraz hardpoint” — bez uwag); **3. hardpoint (urwane stanowisko broni, trzy odmiany wg zawartości) — zrobiony, czeka na ocenę**. Po ocenie hardpointu — wpięcie w grę (sekcja niżej).
- **Dwa style obrazu** (użytkownik 2026-11-25 po hardpoincie: „czemu wszystko zrobiłeś w jednym stylu? dorób jeszcze inny styl — dodaj inny styl do dema, może kompletnie inne efekty”): **„Gaz”** (`gaz`, domyślny — długie strugi mgły, ognia i plazmy z puli „gaz w próżni”) i **„Impuls”** (`impuls` — krótkie zdarzenie ze światła, refrakcji, iskier i łuków, potem cisza z uszkodzeniem widocznym na kadłubie; bez strug gazu). Te same trzy zdarzenia, ten sam interfejs fasady; w demie przełącznik. Do nowej gry idzie „Gaz” (decyzja użytkownika 2026-12-14: „gaz nie impuls”) — sekcja „Nowa gra”; „Impuls” zostaje w demie.
- Moduł `src/3d/damageFx/` stoi na infrastrukturze gry (krok `Core3D.fx`, początek pul, nośnik, siatka świateł, pule efektów broni), ale gra go nie importuje — wejście to wywołania wprost z dema `dema/zniszczenia-webgpu.html` (szkielet jak `dema/naprawa-webgpu`: Core3D, Atlas na belkach, mapa ran).
- Gra dziś: utrata wieży (`markHardpointDestroyed`, `index.html`) i dyszy (`stepEngineDamage`, `src/game/engineDamage.js`) nie mają żadnego efektu obrazu; upust powietrza ma tylko baza piratów (`pirateBaseVents3D.js` na banku `Fx3D` — kłęby, reguła `baza-piratow`); okręty nie mają modelu ciśnienia ani przedziałów.

## Moduł `src/3d/damageFx/`

- `ventModel.js` — ciśnienie upustu p(t) w zamkniętej postaci od czasu od rozszczelnienia (bez three, bez stanu gry): wyrzut w pierwszych ~0,2 s, spadek wykładniczy (τ = czas / 3), 0–2 skoki („puszcza kolejna gródź”), trzepotanie, krztuszenie pod koniec. Efekt dostaje jedno zdarzenie z ziarnem i sam odtwarza przebieg — bez stanu przesyłanego co klatkę.
- `gasJet.js` — pula „gaz w próżni” (`GasJet`): porcje lecą balistycznie (tor analityczny w shaderze, kernel tylko przy narodzinach), jeden rysunek, mieszanie „nad” (premultiplied). Rodzaje: `JET.MIST` (mgła — porcja wydłużona wzdłuż lotu, krycie spada z kwadratem rozmiaru, czyli stała „masa”; kolor pod progiem bloomu), `JET.ICE` (kryształki — punkt nie mniejszy niż `minPx`, błysk co obrót, HDR) i `JET.PLASMA` (te same włókna, ale świecą same: barwa z żaru — gorąca → pośrednia → chłodna, żar narodzin wyższy przy osi stożka, stygnięcie wykładnicze). Paczki i pierścień — klasa `Pool` z `src/3d/weapons/gpuFx.js` (ten sam układ paczki; znaczenie pól dla tej puli w nagłówku pliku).
- `recipes.js` — rozszczelnienie: `breachBlast` (chwila zero: zimny błysk, iskry wzdłuż szczeliny, wyrwane płyty, krótki ogień w tlenie, fala samej refrakcji) i `ventStep` (co klatkę: igła u wylotu, struga, obłok wyrzutu, lód, szczątki wysysane strumieniem, refrakcja u wylotu, łuna wnętrza w siatce świateł, szarpnięcie grodzi); silnik: `engineBlast` (błysk w barwie silnika, fala refrakcji, pierwsza porcja lancy, stopiony metal wzdłuż osi i wieńcem, rozżarzone odłamki dzwonu, wyładowania) i `engineStep` (lanca ~0,4 s → wyciek kilka sekund na modelu ciśnienia upustu, z wędrującą osią i dwoma bocznymi wytryskami z pęknięć osłony → dopalanie: stygnące smużki, nawroty, wyładowania; światło w siatce i żar na mapie ran przez `ctx.stamp`). Iskry, odłamki, błysk, łuki i refrakcja idą do pul efektów broni (`WeaponFx.gpu`).
- `recipes.js` — hardpoint: `hardpointBlast` (błysk, fala refrakcji, krótka kula ognia z włókien we wszystkie strony, iskry dookoła, szczątki wieży — trzy duże bryły i drobnica, ciemny dym), `hardpointStep` (zaplanowane „strzały” `v.pops` + pochodnia przez czas odpalania `v.cook` + tlenie do `v.dur`) w trzech odmianach `HP_KIND`: `KINETIC` — naboje: przy każdym strzale smugowce na wszystkie strony (iskry puli broni z prędkością pocisku, bez oporu), pochodnia ognia z magazynu z ciemnym dymem, spóźnione strzały w tleniu; `ENERGY` — ogniwa: wyładowania z łukami po kadłubie, fioletowy wyciek plazmy, iskry jonowe, bez dymu; `ROCKET` — głowice (większe wybuchy z odłamkami) i rakiety zrywające się z wyrzutni (`rocketStep` / `rocketPop`: płomień, jasnoszara smuga, światło, czasem wybuch na końcu lotu).
- `damageFx.js` — `hardpoint(encja, x, y, nx, ny, { kind, radius, cook, duration, seed })` (gniazdo i kierunek „na zewnątrz”; plan strzałów i rakiet losuje fasada — `planHardpoint`); zerwane rakiety prowadzi fasada jako obiekty w świecie gry (start z prędkością punktu kadłuba, potem bez nośnika: silnik pcha wzdłuż kursu, kurs szarpie co 0,12–0,4 s), najwyżej `HP_ROCKET_CAP` na stanowisko. Wieżę zdejmuje gra — moduł dokłada tylko obraz.
- `damageFx.js` — fasada `DamageFx`: `breach(encja, x, y, nx, ny, { radius, duration, fire, seed })` (świat gry; normalna na zewnątrz) i `engine(encja, x, y, dx, dy, { radius, palette, leak, duration, seed })` (wylot dyszy i kierunek wydechu; barwy plazmy z palety strugi MAIN okrętu — `engineFx.mainPalette`, `src/data/engineFx.js`); emitery przypięte do kadłuba (punkt i kierunek w układzie encji, wzór `WeaponFx._burn`), krok `Core3D.addFxStep` „zniszczenia”, wpis rozgrzewki, wspólny budżet porcji ponad `VENT_FULL_RATE` upustów w kadrze, strojenie `DamageFx.look`. Strugę zniszczonej dyszy gasi gra (flaga `thruster.__destroyed`) — moduł dokłada tylko obraz utraty kontencji.

- `recipesImpuls.js` — styl „Impuls” (te same pola slotów co receptury stylu „Gaz”; z puli gazu bierze tylko kryształki lodu `JET.ICE`, reszta to pule efektów broni, siatka świateł i źródła zniekształceń klatki przez `ctx.distort()` → `Core3D.fxDistortion()`): rozszczelnienie — `breachPulse` (zimny błysk, fala refrakcji, obłok kondensacji z oparu `K.VAPOR`, wybuch szronu ~1800 kryształków wachlarzem) i `ventPulseStep` (wąski, gęsty strumień migoczącego lodu; refrakcja z kierunkiem płynąca z prądem — `heat` ze `stretch`; „tchnienia” co 0,13–0,7 s: obłok, wachlarz szronu, mały pierścień refrakcji, zimny błysk na poszyciu — licznik w `v.distAcc`); silnik — `enginePulseStart` (jądro kurczy się przez `PULSE_COLLAPSE` = 0,22 s) i `enginePulseStep` (zapaść: implozja refrakcji i łuki zbiegające do dyszy → błysk RAZ, `v.phase`: jądro, duża poświata w barwie silnika, fala refrakcji z echem, iskry jonowe dookoła, stopiony metal dyszą → przepięcie: czoło wyładowań biegnie po kadłubie 1900 j./s na `v.reach`, w pasie `v.width` wokół OSI KADŁUBA — odsunięcie dyszy od osi w `v.lat` → martwa dysza: rzadkie łuki, drżenie gorąca, żar na mapie ran); hardpoint — `hardpointPulse` (biały błysk, ciepła poświata, fala refrakcji, „grad żaru”: setki kropel stopionego metalu dookoła, ogniwa — iskry jonowe i łuki) i `hardpointPulseStep` (krótka seria ostrych błysków `v.pops`: naboje ze smugowcami, ogniwa z łukami, głowice większe; potem żar, rzadkie iskry i drżenie gorąca nad raną); zerwane rakiety — `rocketPulseStep` / `rocketPulsePop` (jasna głowa z ogonem iskier, bez płomienia i dymu).
- Wybór stylu: `DAMAGE_STYLE = { GAZ: 'gaz', IMPULS: 'impuls' }`, `DamageFx.style` (domyślny nowych zdarzeń) albo `opts.style` zdarzenia; styl zapisuje się w slocie emitera, więc trwające zdarzenia kończą w swoim. „Impuls”: silnik dostaje `opts.reach` / `opts.width` (zasięg i szerokość pasa przepięcia; domyślnie 30 i 8 promieni dyszy — gra poda długość i szerokość kadłuba), seria hardpointu trwa krócej (`cook` 0,9–2 s zamiast 1,8–4,2 s).

## Zasady wyglądu (z kadrów i z ocen użytkownika w innych efektach)

- Gaz to wiele drobnych porcji, nie kilkadziesiąt kłębów. Kłąb-billboard z okrągłą fakturą czyta się jak wata; porcja ma być włóknem wzdłuż lotu (w próżni nic gazu nie zawija), z szumem gęstym w poprzek i prawie stałym wzdłuż.
- Struktura strugi powstaje przy NARODZINACH: jasność porcji zależy od kąta w wachlarzu i chwili emisji, więc pasma płyną z gazem na zewnątrz. Pasma stałe w czasie wyglądają jak narysowana gwiazda.
- Porcje dziedziczą prędkość punktu kadłuba (nośnik) i lecą dalej same — za skręcającym okrętem struga zagina się w łuk (użytkownik: „traile = fizyka gazu”, pamięć `vfx-prototypes-topdown`).
- Wypływ do próżni jest zdławiony: prędkość strugi prawie stała, z ciśnieniem spada gęstość. Gęstość niesie głównie krycie porcji — tempo emisji ma podłogę, inaczej rzadka struga rozpada się na pojedyncze kreski.
- Mgła zostaje pod progiem bloomu (kolor ≤ 0,88): gęsty rdzeń przy otworze ma być biały z fakturą, nie przepaloną plamą. Bloom biorą tylko błysk, iskry i kryształki lodu.
- Łuna wnętrza (pożar za poszyciem — ciepła, światło awaryjne — chłodna) gaśnie stromo z drogą od otworu (1 / (1 + x²)²); przy łagodnym spadku barwi całą strugę na brązowo i gaz wygląda jak dym.
- Cień kadłuba na gazie (maska słońca) zostaje, ale miękki: mgła w cieniu ma 60% światła słońca (rozproszenie z oświetlonej części strugi), kryształki 15%. Pełny cień ciął strugę ostrą ukośną linią.
- Błysk rozszczelnienia bez gwiazd i krzyży (dawne `FLARE` / `CROSS`), fala to sama refrakcja (pamięć `shockwave-style`).
- Plazma idzie mieszaniem „nad” z kryciem < 1, nie addytywnie: gęsta struga nasyca się do BARWY porcji (biel tylko tam, gdzie porcje są gorące — wąski rdzeń przy dyszy), a addytywna sumuje się do białej plamy. Barwy z palety strugi okrętu: rdzeń × 0,7 (pełna jasność palety dawała u dyszy dużą białą plamę), chłodny brzeg w paśmie barwy (L < 1).
- Słaba struga plazmy (końcówka wycieku) ma być wolniejsza i mniej wydłużona; długie cienkie porcje w szerokim stożku jeżą się promieniami jak narysowana gwiazda. Boczne wytryski z pęknięć — krótkie i szerokie, nie cienkie ostrza.
- Kontrast niesie para barw: zimna plazma silnika i pomarańczowy stopiony metal (iskry puli broni, odłamki z żarem) oraz żar brzegu rany na kadłubie (mapa ran — „bohaterem jest brzeg rany”).
- Hardpoint rozpoznaje się po tym, CO odpala, nie po wielkości kuli ognia (statek ma dziesiątki stanowisk): naboje — smugowce, ogniwa — łuki i fiolet, rakiety — rakiety bez celu. Ogień to ta sama plazma z paletą ognia (biało-żółty rdzeń, pomarańcz, ciemna czerwień), dym — mgła o ciemnym albedo (słońce ją rozjaśnia, ogień podświetla przy stanowisku); w próżni dym nie kłębi się, tylko odlatuje włóknami.
- Ogień z magazynu nie może być równą strugą (czyta się jak dysza silnika): przygasa, dławi się (bramka), miota osią i wybucha na nowo z każdym „strzałem”.
- Wybuch „we wszystkie strony” z porcji prawie okrągłych (wydłużenie ~1,7): długie włókna promieniście dają narysowaną gwiazdę.
- Ruchomy emiter (rakieta) emituje po DRODZE klatki — klatka dzielona na odcinki nie dłuższe niż porcja dymu; paczka z jednego punktu leży grudkami co klatkę.

## Zasady wyglądu — styl „Impuls”

- Styl ma być INNYM językiem obrazu, nie odmianą barwną stylu „Gaz”: żadnych strug z porcji gazu (testy pilnują: `JET.MIST` i `JET.PLASMA` = 0). Energia zdarzenia w pierwszej sekundzie, potem uszkodzenie widać na kadłubie (żar rany, iskrzenie), nie w przestrzeni.
- Refrakcji nie widać na czarnym tle — sama „szklana” struga powietrza znika poza kadłubem i gwiazdami. Obraz strugi niesie gęsty brokat lodu (tysiące punktów na sekundę, wąski stożek), refrakcja jest dodatkiem przy kadłubie.
- Każde zdarzenie ma własny rytm, nie wspólny schemat „wybuch → struga → tlenie”: rozszczelnienie — porcjami („tchnienia”), silnik — zapaść przed błyskiem i fala wyładowań po kadłubie, hardpoint — jeden grad żaru i krótka seria błysków.
- Pas przepięcia leży na osi kadłuba: wokół osi dyszy (dysza bywa przy burcie) łuki wychodziły w próżnię obok okrętu.
- Liczba iskier „gradu żaru” rośnie z pierwiastkiem skali stanowiska — przy skali liniowej mała wieża (CIWS) dawała garść iskier zamiast deszczu.

## Wpięcie w grę (do zrobienia po ocenie efektów)

- Zdarzenie z gry = nowy typ rekordu strumienia rozkazów (tor kadłubów `HC`, `src/render/hullCommands.js`) z punktem i normalną w układzie encji, slotem encji, promieniem i ziarnem; dekoder woła `DamageFx.breach`. Normalną trzeba wziąć PRZED kraterem (`HullBodies.surfaceNormal`, jak `writeImpactHit`).
- Silnik: `stepEngineDamage` (`src/game/engineDamage.js`) zwraca tylko LICZBĘ nowo zniszczonych dysz — indeksy z różnicy zatrzasków `engineDamageState(encja).latched` (wzór `watchEngines` w demie); wylot i kierunek wydechu z `visual.mainThrusters[k]` (offset w układzie kadłuba, wydech przeciwnie do `forward` — jak `engineVfxSystem`), promień z `visual.engineFx.nozzleRadius`, paleta `engineFx.mainPalette`. Odcięta rufa też zatrzaskuje dysze, a te odpływają z wrakiem — do rozstrzygnięcia, czy efekt idzie wtedy na wraku.
- Hardpoint: dane trzeba złapać PRZED `markHardpointDestroyed` (`index.html`) — ono zeruje `mount` i `ammo`; odmiana z `weapon.category` (rakiety i torpedy → `ROCKET`; plazma, wiązki, szyny, superbroń → `ENERGY`; reszta → `KINETIC`), promień z rozmiaru broni (w demie S 15, M 22, L 32, Capital 46 j.), kierunek „na zewnątrz” — za burtę po stronie gniazda. Do rozstrzygnięcia z użytkownikiem: czy odpalająca się amunicja ma coś robić w rozgrywce (obrażenia kadłuba, zerwane rakiety jako prawdziwe pociski), czy zostaje samym obrazem; czy siła efektu zależy od stanu amunicji (`hp.ammo`).
- Emiter ma gasnąć z komórką kadłuba pod sobą (zestaw mocowań `createHullMountSet` / `bindHullMount`) i z maskowaniem (warunek `__cloakLook` już jest); pozy encji — z luster renderu.
- Import `src/game/carrierVelocity.js` w `damageFx.js` podniesie licznik szwu renderu (`import:` w `tests/szewRenderu.test.mjs`) — sufit z powodem przy wpięciu.
- Do rozstrzygnięcia z użytkownikiem przy wpięciu: kiedy okręt wypuszcza powietrze (próg krateru, model przedziałów jak w bazie piratów czy prosta reguła), co z istniejącą płonącą wyrwą (`ctx.burn`) w tym samym miejscu, czy wraki i okręty bez zasilania też wypuszczają powietrze, czy upust bazy piratów przechodzi na nową pulę.

## Demo i sprawdzanie

- `npm run dev` → `/dema/zniszczenia-webgpu.html` (`?clean=1` bez paneli, `?auto=0` bez pokazu po otwarciu, `?test=1` zegar wirtualny). Po otwarciu od razu wyrwa w burcie Atlasa, po chwili silnik, potem hardpoint. Na gniazdach Atlasa stoją wieże 3D gry (`syncShipModels3D` z rekordami dema zamiast Turret2D; przydział broni do gniazd to wybór dema). LPM na kadłubie — wyrwa w najbliższej burcie, LPM na dyszy — silnik, LPM na wieży — hardpoint; `1` losowa burta, `2` seria, `3` losowa dysza, `4` / `5` / `6` hardpoint z nabojami / ogniwami / rakietami, `Z` zbliżenie, `M` okręt w ruchu, `T` zwolnienie, spacja pauza, `R` naprawa, `F` cały kadłub, `H` bez paneli. Styl: dwa przyciski na górze panelu, klawisz `Q`, adres `?styl=impuls` (domyślnie „Gaz”); styl dotyczy nowych zdarzeń, więc oba można zestawić obok siebie.
- Zegar efektów w demie idzie czasem pokazu (`Core3D.fxNowMs`), więc zwolnienie i pauza obejmują cząstki.
- Harness: `window.__zniszczenia` (`breachSide(along, side, opts)`, `engineKill(k, opts)`, `engines()`, `mounts()`, `mountKill(i, opts)`, `runFrames(n, fps)`, `setCamera`, `stats`). `runFrames` czeka na `requestAnimationFrame` po KAŻDEJ klatce: klatka efektów Core3D idzie raz na takt pętli renderera, więc kilka klatek dema w jednym zadaniu JS daje efektom jeden krok ≤ 0,1 s i czas efektów rozjeżdża się z czasem symulacji (zaplanowane „strzały” hardpointu nie trafiały w kadry; pułapka 44 reguły `webgpu-tsl`). Strona otwarta w ukrytym panelu startuje z oknem 0 × 0 — demo sprawdza rozmiar kanw co klatkę. `style('impuls' | 'gaz')` przełącza styl. Przed pierwszym zdarzeniem po wczytaniu zrób klatkę (`runFrames(1)`): początek pul ustawia się w pierwszej klatce efektów, a paczki spakowane wcześniej lądują przesunięte o pozycję kamery (w grze nie występuje — pierwsza klatka idzie dużo wcześniej niż pierwsze zniszczenie).
- Test: `node --test tests/damageFx.test.mjs` (model upustu; WGSL puli budowany w Node; paczka przez budowniczego; przebieg receptur rozszczelnienia, silnika i trzech odmian hardpointu w czasie na prawdziwych pulach — liczby skończone, fazy, limity klatki, smugowce tylko przy nabojach, łuki tylko przy ogniwach, rakiety w zaplanowanych chwilach; styl „Impuls”: ani porcji mgły i plazmy, implozja w każdej klatce zapaści i błysk dokładnie raz, łuki przepięcia, tchnienia upustu, fala i światło przy każdym błysku serii).
