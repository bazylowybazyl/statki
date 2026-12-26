// Przemysł Wenus. Położenia i wymiary z planu zakładów, kształt i światła liczą reguły w punkcie gruntu.
import { AMUNICJA, HUTY, ODKRYWKI, OSIEDLA, TRASY, WYRZUTNIE, ZUZEL } from '../../data/wenusPrzemysl.js';
import { SIATKI, kierunekMiejsca, lamana, polaSieci } from '../planetaReguly/siecObiektow.js';

export const R_WENUS = 6048000;
export const RODZAJ = { amunicja: 0, odkrywka: 1, krysztal: 2, zuzel: 3, huta: 4, elektronika: 5, osiedle: 6 };

// Wyrzutnia masy to tor klasy 4 po wielkim kole, od 110 km od środka fabryki.
function tor(n, azymut, km) {
  const [lon, lat] = HUTY[n], c = kierunekMiejsca(lon, lat), cl = Math.hypot(c[0], c[2]);
  const E = [c[2] / cl, 0, -c[0] / cl], N = [-c[1] * c[0] / cl, cl, -c[1] * c[2] / cl];
  const a = azymut * Math.PI / 180, v = E.map((e, i) => e * Math.cos(a) + N[i] * Math.sin(a));
  const punkty = [], ile = Math.ceil(km / 40);
  for (let i = 0; i <= ile; i++) {
    const s = (110 + km * i / ile) * 1000 / R_WENUS;
    punkty.push(c.map((x, j) => x * Math.cos(s) + v[j] * Math.sin(s)));
  }
  return [4, punkty];
}

/** Raz w workerze. Kolejność obiektów jest też kolejnością malowania. Pierwsze pole danych mieści odstęp w metrach,
 * wydłużenie elipsy albo liczbę rowów. Obrót w radianach od wschodu ku północy. */
export function polaWenus() {
  const trasy = TRASY.map(([klasa, tekst]) => [klasa, lamana(tekst)]);
  for (const w of WYRZUTNIE) trasy.push(tor(...w));
  const obiekty = [];
  function dodaj(lon, lat, r, rodzaj, zasieg, obrot, parametr = 0) {
    obiekty.push({ c: kierunekMiejsca(lon, lat), r: r * 1000, rodzaj, zasieg, obrot, dane: [parametr, 0, 0, 0] });
  }
  for (const [x, y, r, a, krok] of AMUNICJA) dodaj(x, y, r, RODZAJ.amunicja, 1.3, a, krok * 1000);
  for (const [x, y, r, krysztal, a, p] of ODKRYWKI) {
    dodaj(x, y, r, krysztal ? RODZAJ.krysztal : RODZAJ.odkrywka, krysztal ? 1.6 : 2.8, a, p);
  }
  for (const [x, y, r, a, ex] of ZUZEL) dodaj(x, y, r, RODZAJ.zuzel, 2.8, a, ex);
  for (const [x, y, el, r, a, krok] of HUTY) dodaj(x, y, r, el ? RODZAJ.elektronika : RODZAJ.huta, el ? 1.9 : 1.3, a, krok * 1000);
  for (const [x, y, r] of OSIEDLA) dodaj(x, y, r, RODZAJ.osiedle, 1.4);
  return polaSieci({ R: R_WENUS, siatki: SIATKI.wenus, trasy, obiekty, zasiegTrasy: 32000 });
}
