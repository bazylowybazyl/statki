// Tylko układ dużych planet. Do planu i workera trafiają metry, panel pokazuje km.
const wybor = (id, nazwa, opis, domyslna, opcje) => ({
  id, nazwa: 'Ring: ' + nazwa, krotko: nazwa, opis, domyslna, tryb: 'przeladuj',
  opcje: opcje.map(([wartosc, etykieta]) => ({ wartosc, etykieta }))
});

export function wybierzRing(R) {
  const ksztalt = R.dodaj(wybor('ringKsztalt', 'próba kształtu',
    'Płaski zachowuje kanał i doki. Oba pionowe mają ląd z miasteczkami. Przez nowy ląd można przelecieć.',
    'dzisiejszy', [['dzisiejszy', 'dzisiejszy'], ['plaski', 'płaski'],
      ['ziemia', 'wierzchem do Ziemi'], ['kosmos', 'miastem w stronę kosmosu']]));
  const km = R.dodaj(wybor('ringSzerokosc', 'szerokość', 'Całkowita szerokość ringu w próbie. Dzisiejszy ring zachowuje swoje wymiary.',
    150, [[80, '80 km'], [150, '150 km'], [220, '220 km']]));
  if (ksztalt === 'dzisiejszy') return null;
  const proba = { ksztalt, szerokosc: km * 1000 };
  if (ksztalt === 'plaski') {
    proba.przylot = R.dodaj(wybor('ringPrzylot', 'przylot',
      'Wybierz koniec podróży do Terra Novy. Z góry widać całą szerokość. Home prowadzi do bramy G0001.',
      'gora', [['gora', 'z góry'], ['brama', 'do bramy']]));
  } else {
    proba.start = R.dodaj(wybor('ringStart', 'miejsce startu',
      (ksztalt === 'kosmos' ? 'Start po zewnętrznej stronie obręczy.' : 'Start po wewnętrznej stronie obręczy.') +
      ' F9 powtarza start. Tu nie ma doków, ruchu ani zderzeń z ringiem.',
      'slonce', [['slonce', 'w słońcu'], ['noc', 'w nocy']]));
  }
  return proba;
}

export function ustawProbeRingu(p, proba, seed) {
  if (!proba) return;
  const o = p.ringTN.plan.orbita;
  o.proba = p.ringTN.proba = p.ladowanie.probaRingu = { ...proba, r: o.r, seed };
}

export function podejsciaProby(ring, lista) {
  if (ring?.proba?.ksztalt !== 'plaski') return lista;
  const ukryte = ['KORONA', 'BULWAR', 'LOGGIA', 'CENTRUM'];
  return {
    ...lista, domyslna: 'PRZYLOT', poleZapisu: 'podejscieC.plaski',
    opis: 'Przylot pokazuje wybrany widok Terra Novy. Pozostałe miejsca przenoszą od razu do portu lub miasta. F9 powtarza wybór.',
    opcje: [{ wartosc: 'PRZYLOT', etykieta: 'Przylot do Terra Novy' },
      ...lista.opcje.filter(o => !ukryte.includes(o.wartosc))]
  };
}
