// OBRAZ PRÓBNEJ DZIELNICY: domy i meble z dwóch poziomów scalonych modeli, grunt w kawałkach buildera. Poziom i kadr wybiera się na egzemplarz z odległości oka, bez alokacji w klatce.
import * as THREE from 'three/webgpu';
import { DLUGOSC_REKORDU as R, utworzRysunek } from './modele.js';

/** Zasięg pełnego modelu [m] przy polu widzenia 50° i 1080 wierszach. */
export const ZASIEG = Object.freeze({ pelny: 330, histereza: .1 });
const { sqrt, max, min, sin, cos, atan, tan } = Math;

/** `domy` — z układu, `modele` — Map(nazwa → { srodek z, promien }), `blisko` i `daleko` — wyniki `scalModele`, `M` — materiały, `macierz` — dzielnica → scena, `ziarno(id)`. */
export function utworzObraz({ domy, wymiary, blisko, daleko, grunt, M, macierz, ziarno }) {
  const n = domy.length, A = utworzRysunek(blisko, n, M.dom, M.szyby, 'Próbna dzielnica: domy z bliska'), B = utworzRysunek(daleko, n, M.dom, M.szyby, 'Próbna dzielnica: domy'), staly = new Float32Array(R * n), kula = new Float32Array(4 * n), nrA = new Int16Array(n), nrB = new Int16Array(n), poziom = new Int8Array(n).fill(1);
  domy.forEach((d, i) => { const w = wymiary.get(d.model), c = cos(d.obrot), s = sin(d.obrot); staly.set([d.x, d.y, c, s, ziarno(d.id), 0, 1, d.z, d.kappa, d.yF, 0, 3], R * i); kula.set([d.x, d.y, w.z, w.promien], 4 * i); nrA[i] = A.nr.get(d.model) ?? -1; nrB[i] = B.nr.get(d.model); });
  const siatki = [...B.siatki, ...A.siatki]; for (const s of siatki) s.renderOrder = 1; for (const s of [...A.siatki, ...B.siatki]) if (s.name.endsWith('szyby')) s.renderOrder = 4;
  for (const g of grunt) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(g.p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(g.n, 4, true)); q.setAttribute('pow', new THREE.BufferAttribute(g.pow, 4)); q.setAttribute('noc', new THREE.BufferAttribute(new Float16Array(g.noc.buffer), 4)); q.setIndex(new THREE.BufferAttribute(g.idx, 1)); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(...g.srodek), g.promien + 2); const s = new THREE.Mesh(q, M.grunt); s.name = 'Próbna dzielnica: ulice i podwórka'; s.renderOrder = 2; s.matrixAutoUpdate = false; siatki.push(s); }
  for (const s of siatki) { s.matrix.copy(macierz); s.matrixWorldNeedsUpdate = true; }
  const e = macierz.elements, E = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0 }, stan = { domy: n, blisko: 0, daleko: 0, trojkaty: 0, rysunki: 0, widac: true }; let pokaz = true;
  /** Raz na klatkę: `cam` — kamera klatki gry (położenie w scenie, `przod`, pole widzenia). */
  function ustaw(cam) {
    const dx = cam.position.x - e[12], dy = cam.position.y - e[13], dz = cam.position.z - e[14]; E.x = dx * e[0] + dy * e[1] + dz * e[2]; E.y = dx * e[4] + dy * e[5] + dz * e[6]; E.z = dx * e[8] + dy * e[9] + dz * e[10]; const p = cam.przod; if (p) { E.fx = p[0] * e[0] + p[1] * e[1] + p[2] * e[2]; E.fy = p[0] * e[4] + p[1] * e[5] + p[2] * e[6]; E.fz = p[0] * e[8] + p[1] * e[9] + p[2] * e[10]; }
    const od2 = E.x * E.x + E.y * E.y + E.z * E.z, tg = tan((cam.fov || 50) * Math.PI / 360), pol = min(1.5, atan(tg * sqrt(1 + (cam.aspect || 1.78) ** 2)) + .03), sn = sin(pol), cs = cos(pol), widac = pokaz && od2 < 4e10 && E.z > -400; stan.widac = widac; for (let i = 0; i < siatki.length; i++) siatki[i].visible = widac; if (!widac) return;
    const q = min(2.2, .4663 / tg * min(1.6, max(.9, (cam.viewH || 1080) / 1080))), z0 = ZASIEG.pelny * q; A.zacznij(); B.zacznij();
    for (let i = 0; i < n; i++) {
      const o = 4 * i, x = kula[o] - E.x, y = kula[o + 1] - E.y, z = kula[o + 2] - E.z, r = kula[o + 3], d2 = x * x + y * y + z * z, d = sqrt(d2); let l = d - r * .6 < z0 * (poziom[i] === 0 ? 1 + ZASIEG.histereza : 1) && nrA[i] >= 0 ? 0 : 1; poziom[i] = l;
      if (p && d > r) { const wz = x * E.fx + y * E.fy + z * E.fz; if (sqrt(max(0, d2 - wz * wz)) * cs - wz * sn > r) l = 2; } widoki[i] = l; if (l === 0) A.licznik[nrA[i]]++; else if (l === 1) B.licznik[nrB[i]]++;
    }
    A.rozloz(); B.rozloz();
    for (let i = 0; i < n; i++) { const l = widoki[i]; if (l === 2) continue; const L = l ? B : A, k = L.miejsce(l ? nrB[i] : nrA[i]), D = L.dane, o = R * i; for (let j = 0; j < R; j++) D[k + j] = staly[o + j]; }
    A.koniec(true); B.koniec(true); stan.blisko = A.egzemplarze; stan.daleko = B.egzemplarze; stan.trojkaty = A.trojkaty + B.trojkaty; stan.rysunki = siatki.length;
  }
  const widoki = new Uint8Array(n);
  return { siatki, ustaw, stan, oko: E, pokaz(wl) { pokaz = wl; }, wspolne: [...Object.values(blisko.atrybuty), blisko.indeks, ...Object.values(daleko.atrybuty), daleko.indeks] };
}
