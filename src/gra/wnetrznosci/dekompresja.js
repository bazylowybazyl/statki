// ============================================================
// NOWA GRA — DEKOMPRESJA (strona, reguła `zniszczenia-kadluba`, „Dekompresja”): okręt z przedziałami (jacht „Stella Nova”)
// traci powietrze przez stłuczone szyby i oderwane blachy. Rdzeń daje zdarzenie OTWOR (miejsce, normalna, ciśnienie, numer
// pomieszczenia) i ciśnienia w biegu; tu powstaje obraz: mgła, lód i drobiazgi z tego rodzaju wnętrza (`src/3d/dekompresja/`).
// Otwór jedzie z kadłubem (poza obiektu płyt × rama obrazu okrętu), a to, co z niego wyleciało, leci dalej samo z pędem okrętu.
// Losowość `fxRandom`, czas — obraz fizyki (pauza stoi). Wyniku gry nie zmienia.
// ============================================================
import { Core3D } from '../../3d/core3d.js';
import { Upust3D, RODZAJ } from '../../3d/dekompresja/upust3D.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { fxRandom } from '../../3d/fx/fxRandom.js';
import { POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { przedzialyModelu } from '../../okrety-szkielet/wnetrznosci/przedzialy.js';

/** Strojenie (hak narzędzi `dekompresja.strojenie`). */
export const DEKOMPRESJA = {
  mgla: 26, lod: 17,          // porcji na sekundę × √(pole otworu) przy pełnym ciśnieniu
  uderzenie: 3.2,             // × tyle w pierwszej ćwierci sekundy
  predkosc: [30, 78],         // [j/s] najmniejsza i dodatek przy pełnym ciśnieniu
  rozrzut: 0.36,
  krycie: 0.27,
  drobiazgi: 0.1,             // sztuk na j² otworu
  drobiazgiMaks: 26,
  budzet: 5000,               // porcji na sekundę ze wszystkich otworów razem
  wnetrze: 0.13,              // mgła w samym pomieszczeniu: porcji na objętość^(2/3)
  wnetrzeMaks: 1400           // … ze wszystkich otworów jednej klatki razem (rakieta otwiera ich setkę)
};

const MGLA = [0.86, 0.92, 1.0], LOD = [0.86, 0.95, 1.12], CIEPLE = [0.34, 0.24, 0.13];
const BIEL = [0.82, 0.81, 0.78], CZERWIEN = [0.42, 0.05, 0.035], LISC = [0.10, 0.27, 0.05], DREWNO = [0.26, 0.15, 0.07];
/** Co leży w pomieszczeniach: [szerokość, wysokość [j.], barwa, ile razy częściej]. */
const DROBIAZGI = {
  restauracja: [[0.32, 0.32, BIEL, 4], [0.16, 0.16, BIEL, 3], [0.5, 0.55, CZERWIEN, 2], [0.9, 0.9, [0.6, 0.57, 0.5], 1]],
  scena: [[0.22, 0.3, BIEL, 4], [0.5, 0.55, CZERWIEN, 2], [0.4, 0.2, [0.55, 0.36, 0.12], 1]],
  ogrod: [[0.24, 0.12, LISC, 7], [0.5, 0.2, [0.13, 0.34, 0.08], 4], [0.3, 0.3, DREWNO, 2], [0.18, 0.18, [0.7, 0.25, 0.3], 1]],
  basen: [[0.9, 0.45, BIEL, 3], [0.8, 0.4, [0.12, 0.42, 0.5], 3], [0.5, 0.4, DREWNO, 1]],
  hotel: [[0.5, 0.32, BIEL, 3], [0.3, 0.42, [0.55, 0.5, 0.42], 2], [0.4, 0.4, DREWNO, 1]],
  kabina: [[0.5, 0.32, BIEL, 3], [1.5, 0.9, [0.72, 0.7, 0.66], 1], [0.45, 0.6, [0.13, 0.17, 0.3], 1], [0.45, 0.6, [0.38, 0.12, 0.1], 1], [0.2, 0.28, BIEL, 2]],
  salon: [[0.42, 0.42, [0.1, 0.3, 0.34], 3], [0.42, 0.42, [0.5, 0.34, 0.14], 2], [0.2, 0.28, BIEL, 2], [0.5, 0.4, DREWNO, 1]],
  teatr: [[0.2, 0.28, BIEL, 4], [0.45, 0.45, CZERWIEN, 3]],
  galeria: [[0.24, 0.12, LISC, 3], [0.2, 0.28, BIEL, 2], [0.35, 0.35, DREWNO, 1], [0.16, 0.16, BIEL, 2]],
  mostek: [[0.2, 0.28, BIEL, 3], [0.4, 0.26, [0.05, 0.07, 0.1], 2]],
  lodzie: [[0.5, 0.5, [0.55, 0.2, 0.04], 3], [0.4, 0.3, BIEL, 1]]
};
for (const L of Object.values(DROBIAZGI)) { let s = 0; for (const d of L) d[4] = s += d[3]; }

const los = (a, b) => a + (b - a) * fxRandom.next();

export class Dekompresja {
  constructor(ctx) {
    this.ctx = ctx;
    this.upust = new Upust3D(ctx.okr3d.kierunekSlonca);
    ctx.okr3d.grupa.add(this.upust.siatka);
    Core3D.warmup.add({ name: 'dekompresja: powietrze', objects: () => [this.upust.siatka], phase: 'loading', variant: WARIANT_INSTANCJI });
    this.otwory = [];
    this.nowe = [];                  // otwory od ostatniej klatki: dzielą między siebie mgłę wnętrz
    /** Słuchacze otworów (ludzie na pokładach): f(okręt, otwór). */
    this.naOtwor = [];
    this.czas = null;
    this.stat = { otwory: 0, porcje: 0, czynne: 0 };
    this._p = [0, 0, 0]; this._n = [0, 0, 0]; this._q = [0, 0, 0]; this._v = [0, 0, 0];
  }

  poResecie() { this.otwory.length = this.nowe.length = 0; this.upust.wyczysc(); this.czas = null; }

  /** Zdarzenie OTWOR (rekord `Z` od `k`): stłuczona szyba albo oderwana blacha pomieszczenia. */
  otwor(ok, Z, k, t) {
    const i = Z[k + 13], o = Z[k + 14], D = przedzialyModelu(ok.d);
    if (!D || !(i >= 0) || !(o >= 0)) return;
    const w = { ok, o, i, t0: t, p: Z[k + 12], pole: D.pole[o], rodzaj: D.rodzaje[i], szyba: ok.d.M.klasa[o] === 'szyba', mgla: 0, lod: 0, rzeczy: 0,
      zostaloRzeczy: Math.min(DEKOMPRESJA.drobiazgiMaks, 2 + DEKOMPRESJA.drobiazgi * D.pole[o]) * Z[k + 12], nx: 0, ny: 0, nz: 1 };
    // normalna w ramie okrętu (kierunek zdarzenia jest w świecie)
    const R = ok.model.ramaM.R, dx = Z[k + 9], dy = Z[k + 10], dz = Z[k + 11];
    w.nx = R[0] * dx + R[3] * dy + R[6] * dz; w.ny = R[1] * dx + R[4] * dy + R[7] * dz; w.nz = R[2] * dx + R[5] * dy + R[8] * dz;
    this.otwory.push(w);
    this.stat.otwory++;
    if (w.p > 0.4) this.nowe.push(w);
    for (const f of this.naOtwor) f(ok, w);
  }

  /** Losowy punkt otworu w ramie M okrętu (kawałek szyby albo pudło blachy). */
  punktOtworu(w, out) {
    const st = w.ok.stan, K = w.szyba ? this.ctx.okr3d.zasoby.geometrie.get(w.ok.d.klucz)?.szyby?.kawalki : null;
    if (K && K.punkt(w.o, fxRandom.next(), out)) {
      const P = st.poza, b = w.o * POZA_FLOAT, x = out[0], y = out[1], z = out[2];
      out[0] = P[b] * x + P[b + 1] * y + P[b + 2] * z + P[b + 3]; out[1] = P[b + 4] * x + P[b + 5] * y + P[b + 6] * z + P[b + 7]; out[2] = P[b + 8] * x + P[b + 9] * y + P[b + 10] * z + P[b + 11];
      return out;
    }
    const A = w.ok.d.glb.trafienia.aabb, a = w.o * 6;
    for (let q = 0; q < 3; q++) out[q] = los(A[a + q], A[a + 3 + q]);
    return out;
  }

  /** Rama M → świat fizyki ramą obrazu okrętu; w `v` prędkość tego punktu kadłuba. */
  _swiat(ok, rama, p, out, v) {
    const R = rama.R, s = rama.sh || ok.model.ramaM.sh, x = p[0] + s[0], y = p[1] + s[1], z = p[2] + s[2];
    const rx = R[0] * x + R[1] * y + R[2] * z, ry = R[3] * x + R[4] * y + R[5] * z, rz = R[6] * x + R[7] * y + R[8] * z;
    out[0] = rama.pos[0] + rx; out[1] = rama.pos[1] + ry; out[2] = rama.pos[2] + rz;
    const b = ok.model.bodies[0], w = b.angVel;
    v[0] = b.vel.x + w.y * rz - w.z * ry; v[1] = b.vel.y + w.z * rx - w.x * rz; v[2] = b.vel.z + w.x * ry - w.y * rx;
    return out;
  }

  /** Nagły spadek ciśnienia skrapla parę w całym pomieszczeniu: mgła przy szybie rusza ku otworowi. */
  _mglaWnetrza(w, maks) {
    const D = przedzialyModelu(w.ok.d), t = w.t0, n = Math.min(110, maks, DEKOMPRESJA.wnetrze * Math.pow(D.V[w.i], 2 / 3)), B = D.pudla, q = w.i * 6, c = this.punktOtworu(w, [0, 0, 0]), rama = this._rama(w.ok), p = this._p;
    for (let k = 0; k < n; k++) {
      for (let a = 0; a < 3; a++) p[a] = Math.min(Math.max(c[a] + los(-13, 13), B[q + a]), B[q + 3 + a]);
      const dx = c[0] - p[0], dy = c[1] - p[1], dz = c[2] - p[2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 2, s = los(9, 30), R = rama.R;
      this._swiat(w.ok, rama, p, this._q, this._v);
      const vx = dx / l * s, vy = dy / l * s, vz = dz / l * s, r0 = los(1.1, 2.1);
      this.upust.dodaj(RODZAJ.MGLA, this._q[0], this._q[1], this._q[2], this._v[0] + R[0] * vx + R[1] * vy + R[2] * vz, this._v[1] + R[3] * vx + R[4] * vy + R[5] * vz,
        this._v[2] + R[6] * vx + R[7] * vy + R[8] * vz, t - los(0, 0.05), los(0.5, 1.1), r0, r0 * los(2, 3), 0.2 * w.p, fxRandom.next(), MGLA, CIEPLE, 30);
    }
    this.stat.porcje += n;
  }

  _rama(ok) {
    const ob = this.ctx.okr3d.obrazOkretu(ok);
    return ob && ob.okret === ok ? ob.rama : ok.model.ramaM;
  }

  /** Klatka: nowe porcje ze wszystkich czynnych otworów i zegar obrazu. t — czas obrazu fizyki. */
  klatka(t) {
    const L = this.otwory, okr = this.ctx.fiz.okrety, D = DEKOMPRESJA;
    const dt = this.czas === null ? 0 : Math.min(0.1, Math.max(0, t - this.czas));
    this.czas = t;
    let suma = 0, n = 0;
    for (let k = 0; k < L.length; k++) {
      const w = L[k];
      if (okr.indexOf(w.ok) < 0) continue;
      const c = w.ok.cisnienia;
      if (c) w.p = Math.min(w.p, c[w.i]);
      if (w.p < 0.02 && t - w.t0 > 0.2) continue;
      const u = 1 + (D.uderzenie - 1) * Math.exp(-(t - w.t0) / 0.12);
      w.tempo = Math.sqrt(w.pole) * u;
      suma += w.tempo * (D.mgla * Math.pow(w.p, 0.6) + D.lod * w.p);
      L[n++] = w;
    }
    L.length = n;
    this.stat.czynne = n;
    if (n) {
      const g = this._rama(L[0].ok).pos, nowe = this.nowe, maks = Math.max(4, D.wnetrzeMaks / Math.max(1, nowe.length));
      this.upust.ustawPoczatek(g[0], g[1], g[2], t);
      for (let k = 0; k < nowe.length; k++) if (okr.indexOf(nowe[k].ok) >= 0) this._mglaWnetrza(nowe[k], maks);
      nowe.length = 0;
      if (dt > 0) { const f = Math.min(1, D.budzet / Math.max(1, suma)); for (let k = 0; k < n; k++) this._emituj(L[k], f, dt, t); }
    }
    this.upust.klatka(t);
  }

  _emituj(w, f, dt, t) {
    const D = DEKOMPRESJA, rama = this._rama(w.ok), R = rama.R, p = w.p, sq = Math.sqrt(p);
    const woda = w.rodzaj === 'basen' ? 3 : 1, r = Math.min(1.7, Math.max(0.45, 0.115 * Math.sqrt(w.pole)));
    w.mgla += D.mgla * w.tempo * Math.pow(p, 0.6) * f * dt;
    w.lod += D.lod * w.tempo * p * woda * f * dt;
    if (p > 0.3 && w.zostaloRzeczy > 0) { const s = w.zostaloRzeczy * dt / 0.5; w.rzeczy += s; w.zostaloRzeczy -= s; }
    const start = (szybko, rozrzut) => {
      this.punktOtworu(w, this._p);
      this._swiat(w.ok, rama, this._p, this._q, this._v);
      const s = szybko * (0.55 + 0.7 * fxRandom.next()), z = rozrzut;
      const x = (w.nx + los(-z, z)) * s, y = (w.ny + los(-z, z)) * s, q = (w.nz + los(-z, z)) * s, v = this._v;
      v[0] += R[0] * x + R[1] * y + R[2] * q; v[1] += R[3] * x + R[4] * y + R[5] * q; v[2] += R[6] * x + R[7] * y + R[8] * q;
    };
    const V = D.predkosc[0] + D.predkosc[1] * sq, P = this._q, v = this._v;
    for (; w.mgla >= 1; w.mgla--) {
      start(V, D.rozrzut);
      const r0 = r * los(0.7, 1.25);
      this.upust.dodaj(RODZAJ.MGLA, P[0], P[1], P[2], v[0], v[1], v[2], t - fxRandom.next() * dt, los(0.75, 1.7), r0, r0 * los(4.5, 7.5), D.krycie * (0.35 + 0.65 * sq) * los(0.6, 1.2), fxRandom.next(),
        MGLA, CIEPLE, 3 + 0.7 * Math.sqrt(w.pole));
      this.stat.porcje++;
    }
    for (; w.lod >= 1; w.lod--) {
      start(V * 1.12, D.rozrzut * 1.15);
      this.upust.dodaj(RODZAJ.LOD, P[0], P[1], P[2], v[0], v[1], v[2], t - fxRandom.next() * dt, los(1.6, 4), los(0.04, 0.1), 1, 1, fxRandom.next(), LOD);
      this.stat.porcje++;
    }
    const spis = DROBIAZGI[w.rodzaj] || DROBIAZGI.salon, waga = spis[spis.length - 1][4];
    for (; w.rzeczy >= 1; w.rzeczy--) {
      start(V * 0.42, D.rozrzut * 1.2);
      const h = fxRandom.next() * waga, d = spis.find((q) => h <= q[4]) || spis[0], j = los(0.75, 1.2);
      this.upust.dodaj(RODZAJ.DROBIAZG, P[0], P[1], P[2], v[0], v[1], v[2], t, los(8, 14), d[0] * 0.5 * los(0.8, 1.25), d[1] * 0.5 * los(0.8, 1.25), 1, fxRandom.next(), [d[2][0] * j, d[2][1] * j, d[2][2] * j]);
    }
  }

  stats() { return { ...this.stat, czynne: this.otwory.length, wPierscieniu: this.upust.pula.uzyte }; }
}
