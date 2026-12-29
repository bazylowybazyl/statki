# Plan: nowa gra 3D (start 2026-12-13)

Dokument prowadzący pracy nad nową grą. Stan i decyzje dopisuje sesja prowadząca; szczegóły audytów są w `docs/nowa-gra/`.
Kto przejmuje prowadzenie: przeczytaj ten plik, potem pamięć `game-restart-on-3d-core`, `working-game-milestone`,
`ship-skeleton-physics`.

## 1. Decyzje użytkownika (słowo w słowo — nie otwierać na nowo)

- 2026-12-10, cel: „Gra będzie miała domyślną kamerę rzut izometryczny, gameplay na powierzchni płaskiej, jednak tak, będzie
  góra i dół i tryb wolnej kamery — co za tym idzie — naturalne 3D. Wszystko, co 2D, będzie musiało być przebudowane na 3D.”
- 2026-12-10, stara gra: „zbackupować do archiwum »starą grę« i przejść na nowe — po co trzymać stary kod? Nie uważasz, że
  nam »syfi«?”
- 2026-12-10, miara: „Za »działającą« grę uznam grę, w której można latać od planety do planety i ma pas asteroid oraz
  działający interfejs, skaner. Mapę gwiezdną 3D trzeba dobudować, warp 3D dopracować, asteroidy już są 3D. Pył, mgła do
  przebudowy. Kampania do przebudowy — i tak chciałem zacząć inaczej niż misja piracka.”
- 2026-12-10, walka: „walka i zniszczenia jest tak naprawdę od razu — masz od tego demo, a bronie już są w 3D.”
- 2026-12-10, diagnoza: „wszystko kręciło się według technikaliów” → plan układamy od tego, co gracz robi; technika wchodzi,
  gdy potrzebuje jej bieżący krok.
- 2026-12-13, ocena dema fizyki (`dema/statki-szkielet.html`): wgryzanie — „jest OK”; lot kontrolny przy piracie — „był ok,
  bez bugów”; dysze w zakręcie — „jest lepiej”; rzadki szkielet z Blendera — „wyszedł OK”.
- 2026-12-13, zakres archiwum i dalsza praca w `main`: „myślę, że zapisujemy wszystko, city builder będzie robiony z main
  i scalony z główną grą jako opcja, nawet ten prototyp seamless planet, podbicie grafiki — to się łączy z nowym full 3D.
  »Stara gra«, co się »nie łączy«, idzie do archiwum tak jak wersja przed rzutem izometrycznym.”
- 2026-12-13, kamera (na „domyślna kamera to dzisiejsza pochylona 40°, ale z prawdziwą wysokością”): „tak, z opcją zmiany na
  wolną kamerę przy alt”.
- 2026-12-13, wycięcie starej powłoki według § 3 w osobnej gałęzi, ze scaleniem po przeglądzie: „tak”.
- 2026-12-13, klawisze pionu: „r/f. daj na G rts tryb będzie zmieniony na command tryb na alcie.” — R góra, F dół; tryb floty
  (dawne G) staje się trybem dowodzenia pod Altem, więc G jest wolne dla akcji, która straciła klawisz.
- 2026-12-13, kokpit na start (dzisiejszy, kopuła z radarem, podpięty do nowej gry): „ok”.
- 2026-12-13, klawisz G (przekazane przez poprzednią sesję prowadzącą, słowa użytkownika: „przekaż i powiedz, że taran na
  G”): taran na G, naprawa dronami na Spację, pauza na P.
- 2026-12-13, silnik (rozmowa w poprzedniej sesji prowadzącej, pamięć `native-engine-question`): użytkownik — „nadal czuję,
  że siedzenie na HTML i three.js WebGPU to błąd. Przecież gra nie będzie przeglądarkowa — po co jej przeglądarkowa
  technologia? Nie lepiej przejść na inny silnik graficzny / własny silnik natywny?”; po odradzeniu zmiany teraz, na pytanie
  „zostajemy przy obecnym silniku z zasadą czystego rdzenia i przekazuję to, czy najpierw ocena przejścia na natywny?” —
  „przekaż”. Czyli: silnik zostaje, obowiązuje zasada czystego rdzenia (§ 4).

- 2026-12-13, po pierwszym locie w `/gra.html` (ze zrzutem Atlasa z belkami wystającymi z poszycia): „jako domyślny jest
  szkielet inny niż rzadki z Blendera? Widzę, że się przebija przez model. Jest też problem logiczny — rzut izometryczny jest
  NAD planetą — zmienienie go na 3D sprawia, że statek jest w innej pozycji. Na rzucie izometrycznym musi być tak samo, bez
  sztuczek — zrobimy tak, że zamiast przelatywać nad planetą, np. włazem w ringu wzdłuż planety, żeby oszczędzić czas na
  travel to, trzymamy się 3D — taki przelot zainicjuje lądowanie na planecie. Ujednolić to i sprawdź szkielet.”

- 2026-12-13, atmosfera planet: „efekt halo był robiony na starą 2D grę — tło atmosfery planety jest znacznie lepsze
  w `dema/planeta-seamless.html` oraz `dema/planeta-zblizenie.html` — odpal też na to agenta”.

- 2026-12-13, JEDNA KAMERA (po locie w wersji z jednym światem): „zaraz — nowy Alt — on przełącza nadal kamerę ortograficzną
  pochyloną o 40 stopni (oszukaną) i prawdziwą 3D? Jak klikniesz Alt i masz 3D — ona jest fajna — ponowne kliknięcie Alt
  powinno ją zostawić i się tylko »zablokować«, »przenieść« na podobną pozycję co rzut izometryczny. Bo widzę, że nadal
  przełączamy kamery.”

- 2026-12-14, NIEBO I GŁĘBIA (po locie z warpem na gałęzi kroku 2): „warp i podróżowanie między planetami obnażyły, że
  układ słoneczny jest tak jakby 2D LUB mam takie wrażenie przez to, że skybox się rusza przy warpie. Ruszający się
  skybox — to pozostałość po 2D / izometrycznej wersji.” I do zrzutu z okolic Wenus (Ziemia i Mars obok siebie jako duże
  tarcze): „spójrz na ten screen z gry — wydaje się, jakby Mars był od razu za Ziemią, brak tej »3D głębi«.”

- 2026-12-14, PRZEŁĄCZNIK W GRZE, NIE FLAGA (po podglądzie skali układu podanym jako `?orbity=5|10`): „zapisz zasadę, żeby
  nie dawać flag /? bo to niewygodne, jak już coś dopracowujemy, to przełącznik w grze.”

- 2026-12-14, NAMIERZANIE PLANET: „ciężko mi podróżować, bo nie mam jak wyznaczyć trasy — daj mi możliwość »namierzania«
  planety — jak przytrzymam na niej celownik, niech się »naładuje«, planeta oznaczy i mogę ją wtedy prawy klik — warp-to”
  oraz „i obieram ją jako cel i mogę warpować”.

- 2026-12-14, WZORZEC WORLDSMITH (otwarty projekt, MIT; klon obok repo w `GitHub\worldsmith`): „asteroidy wstrzymałem, bo
  w tym opensource repo są świetne pola asteroid” oraz „tam jest też bardzo fajne słońce — fajnie świeci z daleka
  i oślepia — w naszej grze słońce jest »do kitu«, stara wersja pod 2D.”

- 2026-12-14, ZASIĘGI BRONI POD 3D (do zrzutu: cel przy ringu Ziemi w 5,6 km, pociski gasną w połowie drogi): „na pewno trzeba
  też zwiększyć zasięgi broni pod 3D — obecnie na tym screenie strzelam do połowy odległości. Tempesty, Yamato, na pewno
  jest potrzebny nowy balans.”

- 2026-12-14, TARCZE W 3D (zlecenie): „zlec tarcze, stare (ze statkow izometrycznych) ale w 3d dookola statku”. Czyli
  mechanika i wygląd dawnych tarcz (niewidoczne w spokoju, płytki w miejscu trafienia, pęknięcie powściągliwe, blokują
  tylko ostrzał) — ale pole otula całą bryłę okrętu, a nie leży czaszą nad płaskim obrysem.

- 2026-12-14, DECYZJE PO LOCIE (skala, zasięgi, kierowanie ogniem, Słońce) — odpowiedzi na listę prowadzącej:
  - skala układu (×1 / ×5 / ×10): „X10”;
  - zasięg dział i rakiet: „X4 rakiety x3”;
  - walka z wrogiem: „OK ALE brakuje mi automatycznego strzelania - mialem tak wczesniej ze tempesty bily samodzielnie
    ja walilem z yamato. rakiety bym zrobil wlacz/wylacz w cele. trzymajac lewy crtl moglbym rpzejsc w tryb namierzania
    celow (klikanie  cele lpm) jesli tak zrobie to 1,2 to bylyby switche. rakiety wywolywane kllikam rakiety = puszcza sie
    salwa w targety. nei matargetow to we wrogow w pobliozu.”;
  - pas asteroid (cienki / gruby): „potestuje powiem później”;
  - Słońce: „nowe, sredni jest OK, slonce moglobyb bycx troszke mocniej pomaranczowe bo jest troche za biale.”
  - na pytanie prowadzącej, czy 1 i 2 przełączają grupę AUTO / RĘKA, a 3 puszcza salwę rakiet, oraz o pył kosmiczny:
    „tak, dobrze, pyl zostaje”.

- 2026-12-14, WNĘTRZNOŚCI OKRĘTU, KAMERA WALKI, ODWRÓT AI:
  - zamówienie: „"wnetrznosci" statkow - rdzen,silniki oraz dym (ten co byl wczesniej jak statek ginal)” i „Mysle tez ze
    trzeba dodac rozczelnienie, co jeszcze?”;
  - na propozycję składu pierwszej partii (rdzeń reaktora, silniki, wybuch i dym śmierci, rozszczelnienie + urwane
    stanowisko broni + prąd z rdzenia): „tak z urwanym stnaowiskiem broni ale bez pradu z rdzenia. (to te wnetrznosci tak?)”;
  - styl efektów zniszczeń (demo `dema/zniszczenia-webgpu.html` ma dwa): „gaz nie impuls.”;
  - czy wróg ma się wycofywać na odbudowę tarczy: „tak ma sie wycofywac na odbudowe tarczy.”;
  - wróg przy zasięgach ×4 stoi poza kadrem (trzy wyjścia: kamera sama oddala się w walce / mniejszy domyślny zoom /
    zostaje): „tak kamera sama sie oddala.”

- 2026-12-14, WYBUCHY JAK W NEXUSIE I BALANS:
  - po pierwszym teście tarcz: „a co bellator jest taki mocny? w sensie wytrzymaly, kilka salw ytamato a on stracil 20%
    hp?”; na propozycję rundy balansu po wnętrznościach (pytanie: ile celnych salw Yamato ma wytrzymać kadłub Bellatora):
    „okej, czekamy na wnetrznosci zeby ocenic, jasne.”;
  - „kojarzy gre nexus jupiter incident?” … „wybuchy. statki świetnie i efektowanie wybuchały, oraz ich bomby - epickie.
    nie widzialem gry ktora by to zrobila lepiej. chcialbym ze by nasze reaktory wlasnie tak wybuchaly. Bomba - juz jest
    jakas w demie latania nad miastem ale daleko jej do tych eksplozji z nexusa.”;
  - na opis prowadzącej z pamięci (wtórne wybuchy po kadłubie, biały błysk, rosnąca kula światła, pierścień fali, długa
    poświata, odłamki) i pytanie o wzór obrazu: „dobrze pamietasz, ale mysle ze soprubje zdobyc wzory z nexusa.”;
  - „a czy jak sciagne nexusa i dam ci dostep do jego plikow to mozesz sobie w nim "pogrzebac" i legalnie "pozyczyc"
    elementy? do inspiracji?” — odpowiedź prowadzącej w rozmowie: czytać i spisać przepis (fazy, czasy, proporcje) — tak;
    kopiować pliki albo ich przeróbki do gry — nie; efekt piszemy od zera.
  - pytanie o szybszy start finalnej gry: „w finalnej wersji gry bedziemy mogli jakos przygotowac pliki zeby gra odpalala
    sie znacznie szybciej?” — odpowiedź: tak, wypiek pasa, brył ringu i danych okrętów przy paczce wydania.

- 2026-12-15, AUTOMAT A TARCZA, WZORY WYBUCHÓW Z CODEXA:
  - czy automat Tempestów ma umieć przebić tarczę (trzymać punkt przez serię): „nie jakos specjalnie jako mechanika ze
    specjalnie przebija tarcze, poporstu niech ostrzeliwuje.”;
  - „popros codexa o wygenerowanie inspiracji eksplozji, zobaczymy co jego siec neuronowa nadlubie.” / „eksplozja bomby
    kosmicznej oraz eksplozja reaktora.”;
  - o plikach Nexusa (kopia z płyty CD-Action): czytanie i spisanie przepisu — „tak o to mi chodzilo”; kopiowanie plików —
    „nie nie plkanowalem tak tego zrobic”.

- 2026-12-15, OBRONA PUNKTOWA, MYŚLIWCE, TARCZE 1:1, SMUGI RAKIET:
  - „tak przenies, pusc sesje na bronie PD, pusc sesje na mysliwce i bombowce klawisz Z. Rakietom (klawisz 3) brakuje smug
    - w demie latanie nad miastem smugi sa mozna je wziac do gry.” („tak przenies” = wygląd i zachowanie płytek tarczy
    1:1 ze starej gry);
  - „bronie pd = ciws strzelajace do mysliwcow i rakiet”;
  - „tylko jedno ale stare ciws bylo zielone bardziej jak szybki laser powtarzal;ny - ciws to taki minigung - tyrzeba to
    dopiescic”;
  - „pas asteroid znacznie sie rozni od pasa ktore widzialem w tamtym repo, zrobie screeny i ci dam.”;
  - „Tak brawa slonca jest ok.” (cieplejsza zostaje domyślna); „Nexusa musze zainstalowac”.
- 2026-12-15, PRZEŁĄCZNIKI SĄ TYMCZASOWE, PRACA Z CODEXEM:
  - „widze ze wszedzie sa przelaczniki - przyjdzie moment ze z f2 bedziemy je usuwac i defaultowac w grze. zeby nam to
    nie uroslon i nie brudzilo kodu” (zasada w `AGENTS.md`: przełącznik jest tymczasowy — po decyzji wartość na stałe,
    wpis i kod przegranych wariantów znikają);
  - o niezacommitowanej pracy nad wybuchami, którą użytkownik robił z Codexem w `main`: „mysle ze juz jestz
    acomittowane”, a przy drugiej porcji „Tak, zacommituj” (sesja prowadząca zacommitowała ją bez zmian treści).
- 2026-12-15, WIECZÓR — JASNOŚĆ TARCZ, LICZNIK POD P, DZIAŁA:
  - jasność ciężkich trafień w tarczę, po czterech kadrach (dziś / 35% iskier): „Zostaw jak dziś” — sprawa zamknięta;
  - „zlec dodanie perf (klawisz p) pokazujacego fps i spike'i” — P = licznik wydajności, pauza przechodzi na `Pause`
    i `` ` `` (klawisz nad Tabem);
  - o niezacommitowanej pracy nad efektami dział w `main`: „Tak, zacommituj”.
- 2026-12-16, BALANS CIWS, DZIAŁA, KRESKI (odpowiedzi na listę do oceny):
  - 19 luf CIWS na Atlasie: „mysle ze tak - wkoncu w grze bedzie latal z flota i ochronią go przed rakietami fregaty PD” —
    Atlasowi obrony nie dokładać; przy flocie gracza zaplanować fregaty obrony punktowej w osłonie;
  - „Efekty dział”: „nowe” — 3D na stałe, przełącznik zdjęty;
  - myśliwce pod Z: „zostawic kreski i dodac kreski do statkow - czy rysowanie kresek wplywa na wydajnosc?” — odpowiedź:
    koszt w szumie pomiaru (niżej, § 7);
  - wygląd CIWS — bez odpowiedzi (pytanie zadane ponownie w rozmowie); licznik pod P: „zaraz”.
- 2026-12-16, WYBUCH REAKTORA „JAK W NEXUSIE”:
  - wzór: nagranie `youtube.com/watch?v=RpGrzvMjwiY`, 4:49:23–4:49:36 i 2:42:53 („tez masz wybuch w innym kolorze”);
  - agonia przed wybuchem, kto robi: „najpierw sam wybuch. niech fable programuje, rzuce tez astrze i dajmy prompta do
    gemini” — trzy próby, użytkownik wybiera;
  - po obejrzeniu pierwszej wersji: „tak jest ok, chociaz dopracowalbym pierwsza fale uderzeniową, swiatlo :bije od raz: a
    najpiew powinnismy zobaczyc fale uderzeniowa / okrag/ cos w stylu bomby boba feetta […] i chwile po fali najupierw "kule"
    srodkowa i to jak statek sie tam rozpada a potem flash i mocne swiatlo. jak swiatlo opada kula jest nawet fajna.”
  - „fala uderzeniowa leci po warstwie gameplayu, niech leci w roznych kierunkach (niech obraca sie) w roznych kierunkach.”;
  - „wybuch powinien oswietlac tak jak slonce - robic raysy.”
- 2026-12-17, AI BEZ TARCZY (zmienia decyzję z 12-14 „tak ma sie wycofywac na odbudowe tarczy”): „uciekanie statkow jak nie maja
  tarczy jest nużące ai jest do poprawy. Zespawnowalem duza bitwe i wszyscy tylko uciekaja jak im tarcza padnie.”
- 2026-12-20, PO PRACY Z ASTRĄ (12-17 … 12-20, gdy Claude miał limit; przegląd sesji prowadzącej i odpowiedzi użytkownika):
  - cała praca z folderu roboczego do gita: „merguj wszystko na main”;
  - superbronie nie kosztują energii (`energyCost` w karcie, nikt go nie czyta), Hexlance tnie też sojuszników: „tak trzeba
    bedzie zrobic system energii z reaktora”;
  - fala wybuchu reaktora BEZ obrotu w locie (zmienia prośbę z 12-16 „niech obraca sie”): „tak to celowe, zle to wygladalo
    wybuch rozchodzi sie raz a nie podczas wybuchu ibraca w rozne strony” — płaszczyzna losowa, stała od detonacji;
  - rozgrzewka gry ponad limit i koszt zabudowy Terra Nova: „tak optymalizacja nie byla robiona”;
  - AI nie omija megastacji (omija tylko okrąg płyty ringu): „ai nie bylo ruszane”;
  - nieaktualne zdania w regułach (flak, supercapital poza rejestrem): „to popraw” — poprawione.
- 2026-12-20, OKRĘTY MARSA: „wepnij pozostale statki marsa do gry upewnij sie ze dziala ich lod, dorob lod mysliwcow
  i bombowcow,maja fizyczne wnetrze wszystkie statki?”; modele gotowe: „astra skonczyla prace nad fregata i destroyerem.”
- 2026-12-20, WIEŻE NA SKOSACH BURT: na pytanie „Pochylić wieże na skosach burt tak jak w modelach Astry, czy zostawić pionowe?”
  — „Pochyl jak w modelu”.
- 2026-12-21, FABUŁA — MISJA 1 (pomysł, bez kodu): „bardzo chce zacząc prowadzic fabule - miesja 1 - oblot ringu i
  poszukiwaniu smugglerow. Gracz znajdzie smugglera z dosc duzym ladunkiem - mysle ze smuggler zacznie uciekac gracz go
  zatrtzyma i dowie sie o bazie piratow. poleci na baze i ja zniszczy (podobna do starejh misji 1 baza piratow) naucze
  gracza kotnroli statkow.”; statek: „dac mu mozliwosc wyboru statku? chyba nie, jakim statkiem zaczac? mysle ze mniejszy
  - potem go wrzucic w wiekszeog jak poleci vs baza”. Na pytanie, na którym ringu dzieje się misja (Terra Novy nad
  Planetą 21 czy Ziemi): „Terra Nova”.
- 2026-12-22, DOMYŚLNY ŚWIAT: „planety 21 - nowe - musza byc jako domyslne,w raz z nowym ringiem terra novy.” Gra zaczyna się
  w układzie dużych planet przed bramą ringu Terra Novy nad Ziemią (reguła `duzy-uklad`), dawny układ zostaje pod F2.
- 2026-12-26, EKSPLORACJA A PŁASZCZYZNA GRY: „zastanawiam sie jak polaczyc swobodna eksploracje z plaszczyzną gry. Wyeliminowac
  plaszczyzne gry i przejsc na pelne 3d? czyz mienic start z planety tak zeby zawsze kierowal gracza na plaszczyzne gry?” Wybór po analizie
  („Tak, od odlotu”, „bez przelącznika”): płaszczyzna idzie za okrętem. Przy planecie poziomem jest jej horyzont, przy ringu pokład, w pustce
  wysokość gracza. R prowadzi od planety, gracz nie ma granicy wysokości, Home wraca do ringu na życzenie. Zmienia pas ±1000 j. z D4
  (`docs/PLAN-lot-wysokosc.md`) na granicę samych NPC. Opis: reguła `poziom-walki`.
- 2026-12-27, KAŻDA CZYNNOŚĆ MA WŁASNĄ KAMERĘ: „dobra, mysle ze robiernie "zlotego" srodka to nei droga. Mamy tak naprawde 3 rzeczy: 1. eksploracja 2. walka
- 2026-12-28, KAMERY PO PRÓBIE: „w miare dobrze ale jeszcze ma problemy z przejsciem na nowy ring wierzchem do ziemi. Kamera na olimpie jest za blisko nba eksploracji troche mi sie niepodoba mocno na przod. w bitwe za bardzo zboku lepsza skośna ten drugi alt.” Kamera z boku wypadła, walka patrzy skośnie, a Alt daje widok zza rufy.
  statkiem 3. walka jako grupa - taktyczna 4. mining lub inne aktynwosci. Kazda czynnosc ma troche inne potrzeby.” Po propozycji ze zdjęciami: „a zrob zobaczmy jak
  to wyglada”. PRÓBA w grze, bez przełącznika: za rufą w locie, z boku w walce, z góry pod Altem, rozglądanie na przytrzymanym prawym przycisku. Czeka na ocenę.
  Osobno i dopiero na słowo użytkownika: rozkazy dla floty w widoku z góry, kopanie i praca przy obiekcie, stacje nad i pod płaszczyzną. Opis: reguła `kamera`.

## 2. Stan (2026-12-13)

- Dane czterech okrętów dema szkieletu są w repo: `assets/statki-szkielet/<model>/` (commit `95749ab5`). Narzędzie eksportu
  `.tmp/blender/fizyka-wspolne/` (poza gitem): `sprawdz.py` po wyniku „OK” kopiuje sprawdzony zestaw do repo.
- Cała niezacommitowana praca innych sesji z drzewa roboczego `main` zapisana sześcioma commitami (`28c07070` … `7d76facd`):
  próby obrazu okrętów (wnętrze ran, koszt zbliżenia), snopy reflektorów 3D, dema walki 3D, statki-3d, warp kilwater, city
  builder z planetą seamless. Modele budynków (`dema/budynki-miasta/{tn,tn2,lz,modele,ccg,cytadela,drzewa-liscie}`, ok. 830 MB)
  zostają poza gitem jak dotąd.
- Tag starej gry: `checkpoint-stara-gra-2026-12-13` → `7d76facd` (lokalny, nie wypchnięty). Paczka archiwum:
  `Dokumenty\HULLFALL-archiwum\HULLFALL-checkpoint-stara-gra-2026-12-13.rar` (wzór z 12-02: exe z osobnymi zapisami, źródła,
  historia gita) — gotowa, opis w § 7.
- Stara powłoka jest wycięta z `main` (krok 0, scalenie `30a017c8`): `index.html` to krótka strona z odnośnikami, z `src/`
  zniknęło 40 plików, do tego testy i skrypty samej starej gry; opis w `docs/stara-gra/CZYTAJ.md`.
- Krok 1 jest w `main` (scalenie `211f758d`): `/gra.html` — Atlas na szkielecie przy Ziemi z ringiem, pion R / F, wolna kamera
  pod Altem, trzy kukły, taran i ostrzał z dema; opis i znane długi w regule `.claude/rules/gra-3d.md`. Czeka na lot użytkownika.

## 3. Spis: co zostaje, co do archiwum, co przenosimy później

Źródło: graf importów od `index.html` (z workerami) i od każdej ze 112 stron dem — `docs/nowa-gra/SPIS-importow-2026-12-13.md`.
`src/` ma 1074 pliki, 430 tys. linii.

| Grupa | Pliki | Linie | Co to jest |
|---|---|---|---|
| ZOSTAJE | 889 | 360,6 tys. | to, co biorą dema i nowa gra: Core3D, efekty, planety, ring, pas, warp, modele, silnik belek 3D, ekonomia ruchu v2, dźwięk, wejście, dane, city builder |
| PRZENOSIMY PÓŹNIEJ | 128 | 54,5 tys. | dziś używa ich tylko stara gra, ale miara ich potrzebuje: interfejs (kokpit, radar, CIC, panele), AI, model lotu i warp, czujniki i skaner, kierowanie ogniem, myśliwce, strefa międzygwiezdna |
| DO ARCHIWUM | 57 + `index.html` | 15,1 tys. + 42,9 tys. | stara powłoka: pętla gry, fizyka, kolizje i pociski 2D, fabuła misji pirackiej, holownik, złomowanie i rdzenie na płaskiej kratownicy, sprite'y 2D, lustra kadłubów 2D w szwie renderu |

Zasady wycięcia (krok 0, osobna gałąź z `main`, scalenie po przeglądzie):
- Znika `index.html` z pętlą gry (42,9 tys. linii: AI i floty 6,7 tys., HUD 5,0, menu i UI stacji 4,4, pętla i fizyka 4,2,
  pociski 3,6, lot i warp 3,2, fabuła i dev 3,1, ekonomia i zapis 2,8, render i kamera 2,8, kadłuby i wraki 2,4, świat 2,4).
  To, co z niego będzie potrzebne (klej AI ok. 1,1 tys. linii, logika skanu X ok. 450, automat warpa, rejestr akcji), bierzemy
  z tagu przy właściwym kroku — jako moduły, nie z powrotem do HTML.
- Grupa DO ARCHIWUM znika z `src/`; pozycje wątpliwe (fregata zwiadu, `swarm/berthTransfer`, scena „Wojna”, dźwięki hali K-7)
  ZOSTAJĄ w grupie „później” — tag i paczka mają wszystko, więc kasujemy tylko to, co pewne.
- Core3D ciągnie dziś silnik kadłubów 2D łańcuchem `core3d → fx/lightGrid → game/hullMounts → game/hullBodies` (przez to
  24 pliki rozgrywki 2D, 22 tys. linii, „biorą” wszystkie dema). Łańcuch przecinamy w `lightGrid.js`; `hullBodies.js` i to, co
  żyje tylko z nim (mostki, rdzenie, wraki, holowanie na masce 2D), idzie do archiwum w drugim ruchu, po sprawdzeniu dem.
  Silnik belek 3D (`destructorBeams3D.js`, `beam*3D.js`) ZOSTAJE — to ciało okrętów dema szkieletu.
- Testy: 74 z 684 dotyczą wyłącznie plików starej gry, 141 czyta tekst `index.html`. Znikają testy modułów z archiwum i strażnicy
  tekstu starego `index.html`; testy modułów z grupy „później” (AI, wejście, czujniki, ruch) zostają. Skrypty: 151 harnessów
  `*-gra.mjs` i profile bitwy sterują starą grą — do archiwum, poza wspólnym rdzeniem harnessu (CDP, zrzuty), który bierze nowa gra.
- `AGENTS.md` i reguły: zasada 1 („rozgrywka 2D jest źródłem prawdy”) znika; nowy rdzeń zasad pod grę 3D; reguły obszarów
  z archiwum przechodzą do `docs/` jako opis historyczny.

## 4. Decyzje techniczne sesji prowadzącej (do zmiany, gdy krok pokaże inaczej)

- CZYSTY RDZEŃ (zasada przyjęta przez użytkownika 12-13): rdzeń symulacji nowej gry — fizyka okrętów, pociski, AI, świat
  okrętów — to czyste moduły: bez three, bez strony / DOM / `window`, rozkazy na wejściu, migawka stanu na wyjściu. Obraz
  (three.js WebGPU przez Core3D, w Electronie) i powłoka strony tylko wysyłają rozkazy i czytają migawkę. Cel: rdzeń da się
  kiedyś przenieść do kodu natywnego obok Electrona albo podmienić sam obraz bez pisania gry drugi raz.
  Do tematu zmiany silnika wracamy, gdy spełni się jeden z warunków: użytkownik chce konsol; po pierwszej działającej grze
  bitwa docelowej wielkości nie mieści się w procesorze mimo workera; potrzebna funkcja karty, której WebGPU nie ma. Pierwszym
  krokiem byłby wtedy rdzeń w kodzie natywnym, nie wymiana całego silnika. Pomiary stojące za radą „nie teraz”: Rust → WASM
  dla belek × 1,13–1,16 (piki to algorytm, nie język), karta ma zapas, wąskim gardłem jest procesor w fizyce.
- Renderer: Core3D zostaje jedynym rendererem. Obraz okrętów na szkielecie (płyty, belki, dysze — dziś własny renderer dema)
  przechodzi na Core3D jako moduł.
- JEDNA KAMERA 3D (decyzja użytkownika 12-13, druga uwaga po locie — zastępuje „dwie kamery” z punktu niżej): gra ma jedną
  kamerę — perspektywę Core3D (ścieżka `free3d`, wspólna głębia). Dwa STANY tej samej kamery: zablokowana (domyślna; poza jak
  rzut izometryczny — z południa, pochylenie 40°, odległość z zoomu, środek kadru z rigu) i wolna (PPM obrót). Stuknięcie
  Alt: wolna zaczyna z bieżącej pozy, powrót do zablokowanej płynnie. Kamera ortograficzna pochylona („oszukana”) znika z gry;
  wszystko, co działało tylko w niej (maska słońca, refrakcja, nakładka czujników, mgła wojny, kilwater), musi zadziałać
  w perspektywie w swoim kroku — wariantów pod ortho nie rozwijamy.
- JEDEN ŚWIAT 3D (decyzja użytkownika 12-13 po locie — zastępuje moją pierwszą wersję tego punktu): kamera domyślna (rzut
  równoległy pod 40°) i wolna (perspektywa) patrzą na tę samą scenę — te same pozycje i rozmiary ciał i okrętów, prawdziwe
  przesłanianie (wspólna głębia); Alt zmienia tylko rzut i punkt widzenia. Żadnych sztuczek dawnej kamery pochylonej (planeta
  zawsze pod statkiem, tarcza zmniejszona do R·cos, ciała na z = −50 000). Ciała niebieskie stoją w płaszczyźnie gry
  (środek kuli na z = 0, prawdziwy promień). Skutki: nad planetą się nie przelatuje, okręt za kulą planety jest zasłonięty,
  wlot w kulę planety (np. włazem w ringu) to początek LĄDOWANIA (do zrobienia; łączy się z planetą seamless i city
  builderem); trasy TRAVEL TO i warp w kroku 2 omijają kule planet. To, co gaśnie na ścieżce wspólnej głębi (maska słońca,
  refrakcja, nakładka czujników, pass kilwatera), naprawiamy, gdy krok tego potrzebuje — czujka w kroku 4, kilwater w kroku 2.
- Szkielet domyślny w grze: RZADKI z Blendera (przyjęty przez użytkownika 12-13); pełny zostaje w demie pod przełącznikiem.
- Symulacja: worker fizyki z dema (okręty, lot, pociski, AI) w czystych modułach; strona trzyma lustro i rysuje. Worker renderu
  odłożony — pierwsza wersja rysuje na wątku strony (fizyka i tak jest w workerze).
- Okręty wyłącznie na szkielecie z płytami; woksele zostają dla miast i budowli.
- Pierwsza wersja: Układ Słoneczny, start prosto do gry (bez menu), bez kolizji z planetami i płytą ringu, bez zapisu.
- Gra nie mieszka w HTML: strona to cienka powłoka, pętla i klej w modułach `src/`.
- Alt (interpretacja słów użytkownika z 12-13): naciśnięcie przełącza tryb dowodzenia — wolna kamera, a od kroku z flotą
  także rozkazy (następca trybu floty z G); drugie naciśnięcie wraca do kamery okrętu. W kroku 1 sam przełącznik kamery.
- Klawisze, które straciły miejsce przez R / F: taran (dawne F) idzie na G, naprawa dronami (dawne R) na Spację, pauza na P (od 2026-12-15 pauza na `Pause` / `` ` ``, P = licznik wydajności)
  (decyzja użytkownika 12-13). Żadnej z tych akcji nie ma w krokach 1–2.
- NIEBO NIERUCHOME (słowa użytkownika 12-14, § 1): w nowej grze niebo jest w nieskończoności — obraz nieba i gwiazd tła
  zależy wyłącznie od orientacji kamery; lot, hipercruise i warp go nie obracają. Dawne „prawo tempa nieba” (sfera obracana
  z drogi statku, `src/3d/skyScroll.js`; skok Ziemia → Jowisz obracał niebo o ~90–150°) i płaskie warstwy gwiazd z paralaksą
  zostają tylko poza flagą jednego świata (dema, stara ścieżka). Wrażenie prędkości w 3D mają dawać rzeczy prawdziwe:
  efekt napędu, drobiny przy okręcie, paralaksa planet w perspektywie.
- ZEGAR SYMULACJI: `SimClock.advance` woła tylko powłoka (`start.js`, raz na krok fizyki) — moduły kroków go nie przesuwają.
- SKALA UKŁADU (stan do decyzji użytkownika, § 6 pkt 5): układ ma skalę gry 2D — promienie planet są ~840 razy za duże
  względem orbit (Ziemia R 37,8 tys. j. na orbicie 1,06 mln j.; Ziemia ↔ Mars przy ziarnie startu 425 tys. j., czyli ~5,6
  średnicy Ziemi — bliżej niż Księżyc od Ziemi w tej mierze), a wszystkie środki leżą w jednej płaszczyźnie. W perspektywie
  daje to wrażenie makiety: z okolic Wenus Ziemia ma 6,7° kadru, Mars 3,2°.

## 5. Kroki — od tego, co gracz robi

Krok 0 — porządki (nie daje nic do oblecenia; idzie równolegle z krokiem 1): wycięcie według § 3, przecięcie łańcucha
Core3D → kadłuby 2D, nowe `AGENTS.md` i reguły, przegląd testów.

| Krok | Co gracz robi po kroku | Z czego składamy | Czego brakuje |
|---|---|---|---|
| 1. Lot przy Ziemi, walka od razu | Leci Atlasem (z pionem) wokół Ziemi i ringu, w kamerze izometrycznej i wolnej; taranuje i ostrzeliwuje trzy kukły (Bellator, frachtowiec, Iron Skull), które się rozpadają | start świata z `dema/warp-ped.js` (Słońce, planety, ringi, pas, niebo na Core3D); fizyka, worker i lustro z `dema/statki-szkielet/`; `cameraRig.js`; `src/input` | nowa strona gry i adapter stanu (`RenderWorld`); obraz płyt i belek na Core3D; okręt przy prawdziwych współrzędnych (świat 5–10 mln j. — fizyka zmierzona: działa); minimalny HUD (prędkość, kurs, wysokość) |
| 2. Lot od planety do planety | Skacze Ziemia → Mars → pas → Jowisz, przelatuje przez pas asteroid | czyste moduły `warpDrive.js`, `travelNav.js`, `driveModes.js`; obraz warpa „kilwater” (etap A); pole pasa `beltWorld.js` | automat skoku jako moduł (dziś tylko w starym `index.html`); kadr skoku dla nowej kamery; kilwater w kamerze wolnej; studnie planet jako strefy |
| 3. Prawdziwa broń | Strzela z wież Atlasa pociskami: odpadają płyty, pękają belki, okręt się rozpada; cele pojawiają się i znikają w biegu | trafienia dema (`strzal`, `belkiStrzalu`), miejsca gniazd w danych szkieletu, modele wież `weapons3D.js`, efekty `WeaponFx`, lot rakiet `rakietyLot.js`, tabele broni | świat okrętów (dodawanie i usuwanie w biegu, odsiewanie par); pociski jako byty świata z wysokością; wieża z pełnym obrotem mocowania; rekord strzału z kierunkiem 3D; celownik |
| 4. Interfejs i skaner | Widzi kokpit i radar, wykrywa kontakt skanerem, namierza cel, ma znaczniki w świecie i czujkę | `sensorSystem.js`, `sensorPicture.js`, kokpit i radar z `src/ui`, obraz skanu X, `View3D` | adaptery danych (encja z wysokością, `view`), logika skanu X jako moduł, rejestr akcji i mysz od nowa; czujka w kamerze wolnej — osobno |
| 5. Przeciwnik lata i strzela | Pojedynek Atlas ↔ Bellator, potem jeden na kilku; wrak przestaje strzelać i dryfuje — to jest „działająca gra” według miary | model lotu `shipFlightModel.js` przez adapter (jak gracz w demie), mózgi `capitalAI.js` (decyzje zostają), siatka AI, `leadAim3D` z myśliwców | regulator pionu NPC; warstwa „świat AI” zamiast globali okna; wieże NPC na gniazdach 3D; wybór celu wyjęty ze starego `index.html` |

Po kroku 1 kroki 2, 3 i 4 dotykają różnych plików — mogą iść równolegle w osobnych sesjach; krok 5 potrzebuje 3 i 4.

Dalej, poza miarą (kolejność do ustalenia z użytkownikiem): menu, opcje grafiki i zapis; ruch statków handlowych w tle
(ruch v2 — most i worker idą bez zmian, jeśli mapa układu zostaje ta sama); stacje i handel; kolizje z ringiem, planetami
i skałami pasa, hale K-7; szyki i floty AI, myśliwce; mapa gwiezdna 3D; kampania od nowa; worker renderu; city builder jako opcja.

### Miejsca na planetach do wymodelowania

Skan X i namiar PPM pokazują sygnały z `src/data/miejscaPlanet.js`. Na późniejszy etap zostają modele 3D i rozstawienie obiektów na gruncie.
Same znaczniki nie tworzą załóg, uzbrojenia ani rynku.

- [ ] Bazy wojskowe z hangarami, lądowiskiem i stanowiskiem dowodzenia.
- [ ] Baterie obrony planetarnej z działami, radarem i zasilaniem.
- [ ] Opuszczone placówki badawcze, laboratoria i obserwatoria.
- [ ] Wraki na powierzchni oraz źródła SOS, w tym kapsuły ratunkowe i uszkodzone lądowniki.
- [ ] Źródła tajemniczych sygnałów, w tym wejścia do schronów, przekaźniki i sondy atmosferyczne.
- [ ] Naziemne stacje handlowe i obiekty przy złożach. Po wyborze lokalizacji dopasować znaczniki do faktycznych miejsc.

Przy wpinaniu modeli brać pozycję obiektu i jego znacznika z tych samych współrzędnych. Zachować istniejące pola Żniwiarzy na Ziemi.

## 6. Pytania zadane użytkownikowi (kopia; odpowiedzi dopisywać tutaj)

1. (2026-12-13) Zgoda na wycięcie według § 3 w osobnej gałęzi? Rekomendacja: tak. — odpowiedź: „tak”.
2. (2026-12-13) Klawisze pionu: R / F (naprawa dronami → `=`, system F → Spacja, pauza → P) czy Spacja / C?
   Rekomendacja: R / F (słowa użytkownika z 12-09). — odpowiedź: „r/f. daj na G rts tryb będzie zmieniony na command
   tryb na alcie.”
3. (2026-12-13) Kokpit na start: dzisiejszy (kopuła z radarem) przez adapter czy HUD projektowany od nowa pod 3D?
   Rekomendacja: dzisiejszy na start. — odpowiedź: „ok”.
4. (2026-12-13) Na G idzie naprawa dronami (dawne R) czy taran (dawne F)? Druga akcja dostaje Spację. Rekomendacja:
   naprawa na G, taran na Spację. — odpowiedź (przekazana przez poprzednią sesję prowadzącą): „taran na G” — naprawa
   dostaje Spację.
5. (2026-12-14) Brak głębi między planetami (zrzut: Mars „od razu za Ziemią”) — zrobić podgląd pod przełącznikiem w adresie:
   orbity rozsunięte ×5 i ×10 z prędkościami hipercruise'u i warpa pomnożonymi tak samo (czas podróży bez zmian), planety
   i ringi w dzisiejszym rozmiarze? Rekomendacja: tak, po scaleniu kroku 2; nachylenia orbit jako druga próba, jeśli samo
   rozsunięcie nie wystarczy. — odpowiedź (2026-12-14): „Tak, zrób podgląd”. Zlecone sesji kroku 2 (po rundzie
   poprawek z przeglądu): przełącznik `?orbity=5|10` w `src/gra/mapaUkladu.js` (orbity planet i pola pasa × N; rozmiary
   planet, ringów i Słońca bez zmian), prędkości hipercruise'u i warpa × N; bez parametru gra bit w bit. Wartość docelową
   wybiera użytkownik w locie.
   — DECYZJA (2026-12-14, po locie): „X10”. Skala ×10 staje się domyślną; przeliczenie reszty pod nią — sesja kroku 2.

Rozstrzygnięte przez sesję prowadzącą (bez pytania): § 4; gniazda Tempest 07–10 i Helios 15–16 w danych szkieletu stoją na
pokładzie, a decyzja użytkownika D3 z 12-06 mówi „pod kadłubem” — do poprawy w eksporcie z Blendera przy kroku 3.

## 7. Dziennik

- 2026-12-13: start. Dane okrętów w repo, praca innych sesji zapisana, tag starej gry, pięć audytów (`docs/nowa-gra/`),
  ten plan. Paczka archiwum: w budowie (agent w tle).
- 2026-12-13: pełne testy na stanie tagu (`node scripts/pelne-testy.mjs`): 6149 testów, 6031 zielonych, 7 czerwonych,
  109 pominiętych, 2 „todo”. Czerwone są w pracy innych sesji zapisanej tego dnia bez zmian treści (nie naprawiane — stan
  faktyczny archiwum): `demaIndex` (strona dema poza spisem), `hullCutPush`, `hullDamageMap` (stempel ran dema),
  `portBuildingSkinBake` (2 — wypiek kawałków bazy piratów), `warpBezSkal` (gaz przestrzeni: ośrodek pasa `null`),
  `weaponFeelParity` (receptura pocisku dema). Przy wycięciu: testy starej gry znikają, `demaIndex` do poprawy w spisie dem.

- 2026-12-13 wieczór: po zgodzie użytkownika ruszyły dwie sesje na Opusie w osobnych gałęziach z `main`: „Krok 0: wycięcie
  starej powłoki” i „Krok 1: lot przy Ziemi, walka od razu” (nowa strona `gra.html`, moduły `src/gra/`). Scalenie po przeglądzie
  sesji prowadzącej. Do czasu scalenia kroku 1 strona główna (`index.html`) po wycięciu to krótka strona z odnośnikami.

- 2026-12-13, 20:51: paczka archiwum gotowa — `Dokumenty\HULLFALL-archiwum\HULLFALL-checkpoint-stara-gra-2026-12-13.rar`,
  3,07 GB, rekord odzysku 3%, test RAR-a bez błędów. W środku: `CZYTAJ-MNIE.txt`, `gra\HULLFALL-stara-gra-2026-12-13.exe`
  (552 MB, zapisy w `Dokumenty\HULLFALL-stara-gra`, wersja `0.2.0-stara-gra`), `zrodla\` (stan tagu + 7 katalogów modeli
  budynków spoza gita, 1,7 GB), `historia-git\hullfall-historia.bundle` (1,49 GB, 135 refów, oba tagi), `zrzuty\` (8 kadrów
  z exe). Test exe: menu → kampania (intro K-7) → oddokowanie → lot, 0 błędów konsoli; ostrzeżenia: ok. 46 kompilacji shaderów
  w grze, 5 brakujących obrazków `assets/ships/ruch/*_empty.png` w paczce (są w źródłach, budowa Vite ich nie kopiuje) —
  nie naprawiane, opisane w `CZYTAJ-MNIE.txt`. Bez folderu `starsze-wydania\` (jest w paczce z 12-02).

- 2026-12-13 noc: obie gałęzie po niezależnym przeglądzie (2 agentów na Opusie, bez blokad) scalone do `main`
  (`30a017c8` krok 0, `211f758d` krok 1, wiersz reguły `gra-3d` w indeksie). Pełne testy scalonego drzewa: 5695, czerwonych 10 —
  7 znanych z tagu i 3 od braku modeli budynków w worktree; `npm test` zielony. `/gra.html` sprawdzony na serwerze użytkownika:
  gotowy, 0 pipeline'ów synchronicznych. Poprawka `tests/agentsMd.test.mjs`: limit znaków liczony bez CR.
- Długi po przeglądzie kroku 1 (w regule `gra-3d`, „Znane długi”): materiał płyt i belek budowany osobno na okręt — do KROKU 3
  (zanim okręty zaczną dochodzić w biegu); bufory iskier i dysz we float32 bez przesuwania początku — do KROKU 2 (lot daleko
  od Ziemi); przeliczenia znaków poza `src/gra/uklad.js`; `fizykaZdalna.js` w katalogu rdzenia.
- Poprawki po przeglądzie kroku 0 zlecone sesji wycięcia (druga runda na jej gałęzi): strażnicy `graBezGlsl` / `graBezHeksow`
  na całe `src/**`, test przecięcia Core3D ↔ `hullBodies`, przywrócenie testów modułów zostających (`fitPlanner`, iskry tarcia,
  zbiorniki, marker rdzenia ruchu), narzędzia tabel ruchu v2, zepsute pozostałości skryptów, sprostowania w `AGENTS.md`.
- Do decyzji użytkownika (zgłoszone w rozmowie): tag `checkpoint-stara-gra-2026-12-13` jest tylko lokalny, a narzędzia czytające
  stary `index.html` z tagu (`readOldIndexHtml`) nie zadziałają w świeżym klonie — rekomendacja: wypchnąć sam tag przy
  najbliższym pushu użytkownika.

- 2026-12-13 noc: runda poprawek kroku 0 scalona do `main` (`2eeb52b3`): strażnicy `graBezGlsl` / `graBezHeksow` liczą
  całe `src/**` i `ruch-v2.html`, szew liczy też `gra.html`; nowy test `core3dBezKadlubow2d` (Core3D nie sięga `hullBodies`);
  wróciły testy modułów zostających (`fitPlanner`, `storyResztki`, `sparkSystem3D`, `fuelTanks`, strażnicy tabel proxy) i narzędzia
  tabel ruchu v2 (`rdzenie-auto-ruchu`, `wieze-proxy-ruchu` — ten drugi czyta stary `index.html` z tagu); skrypty bez odwołań do
  starej gry. Testy obszaru 81 / 81, `/gra.html` wstaje bez błędów. Kroki 2–4 czekają na słowo użytkownika.

- 2026-12-13 noc, po pierwszym locie użytkownika: gra startowała na szkielecie pełnym (belki przebijały poszycie), a kamera
  40° pokazywała planetę sztuczkami dawnego prototypu `?izo` — inne miejsce statku niż w wolnej kamerze. Zlecone sesji kroku 1
  (runda na jej gałęzi): szkielet rzadki domyślny ze sprawdzeniem przebić; jeden świat 3D w obu kamerach (za flagą tylko dla
  `gra.html`, dema bez zmian), wykrycie wlotu w kulę planety z linią HUD, scena „jeden świat” w narzędziu zrzutów.
  Kroki 2–4 czekają na tę rundę (krok 2 i 4 zależą od nowej ścieżki kamery).

- 2026-12-13 noc: runda „jeden świat 3D + szkielet rzadki” scalona do `main` (`ea4efdbf`, poprawka testu `9675fd28`).
  Kamera 40° okazała się już prawdziwym rzutem równoległym — wystarczyła flaga `Core3D.jedenSwiat` (tylko `gra.html`): ciała
  środkiem w płaszczyźnie gry z prawdziwym promieniem w obu kamerach, wspólna głębia passów świata, zakres głębi z kul w kadrze
  (krok głębi przy Ziemi ok. 0,005 j.). Scena „jeden świat” narzędzia zrzutów: okręt przed Ziemią widoczny, za kulą zasłonięty,
  nad biegunem widoczny — tak samo w obu kamerach; Alt nie zmienia pozycji świata. Wlot w kulę planety: linia HUD, bez blokady.
  Start przeniesiony na zachód od Ziemi. Dema `warp-ped` i `warp-kilwater-gemini` bez zmian obrazu (różnice w progu szumu).
  Krok fizyki na rzadkim: ok. 0,11 ms w locie, 0,14 ms przy ogniu (pełny: 0,22–0,43).
- Przebicia belek rzadkiego szkieletu przez poszycie (narzędzie `scripts/okrety-przebicia.mjs`; sprawa DANYCH z Blendera, w obrazie
  nic nie maskujemy): Atlas 18 belek nad poszyciem (do 33 j., dziób) i 4 pod dnem; Bellator 15 (do 6,3 j.) i 12; frachtowiec 1 i 2;
  Iron Skull 6 (do 60,7 j.) i 58 pod dnem (do 87 j.). Pełny szkielet dla porównania: Atlas 1155 nad i 742 pod. Do poprawy w
  `.tmp/blender/fizyka-wspolne/rzadki.py` (osobna praca na danych).
- Na ścieżce jednego świata nie działa jeszcze (lista w regule `gra-3d`): maska słońca (cienie ciał liczone jak na płaskiej
  płaszczyźnie; w wolnej kamerze wyłączona), poświata planet na kadłubie przed kulą (niesprawdzone), refrakcja, gorące
  powietrze, nakładka czujników, mgła wojny, pass kilwatera — wchodzą z krokami 2 i 4.

- 2026-12-13 noc: na słowo użytkownika („Tak, startuj”) ruszyły cztery sesje na Opusie: krok 2 (lot planeta–planeta, warp;
  gałąź `nowa-gra-krok2`), krok 3 (wieże i pociski; `nowa-gra-krok3`; właściciel zmian w rdzeniu okrętów), krok 4 (kokpit,
  radar, skaner; `nowa-gra-krok4`) i poprawka danych szkieletu rzadkiego (w folderze głównym, narzędzie w `.tmp/blender/
  fizyka-wspolne`). Przed startem powłoka dostała REJESTR MODUŁÓW (`src/gra/moduly.js`, commit `8bfcdaf3`): każdy krok
  wpina się jednym modułem z własnego katalogu (`src/gra/naped/`, `walka/`, `interfejs/`) przez stałe haki, bez edycji
  `start.js` — żeby trzy kroki nie gryzły się przy scalaniu. Wiersze indeksu reguł dopisuje sesja prowadząca przy scaleniu.
  Każda sesja ma w briefie wymóg pełnych testów przed raportem (po trzech testach tekstu źródła złapanych dopiero po scaleniu).

- 2026-12-13 noc: piąta sesja na Opusie — „Atmosfera planet w nowej grze jak w demach” (gałąź `nowa-gra-atmosfera`): w trybie
  jednego świata dawna poświata planet (pre-pass halo, `planetHaloPass`, płaska tarcza limbu) ma ustąpić atmosferze z dem
  `planeta-seamless` / `planeta-zblizenie` jako prawdziwej bryle ze wspólną głębią, w obu kamerach; dema bez zmian.

- 2026-12-13 noc: decyzja „jedna kamera 3D” — runda zlecona sesji kroku 1 (kamera, część kamery w `start.js`, kontrakt
  `t.cam` i czyste funkcje rzutu dla modułów, głębia perspektywy); sesje kroków 2, 3, 4 i atmosfery dostały dopisek, że
  „w obu kamerach” znaczy teraz „w kamerze 3D, w pozie zablokowanej i wolnej”, a wariantów pod kamerę ortho się nie robi
  (krok 2: kilwater w perspektywie obowiązkowo; krok 4: czujka w perspektywie albo plan na osobną rundę). Dopiski czekają
  w kolejce tych sesji do końca ich bieżącej tury — sprawdzić przy przeglądzie.

- 2026-12-14: JEDNA KAMERA W `main` (`27264542`; runda kroku 1: `2c84eb55`, `5071fec7`). Przegląd kodu i zrzutów przez
  sesję prowadzącą, testy obszaru 31/31, pełny zestaw w worktree scalania: 5724 testy, 10 czerwonych — same znane (7 +
  3 `budynkiMiasta*` bez modeli w worktree); `/gra.html` na 5173: gotowa, 0 błędów, 0 pipeline'ów synchronicznych, kamera
  `zablokowana`. Kontrakt `t.cam` i funkcje `rzutNaEkran` / `promienEkranu` — nagłówek `src/gra/moduly.js`, `src/gra/kamera.js`.
- 2026-12-14: kroki 3, 4 i atmosfera dostały rundę „dociągnij `main`, przepnij na jedną kamerę” (każda gałąź gryzie się
  z kamerą w 1–2 plikach). Krok 3 przeszedł niezależny przegląd (agent na Opusie, tylko odczyt): rdzeń walki czysty;
  do poprawy przed scaleniem — cień płyt liczony z cudzych danych w passie cienia (`material.uniforms` zamiast
  `object.material.uniforms`), stan modułu strony po resecie, podwójne wieże Iron Skulla (rozstrzygnięte: bez modelu
  zastępczego), pule efektów na prawdziwej wysokości w perspektywie, zegar symulacji do powłoki. Przyjęte odstępstwo do
  czasu workera renderu: `WeaponFx` wołane wprost z modułu strony (wpis w długach reguły).
- 2026-12-14: uwaga użytkownika po warpie (§ 1) → sesja na Opusie „Niebo nieruchome w nowej grze 3D” (gałąź
  `nowa-gra-niebo`, start z `main` z jedną kamerą); krok 2 dostał dopisek: nie opierać wrażenia prędkości na ruchu nieba.
  Zrzut „Mars od razu za Ziemią” policzony z mapy układu (§ 4 „Skala układu”) — pytanie 5 w § 6 czeka na odpowiedź.
- 2026-12-14: informacja od sesji „Nowy efekt warp izometryczny”: użytkownik wybrał „Lejek ze śladem” (kilwater jako bryła
  refrakcji wokół wygiętego toru), najpierw demo — sesja „Warp: lejek ze śladem — demo na silniku” (gałąź
  `claude/warp-lejek-285cd5`; nowe `src/3d/warp/kilwater/lejek*.js`, `dema/warp-lejek.html`). STYK Z KROKIEM 2: kopiuje
  linia w linię jego zmiany w `src/3d/core3d.js`, `kilwaterTSL.js`, `kilwaterGracza.js` — przy scalaniu kroku 2 przekazać
  jej, co w tych plikach doszło po `e4f99609`, i dać znać o wejściu kroku 2 do `main`. Lejek do `main` i wpięcie w
  `src/gra/naped/obrazSkoku.js` — dopiero po ocenie użytkownika. Krok 2 dostał doprecyzowanie: ścieżek kamery ortho
  w tych trzech plikach nie usuwać (dema), warianty ortho znikają tylko z kodu gry.
- 2026-12-14: W `main` — dane szkieletu rzadkiego (`4c4974af`, sesja danych: 0 belek poza poszyciem w czterech okrętach;
  dawne liczby przebić były w części błędem miary, prawdziwe przebicia ukrywała bryła generatora), NIEBO NIERUCHOME
  (`34f25d0c`; po 4 s lotu z dopalaczem gwiazdy 0 px zamiast 72 px; płaskie warstwy gwiazd, zasłona pasa i błyski burzy
  wyłączone w jednym świecie; A/B `?nieboRuch=1`) i ATMOSFERA PLANET jako bryła (`08d8038b`; tylko kamera perspektywy,
  koszt GPU w granicach szumu). Pełny zestaw na scalonym drzewie: 5733 testy, 10 czerwonych — same znane. `/gra.html` na
  5173: gotowa, 0 błędów, 0 pipeline'ów synchronicznych.
- 2026-12-14: KOLEJNOŚĆ SCALANIA DALEJ: krok 2 → krok 3 → krok 4 (ostatni, bo spina dane napędu i walki w kokpicie).
  Przegląd kroku 4 (agent na Opusie): blokada — encje interfejsu po numerze okrętu na liście zamiast po id (namiar zostaje
  na „duchu” po usunięciu okrętu w biegu); do tego adaptery stanu kroków 2 i 3. Rozstrzygnięcia sesji prowadzącej: F5
  zostaje przeładowaniem strony (taran pokazowy → F4; układ deweloperski F4 / F6 / F7 / F8 / F9 / F10); skan i namiar
  liczone na stronie przyjęte do kroku 5 z warunkiem przeniesienia do rdzenia, zanim sięgnie po nie AI albo broń.
  Krok 3 po rundzie poprawek (cienie płyt w passie cienia, reset, Iron Skull bez zastępczych wież, pule efektów na
  prawdziwej wysokości, `SimClock.advance` w powłoce) — gotowy do scalenia po kroku 2.
- 2026-12-14: KROK 2 W `main` (`c1766edc`; gałąź w stanie `58893053`): lot od planety do planety — panel celów podróży
  (N / B wybór, Enter TRAVEL TO), hipercruise (O), warp (CapsLock / 9), automat napędu w rdzeniu, kilwater w perspektywie.
  Niezależny przegląd (agent na Opusie): twardych blokad brak; runda poprawek zlecona sesji kroku 2 jako drugie scalenie
  (przestrzelenie punktu wyjścia przy 404 tys. j/s, ponowne planowanie trasy po zatrzymaniu, CapsLock w TRAVEL TO kończy
  całą podróż, stare ślady styku w trybie „ducha”, pełne wysyłki iskier i płyt w skoku, spójny `t.cam` po kadrze skoku,
  gałęzie `WarpNurt` „jak z góry” wyłączone w perspektywie). Pełny zestaw na scalonym drzewie: 5746 testów, 10 czerwonych —
  same znane; narzędzie zrzutów (start, kamera, niebo, lot): 0 błędów, 0 pipeline'ów synchronicznych, Ziemia → Mars 59,9 s.
  Przy scalaniu: `body.bez-hud` chowa też `#naped-panel` (psuł pomiar nieba). Krok 3 nie scalił się po kroku 2 (5 konfliktów
  w `scena.js`, `migawka.js`, `fizyka.worker.js`, `obrazOkretow.js`, regule) — sesja kroku 3 dociąga `main` sama;
  rozstrzygnięcie: w skoku i ładowaniu skoku wieże gracza nie strzelają. Sesja lejka warpa dostała listę zmian w trzech
  wspólnych plikach.
- 2026-12-14: KROK 3 W `main` (`633b7ec1`; gałąź w stanie `2814e4c1`, po dociągnięciu `main` z krokiem 2): strzał z wież
  Atlasa (1 / 2 / 3 — działa Tempest, bateria główna Yamato L, rakiety; LPM ogień), świat okrętów w biegu (F6 dodaj kukłę,
  F10 usuń, F7 dawna broń testowa), graf płyt i belek raz na rodzaj, cienie płyt poprawne w passie cienia, broń gracza
  zablokowana w skoku i ładowaniu skoku, wieże liczone względem początku przy graczu (scena przy Marsie: 431 tys. j. od
  początku fizyki, bez drgań). Scalone drzewo różni się od gałęzi sesji tylko wierszem indeksu i planem; sesja: 21 scen
  narzędzia z kodem 0, 0 pipeline'ów synchronicznych, pełny zestaw — same znane czerwone; u mnie testy obszaru 119 / 121
  (2 pominięte), `/gra.html` na 5173: gotowa, 0 błędów, haki `naped` i `walka`. Krok 4 dostał sygnał do końcowego scalenia
  (adaptery napędu i walki, układ panelu celów i karty celu, klawisze F4 / F6–F10 bez F5).
- 2026-12-14: KROK 4 W `main` (`adf3b501`; gałąź w stanie `cd9669cb`, po dociągnięciu `main` z krokami 2 i 3): kokpit
  (kopuła z radarem) z danymi okrętu, napędu (łuk prędkości z maksimum trybu, HIPERCRUISE / WARP, cel podróży na radarze)
  i grup broni (sloty 1 / 2 / 3 z `walka.grupy()`), skan X, namiar T / Tab (encje po okręcie — namiar spada po usunięciu
  celu i po resecie), znaczniki i celownik w rzucie kamery perspektywy, karta celu pod panelem celów podróży, H chowa cały
  interfejs. Klawisze deweloperskie: F4 taran pokazowy, F6 kukła, F7 broń testowa, F8 kukły / wraki, F9 okręty od nowa,
  F10 usuń kukłę (F5 zostaje przeładowaniem strony). Czujka (PPM) odpięta do rundy „czujka w perspektywie” (plan w regule
  `interfejs-gry`). Pomiar sesji przy 5120 × 1440: kokpit w granicach szumu (nakładka 0,097 ms na klatkę). Scalone drzewo
  = gałąź sesji + wiersz indeksu; testy obszaru 86 / 87 (1 pominięty), `/gra.html` na 5173: gotowa, 0 błędów, haki `naped`,
  `walka`, `interfejs`. STAN: kroki 0–4 planu są w `main`; krok 5 (przeciwnik lata i strzela) czeka na słowo użytkownika.
  Z raportu sesji nieba — propozycja wrażenia prędkości w 3D: pył kosmiczny jako prawdziwe drobiny wokół okrętu (moduł
  `src/3d/dust/` ma już wariant dla kamery perspektywy; nowa gra go nie ładuje).
- 2026-12-14: W `main` (`2c099a9d`) RUNDA POPRAWEK KROKU 2 I PODGLĄD SKALI UKŁADU. Poprawki z przeglądu: wyjście ze
  skoku liczone przed ruchem kroku (najszybszy napęd nie przestrzeliwuje), trasa liczona od nowa po zatrzymaniu, CapsLock
  w skoku kończy całą podróż TRAVEL TO, pary styku „ducha” bez starych śladów, wysyłki iskier i płyt w skoku tylko
  zakresem, `zastosujKadr` w `kamera.js` (spójny `t.cam`), w grze z „Nurtu” zostają kilwater i opływ hipercruise'u
  (flaga `tylkoKilwater`), błąd dolotu ~150 j. zamiast ~1,2 tys. PODGLĄD: `gra.html?orbity=5` / `?orbity=10` — jednostka
  AU mapy × N w `mapaUkladu.js` (orbity planet i pola pasa), warp i ręczny hipercruise × N, far kamery × N; bez parametru
  układ bit w bit (test). Liczby sesji: tarcza Ziemi spod Wenus 6,97° → 1,35° → 0,67°, Marsa 3,30° → 0,65° → 0,32°;
  Ziemia → Mars 60,1 / 57,3 / 57,2 s; przy Jowiszu w ×10 (31 mln j. od początku fizyki) obraz nie drga. NIESKALOWANE (do
  przeliczenia, gdy użytkownik wybierze skalę): liczba gęstych pól pasa rośnie N² (51 → 1329 → 5379) i start pasa się
  wydłuża, strefy omijania i studnie z rozmiaru ciał, czas skoku `WARP_TRIP`, progi „Nurtu” (`CAMERA_JUMP`,
  `WARP_CUT_SPEED`), prędkość strug kilwatera, ekonomia ruchu v2, rozmiar Słońca na niebie. Scalone drzewo = gałąź sesji;
  u mnie testy obszaru 155 / 157 (2 pominięte), `/gra.html?orbity=10` na 5173: gotowa, 0 błędów. Decyzja o skali — czeka
  na ocenę użytkownika w locie.
- 2026-12-14: dwie decyzje użytkownika (§ 1) → (1) zasada „przełącznik w grze, nie parametr adresu” w `AGENTS.md` (haki
  przekrojowe, logika gry) i w pamięci; sesja na Opusie „Przełączniki w grze zamiast flag w adresie” (gałąź
  `nowa-gra-przelaczniki`): czysty rejestr `src/gra/przelaczniki.js`, panel pod F2, `ctx.przelaczniki`, pierwszy
  przełącznik „Skala układu ×1 / ×5 / ×10” (przeładowanie z zapamiętanym wyborem; parametr adresu zostaje tylko dla
  narzędzi). (2) NAMIERZANIE PLANET zlecone sesji kroku 4: kursor trzymany ~0,7 s na ciele ładuje pierścień, ciało staje się
  wybranym celem podróży (tym samym co N / B), prawy klik na oznaczonym = TRAVEL TO; małe ciała łapane w promieniu
  ekranowym, dyskretne znaczniki ciał; w wolnej kamerze klik odróżniany od przeciągnięcia. Karty „Pas jako bryła” i „Pył 3D”
  wystawione ponownie z przełącznikiem w grze zamiast parametru adresu; karta „Krok 5” bez zmian.
- 2026-12-14: WORLDSMITH jako wzorzec (§ 1): klon `C:\Users\Szymon\Documents\GitHub\worldsmith` (z
  `github.com/ovidiuvio/worldsmith`, commit `6d1c239`; MIT, © 2026 Ovidiu Ionescu; poza naszym repo, tylko do czytania).
  Surowy WebGL2 + GLSL z własnymi passami — przenosimy metodę na TSL w `Core3D`, nie kod; przy przeniesieniu nota
  o autorze i licencji w `docs/ZASLUGI.md`. Pola asteroid: `src/render/special/asteroids.js` (skały w objętości, fotometria
  regolitu, mapa cienia, pył objętościowy); Słońce: `src/render/sky.js` (`SUN_FS`) i blask w `src/render/post.js`.
  Wystawione karty (czekają na użytkownika): „Słońce nowej gry według worldsmith” i „Pas asteroid 3D według worldsmith”
  (zastępuje kartę „Pas jako bryła”); użytkownik uruchomił kartę „Pył kosmiczny 3D”; karta „Krok 5” czeka.
- 2026-12-14: W `main` (`085ef681`) cztery gałęzie scalone razem: PANEL PRZEŁĄCZNIKÓW (F2 / przycisk w lewym dolnym
  rogu; rejestr `src/gra/przelaczniki.js`, `ctx.przelaczniki`; „Skala układu” ×1 / ×5 / ×10 z „Zastosuj” i przeładowaniem;
  parametry adresu tylko dla narzędzi), NAMIERZANIE PLANET (kursor ~0,7 s na ciele albo jego grocie przy krawędzi ładuje
  pierścień, ciało staje się celem podróży, PPM klik = TRAVEL TO; wejścia `celeSwiata` / `wybierz` / `lecDoWybranego`
  w module napędu), PYŁ KOSMICZNY 3D (drobiny stojące w świecie, smugi z prędkości okrętu, w skoku gasną; przełączniki
  „Pył kosmiczny” i gęstość; pomiar sesji: koszt GPU w szumie) i POPRAWKA czarnych linii pasa (dno ośrodka pasa schowane
  w jednym świecie). Kolejność modułów: napęd, walka, pył, interfejs, przełączniki. Na scalonym drzewie: testy obszaru
  128 / 129, narzędzie zrzutów (start, przełączniki, namierzanie, lot) kod 0 i 0 pipeline'ów synchronicznych, pełny
  zestaw 5811 testów — 10 znanych czerwonych; `/gra.html` na 5173: gotowa, 0 błędów.
- 2026-12-14: SŁOŃCE i PAS 3D (karty uruchomione przez użytkownika) po niezależnych przeglądach (agenci na Opusie) dostały
  rundy poprawek przed scaleniem. Słońce: blask i sonda budowane tylko przy `Core3D.jedenSwiat` (dziś zmieniały shader
  postu wszystkich stron), blask z kątów przy dużej tarczy ze środkiem poza kadrem, rozgrzewka dawnego Słońca pod
  przełącznik, cięcia kosztu (pomiar sesji +0,4 ms GPU przy 5120 × 1440, cel 0,3), uczciwa nota: część kodu to tłumaczenie
  GLSL → TSL z Worldsmith (MIT). Pas: w objętości lotu tylko pasmo gry i gruz (środek i głębia zostają tłem poza warstwą
  lotu, wyłączenia wokół olbrzymów w 3D), pył pasa liczony symetrycznie, wysokość i światło skały raz przy wczytaniu,
  luźniejsze progi przebudowy koszyków. Obie sesje podpinają przełączniki w grze po dociągnięciu `main`.
- 2026-12-14: W `main` (`9e150d9e`) NOWE SŁOŃCE Z BLASKIEM (tarcza z pociemnieniem brzegowym, granulacja, korona,
  protuberancje; blask w poście Core3D z sondą zasłonięcia — tylko przy `Core3D.jedenSwiat`, bez flagi WGSL postu jak
  dotąd; przełączniki „Słońce: dawne / nowe” i „Blask Słońca: słaby / średni / mocny”; kod w części przetłumaczony z GLSL
  na TSL z Worldsmith — nota w `docs/ZASLUGI.md`). Koszt z pomiaru sesji w jednym przebiegu przy 5120 × 1440: +0,36 ms GPU
  ze Słońcem w kadrze z Ziemi (cel 0,3 — przyjęte, korona zostaje z 3 oktawami). Scalone drzewo: testy obszaru 144 / 144,
  pełny zestaw 5822 testy — 10 znanych czerwonych; `/gra.html` na 5173: gotowa, 0 błędów, 0 pipeline'ów synchronicznych.
  Wcześniej tego dnia weszły przełączniki namierzania planet (`980b8822`: czas ładowania, etykiety, groty; ładowanie stoi
  przy LPM i przeciąganiu kamery). W TOKU: pas asteroid 3D (poprawki po przeglądzie), czytelność napisów interfejsu na
  jasnym tle (sesja kroku 4), krok 5 — przeciwnik lata i strzela (karta uruchomiona przez użytkownika).
- 2026-12-20: WIEŻE MARSA POCHYLONE JAK W MODELU W `main` (`5e6ba0ec`, agent Opus, przegląd — sesja prowadząca). Mocowanie wieży
  ma w rdzeniu pełną orientację (oś obrotu = normalna płyty): namiar, limity pochylenia, wylot lufy, linia ognia, obrona
  punktowa i kurs bojowy AI liczą się w układzie mocowania; pion i wieża dolna to szczególny przypadek tej samej ścieżki.
  Pochylone: 6 wież burtowych pancernika (22,5° za burtę) i 2 wieże „Obrona P / L” M-07 (29°), bez poziomych kołnierzy;
  oba okręty wyeksportowane od nowa (GLB, oba profile, dolne baterie, LOD; przebicia 0). Supercapital bez zmian — jego
  model nie ma pochylonych wież (stopy na pochyłym pokładzie dokłada eksport). Okręty TN i piratów: skrót stanu bitwy
  (7 okrętów, 900 kroków) identyczny przed i po, test `wiezePochylone`. Sprawdzenie: pełny zestaw na gałęzi 6460 zielonych,
  10 czerwonych — wszystkie znane; w `main` testy wież, walki, obrony punktowej i AI zielone; scena `wiezeMarsa` narzędzia
  zrzutów kod 0, zbliżenia obejrzane. Reguła `walka-3d` wróciła pod limit (pomiary do `docs/nowa-gra/KROK3-walka-…`).
  ZOSTAJE: pochylone wieże burtowe sięgają nisko za burtę (częściowo praca dolnych baterii) — do oceny; pochylona wieża
  na oderwanej płycie w locie bez zrzutu.
- 2026-12-20: OKRĘTY I MASZYNY MARSA W GRZE (`cc00a668`; dwóch agentów Opus w osobnych katalogach roboczych, przegląd i scalenie
  — sesja prowadząca). OKRĘTY: pancernik (700 j.), niszczyciel M-07 (320 j.) i fregata M-14 (160 j.) — eksport szkieletu
  z płytami (`scripts/blender/mars/eksport_gry.py <model>`, oba profile po `sprawdz.py`, dolne baterie, przebicia szkieletu
  rzadkiego 0), rejestr, tarcza 8600 / 2600 / 800, reaktor 1100 / 540 / 240 HP, masa 60 / 30 / 12 tys.; uzbrojenie
  z arsenału Marsa (Phobos, Valkyrie, Hydra, Flak, laser PD) + nowa karta `mars_grot` (działo osiowe M-07: 900 obrażeń,
  stożek ±6°, przeładowanie 14 s) i torpedy M-14 (`torpedo_salvo`); panel G: przycisk „Flota Marsa”. LOD 0 / 0,5 / 1 / 2:
  pancernik 231 / 105 / 30 / 10 tys. trójkątów, M-07 129 / 74 / 14 / 5,6 tys., M-14 102 / 61 / 16 / 6,2 tys. MASZYNY:
  myśliwiec i bombowiec Marsa z trzema poziomami składanymi z brył (4452 / 1664 / 646 i 6581 / 1929 / 1051 trójkątów —
  pełne modele koncepcyjne miały 91 i 260 tys.), `node scripts/mysliwce-mars-gry.mjs --blender`; okręt z kluczem `…-mars`
  wypuszcza maszyny Marsa (flaga MARS w rekordzie maszyny). Koszt 3 eskadr w kadrze jak maszyn TN (GPU 1,1–1,5 ms przy
  1600×900). Fizyczne wnętrze (szkielet belek, części, komora reaktora) mają wszystkie okręty w grze — 10 modeli.
  Sprawdzenie: pełny zestaw na gałęzi 6452 zielone; czerwone znane + końce wierszy i pliki spoza gita w katalogu roboczym;
  dwa liczniki tabeli efektów broni poprawione przy scalaniu; w `main` testy okrętów, broni i LOD 140 z 140; sceny
  `start,floty,flotaMarsa` i `start,mysliwce,mysliwceMars` — kod 0, 0 pipeline'ów synchronicznych; zrzuty obejrzane.
  ROZSTRZYGNIĘCIA AGENTÓW (do oceny): wieże na skosach burt stoją pionowo na kołnierzu (gra nie pochyla osi wieży),
  dodatkowy laser PD na mostku M-14 (model go nie ma), role myśliwca / przechwytującego / szturmowego → myśliwiec Marsa,
  bombowca / torpedowca / kanonierki → bombowiec Marsa, czerwone pasy maszyn stałe. ZOSTAJE: Mars bez własnej strony
  konfliktu (panel G wybiera), start gry w narzędziu ~85 s i rozgrzewka ~42 s przy limicie 30 s (bez zmiany po dodaniu
  modeli), okręt AI strony sojuszniczej nie wypuszcza maszyn, skrzynia ładunku na LOD 1 / 2 bombowca i torpedowca TN.
- 2026-12-20: PRACA Z ASTRĄ 12-17 … 12-20 W `main` (`b22c1ce8` — 602 pliki z folderu roboczego jednym commitem, na słowo
  użytkownika; wcześniej tego dnia sesje Astry same zapisały m.in. `53dd670e`, `f4fc895c`, `53684d16`, `d64b37ce`, `23d97bdc`,
  `7b9c52d7`, `80895d5d`). Sesja prowadząca tylko PRZECZYTAŁA ten stan (trzech agentów + wyrywkowo kod), gry w ruchu nie
  oglądała. CO JEST W GRZE: start w stoczni Terra Nova (wariant C, Atlas przed tunelem R01), megastacja i porty C z Blendera,
  zabudowa Terra Nova i Planeta 21 z ringiem domyślnie wyłączone (reguły `ring-halo`, `stocznia-ringu`,
  `docs/nowa-gra/terra-nova.md`); okręty Hasta (niszczyciel TN), Custos (fregata TN) i supercapital Marsa (gracz przez F2
  „Okręt gracza”, NPC z panelu G), dolne baterie czterech starych okrętów, LOD floty (`lodFloty`); Hexlance (4) i Gungnir (8)
  na Atlasie, Yamato Capital, uzbrojenie Marsa z baterią Deimos, Hydrą i flakiem (reguła `superbronie-gry`); nośność kadłuba
  w % (`docs/nowa-gra/KADLUB-2026-12-18.md`), dźwięk dział, rakiet, bomb i silników. POZA GRĄ: pancernik, niszczyciel M-07,
  fregata i eskadra Marsa (tylko modele Blendera; `eksport_gry.py` ma na sztywno supercapital), frachtowiec M03 (sceneria
  stoczni), wybuch reaktora Astry (moduł i demo, nie opcja w `AUTORZY`). ZOSTAJE: ring, stocznia i megastacja bez kolizji
  („etap makiety”), AI omija tylko okrąg ringu; energia z reaktora dla superbroni; rozgrzewka 35–37 s przy limicie 30 s
  i 3 kompilacje synchroniczne `tarczeDawne/*`, zabudowa Terra Nova do 10,1 ms GPU w najgorszym kadrze (liczby z dokumentu
  Astry, niemierzone ponownie); Mars bez strony w `ai/strony.js` (panel G wybiera ją jawnie); poza repo `HULLFALL_LOD.blend`
  i warsztat `.tmp/blender/fizyka-wspolne`. Fizyka dużej bitwy: po „luzie płyt” (`f1be3e40`, 12-17) krok 18,7 ms. Sprawdzenie po commicie: pełny zestaw 6466 zielonych, 6 czerwonych (5 znanych + nowy: reguła `stocznia-ringu` ma 50 398 znaków przy limicie 50 000 — do podziału przez sesję ringu), 118 pominiętych, 1 TODO.
- 2026-12-17: DUŻA BITWA — SIATKA PŁYT W LOCIE, ODGINANIE PŁYT I PANEL BITEW W `main` (`08564359`). Licznik P użytkownika
  (41 okrętów): fizyka 45 ms na krok przy budżecie 16,7, karta 12–13 ms, procesor strony ~9 ms. Przyczyna: każdy pocisk testował
  wszystkie oderwane płyty (po 90 s ~23 tys. w locie); `walka/siatkaWolnych.js` daje kandydatów z siatki, przebieg bitwy
  identyczny. Krok w Node, 20 na 20, 75–90 s: 52 → 31 ms (bez odginania płyt 77 → 16). Praca z głównego folderu (odginanie
  i wyginanie płyt, panel bitew pod G) zacommitowana na słowo użytkownika (`cd533f2d`). Pełny zestaw 6075 / 8 znanych
  czerwonych. NASTĘPNE: `zderzenie` i `_lot` płyt w locie (~10 ms — uśpić dalekie), koszt odginania, potem render i okręty
  na wątku strony. Scena `aiOdwrot` (ostrożny) kończy się śmiercią wroga w odwrocie — do przestrojenia.
- 2026-12-17: AI BEZ TARCZY WALCZY DALEJ W `main` (`8ef1d4f8`). Odwrót na odbudowę tarczy ma tylko agresja „ostrożny”.
  Bitwa 4 na 4 w Node (150 s): czas w odwrocie 57% → 0%, średnia odległość do celu 9,9 → 5,5 tys. j. ZALEGŁE: sceny `aiOdwrot`,
  `kadrOdwrot`, `odwrotProby` narzędzia muszą ustawić agresję „niska” (plik miał cudzą pracę w `main`). DO ZROBIENIA: szersza
  poprawa AI dużej bitwy (wspólny cel, role, manewr zamiast stania na dystansie) — po odnowieniu limitu 20 grudnia.
- 2026-12-16: PROMIENIE WYBUCHU I ŚWIATŁO NA OKRĘTACH W `main` (`13241cea`, autor Fable, przez `orch/nowa-gra`). Fala wybuchu
  (`5cb60b73`) leci w losowej płaszczyźnie i obraca się w locie o 45–75°. Promienie: druga instancja maszyny smug Słońca
  (`src/3d/wybuchReaktora/promienie.tsl.js`) — cień prawdziwych sylwetek (wrak, płyty, okręty) w mgiełce wybuchu; tło za
  wybuchem oznacza przesunięcie alfy o −16, bez wybuchu Słońce bez zmian. Światło punktowe na kadłubach
  (`swiatloKadluba.js`, do 2 źródeł, bez bramki cienia). F2 „Promienie wybuchu” wyłączone / zwykłe / mocne. Koszt promieni
  0,04–0,16 ms GPU w 5120×1440. Sprawdzenie: pełny zestaw 6061 zielonych, 8 znanych czerwonych; narzędzie (start,
  wybuchReaktora, wnRdzen, smugi) kod 0. ZOSTAJE: światło słabo łapią pokłady (pada płasko), bryły belek go nie mają
  (zmiana w `partia.js` — po cudzej pracy nad odgięciami), koszt światła na kadłubach niezmierzony, rozsiew głębi
  widoczny z bliska na kadłubie stojącym w zalaniu.
- 2026-12-16: NOWY WYBUCH REAKTORA W `main` (`da390d3b`, autor Fable, przez `orch/nowa-gra`). Wzór zmierzony z nagrania
  (`docs/nowa-gra/WZOR-wybuch-nexus-2026-12-16.md`), zlecenie i kontrakt modułu `docs/BRIEF-wybuch-reaktora.md`, moduł
  `src/3d/wybuchReaktora/fable/`, klej `src/gra/wnetrznosci/wybuchReaktora.js` (kolejny autor = jeden wpis `AUTORZY`).
  Kolejność: zapaść do punktu, ostry dysk fali w płaszczyźnie okrętu, kula z rozpadającym się okrętem, po 1,3 s błysk,
  ~3 s zalania światłem, stygnąca chmura, ciemne smugi za szczątkami. F2: „Wybuch reaktora” (nowy / dawny) i „Barwa wybuchu
  reaktora” (pomarańczowa / zielona / błękitna). Po drodze użytkownik znalazł pasy na drugim wybuchu: numer wybuchu szedł
  do fragmentu interpolowany i obcięty do całości — teraz płaski i zaokrąglany, z testem. Koszt 5120×1440: dysk 0,11 ms,
  zalanie 0,43 ms, chmura na cały kadr 0,72–0,97 ms GPU. Sprawdzenie na stanie z `main` (w tym CIWS w partii 3D,
  `9660940a`): testy obszarów 154 zielone, narzędzie (start, wybuchReaktora, wnRdzen, obronaPunktowa, bomby, salwa) kod 0.
  CZEKA: ocena w grze (długość bieli z bliska, barwa), wersje Astry i Gemini, czy kadłuby w słońcu mają łapać światło
  wybuchu (zmiana materiału kadłuba), agonia jako drugi krok.
- 2026-12-16: KRESKI WYSOKOŚCI OKRĘTÓW I KONIEC PRZEŁĄCZNIKA „EFEKTY DZIAŁ” W `main` (`2d663b9d`, przez `orch/nowa-gra`,
  agent na Opusie). KRESKI (`9bea2fd8`): każdy okręt ma kreskę do płaszczyzny startu i znak kursu u stopy, w tej samej siatce
  co kreski maszyn (`src/gra/mysliwce/kreski.js`); przy płaszczyźnie, po zniszczeniu i w skoku gracza — bez kreski. Koszt na
  zamrożonym obrazie (~90 maszyn, 365–381 odcinków, 12 par na przemian): GPU +0,005 ms (Q1…Q3 −0,001…+0,013, przebieg
  z gęstymi próbkami, 1600×900), w 5120×1440 różnice ±0,06 ms w obie strony — w szumie; CPU bez różnicy. „EFEKTY DZIAŁ”
  (`1dfc673d`): gra zawsze rysuje Tempest i Yamato partią 3D, dawne receptury tylko w demie broni. Sprawdzenie: testy
  obszarów zielone, narzędzie (start, kreski, dziala3D, mysliwce, salwa) kod 0; w scenie `kreski` także śmierć okrętu
  i hipercruise. ZALEGŁE: w regule `walka-3d` zostało zdanie o przełączniku „Efekty dział” — plik miał w `main` cudzą
  niezacommitowaną pracę (odgięcia płyt), poprawić po jej zacommitowaniu.
- 2026-12-15: RAKIETY TRAFIAJĄ W DUŻY OKRĘT, WIĄZKI, BIERNE KUKŁY BEZ PD W `main` (`7aa5cba7`, przez `orch/nowa-gra`).
  RAKIETY (`52ed4876`, sesja broni): punkt celu leżał na pół wysokości OBRYSU — nad pokładem tam, gdzie kadłub jest niższy
  od nadbudówek (Atlas ~35% punktów), więc zapalnik odpalał w powietrzu; teraz punkt w kolumnie kadłuba z mapy wysokości
  (`punktWKolumnie`), a rakieta odpalona bez trafienia sprawdza jeszcze odcinek na promień wybuchu karty (`_wybuchObok`).
  Salwa 36 rakiet w stojącego Atlasa: 25 w kadłub + 11 w próżni → 36 w kadłub; z CIWS 23 dochodzą, 13 zestrzelonych.
  WIĄZKI (gałąź obrony punktowej, `22fd8231`): laser PD, impuls i laser maszyn recepturą wiązki, wyjątki receptur liczone
  (`bledyFx`); liczniki losu każdej rakiety w rdzeniu. KUKŁY (`be8757fb`): okręt NPC bez AI ma obronę punktową wyłączoną
  (rozstrzygnięcie prowadzącej), narzędzia włączają ją jawnie (`obronaOkretu`); scena `mysliwce`: straty gracza od PD
  31 → 1, lądowania 15 → 46. W trakcie sprawdzania do `main` weszła praca użytkownika (`d142e257`: smugi, trafienia
  rakiet, wybuchy obu bomb; do tego dema planety i miasta) — konflikt w obsłudze trafień `efekty.js` złożony: wiązka →
  receptura wiązki, rakieta okrętu → nowa partia trafień rakiet, reszta → bomba / tani błysk / pełne trafienie.
  Sprawdzenie: przed dociągnięciem `main` — testy obszarów 315, pełny zestaw 5993 (8 znanych czerwonych + `fleetFormation`
  pod obciążeniem, osobno 20/20), narzędzie 9 scen kod 0; po — testy obszarów 220 (czerwony tylko znany spis dem),
  narzędzie (start, rakiety, salwa, kierowanie, bomby, obronaPunktowa, mysliwce) kod 0, 0 błędów konsoli. Pełny zestaw na
  `main` z działami 3D: 5990 / 8 znanych (praca nad działami naprawiła `weaponFeelParity` i `hullDamageMap`). Skrzynka
  wiadomości od Codexa: użytkownik — „Nie trzeba”. Czeka na ocenę w grze: balans CIWS (zasięg ×2, 19 luf) przy rakietach,
  które już nie chybiają, wygląd CIWS, „Efekty dział”, myśliwce; pomiar kosztu kotła, gdy użytkownik nie gra.
- 2026-12-15: LICZNIK WYDAJNOŚCI POD P, MYŚLIWCE RUNDA 4 I DZIAŁA 3D W `main` (`07080a22`, przez `orch/nowa-gra`). LICZNIK
  (`cc6da7cd`, `src/gra/perf/`): FPS, średnia 5 s, „1% low”, wykres czasu klatki, skoki (klatka > 1,9 × mediana albo
  mediana + 6 ms — przy 240 Hz ~10 ms) z przyczyną: CPU strony (część pętli, moduł), karta, pipeline, poza pętlą JS;
  koszt haków ~0,01 ms na klatkę; GC nie da się wykryć; hak `__gra.perf`, scena `perf`. MYŚLIWCE RUNDA 4 (`f2a41881`):
  POWRÓT już przy rozkazie podróży, maszyny spóźnione na skok wracają do hangaru bez straty, skład hangarów bez darmowego
  dopełniania, wrogie nosiciele z hangarem, straty według sprawcy. Pomiar rozdzielający koszt (5120×1440) NIE wyszedł —
  odniesienia 4,8–13,4 ms, najpewniej gra użytkownika na tej samej karcie; pewne tylko, że ~80% strzałów w kotle to CIWS
  Atlasa; powtórka, gdy użytkownik nie gra. DZIAŁA 3D (praca z głównego folderu, na słowo użytkownika, `e27db135`):
  Tempest i Yamato — pocisk, błysk lufy i trafienie jedną partią (`src/3d/weapons/dziala3D.js`, gra i demo broni), F2
  „Efekty dział” 3D / dawne — czeka na jego ocenę skali i czytelności. Konflikt z rundą 4 w `efekty.js` (pola XYZ + liczniki)
  złożony. Sprawdzenie: przed działami — testy obszarów 217, pełny zestaw 5980 / 10 znanych, narzędzie 8 scen kod 0; po
  złożeniu z działami — testy obszarów 277 (3 pominięte), narzędzie (start, perf, dziala3D, salwa, kierowanie, mysliwce)
  kod 0, 0 błędów konsoli; pełny zestaw puszczony po przewinięciu. NASTĘPNA PARTIA (sesja broni): rakiety Bellatorów nie
  mijają stojącego Atlasa (`52ed4876`: 36 z 36 w kadłub, było 25 + 11 w próżni), obraz wiązek i liczniki losu rakiet
  (gałąź obrony punktowej `f39ec4c6`), bierne kukły bez obrony punktowej (rozstrzygnięcie prowadzącej: kukła Bellatora
  1,7 km od Atlasa zabija większość maszyn w eskorcie). Wniosek praktyczny: po przewinięciu `main` użytkownik musi
  odświeżyć kartę z grą — inaczej miesza stare i nowe moduły (RangeError w `migawkaWalki.js`, 19:55).
- 2026-12-15: TARCZE RUNDA 5 I MYŚLIWCE W `main` (`e8887ac4`, przez `orch/nowa-gra`; po drodze `814da177`). TARCZE RUNDA 5
  (`f9fd3589`): bezwzględne pierwszeństwo gracza i pola pokazanego w przydziale slotów (`src/gra/tarcze/sloty.js` — prawdziwa
  ścieżka puli, testy ją wołają), łuk iskier po obiegu pierścienia, tryb TARCZE rozdzielony na `postawa` (odbudowa × 2,5,
  twardość — także przy pękniętym polu, jak dawniej) i `pokaz` (pole pokazane i wolniejszy lot — tylko przy żywym polu,
  poza skokiem), linia HUD „czeka na pole”. SPROSTOWANIE: punkt przeglądu o progu grubości iskier był błędny — dawna gra
  ustawiała `U.sparkMinW.value = 1.3 / zoomPx` co klatkę (`src/3d/shield3D.js:632` w tagu), czyli 1,3 px ekranu jak dziś;
  agent widział tylko wartość domyślną `uniform(1)` w `shieldPool.js`. Biała plama ciężkiego trafienia to więc nie błąd
  skali, tylko decyzja o wyglądzie: użytkownik dostał cztery kadry (dziś / liczba iskier ciężkich trafień × 0,35, w kadrze
  gry i z bliska; scena `tarczeJasnosc`, `929aaf3d`) z rekomendacją × 0,35 — CZEKA NA JEGO WYBÓR. Koszt w ciszy (dopłata
  do wyłączonego obrazu, 5120×1440): 12 obudzonych tarcz +0,25 ms, pełny pierścień iskier +0,17, pole pokazane z bliska
  +0,16, pęknięcie 12 naraz +0,12, 40 tarcz z wymianą — szum; przy ogniu rozłożonym 13 i 20 tarcz — 0 wymian slotów na
  sekundę, 40 tarcz — ~17/s, gracz ma slot w każdej próbce. Sprawdzenie: testy obszarów 276 (4 pominięte); pełny zestaw
  5946 / 10 znanych; narzędzie 12 scen — czyste poza sceną obrony punktowej (kod 1 w pełnej kolejce: bez PD doszło 15, z PD
  18; dwa osobne przebiegi kod 0: 30 → 12 i 25 → 12). Przyczyna (sesja obrony punktowej, `f39ec4c6`, jeszcze poza `main`):
  scena liczyła „doszłe” tylko z trafień kadłuba, a po scenie tarcz tarcze zostawały włączone i pochłaniały połowę salwy;
  rdzeń dostał liczniki losu każdej rakiety (kadłub / tarcza / próżnia / koniec życia). Przy okazji wyszło, że 11 z 36
  rakiet Bellatorów wybucha od zapalnika zbliżeniowego w próżni obok STOJĄCEGO Atlasa (z tarczami 7) — diagnoza i
  poprawka zlecone sesji broni; oraz że Atlas wstrzymuje ~100 z ~400 strzałów PD na salwę (linia ognia przez własny
  kadłub — licznik `pdLinia`). Poprawka sceny `aiPojedynek` (`d45801e4`: świeży wróg z haka w stałym miejscu zamiast F3
  z licznikiem) w `main`. MYŚLIWCE (`ccc77a98`, rundy 1–3): rdzeń `src/okrety-szkielet/mysliwce/` (dawny mózg i pilot
  przez adapter), eskadry gracza pod Z (start → eskorta → atak → powrót), 4 eskadry myśliwców + 2 bombowców z wnęk
  burtowych Atlasa (48 maszyn), hangary ze stanem (odbudowa maszyny na wyrzutnię co 15 s), wrogie maszyny, osobna lista
  maszyn w interfejsie (radar i znaczniki; T / Tab, skan X, automat wież i kadr bitwy biorą tylko okręty), wpięcie w
  małe cele (CIWS strzela do maszyn, `gen`, `stronaP` jako jedyne pole strony), rakiety maszyn jako małe cele, tanie
  efekty działek (pełny błysk co czwarty strzał), nowa reguła `mysliwce-gra`. PRZEGLĄDY (dwóch agentów Opus): runda 1 —
  blokada T / Tab i lista poprawek; rundy 2–3 — bez blokad; do rundy 4: skok zabierał całe lotnictwo (POWRÓT szedł
  dopiero w 0,8 s ładowania), zmiana składu w F2 dopełniała hangary bez strat, laser przechwytującego niewidoczny, a jego
  trafienie rzucało wyjątek w recepturze wiązki i zjadało budżet 48 efektów wież (ten sam błąd miał laser PD — poprawka u
  sesji obrony punktowej, `22fd8231`), bomby maszyn trafiały maszyny, alokacje migawki. Rozstrzygnięcia prowadzącej: T /
  Tab tylko okręty; straty odbudowują się w hangarze; POWRÓT już przy rozkazie podróży, a spóźnione maszyny znikają z
  błyskiem i wracają do hangaru BEZ straty (zmiana wcześniejszego „strata”); wrogie nosiciele z takim samym hangarem;
  ATAK bije też wskazane cele neutralne; 20% obrażeń w okręty tylko dla kategorii `ciws`, jak dawniej. Liczby: pomiar
  5120×1440 w ciszy — 0 eskadr GPU 1,04 ms / CPU klatki 2,90 / krok 0,10; 6 eskadr 2,60 / 3,15 / 0,43; 12 eskadr 2,60 /
  3,19 / 0,55 (wcześniejsze „×3” było pomiarem na zajętym komputerze); płaskie +1,56 ms to według przeglądu głównie obraz
  19 CIWS Atlasa — pomiar rozdzielający (`mysliwceRozdziel`) zlecony. Sondy nalotu: 54 maszyny gracza na Bellatora (6
  CIWS) — strata 13 w 40 s, Bellator −1316 płyt; 9 wrogich myśliwców na Atlasa (19 CIWS) — wszystkie giną w 15 s, 6
  bombowców — w 5 s bez jednej bomby (balans do oceny użytkownika razem z zasięgiem ×2 i liczbą luf). Sprawdzenie: testy
  obszarów 422 (5 pominiętych); pełny zestaw 5968 / 10 znanych; narzędzie (start, mysliwce, obronaPunktowa, aiRakietyPd,
  tarcze, tarczeSloty, kierowanie, salwa, aiPojedynek, aiOdwrot, wnRdzen, lot) kod 0, 0 pipeline'ów w klatce; w scenie
  `mysliwce`: 48 maszyn w locie, atak — Bellator −855 płyt, bomby zrzucone 0, powrót — lądowania 25, śmierci 32 (do
  wyjaśnienia przez sesję). Czeka: runda 4 myśliwców (`c1c6077d`) i gałąź obrony punktowej (`f39ec4c6`: obraz wiązek,
  liczniki losu rakiet) — następna partia. LEKCJA: pomiary GPU w ciszy wymagają, żeby KAŻDA sesja z Chrome wiedziała o
  ciszy — zlecając sceny jednej sesji w czasie pomiaru drugiej, prowadząca sama zaszumiła pomiar tarcz (powtórzony).
- 2026-12-15: OBRONA PUNKTOWA I TARCZE RUNDA 4 W `main` (`c69da6eb`, przez `orch/nowa-gra`; po drodze `489693b8`). W
  międzyczasie do `main` weszły smugi Słońca z sesji „cień i smugi” (`604bb443`, zmienia `core3d.js` — uwzględnione w
  sprawdzeniach). OBRONA PUNKTOWA (`8a135362`, trzy rundy): CIWS na małych gniazdach (Atlas 19, Bellator 6), automat
  celów w rdzeniu (`walka/obronaPunktowa.js`), kontrakt małych celów (`walka/maleCele.js`, wcielenia slotów `gen`), punkty
  życia rakiet i zapalnik zbliżeniowy, wygląd „minigun” w trzech odmianach (F2 „Wygląd CIWS”), strona pocisku `stronaP` dla
  każdego pocisku, nowa reguła `obrona-punktowa-gra` (wydzielona z `walka-3d`, która przekroczyła 50 000 znaków).
  PRZEGLĄD RUNDY 2 (agent Opus): blokada z pierwszego przeglądu zdjęta (sonda: 60–78 pocisków PD na salwę przez pudło
  sojusznika, 0 trafień w kadłuby); runda 3 — zasięg PD własnym stałym mnożnikiem ×2 zamiast „Zasięg dział” ×4 (przy ×4 z
  salwy nie dochodziło nic: 19 luf zdejmowało ~14 rakiet na sekundę), laser PD do celu + zapas, neutralny broni się przed
  rakietami w siebie, `gen` w kontrakcie, mniej alokacji na strzał. Rozstrzygnięcia prowadzącej: CIWS tylko małe cele,
  bomb nie zestrzeliwuje, dema z dawnym CIWS bez zmian, mnożnik ×2 bez nowego przełącznika. Liczby (strona, ×2): 3
  Bellatory → Atlas 36 rakiet — dochodzi 7–12, zestrzelone 13–17 (bez PD dochodzi 15–25); Atlas → Bellatory 57 rakiet —
  dochodzi 49, zestrzelone 8; wróg z AI — zestrzelone 43, doszło 0. Sprawdzenie: testy obszarów 298 (5 pominiętych); pełny
  zestaw 5941 / 10 znanych; narzędzie (start, obronaPunktowa, aiRakietyPd, rakiety, kierowanie, salwa, bomby) — 0 błędów,
  0 pipeline'ów w klatce; scena `aiPojedynek` kod 1 w tej kolejności scen (świeży wróg 2327 j. zamiast ~6270) — WADA
  NARZĘDZIA, nie gry: ten sam osobny przebieg na stanie sprzed PD (`d29e2f70`) i po dał 2937 / 2946 j. (F3 stawia wroga
  z odsunięciem od licznika `S.nrWroga`, który nie zeruje się między scenami — okręt ląduje za rzędem kukieł albo przy
  ringu); poprawka sceny zlecona sesji obrony punktowej. Czeka na użytkownika: odmiana wyglądu CIWS (sesja poleca „złote
  smugi”) i balans (zasięg ×2 przy 19 lufach). TARCZE RUNDA 4 (`b31da232`): priorytety slotów (`src/gra/tarcze/sloty.js`),
  ziarno płytki 0–1, tryb TARCZE tylko z polem, DIST tylko płytki zwrócone do kamery, czasza instancjonowana, łuk iskier,
  autopilot z mnożnikami trybu, zgodność z dawną pulą (rozrzut odłamków, połysk 70, „crawl”, plama poświaty na rzucie na
  kadłub). Koszt zmierzony w ciszy: 12 obudzonych tarcz +0,32 ms (1600×900) / +0,29 ms (5120×1440), jedna — w szumie.
  PRZEGLĄD (agent Opus): bez blokad; do rundy 5 — gracz i pole pokazane mogą nie dostać slotu (ochrona i limit 3 na klatkę
  obejmują też gracza), łuk iskier za krótki po zawinięciu pierścienia 32 768, próg grubości iskier w px zamiast w j. świata
  (BŁĄD PRZEGLĄDU, sprostowany w następnym wpisie: dawna gra też miała próg 1,3 px ekranu — `src/3d/shield3D.js:632`), testy
  sprawdzające mniej niż nazwy, `fwidth`, dziennik wyparć. Rozstrzygnięcia prowadzącej: tryb TARCZE przy pękniętym polu
  przyspiesza odbudowę jak w starej grze; V bez pola — linia HUD „czeka na pole”; (rozstrzygnięcie o progu iskier wycofane —
  próg już jest 1:1); gracz i pole pokazane mają bezwzględne pierwszeństwo slotów.
  Sprawdzenie rundy 4: testy obszarów 264 (4 pominięte); pełny zestaw 5943 / 10 znanych; narzędzie (start, tarcze,
  tarczeDawne, tarczeSloty, obronaPunktowa, kierowanie, aiOdwrot, lot) kod 0. Runda 5 (`00beecab`) gotowa, czeka na pomiar
  w ciszy i następną partię. MYŚLIWCE: runda 2 oddana (`eba380f9`: T / Tab tylko okręty, hangary odbudowują maszynę na
  wyrzutnię co 15 s — 48 maszyn po 2 min 15 s, skok = POWRÓT i błysk dla spóźnionych, strata w skoku liczy się jak strata,
  tanie efekty działek co czwarty strzał; A/B 1600×900: karta ~1,45 ms przy 6 i 12 eskadrach — wcześniejszego „×3” nie
  potwierdza); po sygnale „obrona punktowa w `main`” scala `main`, przechodzi na `stronaP`, wpina się w małe cele i mierzy
  5120×1440 z bazą 0 eskadr. Pomiary GPU idą po kolei na sygnał „WOLNE” (jeden pomiar tarcz nałożył się na przebiegi
  prowadzącej i został powtórzony).
- 2026-12-15: SMUGI RAKIET, LINIA OGNIA I TARCZE 1:1 W `main` (`6f6ac1fb`, przez `orch/nowa-gra`). WYBUCHY (praca
  użytkownika z Codexem wprost w `main`): `8c7aab5c` (rozbłysk detonacji i powrót fali — zacommitowała sesja bomb na jego
  prośbę) i `cd14e41d` (powrót fali zawraca pył i płyty, F2 „Prześwietlenie kamery” — 16 plików zacommitowanych przez
  sesję prowadzącą na słowo „Tak, zacommituj”, bez zmian treści; przed commitem 199 testów obszarów zielonych). Wniosek:
  praca Codexa w `main` blokuje przewinięcie, dopóki nie jest zacommitowana — commit po każdym kawałku albo własny
  worktree. BROŃ (`ac20b1c8`): smugi rakiet z dema lotu nad miastem (`src/gra/walka/smugiRakiet.js`, F2 „Smugi rakiet”
  ×1 / ×2 / ×3, domyślnie ×2), filtr toru własnego okrętu dla każdej lufy, rakieta nie trafia własnego okrętu do wyjścia
  z obrysu. Sprawdzenie: testy obszarów 207 (4 pominięte); pełny zestaw 5913 / 10 znanych; narzędzie (start, kierowanie,
  salwa, wnRdzen, aiPojedynek, bomby) — 0 błędów konsoli, trafienia własne 0; kod 1 tylko przez scenę bomb (plazma „fal
  0”) — wada chwili pomiaru (zrzut bez pauzy zjadał czas gry), poprawiona przez sesję bomb w `70c1e4b2` (kadry w pauzie,
  chwile czasem fizyki). TARCZE RUNDA 3 (`6b7eb49f`): dawna symulacja płytek na polu 3D (`src/3d/shield/tarczaDawna3D.js`:
  ciało miękkie, żar, fala, szwy, odłamki, iskry), pęknięcie, poświata na pancerzu, pole pokazane i tryb TARCZE pod V
  (twardość × 3, koszt w locie), F2 „Wygląd tarcz” jak w starej grze / uproszczony. PRZEGLĄD (agent Opus): bez blokad,
  wynik gry nie zależy od obrazu; do rundy 4 — wypieranie slotów przy > 12 obudzonych tarczach kasuje stan płytek co
  klatkę (brak dawnych priorytetów), ziarno płytki × 6151 psuje losowość odłamków, tryb TARCZE działa bez pola i w skoku,
  warstwa DIST płytek bez testu głębi, czasza przez `Mesh.count`, iskry po całej puli, autopilot bez mnożników trybu oraz
  lista „nie 1:1” (rozrzut odłamków, połysk, brzeg czaszy, poświata tylko z przodu, rozruch od szczytu; przebicie na
  binach rdzenia zostaje). Rozstrzygnięcia prowadzącej: tryb TARCZE nic nie robi bez pola; w skoku pole się chowa;
  pierwszeństwo slotów — gracz, pole pokazane, tarcze w kadrze. Sprawdzenie: testy obszarów 260 (4 pominięte); pełny
  zestaw 5917 / 10 znanych; narzędzie (start, tarcze, tarczeDawne, tarczeKoszt, kierowanie, aiOdwrot, wnRdzen) kod 0, 0
  pipeline'ów w klatce; po dołożeniu `70c1e4b2` — sceny bomby i tarczeDawne kod 0. Koszt 1600×900 przy jednej tarczy:
  dawny wygląd ~2,65 ms karty wobec ~2,09 ms uproszczonego (pomiar szumny; 5120×1440 nie mierzone). Czeka na użytkownika:
  jasność ciężkich trafień (kadr `D3-ciezkie-chwila`: błysk zakrywa większość okrętu). MYŚLIWCE (`bf7ac531`, nie w
  `main`) — przegląd (agent Opus): BLOKADA — T / Tab łapią maszyny jako cel okrętu (wieże gubią cel, kadr goni maszynę);
  wydajność — działka maszyn dają ~860 strzałów/s przy 54 maszynach i wszystkie idą pełną recepturą efektów (tanie
  warianty się nie włączają). Runda 2 zlecona z rozstrzygnięciami prowadzącej: T / Tab tylko okręty; straty odbudowują
  się powoli w hangarze, Z wypuszcza tyle, ile jest; przy skoku rozkaz powrotu, spóźnione maszyny znikają z efektem;
  ATAK bije też wskazane cele neutralne; do tego podwójne obrażenia rakiety w maszynę, ponowne użycie slotu puli,
  determinizm po F9, alokacje, styki (`scena.js`, `walka.js _usun`, `efekty.js`, jedno pole strony pocisku z obroną
  punktową). Scalenie myśliwców dopiero po pomiarze A/B efektów i po wejściu obrony punktowej (jej runda 2 w toku).
  PRZEŁĄCZNIKI: zasada „tymczasowy” w `AGENTS.md` (`68c6abe8`); pięć rozstrzygniętych (skala ×10, zasięgi ×4 / ×3,
  Słońce nowe / średni / cieplejsza, pył, obraz skoku = bryła) czeka na rundę sprzątania — termin do potwierdzenia przez
  użytkownika (rekomendacja: po bieżących pracach).
- 2026-12-15: OBRONA PUNKTOWA, MYŚLIWCE, TARCZE 1:1 → zlecenia (§ 1; razem cztery sesje na Opusie). NOWE SESJE: „Obrona
  punktowa: CIWS na rakiety i myśliwce” (`obrona-punktowa`: CIWS na małych gniazdach, automat PD w rdzeniu, punkty życia
  rakiet i zapalnik zbliżeniowy jak w starej grze, wygląd „minigun” z odmianami pod F2; pisze KONTRAKT MAŁYCH CELÓW
  `src/okrety-szkielet/walka/maleCele.js` pierwszym commitem) i „Myśliwce i bombowce pod Z” (`mysliwce-bombowce`: dawny
  pilot i mózg przez adapter do czystego rdzenia `src/okrety-szkielet/mysliwce/`, eskadry gracza pod Z — eskorta / atak /
  powrót, wrogie maszyny, obraz partii z `src/3d/fighters/`; etap 2 — bombowce i wpięcie w kontrakt małych celów).
  Sesja tarcz: runda 3 — dawna symulacja płytek, pęknięcie, poświata na pancerzu, pole pokazane i tryb TARCZE, załamanie
  obrazu (warstwa DIST działa w perspektywie od bomb), uproszczony wygląd zostaje pod przełącznikiem. Sesja broni: filtr
  linii ognia + smugi rakiet z dema miasta (`dema/miasto-lot/rakiety.js`, `efektyDymu.js`) jako kopie w `src/3d/`.
  WZORY WYBUCHÓW Z CODEXA oddane użytkownikowi (`.tmp/codex-wybuchy/out/`: plansze czterech faz bomby i reaktora + dwa
  kadry swobodne); otwarte: czy fala ma być świecącym pierścieniem jak na planszach, czy samą refrakcją jak dotąd. Barwa
  Słońca „cieplejsza” przyjęta. Pas asteroid: użytkownik da zrzuty z worldsmith do porównania.
- 2026-12-15: STAN PO NOCY. Wszystkie gałęzie sesji prowadzonej nowej gry są w `main` (ostatnie: tarcze runda 2b
  `45a41bd5` — `900b375a`; wnętrzności runda 3 `34098c1a` — `04524c25`: same sceny narzędzia, reguła i docs). Runda 3
  wnętrzności wyjaśniła trzy padające stare sceny (`aiPojedynek`, `aiOdwrot`, `kadrOdwrot`): celowały w brzeg komory
  reaktora Bellatora (rdzeń 900 — 3 trafienia Yamato przez pokład), wróg ginął w ostrzale; sceny celują teraz w dziób,
  wszystkie 18 scen narzędzia przechodzi przy domyślnych ustawieniach. ODWRÓT AI pod ciągłym ogniem gracza (10 prób): sam
  automat Tempestów — 10 / 10 uchodzi (odwrót po 32–50 s walki); bateria Yamato w środek kadłuba — 9 / 10 uchodzi, 1 ginie
  od rdzenia przed odwrotem. W `main` są też prace innych sesji: bomby atomowa / plazmowa pod 5 / 6 z kulistą falą
  refrakcji (warstwa DIST działa w perspektywie), cień ciał 3D i smugi Słońca, makieta stoczni z klocków. Decyzja § 1:
  automat Tempestów bez mechaniki pod przebicie tarczy — zostaje. Zlecone sesji broni: filtr linii ognia (automat i spust
  ręczny trafiają własny kadłub ~6–7 razy na 25 s). Sesja tarcz czeka u siebie na odpowiedź użytkownika, czy przenieść
  wygląd i zachowanie płytek 1:1 ze starej gry (dziś uproszczony wzór bez symulacji płytek na GPU, bez poświaty na
  pancerzu, trybu TARCZE i załamania obrazu) — rekomendacja prowadzącej: tak, zamówienie brzmiało „stare tarcze”.
  WZORY WYBUCHÓW: cztery obrazy z Codexa (bomba i reaktor: kadr swobodny + plansza czterech faz) w `.tmp/codex-wybuchy/`;
  pliki Nexusa — gdy użytkownik poda ścieżkę. CZEKA NA UŻYTKOWNIKA: ocena walki z wnętrznościami i kamerą (potem runda
  balansu: rdzeń Bellatora, obrażenia Yamato i Tempestów, tarcze wrogów), pas cienki / gruby, kolizje pasa, siła wybuchu
  reaktora, jasność ciężkich trafień w tarczę, zdjęcie przełącznika skali po locie.
- 2026-12-14: KAMERA WALKI I WNĘTRZNOŚCI OKRĘTU W `main` (`09ba3b57`, przez `orch/nowa-gra`). KAMERA
  (`claude/nowa-gra-kamera-walki-de83af`, `bf635e18`, po rundzie 2 z przeglądu i dociągnięciu `main`): kadr bitwy w stanie
  zablokowanym — czysty moduł `src/gra/kadrBitwy.js`, moduł strony `src/gra/kadr/`, przesunięcie środka przez rig; cele:
  namiar T, wrogowie z AI w zasięgu walki (histereza 1,0 / 1,2 × zasięg; wróg w odwrocie do 2,0 ×), cele wskazane z
  `ctx.celeWalki`; granica oddalenia — Atlas ≥ 10% wysokości kadru; kółko w walce trzyma wybór do końca walki, po walce
  powrót do zoomu sprzed niej (rozstrzygnięcie prowadzącej); skok i hipercruise gaszą kadr bez skoku obrazu; przełączniki
  F2 „Kamera w walce” i „Kamera w walce: najdalej”. WNĘTRZNOŚCI (`claude/nowa-gra-wnetrznosci-084ca2`, `db2f28f5`, po
  rundzie 2: trzy blokady z przeglądu zdjęte — kolejka wybuchów po F9, wrak gracza z przerwanym napędem, zniszczony gracz
  bez pola tarczy; okręt ginie raz; bez silników głównych nie ma skoku ani hipercruise'u; wybuch rakiety liczy drogę do
  komory przez płyty): rdzeń `src/okrety-szkielet/wnetrznosci/`, strona `src/gra/wnetrznosci/`, przełącznik F2
  „Wnętrzności okrętu”. Koszt w bitwie z trzema Bellatorami przy 5120 × 1440 (pomiar sesji): GPU + 0,4–0,7 ms, krok fizyki
  + 0,3 ms. Lista modułów: `[modulNapedu, modulTarcz, modulWalki, modulWnetrznosci, modulPylu, modulSlonca, modulAi,
  modulStoczni, modulKadru, modulInterfejsu, modulPrzelacznikow]`. Sprawdzenie: testy obszarów 269, pełny zestaw 5982 / 10
  znanych czerwonych, zrzuty nowych scen (`kadrWalki`, `kadrOdwrot`, `wnRdzen`, `wnRozpad`, `wnStanowisko`, `wnGracz`)
  i `start`, `kierowanie`, `tarcze`, `kokpit` czyste; scena `aiPojedynek` — kod 1 z powodu założenia sceny (po 10 s
  ostrzału wszystkimi grupami wróg z wnętrznościami traci 1015 z 1687 płyt i nie rusza; ta sama scena z wyłączonymi
  wnętrznościami — kod 0) → poprawka scen narzędzia u sesji wnętrzności (runda 3: wszystkie stare sceny przy domyślnych
  ustawieniach). TARCZE RUNDA 2b (`45a41bd5`: zdarzenia po rozkazie bez dubli, rdzeń bez rozkazu nie buduje pól — pierwszy
  krok dema szkieletu ~180 → ~70 ms, zdarzenia kroku czytane po tożsamości pakietu i tarcze z powrotem za walką, marsz po
  odcinku z krokiem w jednostkach świata) scalona w `orch/nowa-gra` (`4c31243a`), testy obszarów 258, zrzuty w toku.
  PYTANIE DO UŻYTKOWNIKA (zadane w rozmowie): czy automat Tempestów ma umieć przebić tarczę — dziś losuje punkt po każdym
  strzale i dziury nie robi (pole pęka samym HP po ~58 s), rekomendacja: wieża trzyma punkt przez serię. DO ZLECENIA sesji
  broni: ostrzejszy filtr linii ognia (automat i spust ręczny trafiają czasem własny kadłub).
- 2026-12-14: KIEROWANIE OGNIEM I ZASIĘGI ×4 / ×3 W `main` (`cb7a45d7`, przez `orch/nowa-gra`). Gałąź
  `claude/nowa-gra-krok3-d5ffc7` (`b88538ed`) po rundzie 2 z przeglądu i po dociągnięciu tarcz (konflikty w `walka.js`,
  `fizyka.worker.js`, `src/gra/okrety.js`, regule `gra-3d` — rozwiązała sesja broni: zostały rozkazy automatu i rozkaz
  `tarcze`). Do tego drugi commit stoczni sesji ringu (`6c7af03c`). Sprawdzenie: testy obszarów 188 + 115, zrzuty (start,
  kierowanie, tarcze, przełączniki, pojedynek, odwrót, kokpit, namiar z salwą, zasięgi) kod 0 i 0 pipeline'ów
  synchronicznych, pełny zestaw 5937 / 10 znanych czerwonych + `fleetFormation` raz czerwony pod obciążeniem (dwa pełne
  zestawy naraz; osobno 20 / 20, partia nie rusza `src/ai`). Znane ze styku: z tarczami automat Tempestów prawie nie
  trafia kadłuba wroga (wszystko staje na polu); automat i spust ręczny trafiają czasem własny kadłub — filtr linii ognia
  do poprawy u sesji broni. PRZEGLĄDY: kamera walki — bez blokad, runda 2 gotowa (`f56e5420`), dociąga `main`;
  WNĘTRZNOŚCI OKRĘTU (`claude/nowa-gra-wnetrznosci-084ca2`, `f1c64623`: rdzeń reaktora z wytrzymałością na model — Atlas
  6000, Bellator 900, Iron Skull 1000, frachtowiec 450; silniki → ciąg; wybuch i dym śmierci na gazie gry; upust
  powietrza, kontencja silnika, urwane stanowisko w stylu „Gaz”) — przegląd: TRZY BLOKADY (opóźnione wybuchy po F9
  trafiają w nowy okręt, martwy gracz z zamrożonym napędem, martwy gracz trzyma pole tarczy) + runda 2; rozstrzygnięcia
  prowadzącej: okręt ginie raz (wrak nie wybucha drugi raz), bez silników głównych nie ma skoku ani hipercruise'u, wybuch
  rakiety liczy drogę do komory przez płyty i nie liczy się dwa razy. Sygnał „kierowanie ogniem jest w main” poszedł do
  sesji tarcz (runda 2b), kamery i wnętrzności. WYBUCHY JAK W NEXUSIE (§ 1): osobny, nowy efekt od zera po wzorach
  obrazu od użytkownika (czekamy na nie); dzisiejszy wybuch reaktora na gazie to stan przejściowy. BALANS (wytrzymałość
  Bellatora, obrażenia Yamato i Tempestów wobec szkieletu, tarcze wrogów) — po ocenie wnętrzności w grze.
- 2026-12-14: TARCZE, SKALA ×10 I BARWA SŁOŃCA W `main` (`066a2aa3`, przez `orch/nowa-gra`). W partii: tarcze 3D z rundą 2a
  (`abf29e69`: ODWRÓT AI na odbudowę tarczy — decyzja § 1; wróg wychodzi poza zasięg po ~9 s i wraca przy ~70% tarczy; pass
  tarcz pomijany w spoczynku — wariant warstw w `core3d.js`; paski kokpitu przy wraku i wyłączonych tarczach), skala ×10
  z rundą 2 (`97f2e790`: cień Kuipera w tle od kąta gracza, odświeżanie słońca skał i mapy pola), barwa Słońca z rundą 2
  (`8ed4ebc2`: maska „to Słońce”, płynne wygaszanie, ta sama luminancja tarczy w każdej barwie) oraz `main` z makietą
  stoczni z klocków sesji ringu (`c2cdf259`) — lista `MODULY_GRY` złożona z obu stron (`modulTarcz` przed walką,
  `modulStoczni` przed interfejsem). Przewinięcie `main` stało ~1 h na niezacommitowanej zmianie sesji ringu w
  `src/gra/moduly.js` (poproszona, zacommitowała swoje pliki). Sprawdzenie scalonego drzewa: testy obszarów 293 + 76,
  zrzuty (start, tarcze, Słońce, przełączniki, pojedynek, odwrót, kokpit, pas 3D) kod 0 i 0 pipeline'ów synchronicznych,
  pełny zestaw 5926 / 10 znanych czerwonych. Uwaga do narzędzia: scena `przelaczniki` puszczona po scenie `lot` daje
  fałszywy kod 1 (odległość Marsa mierzona z okrętem przy Marsie) — osobno przechodzi; do poprawy w narzędziu.
  CZEKA NA DRUGĄ PARTIĘ: kierowanie ogniem z zasięgami ×4 / ×3 (runda 2 po przeglądzie: namiar T / Tab celem automatu
  tylko na wrogu — rozstrzygnięcie prowadzącej; sesja dociągnęła tarcze, `b603ce7d`). KAMERA W WALCE (`claude/nowa-gra-
  kamera-walki-de83af`): przegląd bez blokad, runda 2 w kodzie (`bc1e2c4d`; kółko w walce nie zmienia zoomu gracza na
  stałe — rozstrzygnięcie prowadzącej), wejdzie po kierowaniu ogniem. Tarcze runda 2b (zdublowane zdarzenia po rozkazie,
  pola bez rozkazu, kolejność modułów) — po kierowaniu ogniem. WNĘTRZNOŚCI OKRĘTU — sesja w toku (oba etapy w commitach,
  raportu jeszcze nie ma). Pytanie użytkownika o szybszy start finalnej gry: odpowiedź w rozmowie — wypiek pasa, brył
  ringu i danych okrętów do plików przy paczce wydania, shadery z pamięci podręcznej Electrona; nie teraz.
- 2026-12-14: CZTERY RAPORTY, PRZEGLĄDY, NOWE ZLECENIA. Oddane: TARCZE 3D (`claude/nowa-gra-tarcze-ae7179`, `7dd54e61`:
  pole wokół bryły z jednej tablicy dla rdzenia i obrazu, przebicie na CPU, nowa pula `shieldPool3D.js` obok dawnej, paski
  KADŁUB = płyty / TARCZA = tarcza; Atlas 18 000 HP, Bellator i Iron Skull 7 200, frachtowiec bez tarczy), SKALA ×10
  DOMYŚLNA (`claude/nowa-gra-krok2-9886d9`, `c5449292`: ładowanie 31 → 22 s, cień pól Kuipera liczony w tle), BARWA
  SŁOŃCA (`claude/focused-varahamihira-a00fea`, `7e92bbf4`: przełącznik dzisiejsza / cieplejsza / pomarańczowa, barwa
  po krzywej tonów; dotyka `core3d.js`), KIEROWANIE OGNIEM I ZASIĘGI ×4 / ×3 (`claude/nowa-gra-krok3-d5ffc7`, `64cceae6`:
  grupy AUTO / RĘKA pod 1 / 2, automat w rdzeniu, tryb namierzania pod Ctrl albo C, salwa rakiet pod 3). Próbne scalenie
  trzech pierwszych w `orch/nowa-gra` (jeden konflikt w regule `gra-3d`), testy obszarów 316 / 317 (1 pominięty).
  Kierowanie ogniem koliduje z tarczami w `walka.js`, `fizyka.worker.js`, `src/gra/okrety.js` — wchodzi jako druga partia
  (sesja broni dociąga `main` i rozwiązuje). PRZEGLĄDY (agenci na Opusie): skala i Słońce — bez blokad (do rundy 2: skały
  Kuipera wczytane przed końcem liczenia cienia zostają jasne; maska barwy Słońca łapie jasne rzeczy przed tarczą, barwa
  znika skokiem na brzegu kadru); tarcze — bez blokad (do rundy 2: kokpit pokazuje pełną tarczę na wraku i przy
  wyłączonych tarczach, zdublowane zdarzenia trafień po rozkazie z wynikiem, rdzeń buduje pola bez rozkazu, pass tarcz
  aktywny do końca gry po pierwszym trafieniu, koszt GPU przy 12 slotach niezmierzony); kierowanie ogniem — w toku.
  Rozstrzygnięcia prowadzącej: frachtowiec bez tarczy; radar bez planet przy ×10; zasięg namiaru ponad zasięg Yamato
  (12 tys. j. przy ×4). NOWE SESJE (Opus, własne worktree; decyzje § 1): „Wnętrzności okrętu” (`wnetrznosci-okretu`:
  etap 1 — rdzeń reaktora, silniki, wybuch i dym śmierci w rdzeniu i obrazie; etap 2 — rozszczelnienie, utrata kontencji
  silnika, urwane stanowisko broni z `src/3d/damageFx/` w stylu „Gaz”; bez prądu z rdzenia) i „Kamera w walce”
  (`kamera-walki`: kadr bitwy w stanie zablokowanym, przełącznik F2). Sesja tarcz dostała rundę 2: odwrót AI na odbudowę
  tarczy + poprawki z przeglądu. Na później z listy „co jeszcze”: mostek, zbiorniki paliwa, ładunek z ładowni, kapsuły
  ratunkowe, wnętrze w przekroju.
- 2026-12-14: DECYZJE PO LOCIE (§ 1) → trzy zlecenia do sesji z kontekstem (wszystkie na Opusie; z sesją tarcz biegną
  cztery naraz). SKALA ×10 → sesja kroku 2: domyślna 10 (przełącznik zostaje do obejrzenia przeliczenia), przegląd „co
  zakłada ×1” (progi scen i testów, czas ładowania pasa ~12 s, daleki plan, miejsca float32, widoczność planet z daleka).
  ZASIĘGI ×4 / ×3 i KIEROWANIE OGNIEM → sesja kroku 3: domyślne nastaw (opcja rakiet ×3 dochodzi; liczby do tabeli
  `src/data/weapons.js` dopiero przy balansie poszczególnych broni — rozstrzygnięcie prowadzącej), grupy dział AUTO / RĘKA
  (1 — Tempesty, 2 — Yamato; domyślnie 1 AUTO, 2 RĘKA; LPM = grupy w ręce), automat w rdzeniu tą samą logiką co wieże NPC
  (cele wskazane, bez nich wrogowie w zasięgu), tryb namierzania pod trzymanym lewym Ctrl (LPM dodaje / zdejmuje cel),
  rakiety (3) = salwa od razu w cele wskazane, bez nich we wrogów w pobliżu. Odczytanie prowadzącej do potwierdzenia przez
  użytkownika: „1, 2 to switche” = przełączniki AUTO / RĘKA grup; rakiety = salwa na naciśnięcie (nie stały automat)
  — POTWIERDZONE tego samego dnia („tak, dobrze”); pył kosmiczny zostaje włączony.
  PUŁAPKA Ctrl w przeglądarce: Ctrl + W zamyka kartę (W = ciąg), tego strona nie zatrzyma → ten sam tryb dodatkowo pod C,
  ochrona przed zamknięciem na czas trzymania klawisza; w paczce Electrona problemu nie ma. BARWA SŁOŃCA → sesja Słońca:
  nowe + średni blask zostają, przełącznik „Barwa Słońca” dzisiejsza / cieplejsza / pomarańczowa (domyślnie cieplejsza).
  Sesja tarcz i sesja broni dotykają `src/okrety-szkielet/walka/` — uprzedzone o sobie; druga przy scalaniu dociąga `main`.
  Pas (cienki / gruby) — użytkownik powie po testach; kolizje pasa czekają na jego słowo.
- 2026-12-14: TARCZE W 3D → nowa sesja „Tarcze okrętów w 3D (nowa gra)” (`tarcze-3d`, Opus, własny worktree, gałąź
  z `main` `ae956488`). Zakres: stan tarczy i blokowanie ostrzału w czystym rdzeniu (`src/okrety-szkielet/tarcze/`, wpięcie
  w lot pocisków i rakiet), kształt = zamknięta powierzchnia wokół bryły okrętu (ta sama tablica dla rdzenia i obrazu),
  trafienie w punkcie 3D (także z góry i z dołu), obraz na puli płytek `src/3d/shield/` w Core3D, moduł strony
  `src/gra/tarcze/`, kokpit pokazuje prawdziwą tarczę (dziś pasek tarczy niesie stan płyt), przełącznik F2 „Tarcze”
  wł. / wył. Rozstrzygnięcia prowadzącej: kształt otula kadłub (nie bańka-kula); PRZEBICIE liczy rdzeń na CPU, nie odczyt
  z GPU jak w starej grze (obraz nie zmienia wyniku gry) — jeśli nie zmieści się w rundzie, idzie jako etap 2; odwrót AI
  zostaje wyłączony do osobnej decyzji po tarczach; załamanie obrazu (DIST) w perspektywie poza rundą. Dwa drobne commity
  czekają na następną partię scalania: pomiar kosztu bryły skoku (`claude/warp-lejek-285cd5`, `34acfffb`: przy 5120 × 1440
  z zewnątrz tafla + 0,26 ms, w bryle tafla + 1,43 ms) i notatka o koszcie nowego Słońca (`claude/focused-varahamihira-a00fea`,
  `aeb45b94`: + 0,36 ms z Ziemi). Kolizje pasa i olbrzymów — po tarczach, na słowo użytkownika.
- 2026-12-14: KROK 5, CIEŃ I OBRAZ SKOKU 3D W `main` (dwie partie przez `orch/nowa-gra`). PARTIA 1 (`6d004c91`): PRZECIWNIK
  LATA I STRZELA — krok 5 (gałąź `claude/wizardly-dhawan-1df973`, dwa niezależne przeglądy na Opusie + rundy poprawek): pilot
  i mózg NPC w czystym rdzeniu (`src/okrety-szkielet/ai/`), strony konfliktu, zasięg broni po mnożniku z `walka.lot(B)`,
  omijanie kul i płyty ringu, wrak milknie i dryfuje, moduł strony `src/gra/ai/` (F3 — wrogi Bellator z AI, F1 — AI wł. / wył.
  wrogom bojowym, przełącznik „Kukły przy starcie”), reguła `ai-gry` (wiersz w indeksie `AGENTS.md`). Pojedynek przy
  domyślnym ×2: wróg trzyma ~3 tys. j. (przy ×1 — 1,9 tys.), gracz rozbija Bellatora w ~47 s, wróg trafia gracza rzadziej
  niż przy ×1 (87 wobec 310 trafień w 40 s — rozrzut z dwa razy większej odległości); podniesienie zasięgu w trakcie walki
  nie odsuwa wroga (pasmo trzymania) — zostaje do oceny po locie użytkownika. CIEŃ SŁOŃCA WZGLĘDEM KAMERY (gałąź
  `claude/nowa-gra-krok2-9886d9`, `0c8b573f`; zmianę w `core3d.js` przejrzała prowadząca): czarne pełzające plamy na
  okręcie przy skali ×10 to samocień z odczytu mapy cienia we float32 (błąd odczytu ×1 — 1,3 j., ×5 — 6,6 j., ×10 — 10,8 j.
  przy zapasie 3 j.); `PassShadowNode` z opcją `precyzyjny` za flagą jednego świata — po poprawce 0,0007 j. przy każdej
  skali (A/B przy ×10: 1,59% → 0,17% zmienionych pikseli = tło); lista miejsc z float32 przy ×10:
  `docs/nowa-gra/CIEN-duze-liczby-2026-12-14.md` (do obserwacji: odblask chmur planet przy kamerze tuż nad nimi, billboardy
  `fxParticles3D`). Scalone drzewo: testy obszarów 265 / 267, zrzuty (start, pojedynek, trzech wrogów, salwa, zasięgi,
  kokpit, lot, panel, cień okrętu) kod 0 i 0 pipeline'ów synchronicznych, pełny zestaw 5869 / 10 znanych czerwonych.
  PARTIA 2 (`5ee17ff2`): OBRAZ SKOKU W 3D z sesji lejka (gałąź `claude/warp-lejek-285cd5`, `087ed32a`; słowa użytkownika
  w tamtej sesji: „JEST GIT POPRAW WYJSCIE Z WARP (ZEBY NIE BYLO PLASKA LNIIA 2D TYLKO 3D OD SRODKA STATKU I WIR TEZ 3D
  POZIOMY) I MERGUJ Z MAIN”): przełącznik „Obraz skoku (warp)” bryła 3D (domyślnie) / tafla / lejek, wir i wiązka wejścia
  oraz wyjścia w 3D; kod przejrzała sesja prowadząca warp, u prowadzącej nową grę sprawdzenie po scaleniu: testy obszarów
  413 / 414 (znany czerwony gazu), zrzuty (start, lot, kokpit w skoku, pył, Słońce, panel, pojedynek) kod 0 i 0 pipeline'ów
  synchronicznych, pełny zestaw 5881 / 10 znanych czerwonych. Do zrobienia po stronie warpa: koszt GPU bryły przy
  5120 × 1440, sonda blasku Słońca liczy bryłę jako tarczę. Gry na 5173 po tych partiach prowadząca nie sprawdzała
  w przeglądarce (schowany panel — rAF stoi); ten sam kod przeszedł narzędzie zrzutów.
- 2026-12-14: ZASIĘGI, NAPISY I PAS 3D W `main` (`1bd281f0`; trzy gałęzie po niezależnych przeglądach na Opusie i rundach
  poprawek; scalone drzewo: testy obszarów 448 / 451 (3 pominięte), narzędzie zrzutów kod 0 i 0 pipeline'ów synchronicznych,
  pełny zestaw 5843 testy / 10 znanych czerwonych; gra na 5173: gotowa, 0 błędów). ZASIĘGI: mnożnik w rdzeniu, rdzeń bez
  rozkazu ×1 (karta), domyślne nowej gry ×2 działa / ×1,5 rakiety / prędkość rośnie z zasięgiem tylko z przełączników
  (panel F2: „Zasięg dział” ×1–×4, „Zasięg rakiet”, „Prędkość pocisków”); zasięg po mnożniku daje `sc.walka.lot(B)`, rekord
  broni zostaje z kartą; przy ×1 działa = dawne liczby bit w bit, obrażenia nie zależą od prędkości. Pomiar
  (`docs/nowa-gra/ZASIEGI-broni-2026-12-14.md`): cel ze zrzutu użytkownika (5,6 km) — Yamato L sięga od ×2 (6000 j.),
  Tempesty dopiero od ×3 (6750 j.); rozrzut nie odbiera celności na dużym okręcie. Stopień wybiera użytkownik w grze —
  potem liczby do tabeli. NAPISY: układ napisów nakładki bez nakładania (wspólny wiersz „broń · cel”, histereza), „POZA
  ZASIĘGIEM” = (odległość − promień celu) > zasięg grupy w ręku z haka walki. PAS 3D: pole skał z wysokością (przełącznik
  „Pas asteroid” dywan / cienki / gruby), olbrzymy jako bryła (marsz po promieniu widoku). DŁUGI PASA przyjęte na osobną
  rundę „olbrzymy i kolizje pasa w 3D”: pas nie ma w nowej grze kolizji (okręty i pociski przechodzą przez skały i olbrzymy),
  okręt wewnątrz olbrzyma znika pod skałą, kamera wewnątrz skały, światło olbrzyma inne niż skał obok (lista w
  `docs/nowa-gra/PAS-pole-3d-2026-12-14.md`). KROK 5: po dwóch przeglądach bez blokad; czeka na przejście AI na
  `walka.lot(B)` po scaleniu `main` (bez tego NPC strzelałby z ×1), potem scalenie i wiersz `ai-gry` w indeksie reguł.
  Rozstrzygnięcia prowadzącej dla AI: odwrót wyłączony do czasu tarcz (walka do wraku), frachtowiec bierny, gracz w skoku
  nietykalny, wrogi Bellator = „wróg” (nie „pirat”), wzrok AI ≥ 1,3 × zasięg własnej broni.
- 2026-12-14: CZARNE PLAMY NA OKRĘCIE PRZY SKALI ×10 (słowa użytkownika do zrzutu Atlasa: „przy okazji testowania x10
  zauważyłem zabugowane cienie na statku — albo coś innego — czarnego ruszało się”) → sesja kroku 2 (gałąź
  `claude/nowa-gra-krok2-9886d9`): odtworzenie ×1 / ×5 / ×10, A/B z cieniem Słońca, naprawa przyczyny i przegląd innych
  miejsc z float32 przy dużej skali. Hipoteza prowadzącej (do potwierdzenia A/B): odczyt cienia Słońca z pozycji świata we
  float32 — krok zaokrąglenia rośnie ze skalą układu. Wynik wchodzi do decyzji o skali (§ 6 pkt 5).
- 2026-12-14: ZASIĘGI BRONI (§ 1) → sesja kroku 3: mnożnik zasięgu w rdzeniu nowej gry (tabela `src/data/weapons.js` bez
  zmian do wyboru stopnia: dziś Tempest Mk II 2250 j., Yamato L 3000 j., rakiety manewrujące 6000 j. — liczby z decyzji
  10-07 pod kamerę z góry; kadr zablokowany w perspektywie sięga ~5000 j. w przód i ±8400 j. w bok), domyślnie działa ×2
  i rakiety ×1,5 z prędkością pocisku rosnącą z zasięgiem, przełączniki w panelu F2 (zasięg dział, zasięg rakiet, prędkość
  pocisków), pomiar trafień na 50% i 90% zasięgu. W `main` (`dd219560`) obrysy napisów interfejsu (czytelność na tle
  Słońca). Krok 5 (gałąź `claude/wizardly-dhawan-1df973`): raport oddany, niezależny przegląd (agent na Opusie) w toku,
  sesja dociąga `main`; AI ma brać zasięg z jednego miejsca rdzenia. Pas 3D: olbrzymy jako dwie płyty z przekrojem —
  osobna runda po scaleniu pola (sesja opisze zakres). Sesja kroku 4: podpisy celownika i celu nakładają się — do poprawy.
- 2026-12-14: PODZIAŁ PRACY NAD WARPEM (słowa użytkownika: „w innej sesji od warpa jeszcze pracują nad warpem w 3D”):
  WYGLĄD warpa w 3D powstaje w sesji „Nowy efekt warp izometryczny” / „Warp: lejek ze śladem — demo na silniku”; tutaj
  (krok 2) tylko mechanika napędu, a dzisiejszy kilwater w perspektywie to obraz tymczasowy — nie dopieszczać. Uwagi
  o wyglądzie (słaba prędkość w hipercruise, tafla kilwatera na z = 0) przekazane tamtej sesji jako materiał, razem
  z informacją o podglądzie orbit (prędkości warpa × 5 / × 10).
- DO ZLECENIA po scaleniu kroku 2 (z raportów i zrzutów; sprawy wyglądu warpa — patrz wpis wyżej, nie stąd): pas asteroid w perspektywie wygląda jak dywan (skały tuż pod
  płaszczyzną — pozostałość po 2D) → rozrzut w grubą warstwę wokół z = 0; hipercruise w 3D słabo pokazuje prędkość
  (po zatrzymaniu nieba zostają żar dysz i oddalenie kamery); tafla kilwatera leży na z = 0 także pod okrętem lecącym
  wyżej; mgła atmosfery z powietrza za okrętem (opcja c z raportu atmosfery: mgła w materiałach okrętów).

- 2026-12-15: CIEŃ PLANET, ŚWIATŁO KADŁUBA I SMUGI SŁOŃCA (sesja „cień i smugi”, z którą użytkownik rozmawiał wprost; dwie gałęzie
  po trzech rundach i niezależnych przeglądach kodu na Opusie, scalone przez `claude/swiatlo-okretow`). Słowa użytkownika
  (2026-12-14): „system cieniowania i shaftów — patrzę na słońce, przed kamerą jest statek — chcę mieć piękne shafty. Planety
  — muszą rzucać ogromny cień, w którym statki są czarne i rozświetla je własne światło (…) zastanawiam się, czy statki też
  powinny rzucać cień i jak powinny być oświetlane przez słońce, żeby wyglądało to efekciarsko i AAA”; „w grze kadłub jest
  blady, nie ma żadnych refleksji”. W GRZE: cień ciał 3D (analityczna widoczność tarczy Słońca, pas zachodu przez atmosferę,
  `sunVisibility()` w trybie 3D), światła własne okrętu w cieniu (lampy z części emisyjnych w siatce świateł), nowy wygląd
  kadłuba (otoczenie „kosmos”, poświata planety, zróżnicowanie płyt, faza krawędzi budowana w workerze), smugi Słońca (maska
  biegunowa, znacznik tarczy w alfie celu sceny — także sonda blasku). Przełączniki F2: „Cień planet”, „Kadłub: nowy / dawny”,
  „Światło Słońca: 49° / 30° / prawdziwy kierunek” (domyślnie 49° — decyzja użytkownika czeka, rekomendacja 30°), „Smugi
  Słońca”. Dema bez zmian (nowy wygląd tylko w grze). Liczby i braki: `docs/nowa-gra/CIEN-planet-i-swiatlo-kadluba-2026-12-14.md`,
  `docs/nowa-gra/SMUGI-slonca-2026-12-14.md`; reguły `gra-3d`, `core3d`, nowa `slonce-gry` (wydzielona z `planety`).
  ZNANE SŁABOŚCI: smugi przy małej tarczy (×10) skromne — maska zna tylko tarczę (następny krok: zasłony całej poświaty ze
  znacznika nieba w alfie); światła własne ze średniej odległości słabe; faza krawędzi widoczna tylko z bliska.
  DOPISEK (ten sam dzień, na słowo użytkownika „Tak, rób”): SMUGI Z CAŁEJ POŚWIATY w `main` — znacznik pustego nieba w alfie
  celu sceny (`ZNACZNIK_PUSTKI`), maska biegunowa poza tarczę, na poziomie „mocne” PROMIENIE WYŁANIANIA (wachlarz smug, gdy coś
  zasłania część tarczy albo poświaty; struktura dorysowana szumem po kącie, kierunki z prawdziwej maski); czysty widok = 0
  różnych pikseli (także tarcza ~2–4 px z Neptuna). Trzy niezależne przeglądy kodu (rundy 3, 4, 5) z poprawkami. Kompromisy:
  pierścień Saturna i atmosfery planet przy Słońcu nie rzucają klinów; kula ognia i gęsty dym bomby zasłaniają; kamera
  zablokowana nie widzi Słońca (smugi to widok kamery wolnej). Czeka: który poziom smug zostaje na stałe.
  DOPISEK 2 (uwaga użytkownika do dwóch zrzutów: „coś jest nie tak ze smugami — nie ma ich, ruszę lekko kamerę i jest dużo, ale
  jakby w 2D, a nie 3D”): promienie wyłaniania USUNIĘTE, w `main` smugi jako CIEŃ BRYŁY — przepuszczalność drogi światła z maski
  (co raz zasłonięte, zostaje w cieniu), stała słaba mgiełka wokół Słońca, półcień z odległości od zasłony, źródło = tarcza
  z ciasną koroną od środka widocznej części. Dwa przeglądy kodu (rundy 6 i 7), błędy blokujące poprawione. Braki: cienkie
  anteny nie dają linii, skok jasności przy chowaniu tarczy do 25% na ~9,5 px ruchu. Czeka na ocenę użytkownika.

## 8. Audyty (2026-12-13, agenci na Opusie, tylko odczyt)

- `docs/nowa-gra/SPIS-importow-2026-12-13.md` — graf importów, klasy plików, bloki `index.html`, testy i skrypty.
- `docs/nowa-gra/AUDYT-swiat-obraz-2026-12-13.md` — skąd obraz świata bierze stan, minimum dla nowej strony, założenia 2D w obrazie.
- `docs/nowa-gra/AUDYT-rdzen-walki-2026-12-13.md` — demo szkieletu i strzelanie 3D: architektura, pomiary, braki wspólnego rdzenia.
- `docs/nowa-gra/AUDYT-ai-2026-12-13.md` — co z AI zostaje, adapter lotu, wieże NPC, klej w starym `index.html`.
- `docs/nowa-gra/AUDYT-planety-silnik21-2026-12-22.md` — planety z lądowaniem na silniku Planety 21: czego brakuje, dane ciał,
  kolejność prac (zlecenie z 2026-12-21; Mars i zdewastowana Ziemia działają w F2, wybór wariantów czeka na użytkownika).
- `docs/nowa-gra/AUDYT-interfejs-skaner-2026-12-13.md` — interfejs, skaner, wejście, menu, dźwięk, ruch v2: kontrakt danych.
