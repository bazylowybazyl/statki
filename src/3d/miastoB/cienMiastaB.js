// CIEŃ SŁOŃCA MIASTA ROZRYWKI: jedna mapa na całe miasto, wspólna dla budynków, wody, piasku, podłóg i zieleni.
//
//   const cien = cienMiasta(W);   S = cien(p, n)      — TSL; p i n w RAMIE miasta (punkt po `zagnij`), wynik 0 (cień) … 1 (Słońce)
//   const mapa = mapaCieniaB();   mapa.zbuduj(…)      — robi `zestaw.js` przy wczytaniu; bez niej funkcja oddaje 1
//
// Teksel trzyma wysokość najwyższego punktu na promieniu Słońca, w rzucie na płaszczyznę Z = 0 wzdłuż światła (wzór jak `mapaCienia` toru).
// Liczy ją procesor z uproszczonych poziomów modeli: kierunek Słońca nad miastem prawie się nie zmienia (0,4° na całej długości), więc mapa
// powstaje raz pod kurtyną, a potem tylko wtedy, gdy Słońce przesunie się o `ZMIANA`, porcjami.
import * as THREE from 'three/webgpu';
import { Fn, If, clamp, float, floor, fract, ivec2, mix, renderGroup, step, texture, uniform, vec2 } from 'three/tsl';

import { cienStatkow } from './ruchomeCien.js';
import { oddajDanePoWyslaniu, zwolnijTeksture } from './zwolnijPamiec.js';

/** Zasięg w ramie miasta po rzucie [m]. */
export const CIEN_B = Object.freeze({ x0: -20600, y0: -14300, krok: 10, nx: 4120, ny: 1420, pusto: -20000 });
const ZMIANA = Math.cos(1.1 * Math.PI / 180);
let wspolna = null;

export function mapaCieniaB() {
  if (wspolna) return wspolna;
  const { nx, ny, pusto } = CIEN_B, PUSTY = THREE.DataUtils.toHalfFloat(pusto), dane0 = new Uint16Array(nx * ny).fill(PUSTY), t = new THREE.DataTexture(dane0, nx, ny, THREE.RedFormat, THREE.HalfFloatType);
  Object.assign(t, { name: 'Miasto B • cień Słońca', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, needsUpdate: true });
  const u = uniform(new THREE.Vector4(0, 0, 0, 0)).setName('mbCien').setGroup(renderGroup);      // przesunięcie rzutu na metr wysokości (x, y), siła
  let kierunek = null, praca = null, dane = dane0;
  /**
   * `siatki(i)` → { wierzcholki, indeksy, g, pudlo } uproszczonego modelu egzemplarza `i` albo null, `E` — egzemplarze (`ustawEgzemplarze`),
   * `L` — kierunek ku Słońcu w ramie miasta. Generator: oddaje sterowanie co kilkaset egzemplarzy.
   */
  function* rysuj(siatki, E, L) {
    if (!dane) dane = t.image.data = new Uint16Array(nx * ny);      // kopia odeszła po poprzedniej wysyłce
    const lz = Math.max(.14, L.z), sx = L.x / lz, sy = L.y / lz, pole = new Float32Array(nx * ny).fill(pusto); let praca_ = 0;
    for (let i = 0; i < E.n; i++) { const s = siatki(i); if (!s) continue; rysujBryle(pole, s, E, i, sx, sy); praca_ += s.g.ile; if (praca_ > 24000) { praca_ = 0; yield; } }
    for (let o = 0; o < pole.length; o++) { dane[o] = pole[o] === pusto ? PUSTY : THREE.DataUtils.toHalfFloat(pole[o]); if ((o & 0x3ffff) === 0x3ffff) yield; }
    u.value.set(sx, sy, 1, 0); t.needsUpdate = true; kierunek = { x: L.x, y: L.y, z: L.z };
  }
  wspolna = {
    tekstura: t, uniform: u, get dane() { return dane; },
    /** Kopia w pamięci strony odchodzi teraz i po każdym następnym przeliczeniu (F2 „Światło Słońca” zmienia kierunek w biegu). → bajty. */
    zwolnij(renderer) {
      const n = zwolnijTeksture(renderer, t); if (!n) return 0;
      dane = null; const oddaj = oddajDanePoWyslaniu(t).onUpdate; t.onUpdate = () => { oddaj(); dane = null; }; return n;
    },
    /** Cała mapa pod kurtyną; `oddech` — przerwa między porcjami. */
    async zbuduj(siatki, E, L, oddech = () => Promise.resolve()) { for (const _ of rysuj(siatki, E, L)) await oddech(_); },
    /** Raz na klatkę: gdy Słońce się przesunęło, mapa liczy się od nowa po jednej porcji. → czy pracowała. */
    klatka(siatki, E, L) {
      if (!praca) { if (!kierunek || kierunek.x * L.x + kierunek.y * L.y + kierunek.z * L.z > ZMIANA) return false; praca = rysuj(siatki, E, { x: L.x, y: L.y, z: L.z }); }
      if (praca.next().done) praca = null; return true;
    },
    dispose() { t.dispose(); u.value.set(0, 0, 0, 0); dane?.fill(PUSTY); kierunek = praca = null; wspolna = null; }
  };
  return wspolna;
}

/**
 * Siatki cienia jako osobna, mała kopia: zostają na stronie, gdy wielkie bufory zestawu odchodzą na kartę. `wzor` — na model albo null:
 * { wierzcholki, indeksy, g }, wynik ma ten sam kształt.
 */
export function zwartyWzorCienia(wzor) {
  const byly = new Map();
  return wzor.map((s) => {
    if (!s) return null; const { wierzcholki: w, indeksy, g } = s; let z = byly.get(g);
    if (!z) { z = { wierzcholki: new Uint8Array(w.buffer, w.byteOffset + g.baza * 16, g.wierzcholki * 16).slice(), indeksy: indeksy.slice(g.od, g.od + g.ile), g: { ...g, baza: 0, od: 0 } }; byly.set(g, z); }
    return z;
  });
}

/** Trójkąty jednego egzemplarza do pola wysokości. Bryła cieńsza od teksela i tak zostawia ślad. */
export function rysujBryle(pole, { wierzcholki, indeksy, g }, E, i, sx, sy) {
  const { x0, y0, krok, nx, ny } = CIEN_B, D = E.dane, o = i * 16, [qx, qy, qz, qw] = [D[o + 4], D[o + 5], D[o + 6], D[o + 7]], mx = D[o], my = D[o + 1], mz = D[o + 2], ax = D[o + 8], ay = D[o + 9], az = D[o + 10], b = g.pudlo, kx = (b[3] - b[0]) / 65535, ky = (b[4] - b[1]) / 65535, kz = (b[5] - b[2]) / 65535;
  const U16 = new Uint16Array(wierzcholki.buffer, wierzcholki.byteOffset + g.baza * 16, g.wierzcholki * 8), n = g.wierzcholki; if (BUF.length < n * 3) BUF = new Float32Array(n * 6); const T = BUF;
  for (let v = 0; v < n; v++) {
    const x = (b[0] + U16[v * 8] * kx) * ax, y = (b[1] + U16[v * 8 + 1] * ky) * ay, z = (b[2] + U16[v * 8 + 2] * kz) * az, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x), X = x + qw * tx + qy * tz - qz * ty + mx, Y = y + qw * ty + qz * tx - qx * tz + my, Z = z + qw * tz + qx * ty - qy * tx + mz;
    T[v * 3] = (X - sx * Z - x0) / krok; T[v * 3 + 1] = (Y - sy * Z - y0) / krok; T[v * 3 + 2] = Z;
  }
  for (let t = g.od; t < g.od + g.ile; t += 3) {
    const a = indeksy[t] * 3, c = indeksy[t + 1] * 3, e = indeksy[t + 2] * 3, X0 = T[a], Y0 = T[a + 1], Z0 = T[a + 2], ex = T[c] - X0, ey = T[c + 1] - Y0, ez = T[c + 2] - Z0, fx = T[e] - X0, fy = T[e + 1] - Y0, fz = T[e + 2] - Z0, d = ex * fy - fx * ey;
    const i0 = Math.max(0, Math.floor(Math.min(X0, T[c], T[e]))), i1 = Math.min(nx - 1, Math.floor(Math.max(X0, T[c], T[e]))), j0 = Math.max(0, Math.floor(Math.min(Y0, T[c + 1], T[e + 1]))), j1 = Math.min(ny - 1, Math.floor(Math.max(Y0, T[c + 1], T[e + 1]))); if (i1 < i0 || j1 < j0) continue;
    if (Math.abs(d) < .004) { const z = Math.max(Z0, T[c + 2], T[e + 2]) - 2; for (const [x, y] of [[X0, Y0], [T[c], T[c + 1]], [T[e], T[e + 1]]]) { const p = Math.floor(x), q = Math.floor(y); if (p >= 0 && q >= 0 && p < nx && q < ny && z > pole[q * nx + p]) pole[q * nx + p] = Math.max(pole[q * nx + p], Math.min(z, Z0)); } continue; }
    const zapas = Math.min(.5, .32 / Math.sqrt(Math.abs(d))), od = 1 / d;
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
      const px = k + .5 - X0, py = j + .5 - Y0, u = (px * fy - fx * py) * od, w = (ex * py - px * ey) * od; if (u < -zapas || w < -zapas || u + w > 1 + zapas) continue;
      const z = Z0 + ez * (u < 0 ? 0 : u > 1 ? 1 : u) + fz * (w < 0 ? 0 : w > 1 ? 1 : w), q = j * nx + k; if (z > pole[q]) pole[q] = z;
    }
  }
}
let BUF = new Float32Array(30000);

/** Lustro shadera na procesorze (testy i podgląd). `pole(i, j)` — wysokość teksela. */
export function cienCpu(pole, sx, sy, x, y, z, nx_, ny_, nz_) {
  const { x0, y0, krok, nx, ny } = CIEN_B, X = x + nx_ * 7, Y = y + ny_ * 7, Z = z + nz_ * 7, u = (X - sx * Z - x0) / krok, v = (Y - sy * Z - y0) / krok, i = Math.floor(u), j = Math.floor(v), f = u - i - .5, g = v - j - .5; if (i < 1 || j < 1 || i >= nx - 1 || j >= ny - 1) return 1;
  const pr = (a, b) => Math.min(1, Math.max(0, (Z - pole((j + b) * nx + i + a) + 17) / 11)), wagi = (d) => [.5 * (.5 - d) ** 2, .75 - d * d, .5 * (.5 + d) ** 2], a = wagi(f), b = wagi(g); let s = 0; for (let y = 0; y < 3; y++) for (let x_ = 0; x_ < 3; x_++) s += pr(x_ - 1, y - 1) * a[x_] * b[y]; return s;
}
/**
 * TSL: ile Słońca dochodzi do punktu. Punkt odsuwa się wzdłuż normalnej, a teksel wyżej niż 17 m zasłania w pełni. Dziewięć próbek z wagami krzywej
 * drugiego stopnia: przy czterech brzeg wielkiego cienia na wodzie był schodkami po 10 m.
 * Na końcu dochodzi cień statków w locie, których w mapie nie ma (`ruchomeCien.js`).
 */
export function cienMiasta(W) {
  const M = mapaCieniaB(), statki = cienStatkow(W), mapa = texture(M.tekstura, vec2(0)), u = M.uniform, { x0, y0, krok, nx, ny } = CIEN_B;
  return Fn(([p, n]) => {
    const S = float(1).toVar(), P = p.add(n.mul(7)).toVar(), q = vec2(P.x.sub(u.x.mul(P.z)).sub(x0), P.y.sub(u.y.mul(P.z)).sub(y0)).div(krok).toVar(), i = floor(q).toVar(), d = fract(q).sub(.5).toVar();
    If(u.z.greaterThan(.5).and(i.x.greaterThanEqual(1)).and(i.y.greaterThanEqual(1)).and(i.x.lessThan(nx - 1)).and(i.y.lessThan(ny - 1)), () => {
      const pr = (a, b) => clamp(P.z.sub(mapa.load(ivec2(i.add(vec2(a, b)))).r).add(17).div(11), 0, 1);
      const a = float(.5).sub(d).toVar(), c = float(.5).add(d).toVar(), w = [a.mul(a).mul(.5).toVar(), float(.75).sub(d.mul(d)).toVar(), c.mul(c).mul(.5).toVar()], rzad = (y) => pr(-1, y).mul(w[0].x).add(pr(0, y).mul(w[1].x)).add(pr(1, y).mul(w[2].x));
      S.assign(rzad(-1).mul(w[0].y).add(rzad(0).mul(w[1].y)).add(rzad(1).mul(w[2].y)));
    });
    return mix(float(1), S, step(.5, u.z)).mul(statki(p));
  });
}
