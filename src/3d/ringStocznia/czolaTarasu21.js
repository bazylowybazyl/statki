// CZOŁA TARASU MIASTA PRZY PORTACH. W portach (`wPorcie21`) płyta miasta zaczyna się 3900 m dalej od kanału niż obok, więc na granicy portu taras ma
// koniec: 420 m wysokości między pokładem a gruntem miasta. Bez tej ściany widać było spod płyty pustkę pod miastem, a kolizje i tak ją tam mają
// (`src/game/ringStocznia/bryly21/miasto21.js: KRANCE`). Ściana wchodzi do siatki kadłuba, w tym samym materiale: rama u góry i u dołu, blachy, co 260 m
// filar i rząd lamp nad pokładem. Lampy oświetlają blachę wokół siebie: ściana przy przęśle 21 stoi w cieniu, a światło ringu nie ma wypełnienia, więc
// bez tego była czarna. Plama jest w kolorze wierzchołków (alfa = własne światło), bez zmiany materiału.
import * as THREE from 'three/webgpu';

/** Pas ściany [m]: od osi kanału, pokład i grunt miasta; wysokość ram, filary: co ile, połowa szerokości, ile wystają. */
export const CZOLO_TARASU = Object.freeze({ od: -2160, do: -6060, dol: -844, gora: -419, rama: 34, co: 260, pol: 17, wystaje: 6 });
/** Plama lampy na blasze: jasność przy lampie i daleko od niej, zasięg w bok i w górę [m], barwa, podział blachy [w bok, w górę]. */
export const PLAMA_LAMPY = Object.freeze({ moc: .5, tlo: .012, bok: 58, wys: 74, barwa: Object.freeze([1, .8, .54]), siatka: Object.freeze([10, 10]) });

/** `geo` — siatka kadłuba, `T` — { cx, cy, r, kat, krok, konce: [[przęsło, strona portu ±1]] } z `korpusOrbity21`. Zwraca nową siatkę. */
export function zCzolamiTarasu(geo, T, barwy) {
  if (!T) return geo; const C = CZOLO_TARASU, poz = [], kol = [], ind = [], n0 = geo.attributes.position.count;
  for (const [przeslo, strona] of T.konce) {
    const kat = T.kat - przeslo * T.krok / T.r, c = Math.cos(kat), s = Math.sin(kat);      // wzdłuż lotu: (s, −c)
    const punkt = (w, bok, z) => [T.cx + (T.r + bok) * c + strona * w * s, T.cy + (T.r + bok) * s - strona * w * c, z];
    const plyta = (rola, a, b, d, e, ku) => {
      const q = [a, b, d, e].map((p) => punkt(...p)), k = punkt(...ku), u = [0, 1, 2].map((i) => q[1][i] - q[0][i]), v = [0, 1, 2].map((i) => q[2][i] - q[0][i]), [rgb, em] = barwy[rola], nr = n0 + poz.length / 3;
      if ((u[1] * v[2] - u[2] * v[1]) * (k[0] - q[0][0]) + (u[2] * v[0] - u[0] * v[2]) * (k[1] - q[0][1]) + (u[0] * v[1] - u[1] * v[0]) * (k[2] - q[0][2]) < 0) q.reverse();
      for (const r of q) { poz.push(...r); kol.push(...rgb, em); } ind.push(nr, nr + 1, nr + 2, nr, nr + 2, nr + 3);
    };
    // blacha między ramami, podzielona, żeby plama lampy (m, zl) miała gładki brzeg; ta sama płaszczyzna i ten sam kierunek co `lico`
    const blacha = (rola, b0, b1, z0, z1, m, zl) => {
      const L = PLAMA_LAMPY, [nb, nz] = L.siatka, [rgb] = barwy[rola], nr = n0 + poz.length / 3;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nb; i++) {
        const b = b0 + (b1 - b0) * i / nb, z = z0 + (z1 - z0) * j / nz, x = Math.max(0, Math.abs(b - m) - 26) / L.bok, y = (z - zl) / L.wys, f = 1 / (1 + x * x + y * y) ** 2;
        poz.push(...punkt(0, b, z)); for (let q = 0; q < 3; q++) kol.push(rgb[q] * (1 + (L.barwa[q] - 1) * f)); kol.push(L.tlo + L.moc * f);
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nb; i++) { const a = nr + j * (nb + 1) + i, d = a + nb + 1; if (strona < 0) ind.push(a, a + 1, d + 1, a, d + 1, d); else ind.push(a, d + 1, a + 1, a, d, d + 1); }
    };
    const lico = (rola, b0, b1, z0, z1, w = 0) => plyta(rola, [w, b0, z0], [w, b1, z0], [w, b1, z1], [w, b0, z1], [w + 10, b0, z0]), n = Math.round((C.od - C.do) / C.co), dl = (C.od - C.do) / n, z0 = C.dol + C.rama, z1 = C.gora - C.rama;
    for (let i = 0; i < n; i++) {
      const b0 = C.od - i * dl, b1 = b0 - dl, m = (b0 + b1) / 2, w = C.wystaje, zl = z0 + 78;
      lico('ramaC', b0, b1, C.dol, z0); blacha(i % 3 === 1 ? 'pancerzC' : 'metalC', b0, b1, z0, z1, m, zl + 2.5); lico('ramaC', b0, b1, z1, C.gora);
      lico('lampkaC', m + 26, m - 26, zl, zl + 5, 1.5);
      // filar na styku blach
      lico('szynaC', b0 + C.pol, b0 - C.pol, C.dol, C.gora, w); for (const q of [1, -1]) plyta('szynaC', [0, b0 + q * C.pol, C.dol], [w, b0 + q * C.pol, C.dol], [w, b0 + q * C.pol, C.gora], [0, b0 + q * C.pol, C.gora], [0, b0 + 2 * q * C.pol, C.dol]);
    }
  }
  const A = geo.attributes, ix = geo.index.array, nowa = new THREE.BufferGeometry(), P = new Float32Array(A.position.array.length + poz.length), K = new Float32Array(A.color.array.length + kol.length), I = new Uint32Array(ix.length + ind.length);
  P.set(A.position.array); P.set(poz, A.position.array.length); K.set(A.color.array); K.set(kol, A.color.array.length); I.set(ix); I.set(ind, ix.length);
  nowa.setAttribute('position', new THREE.BufferAttribute(P, 3)); nowa.setAttribute('color', new THREE.BufferAttribute(K, 4)); nowa.setIndex(new THREE.BufferAttribute(I, 1));
  Object.assign(nowa.userData, geo.userData, { czolaTarasu: [ix.length, I.length] }); nowa.computeVertexNormals(); nowa.computeBoundingSphere(); geo.dispose();
  return nowa;
}
