// ============================================================
// RADAR 3D · B — PODPISY PRZY KONTAKTACH: namierzony, cel misji i kontakt pod kursorem dostają krótki napis — nazwa, pod nią
// odległość, pod kursorem jeszcze Δz. Liczby w osobnych wierszach: kopuła jest mała, a zwarty blok łatwiej postawić obok
// kontaktu niż jeden długi wiersz. Napis staje po tej stronie symbolu, po której mieści się w kopule i nie zasłania innych
// napisów, znaków ani tłumu kontaktów, i trzyma się jej, dopóki może (bez przeskakiwania przy obrocie kamery). Miejsca są
// ustalone PRZED rysunkiem klatki (`uloz`), a same napisy idą na końcu (`rysuj`): opis okręgu, na którym stanąłby podpis,
// w ogóle się nie rysuje (`zaslania`). Bez ramek, z ciemnym obrysem.
// ============================================================
import { stampRadarText } from '../../radar/radarSymbols.js';

const KROJ = 'Consolas, "Courier New", monospace';
/** Szerokość znaku i wysokość wiersza w wysokościach czcionki (krój stały). */
const ZNAK = 0.555, WIERSZ = 1.08;
/** Strony symbolu: w prawo, w lewo, w prawo niżej, w lewo niżej, pod, nad — przesunięcie w szerokościach i wysokościach napisu, koszt na start. */
const STRONY = [
  { bok: 1, w: 0, h: -0.5, koszt: 0 }, { bok: -1, w: -1, h: -0.5, koszt: 0.04 },
  { bok: 1, w: 0, h: -0.1, koszt: 0.06 }, { bok: -1, w: -1, h: -0.1, koszt: 0.1 },
  { bok: 0, w: -0.5, h: 0, koszt: 0.16 }, { bok: 0, w: -0.5, h: -1, koszt: 0.22 }
];
/** Koszt jednego zasłoniętego kontaktu i ich sufit; najwięcej zajętych prostokątów w klatce. */
const KOSZT_KONTAKTU = 0.1, KOSZT_TLUMU = 1.2, MIEJSC = 48;
/** Przywiązanie do strony: stałe i dodatkowe zaraz po zmianie, gasnące w TAU_ZMIANY s (przy obrocie kamery napis nie lata tam i z powrotem). */
const PRZYWIAZANIE = 0.3, PO_ZMIANIE = 1.1, TAU_ZMIANY = 0.4;
/** Przejście napisu na nowe miejsce [s] — jedzie, a nie przeskakuje; SKOK [u] — od takiej różnicy wobec ruchu kontaktu. */
const TAU_PRZEJSCIA = 0.05, SKOK = 2.5;

/** Miejsce jednego podpisu (trwałe): strona z poprzedniej klatki, wiersze i ich stemple. */
export function utworzPodpis() {
  return { strona: -1, wiek: 0, x: 0, y: 0, ox: 0, oy: 0, sx: 0, sy: 0, w: 0, h: 0, a: '', b: '', c: '', rgb: '', rgbB: '', _a: null, _b: null, _c: null, _slad: null };
}

export function utworzUkladPodpisow() {
  const Z = new Float64Array(4 * MIEJSC), waga = new Float64Array(MIEJSC);
  let n = 0, ile = 0, dt = 0, K = null, S = null, font = '', fontB = '', rozmiar = 0;
  const kand = { x: 0, y: 0, ruch: 0 }, ulozone = [];

  function zajmij(x0, y0, x1, y1, w) {
    if (n >= MIEJSC) return;
    Z[4 * n] = x0; Z[4 * n + 1] = y0; Z[4 * n + 2] = x1; Z[4 * n + 3] = y1;
    waga[n++] = w;
  }
  /** Prostokąt (x, y, w, h) wsunięty do kopuły; `ruch` — o ile px trzeba było go przesunąć. */
  function wsun(x, y, w, h) {
    const k = K.kolo, m = 3.5 * K.u, R = k.r - m;
    let y1 = y;
    if (y1 + h > K.dol - 2 * K.u) y1 = K.dol - 2 * K.u - h;
    if (y1 < k.y - R) y1 = k.y - R;
    let pol = 0;
    for (let i = 0; i < 3; i++) {
      const dy = k.y - y1;
      pol = dy > 0 ? Math.sqrt(Math.max(0, R * R - dy * dy)) : R;
      if (2 * pol >= w) break;
      y1 += h * 0.5;
    }
    let x1 = x;
    if (x1 + w > k.x + pol) x1 = k.x + pol - w;
    if (x1 < k.x - pol) x1 = k.x - pol;
    // pas napisów kokpitu u góry
    if (y1 < K.gora && x1 < k.x + 54 * K.u && x1 + w > k.x - 54 * K.u) y1 = K.gora;
    kand.ruch = Math.abs(x1 - x) + Math.abs(y1 - y);
    kand.x = x1; kand.y = y1;
    return kand;
  }
  /** Kandydat zachodzący na ułożony już podpis najwyżej o 0,7 swojej wysokości zsuwa się tuż pod niego albo nad niego. */
  function odsun(w, h) {
    for (let i = 0; i < ile; i++) {
      const p = ulozone[i], wDol = p.y + p.h - kand.y, wGore = kand.y + h - p.y;
      if (kand.x + w <= p.x || kand.x >= p.x + p.w || wDol <= 0 || wGore <= 0) continue;
      const o = wDol < wGore ? wDol : -wGore;
      if (Math.abs(o) > 0.7 * h) continue;
      const r = kand.ruch + Math.abs(o);
      wsun(kand.x, kand.y + o, w, h);
      kand.ruch += r;
      return;
    }
  }
  function nachodzi(x, y, w, h) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.min(x + w, Z[4 * i + 2]) - Math.max(x, Z[4 * i]), b = Math.min(y + h, Z[4 * i + 3]) - Math.max(y, Z[4 * i + 1]);
      if (a > 0 && b > 0) s += waga[i] * a * b;
    }
    return s / (w * h);
  }
  /** Koszt zasłonięcia kontaktów prostokątem. */
  function tlum(x, y, w, h) {
    let ile = 0;
    for (let i = 0; i < S.n; i++) if (S.x[i] > x && S.x[i] < x + w && S.y[i] > y && S.y[i] < y + h) ile++;
    return Math.min(KOSZT_TLUMU, KOSZT_KONTAKTU * ile);
  }

  return {
    /** Nowa klatka: kadr, zestaw symboli (tłum do omijania), czas od poprzedniej [s] i napisy kokpitu u góry jako miejsce zajęte. */
    zacznij(kadr, symbole, czas) {
      dt = czas;
      K = kadr;
      S = symbole;
      n = ile = 0;
      if (rozmiar !== kadr.czcionka) {
        rozmiar = kadr.czcionka;
        font = `${rozmiar}px ${KROJ}`;
        fontB = `bold ${rozmiar}px ${KROJ}`;
      }
      zajmij(kadr.kolo.x - 52 * kadr.u, 0, kadr.kolo.x + 52 * kadr.u, kadr.gora, 4);
    },
    zajmij,
    /**
     * Miejsce podpisu `p` przy symbolu (x, y) o promieniu `r`: wiersz główny `a` (pogrubiony), drugi `b` i trzeci `c` (może
     * być pusty). Zajmuje je dla następnych podpisów klatki.
     */
    uloz(p, slad, x, y, r, a, b, c, rgb, rgbB) {
      const w = Math.ceil(Math.max(a.length, b.length, c.length) * ZNAK * rozmiar), h = (c ? 3 : 2) * WIERSZ * rozmiar;
      const d = r + 2.5 * K.u;
      if (p._slad !== slad) { p._slad = slad; p.strona = -1; }
      p.wiek += dt;
      const trzyma = PRZYWIAZANIE + PO_ZMIANIE * Math.exp(-p.wiek / TAU_ZMIANY);
      let naj = Infinity, st = 0, nx = 0, ny = 0;
      for (let i = 0; i < STRONY.length; i++) {
        const f = STRONY[i], q = wsun(x + f.bok * d + f.w * w, y + f.h * h + (f.bok ? 0 : f.h < 0 ? -d : d), w, h);
        odsun(w, h);
        let k = f.koszt + q.ruch / (4 * rozmiar) + 3 * nachodzi(q.x, q.y, w, h) + tlum(q.x, q.y, w, h) - (i === p.strona ? trzyma : 0);
        // napis wsunięty na własny symbol — tym gorszy, im więcej go zasłania
        const ax = Math.min(q.x + w, x + r) - Math.max(q.x, x - r), ay = Math.min(q.y + h, y + r) - Math.max(q.y, y - r);
        if (ax > 0 && ay > 0) k += 0.75 * ax * ay / (r * r);
        if (k < naj) { naj = k; st = i; nx = q.x; ny = q.y; }
      }
      // ten sam kontakt, nowe miejsce napisu: rusza stąd, gdzie stał
      const rx = p.x - nx + x - p.sx, ry = p.y - ny + y - p.sy;
      if (p.strona < 0) p.ox = p.oy = 0;
      else if (st !== p.strona || Math.abs(rx) + Math.abs(ry) > SKOK * K.u) { p.ox += rx; p.oy += ry; }
      if (st !== p.strona) { p.strona = st; p.wiek = 0; }
      p.sx = x; p.sy = y;
      const f = Math.exp(-dt / TAU_PRZEJSCIA);
      p.ox = Math.abs(p.ox) < 0.3 ? 0 : p.ox * f;
      p.oy = Math.abs(p.oy) < 0.3 ? 0 : p.oy * f;
      p.x = nx; p.y = ny; p.w = w; p.h = h;
      p.a = a; p.b = b; p.c = c; p.rgb = rgb; p.rgbB = rgbB;
      if (ile < ulozone.length) ulozone[ile] = p; else ulozone.push(p);
      ile++;
      zajmij(nx, ny, nx + w, ny + h, 8);
    },
    /** Czy punkt z marginesem (mx, my) leży pod którymś z ułożonych podpisów. */
    zaslania(x, y, mx, my) {
      for (let i = 0; i < ile; i++) {
        const p = ulozone[i];
        if (x + mx > p.x && x - mx < p.x + p.w && y + my > p.y && y - my < p.y + p.h) return true;
      }
      return false;
    },
    /** Ułożone podpisy na płótnie. */
    rysuj(ctx) {
      const hw = WIERSZ * rozmiar, ob = Math.max(3, 0.32 * rozmiar);
      for (let i = 0; i < ile; i++) {
        const p = ulozone[i], bok = STRONY[p.strona].bok, wyr = bok > 0 ? 'left' : bok < 0 ? 'right' : 'center';
        const tx = p.x + p.ox + (bok > 0 ? 0 : bok < 0 ? p.w : p.w / 2), y = p.y + p.oy;
        p._a = stampRadarText(ctx, p._a, p.a, fontB, tx, y + hw * 0.5, p.rgb, 1, wyr, 'middle', ob);
        p._b = stampRadarText(ctx, p._b, p.b, font, tx, y + hw * 1.5, p.rgbB, 1, wyr, 'middle', ob);
        if (p.c) p._c = stampRadarText(ctx, p._c, p.c, font, tx, y + hw * 2.5, p.rgbB, 1, wyr, 'middle', ob);
      }
    }
  };
}
