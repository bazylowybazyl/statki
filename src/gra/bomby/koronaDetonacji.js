// Dodatkowe warstwy eksplozji w przestrzeni. Przebieg z wieku i ziarna zdarzenia,
// także po pauzie lub zmianie F2. Wspólna partia poświat, bez własnego postu ani świateł.
import { los } from '../../3d/bomby/efektyBomb3D.js';

const TAU = 2 * Math.PI;
const losuj = los(0x5ca1ab);
const strugi = Array.from({ length: 44 }, () => {
  const a = TAU * losuj(), z = losuj() * 2 - 1, h = Math.sqrt(1 - z * z);
  return {
    x: h * Math.cos(a), y: h * Math.sin(a), z, faza: losuj(), skala: 0.6 + losuj(),
    dl: 0.5 + 1.65 * losuj(), start: 0.06 + 0.23 * losuj(), zycie: 0.74 + 1.1 * losuj()
  };
});

// Niejednoczesne wyrzuty rozpalonego gazu. Czoło rozszerza się, nasada ciemnieje,
// rozdrobniony żar odrywa się od czoła i leci dalej.
export function rozpryskOgnia(e, w, t, R) {
  if (t <= 0.06 || t >= 2.2) return;
  const kat = w.ziarno * TAU, c = Math.cos(kat), s = Math.sin(kat);
  for (const d of strugi) {
    const u = (t - d.start) / d.zycie;
    if (u <= 0 || u >= 1) continue;
    const x = c * d.x - s * d.y, y = s * d.x + c * d.y, z = d.z;
    const ruch = 1 - (1 - u) ** 4;
    const r = R * (0.77 + d.dl * ruch), r0 = R * (0.56 + d.dl * u);
    const szer = R * d.skala * (0.062 + 0.2 * u);
    const moc = Math.min(1, u * 11) * (1 - u) ** 2;
    const px = w.x + x * r, py = w.y + y * r, pz = w.z + z * r;
    e.swiatlo(px, py, pz, w.x + x * r0, w.y + y * r0, w.z + z * r0, szer, 1, 0.052 + 0.095 * moc, 0.007, moc * 1.6, 5 + d.faza);
    const odl = r + R * d.dl * u;
    e.swiatlo(w.x + x * odl, w.y + y * odl, w.z + z * odl, px, py, pz, szer * 0.17, 1, 0.21, 0.025, 2.1 * moc, 4);
  }
}

// Przed zapłonem pasma zbiegają się z różnych wysokości. Przy zapadaniu wracają ku środkowi.
export function skupieniePlazmy(e, w, u, K) {
  if (u <= 0 || u >= 1) return;
  const moc = Math.sin(Math.PI * u);
  for (const d of strugi) {
    const r = K * (1 - u) * d.dl, r0 = r + K * (1 - u * u) * d.skala;
    e.swiatlo(w.x + d.x * r, w.y + d.y * r, w.z + d.z * r,
      w.x + d.x * r0, w.y + d.y * r0, w.z + d.z * r0, K * 0.031 * d.skala,
      0.15, d.faza * 0.56 + 0.17, 1, 3.2 * moc, 4);
  }
}

// Pasma wyładowań wychodzą po łuku z powierzchni. Cienkie włókna zmieniają kształt
// w miarę obrotu, szersza poświata znika wcześniej od ich końcówek.
export function wstegiPlazmy(e, w, t, R, K) {
  if (R < 1) return;
  const faza = TAU * w.ziarno;
  const puls = 0.86 + 0.14 * Math.sin(17 * t);
  e.swiatlo(w.x, w.y, w.z, w.x, w.y, w.z, R * 2.24, 0.12, 0.016, 1, 0.22 * puls, 3);
  e.swiatlo(w.x, w.y, w.z, w.x, w.y, w.z, R * 0.48, 0.06, 0.86, 1, 1.62 * puls, 3);
  for (let j = 0; j < 9; j++) {
    const d = strugi[j], az = faza + j * 2.4 + t * (j % 2 ? 2.2 : -1.6);
    const c = Math.cos(az), s = Math.sin(az);
    const skret = (j % 2 ? 1 : -1) * (0.7 + 0.5 * d.dl);
    const a = 0.63 + 0.37 * Math.sin(d.faza * TAU + 9 * t);
    let x = w.x, y = w.y, z = w.z;
    for (let q = 0; q <= 14; q++) {
      const u = q / 14, kat = u * skret;
      const drgania = 0.024 * Math.sin(17 * u + 16 * t + j);
      const r = R * (0.84 + u * (1.1 + d.dl * a) + drgania);
      const h = Math.cos(kat), v = Math.sin(kat);
      const nx = w.x + r * (c * h - s * v * d.x);
      const ny = w.y + r * (s * h + c * v * d.x);
      const nz = w.z + r * (d.z * v + drgania * 1.6);
      if (q) {
        const k = (1 - u * 0.91) * a, szer = Math.min(K, R) * k;
        e.swiatlo(x, y, z, nx, ny, nz, szer * 0.138, 0.16, 0.008, 1, 0.53 * k, 3);
        e.swiatlo(x, y, z, nx, ny, nz, szer * 0.044, 0.06 + u * 0.35, 0.62 - u * 0.52, 1, 2.75 * k, 1);
      }
      x = nx; y = ny; z = nz;
    }
  }
}
