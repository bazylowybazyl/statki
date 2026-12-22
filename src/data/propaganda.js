// PROPAGANDA — dane frakcji i spotów (moduł czysty: bez three, DOM i stanu gry).
//
// Nowa frakcja albo planeta = wpis w FRAKCJE_PROPAGANDY i kilka SPOTÓW; układy plansz (src/3d/propaganda/uklady.js), krój liter
// i nośniki są wspólne. Barwy w zapisie sRGB „#rrggbb”. Hasła piszemy wersalikami, bo tak wyglądają na ekranie; hasło
// ma być czytelne w dwie sekundy: do 12 znaków w wierszu.

export const FRAKCJE_PROPAGANDY = Object.freeze({
  terra_nova: Object.freeze({
    nazwa: 'Terra Nova', godlo: 'skrzydla', haslo: 'dumny', podpis: 'lekki',
    barwy: Object.freeze({ glebia: '#06101d', noc: '#12304c', papier: '#e9dfcb', papierCien: '#c9b896', tusz: '#0d2236', kosc: '#fff4e0', akcent: '#ffad3d', swiatlo: '#57d8f2', alarm: '#ff5a2b', poleAlarmu: '#ff5a2b' }),
    hologram: '#4fcdf0', hologramAkcent: '#ffbe62', panorama: 'panorama-chmury.webp', szyk: 'flota-szyk.webp',
    ramowka: Object.freeze(['straz', 'razem', 'flota', 'pamiec', 'praca', 'stella', 'dom']),
    reakcje: Object.freeze({ alarm: 'alarm', zwyciestwo: 'zwyciestwo', powitanie: 'powitanie' })
  }),
  mars_yards: Object.freeze({
    nazwa: 'Mars', godlo: 'kuznia', haslo: 'ostry', podpis: 'ostry',
    barwy: Object.freeze({ glebia: '#0c0206', noc: '#4a0714', papier: '#e3122f', papierCien: '#7d0a1c', tusz: '#100306', kosc: '#ffe9e2', akcent: '#ff2440', swiatlo: '#ff8a1f', alarm: '#ffd000', poleAlarmu: '#ff1030' }),
    hologram: '#ff3148', hologramAkcent: '#ffb02a', panorama: 'panorama-kuznie.webp', szyk: 'flota-mars.webp',
    ramowka: Object.freeze(['mars-kleka', 'mars-stal']),
    reakcje: Object.freeze({ alarm: 'mars-alarm', zwyciestwo: 'mars-kleka', powitanie: 'mars-kleka' })
  })
});

/**
 * SPOTY: { frakcja, uklad — nazwa układu, czas [s], haslo — wiersze (pierwszy większy albo mniejszy zależnie od układu), podpis,
 * film? — klucz z FILMY }. W haśle i podpisie `{okret}` zastępuje nazwa z reakcji.
 */
export const SPOTY = Object.freeze({
  straz: { frakcja: 'terra_nova', uklad: 'godlo', czas: 10, haslo: ['TERRA NOVA', 'STRZEŻE'], podpis: 'RING CZUWA, GDY ŚPISZ' },
  dom: { frakcja: 'terra_nova', uklad: 'planeta', czas: 10, haslo: ['DOM', 'NAD PLANETĄ'], podpis: 'MIEJSCE DLA KAŻDEGO Z NAS' },
  flota: { frakcja: 'terra_nova', uklad: 'film', czas: 13.2, haslo: ['WSTĄP', 'DO FLOTY'], podpis: 'TWOJA ZAŁOGA JUŻ CZEKA', film: 'flota-tn' },
  razem: { frakcja: 'terra_nova', uklad: 'widok', czas: 11, haslo: ['RAZEM PONAD', 'CHMURAMI'], podpis: 'CZYSTE NIEBO, SPOKOJNY DOM', wycinek: [.42, .20] },
  pamiec: { frakcja: 'terra_nova', uklad: 'planeta', czas: 10, haslo: ['PAMIĘTAMY', 'ZIEMIĘ'], podpis: 'STAMTĄD JESTEŚMY WSZYSCY' },
  praca: { frakcja: 'terra_nova', uklad: 'godlo', czas: 10, haslo: ['TWOJA PRACA', 'TRZYMA RING'], podpis: 'KAŻDA PARA RĄK SIĘ LICZY' },
  stella: { frakcja: 'terra_nova', uklad: 'widok', czas: 11, haslo: ['STELLA NOVA', 'ZOBACZ DOM'], podpis: 'Z GÓRY WIDAĆ WIĘCEJ · REJSY Z PORTU P04', wycinek: [.86, .20] },
  alarm: { frakcja: 'terra_nova', uklad: 'alarm', czas: 6, haslo: ['ALARM'], podpis: 'ZAŁOGI NA STANOWISKA' },
  zwyciestwo: { frakcja: 'terra_nova', uklad: 'godlo', czas: 9, haslo: ['DZIŚ NASZE', 'ZWYCIĘSTWO'], podpis: 'RING DZIĘKUJE ZAŁOGOM' },
  powitanie: { frakcja: 'terra_nova', uklad: 'godlo', czas: 8, haslo: ['WITAJ W DOMU', '{okret}'], podpis: 'KANAŁ WOLNY · DOBREGO LOTU' },
  'mars-kleka': { frakcja: 'mars_yards', uklad: 'krzyk', czas: 8, haslo: ['MARS', 'NIE KLĘKA'], podpis: 'KUJ · WALCZ · TRWAJ' },
  'mars-stal': { frakcja: 'mars_yards', uklad: 'krzyk', czas: 8, haslo: ['STAL', 'NIE CZEKA'], podpis: 'NORMA TO DOPIERO POCZĄTEK' },
  'mars-alarm': { frakcja: 'mars_yards', uklad: 'alarm', czas: 6, haslo: ['DO BRONI'], podpis: 'KAŻDA RĘKA NA POKŁAD' }
});

/** FILMY: jeden plik na film (VP9 WebM, 1280 × 720, 24 kl./s, bez dźwięku i bez napisów) — ten sam w Chrome i w Electronie. */
export const FILMY = Object.freeze({
  'flota-tn': Object.freeze({ plik: 'assets/propaganda/flota-tn.webm', czas: 9 })
});

/** HOLOGRAMY: model z wypieku (scripts/blender/propaganda/hologram.py i hologramy_tn.py), napis na obręczy projektora, `przodem` — postać: zamiast
 * krążyć, kołysze się twarzą ku przodowi projektora. */
export const HOLOGRAMY = Object.freeze({
  flagowiec: Object.freeze({ frakcja: 'terra_nova', model: 'Flagowiec', dlugosc: 1100, napis: 'OKRĘT FLAGOWY TERRA NOVY · DUMA FLOTY · ' }),
  strazniczka: Object.freeze({ frakcja: 'terra_nova', model: 'Strazniczka', przodem: true, napis: 'STRAŻ RINGU · CZUWAMY, GDY ŚPISZ · ' }),
  planeta: Object.freeze({ frakcja: 'terra_nova', model: 'Planeta', napis: 'DOM NAD PLANETĄ · PAMIĘTAMY ZIEMIĘ · ' }),
  godlo: Object.freeze({ frakcja: 'terra_nova', model: 'Godlo', napis: 'TERRA NOVA · RAZEM PONAD CHMURAMI · ' })
});

/** Znaki, które krój musi mieć w atlasie: z haseł i podpisów, a dla nazw okrętów cały alfabet. */
export function znakiPropagandy(spoty = SPOTY, frakcje = FRAKCJE_PROPAGANDY, hologramy = HOLOGRAMY) {
  const z = { dumny: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-', lekki: 'TERRANOVMS·0123456789/', ostry: '' };
  for (const s of Object.values(spoty)) {
    const f = frakcje[s.frakcja];
    const t = (s.haslo.join('') + (s.podpis || '')).replace('{okret}', '');          // oba kroje, bo układ może zamienić je rolami
    z[f.haslo] += t; if (f.podpis !== f.haslo) z[f.podpis] += t;
  }
  for (const h of Object.values(hologramy)) z[frakcje[h.frakcja].podpis] += h.napis;
  for (const f of Object.values(frakcje)) z[f.podpis] += f.nazwa.toLocaleUpperCase('pl');
  return Object.entries(z).filter(([, t]) => t).map(([styl, znaki]) => ({ styl, znaki }));
}
