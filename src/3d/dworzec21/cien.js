// CIEŃ SŁOŃCA NA DWORCU: jedna mapa głębi na dworzec, liczona raz na procesorze (czysty moduł, bez three).
//
// Dworzec powtarza się co dwa pola (1892 m, wieża na styku), a Słońce na jego długości stoi praktycznie w miejscu. Wystarczy więc mapa jednego
// okresu, zawijana wzdłuż dworca: punkt o p okresów dalej pada na tę samą kolumnę z głębią przesuniętą o p · okres · Lx. Mapa obejmuje oba brzegi
// kanału, więc wieże i hala rzucają cień także na przeciwną ścianę i na dno.
//
// Osie: x wzdłuż dworca, y od osi kanału, z w górę; L — kierunek KU Słońcu w tych osiach (jednostkowy).
//   b = L × x̂ (jednostkowy), a = b × L; kolumna = p · a, wiersz = p · b, głębia = p · L (większa = bliżej Słońca).
export const MAPA = Object.freeze({ nx: 1024, ny: 2048 });

/** Baza mapy dla kierunku Słońca i okresu [m]. `zakres` = [y0, y1, z0, z1] przekroju dworca. */
export function bazaCienia(L, okres, zakres) {
  const [x, y, z] = L, bl = Math.max(1e-6, Math.hypot(y, z)), b = [0, z / bl, -y / bl], a = [b[1] * z - b[2] * y, b[2] * x - b[0] * z, b[0] * y - b[1] * x];      // b ⊥ x̂, więc przesunięcie wzdłuż dworca nie rusza wiersza
  let lo = Infinity, hi = -Infinity; for (const q of [zakres[0], zakres[1]]) for (const r of [zakres[2], zakres[3]]) { const v = q * b[1] + r * b[2]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const szer = okres * Math.abs(a[0]) || 1e-3; return { L: [x, y, z], a, b, okres, sx: MAPA.nx / szer, znak: Math.sign(a[0]) || 1, sy: MAPA.ny / (hi - lo + 8), y0: lo - 4, skokGlebi: okres * x };
}

/**
 * Rysuje trójkąty w mapę. `lista`: [{ g: siatka, x, y, z, c, s }] — miejsce w osiach dworca i obrót (cos, sin) wokół pionu; x względem początku okresu.
 * → Float32Array nx × ny głębi (−1e9: pusto). Trójkąty odwrócone tyłem do Słońca też zasłaniają: arkusze bywają jednostronne.
 */
export function* rysujCien(lista, B, cel = new Float32Array(MAPA.nx * MAPA.ny).fill(-1e9)) {
  const { nx, ny } = MAPA, { a, b, L, sx, sy, y0, skokGlebi, znak } = B, U = new Float64Array(9); let licznik = 0;
  for (const { g, x, y, z, c, s } of lista) {
    const P = g.pos, I = g.idx;
    for (let t = 0; t < I.length; t += 3) {
      for (let k = 0; k < 3; k++) { const i = I[t + k] * 3, px = P[i] * c - P[i + 1] * s + x, py = P[i] * s + P[i + 1] * c + y, pz = P[i + 2] + z; U[k * 3] = (px * a[0] + py * a[1] + pz * a[2]) * sx * znak; U[k * 3 + 1] = (py * b[1] + pz * b[2] - y0) * sy; U[k * 3 + 2] = px * L[0] + py * L[1] + pz * L[2]; }
      const pole = (U[3] - U[0]) * (U[7] - U[1]) - (U[4] - U[1]) * (U[6] - U[0]); if (Math.abs(pole) < .02) continue;
      const v0 = Math.max(0, Math.ceil(Math.min(U[1], U[4], U[7]) - .5)), v1 = Math.min(ny - 1, Math.floor(Math.max(U[1], U[4], U[7]) - .5));
      for (let v = v0; v <= v1; v++) {
        const w = v + .5; let l = Infinity, p = -Infinity;
        for (let e = 0; e < 3; e++) { const i = e * 3, j = (e + 1) % 3 * 3, da = U[i + 1] - w, db = U[j + 1] - w; if ((da < 0) === (db < 0)) continue; const u = U[i] + (U[j] - U[i]) * da / (da - db); if (u < l) l = u; if (u > p) p = u; }
        for (let u = Math.ceil(l - .5), kon = Math.floor(p - .5); u <= kon; u++) {
          const q = u + .5, w1 = ((q - U[0]) * (U[7] - U[1]) - (w - U[1]) * (U[6] - U[0])) / pole, w2 = ((U[3] - U[0]) * (w - U[1]) - (U[4] - U[1]) * (q - U[0])) / pole, okr = Math.floor(u / nx), d = U[2] + (U[5] - U[2]) * w1 + (U[8] - U[2]) * w2 - okr * skokGlebi * znak, k = v * nx + (u - okr * nx);
          if (d > cel[k]) cel[k] = d;
        }
      }
      if ((++licznik & 8191) === 0) yield;
    }
  }
  return cel;
}

/** Oświetlenie punktu (test i lustro shadera): 1 — Słońce, 0 — cień. */
export function widacSlonce(mapa, B, x, y, z, zapas = 5) {
  const { nx, ny } = MAPA, u = (x * B.a[0] + y * B.a[1] + z * B.a[2]) * B.sx * B.znak, v = (y * B.b[1] + z * B.b[2] - B.y0) * B.sy, okr = Math.floor(u / nx), i = Math.min(nx - 1, Math.floor(u - okr * nx)), j = Math.floor(v); if (j < 0 || j >= ny) return 1;
  return x * B.L[0] + y * B.L[1] + z * B.L[2] - okr * B.skokGlebi * B.znak >= mapa[j * nx + i] - zapas ? 1 : 0;
}
