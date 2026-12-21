// ============================================================
// RADAR 3D · B — PODPISY PRZY KONTAKTACH: namierzony, cel misji i kontakt pod kursorem dostają krótki napis (nazwa, pod nią
// liczby). Tu tylko MIEJSCE i rysunek: napis staje po tej stronie symbolu, po której mieści się w kopule i nie zasłania
// innych napisów, i trzyma się jej, dopóki może (bez przeskakiwania przy obrocie kamery). Bez ramek, z ciemnym obrysem.
// ============================================================
import { stampRadarText } from '../../radar/radarSymbols.js';

const KROJ = 'Consolas, "Courier New", monospace';
/** Szerokość znaku i wysokość wiersza w wysokościach czcionki (krój stały). */
const ZNAK = 0.555, WIERSZ = 1.08;
/** Koszt stron na start: w prawo, w lewo, pod, nad. */
const KOSZT_STRONY = [0, 0.04, 0.16, 0.22];

/** Miejsce jednego podpisu (trwałe): strona z poprzedniej klatki i stemple dwóch wierszy. */
export function utworzPodpis() {
  return { strona: -1, x: 0, y: 0, w: 0, h: 0, _a: null, _b: null, _slad: null };
}

export function utworzUkladPodpisow() {
  const Z = new Float64Array(4 * 24), waga = new Float64Array(24);
  let n = 0, K = null, font = '', fontB = '', rozmiar = 0;
  const kand = { x: 0, y: 0, ruch: 0 };

  function zajmij(x0, y0, x1, y1, w) {
    if (n >= 24) return;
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
  function nachodzi(x, y, w, h) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.min(x + w, Z[4 * i + 2]) - Math.max(x, Z[4 * i]), b = Math.min(y + h, Z[4 * i + 3]) - Math.max(y, Z[4 * i + 1]);
      if (a > 0 && b > 0) s += waga[i] * a * b;
    }
    return s / (w * h);
  }

  return {
    /** Nowa klatka: kadr i napisy kokpitu u góry jako miejsce zajęte. */
    zacznij(kadr) {
      K = kadr;
      n = 0;
      if (rozmiar !== kadr.czcionka) {
        rozmiar = kadr.czcionka;
        font = `${rozmiar}px ${KROJ}`;
        fontB = `bold ${rozmiar}px ${KROJ}`;
      }
      zajmij(kadr.kolo.x - 52 * kadr.u, 0, kadr.kolo.x + 52 * kadr.u, kadr.gora, 4);
    },
    zajmij,
    get font() { return font; },
    /**
     * Podpis `p` przy symbolu (x, y) o promieniu `r`: wiersz główny `a` (pogrubiony) i drugi `b` (może być pusty).
     * Zajmuje swoje miejsce dla następnych podpisów klatki.
     */
    podpis(ctx, p, slad, x, y, r, a, b, rgb, rgbB) {
      const w = Math.ceil(Math.max(a.length, b.length) * ZNAK * rozmiar), hw = WIERSZ * rozmiar, h = b ? 2 * hw : hw;
      const d = r + 2.5 * K.u;
      if (p._slad !== slad) { p._slad = slad; p.strona = -1; }
      let naj = Infinity, st = 0, nx = 0, ny = 0;
      for (let i = 0; i < 4; i++) {
        const q = i === 0 ? wsun(x + d, y - h / 2, w, h) : i === 1 ? wsun(x - d - w, y - h / 2, w, h)
          : i === 2 ? wsun(x - w / 2, y + d, w, h) : wsun(x - w / 2, y - d - h, w, h);
        let k = KOSZT_STRONY[i] + q.ruch / (4 * rozmiar) + 3 * nachodzi(q.x, q.y, w, h) - (i === p.strona ? 0.3 : 0);
        // wsunięty napis nie może stanąć na własnym symbolu
        const ax = Math.min(q.x + w, x + r) - Math.max(q.x, x - r), ay = Math.min(q.y + h, y + r) - Math.max(q.y, y - r);
        if (ax > 0 && ay > 0) k += 2;
        if (k < naj) { naj = k; st = i; nx = q.x; ny = q.y; }
      }
      p.strona = st;
      p.x = nx; p.y = ny; p.w = w; p.h = h;
      const wyr = st === 0 ? 'left' : st === 1 ? 'right' : 'center', tx = st === 0 ? nx : st === 1 ? nx + w : nx + w / 2;
      const ob = Math.max(3, 0.32 * rozmiar);
      p._a = stampRadarText(ctx, p._a, a, fontB, tx, ny + hw * 0.5, rgb, 1, wyr, 'middle', ob);
      if (b) p._b = stampRadarText(ctx, p._b, b, font, tx, ny + hw * 1.5, rgbB, 1, wyr, 'middle', ob);
      zajmij(nx, ny, nx + w, ny + h, 8);
    }
  };
}
