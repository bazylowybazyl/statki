// Grunt miasta — BUFOR SIATEK w kawałkach: prymitywy (trójkąty, czworokąty, wachlarze, ściany) trafiają do kawałka
// miasta (kwadrat `K` m) wg środka prymitywu i warstwy ('grunt' — rzeczy na gruncie, przyjmują cień; 'estakady' —
// pomosty, filary, belki toru: rzucają cień). Pozycje względem rogu kawałka (float32 bez utraty precyzji przy
// ±20 km), normalne, atrybut `pow` (rodzaj, s, t, p) i `noc` (r, g, b, w). Czysty JS.
//
// Kolejność trójkąta poprawia się sama: ściana przednia ma patrzeć w stronę normalnej pierwszego wierzchołka (materiał
// jednostronny). Trójkąty zdegenerowane (pole < `MIN_POLE`) nie wchodzą do bufora.

const MIN_POLE = 1e-4;

class Kawalek {
  constructor(warstwa, ix, iy, K) {
    this.warstwa = warstwa; this.ix = ix; this.iy = iy;
    this.ox = ix * K; this.oy = iy * K;
    this.pos = []; this.nor = []; this.pow = []; this.noc = []; this.idx = [];
  }
  get wierzcholki() { return this.pos.length / 3; }
}

export class Bufor {
  /** `okno` { x0, y0, x1, y1 } [m] — prymitywy poza nim (wg punktu zaczęcia) idą do zlewu. */
  constructor(K = 1000, okno = null) {
    this.K = K;
    this.okno = okno;
    this.zlew = new Kawalek('zlew', 0, 0, K);
    this.kawalki = new Map();
    this.k = null;
    /** Stan pędzla: rodzaj i nocne światło nowych wierzchołków. */
    this.rodzaj = 0;
    this.noc = [0, 0, 0, 0];
    this.p = 0;
    this.trojkaty = 0;
    this.odrzucone = 0;
  }

  /** Zaczyna prymityw w warstwie; kawałek wg punktu (x, y). */
  zacznij(warstwa, x, y) {
    const o = this.okno;
    if (o && (x < o.x0 || x > o.x1 || y < o.y0 || y > o.y1)) {
      // zlew: bez kumulacji (czyszczony co prymityw)
      const z = this.zlew;
      z.pos.length = 0; z.nor.length = 0; z.pow.length = 0; z.noc.length = 0; z.idx.length = 0;
      this.k = z;
      return this;
    }
    const ix = Math.floor(x / this.K), iy = Math.floor(y / this.K);
    const key = `${warstwa}|${ix},${iy}`;
    let k = this.kawalki.get(key);
    if (!k) { k = new Kawalek(warstwa, ix, iy, this.K); this.kawalki.set(key, k); }
    this.k = k;
    return this;
  }

  pedzel(rodzaj, noc = null, p = 0) {
    this.rodzaj = rodzaj;
    if (noc) { this.noc[0] = noc[0]; this.noc[1] = noc[1]; this.noc[2] = noc[2]; this.noc[3] = noc[3]; } else this.noc[0] = this.noc[1] = this.noc[2] = this.noc[3] = 0;
    this.p = p;
    return this;
  }

  /** Wierzchołek: pozycja świata, normalna, współrzędne wzoru (s wzdłuż, t w poprzek). */
  v(x, y, z, nx, ny, nz, s = 0, t = 0) {
    const k = this.k;
    const i = k.pos.length / 3;
    k.pos.push(x - k.ox, y - k.oy, z);
    k.nor.push(nx, ny, nz);
    k.pow.push(this.rodzaj, s, t, this.p);
    k.noc.push(this.noc[0], this.noc[1], this.noc[2], this.noc[3]);
    return i;
  }

  /** Trójkąt (indeksy z `v`); kolejność wg normalnej wierzchołka `a`. */
  t(a, b, c) {
    const k = this.k, P = k.pos;
    const ax = P[3 * a], ay = P[3 * a + 1], az = P[3 * a + 2];
    const ux = P[3 * b] - ax, uy = P[3 * b + 1] - ay, uz = P[3 * b + 2] - az;
    const wx = P[3 * c] - ax, wy = P[3 * c + 1] - ay, wz = P[3 * c + 2] - az;
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    const pole2 = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (!(pole2 > 2 * MIN_POLE)) { this.odrzucone++; return; }
    const N = k.nor;
    const dot = cx * N[3 * a] + cy * N[3 * a + 1] + cz * N[3 * a + 2];
    if (dot >= 0) k.idx.push(a, b, c); else k.idx.push(a, c, b);
    if (k !== this.zlew) this.trojkaty++;
  }

  /** Czworokąt a b c d (obwód w kolejności). */
  q(a, b, c, d) { this.t(a, b, c); this.t(a, c, d); }

  /** Poziomy czworokąt o wierzchołkach [x, y] na wysokościach z (liczba albo [z0..z3]); normalna w górę. */
  quadPoziomy(pts, z, s = null, t = null) {
    const zz = (k) => (Array.isArray(z) ? z[k] : z);
    const i = pts.map((p, k) => this.v(p[0], p[1], zz(k), 0, 0, 1, s ? s[k] : 0, t ? t[k] : 0));
    this.q(i[0], i[1], i[2], i[3]);
  }

  /**
   * Ściana pionowa wzdłuż odcinka (ax, ay) → (bx, by) od z0 do z1 (na końcach może być różna: z0a, z1a / z0b, z1b);
   * normalna pozioma w stronę `strona` (+1 — w lewo od kierunku a → b).
   */
  sciana(ax, ay, bx, by, z0a, z1a, z0b, z1b, strona = 1, s0 = 0, s1 = 0) {
    const dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy);
    if (L < 1e-6) return;
    const nx = (-dy / L) * strona, ny = (dx / L) * strona;
    const a = this.v(ax, ay, z0a, nx, ny, 0, s0, z0a);
    const b = this.v(bx, by, z0b, nx, ny, 0, s1, z0b);
    const c = this.v(bx, by, z1b, nx, ny, 0, s1, z1b);
    const d = this.v(ax, ay, z1a, nx, ny, 0, s0, z1a);
    this.q(a, b, c, d);
  }

  /** Wachlarz poziomy: środek + obwód (zamknięty, gdy `zamkniety`). */
  wachlarz(cx, cy, z, obwod, zamkniety = true, uvSrodka = [0, 0], uvObwodu = null) {
    const c = this.v(cx, cy, z, 0, 0, 1, uvSrodka[0], uvSrodka[1]);
    const ids = obwod.map((p, k) => this.v(p[0], p[1], p.length > 2 ? p[2] : z, 0, 0, 1, uvObwodu ? uvObwodu[k][0] : p[0] - cx, uvObwodu ? uvObwodu[k][1] : p[1] - cy));
    const n = ids.length;
    for (let k = 0; k < (zamkniety ? n : n - 1); k++) this.t(c, ids[k], ids[(k + 1) % n]);
  }

  /** Prostopadłościan (filar, belka): środek podstawy (x, y, z0), półwymiary wzdłuż osi (ux, uy) i w poprzek, wysokość. */
  pudlo(x, y, z0, z1, ux, uy, hu, hv, bezSpodu = true) {
    const vx = -uy, vy = ux;
    const P = [
      [x - ux * hu - vx * hv, y - uy * hu - vy * hv], [x + ux * hu - vx * hv, y + uy * hu - vy * hv],
      [x + ux * hu + vx * hv, y + uy * hu + vy * hv], [x - ux * hu + vx * hv, y - uy * hu + vy * hv]
    ];
    for (let k = 0; k < 4; k++) {
      const a = P[k], b = P[(k + 1) % 4];
      this.sciana(a[0], a[1], b[0], b[1], z0, z1, z0, z1, -1, k & 1 ? hv * 2 : hu * 2, 0);
    }
    this.quadPoziomy(P, z1);
    if (!bezSpodu) {
      const i = P.map((p) => this.v(p[0], p[1], z0, 0, 0, -1));
      this.q(i[0], i[3], i[2], i[1]);
    }
  }

  /** Wynik: kawałki z tablicami typowanymi, posortowane (warstwa, ix, iy) — powtarzalne. */
  wynik() {
    const out = [];
    const klucze = [...this.kawalki.keys()].sort();
    for (const key of klucze) {
      const k = this.kawalki.get(key);
      if (!k.idx.length) continue;
      out.push({
        warstwa: k.warstwa, ix: k.ix, iy: k.iy, ox: k.ox, oy: k.oy,
        pozycje: Float32Array.from(k.pos), normalne: Float32Array.from(k.nor),
        pow: Float32Array.from(k.pow), noc: Float32Array.from(k.noc),
        indeksy: k.wierzcholki > 65535 ? Uint32Array.from(k.idx) : Uint16Array.from(k.idx)
      });
    }
    return out;
  }
}
