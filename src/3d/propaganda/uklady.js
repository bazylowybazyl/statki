// UKŁADY PLANSZ — spot i barwy frakcji → lista warstw dla shadera telebimu (moduł czysty). Plansza ma wysokość 1 i szerokość
// PROPORCJA, początek w lewym dolnym rogu. Warstwa = 20 liczb (5 × vec4), kolejność na liście = kolejność rysowania:
//   miejsce: środek x, y, szerokość, wysokość      wzor: dla litery pole w atlasie (u, v, szer., wys.), dla reszty wg rodzaju
//   czas: wejście, wyjście, długość wejścia, przesuw przy wejściu     barwa: r, g, b (liniowo), krycie
//   rodzaj: numer, komórka, p1, p2 (domyślnie szerokość i wysokość; tło — środek gradientu, litera — wysokość wersalika, pasy — kierunek)
import { STYLE_KROJU, ulozNapis } from './kroj.js';
import { FRAKCJE_PROPAGANDY, SPOTY, FILMY } from '../../data/propaganda.js';

export const PROPORCJA = 16 / 9, LICZB = 20, MAX_WARSTW = 128;
export const RODZAJ = Object.freeze({ tlo: 0, litera: 1, godlo: 2, kreska: 3, planeta: 4, film: 5, zaslona: 6, pasy: 7, ramka: 8, obraz: 9 });
const A = PROPORCJA, S = A / 2;

const lin = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
export function barwa(hex) { const n = parseInt(hex.slice(1), 16); return [lin((n >> 16) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)]; }

class Plansza {
  constructor(kom, miejsca) { this.kom = kom; this.m = miejsca; this.d = []; }
  dodaj(rodzaj, [x, y, w, h], wzor, [t0, t1, wej = .5, ruch = 0], b, alfa = 1, p1 = w, p2 = h) {
    if (rodzaj === 'godlo') { w *= 1.75; }                                    // skrzydła są szersze niż wysokość godła
    if (rodzaj === 'pasy') { p1 = ruch; ruch = 0; }
    this.d.push(x, y, w, h, ...wzor, t0, t1, wej, ruch, ...b, alfa, RODZAJ[rodzaj], this.kom, p1, p2);
  }
  /** Napis: `wys` — wysokość wersalika, `maks` — największa szerokość (za długi wiersz maleje), `kotwica` −1 lewa, 0 środek, 1 prawa. */
  napis(tekst, styl, x, y, wys, maks, kotwica, [t0, t1, wej = .55, ruch = .05, krok = .035], b, alfa = 1, swiatlo = 0) {
    const s = STYLE_KROJU[styl], u = ulozNapis(tekst, s, swiatlo), h = Math.min(wys, maks / u.szer), x0 = x - (kotwica + 1) / 2 * u.szer * h;
    u.znaki.forEach((z, i) => {
      const m = this.m.get(`${styl}|${z.z}`); if (!m) throw new Error(`propaganda: brak znaku „${z.z}” (${styl}) w atlasie`);
      const w = m.w * h, hh = m.h * h; this.dodaj('litera', [x0 + (z.x - m.mar) * h + w / 2, y - m.dol * h + hh / 2, w, hh], [m.u, m.v, m.uw, m.vh], [t0 + i * krok, t1, wej, ruch], b, alfa, h);
    });
    return { h, szer: u.szer * h, x0 };
  }
  kreska(x, y, w, h, t, b, alfa = 1) { this.dodaj('kreska', [x, y, w, h], [0, 0, 0, 0], t, b, alfa); }
}

/** Drobne znaki nadawcy przy brzegach — widać je dopiero z bliska i nie konkurują z hasłem. */
function stopka(P, f, b, T, kol) {
  P.dodaj('ramka', [S, .5, A - .07, .93], [.05, .0024, 0, 0], [0, T, .8, 0], kol, .5);
  P.napis(f.nazwa, f.podpis, .075, .062, .017, .5, -1, [.6, T, .4, 0, .01], kol, .7, .16);
  P.napis('R01 · 021', f.podpis, A - .075, .062, .017, .5, 1, [.6, T, .4, 0, .01], kol, .7, .16);
}

const UKLADY = {
  /** Godło na środku, potem hasło: górny wiersz lekki, dolny na całą szerokość. */
  godlo(P, s, f, b, T) {
    P.dodaj('tlo', [S, .5, A, 1], [...b.noc, .32], [-9, T + 9, .1, 0], b.glebia, 1, S, .60);
    P.dodaj('godlo', [S, .53, .92, .92], [...b.akcent, 0], [.1, 3.0, 1.3, 0], b.kosc);
    P.dodaj('godlo', [S, .785, .36, .36], [...b.akcent, 0], [2.75, T, .8, 0], b.kosc);
    P.napis(s.haslo[0], f.podpis, S, .548, .066, 1.3, 0, [2.95, T, .5, .03, .03], b.kosc, 1, .22);
    P.napis(s.haslo[1], f.haslo, S, .215, .235, 1.56, 0, [3.15, T, .55, .06, .05], b.kosc);
    P.kreska(S, .158, 1.2, .007, [3.7, T, .9], b.akcent);
    P.napis(s.podpis, f.podpis, S, .086, .040, 1.4, 0, [4.1, T, .5, .015, .012], b.akcent, 1, .1);
    stopka(P, f, b, T, b.swiatlo);
  },
  /** Jasna plansza z planetą po prawej. */
  planeta(P, s, f, b, T) {
    P.dodaj('tlo', [S, .5, A, 1], [...b.papier, 0], [-9, T + 9, .1, 0], b.papierCien, 1, .62, .62);
    P.dodaj('planeta', [A - .40, .50, 1.26, 1.26], [...b.akcent, 0], [.1, T, 1.4, .05], b.swiatlo);
    P.napis(s.haslo[0], f.haslo, .105, .490, .235, .80, -1, [.6, T, .6, .05, .09], b.tusz);
    P.napis(s.haslo[1], f.haslo, .108, .350, .080, .70, -1, [1.0, T, .5, .04, .035], b.tusz);
    P.kreska(.108 + .27, .285, .54, .009, [1.6, T, .9], b.akcent);
    P.napis(s.podpis, f.podpis, .108, .205, .036, .72, -1, [2.1, T, .5, .015, .012], b.tusz, .92, .06);
    P.dodaj('godlo', [.232, .845, .17, .17], [...b.akcent, 0], [.3, T, .9, 0], b.tusz);
    stopka(P, f, b, T, b.tusz);
  },
  /** Krajobraz z panoramy ciągów, hasło w dolnej ćwiartce. `s.wycinek` — [początek, szerokość] panoramy. */
  widok(P, s, f, b, T) {
    const [x0, w] = s.wycinek; P.dodaj('tlo', [S, .5, A, 1], [...b.noc, 0], [-9, T + 9, .1, 0], b.glebia, 1, S, .6);
    P.dodaj('obraz', [S, .5, A, 1], [0, 0, 0, 0], [0, T, 1.1, 0], b.kosc, 1, x0, w); P.dodaj('zaslona', [S, .27, A, .54], [0, 0, 0, 0], [.2, T, .8, 0], b.glebia, .80);
    P.dodaj('godlo', [.232, .860, .17, .17], [...b.akcent, 0], [.4, T, .9, 0], b.kosc);
    P.napis(s.haslo[0], f.haslo, .105, .275, .110, 1.5, -1, [.9, T, .5, .05, .035], b.kosc); P.napis(s.haslo[1], f.haslo, .105, .125, .110, 1.5, -1, [1.3, T, .5, .05, .035], b.kosc);
    P.napis(s.podpis, f.podpis, .108, .062, .032, 1.4, -1, [2.0, T, .5, .015, .012], b.akcent, 1, .1); P.dodaj('ramka', [S, .5, A - .07, .93], [.05, .0024, 0, 0], [0, T, .8, 0], b.swiatlo, .5);
  },
  /** Film z hasłem na żywo, na końcu karta z godłem. */
  film(P, s, f, b, T) {
    const c = FILMY[s.film].czas, k = c - .35;
    P.dodaj('tlo', [S, .5, A, 1], [...b.noc, .30], [-9, T + 9, .1, 0], b.glebia, 1, S, .62);
    P.dodaj('film', [S, .5, A, 1], [0, 0, 1, 1], [-9, c, .4, 0], [1, 1, 1], 1);
    P.dodaj('zaslona', [S, .21, A, .42], [0, 0, 0, 0], [-9, c, .5, 0], b.glebia, .82);
    P.dodaj('godlo', [.262, .170, .20, .20], [...b.akcent, 0], [.5, k, .8, 0], b.kosc);
    P.napis(f.nazwa, f.haslo, .455, .170, .078, 1.1, -1, [.8, k, .5, .03, .03], b.kosc);
    P.napis(s.podpis, f.podpis, .458, .100, .034, 1.2, -1, [1.3, k, .5, .015, .01], b.akcent, 1, .08);
    P.dodaj('godlo', [S, .785, .36, .36], [...b.akcent, 0], [c - .1, T, .8, 0], b.kosc);
    P.napis(s.haslo[0], f.podpis, S, .535, .072, 1.3, 0, [c + .15, T, .45, .03, .03], b.kosc, 1, .3);
    P.napis(s.haslo[1], f.haslo, S, .225, .225, 1.56, 0, [c + .3, T, .5, .06, .04], b.kosc);
    P.kreska(S, .165, 1.2, .007, [c + .8, T, .8], b.akcent);
    P.napis(s.podpis, f.podpis, S, .092, .038, 1.4, 0, [c + 1.1, T, .5, .015, .012], b.akcent, 1, .1);
    stopka(P, f, b, T, b.swiatlo);
  },
  alarm(P, s, f, b, T) {
    P.dodaj('tlo', [S, .5, A, 1], [...b.alarm.map((q) => q * .32), 0], [-9, T + 9, .1, 0], b.glebia, 1, S, .5);
    for (const y of [.93, .07]) P.dodaj('pasy', [S, y, A, .14], [...b.glebia, 0], [-9, T + 9, .1, y > .5 ? 1 : -1], b.alarm);
    P.napis(s.haslo[0], f.haslo, S, .40, .34, 1.62, 0, [0, T + 9, .25, 0, .03], b.kosc);
    P.napis(s.podpis, f.podpis, S, .225, .066, 1.55, 0, [.3, T + 9, .3, .02, .012], b.alarm, 1, .06);
  },
  /** Mars: ciężkie litery pod skosem barwy, bez oddechu. */
  krzyk(P, s, f, b, T) {
    P.dodaj('tlo', [S, .5, A, 1], [...b.noc, .55], [-9, T + 9, .1, 0], b.glebia, 1, .46, .5);
    P.dodaj('godlo', [.50, .52, .98, .98], [...b.swiatlo.map((q) => q * .5), 1], [0, T, .45, 0], b.noc.map((q) => q * 2.6), .8);
    P.napis(s.haslo[0], f.haslo, A - .07, .53, .33, 1.02, 1, [.35, T, .16, .14, .03], b.kosc);
    P.napis(s.haslo[1], f.haslo, A - .07, .285, .19, 1.02, 1, [.7, T, .16, .14, .02], b.akcent);
    P.kreska(A - .07 - .5, .235, 1.0, .016, [1.1, T, .25], b.swiatlo);
    P.napis(s.podpis, f.podpis, A - .07, .145, .056, 1.0, 1, [1.3, T, .2, .05, .01], b.kosc, 1, .1);
    P.dodaj('pasy', [S, .025, A, .05], [...b.glebia, 0], [-9, T + 9, .1, 1], b.akcent);
  }
};

/** Spot → { dane: number[], n }. `miejsca` — mapa znaków z `atlasKroju`, `okret` — nazwa do `{okret}`. */
export function ulozSpot(id, komorka, miejsca, okret = '') {
  const s = SPOTY[id], f = FRAKCJE_PROPAGANDY[s.frakcja], b = {}, P = new Plansza(komorka, miejsca);
  for (const k of Object.keys(f.barwy)) b[k] = barwa(f.barwy[k]);
  const t = (x) => x.replace('{okret}', okret || f.nazwa.toLocaleUpperCase('pl'));
  UKLADY[s.uklad](P, { ...s, haslo: s.haslo.map(t), podpis: t(s.podpis || '') }, { ...f, nazwa: f.nazwa.toLocaleUpperCase('pl') }, b, s.czas);
  const n = P.d.length / LICZB; if (n > MAX_WARSTW) throw new Error(`propaganda: spot ${id} ma ${n} warstw (najwięcej ${MAX_WARSTW})`);
  return { dane: P.d, n };
}
