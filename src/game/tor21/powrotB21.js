// POWRÓT Z MIASTA B (czyste: bez three, DOM i okna): ta sama szyna w drugą stronę. Platforma rusza z wierzchołka przy Koronie, zjeżdża rampą pod dno
// kanału, jedzie tunelem pasa głównego i wypada z Klifu. Za nim MOST przenosi ją nad małymi pasami na wielki pas powrotny (`Y_POWROTU`), a od końca
// łuku obwodu jedzie dokładnie tą samą drogą co obwód (`obwod21.js`), aż przed Bramę miasta A.
//
// Droga `w` [m] rośnie od Korony w stronę jazdy: `w` = Korona − droga na ringu. Ujemna to dojazd na wierzchołek szyną, którą zjeżdżają puste platformy.
//
// MOST mieści się między Klifem a szyną obwodu. Akwedukt jest od strony planety otwarty, więc jedyne przeszkody to statki małych pasów (Y −1550 i
// −2200, wierzch do 80 m nad osią) i obwód, który przechodzi nad pasem powrotnym w przęsłach 826–831. Oba końce mostu są giętkimi iglicami:
// opuszczone leżą całe w szynach pasa głównego i powrotnego, więc droga do miasta i ruch na wielkim pasie są wolne. Środek stoi na stałe.
import { Y_POWROTU, lagodnie, lagodnie1 } from './obwod21.js';

/** Most: przęsło początku, wysokość nad osią pasów, przejścia [początek, długość] w metrach od początku, iglice (dotąd i od) i przechył [°, początek, długość]: najpierw w lewo, ku planecie, potem w prawo. */
export const MOST_POWROTU = Object.freeze({ przeslo: 856.2, wysoko: 1170, gora: Object.freeze([1500, 21000]), bok: Object.freeze([5000, 41000]), dol: Object.freeze([32000, 21000]), iglice: Object.freeze([20000, 27500]), przechyl: Object.freeze([Object.freeze([-8, 4000, 12000]), Object.freeze([16, 17000, 17000]), Object.freeze([-8, 35000, 12000])]), koniec: 53000 });
/** Tak daleko od Korony (w stronę rampy) okręt puszczony na postoju ma jeszcze nad sobą kanał [m]. */
export const KANAL_PRZY_KORONIE = 2000;
const POL = 800;      // pół rozstawu płaszczek pod platformą

/**
 * Kształt mostu między pasem głównym a powrotnym w metrach `x` od początku na pasie głównym → D: odejście od osi pasa głównego, wysokość nad osią pasów, ich pochodne po
 * drodze i przechył. `a` — podniesienie iglic. Ten sam most, odbity, sprowadza platformę na tor główny pod miastem A (`tunelA21.js`).
 */
export function ksztaltMostu(D, x, a) {
  const Q = MOST_POWROTU, tb = (x - Q.bok[0]) / Q.bok[1], tg = (x - Q.gora[0]) / Q.gora[1], td = (x - Q.dol[0]) / Q.dol[1], przed = x < (Q.iglice[0] + Q.iglice[1]) / 2;
  D.y = Y_POWROTU * lagodnie(tb); D.y1 = Y_POWROTU * lagodnie1(tb) / Q.bok[1]; D.h = Q.wysoko * (lagodnie(tg) - lagodnie(td)); D.h1 = Q.wysoko * (lagodnie1(tg) / Q.gora[1] - lagodnie1(td) / Q.dol[1]);
  D.roll = 0; for (let i = 0; i < 3; i++) { const q = Q.przechyl[i]; D.roll += q[0] * Math.PI / 180 * lagodnie((x - q[1]) / q[2]); }
  if (a < 1) { D.y = przed ? D.y * a : Y_POWROTU + (D.y - Y_POWROTU) * a; D.y1 *= a; D.h *= a; D.h1 *= a; D.roll *= a; }
}
/** Rzecz jadąca pod prąd ringu w kącie `al` na promieniu `r` i wysokości `z`: `bok` od osi (kosmos +), `nad` nad nią, w ramie położonej razem z torem. */
export function ustawPodPrad(wy, al, r, z, kurs, kat, roll, bok, nad) {
  const c = Math.cos(kurs), t = Math.sin(kurs), cp = Math.cos(kat), sp = Math.sin(kat), cr = Math.cos(roll), sr = Math.sin(roll), l = -bok * cr - nad * sr, g = -bok * sr + nad * cr;      // lewo od kierunku jazdy to strona planety
  wy.x = r * Math.cos(al) - t * l - c * sp * g; wy.y = r * Math.sin(al) + c * l - t * sp * g; wy.z = z + cp * g; wy.kurs = kurs; wy.kat = kat; wy.przechyl = roll;
  return wy;
}

/**
 * `o` — plan ringu, `sKorony` — wierzchołek, `sPasa` — droga na ringu, przy której zaczyna się wspólny odcinek z obwodem, `szyna(s)` — wysokość szyny na
 * rampie i za Koroną [m od płaszczyzny gry], `zPasow` — wysokość osi pasów.
 */
export function utworzPowrot(o, { sKorony, sPasa, szyna, zPasow }) {
  const Q = MOST_POWROTU, wMostu = sKorony - Q.przeslo * o.krok, koniec = sKorony - sPasa, R = o.r;
  const D = { y: 0, y1: 0, h: 0, h1: 0, roll: 0 };
  /**
   * Poza na drodze `w`: `bok` od osi (kosmos +), `nad` nad nią, w ramie położonej razem z torem; pola jak w `O.poza`. `a` — podniesienie iglic mostu.
   */
  function poza(w, bok, nad, wy, a = 1) {
    const s = sKorony - w, x = w - wMostu, al = o.kat - s / R; let kurs = al - 1.5 * Math.PI, kat = 0, roll = 0, z = zPasow, r = R;
    if (x <= 0) { z = szyna(s); kat = Math.atan((szyna(s - POL) - szyna(s + POL)) / (2 * POL)); }
    else { ksztaltMostu(D, x, a); r += D.y; z += D.h; const w1 = r / R, p = Math.sqrt(w1 * w1 + D.y1 * D.y1); kurs -= Math.atan2(D.y1, w1); kat = Math.atan2(D.h1, p); roll = D.roll; }
    return ustawPodPrad(wy, al, r, z, kurs, kat, roll, bok, nad);
  }
  return Object.freeze({ wMostu, wPasa: wMostu + Q.koniec, koniec, poza, naRing: (w) => sKorony - w, naMoscie: (w) => w > wMostu, iglica: (x) => x < Q.iglice[0] || x > Q.iglice[1] });
}
