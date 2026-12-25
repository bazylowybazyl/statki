// CIĄGI EKRANÓW wbudowane w ring — dane (moduł czysty). Ciąg = jeden obraz idący przez wiele modułów budowli: gzyms kanału,
// okna między pylonami, korona nawisu, elewacje pałaców. Rozstawienie liczy src/game/propaganda/ukladCiagow.js, obraz rysuje
// src/3d/propaganda/ciagi3D.js. Inny ring albo miasto = inna lista ciągów; inna frakcja = inne hasła w TASMY_FRAKCJI.

/** RODZAJE nośników: bryła z assets/propaganda/ciagi.glb, wysokość obrazu [m], poziomy szczegółu [sektory po 1892 m]. */
export const RODZAJE_CIAGU = Object.freeze({
  Gzyms: Object.freeze({ wys: 148, lod: Object.freeze([1.6, 5]) }),
  // `rama` — jak daleko rysować obudowę [sektory]; dalej ma parę pikseli, a każdy osobny rysunek kosztuje procesor
  Okno: Object.freeze({ wys: 587, lod: Object.freeze([1.6]), rama: 8 }),
  Korona: Object.freeze({ wys: 330, lod: Object.freeze([3, 9]), rama: 24 }),
  Helios: Object.freeze({ wys: 336, lod: Object.freeze([]), rama: 4 }), Forum: Object.freeze({ wys: 311.5, lod: Object.freeze([]), rama: 4 }), Selene: Object.freeze({ wys: 388.5, lod: Object.freeze([]), rama: 4 }),
  // chorągwie na wieżowcach: taśma idzie w górę, więc „wysokość” obrazu to szerokość pasa
  Proporzec: Object.freeze({ wys: 24, lod: Object.freeze([]), rama: 2.5 }), ProporzecD: Object.freeze({ wys: 38, lod: Object.freeze([]), rama: 2.5 }),
  Zlacze: Object.freeze({ wys: 148, lod: Object.freeze([2]), rama: 6 }),
  // port R01: witraż na szerszym otworze między żebrami, łuk portalu dworca i sklepienie tunelu; `dach` — znika razem z tunelem (przekrój kamery z góry)
  Witraz: Object.freeze({ wys: 587, lod: Object.freeze([1.6]), rama: 8 }), Portal: Object.freeze({ wys: 144, lod: Object.freeze([4]), rama: 20, dach: true }), Sklepienie: Object.freeze({ wys: 1296, lod: Object.freeze([2.5]), rama: 8, dach: true }),
  Brama: Object.freeze({ wys: 220, lod: Object.freeze([6]), rama: 16 }), Niebo: Object.freeze({ wys: 2100, lod: Object.freeze([4]), rama: 12 })
});

/** PROPORCE: płaskie pasy elewacji na typach wież `Wieza-0…11` — [strona elewacji °: 0 = +Y, 180 = −Y, −90 = +X, 90 = −X; przesunięcie w bok; dół; lico], D — duży. */
export const PROPORCE_WIEZ = Object.freeze([
  { D: 1, m: [[0, 4, 32, 52.6], [180, 8, 32, 54.6]] }, null, { D: 0, m: [[0, -50, 122, 42.2], [180, 50, 122, 42.2], [-90, 2, 60, 88.8], [90, 2, 122, 88.8]] }, { D: 1, m: [[0, 4, 190, 49.8], [180, 4, 190, 49.8]] },
  { D: 0, m: [[-90, 14, 12, 92.1]] }, { D: 0, m: [[0, 2, 140, 43.7], [180, -2, 140, 43.7]] }, { D: 0, m: [[0, -10, 130, 35.9], [180, 18, 140, 53.1], [-90, 6, 130, 66.6], [90, -6, 130, 60.2]] }, null, null, null,
  { D: 0, m: [[0, 10, 150, 27.6]] }, { D: 1, m: [[-90, 8, 40, 90], [90, -8, 40, 90]] }
]);

/**
 * PORT R01: własne ściany kanału z r01-kanal.py (głowice z lampami co 946 m) i tunel pod dworcem z r01-tunel.py. Metry wzdłuż ringu od R01.
 * `styk` — ile zostawić zwykłym modułom przed portem (połowa modułu, żeby pas haseł szedł bez przerwy).
 */
export const PORT_R01 = Object.freeze({ od: -9460, do: 17974, styk: 470, krok: 946, glowice: Object.freeze([-9, 18]), zlacza: Object.freeze([-9223.5, 17737.5]), tunel: Object.freeze({ od: 9700, do: 14200, pierwsze: 10190, krok: 440, ile: 9 }) });

/**
 * CIĄGI: { rodzaj, strona — 1 kosmos i przemysł, −1 miasto; miejsce — 'pylon' (co pół przęsła), 'styk' (między pylonami), 'nawis', 'palac', w porcie R01 'port' (głowice), 'zlacze' (pół modułu na końcach portu), 'portal', 'sklepienie';
 *   od, do [m wzdłuż ringu] — odcinek (null = cały obwód); grupa — [co ile sektorów, ile z nich] dla ciągów przerywanych;
 *   pomin — 'porty' | 'bramy' | 'przeladunek'; zasieg [sektory]; tresc — opis z TRESCI_CIAGOW (pałace: po jednym na typ), `przyKolei` — treść na głowicach przed miejscami szybkiej kolei (`UkladCiagow.kolej`), `przyBramie` — treść naprzeciw bramy G, `przerwa` — moduł na granicy obu }.
 */
export const CIAGI = Object.freeze([
  Object.freeze({ id: 'gzyms-miasto', rodzaj: 'Gzyms', strona: -1, miejsce: 'pylon', od: null, do: null, pomin: Object.freeze(['porty', 'przeladunek']), zasieg: 120, tresc: 'dom', przyBramie: 'powitanie', przerwa: 'cisza' }),
  Object.freeze({ id: 'gzyms-przemysl', rodzaj: 'Gzyms', strona: 1, miejsce: 'pylon', od: null, do: null, pomin: Object.freeze(['porty', 'bramy']), zasieg: 120, tresc: 'praca', przyKolei: 'kolej', przerwa: 'cisza' }),
  Object.freeze({ id: 'okna-miasto', rodzaj: 'Okno', strona: -1, miejsce: 'styk', od: null, do: null, grupa: Object.freeze([20, 6]), pomin: Object.freeze(['porty', 'bramy', 'przeladunek']), zasieg: 40, tresc: 'widok-miasto' }),
  Object.freeze({ id: 'okna-przemysl', rodzaj: 'Okno', strona: 1, miejsce: 'styk', od: null, do: null, grupa: Object.freeze([20, 6]), pomin: Object.freeze(['porty', 'bramy']), zasieg: 40, tresc: 'widok-przemysl' }),
  Object.freeze({ id: 'korona', rodzaj: 'Korona', strona: -1, miejsce: 'nawis', od: null, do: null, pomin: Object.freeze([]), zasieg: 120, tresc: 'niebo' }),
  Object.freeze({ id: 'palace', rodzaj: 'Palac', strona: -1, miejsce: 'palac', od: null, do: null, pomin: Object.freeze(['porty']), zasieg: 32, tresc: Object.freeze(['palac-helios', 'palac-forum', 'palac-selene']) }),
  Object.freeze({ id: 'proporce', rodzaj: 'Proporzec', strona: -1, miejsce: 'wieza', od: null, do: null, pomin: Object.freeze(['porty']), zasieg: 9, udzial: .4, tresc: 'choragiew' }),
  Object.freeze({ id: 'bramy', rodzaj: 'Brama', strona: 1, miejsce: 'brama', od: null, do: null, pomin: Object.freeze([]), zasieg: 90, tresc: 'luk-bramy' }),
  // PORT R01: te same hasła co w kanale, więc pas idzie przez port bez przerwy; `grupa` liczy się w głowicach
  Object.freeze({ id: 'port-gzyms-miasto', rodzaj: 'Gzyms', strona: -1, miejsce: 'port', pomin: Object.freeze([]), zasieg: 120, tresc: 'dom' }),
  Object.freeze({ id: 'port-gzyms-przemysl', rodzaj: 'Gzyms', strona: 1, miejsce: 'port', pomin: Object.freeze([]), zasieg: 120, tresc: 'praca' }),
  Object.freeze({ id: 'port-zlacza-miasto', rodzaj: 'Zlacze', strona: -1, miejsce: 'zlacze', pomin: Object.freeze([]), zasieg: 120, tresc: 'dom' }),
  Object.freeze({ id: 'port-zlacza-przemysl', rodzaj: 'Zlacze', strona: 1, miejsce: 'zlacze', pomin: Object.freeze([]), zasieg: 120, tresc: 'praca' }),
  Object.freeze({ id: 'port-witraze-miasto', rodzaj: 'Witraz', strona: -1, miejsce: 'port', grupa: Object.freeze([10, 6]), pomin: Object.freeze([]), zasieg: 40, tresc: 'widok-miasto' }),
  Object.freeze({ id: 'port-witraze-przemysl', rodzaj: 'Witraz', strona: 1, miejsce: 'port', grupa: Object.freeze([10, 6]), pomin: Object.freeze([]), zasieg: 40, tresc: 'widok-przemysl' }),
  Object.freeze({ id: 'port-portal', rodzaj: 'Portal', strona: 1, miejsce: 'portal', pomin: Object.freeze([]), zasieg: 90, tresc: 'luk-dworca' }),
  Object.freeze({ id: 'port-sklepienie', rodzaj: 'Sklepienie', strona: 0, miejsce: 'sklepienie', pomin: Object.freeze([]), zasieg: 30, tresc: 'niebo-tunelu' }),
  Object.freeze({ id: 'niebo', rodzaj: 'Niebo', strona: -1, miejsce: 'nawis', od: null, do: null, pomin: Object.freeze([]), zasieg: 60, tresc: 'sztuczne-niebo' })
]);

/**
 * TREŚĆ ciągu: tasma — rząd z TASMY_FRAKCJI, tempo [m/s] w stronę czytania, tryb — 'bieg' (taśma jedzie), 'cisza' (sama
 * plansza bez liter), 'widok' (sama panorama); tlo — 'plansza' (granat i porcelana z taśmy) albo 'panorama'; pas — [dół, góra]
 * napisu w wysokości ekranu, a w trybie 'widok' — jaka część wysokości panoramy mieści się na ekranie; moc — jasność (domyślnie 1); flota — tempo szyku [m/s] w kierunku lotu, 0 = bez floty; glebia [m] — jak daleko za szybą leży panorama.
 */
export const TRESCI_CIAGOW = Object.freeze({
  dom: Object.freeze({ tasma: 'dom', tempo: 34, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([0, 1]), flota: 0, glebia: 0 }),
  praca: Object.freeze({ tasma: 'praca', tempo: 34, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([0, 1]), flota: 0, glebia: 0 }),
  powitanie: Object.freeze({ tasma: 'powitanie', tempo: 34, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([0, 1]), flota: 0, glebia: 0 }),
  niebo: Object.freeze({ tasma: 'niebo', tempo: 60, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([0, 1]), flota: 0, glebia: 0 }),
  'widok-miasto': Object.freeze({ tasma: 'dom', tempo: 0, tryb: 'widok', tlo: 'panorama', pas: Object.freeze([.12, .88]), flota: 420, glebia: 900 }),
  'widok-przemysl': Object.freeze({ tasma: 'praca', tempo: 0, tryb: 'widok', tlo: 'panorama', pas: Object.freeze([.12, .88]), flota: 420, glebia: 900 }),
  // pałace: hasło jedzie za szybami wind i gzymsami balkonów, nad nim krajobraz i flota
  'palac-helios': Object.freeze({ tasma: 'flota', tempo: 52, tryb: 'bieg', tlo: 'panorama', pas: Object.freeze([.04, .50]), flota: 190, glebia: 0 }),
  'palac-forum': Object.freeze({ tasma: 'niebo', tempo: 52, tryb: 'bieg', tlo: 'panorama', pas: Object.freeze([.30, .62]), flota: 190, glebia: 0 }),
  'palac-selene': Object.freeze({ tasma: 'podroz', tempo: 52, tryb: 'bieg', tlo: 'panorama', pas: Object.freeze([.28, .56]), flota: 190, glebia: 0 }),
  // sama plansza między dwiema taśmami, żeby hasło nie urywało się w pół słowa
  cisza: Object.freeze({ tasma: 'dom', tempo: 0, tryb: 'cisza', tlo: 'plansza', pas: Object.freeze([0, 1]), flota: 0, glebia: 0 }),
  choragiew: Object.freeze({ tasma: 'podroz', tempo: 7, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([0, 1]), flota: 0, glebia: 0 }),
  'luk-bramy': Object.freeze({ tasma: 'powitanie', tempo: 46, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([0, 1]), flota: 0, glebia: 0 }),
  'luk-dworca': Object.freeze({ tasma: 'powitanie', tempo: 46, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([0, 1]), flota: 0, glebia: 0 }),
  // nad głową w tunelu: horyzont przy ścianie, zenit przy oprawach, przez środek leci szyk
  'niebo-tunelu': Object.freeze({ tasma: 'flota', tempo: 0, tryb: 'widok', tlo: 'panorama', pas: Object.freeze([.20, .98]), flota: 300, glebia: 0, moc: .8 }),
  'sztuczne-niebo': Object.freeze({ tasma: 'niebo', tempo: 0, tryb: 'widok', tlo: 'panorama', pas: Object.freeze([.30, .98]), flota: 0, glebia: 0, moc: .62 }),
  // tor szybkiego ruchu (`EKRANY_TORU`): litery trochę większe od pasa kanału, bo czyta się je pod ostrym kątem
  'tor-powitanie': Object.freeze({ tasma: 'powitanie', tempo: 0, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([-.04, 1.04]), flota: 0, glebia: 0 }),
  'zejscie-praca': Object.freeze({ tasma: 'praca', tempo: 34, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([-.02, 1.02]), flota: 0, glebia: 0 }),
  'tor-praca': Object.freeze({ tasma: 'praca', tempo: 34, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([-.04, 1.04]), flota: 0, glebia: 0 }),
  'tor-dom': Object.freeze({ tasma: 'dom', tempo: 34, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([-.04, 1.04]), flota: 0, glebia: 0 }),
  'tor-flota': Object.freeze({ tasma: 'flota', tempo: 0, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([-.04, 1.04]), flota: 0, glebia: 0 }),
  'tor-niebo': Object.freeze({ tasma: 'niebo', tempo: 0, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([-.04, 1.04]), flota: 0, glebia: 0 }),
  // tunel pod miastem A ma własne numery: faza pasa jest jedna na treść, a oba tunele stoją daleko od siebie
  'tor-praca-a': Object.freeze({ tasma: 'podroz', tempo: 34, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([-.04, 1.04]), flota: 0, glebia: 0 }),
  'tor-dom-a': Object.freeze({ tasma: 'dom', tempo: 34, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([-.04, 1.04]), flota: 0, glebia: 0 }),
  // głowice żeber przed miejscem, z którego jeździ szybka kolej: strzałki w stronę lotu ku Bramie
  kolej: Object.freeze({ tasma: 'kolej', tempo: 34, tryb: 'bieg', tlo: 'plansza', pas: Object.freeze([0, 1]), flota: 0, glebia: 0 })
});

/**
 * TOR SZYBKIEGO RUCHU: arkusze w ścianach z zestawu toru (assets/terra-nova/tor21), rozstawia je src/game/propaganda/ukladToru.js. W pędzie
 * treść jedzie z platformą gracza: `ped` — od jakiej prędkości zaczyna i od jakiej jedzie w pełni [m/s], `dryf` — o ile wolniej od okrętu [m/s],
 * `przed` — tyle metrów przed strefą treść ustawia się do wjazdu. STREFY: przęsła [od, do), treść na ścianie od kosmosu i od planety; `rozciag` —
 * szerokość liter (skrót perspektywy zwęża je dwa razy); `pola` — pas dzielą filary, więc na postoju każde pole pokazuje jedno całe hasło;
 * `zapas` — o ile przedłużyć arkusz w górę i w dół, gdy między nim a ramą zostaje szczelina [m]; `listwy` — w pędzie arkusz wysuwa się
 * o tyle metrów przed pionowe listwy ramy: są cieńsze od piksela, więc rozmycie ruchu ich nie zaciera i co klatkę kreskowałyby litery; `czolo` — gdzie względem okrętu zaczyna się pierwsze hasło na wjeździe [m]; `dach` — Słońce tam nie dochodzi.
 * Obrazów i floty tu nie ma: pasy mają 57–112 m wysokości, a panorama potrzebuje 300.
 * ZEJŚCIE: pas na cokole stoi na każdym tarasie na innej wysokości, więc układ dzieli go na pasma o wspólnej fazie; `odsun` — ile metrów obraz stoi przed
 * ścianą (daleka głębia nie rozróżnia mniej), `bliskie` — pudła rozmycia tylko blisko okrętu, dalej litery i tak są cieńsze od piksela.
 */
export const EKRANY_TORU = Object.freeze({
  ped: Object.freeze([400, 3000]), dryf: 170, przed: 15000,
  strefy: Object.freeze([
    // `podMiastemA` — tunel, którym kolej z lewego pokładu jedzie pod miastem A; jego arkusze są tylko w zestawie z siecią kolei
    Object.freeze({ id: 'tunel-a', od: 0, do: 160, podMiastemA: true, pola: false, rozciag: 2.05, listwy: 2.4, czolo: 900, dach: true, tresc: Object.freeze({ kosmos: 'tor-praca-a', planeta: 'tor-dom-a' }) }),
    Object.freeze({ id: 'zejscie', od: 160, do: 183, pola: false, rozciag: 1.9, odsun: 2, bliskie: true, czolo: 900, dach: false, tresc: Object.freeze({ kosmos: 'zejscie-praca' }) }),
    Object.freeze({ id: 'akwedukt', od: 747, do: 858, pola: true, rozciag: 1.75, czolo: 900, dach: false, tresc: Object.freeze({ kosmos: 'tor-powitanie' }) }),
    Object.freeze({ id: 'tunel', od: 858, do: 973, pola: false, rozciag: 2.05, listwy: 2.4, czolo: 900, dach: true, tresc: Object.freeze({ kosmos: 'tor-praca', planeta: 'tor-dom' }) }),
    Object.freeze({ id: 'nawa', od: 973, do: 1001, pola: true, rozciag: 1.6, zapas: .95, czolo: -1500, dach: true, tresc: Object.freeze({ kosmos: 'tor-flota', planeta: 'tor-niebo' }) })
  ])
});

/**
 * EKRANY NA CZOŁACH MIAST (Brama i Klif toru): arkusze z zestawu toru (`tor.ekrany` z polami `czolo` i `nazwa`), ustawia je src/game/propaganda/ukladCzol.js.
 * Treść STOI na ścianie razem z miastem: cały ekran to jeden własny rząd taśmy (TASMY_CZOL pod tą samą nazwą), hasła w równych odstępach i zawsze całe.
 * `tlo` — 'plansza' albo 'panorama' (krajobraz z flotą, hasło pod spodem); `pas` — [dół, góra] napisu w wysokości ekranu; okna: `glebia` [m] krajobrazu za szybą,
 * `wycinek` — miejsce na panoramie 0…1, `flota` [m/s], `szyk` — wielkość floty (1 = 7200 m na długość obrazu), `lot` — jej wysokość 0…1, `kierunek` — 1 w prawo.
 * `pola` — [od, do] w metrach od środka ekranu: odcinki pasa między wieżami łęków, po jednym haśle w każdym, żeby wieża nie zasłaniała liter.
 * Wieże wystają 1,5 km przed ścianę i z toru kryją bliższy koniec pola, więc hasło stoi w dalszym; trzecia liczba — lewy brzeg planszy, schowany za wieżą.
 */
export const EKRANY_CZOL = Object.freeze({
  brama: Object.freeze({
    'nadproze-portali': Object.freeze({ tlo: 'plansza', pas: Object.freeze([0, 1]) }),
    'wielki-luk': Object.freeze({ tlo: 'plansza', pas: Object.freeze([0, 1]) }),
    'sciana-od-kosmosu': Object.freeze({ tlo: 'plansza', pas: Object.freeze([0, 1]), pola: Object.freeze([[-2150, -240], [900, 2760]]) }),
    'sciana-od-planety': Object.freeze({ tlo: 'plansza', pas: Object.freeze([0, 1]), pola: Object.freeze([[-7920, -3500], [-3500, 300], [2240, 3900, 2000], [5280, 6950, 5000]]) }),
    'okno-panoramy': Object.freeze({ tlo: 'panorama', pas: Object.freeze([.05, .235]), glebia: 900, wycinek: .40, flota: 150, szyk: 1.5, lot: .66, kierunek: 1 })
  }),
  klif: Object.freeze({
    'belka-nad-portalami': Object.freeze({ tlo: 'plansza', pas: Object.freeze([0, 1]) }),
    'pas-korony': Object.freeze({ tlo: 'plansza', pas: Object.freeze([0, 1]) }),
    'okno-panoramy-1': Object.freeze({ tlo: 'panorama', pas: Object.freeze([.05, .27]), glebia: 400, wycinek: .16, flota: 60, szyk: .5, lot: .68, kierunek: -1 }),
    // z toru brzeg czaszy zasłania dolną trzecią część tego okna, więc hasło stoi wyżej
    'okno-panoramy-2': Object.freeze({ tlo: 'panorama', pas: Object.freeze([.42, .70]), glebia: 300, wycinek: .16, flota: 45, szyk: .26, lot: .87, kierunek: -1 })
  })
});
/** Hasła czół: Brama żegna mieszkańców i dziękuje za pracę, Klif wita i daje odpocząć. Rząd dłuższy niż ekran sam zmniejsza litery. */
export const TASMY_CZOL = Object.freeze({
  terra_nova: Object.freeze({
    'nadproze-portali': Object.freeze([{ t: '*DO ZOBACZENIA W DOMU', tlo: 0 }]),
    'wielki-luk': Object.freeze([{ t: 'SPOKOJNEJ DROGI', tlo: 1 }, { t: '*TERRA NOVA', tlo: 0 }, { t: 'DOM POCZEKA', tlo: 1 }]),
    'sciana-od-kosmosu': Object.freeze([{ t: 'TWOJA PRACA', tlo: 0 }, { t: 'TRZYMA RING', tlo: 0 }]),
    'sciana-od-planety': Object.freeze([{ t: 'KAŻDA PARA RĄK', tlo: 1 }, { t: '*TERRA NOVA STRZEŻE', tlo: 0 }, { t: 'PAMIĘTAMY', tlo: 1 }, { t: 'ZIEMIĘ', tlo: 1 }]),
    'okno-panoramy': Object.freeze([{ t: 'WRACAJ BEZPIECZNIE', tlo: 0 }]),
    'belka-nad-portalami': Object.freeze([{ t: '*TU ODPOCZYWA RING', tlo: 0 }]),
    'pas-korony': Object.freeze([{ t: 'SŁOŃCE I SPOKÓJ', tlo: 1 }, { t: '*TERRA NOVA', tlo: 0 }, { t: 'TEN CZAS JEST TWÓJ', tlo: 1 }]),
    'okno-panoramy-1': Object.freeze([{ t: 'DOBRZE, ŻE JESTEŚ', tlo: 0 }]),
    'okno-panoramy-2': Object.freeze([{ t: 'ODPOCZNIJ', tlo: 0 }])
  }),
  mars_yards: Object.freeze({
    'nadproze-portali': Object.freeze([{ t: '*WRACAJ Z TARCZĄ', tlo: 0 }]),
    'wielki-luk': Object.freeze([{ t: 'KUJ', tlo: 1 }, { t: '*MARS NIE KLĘKA', tlo: 0 }, { t: 'TRWAJ', tlo: 1 }]),
    'sciana-od-kosmosu': Object.freeze([{ t: '*STAL', tlo: 0 }, { t: 'NIE CZEKA', tlo: 0 }]),
    'sciana-od-planety': Object.freeze([{ t: 'NORMA TO POCZĄTEK', tlo: 1 }, { t: '*MARS NIE KLĘKA', tlo: 0 }, { t: 'KUJ', tlo: 1 }, { t: 'TRWAJ', tlo: 1 }]),
    'okno-panoramy': Object.freeze([{ t: 'MARS CIĘ WIDZI', tlo: 0 }]),
    'belka-nad-portalami': Object.freeze([{ t: '*MARS CIĘ WIDZI', tlo: 0 }]),
    'pas-korony': Object.freeze([{ t: 'CZERWONE NIEBO', tlo: 1 }, { t: '*MARS NIE KLĘKA', tlo: 0 }, { t: 'WOLNI LUDZIE', tlo: 1 }]),
    'okno-panoramy-1': Object.freeze([{ t: 'WOLNI LUDZIE', tlo: 0 }]),
    'okno-panoramy-2': Object.freeze([{ t: 'ODPOCZNIJ', tlo: 0 }])
  })
});

/**
 * TAŚMY: rząd = lista haseł, które idą jedno za drugim i zawijają się po całej długości. `tlo` — 0 granat, 1 porcelana. Hasło z gwiazdką
 * na początku poprzedza godło. `{okret}` zastępuje nazwa z reakcji (gdy jej nie ma — nazwa frakcji).
 */
export const TASMY_FRAKCJI = Object.freeze({
  terra_nova: Object.freeze({
    dom: Object.freeze([{ t: '*TERRA NOVA STRZEŻE', tlo: 0 }, { t: 'PAMIĘTAMY ZIEMIĘ', tlo: 1 }]),
    praca: Object.freeze([{ t: '*TWOJA PRACA TRZYMA RING', tlo: 0 }, { t: 'KAŻDA PARA RĄK', tlo: 1 }]),
    niebo: Object.freeze([{ t: '*RAZEM PONAD CHMURAMI', tlo: 0 }, { t: 'CZYSTE NIEBO, SPOKOJNY DOM', tlo: 1 }]),
    flota: Object.freeze([{ t: '*WSTĄP DO FLOTY', tlo: 0 }, { t: 'TWOJA ZAŁOGA JUŻ CZEKA', tlo: 1 }]),
    podroz: Object.freeze([{ t: '*STELLA NOVA', tlo: 1 }, { t: 'ZOBACZ DOM Z GÓRY', tlo: 0 }]),
    powitanie: Object.freeze([{ t: '*WITAJ W DOMU', tlo: 0 }, { t: '{okret}', tlo: 1 }, { t: 'KANAŁ WOLNY', tlo: 0 }]),
    kolej: Object.freeze([{ t: 'SZYBKA KOLEJ ›››', tlo: 1 }, { t: 'PALMA NOVA', tlo: 0 }]),
    alarm: Object.freeze([{ t: 'ALARM', tlo: 2 }, { t: 'ZAŁOGI NA STANOWISKA', tlo: 2 }]),
    zwyciestwo: Object.freeze([{ t: '*DZIŚ NASZE ZWYCIĘSTWO', tlo: 0 }, { t: 'RING DZIĘKUJE ZAŁOGOM', tlo: 1 }])
  }),
  mars_yards: Object.freeze({
    dom: Object.freeze([{ t: '*MARS NIE KLĘKA', tlo: 0 }, { t: 'KUJ · WALCZ · TRWAJ', tlo: 1 }]),
    praca: Object.freeze([{ t: '*STAL NIE CZEKA', tlo: 0 }, { t: 'NORMA TO POCZĄTEK', tlo: 1 }]),
    niebo: Object.freeze([{ t: '*CZERWONE NIEBO, WOLNI LUDZIE', tlo: 0 }]),
    flota: Object.freeze([{ t: '*PANCERZ MA TWOJE IMIĘ', tlo: 0 }]),
    podroz: Object.freeze([{ t: '*WRACAJ Z TARCZĄ', tlo: 1 }]),
    powitanie: Object.freeze([{ t: '*MARS CIĘ WIDZI', tlo: 0 }, { t: '{okret}', tlo: 1 }]),
    kolej: Object.freeze([{ t: 'SZYBKA KOLEJ ›››', tlo: 1 }, { t: 'PALMA NOVA', tlo: 0 }]),
    alarm: Object.freeze([{ t: 'DO BRONI', tlo: 2 }, { t: 'KAŻDA RĘKA NA POKŁAD', tlo: 2 }]),
    zwyciestwo: Object.freeze([{ t: '*STAL ZWYCIĘŻYŁA', tlo: 0 }])
  })
});
export const RZEDY_TASMY = Object.freeze(['dom', 'praca', 'niebo', 'flota', 'podroz', 'powitanie', 'alarm', 'zwyciestwo', 'kolej']);
