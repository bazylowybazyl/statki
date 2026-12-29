// City builder — AGENCI MIASTA, LICZBY: doba, jazda, skrzyżowania, pojazdy, skutki korka. Wszystko do strojenia w jednym miejscu;
// opis całości: `docs/PLAN-agenci-miasta.md`, działanie: nagłówki modułów `agenci*.js`. Czysty JS, bez three, DOM i Math.random.
const z = Object.freeze;

/** Lądowiska modelu `tn-bo-stacja-aut` [m od środka działki i nad jej gruntem]. */
const PLYTY = z([z([7.8, -12.01, 14.2]), z([15.6, 1.5, 18]), z([7.8, 15.01, 24.6]), z([-7.8, 15.01, 28]), z([-15.6, 1.5, 21.4]), z([-7.8, -12.01, 11])]);

export const AGENCI = z({
  /** Krok jazdy [s czasu gry]. */
  krok: 0.1,

  /**
   * DOBA miasta [s czasu gry]: 30 minut przy 1×, ta sama dla nieba, prądu i rozrywki (godzinę podaje `G.godzina`). `rano` i `wieczor` — okna wyjazdów do pracy i z pracy (części doby), `zmiany` — część
   * ludzi fabryk na zmianie rannej, popołudniowej i nocnej (biura, sklepy i port pracują w dzień).
   */
  doba: 1800,
  rano: z([0.2, 0.42]), wieczor: z([0.6, 0.84]),
  zmiany: z([0.6, 0.25, 0.15]),
  /** Tyle dni z rzędu człowiek pracuje i tyle ma potem wolnych; każdy przejazd ma swój początek tygodnia. */
  praca: z({ dni: 5, wolne: 2 }),
  /** Najkrótszy pobyt w pracy, gdy ktoś dojechał spóźniony [s]. */
  pobyt: 120,

  /**
   * WSPÓLNE AUTA: ile osób z jednego domu jedzie razem do tego samego zakładu, zależnie od liczby mieszkańców miasta: `od` osób na
   * początku, +1 na każde `co` mieszkańców, najwyżej `maks`. Dzięki temu ruch rośnie wolniej niż miasto, a każdy naprawdę dojeżdża.
   * AUTOBUS ZAKŁADOWY: w mieście od `od` mieszkańców, gdy z jednego domu do jednego zakładu jedzie co najmniej `najmniej` osób.
   * Do małej fabryki, gdzie autobus nie mieści się za bramą, jeździ busik na `busik` osób.
   */
  razem: z({ od: 2, co: 1250, maks: 8 }),
  autobus: z({ od: 8000, najmniej: 9, miejsc: 40, busik: 14 }),
  /**
   * PIESI chodzą pojedynczo i tylko blisko: droga chodnikami do `pieszoDo` m trwa do 6,5 minuty gry. `pieszoV` — średnie tempo [m/s], `pieszoZwrot` — obrót w miejscu [rad/s], `pieszoWczesniej` —
   * o tyle części doby wcześniej wychodzą niż kierowcy, `pieszoBok` — ile w prawo od środka idą na ścieżkach osiedla [m], żeby nikt nie przechodził przez nikogo; na
   * chodniku ulicy mają więcej miejsca: do `chodnikBok[0]` m od brzegu, najwyżej `chodnikBok[1]` od środka.
   * Krótszy próg zamienia pieszych w auta: przy 450 m w mieście na 5 tys. jeździło ich prawie dwa razy więcej i stało całe miasto.
   */
  pieszoDo: 640, pieszoV: 1.55, pieszoZwrot: 3, pieszoWczesniej: 0.045, pieszoBok: z([0.3, 0.95]), chodnikBok: z([0.6, 3.5]),
  /**
   * TŁOK w obrazie: kto nachodzi na drugiego, odsuwa się w bok, aż dzieli ich ok. `odstep` m (człowiek, robot), najwyżej o `najdalej` m i `v` m/s. Domownicy wychodzą razem i tą
   * samą drogą, więc bez tego szli jeden w drugim, nawet ponad minutę.
   */
  tlok: z({ odstep: z([0.6, 0.85]), najdalej: 0.45, v: 0.8 }),
  /**
   * PRZEZ JEZDNIĘ. Na małym skrzyżowaniu pieszy po `bezSwiatel` s prosi auta o przepuszczenie. Poza pasami czeka na przerwę między
   * autami i prosi dopiero po `bezPasow` s. Na światłach wchodzi w pierwszych `zielone` s
   * swojej fazy albo gdy zdąży przed jej końcem; na czerwonym tylko, gdy w promieniu `widzi` m nie ma auta, a po `naSwiatlach` s prosi mimo wszystko. Gdy auto czeka,
   * sznur pieszych idzie najwyżej `sznur` s i robi `przerwa` s przerwy, a poza pasami `przerwaBezPasow`. Na chodniku przepuszcza auto w bramie, najwyżej `brama` s.
   */
  pasy: z({ bezSwiatel: 2, bezPasow: 40, zielone: 2.5, naSwiatlach: 70, widzi: 80, sznur: 10, przerwa: 3, przerwaBezPasow: 9, brama: 10 }),
  /**
   * Zakupy: wypraw na mieszkańca w ciągu doby i pobyt w sklepie [s]. DOSTAWY: zapas sklepu starcza na `dob` dób, jedna ciężarówka przywozi `ile` pełnego
   * zapasu (część `zMagazynu` wiozą roboty z najbliższego magazynu, który je ma), sklep zamawia poniżej `zamawia`, w oknie nocnym, a poniżej `pilne` o każdej porze. Pusty sklep działa znowu od zapasu `otwiera`; o zmianie pustych
   * sklepów gospodarka dowiaduje się najwyżej co `coWersja` s.
   */
  zakupy: z({ naOsobe: 0.16, pobyt: 90, okno: z([0.36, 0.82]), sklepow: 6 }),
  dostawy: z({ dob: 2, ile: 0.5, zMagazynu: 0.4, zamawia: 0.55, pilne: 0.25, pobyt: 60, okno: z([0.02, 0.36]), otwiera: 0.25, coWersja: 15 }),

  /**
   * Rozrywka: ile wizyt z rachunku miesięcznego pokazuje jedna osoba w podróży (miesiąc budżetu jest 15 razy krótszy niż doba). Porę podaje rozrywka. Do parku i kasyna
   * jeździ się razem: przynajmniej `rodzina` osób w aucie.
   */
  rozrywka: 40, rodzina: 4,

  /**
   * ROBOTY (`agenciRoboty.js`, rodzaje w `ROBOTY` niżej). Chodzące: `naSto` — wyjść na dobę na każde 100 sprawnych robotów z baz, najwyżej `naMiejsce` z jednego budynku, na
   * odległość `pieszoDo` m drogi (do domów `doDomuDo`, bo od sklepu i szpitala bywa daleko), z pobytem `postoj` s; Pierścień naprawia na widoku `naprawa` s, Nosiciel oddaje zakupy `oddaje` s.
   * TOWAR między bazą robotów, fabrykami i magazynami wiozą ciężarówki: `cykli` kursów na dobę za każdego robota, którego gospodarka tam postawiła, część `surowiec` to surowiec
   * z bazy, `rozladunek` [s], na budowę ktoś rusza co `budowa.co` s. `noc` i `dzien` — pory (średnia doby 1): ciężarówki i naprawy ustępują ludziom w godzinach szczytu.
   */
  roboty: z({
    naSto: z({ pierscien: 40, kapsula: 25, nosiciel: 40, smukly: 45 }), naMiejsce: 30, pieszoDo: 500, doDomuDo: 750, postoj: 80, naprawa: z([20, 45]), oddaje: z([5, 9]),
    cykli: 2, surowiec: 0.35, rozladunek: 50, budowa: z({ co: 25 }),
    noc: [[0, 1.6], [0.18, 1.6], [0.26, 0.4], [0.4, 0.4], [0.48, 1], [0.58, 1], [0.64, 0.4], [0.82, 0.4], [0.9, 1.6], [1, 1.6]],
    dzien: [[0, 0.15], [0.24, 0.25], [0.34, 1.4], [0.8, 1.4], [0.92, 0.35], [1, 0.15]]
  }),
  /**
   * PLAC (`agenciPlac.js`): trasy, po których mech Dźwigowy nosi kontenery, w metrach od środka budowli przed obrotem, i wysokość placu `nad` gruntem. W cytadeli: [metry
   * od środka na zewnątrz, metry w bok od osi drogi], po obu stronach każdej bramy, do której prowadzi droga klasy `waskie`. Mech mija wszystko o co najmniej 0,4 m (pilnuje
   * test). Ruszanie i hamowanie [m/s²], postój [s] i łuk zakrętu [m].
   */
  plac: z({
    a: 0.6, postoj: z([8, 14]), zakret: 9, waskie: z(['dojazd', 'ulica']), nad: z({ magazyn: 0.1, 'port-kolonistow': 0.3, cytadela: 0 }),
    trasy: z({
      magazyn: z([[[-26, 6.4], [-26, -11.4]], [[-13.9, 6.4], [-13.9, -40]], [[4.5, 6.4], [4.5, -18.3]], [[27.2, 6.4], [27.2, -13.9]]]),
      'port-kolonistow': z([[[-64, -39.2], [-27, -39.2], [-20, -44], [-9.6, -44]], [[-72.4, -49], [-72.4, -20]]]),
      cytadela: z([[[125.9, 17.4], [130, 17.4], [135.6, 23], [135.6, 31]]])
    })
  }),
  /** PATRYCJUSZE: wizyt na osobę w ciągu doby, ilu leci razem, okno doby, pobyt [s]. */
  dwor: z({ wizyt: 1.5, razem: 3, okno: z([0.38, 0.97]), pobyt: z([90, 260]) }),
  /**
   * Kto jeszcze lata (decyzja użytkownika 2026-12-28): KURIER ze sklepu albo magazynu do biura, rezydencji i wysokich domów (`naOsobe` lotów na dobę, w mieście
   * od `od` mieszkańców), PATROL z komisariatu (`naKomisariat` na dobę) i KARETKA lotnicza: gdy jest dalej niż `daleko` m albo wszystkie wozy są w terenie.
   * Goście luksusowego hotelu biorą powietrzną taksówkę (`agenciPodroze.js`).
   */
  kurier: z({ od: 1500, naOsobe: 0.012, okno: z([0.3, 0.9]), postoj: 25 }),
  patrol: z({ naKomisariat: 9, postoj: 30 }),
  karetkaLotnicza: z({ daleko: 1500, sztuk: 1 }),
  /**
   * LOTY: korytarze nad ulicami na czterech piętrach [m nad ulicą], piętro zależy od kierunku lotu (wschód, północ, zachód, południe), więc nikt nie
   * leci na czołowe. Prędkość i przyspieszenie, siła na zakręcie [m/s²], start i lądowanie [m/s], odsunięcie od osi ulicy, łuk zakrętu, prześwit
   * nad dachem i wysokość dachu, gdy strona jej nie poda [m]. Karetka lotnicza leci `wprost`: ponad dachami, prosto do celu i szybciej.
   */
  lot: z({ pietra: z([46, 55, 64, 73]), wprost: z({ nad: 130, v: 36, a: 4.5 }), v: 23, a: 3, bok: 4.5, pion: 4, odOsi: 7, zakret: 26, nadDachem: 7, dach: 24 }),

  /**
   * PRZEJAZDY MIĘDZY STACJAMI (`agenciStacje.js`): spacer, przejazd, spacer. Nowy rodzaj (autobus, kolej) to nowy wiersz: `jak` — 'lot', 'ulica' albo 'ukryty' (pod ziemią,
   * z prędkością `v` [m/s]), `pojazd` — model, `miejsc` w jednym kursie, `czeka` — najdłuższe czekanie na komplet, `wsiada` i `postoj` po przyjeździe [s], nazwy do karty.
   * Lot ma jeszcze `odlot` — po tylu sekundach odlatujące auto zwalnia płytę — i `plyty`: lądowiska modelu `tn-bo-stacja-aut` [m od środka działki i nad jej
   * gruntem] (te same co `M_ladowisko_…` w jego pliku, pilnuje test).
   */
  przejazdy: z({
    taksowka: z({
      jak: 'lot', pojazd: 'aerotaxi', nazwa: 'Taksówka powietrzna', stacja: 'stacja aut latających', miejsc: 4, czeka: 20, wsiada: 6, postoj: 8, odlot: 8,
      plyty: PLYTY
    })
  }),

  /** Jazda (model IDM): odstęp czasowy [s], odstęp w korku [m], hamowanie zwykłe i najmocniejsze, przyspieszenie boczne w łuku [m/s²]. */
  jazda: z({ t: 1.15, s0: 2, b: 2.6, bMax: 7, boczne: 2.4, lacznik: 13.9, podjazd: 4.2, wjazdOsiedla: 5.4 }),
  /**
   * WYJAZD Z BRAMY osiedla albo garażu: najmniej sekund między autami, jak długo auto czeka, zanim ktoś je wpuści (`uprzejmosc`, z kolejką
   * za plecami `zKolejka`, a z długą, od `dluga` aut, `zDluga`: wtedy jadą na zmianę), ile
   * sekund dokłada każde auto w kolejce przy wyborze bramy. Skręt w lewo przez jezdnię liczy się jak `wLewo` s dłuższa droga i jeszcze tyle, ile aut czeka
   * w kolejce (najwyżej `wLewoMaks`). Kto skręca w tę samą bramę, nie zagradza wyjazdu w prawo.
   * Jedna prośba o wpuszczenie zatrzymuje ulicę najwyżej na `trzyma` s. Gdy w bramie czeka już `najwiecej` aut, następni zostają w budynku i próbują znowu po `czeka` s.
   */
  brama: z({ co: 1.8, uprzejmosc: 12, zKolejka: 5, dluga: 8, zDluga: 1.5, trzyma: 14, kolejka: 5, najwiecej: 14, czeka: 8, wLewo: 5, wLewoMaks: 30 }),
  /**
   * Duży budynek ma kilka wjazdów do garażu: jeden na tyle metrów szerokości. WIELKA BUDOWLA (od `wielka` m promienia: stadion, duży park) ma je na każdej
   * ulicy, której brzeg biegnie najdalej `przyScianie` m od jej działki. Każde auto, które już jedzie do tego samego wjazdu, liczy się jak `tlokWjazdu` s dłuższa droga.
   */
  wjazdCo: 34, wielka: 40, przyScianie: 16, tlokWjazdu: 1.5,
  /** Przód auta staje tyle przed końcem pasa: przy przejściu dla pieszych (linia stopu gruntu jest 6,2 m od końca) i bez niego [m]. */
  stop: z({ przejscie: 6.9, bez: 1.5 }),
  /** Zmiana pasa: ile sekund jazdy trwa, najkrótsza droga [m], jak długo sąsiad robi miejsce [s]. */
  zmianaPasa: z({ czas: 2.4, droga: 16, uprzejmosc: 1.2, naZlym: 4 }),

  /**
   * SKRZYŻOWANIA. Małe rozdają przejazd same: kto pierwszy i komu tor się nie krzyżuje, `cierpliwosc` — po tylu sekundach czekania
   * kolejne auta z innych kierunków już się nie dołączają. Duże (aleja, arteria) mają światła, które patrzą na kolejki: zielone trwa
   * od `najmniej` do `najdluzej` s (dłużej, gdy nikt inny nie czeka), liczą się auta z ostatnich `widzi` m, faza dostaje najwyżej `doGrupy` za jeden tor,
   * każde `cierpliwosc` s od ostatniego zielonego waży tyle co drugie takie samo auto, a po `zaDlugo` s waga rośnie z sześcianem czasu; nowa faza musi być
   * `lepsza` razy i o `zapas` aut. Zielone trwa przynajmniej `rozruch` + `naAuto` s na każde auto najdłuższej kolejki (autobus to dwa). `czyszczenie` — wszyscy
   * stoją przy zmianie [s]. Przejazd, z którego auto nie skorzystało przez `przydzial` s, dostają inni.
   */
  skrzyzowania: z({ cierpliwosc: 7, przydzial: 20, czyszczenie: 2.2, szerokosc: 2.35, swiatla: z({ najmniej: 6, najdluzej: 28, widzi: 120, doGrupy: 14, cierpliwosc: 20, zaDlugo: 45, lepsza: 1.25, zapas: 2, rozruch: 3, naAuto: 1.9 }) }),
  /** Przejazd przez port cytadeli [s] (jak w gospodarce: port i dwie bramy) i droga pieszo z bramy do bramy [m]. */
  port: 48, cytadela: 200,

  /**
   * ZATOR nie może zabić miasta: czoło kolejki stojące `objazd` s szuka innej drogi, a po `garaz` s wjeżdża w najbliższą bramę i kończy
   * podróż jako spóźniona.
   */
  zator: z({ objazd: 55, garaz: 140 }),
  /**
   * SŁUŻBY: zgłoszeń na 1000 mieszkańców w ciągu doby, załoga, postój na miejscu [s], ile wozów ma budowla. Zgłoszenie bez wolnego wozu czeka najwyżej
   * `cierpliwosc` s.
   */
  sluzby: z({
    rodzaje: z({ straz: z({ pojazd: 'straz', naTysiac: 0.35, osob: 4, postoj: z([60, 110]) }), policja: z({ pojazd: 'policja', naTysiac: 0.9, osob: 2, postoj: z([30, 80]) }), szpital: z({ pojazd: 'karetka', naTysiac: 1.1, osob: 3, postoj: z([35, 70]) }) }),
    wozow: z({ 'straz-pozarna': 3, komisariat: 4, posterunek: 2, szpital: 5, przychodnia: 2 }), cierpliwosc: 400
  }),
  /**
   * POSTÓJ wozu na miejscu (`agenciPostoj.js`): ilu wysiada ze straży i jak szybko idzie [m/s], działko na dachu z modelu wozu (`dysza`: oś obrotu
   * tyle metrów przed środkiem, długość lufy, wylot nad gruntem; `obrotLufy` [rad/s]), ile sekund zawraca w miejscu na drodze osiedla i ile najkrócej stoi straż, która przyjechała po wszystkim. Żeby stanąć po stronie budynku, wóz
   * nadłoży do `naDrugiej` s drogi. Na drodze osiedla nie zastawia podjazdów: `podjazd` to metry za wozem, przed nim (podjazd po prawej,
   * auto musi wóz ominąć i skręcić) i na oba końce (podjazd po lewej, długi autobus zajmuje przy skręcie całą drogę), a `cofnij` — o ile metrów dalej od budynku woli stanąć,
   * żeby nie zastawić prawego i lewego. Kto omija, przesuwa się w bok najwyżej `wBok` m/s (auto, pieszy), a auto także najwyżej `skos` m na metr jazdy.
   */
  postoj: z({ zaloga: 3, krok: 1.9, dysza: z([-0.25, 1.13, 3.6]), obrotLufy: 1, obrot: 4.5, najkrocej: 4, naDrugiej: 45, podjazd: z([8.5, 7.5, 3]), cofnij: z([40, 12]), wBok: z([3.2, 1.6]), skos: 0.7 }),
  /**
   * NA SYGNALE: wóz jedzie korytarzem między lewym pasem a resztą, `razy` szybciej niż wolno, obok aut najwyżej `obok` m/s. Auta `przed` nim odsuwają się
   * o `odsun` m i zwalniają do `wolno` m/s, a z bram i na skrzyżowanie nikt mu nie wjeżdża. `prognoza` od wyjazdu do początku pracy: tyle sekund i tyle razy czas
   * pustych ulic, plus droga w osiedlu (zmierzone na 32 przejazdach: 80% mieści się w 15%).
   */
  sygnal: z({ prognoza: z([10, 0.9]), razy: 1.45, obok: 10, przed: 95, odsun: 0.85, wolno: 6 }),
  /**
   * PRACA MECHA na placu fabryki i magazynu (`agenciPlac.js`, miejsca w `agenciPlaceLiczby.js`). `ruch` — podnoszenie i odstawianie [s], `a` [m/s²], `tylem` — część prędkości
   * w tył, `obrot` [rad/s] i `aObrot` [rad/s²], `krokObrotu` — metry kroków na radian obrotu w miejscu. Dla rodzaju: `przod` —
   * środek ładunku przed środkiem mecha, `promien` — koło, w którym mieści się obrót z ładunkiem, `widly` — tak szybko [m/s] podchodzi i odchodzi z widłami przy ziemi (bez niego idzie zwyczajnie), `brzeg` — pierwszy ładunek od końca miejsca, `cofa` — o tyle mech odchodzi tyłem,
   * zanim się obróci, `co` — odstęp ładunków w rzędzie, `naraz` — najwięcej ładunków, `niesie` — najkrótsza droga z ładunkiem [m], `ladunek` — numer z `ROBOTY`, `pauza` — przerwa [s].
   */
  pracaMecha: z({
    ruch: 7, a: 0.8, tylem: 0.55, obrot: 0.9, aObrot: 1.2, krokObrotu: 1.1,
    ladowacz: z({ przod: 2.4, promien: 3.35, widly: 1, brzeg: 0.9, cofa: 1.6, co: 1.5, naraz: 4, niesie: 2.2, ladunek: 22, pauza: z([25, 55]) }),
    przemyslowy: z({ przod: 2.1, promien: 3.8, brzeg: 1.35, cofa: 2.8, co: 2.8, naraz: 2, niesie: 3, ladunek: 23, pauza: z([20, 45]) })
  }),
  /**
   * BUDOWA DOMU Z KONTENEREM (`agenciBudowa.js`). `kontener` — [długość, szerokość, wysokość], `dzwig` — [długość, szerokość rozstawionego, wolne między stopami], `mechCzeka` — tyle od kontenera
   * odchodzi mech na czas rozpakowania, w przód albo w tył, `naWozie` — [środek kontenera względem środka wozu, rama nad jezdnią], `odSciany` — mech od ściany, `odKraweznika` — oś stanowiska [najmniej, najwięcej],
   * `chodnik` — węższy nie wystarczy [m]. Tor wozu: `zjazd` — metry drogi na pierwiastek z metra w bok, `przedMechem` — tyle metrów przed mechem jedzie już prosto (przy 6 co piąty dom traci miejsce bez latarni), `zaMechem` — tyle za postojem zaczyna wracać
   * na pas, `v` — prędkość na chodniku [m/s]. Na miejscu: `rozladunek` i `zaladunek` — postój pod mechem, `chwyta` — tyle po zatrzymaniu mech
   * bierze kontener z wozu i tyle po podjechaniu kładzie na nim pusty, `czeka` — postój między nimi [s], `odjazd` — o tyle metrów odjeżdża na ten czas do przodu,
   * `przod` i `tyl` — [m/s, m/s²]. `szukaj` — o tyle można przesunąć stanowisko wzdłuż domu, `dojazd` — tyle drogi zna czysta funkcja czasu [m], `proby` — tyle razy wóz rusza od nowa, gdy utknie.
   * `zwezenie` — auta przy zajętym skraju jezdni: [ile metrów wcześniej się odsuwają, odstęp m, prędkość m/s].
   * `zamkniecie` — zamknięty skrajny pas: [ile metrów wcześniej auta zjeżdżają na sąsiedni, prędkość obok m/s, zapas przed maszynami i za nimi m].
   */
  budowa: z({
    kontener: z([6.06, 2.44, 2.59]), dzwig: z([8.9, 6.7, 3.5]), mechCzeka: 11.5, naWozie: z([-1, 0.85]), odSciany: 0.05, odKraweznika: z([2.08, 3.9]), chodnik: 5.4,
    zjazd: 12.8, przedMechem: 5, zaMechem: 3.6, v: 5.5, rozladunek: 4.2, zaladunek: 2.6, chwyta: z([1.2, 2.2]), czeka: 50, odjazd: 28, przod: z([3.5, 0.9]), tyl: z([2.2, 0.7]),
    szukaj: 14, odSkrzyzowania: 8, dojazd: 120, proby: 3, zwezenie: z([26, 0.35, 8]), zamkniecie: z([110, 8, 2])
  }),
  /** Droga osiedlowa: prędkość [m/s], przyspieszenie, hamowanie i siła na zakręcie [m/s²], odstęp w kolejce do wyjazdu i ścięcie zakrętu [m]. */
  osiedle: z({ v: 5.5, a: 2, b: 1.6, bok: 1.7, odstep: 2.2, zakret: 5 }),
  /** Czas przejazdu odcinka: wygładzanie [s], ile razy najwyżej dłużej niż bez korka, co ile sekund idzie do gospodarki. */
  czasy: z({ tau: 40, maks: 4, co: 15 }),
  /** Trasy: co ile sekund drzewo do celu liczy się od nowa, ile drzew na krok, zapas przy wyborze innej drogi. */
  trasy: z({ wazne: 12, naKrok: 6, zapas: 0.12, skret: z([1.5, 3, 5, 9, 0]) })
});

/** Prędkość dozwolona klas dróg [m/s] (jak `KLASY_DROG`). */
export const PREDKOSC = z({ dojazd: 30 / 3.6, ulica: 50 / 3.6, aleja: 60 / 3.6, arteria: 80 / 3.6, autostrada: 130 / 3.6 });

/** Po co ktoś jedzie. Rozrywka i goście mają własne nazwy (`CELE` w `rozrywkaPodroze.js`) i wchodzą bez zmian. */
export const PO_CO = z({ PRACA: 'praca', DOM: 'dom', ZAKUPY: 'zakupy', DOSTAWA: 'dostawa', SLUZBA: 'sluzba' });

/**
 * ROBOTY: klucz to numer agenta, `id` to nazwa modelu w zestawie, po niej szuka go obraz. `jak` — 'chodnik' (chodzi po mieście, `v` m/s) albo 'mech': ciężki, pracuje
 * na miejscu, `dl`, `szer` i `wys` [m] to najwięcej w marszu, `v` — pusty i z ładunkiem, `kolo` — średnica miejsca przy pracy. Kto gdzie pracuje: `agenciRoboty.js`
 * i `agenciPlac.js`. 'ladunek' to rzecz, którą mech bierze i odstawia: stoi na ziemi, a w rękach mecha rysuje ją już jego model. 'woz' to wygląd zwykłej ciężarówki, która
 * jeździ pod swoim numerem z `POJAZDY`. Numery są stałe, a modele dochodzą po jednym;
 * czego nie ma w zestawie, to się nie rysuje. Dźwigowy i Budowlany czekają na nowe kadłuby.
 */
export const ROBOTY = z({
  14: z({ id: 'ladowacz', nazwa: 'Ładowacz', jak: 'mech', dl: 4.8, szer: 3.9, wys: 4.6, v: z([2.4, 2]), kolo: 6 }),
  15: z({ id: 'pierscien', nazwa: 'Pierścień', jak: 'chodnik', v: 1.7 }),
  16: z({ id: 'kapsula', nazwa: 'Kapsuła', jak: 'chodnik', v: 1.8 }),
  17: z({ id: 'nosiciel', nazwa: 'Nosiciel', jak: 'chodnik', v: 2.2 }),
  18: z({ id: 'smukly', nazwa: 'Smukły', jak: 'chodnik', v: 2 }),
  19: z({ id: 'przemyslowy', nazwa: 'Przemysłowy', jak: 'mech', dl: 5.4, szer: 5.2, wys: 6.6, v: z([2.3, 1.8]), kolo: 8 }),
  20: z({ id: 'dzwigowy', nazwa: 'Dźwigowy', jak: 'mech', dl: 8.9, szer: 5.9, wys: 6.3, v: z([2.5, 2]), kolo: 9 }),
  21: z({ id: 'budowlany', nazwa: 'Budowlany', jak: 'mech', dl: 8.5, szer: 5.7, wys: 5.6, v: z([2.2, 1.7]), kolo: 10 }),
  22: z({ id: 'paleta', nazwa: 'Paleta', jak: 'ladunek', dl: 1.4, szer: 2.08, wys: 1.39 }),
  23: z({ id: 'kadz', nazwa: 'Kadź', jak: 'ladunek', dl: 1.92, szer: 3.3, wys: 1.57 }),
  24: z({ id: 'kontener', nazwa: 'Kontener', jak: 'ladunek', dl: 6.06, szer: 2.44, wys: 2.59 }),
  25: z({ id: 'kontenerowiec', nazwa: 'Kontenerowiec', jak: 'woz', dl: 10.24, szer: 2.75 }),
  // otwierany kontener z budowy: rysuje go sesja druku, agenci tylko trzymają numery
  26: z({ id: 'kontenerRama', nazwa: 'Rama kontenera', jak: 'ladunek', dl: 6.06, szer: 2.44, wys: 2.59 }),
  27: z({ id: 'kontenerBok', nazwa: 'Ściana kontenera', jak: 'ladunek', dl: 5.8, szer: 2.4, wys: 2.6 })
});
export const NR_ROBOTA = z(Object.fromEntries(Object.entries(ROBOTY).map(([nr, r]) => [r.id, +nr])));
/** Numer modelu, którym rysuje się robot `nr`, dopóki nie ma własnego: chodzący jako Pierścień, a mecha nic nie zastąpi. */
export const ZAPAS_ROBOTA = (nr) => (ROBOTY[nr].jak === 'chodnik' ? NR_ROBOTA.pierscien : nr);

/**
 * POJAZDY w kolejności modeli z `dema/pojazdy-miasta/modele/pojazdy.json` (numer modelu w buforze): `model` i wymiary [m], `osie` — położenie osi
 * od środka, przyspieszenie [m/s²], najwięcej [m/s], `waga` — jak często wybiera go mieszkaniec (0 — tylko na zlecenie), `lata`. Od 14 stoją roboty, ich ładunki i wozy o innym wyglądzie: mają tu tylko
 * numer i wymiary, bo żaden nie jeździ ulicą. Ludzie zaczynają się od 32 i nie ma ich w tabeli.
 */
export const POJAZDY = z([
  z({ model: 'miejski', dl: 3.3, szer: 1.8, osie: z([1.1, -1.1]), a: 2.2, v: 25, waga: 20 }),
  z({ model: 'rodzinny', dl: 4.83, szer: 2.08, osie: z([1.5, -1.5]), a: 2.3, v: 28, waga: 26 }),
  z({ model: 'sportowy', dl: 4.74, szer: 2.06, osie: z([1.42, -1.38]), a: 3, v: 32, waga: 6 }),
  z({ model: 'limuzyna', dl: 5.69, szer: 2.06, osie: z([1.8, -1.72]), a: 2.2, v: 28, waga: 8 }),
  z({ model: 'dostawczy', dl: 5.57, szer: 2.4, osie: z([1.85, -1.75]), a: 1.8, v: 24, waga: 0 }),
  z({ model: 'autobus', dl: 11.99, szer: 2.97, osie: z([3.45, -3.35]), a: 1.2, v: 20, waga: 0 }),
  z({ model: 'ciezarowka', dl: 10.24, szer: 2.75, osie: z([3.55, -3.2]), a: 1.2, v: 20, waga: 0 }),
  z({ model: 'policja', dl: 4.96, szer: 2.08, osie: z([1.5, -1.5]), a: 3, v: 32, waga: 0 }),
  z({ model: 'karetka', dl: 5.57, szer: 2.4, osie: z([1.85, -1.75]), a: 2.2, v: 28, waga: 0 }),
  z({ model: 'straz', dl: 8.82, szer: 2.72, osie: z([2.95, -2.35]), a: 1.8, v: 25, waga: 0 }),
  z({ model: 'lotny', dl: 5.73, szer: 5.23, lata: true, waga: 0 }),
  z({ model: 'aerotaxi', dl: 4.7, szer: 5.18, lata: true, waga: 0 }),
  z({ model: 'kurier', dl: 7.21, szer: 4.96, lata: true, waga: 0 }),
  z({ model: 'patrol', dl: 5.77, szer: 7.02, lata: true, waga: 0 }),
  ...Object.values(ROBOTY).map((r) => z({ model: r.id, dl: r.dl || 0.6, szer: r.szer || 0.8, waga: 0, chodzi: true }))
]);
/** Numery modeli tych, którzy chodzą: robot (dopóki jego rodzaj nie ma własnego) i pierwszy z szesnastu modeli ludzi. */
export const MODEL_ROBOTA = NR_ROBOTA.pierscien, MODEL_LUDZI = 32, ILE_LUDZI = 16;
/** Rodzaj agenta w buforze (`klasa`) i czyj jest (`grupa`). */
export const KLASA = z({ wolne: 0, pojazd: 1, robot: 2, pieszy: 3 });
export const GRUPA = z({ ludzie: 0, roboty: 1, patrycjusze: 2, goscie: 3, sluzby: 4 });
export const NR_POJAZDU = z(Object.fromEntries(POJAZDY.map((p, i) => [p.model, i])));

/** Ile osób jedzie razem w mieście o `ludnosc` mieszkańcach. */
export const osobWAucie = (ludnosc) => Math.min(AGENCI.razem.maks, AGENCI.razem.od + Math.floor(ludnosc / AGENCI.razem.co));

/** Liczba 0…1 z trzech liczb całkowitych (bez pamięci i bez Math.random; ten sam wzór co `los01` rozrywki). */
export function los01(a, b, c) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
