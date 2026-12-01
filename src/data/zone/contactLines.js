// src/data/zone/contactLines.js
//
// KWESTIE SPOTKAŃ FLOT W STREFIE (rozmowa z flotą — src/game/zone/zoneContact.js, reguła `strefa-w-grze`, § „Spotkania
// flot”). Każda sytuacja ma kilka wariantów; wariant to 1–3 linie. Wybór wariantu deterministycznie z id floty i
// sytuacji (`pickContactLines`). Zwykły język, krótko, bez ozdobników. Wstawki w nawiasach klamrowych:
//   {nazwa} — nazwa floty, {okup} — kwota okupu [kr], {czas} — czas spokoju (np. „5 min”), {frakcja} — frakcja floty,
//   {cel} — układ celu konwoju (na poziomie wiedzy gracza), {uklad} — układ z informacji, {banda} — nazwa bandy,
//   {kierunek} — kierunek od Atlasa („na północny wschód”), {dist} — odległość [ly].

export const CONTACT_LINES = Object.freeze({
  /** Banda dopadła Atlasa (zdarzenie floty `przechwycenie`) albo gracz zagaduje bandę, która go goni — piraci stawiają warunki. */
  pirateCatch: Object.freeze([
    Object.freeze(['Tu {nazwa}. Mamy cię na celowniku.', 'Płacisz {okup} kr albo strzelamy.']),
    Object.freeze(['Atlas, zgaś nurt. To nasz rejon.', '{okup} kr i lecisz dalej. Inaczej walczymy.']),
    Object.freeze(['Duży okręt, mała eskorta. Dobrze się składa.', 'Przelej {okup} kr, to nikt nie zginie.']),
    Object.freeze(['Mówi {nazwa}. Daleko nie uciekniesz.', 'Cena przelotu: {okup} kr.'])
  ]),
  /** Gracz zagaduje bandę, która go nie goni. */
  pirateHailed: Object.freeze([
    Object.freeze(['Czego chcesz, Atlas?', 'Leć swoją drogą, póki możesz.']),
    Object.freeze(['Kanał otwarty. Mów szybko.']),
    Object.freeze(['Tu {nazwa}. Szukasz kłopotów?'])
  ]),
  /** Okup zapłacony. */
  piratePaid: Object.freeze([
    Object.freeze(['Kredyty doszły. Przez {czas} nas nie zobaczysz.']),
    Object.freeze(['Rozsądnie. Znikamy na {czas}.']),
    Object.freeze(['Interes zrobiony. {czas} spokoju, potem zobaczymy.'])
  ]),
  /** Ucieczka udana (komunikat okrętu, nie piratów). */
  pirateEscaped: Object.freeze([
    Object.freeze(['Atlas wchodzi w nurt i zrywa kontakt.', '{nazwa} zostaje w tyle.']),
    Object.freeze(['Nurt na pełnej mocy. Banda traci nas z czujników.'])
  ]),
  /** Konwój kupiecki — powitanie. */
  tradeHail: Object.freeze([
    Object.freeze(['Tu {nazwa}, kurs na {cel}.', 'W czym pomóc?']),
    Object.freeze(['Konwój {nazwa} na łączach.', 'Dobrze widzieć okręt wojenny na szlaku.']),
    Object.freeze(['{nazwa}, ładunek dla {cel}.', 'Nie zatrzymujemy się na długo.'])
  ]),
  /** Konwój: wieści — układ przy trasie. */
  tradeNewsSystem: Object.freeze([
    Object.freeze(['Mijaliśmy układ {uklad}, {kierunek} stąd.', 'Przesyłamy, co zebrały nasze czujniki.']),
    Object.freeze(['Na trasie widzieliśmy gwiazdę {uklad}, {kierunek}.', 'Dane idą do ciebie.'])
  ]),
  /** Konwój: wieści — banda w pobliżu. */
  tradeNewsPirates: Object.freeze([
    Object.freeze(['Uważaj na {banda}, {kierunek} stąd, około {dist} ly.', 'Zaznaczamy na twojej mapie.']),
    Object.freeze(['Banda {banda} krąży {kierunek}, jakieś {dist} ly.', 'Omijamy ją szerokim łukiem.'])
  ]),
  /** Konwój: nic nowego. */
  tradeNothing: Object.freeze([
    Object.freeze(['Nic nowego na trasie. Spokojnego lotu.']),
    Object.freeze(['Cisza na szlaku. Nie mamy nic dla ciebie.'])
  ]),
  /** Patrol — powitanie. */
  patrolHail: Object.freeze([
    Object.freeze(['Patrol {nazwa}. Podaj kurs i cel.']),
    Object.freeze(['Tu {nazwa}, siły {frakcja}.', 'Słuchamy.']),
    Object.freeze(['{nazwa} na łączach. Rejon pod naszą kontrolą.'])
  ]),
  /** Patrol: banda w rejonie. */
  patrolPirates: Object.freeze([
    Object.freeze(['Banda {banda} była widziana {kierunek}, około {dist} ly stąd.', 'Zaznaczamy na twojej mapie.']),
    Object.freeze(['Mamy kontakt z {banda}: {kierunek}, {dist} ly.', 'Nie wchodź im w drogę sam.'])
  ]),
  /** Patrol: kierunek do kryjówki. */
  patrolHideout: Object.freeze([
    Object.freeze(['Piraci wracają do układu {uklad}, {kierunek} stąd.', 'Tam mają kryjówkę. Zaznaczamy.']),
    Object.freeze(['Ich baza jest przy {uklad}, {kierunek}, około {dist} ly.', 'Lepiej tam nie lecieć samemu.'])
  ]),
  /** Patrol: nic. */
  patrolNothing: Object.freeze([
    Object.freeze(['W rejonie czysto. Lecisz na własne ryzyko.']),
    Object.freeze(['Nic do zgłoszenia. Bez odbioru.'])
  ]),
  /** Ta sama flota pytana drugi raz niedługo potem. */
  repeat: Object.freeze([
    Object.freeze(['Nic nowego od ostatniej rozmowy.']),
    Object.freeze(['Wszystko, co wiemy, już masz.'])
  ])
});

/** Kierunki od Atlasa (osie gry: y w dół — północ to −y), od wschodu przeciwnie do ruchu wskazówek zegara. */
export const CONTACT_DIRECTIONS = Object.freeze([
  'na wschód', 'na północny wschód', 'na północ', 'na północny zachód',
  'na zachód', 'na południowy zachód', 'na południe', 'na południowy wschód'
]);

/** Nastawienie floty do Atlasa: napis i ton (barwa w panelu). */
export const CONTACT_STANCE = Object.freeze({
  pirate: Object.freeze({ label: 'wrogie', tone: 'hot' }),
  trade: Object.freeze({ label: 'przyjazne', tone: 'good' }),
  patrol: Object.freeze({ label: 'neutralne', tone: '' })
});
