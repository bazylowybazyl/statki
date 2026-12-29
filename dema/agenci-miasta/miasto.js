// dema/agenci-miasta/miasto.js
//
// MIASTA PRÓBNE dla agentów: budowane prawdziwymi poleceniami city buildera (drogi, rondo, estakada, strefy, usługi), potem prawdziwa
// gospodarka rozdziela domy i pracę. Trzy wielkości: 1, 5 i 20 tys. mieszkańców. Czysty JS (przeglądarka, worker i Node), bez Math.random.
import { utworzMiasto, wykonaj } from '../../src/game/cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../../src/game/cityBuilder/katalogBudowy.js';
import { dopasujBudowle } from '../../src/game/cityBuilder/budowleBudowy.js';

const O = 26;                                                                  // oczko siatki budowy [m]

/** Wykonuje listę poleceń; odmowa buildera kończy budowę opisem (to błąd planu, nie gry). */
function budowniczy() {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA });
  const rob = (p) => { const r = wykonaj(m, p); if (!r.ok) throw new Error(`miasto próbne: ${JSON.stringify(p)}: ${r.blad}`); return r; };
  const g = {
    m, rob,
    /** Droga prosta; współrzędne w oczkach siatki. */
    droga: (klasa, x0, y0, x1, y1, poziomy = null) => rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[x0 * O, y0 * O], [x1 * O, y1 * O]], klasa, ...(poziomy ? { poziomy } : {}) }),
    luk: (klasa, ...p) => rob({ typ: 'droga', ksztalt: 'luk', punkty: p.map(([x, y]) => [x * O, y * O]), klasa }),
    krzywa: (klasa, ...p) => rob({ typ: 'droga', ksztalt: 'krzywa', punkty: p.map(([x, y]) => [x * O, y * O]), klasa }),
    rondo: (x, y, ksztalt = 'kolo') => rob({ typ: 'rondo', x: x * O, y: y * O, ksztalt }),
    /** Strefa po stronie drogi: punkt w oczkach. */
    strefa: (typ, ...p) => { for (const [x, y] of p) { const r = wykonaj(m, { typ: 'wylej', strefa: typ, x: x * O, y: y * O }); if (!r.ok && !/mają już ten typ/.test(r.blad)) throw new Error(`miasto próbne: strefa ${typ} w ${x}, ${y}: ${r.blad}`); } },
    budowla: (rodzaj, x, y) => { const q = dopasujBudowle(m.stan, rodzaj, x * O, y * O); if (!q) throw new Error(`miasto próbne: brak miejsca na ${rodzaj} w ${x}, ${y}`); return rob({ typ: 'budowla', rodzaj, x: q.x, y: q.y, obrot: q.obrot }); }
  };
  return g;
}

/** Budowle osobne: [rodzaj, x, y] w oczkach. */
const uslugi = (g, lista) => { for (const [r, x, y] of lista) g.budowla(r, x, y); };

/** Tysiąc mieszkańców: ulica przez środek (domy i sklepy na wschodzie, fabryki na zachodzie) i północny objazd, który omija cytadelę. */
export function male() {
  const g = budowniczy();
  g.droga('ulica', 7, 0, 33, 0); g.droga('ulica', -7, 0, -33, 0);
  g.droga('ulica', 0, 7, 0, 13);
  g.droga('ulica', 33, 0, 33, 13); g.droga('ulica', -33, 0, -33, 13); g.droga('ulica', -33, 13, 33, 13);
  g.strefa('mieszkaniowa', [18, 2], [18, 11]); g.strefa('handlowa', [18, -2]); g.strefa('przemyslowa', [-18, -2], [-18, 2]);
  g.budowla('elektrownia', 4, 16);
  return g;
}

/** Pięć tysięcy: aleja ze światłami jako oś, kratka ulic, rondo na wjeździe do przemysłu i objazd. */
export function srednie() {
  const g = budowniczy();
  // wschód: aleja od bramy, dwie ulice równoległe i trzy przecznice
  g.droga('aleja', 7, 0, 60, 0);
  for (const y of [14, -14]) g.droga('ulica', 0, y, 60, y);
  g.droga('ulica', 0, 7, 0, 14); g.droga('ulica', 0, -7, 0, -14);
  for (const x of [16, 38, 60]) g.droga('ulica', x, -14, x, 14);
  // zachód: ulica do ronda, za nim przemysł; objazd północny
  g.droga('ulica', -7, 0, -52, 0); g.droga('ulica', -24, -14, -24, 14); g.rondo(-24, 0);
  g.droga('ulica', 0, 14, -24, 14); g.droga('ulica', 0, -14, -24, -14); g.droga('ulica', -24, 14, -52, 14); g.droga('ulica', -52, 14, -52, 0);
  g.strefa('mieszkaniowa', [27, 11], [49, 11], [27, 16], [49, 16], [27, -11], [27, -16]);
  g.strefa('handlowa', [27, 3], [49, -11]); g.strefa('biurowa', [49, 3]);
  g.strefa('przemyslowa', [-38, 2], [-38, 11], [-38, -2], [-12, 16]);
  g.strefa('mieszkaniowa', [-12, 11], [-12, -11]);
  uslugi(g, [['elektrownia', -14, -17], ['stacja-mediow', 11, 2.5], ['straz-pozarna', 8, 12], ['komisariat', 12, 12], ['szpital', 8, -11], ['stacja-mediow', 11, -2.5], ['baza-robotow', -17, 3], ['magazyn', -17, -3]]);
  return g;
}

/** Dwadzieścia tysięcy: arteria i kratka z obu stron cytadeli, dwa ronda, tunel i estakada w poprzek arterii, usługi. */
export function duze() {
  const g = budowniczy();
  // osie: arteria na wschód, aleja na zachód i północ–południe
  g.droga('arteria', 7, 0, 104, 0); g.droga('aleja', -7, 0, -70, 0);
  g.droga('aleja', 0, 7, 0, 29); g.droga('aleja', 0, -7, 0, -29);
  // wschód: ulice równoległe i przecznice
  for (const y of [15, 29, -15, -29]) g.droga('ulica', 0, y, 104, y);
  for (const x of [16, 38, 60, 82, 104]) g.droga('ulica', x, -29, x, 29);
  // przejazdy bez skrzyżowania: tunel pod arterią i estakada nad nią
  g.droga('ulica', 27, 15, 27, 7, [0, -1]); g.droga('ulica', 27, 7, 27, -7, [-1, -1]); g.droga('ulica', 27, -7, 27, -15, [-1, 0]);
  g.droga('ulica', 71, 15, 71, 6, [0, 1]); g.droga('ulica', 71, 6, 71, -6, [1, 1]); g.droga('ulica', 71, -6, 71, -15, [1, 0]);
  // zachód: przemysł za rondami
  for (const y of [15, 29, -15, -29]) g.droga('ulica', 0, y, -70, y);
  for (const x of [-22, -46, -70]) g.droga('ulica', x, -29, x, 29);
  g.rondo(-22, 0); g.rondo(-22, 15);
  const dom = [], w = (l, ...p) => l.push(...p);
  for (const x of [21, 32, 49, 65, 77, 93]) w(dom, [x, 12], [x, 17], [x, 26], [x, -12], [x, -17], [x, -26]);
  w(dom, [8, 17], [8, 26], [8, -17], [8, -26], [93, 31], [49, 31]);
  g.strefa('biurowa', [27, 4], [49, 4], [32, 4]); g.strefa('handlowa', [27, -4], [49, -4], [65, 4], [77, -4], [93, 4]);
  g.strefa('mieszkaniowa', ...dom);
  g.strefa('przemyslowa', [-34, 4], [-34, -4], [-58, 4], [-58, -4], [-34, 12], [-58, 12], [-34, -12], [-58, -12], [-34, 17], [-58, 17], [-34, -17], [-58, -17], [-58, 26], [-58, -26]);
  g.strefa('mieszkaniowa', [-11, 12], [-11, 17], [-11, -12], [-11, -17], [-11, 26], [-11, -26]);
  g.strefa('handlowa', [-34, 26], [-34, -26]);
  uslugi(g, [['elektrownia', 5, 9], ['elektrownia', 5, -9], ['straz-pozarna', 93, -4], ['komisariat', 97, -4], ['szpital', 88, -5], ['stacja-mediow', -10, 3], ['stacja-mediow', -10, -3], ['stacja-mediow', -12, 3], ['stacja-mediow', -12, -3]]);
  return g;
}

/**
 * Dwa mosty: domy na wschodzie, fabryki na zachodzie, a między nimi tylko dwie przeprawy. Zamknięcie jednej podwaja ruch na drugiej, więc tu
 * najlepiej widać, co robi korek.
 */
export function mosty() {
  const g = budowniczy();
  for (const y of [15, -15]) {
    g.droga('ulica', 13, y, 48, y); g.droga('ulica', -13, y, -48, y);
    g.droga('ulica', 13, y, 5, y, [0, 1]); g.droga('ulica', 5, y, -5, y, [1, 1]); g.droga('ulica', -5, y, -13, y, [1, 0]);
  }
  for (const x of [-22, 22, -48, 48]) g.droga('ulica', x, -15, x, 15);
  // cytadela daje prąd i wodę: jedna brama z każdej strony
  g.droga('ulica', 7, 0, 22, 0);
  g.strefa('mieszkaniowa', [34, 13], [34, 17], [34, -13], [34, -17]); g.strefa('handlowa', [46, 4]);
  g.strefa('przemyslowa', [-34, 13], [-34, 17], [-34, -13], [-34, -17]);
  uslugi(g, [['elektrownia', 14, 5], ['stacja-mediow', 14, -3]]);
  return g;
}
