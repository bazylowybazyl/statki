// LAS, KTÓRY STOI W MIEJSCU. Zwykłe okno płatów (`oknoPlatow.js`) jedzie za okiem, więc kamera budowania, która jednym ruchem przelatuje
// kilometry, za każdym razem zastaje pusty grunt. Tutaj okno jest większe od zasięgu rysunku i przypięte do miasta: dopóki oko mieści się
// w zapasie, ruch kamery niczego nie sieje. Dalej okno przesuwa się tylko o tyle, ile brakuje.
//
// Siew idzie w kolejności patrzenia: najpierw płaty w kadrze, od najbliższego. `najblizszyBrak` mówi, jak daleko od oka sięga las bez dziur,
// i na tej odległości drzewa przechodzą w obrazki, a obrazki w korony liczone w pikselu gruntu. Pustego miejsca nie ma więc nigdy.
// Czysta logika, bez karty i bez zegara: czas podaje wołający.
import { TAU } from './pole.js';

/** `okno` z `oknoPlatow`; `zasieg` [m] — jak daleko od oka płaty są rysowane. Reszta boku okna to zapas na ruch kamery. */
export function oknoNaStale(p, okno, { bok, bokOkna, zasieg }) {
  const pol = (bokOkna - 1) / 2, luz = Math.max(0, (pol - 1) * bok - zasieg), promien2 = (pol + 0.4) ** 2;
  const srodek = { lon: NaN, lat: 0, j: NaN, i: NaN }, kotwica = { lon: NaN, lat: 0 };
  const brak = [], pula = [];
  const stan = { najblizszyBrak: Infinity, brakow: 0, wKadrze: 0, luz };

  /** Płaty wokół środka, których jeszcze nie ma. */
  function plan() {
    while (brak.length) pula.push(brak.pop());
    const py = (srodek.lat / Math.PI + 0.5) * okno.pasy, cosLat = Math.cos(srodek.lat);
    for (let y = -pol; y <= pol; y++) {
      const j = Math.floor(py) + y;
      if (j < 0 || j >= okno.pasy) continue;
      const kolumny = okno.kolumnyPasa(j), px = srodek.lon / TAU * kolumny, szer = TAU * p.R * cosLat / kolumny;
      if (kolumny <= bokOkna) continue;
      for (let x = -pol; x <= pol; x++) {
        const indeks = Math.floor(px) + x, dx = indeks + 0.5 - px, dy = j + 0.5 - py;
        if (dx * dx + dy * dy > promien2) continue;
        const nr = (j % bokOkna) * bokOkna + ((indeks % bokOkna) + bokOkna) % bokOkna, i = ((indeks % kolumny) + kolumny) % kolumny, q = okno.stan[nr];
        if (q.i === i && q.j === j) continue;
        const b = pula.pop() ?? {};
        b.nr = nr; b.i = i; b.j = j; b.kolumny = kolumny; b.indeks = indeks; b.e = dx * szer; b.n = dy * bok; b.d = 0; b.widac = false;
        brak.push(b);
      }
    }
  }

  /** Miejsce, wokół którego las stoi. Wołać co klatkę: to samo miejsce niczego nie zmienia. */
  function zakotwicz(lon, lat) { kotwica.lon = lon; kotwica.lat = lat; }

  /**
   * Co klatkę, przed `siej`: gdzie jest oko. `h` — wysokość nad gruntem [m], `kadr(e, n, r)` — czy kula o promieniu r, stojąca e metrów na
   * wschód i n na północ od oka, jest w kadrze.
   */
  function patrz(lon, lat, h, kadr) {
    if (Number.isNaN(kotwica.lon)) zakotwicz(lon, lat);
    const cosLat = Math.cos(kotwica.lat), obrot = ((lon - kotwica.lon) % TAU + 1.5 * TAU) % TAU - TAU / 2;
    const e = obrot * p.R * cosLat, n = (lat - kotwica.lat) * p.R, d = Math.sqrt(e * e + n * n), poza = d > luz ? 1 - luz / d : 0;
    const lonC = kotwica.lon + obrot * poza, latC = kotwica.lat + (lat - kotwica.lat) * poza;
    const j = Math.floor((latC / Math.PI + 0.5) * okno.pasy), i = Math.floor(lonC / TAU * okno.kolumnyPasa(Math.max(0, Math.min(okno.pasy - 1, j))));
    if (i !== srodek.i || j !== srodek.j) { srodek.i = i; srodek.j = j; srodek.lon = lonC; srodek.lat = latC; plan(); }
    // Położenie środka okna względem oka.
    const se = (srodek.lon - kotwica.lon - obrot) * p.R * cosLat, sn = (srodek.lat - lat) * p.R, r = bok * 0.71;
    for (const b of brak) {
      const x = b.e + se, y = b.n + sn, blisko = Math.max(0, Math.sqrt(x * x + y * y) - r);
      b.d = Math.sqrt(blisko * blisko + h * h);
      b.widac = b.d < zasieg && kadr(x, y, r);
    }
    podlicz();
  }
  function podlicz() {
    stan.brakow = brak.length; stan.wKadrze = 0; stan.najblizszyBrak = Infinity;
    for (const b of brak) if (b.widac) { stan.wKadrze++; stan.najblizszyBrak = Math.min(stan.najblizszyBrak, b.d); }
  }

  /** Sieje, dopóki `wolno()`. `tylkoKadr` — same płaty, których brak widać. Zwraca, czy ma jeszcze co robić. */
  function siej(wolno, tylkoKadr) {
    while (tylkoKadr ? stan.wKadrze : brak.length) {
      let k = -1;
      // Zaczęty płat ma pierwszeństwo, żeby jego praca nie przepadła.
      for (let q = 0; q < brak.length; q++) {
        const b = brak[q];
        if (okno.zaczety(b.nr, b.i, b.j)) { k = q; break; }
        if (k < 0 || Number(b.widac) - Number(brak[k].widac) > 0 || (b.widac === brak[k].widac && b.d < brak[k].d)) k = q;
      }
      const b = brak[k];
      for (;;) {
        if (!wolno()) return true;
        if (okno.krok(b.nr, b.i, b.j, b.kolumny)) break;
      }
      pula.push(b);
      brak[k] = brak[brak.length - 1]; brak.length--;
      podlicz();
    }
    return false;
  }
  return { zakotwicz, patrz, siej, stan, luz, kotwica };
}

/**
 * Do jakiej odległości [m] rysować las, gdy `brak` to najbliższy niezasiany płat w kadrze. W dół od razu, bo za tą granicą nic nie stoi,
 * w górę w ciągu `czas` sekund, żeby nowe drzewa wchodziły przenikaniem.
 */
export const zasiegBezDziur = (teraz, brak, pelny, dt, czas = 0.4) => Math.min(brak, pelny, teraz + pelny * dt / czas);
