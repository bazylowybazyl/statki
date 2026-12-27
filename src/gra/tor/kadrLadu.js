// Kamera Struny na lądzie. Rig i wolna kamera operują w poziomie kanału. Po obliczeniu ich pozy
// obracamy cały kadr do ramy okrętu z tej klatki obrazu. Przy pionowym torze kurs może się zmienić
// o pół obrotu, lecz trzy osie macierzy z interpolacji kwaternionu są ciągłe.

/** Kierunek prowadzenia dla rigu jest styczną do obręczy. Ten sam na wejściu z portu
 * i po zatrzymaniu na torze głównym, kiedy pion przejmuje zwykły horyzont lotu. */
export function prowadzLad(K, r, x, y, strop) {
  r.kierunek = Math.atan2(y, x) - Math.PI;
  r.pochyl = r.skret = r.sciana = 0;
  r.sila = r.ciasno = 1;
  r.najblizej = K.najblizej;
  r.strop = K.strop = strop - K.nad;
  K.prowadzi = true; K.waga = 1; K.kadr.czynny = false;
  K.s = K.droga;
}

/** Współrzędne w poziomej ramie styczna, promień na zewnątrz, +Z przechodzą
 * odpowiednio w przód, lewo i górę okrętu. R jest zapisana wierszami. */
function obroc(v, a, b, R) {
  const f = b * v[0] - a * v[1], l = a * v[0] + b * v[1], g = v[2];
  v[0] = R[0] * f + R[1] * l + R[2] * g;
  v[1] = R[3] * f + R[4] * l + R[5] * g;
  v[2] = R[6] * f + R[7] * l + R[8] * g;
}

/** Oko i cel obracają się wokół okrętu razem z kadrem, także przy ruchu myszy pod Altem. */
export function kadrLadu(c, we, srodek) {
  const x = we.u.X + we.poza[0], y = we.u.Y + we.poza[1], z = we.poza[2];
  const dx = x - srodek.x, dy = y - srodek.y, r = Math.sqrt(dx*dx + dy*dy);
  const a = dx/r, b = dy/r, R = we.R, cel = c.cel;
  cel[0] -= x; cel[1] -= y; cel[2] -= z;
  obroc(cel, a, b, R); obroc(c.przod, a, b, R); obroc(c.prawo, a, b, R); obroc(c.gora, a, b, R);
  cel[0] += x; cel[1] += y; cel[2] += z;
  c.position.x = cel[0] - c.przod[0] * c.odleglosc;
  c.position.y = cel[1] - c.przod[1] * c.odleglosc;
  c.position.z = cel[2] - c.przod[2] * c.odleglosc;
  c.naObwodzie = true;
}
