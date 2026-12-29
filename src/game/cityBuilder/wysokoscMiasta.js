// City builder — WYSOKOŚĆ MIASTA NA PRAWDZIWYM TERENIE (czysty JS: przeglądarka, Node; bez three i DOM).
//
// Teren planety jest pofalowany co kilkadziesiąt metrów, a droga i dom potrzebują gładkiego gruntu. Dlatego miasto stoi na
// WYSOKOŚCI MIASTA `h(x, y)` [m nad płaszczyzną lądowiska]: terenie rozmytym na `rozmycie` m, płaskim w kręgu cytadeli. Zależy
// tylko od planety, nie od kolejności budowy, więc drogi położone w różnym czasie spotykają się na tej samej wysokości,
// a robót ziemnych (różnicy względem prawdziwego stoku) jest zwykle do 2–4 m, na wzgórzach do 6.
//
// Pod samą drogą grunt jest jeszcze równy w poprzek: to pole `f` w `PoleZabudowy` (`terenBudowy.js`). Obraz czyta `f`.

export const WYSOKOSC = Object.freeze({
  /** Oczko siatki, na której liczy się rozmycie [m]. */
  oczko: 16,
  /** Odchylenie rozmycia [m]. */
  rozmycie: 40,
  /**
   * Płyta pod cytadelą, wyrównana przy lądowaniu: do pierwszej liczby [m] od środka poziom lądowiska, od drugiej prawdziwy teren.
   * Tę samą skarpę mają grunt w obrazie (`oddzialywanie.js`), pył i `TerenPlanety.punkt`.
   */
  plyta: Object.freeze([188, 430]),
  /** Wysokość miasta (rozmyta) dochodzi od równego kręgu do terenu z płytą na tym odcinku [m]. */
  krag: Object.freeze([205, 265]),
  /** Największe nachylenie drogi w gruncie wzdłuż osi, wg klasy (ułamek). */
  nachylenie: Object.freeze({ dojazd: 0.17, ulica: 0.15, aleja: 0.12, arteria: 0.1 }),
  /** Największe nachylenie gruntu, na którym powstaje komórka strefy (ułamek). */
  strefa: 0.26
});

/** Ile z różnicy między terenem a poziomem lądowiska zostaje w odległości `r` [m] od cytadeli: 0 na płycie, 1 od końca skarpy. */
export function udzialTerenu(r) {
  const [a, b] = WYSOKOSC.plyta, t = Math.max(0, Math.min(1, (r - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const KAFEL = 32;
const klucz = (a, b) => (a + 4096) * 8192 + b + 4096;

export class WysokoscMiasta {
  /** `naturalna(x, y)` — wysokość prawdziwego terenu, `srodek` — środek cytadeli. */
  constructor(naturalna, { x = 0, y = 0 } = {}) {
    this.naturalna = naturalna; this.x = x; this.y = y;
    this.surowe = new Map(); this.gladkie = new Map();
    const s = WYSOKOSC.rozmycie / WYSOKOSC.oczko, r = Math.ceil(2.5 * s), g = new Float64Array(2 * r + 1);
    let suma = 0;
    for (let i = -r; i <= r; i++) suma += g[i + r] = Math.exp(-(i * i) / (2 * s * s));
    for (let i = 0; i < g.length; i++) g[i] /= suma;
    this.r = r; this.g = g; this.bok = KAFEL + 2 * r;
    this.a = new Float64Array(this.bok * this.bok); this.b = new Float64Array(KAFEL * this.bok);
  }

  /**
   * Kafle wokół (x, y) na zapas, po wierszu, dopóki nie minie `ms`: nowy kafel z sąsiadami liczy się 20–150 ms i zatrzymałby klatkę
   * jazdy kamery. Kolejność od najbliższego. Zwraca true, gdy w promieniu `zasieg` [kafle] niczego nie brakuje.
   */
  dogrzej(x, y, ms = 0.8, zasieg = 12, teraz = () => performance.now()) {
    const t0 = teraz(), m = WYSOKOSC.oczko;
    do {
      let q = this.wToku;
      if (!q || this.surowe.has(q.k)) {
        const a = Math.floor(x / m / KAFEL), b = Math.floor(y / m / KAFEL);
        if (this.pelne && this.pelne[0] === a && this.pelne[1] === b) return true;
        q = null;
        for (let r = 0; r <= zasieg && !q; r++) for (let j = -r; j <= r && !q; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r) {
          const k = klucz(a + i, b + j);
          if (!this.surowe.has(k)) { q = { k, ka: a + i, kb: b + j, j: 0, t: new Float32Array(KAFEL * KAFEL) }; break; }
        }
        this.wToku = q;
        if (!q) { this.pelne = [a, b]; return true; }
      }
      const { ka, kb, t, j } = q;
      for (let i = 0; i < KAFEL; i++) t[j * KAFEL + i] = this.naturalna((ka * KAFEL + i) * m, (kb * KAFEL + j) * m);
      if (++q.j === KAFEL) { this.surowe.set(q.k, t); this.wToku = null; }
    } while (teraz() - t0 < ms);
    return false;
  }

  surowy(ka, kb) {
    const k = klucz(ka, kb);
    let t = this.surowe.get(k);
    if (t) return t;
    t = new Float32Array(KAFEL * KAFEL);
    const m = WYSOKOSC.oczko;
    for (let j = 0; j < KAFEL; j++) for (let i = 0; i < KAFEL; i++) t[j * KAFEL + i] = this.naturalna((ka * KAFEL + i) * m, (kb * KAFEL + j) * m);
    this.surowe.set(k, t);
    return t;
  }

  gladki(ka, kb) {
    const k = klucz(ka, kb);
    let t = this.gladkie.get(k);
    if (t) return t;
    const { r, g, bok, a, b } = this, i0 = ka * KAFEL - r, j0 = kb * KAFEL - r;
    for (let j = 0; j < bok; j++) {
      const wj = j0 + j, kj = Math.floor(wj / KAFEL), oj = (wj - kj * KAFEL) * KAFEL;
      for (let i = 0; i < bok;) {
        const wi = i0 + i, ki = Math.floor(wi / KAFEL), od = wi - ki * KAFEL, ile = Math.min(KAFEL - od, bok - i), s = this.surowy(ki, kj);
        for (let q = 0; q < ile; q++) a[j * bok + i + q] = s[oj + od + q];
        i += ile;
      }
    }
    for (let j = 0; j < bok; j++) for (let i = 0; i < KAFEL; i++) {
      let v = 0;
      for (let q = 0; q < g.length; q++) v += g[q] * a[j * bok + i + q];
      b[j * KAFEL + i] = v;
    }
    t = new Float32Array(KAFEL * KAFEL);
    for (let j = 0; j < KAFEL; j++) for (let i = 0; i < KAFEL; i++) {
      let v = 0;
      for (let q = 0; q < g.length; q++) v += g[q] * b[(j + q) * KAFEL + i];
      t[j * KAFEL + i] = v;
    }
    this.gladkie.set(k, t);
    return t;
  }

  wezel(i, j) {
    const ka = Math.floor(i / KAFEL), kb = Math.floor(j / KAFEL);
    return this.gladki(ka, kb)[(j - kb * KAFEL) * KAFEL + i - ka * KAFEL];
  }

  /** Wysokość miasta w punkcie [m]. Sklejana kwadratowa, więc nachylenie nie skacze między oczkami. */
  h(x, y) {
    const dx = x - this.x, dy = y - this.y, d = Math.sqrt(dx * dx + dy * dy), [k0, k1] = WYSOKOSC.krag;
    if (d <= k0) return 0;
    const u = x / WYSOKOSC.oczko, v = y / WYSOKOSC.oczko, i = Math.round(u), j = Math.round(v), p = u - i, q = v - j;
    const wx0 = 0.5 * (0.5 - p) * (0.5 - p), wx2 = 0.5 * (0.5 + p) * (0.5 + p), wx1 = 1 - wx0 - wx2;
    const wy0 = 0.5 * (0.5 - q) * (0.5 - q), wy2 = 0.5 * (0.5 + q) * (0.5 + q), wy1 = 1 - wy0 - wy2;
    let s = 0;
    for (let b = -1; b <= 1; b++) {
      const wy = b < 0 ? wy0 : b ? wy2 : wy1;
      s += wy * (wx0 * this.wezel(i - 1, j + b) + wx1 * this.wezel(i, j + b) + wx2 * this.wezel(i + 1, j + b));
    }
    if (d >= k1) return s;
    const t = (d - k0) / (k1 - k0);
    return s * t * t * (3 - 2 * t);
  }

  /** Prawdziwy teren z tej samej siatki, dwuliniowo: tani zamiennik `naturalna` dla nakładek [m]. */
  grunt(x, y) {
    const u = x / WYSOKOSC.oczko, v = y / WYSOKOSC.oczko, i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j;
    const w = (a, b) => { const ka = Math.floor(a / KAFEL), kb = Math.floor(b / KAFEL); return this.surowy(ka, kb)[(b - kb * KAFEL) * KAFEL + a - ka * KAFEL]; };
    return (w(i, j) * (1 - p) + w(i + 1, j) * p) * (1 - q) + (w(i, j + 1) * (1 - p) + w(i + 1, j + 1) * p) * q;
  }

  /** Nachylenie gruntu miasta w punkcie (ułamek). */
  nachylenie(x, y) {
    const e = 6, a = (this.h(x + e, y) - this.h(x - e, y)) / (2 * e), b = (this.h(x, y + e) - this.h(x, y - e)) / (2 * e);
    return Math.sqrt(a * a + b * b);
  }

  /** Największe nachylenie wzdłuż odcinka: { n, x, y }. */
  naOdcinku(ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy) || 1e-9, n = Math.max(1, Math.round(L / 10));
    let przed = this.h(ax, ay), wyn = { n: 0, x: ax, y: ay };
    for (let i = 1; i <= n; i++) {
      const x = ax + dx * i / n, y = ay + dy * i / n, z = this.h(x, y), s = Math.abs(z - przed) / (L / n);
      if (s > wyn.n) wyn = { n: s, x, y };
      przed = z;
    }
    return wyn;
  }
}
