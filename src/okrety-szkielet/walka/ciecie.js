// CIĘCIE KADŁUBA kapsułą odcinka: superbronie Atlasa (`superbronie.js`) i superlaser Marsa (`superlaser.js`).
// Odcinek (x, y, z) → B i promień r są w ramie M ciętego okrętu.
import { POZA_FLOAT } from '../plyty/plyty.js';
import { odcinekOdcinek } from '../wnetrznosci/wnetrznosci.js';

const D = new Float64Array(2);
/** Rozrzut końców zerwanej belki [j./s]. */
const ROZPRYSK = 18;

/** Zrywa belki i niszczy płyty w kapsule (`lam` — łamanie okrętów: płyty na brzegu dostają dziury zamiast znikać w całości). out = [zerwane belki, zniszczone płyty, najbliższe trafienie 0…1 odcinka albo 2]. */
export function tnijKadlub(ok, x, y, z, B, r, czas, out, lam = null) {
  // Test całych belek chwyta też długie przęsła, których oba węzły leżą po przeciwnych stronach rzazu.
  const m = ok.model, X = ok.X, sz = ok.sz, maska = ok.maskaCiecia, r2 = r * r;
  const dx = B[0] - x, dy = B[1] - y, dz = B[2] - z, dl2 = dx * dx + dy * dy + dz * dz;
  let nb = 0, np = 0, traf = 2;
  for (let e = 0; e < sz.a.length; e++) {
    if (ok.zerw[e] || sz.niewid?.[e]) continue;
    const i = 3 * sz.a[e], j = 3 * sz.b[e];
    odcinekOdcinek(X[i], X[i + 1], X[i + 2], X[j], X[j + 1], X[j + 2], x, y, z, B[0], B[1], B[2], D);
    if (!(D[0] <= r2)) continue;
    maska[e] = 1; nb++; traf = Math.min(traf, D[1]);
  }
  if (nb) {
    m.zerwijBelkiMaska(maska);
    const R = m.ramaM.R;
    for (let e = 0; e < maska.length; e++) if (maska[e]) {
      maska[e] = 0; ok.zerw[e] = 1;
      const a = sz.a[e], b = sz.b[e], i = a * 3, j = b * 3;
      const u = X[i] - X[j], v = X[i + 1] - X[j + 1], w = X[i + 2] - X[j + 2];
      const k = ROZPRYSK / (Math.sqrt(u * u + v * v + w * w) || 1);
      const vx = (R[0] * u + R[1] * v + R[2] * w) * k, vy = (R[3] * u + R[4] * v + R[5] * w) * k, vz = (R[6] * u + R[7] * v + R[8] * w) * k;
      m.pchnij(a, vx, vy, vz); m.pchnij(b, -vx, -vy, -vz);
    }
  }
  const st = ok.stan, C = st.M.srodek, P = st.poza;
  for (let o = 0; o < st.n; o++) {
    if (st.stan[o] !== 0) continue;
    const t = _wKapsule(C, P, o, x, y, z, dx, dy, dz, dl2, r2);
    if (t < 0) continue;
    if (lam !== null) { traf = Math.min(traf, t); continue; }
    st.hp[o] = 0; st.ukryj(o); np++; traf = Math.min(traf, t);
  }
  if (lam !== null) np = lam.wiazka(ok, x, y, z, B, r);
  if (nb || np) {
    ok.wymusBelki = ok.liniaBrudna = ok.brylyBrudne = true;
    if (ok.wn) ok.wn.kadlubBrudny = true;
    ok.ostatniStyk = ok.ostatnieTrafienie = czas;
  }
  out[0] = nb; out[1] = np; out[2] = traf;
  return out;
}

/** Miejsce środka płyty `o` na odcinku (0…1), gdy leży w kapsule, inaczej −1. */
function _wKapsule(C, P, o, x, y, z, dx, dy, dz, dl2, r2) {
  const j = o * POZA_FLOAT, i = o * 3, u = C[i], v = C[i + 1], w = C[i + 2];
  const px = P[j] * u + P[j + 1] * v + P[j + 2] * w + P[j + 3] - x;
  const py = P[j + 4] * u + P[j + 5] * v + P[j + 6] * w + P[j + 7] - y;
  const pz = P[j + 8] * u + P[j + 9] * v + P[j + 10] * w + P[j + 11] - z;
  const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / dl2));
  return (px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2 <= r2 ? t : -1;
}

/** Pierwsza i ostatnia cała płyta w kapsule: out = [t od, t do] (0…1), (2, −1) — kapsuła omija okręt. */
export function plytyWKapsule(ok, x, y, z, B, r, out) {
  const st = ok.stan, C = st.M.srodek, P = st.poza, dx = B[0] - x, dy = B[1] - y, dz = B[2] - z, dl2 = dx * dx + dy * dy + dz * dz;
  let t0 = 2, t1 = -1;
  for (let o = 0; o < st.n; o++) {
    if (st.stan[o] !== 0) continue;
    const t = _wKapsule(C, P, o, x, y, z, dx, dy, dz, dl2, r * r);
    if (t < 0) continue;
    if (t < t0) t0 = t;
    if (t > t1) t1 = t;
  }
  out[0] = t0; out[1] = t1;
  return out;
}
