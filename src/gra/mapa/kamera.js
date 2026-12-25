// ============================================================
// NOWA GRA — KAMERA MAPY UKŁADU (moduł czysty: bez three, DOM i okna). Jednostki i osie: `dane.js`.
//
// Kamera patrzy na punkt `cel` z odległości `odl` pod kątem `az` (dookoła) i `el` (nad płaszczyzną gry). OKO STOI W ZERZE OBRAZU, a ciała
// jeżdżą wokół niego: różnice liczą się w double, więc da się płynnie zejść od całego układu do ringu nad Ziemią.
// LOT (`lec`) po drodze oddala się tak, żeby było widać całą trasę, i przesuwa się z prędkością zależną od oddalenia: widać, jak daleko jest
// do celu. Poza docelowa może się ruszać (okręt w podróży) — lot kończy się tam, gdzie ona jest teraz.
// Rzut `rzut` daje te same piksele co kamera sceny (`scena.js`), więc podpisy na kanwie 2D leżą dokładnie na ciałach.
// ============================================================
const RAD = Math.PI / 180, OBROT = 2 * Math.PI, N = 96;
/** Pionowy kąt widzenia [°] i środek kadru [ułamek okna]: karta celu stoi po prawej, linijka na dole. */
export const POLE_WIDZENIA = 34;
export const SRODEK_KADRU = Object.freeze({ x: 0.47, y: 0.46 });
export const TANGENS = Math.tan(POLE_WIDZENIA * RAD / 2);

export const zawin = (a) => a - Math.round(a / OBROT) * OBROT;
const granice = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Oddalenie w części `k` drogi: od e^a do e^b, w środku e^m (krzywa w logarytmie). */
const oddalenie = (k, a, m, b) => Math.exp((1 - k) * (1 - k) * a + 2 * k * (1 - k) * m + k * k * b);

/**
 * PRZEBIEG LOTU na odległość `L`, z oddalenia `od` do `dokad`: `srodek` krzywej oddalenia i tabela, jaka część drogi jest za kamerą. Obraz przesuwa
 * się dzięki niej po ekranie równo, choć w środku drogi widać dużo więcej niż na końcach.
 */
export function przebieg(L, od, dokad) {
  const a = Math.log(od), b = Math.log(dokad), calosc = Math.log(Math.max(1e-9, L * 0.85)), m = calosc > (a + b) / 2 ? 2 * calosc - (a + b) / 2 : (a + b) / 2, droga = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) droga[i] = droga[i - 1] + oddalenie((i - 0.5) / N, a, m, b);
  for (let i = 1; i <= N; i++) droga[i] /= droga[N];
  return { a, m, b, droga };
}
/** Część drogi (0…1) w części `k` przebiegu i odwrotnie. */
export function drogaPrzebiegu(p, k) { const x = granice(k, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return p.droga[i] + (p.droga[i + 1] - p.droga[i]) * (x - i); }
export function miejscePrzebiegu(p, u) {
  let i = 0, j = N; while (j - i > 1) { const s = (i + j) >> 1; if (p.droga[s] <= u) i = s; else j = s; }
  return granice((i + (u - p.droga[i]) / (p.droga[i + 1] - p.droga[i])) / N, 0, 1);
}
export const oddaleniePrzebiegu = (p, k) => oddalenie(k, p.a, p.m, p.b);

/** Osie kadru: kierunek patrzenia, w prawo i w górę ekranu. */
function osie(az, el, v, pr, gora) {
  const c = Math.cos(el); v[0] = Math.cos(az) * c; v[1] = Math.sin(az) * c; v[2] = -Math.sin(el); pr[0] = Math.sin(az); pr[1] = -Math.cos(az); pr[2] = 0;
  gora[0] = v[2] * pr[1]; gora[1] = -v[2] * pr[0]; gora[2] = v[1] * pr[0] - v[0] * pr[1];
}
const _v = [0, 0, 0], _pr = [0, 0, 0], _gora = [0, 0, 0];

export class KameraMapy {
  constructor() {
    this.cel = [0, 0, 0]; this.odl = 2e4; this.az = 0; this.el = 0.2; this.lot = null; this._odl = 0; this.dal = 2e4;
    this.oko = [0, 0, 0]; this.v = [1, 0, 0]; this.pr = [0, -1, 0]; this.gora = [0, 0, 1]; this.W = 1; this.H = 1; this.f = 1;
  }
  okno(W, H) { this.W = W; this.H = H; this.f = H / (2 * TANGENS); }

  // ---- ręka gracza: przerywa lot kamery
  obroc(dx, dy) { this.lot = null; this.az -= dx * 0.0045; this.el = granice(this.el + dy * 0.004, -1.2, 1.5); }
  /** Kółko: oddalenie płynnie, w granicach [min, maks]. */
  kolko(d, min, maks) { this.lot = null; this._odl = granice((this._odl || this.odl) * Math.exp(d * 0.0013), min, maks); }

  // ---- kadry: poza { cel, odl, az, el }
  ustaw(p) { for (let i = 0; i < 3; i++) this.cel[i] = p.cel[i]; this.odl = p.odl; this.az = p.az; this.el = p.el; this.lot = null; this._odl = 0; }
  /** Czas przelotu do pozy [s]: dłuższy, gdy dalej. */
  czasLotu(p) { const x = p.cel[0] - this.cel[0], y = p.cel[1] - this.cel[1], d = Math.max(this.odl, p.odl); return Math.min(3.4, 1.1 + 0.55 * Math.log10(1 + 3 * Math.sqrt(x * x + y * y) / d) + 0.12 * Math.abs(Math.log(this.odl / p.odl))); }
  lec(p, czas = this.czasLotu(p)) {
    const A = this.cel.slice(), x = p.cel[0] - A[0], y = p.cel[1] - A[1], z = p.cel[2] - A[2];
    this._odl = 0; this.lot = { p, A, az: this.az, el: this.el, t: 0, czas, P: przebieg(Math.sqrt(x * x + y * y + z * z), this.odl, p.odl) };
  }

  /** `cialo` { p, R } — kula przy środku kadru (`przyCiele`): oko, które wpadłoby do środka, staje za nią. `dal` — skąd naprawdę patrzy. */
  krok(dt, cialo = null) {
    const l = this.lot;
    if (l) {
      l.t = Math.min(1, l.t + dt / l.czas); const x = l.t, k = x < 0.5 ? 4 * x * x * x : 1 - (2 - 2 * x) ** 3 / 2, s = drogaPrzebiegu(l.P, k), e = k * k * (3 - 2 * k), p = l.p;
      for (let i = 0; i < 3; i++) this.cel[i] = l.A[i] + (p.cel[i] - l.A[i]) * s;
      this.odl = oddalenie(k, l.P.a, l.P.m, Math.log(p.odl)); this.az = l.az + zawin(p.az - l.az) * e; this.el = l.el + (p.el - l.el) * e;
      if (x >= 1) this.lot = null;
    } else if (this._odl) { this.odl *= Math.exp(Math.log(this._odl / this.odl) * (1 - Math.exp(-dt * 9))); if (Math.abs(this._odl / this.odl - 1) < 1e-4) this._odl = 0; }
    const v = this.v; osie(this.az, this.el, v, this.pr, this.gora); this.dal = this.odl;
    if (cialo) {
      const p = cialo.p, R = cialo.R, x = this.cel[0] - p[0], y = this.cel[1] - p[1], z = this.cel[2] - p[2], d2 = x * x + y * y + z * z, r = R * (1.02 + 0.53 * granice(2.1 - 2 * Math.sqrt(d2) / R, 0, 1)), b = x * v[0] + y * v[1] + z * v[2], w = b * b - d2 + r * r;
      if (w > 0 && this.odl > b - Math.sqrt(w)) this.dal = Math.max(this.odl, b + Math.sqrt(w));
    }
    for (let i = 0; i < 3; i++) this.oko[i] = this.cel[i] - v[i] * this.dal;
  }

  /** Miejsce na mapie → `out` { x, y [px], d — odległość wzdłuż osi widoku [km], przed, wx, wy, wz — od oka }. */
  rzut(X, Y, Z, out) { return this._rzut(X - this.oko[0], Y - this.oko[1], Z - this.oko[2], this.v, this.pr, this.gora, out); }
  /** To samo dla kadru, w którym kamery jeszcze nie ma. */
  rzutZ(q, cel, odl, az, el, out) { osie(az, el, _v, _pr, _gora); return this._rzut(q[0] - cel[0] + _v[0] * odl, q[1] - cel[1] + _v[1] * odl, q[2] - cel[2] + _v[2] * odl, _v, _pr, _gora, out); }
  _rzut(x, y, z, v, pr, gora, out) {
    const d = x * v[0] + y * v[1] + z * v[2], p = x * pr[0] + y * pr[1], g = x * gora[0] + y * gora[1] + z * gora[2];
    out.x = SRODEK_KADRU.x * this.W + p / d * this.f; out.y = SRODEK_KADRU.y * this.H - g / d * this.f; out.d = d; out.przed = d > 0; out.wx = x; out.wy = y; out.wz = z; return out;
  }
}
export const nowyRzut = () => ({ x: 0, y: 0, d: 0, przed: false, wx: 0, wy: 0, wz: 0 });
