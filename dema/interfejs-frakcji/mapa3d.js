// MAPA UKŁADU 3D — rachunek wspólny dla trzech propozycji (bez rysunku). Miejsca ciał są prawdziwe, z układu gry; odległość od Słońca jest
// ściśnięta potęgą, bo Neptun leży 15 razy dalej niż Merkury i planety wewnętrzne zlałyby się w jedną kropkę.
const WYKL = .52, NAJ = 3.05e9;
/** Układ gry [j.] → mapa (Słońce w zerze, Neptun ≈ 1; y w górę mapy). */
export function naMape(x, y, z = 0) { const r = Math.hypot(x, y) || 1, k = Math.pow(r / NAJ, WYKL) / r; return [x * k, -y * k, z * k]; }

export class Mapa3D {
  constructor() { this.az = -.5; this.kat = .62; this.zoom = 1; this.cel = [0, 0, 0]; this._cel = [0, 0, 0]; this._zoom = 1; this._az = this.az; this._kat = this.kat; this.W = this.H = 1; this.sx = this.sy = 0; this.ruch = 0; }
  /** Pole mapy na ekranie [px]: środek (sx, sy), rozmiar W × H. */
  pole(W, H, sx = W / 2, sy = H / 2) { this.W = W; this.H = H; this.sx = sx; this.sy = sy; }
  obroc(dx, dy) { this._az -= dx * .005; this._kat = Math.max(.12, Math.min(1.5, this._kat + dy * .004)); this.ruch = 0; }
  kolko(d) { this._zoom = Math.max(.7, Math.min(14, this._zoom * Math.exp(-d * .0014))); }
  /** Płynnie na punkt mapy [x, y, z], z przybliżeniem. */
  lec(p, zoom = this._zoom) { this._cel = [...p]; this._zoom = zoom; }
  krok(dt) {
    const e = 1 - Math.exp(-dt * 6); this.ruch += dt;
    if (this.ruch > 12) this._az += dt * .012;                 // po chwili bez ręki mapa powoli się obraca: widać, że jest przestrzenna
    this.az += (this._az - this.az) * e; this.kat += (this._kat - this.kat) * e; this.zoom += (this._zoom - this.zoom) * e;
    for (let i = 0; i < 3; i++) this.cel[i] += (this._cel[i] - this.cel[i]) * e;
    const o = 3.4, f = this.H * .92 * this.zoom * o / 2;
    this._k = { ca: Math.cos(this.az), sa: Math.sin(this.az), ck: Math.cos(this.kat), sk: Math.sin(this.kat), o, f };
  }
  /** Punkt mapy → { x, y [px], g — odległość od oka, s — skala perspektywy (1 w środku), przed }. */
  rzut([x, y, z]) {
    const k = this._k, X = x - this.cel[0], Y = y - this.cel[1], Z = z - this.cel[2], a = X * k.ca - Y * k.sa, b = X * k.sa + Y * k.ca;
    const g = k.o + b * k.ck - Z * k.sk, v = b * k.sk + Z * k.ck;
    return { x: this.sx + a * k.f / Math.max(.05, g), y: this.sy - v * k.f / Math.max(.05, g), g, s: k.o / Math.max(.05, g), przed: g > .05 };
  }
  /** Okrąg orbity wokół (cx, cy, cz) o promieniu r → [[x, y, g]…] na ekranie. */
  okrag(r, [cx, cy, cz] = [0, 0, 0], n = 160) { const w = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, p = this.rzut([cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz]); w.push([p.x, p.y, p.g]); } return w; }
  /** Najbliższe z punktów [{ id, p: [x, y, z] }] pod kursorem, do `r` px. → id | null */
  trafienie(lista, mx, my, r = 26) { let naj = null, d = r; for (const q of lista) { const e = this.rzut(q.p), k = Math.hypot(e.x - mx, e.y - my); if (e.przed && k < d) { d = k; naj = q.id; } } return naj; }
}
