// City builder — ROZRYWKA, LICZBY: parki, wesołe miasteczko, stadiony, kasyna, hotele, lista imprez i siła wszystkich skutków.
// Wszystko do strojenia w jednym miejscu; działanie — nagłówek `rozrywkaMiasta.js`. Czysty JS, bez importów, three, DOM i Math.random.
const z = Object.freeze;

export const ROZRYWKA = z({
  wersja: 1,
  /** Tydzień i miesiąc gry [s]; miesiąc ten sam co `BUDZET.miesiacS` (pilnuje test). */
  tydzien: 30, miesiac: 120,

  /**
   * POTRZEBA WYPOCZYNKU domu: zero do `od` mieszkańców miasta, 1 przy `pelna`, dalej rośnie wolniej do `max`; razy mnożnik poziomu
   * domu 1–4. Zaspokojenie to suma `sila` miejsc, z których dom korzysta.
   */
  potrzeba: z({ od: 1000, pelna: 6000, max: 1.5, poziomy: z([0.7, 0.85, 1, 1.15]) }),
  /** Zadowolenie: `minus` za każdy brakujący punkt potrzeby (najwyżej `dno`), `plus` za zapas `zapas` ponad potrzebę. */
  zadowolenie: z({ minus: -18, dno: -20, plus: 8, zapas: 0.4 }),
  /**
   * Chętni na statek: komplet do średniego braku `od`, nikt przy `zero`. Przybysz patrzy na wielkość miasta (`miasto` × potrzeba), a nie na
   * poziom domów — inaczej zadbane miasto z parkami stawałoby wcześniej niż zaniedbane.
   */
  chetni: z({ od: 0.5, zero: 0.8, miasto: 0.72 }),
  /** Strefa domów rośnie do poziomu 3 i 4, gdy zaspokojona jest taka część potrzeby (małe miasto, potrzeba do `prog` — bez warunku). */
  poziomy: z({ prog: 0.35, 3: 0.5, 4: 0.8 }),

  /** Pieszo: metry w linii prostej na minutę (z obchodzeniem przecznic). Park innej wielkości dokłada `inny` swojej siły. */
  pieszo: z({ mNaMin: 58, inny: 0.4, brzeg: 0.4 }),
  /** Dojazd do miejsc na całe miasto: pełna ochota do `dobry` minut, żadna od `koniec`. */
  dojazd: z({ dobry: 6, koniec: 25 }),
  /** Miejsce bez pracowników przyjmuje taką część gości. */
  bezObslugi: 0.25,
  /** Cena: ochota przy darmowym wejściu, spadek za każdą zwykłą cenę powyżej zwykłej, dno. */
  cena: z({ darmo: 1.5, wyzej: 0.65, dno: 0.1 }),

  /** Wizyty jednego mieszkańca na miesiąc przy pełnej ochocie. */
  wizyty: z({ park: 3, miasteczko: 0.5, kasyno: 0.25 }),
  wesole: z({ sila: 0.35, halas: z({ pkt: -9, m: 170 }) }),

  /**
   * KASYNA (cechy każdego rodzaju w `MIEJSCA`): każde następne kusi coraz mniej nowych graczy. `limit` — co zostaje z wydatków i szkód
   * przy limicie stawek. Długi mieszkańców dochodzą do celu przez `tauDlugu`; `dlugiPkt` — punkty przy największych. `przestepczosc`:
   * `kasyno` w całym mieście, `obok` w promieniu `m`, `dlugi` — z zadłużenia; policja w zasięgu zostawia `patrol`, komisariat ma siłę
   * `naKomisariat` (kasyno zużywa `pilnuje`), `minuty` od niego; bez ochrony ginie `kradzieze` wpływów.
   * `luksus`: bogaci goście przychodzą od renomy `od`, komplet przy `komplet`; hotel luksusowy najdalej `minuty`; bez niego zostaje
   * `bezHotelu`, z nim gość z tego hotelu wybiera to kasyno `zHotelu` razy chętniej; `domy` — ochota domów poziomu 1 i 2.
   */
  kasyno: z({
    sila: 0.1, limit: z({ wydatek: 0.6, szkody: 0.35 }), tauDlugu: 240, dlugiPkt: -22,
    przestepczosc: z({ kasyno: 0.1, obok: 0.35, m: 420, dlugi: 0.45, patrol: 0.35, naKomisariat: 2, minuty: 6, kradzieze: 0.3, pkt: -28 }),
    luksus: z({ od: 55, komplet: 85, minuty: 8, bezHotelu: 0.15, zHotelu: 4, domy: 0.25 })
  }),

  /**
   * PATRYCJUSZE (decyzja użytkownika 2026-12-27: chcą luksusowego kasyna, luksusowego hotelu, gali i dużego parku). Ich potrzeba nie zależy
   * od wielkości miasta: `chca` — ile daje każda rzecz, wystarcza część `dosyc` z tego, co da się postawić; `minuty` do hotelu. Grają tylko
   * w luksusowym kasynie (`wizyty` na miesiąc po `wydatek` kr), na galę idą `gala` razy chętniej, na inne imprezy `inne`. Roboty nie są
   * mieszkańcami, więc nie potrzebują niczego.
   */
  patrycjusze: z({ chca: z({ 'park-duzy': 0.35, 'park-sredni': 0.15, kasyno: 0.25, gala: 0.25, hotel: 0.15 }), dosyc: 0.75, minuty: 10, wizyty: 2, wydatek: 20, gala: 3, inne: 0.5 }),

  /**
   * GOŚCIE spoza miasta. Załoga każdego statku z osadnikami schodzi na ląd do następnego lotu: część miejsc statku `czesc`, więcej, gdy
   * jest kasyno, wesołe miasteczko albo luksusowe kasyno z luksusowym hotelem (`luksus`, razy renoma). Kto nie ma łóżka w hotelu, śpi na statku i wydaje tylko `bezNoclegu`. `osadnik` — opłata za łóżko.
   */
  goscie: z({ zaloga: z({ czesc: 0.12, kasyno: 0.18, miasteczko: 0.1, luksus: 0.12, wydatek: 22 }), bezNoclegu: 0.3, osadnik: 10 }),

  /**
   * IMPREZY mają trzy etapy [s]: `zjazd` (bramy otwarte, widzowie jadą; trybuny wypełniają się od `przyjazd` do `przed` s przed
   * startem), `trwa` — samo wydarzenie, które gracz ma zdążyć obejrzeć, `rozjazd` (trybuny pustoszeją przez `wyjscie` s). Dojazd
   * agentów to 2–4,5 minuty, stąd długi zjazd: na start zdążają wszyscy w mieście 5 tys. i średnio 60% (40–77%) w korkach miasta 9–22 tys.
   * Razem najwyżej 600 s: tyle dzieli 13:00 od 21:00, a dłuższa impreza zabrałaby stadionowi drugi termin tego samego dnia
   * (i skróciła czas na decyzję przy żądaniu gali, `PRZYWILEJE.gala`).
   * `poza` — część prądu imprezy w zjeździe i rozjeździe, `naprzod` — ile dób naprzód można zamawiać, `anulowanie` — część
   * kosztu, która wraca. Na dobę (30 minut) wypadają najwyżej dwie imprezy na stadion, dlatego każda jest duża: droższa, z droższym
   * biletem i dłużej pamiętana. `reklama` — dopłata do kosztu i ochota. `znuzenie` — ta sama i każda inna niedawna impreza.
   */
  imprezy: z({
    zjazd: 330, przyjazd: 180, przed: 30, trwa: 180, rozjazd: 90, wyjscie: 75, poza: 0.35, naprzod: 3, anulowanie: 0.5,
    /** Godziny startu: wieczorna dla wszystkich (widzowie zjeżdżają o zmierzchu, stadion świeci nocą), dzienna dla imprez z `dzien`. */
    godziny: z({ dzien: 13, wieczor: 21 }),
    /**
     * POJAZDY WIDZÓW: sąsiedzi z jednego odcinka drogi (do `razem` m) jadą autobusem do `autobus` osób, a gdy jest ich mniej niż
     * `odAutobusu` — autami do `auto` osób. Auto na każdą czwórkę zatyka drogę do stadionu. Do `pieszo` m idą na nogach w grupach.
     * Czas jazdy z minut gospodarki: `tempo` × minuty bez startu i parkowania + `wyjazd` s, z zapasem `zapas`. Kto ma daleko, rusza w pierwsze
     * `rusza` s po otwarciu bram, każdy o innej porze.
     */
    pojazdy: z({ autobus: 80, odAutobusu: 5, auto: 4, razem: 1500, pieszo: 600, grupa: 6, tempo: 0.7, wyjazd: 20, zapas: 1.6, rusza: 40 }),
    reklama: z([z({ nazwa: 'Bez reklamy', koszt: 0, ochota: 1 }), z({ nazwa: 'Reklama w mieście', koszt: 0.2, ochota: 1.2 }), z({ nazwa: 'Wielka kampania', koszt: 0.5, ochota: 1.38 })]),
    znuzenie: z({ ta: 0.6, inna: 0.12, tau: 1200 }),
    /**
     * WIDZOWIE (decyzja użytkownika 2026-12-27: „jak za mało ludzi, to tylko tracimy kasę”): wszystko, co przeszkadza, zabiera widzów,
     * a nie renomę. `los` ±; bez policji w `policja` minut odpada `strach` × `tlum`; bez łóżek dla gości `noclegi`; przy renomie 40 pkt
     * poniżej oczekiwanej `renoma`; kto stoi w korku, rezygnuje w części `korek`. `pelna` — widownia na pełny nastrój (część
     * `ochota` × mieszkańcy).
     */
    widzowie: z({ los: 0.1, strach: 0.3, noclegi: 0.15, renoma: 0.4, korek: 0.6, pelna: 0.6 }),
    policja: 7,
    /** PRZERWA: od otwarcia bram do końca impreza bez prądu albo wody stoi i czeka, razem najwyżej `przerwa` s, potem przepada: bilety do zwrotu, minus renoma i nastrój. */
    przerwa: 30, kara: z({ renoma: 0.5, radosc: 0.6 }),
    /** Dobry nastrój po imprezie zanika z `tauRadosci`, wspomnienie (część zaspokojonej potrzeby, `sila`) z `tauPamieci`. */
    tauRadosci: 400, tauPamieci: 1200, sila: 0.35,
    halas: z({ pkt: -10, m: 220 }), korekPkt: -12,
    /** Ile osób na godzinę przepuszcza droga do stadionu według klasy. */
    przepustowosc: z({ dojazd: 700, ulica: 1800, aleja: 5000, arteria: 9000 })
  }),

  /** Ile miejsc w jednym kroku dostaje nowe czasy dojazdu z całego miasta. */
  naKrok: 2,
  historia: 16
});

/**
 * MIEJSCA (budowle osobne): `typ` — rola, `bierze` prąd [kW] i wodę [m³ na dobę], `praca` — etaty. Park: `min` — zasięg pieszo, `sila`,
 * `mieszkancow` — ilu obsłuży bez tłoku. Wesołe miasteczko i kasyno: `wizyt` na miesiąc, `cena` zwykła i zakres. Stadion: `miejsc`, `klasa` 1–3.
 * Kasyno: `pokusa` — ochota mieszkańca, `wydatek` na wizytę [kr], `dojazd` (własny zasięg), `goscie` — waga dla przyjezdnych, `zadluza`,
 * `przestepczosc`, `pilnuje` — ile zajmuje policji. Hotel: `lozek`,
 * `nocleg` [kr za zajęte łóżko na miesiąc], `wydaje` — mnożnik wydatków jego gości. Działka z całych oczek 26 m, koszt i utrzymanie na miesiąc [kr].
 */
export const MIEJSCA = z({
  'park-maly': z({ typ: 'park', nazwa: 'Skwer', opis: 'wypoczynek dla najbliższych domów', dl: 26, gl: 26, koszt: 12_000, utrzymanie: 90, bierze: z({ prad: 3, woda: 3 }), praca: 1, min: 3.5, sila: 0.18, mieszkancow: 350 }),
  'park-sredni': z({ typ: 'park', nazwa: 'Park', opis: 'wypoczynek dla dzielnicy', dl: 78, gl: 78, koszt: 80_000, utrzymanie: 450, bierze: z({ prad: 15, woda: 20 }), praca: 6, min: 7, sila: 0.36, mieszkancow: 2200 }),
  'park-duzy': z({ typ: 'park', nazwa: 'Duży park', opis: 'wypoczynek dla kilku dzielnic', dl: 156, gl: 156, koszt: 240_000, utrzymanie: 1400, bierze: z({ prad: 40, woda: 70 }), praca: 18, min: 12, sila: 0.5, mieszkancow: 8000 }),
  'wesole-miasteczko': z({ typ: 'miasteczko', nazwa: 'Wesołe miasteczko', opis: 'bilety z całego miasta, hałas dla sąsiadów', dl: 208, gl: 208, koszt: 320_000, utrzymanie: 3800, bierze: z({ prad: 900, woda: 60 }), praca: 90, wizyt: 5000, cena: z({ zwykla: 5, max: 12 }) }),
  'stadion-maly': z({ typ: 'stadion', nazwa: 'Stadion miejski', opis: 'mecze, koncerty i festyny', dl: 156, gl: 130, koszt: 260_000, utrzymanie: 900, bierze: z({ prad: 120, woda: 20 }), praca: 20, miejsc: 8000, klasa: 1 }),
  'stadion-duzy': z({ typ: 'stadion', nazwa: 'Duży stadion', opis: 'gale i finały pucharu', dl: 234, gl: 208, koszt: 900_000, utrzymanie: 3000, bierze: z({ prad: 350, woda: 60 }), praca: 60, miejsc: 45_000, klasa: 2 }),
  'stadion-galaktyczny': z({ typ: 'stadion', nazwa: 'Stadion galaktyczny', opis: 'mistrzostwa oglądane w całej galaktyce', dl: 416, gl: 364, koszt: 3_500_000, utrzymanie: 9000, bierze: z({ prad: 1500, woda: 200 }), praca: 180, miejsc: 200_000, klasa: 3 }),
  'kasyno-male': z({ typ: 'kasyno', nazwa: 'Małe kasyno', opis: 'tanie, dla sąsiadów, najmocniej ich zadłuża', dl: 78, gl: 52, koszt: 140_000, utrzymanie: 1500, bierze: z({ prad: 250, woda: 15 }), praca: 60, wizyt: 2400, pokusa: 0.4, wydatek: 9, dojazd: z({ dobry: 3, koniec: 9 }), goscie: 0.3, zadluza: 1.6, przestepczosc: 0.6, pilnuje: 0.6 }),
  // „Łodzik” (decyzja użytkownika 2026-12-28: „Tak może wrócić.”): elegancki, między małym a luksusowym, żyje z gości hoteli
  'kasyno-lodzik': z({ typ: 'kasyno', nazwa: 'Kasyno „Łodzik”', opis: 'eleganckie, dla gości hoteli, mało zadłuża okolicę', dl: 78, gl: 52, koszt: 320_000, utrzymanie: 2800, bierze: z({ prad: 450, woda: 40 }), praca: 110, wizyt: 2600, pokusa: 0.25, wydatek: 12, dojazd: z({ dobry: 5, koniec: 18 }), goscie: 0.8, zHotelu: 2.5, zadluza: 0.6, przestepczosc: 0.5, pilnuje: 0.7 }),
  'kasyno-miejskie': z({ typ: 'kasyno', nazwa: 'Kasyno miejskie', opis: 'goście z całego miasta i z imprez, potrzebuje policji', dl: 104, gl: 104, koszt: 420_000, utrzymanie: 3800, bierze: z({ prad: 800, woda: 45 }), praca: 260, wizyt: 6000, pokusa: 0.45, wydatek: 9, goscie: 1, zadluza: 0.9, przestepczosc: 1.3, pilnuje: 1.5 }),
  'kasyno-luksusowe': z({ typ: 'kasyno', nazwa: 'Kasyno luksusowe', opis: 'dla bogatych gości: wysoka renoma i luksusowy hotel obok', dl: 130, gl: 104, koszt: 900_000, utrzymanie: 6500, bierze: z({ prad: 1200, woda: 120 }), praca: 180, wizyt: 3000, pokusa: 0.12, wydatek: 16, goscie: 1, zadluza: 0.3, przestepczosc: 0.5, pilnuje: 0.8, luksus: true }),
  'hotel-tani': z({ typ: 'hotel', nazwa: 'Tani hotel', opis: 'łóżka dla załóg i nowych osadników', dl: 52, gl: 52, koszt: 110_000, utrzymanie: 700, bierze: z({ prad: 120, woda: 40 }), praca: 25, lozek: 160, nocleg: 22, wydaje: 1 }),
  'hotel-miejski': z({ typ: 'hotel', nazwa: 'Hotel miejski', opis: 'łóżka dla gości imprez i kasyn', dl: 78, gl: 78, koszt: 300_000, utrzymanie: 1900, bierze: z({ prad: 350, woda: 100 }), praca: 70, lozek: 350, nocleg: 32, wydaje: 1.2 }),
  'hotel-luksusowy': z({ typ: 'hotel', nazwa: 'Hotel luksusowy', opis: 'bogaci goście, którzy dużo wydają', dl: 104, gl: 104, koszt: 700_000, utrzymanie: 4200, bierze: z({ prad: 700, woda: 200 }), praca: 180, lozek: 420, nocleg: 60, wydaje: 1.8, luksus: true })
});
/**
 * WPŁYW NA WARTOŚĆ MIEJSCA (`gospodarkaWartosc.js` czyta go stąd): punkty tuż obok i odległość od ściany [m], przy której znikają.
 * `skladnik` — powód widoczny dla gracza: park, kasyno (przestępczość w okolicy), halas (stadion i wesołe miasteczko).
 * Hałas i przestępczość zwykły dom liczy sam w `rozrywkaMiasta.js`, patrycjusz — tylko przez wartość miejsca, żeby nie liczyć dwa razy.
 */
const ok = (skladnik, pkt, m) => z({ skladnik, pkt, m });
export const OKOLICA = z({
  'park-maly': ok('park', 11, 200), 'park-sredni': ok('park', 17, 340), 'park-duzy': ok('park', 20, 520),
  'kasyno-male': ok('kasyno', -9, 260), 'kasyno-lodzik': ok('kasyno', -6, 220), 'kasyno-miejskie': ok('kasyno', -15, 420), 'kasyno-luksusowe': ok('kasyno', -4, 220),
  'wesole-miasteczko': ok('halas', -12, 280),
  'stadion-maly': ok('halas', -7, 280), 'stadion-duzy': ok('halas', -10, 380), 'stadion-galaktyczny': ok('halas', -14, 520)
});
/** Miejsca, których model leży w `dema/budynki-miasta/tn2/`. Reszta działa w logice, ale nie wchodzi do paska budowy (`czeka`). */
export const MODELE_GOTOWE = z(['stadion-maly', 'stadion-duzy', 'stadion-galaktyczny', 'kasyno-lodzik', 'hotel-tani', 'hotel-miejski', 'hotel-luksusowy']);
export const modelMiejsca = (rodzaj) => `tn-bo-${rodzaj}`;

/** Wpisy do katalogów właścicieli: `BUDOWLE` (`budowleBudowy.js`) i `GOSPODARKA.budowle` (`gospodarkaLiczby.js`). */
const wpisy = (f) => z(Object.fromEntries(Object.entries(MIEJSCA).map(([r, m]) => [r, z(f(r, m))])));
export const BUDOWLE_ROZRYWKI = wpisy((r, m) => ({ nazwa: m.nazwa, model: modelMiejsca(r), dl: m.dl, gl: m.gl, koszt: m.koszt, utrzymanie: m.utrzymanie, rola: 'rozrywka', opis: m.opis, czeka: !MODELE_GOTOWE.includes(r) }));
export const GOSPODARKA_ROZRYWKI = wpisy((r, m) => ({ daje: z({ prad: 0, woda: 0 }), bierze: m.bierze, praca: m.praca, usluga: null }));

/**
 * IMPREZY do wyboru: `klasa` — najmniejszy stadion, `koszt` [kr], `tygodni` przygotowań, `bilet` zwykły [kr], `ochota` — część mieszkańców,
 * która chciałaby przyjść, `goscie` — ekipa i zaproszeni, którzy szukają łóżka, `prad` [kW], `radosc` i `renoma` [pkt przy pełnej
 * widowni], `tlum` 0–1 — jak bardzo widzowie patrzą na policję, `oczekiwana` renoma miasta, `transmisja` [kr] przy pełnej widowni,
 * `dzien` — może być też w dzień, `wydarzenie` — numer wyglądu w modelu stadionu (0 pusty, 1 mecz, 2 koncert, 3 gala, 4 tor, 5 festyn).
 */
const imp = (nazwa, klasa, koszt, tygodni, bilet, ochota, goscie, prad, radosc, renoma, tlum, oczekiwana, transmisja, wydarzenie, dzien = false) => z({ nazwa, klasa, koszt, tygodni, bilet, ochota, goscie, prad, radosc, renoma, tlum, oczekiwana, transmisja, wydarzenie, dzien });
export const IMPREZY = z({
  festyn: imp('Festyn kolonii', 1, 9000, 1, 3, 0.3, 10, 150, 6, 0.5, 0.1, 20, 0, 5, true),
  mecz: imp('Mecz ligi kolonii', 1, 15_000, 1, 24, 0.22, 40, 400, 6, 1.5, 0.7, 30, 0, 1, true),
  wyscigi: imp('Wyścigi dronów', 1, 24_000, 2, 27, 0.2, 50, 700, 7, 2.5, 0.3, 40, 0, 4, true),
  koncert: imp('Koncert', 1, 36_000, 2, 36, 0.24, 60, 900, 8, 3, 0.4, 50, 0, 2),
  gala: imp('Wielka gala', 2, 84_000, 3, 54, 0.22, 160, 1200, 8, 5, 0.3, 55, 18_000, 3),
  puchar: imp('Finał pucharu', 2, 108_000, 4, 48, 0.34, 300, 1500, 11, 7, 1, 60, 30_000, 1, true),
  widowisko: imp('Wielkie widowisko', 3, 360_000, 4, 60, 0.42, 500, 6000, 14, 12, 0.5, 65, 150_000, 2),
  mistrzostwa: imp('Mistrzostwa galaktyki', 3, 510_000, 6, 72, 0.45, 900, 4000, 16, 16, 1, 70, 240_000, 1, true)
});
export const NAZWY_KLAS = z({ 1: 'stadion miejski', 2: 'duży stadion', 3: 'stadion galaktyczny' });
/** Powody w zadowoleniu domu, które dokłada rozrywka. Stoją tutaj, bo gospodarka czyta je już przy wczytaniu modułu (import w kółko). */
export const KLUCZE_ROZRYWKI = z(['wypoczynek', 'impreza', 'halasRozrywki', 'korek', 'przestepczosc', 'dlugi']);
