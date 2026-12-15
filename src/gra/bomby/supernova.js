// Choreografia Supernovy. Czas względem zapłonu, wszystkie długości względem fotosfery.
// Bez emiterów zależnych od liczby klatek — ta sama chwila daje ten sam układ w pauzie.
import { OS_SUPERNOVY } from '../../3d/bomby/supernova3D.js';
import { FALA_KULISTA } from '../../3d/bomby/falaKulista3D.js';
import { los } from '../../3d/bomby/efektyBomb3D.js';

const losuj = los(0x5ab77);
const TAU = 2 * Math.PI;
const strugi = Array.from({ length: 64 }, () => ({
  kat: TAU * losuj(), z: losuj() * 2 - 1, faza: losuj(), szer: 0.008 + 0.019 * losuj()
}));

export function lotSupernovy(e, b, x, y, z, kx, ky, kz, v, t) {
  const r = 51 + 5 * Math.sin(17 * t);
  e.swiatlo(x, y, z, x, y, z, r * 2.8, 0.48, 0.036, 1, 0.89, 3);
  e.swiatlo(x, y, z, x, y, z, r, 1, 0.63, 0.22, 8, 3);
  const dl = 440 * Math.min(1, b.t * 3);
  e.swiatlo(x, y, z, x - dl * kx, y - dl * ky, z - dl * kz, r, 0.47, 0.08, 1, 5, 4);
  e.punktSladu(b.slad, x, y, z, false, Math.max(26, v * 0.024));
  e.glowaSladu(b.slad, x, y, z);
}

function zapadanie(o, w, t, R) {
  const { x, y, z } = w, e = o.efekty;
  const u = t / w.B.implozja, rozrost = 1 - Math.exp(-13 * u);
  const r = R * (0.03 + 0.4 * rozrost * (1 - u * u * u));
  o._fala(w, r * 1.8, 0, -42 * u, FALA_KULISTA.rodzaj.KULA);
  o._swiatlo(x, y, z, 0.45, 0.1, 1, 38 * u, 4400);
  o.supernovy.ustaw(x - o.pocz[0], y - o.pocz[1], z - o.pocz[2], t - w.B.implozja, w.ziarno,
    r, 0.9 + u, r * 4.2, 0.45 * rozrost);
  e.swiatlo(x, y, z, x, y, z, r * 2.3, 0.18, 0.015, 1, 0.28 + 0.4 * u, 3);
  for (let i = 0; i < strugi.length; i++) {
    const s = strugi[i], p = (s.faza + u * (1.3 + u)) % 1;
    const a = s.kat + TAU * w.ziarno + p * 0.34;
    const h = Math.sqrt(1 - s.z * s.z), dx = h * Math.cos(a), dy = h * Math.sin(a);
    const d = r + R * 1.3 * (1 - p) * (1 - u * u);
    const ogon = d + R * (0.05 + 0.24 * p);
    e.swiatlo(x + d * dx, y + d * dy, z + d * s.z, x + ogon * dx, y + ogon * dy, z + ogon * s.z,
      R * s.szer, 0.52, 0.27, 1, 3.2 * rozrost * Math.sin(p * Math.PI), 0);
  }
}

// Bieguny leżą na normalnej dysku. Cienkie włókna rozsuwają się ku końcom strug.
function bieguny(e, w, t, R) {
  const { x, y, z } = w, os = OS_SUPERNOVY;
  const moc = Math.min(1, t * 9) * (1 - t / 3.6) ** 2;
  const dl = R * 5.9 * (1 - Math.exp(-t * 2.7));
  for (let k = -1; k <= 1; k += 2) {
    const dx = dl * os.x * k, dy = dl * os.y * k, dz = dl * os.z * k;
    e.swiatlo(x, y, z, x + dx, y + dy, z + dz, R * 0.41, 0.045, 0.21, 1, 0.52 * moc, 4);
    e.swiatlo(x, y, z, x + dx, y + dy, z + dz, R * 0.095, 0.14, 0.75, 1, 6.7 * moc, 4);
    for (let i = 0; i < 24; i++) {
      const s = strugi[i], f = (s.faza + t * 0.75) % 1;
      const a = s.kat + f * 2.3 + k, r = R * f * (0.26 + 0.2 * s.z);
      const xx = x + r * Math.cos(a), yy = y + r * Math.sin(a);
      const p = 0.22 + 0.74 * f, q = p - 0.13;
      e.swiatlo(xx + dx * p, yy + dy * p, z + dz * p, xx + dx * q, yy + dy * q, z + dz * q,
        R * s.szer, 0.16, 0.45, 1, 3.4 * moc * Math.sin(f * Math.PI), 0);
    }
  }
}

export function supernova(o, w, wiek) {
  const { x, y, z } = w, R = w.F.kula, t = wiek - w.B.implozja, e = o.efekty;
  if (t < 0) return zapadanie(o, w, wiek, R);
  o._front(w, wiek, w.F.fala.sila);
  const r = R * (0.032 + (1 - Math.exp(-t * 4)) * (1 + t * 0.087));
  const jasnosc = (1 + 1.8 * Math.exp(-t * 4)) * Math.exp(-t * 0.61);
  const dysk = R * (0.15 + 5.1 * (1 - Math.exp(-t * 0.98)));
  const rdzen = 1 - t / w.F.poZaplonie;
  const mgla = Math.min(1, 5 * t) * rdzen * rdzen;
  o.supernovy.ustaw(x - o.pocz[0], y - o.pocz[1], z - o.pocz[2], t, w.ziarno,
    t < 4.8 ? r : 0, jasnosc, dysk, 1.5 * mgla);
  if (t < 3.6) bieguny(e, w, t, R);
  o._swiatlo(x, y, z, 1, 0.52, 0.26, 160 * Math.exp(-t * 1.4), 10800);
  e.swiatlo(x, y, z, x, y, z, 2.6 * r, 0.56, 0.04, 0.23, 0.21 * jasnosc, 3);
  // Błękitny punkt widoczny po rozproszeniu fotosfery.
  e.swiatlo(x, y, z, x, y, z, R * 0.35 * rdzen, 1, 0.49, 0.13, 2.1 * rdzen, 3);
  e.swiatlo(x, y, z, x, y, z, R * 0.12 * rdzen, 0.32, 0.68, 1, 9 * rdzen, 3);
}
