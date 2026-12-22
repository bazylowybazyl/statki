// PŁYNNE SZKŁO — siatka cieczy na polu tarczy (CPU, bez three): komórki symulacji, kafle, atlas tekstur stanu.
//
// UKŁAD: sześć ścian sześcianu jak w `pole.js` (ściana f = 2·oś + (ujemna ? 1 : 0), współrzędne b = oś + 1, c = oś + 2, równy
// kąt), ale liczba komórek należy do OSI, nie do ściany (Atlas 384 × 144 × 96) — komórki mają ~3–4 j. wzdłuż i w poprzek
// długiego kadłuba. Ta sama liczba komórek na osi po obu stronach krawędzi daje sąsiadów 1:1, bez szwu.
// KAFEL = 24 × 24 komórki: liczą i rysują się tylko kafle, na których coś się dzieje. Atlas: ściany obok siebie z pasem
// 1 teksela (kopia sąsiada), więc filtrowanie sprzętowe nie ma szwów.
import { promienScisniety } from '../../../src/okrety-szkielet/tarcze/ksztalt.js';

export const KAFEL = 24, KROK_W = 2, BOK_W = KAFEL / KROK_W + 1;   // komórki kafla, komórki na oczko siatki rysunku, wierzchołki na bok
const PI4 = Math.PI / 4;

/** Komórki na oś z wymiarów pola: ~`oczko` j. na środku ściany, wielokrotność kafla. */
export function komorkiOsi(K, oczko = 3.5) {
  return K.e.map((e) => Math.max(2, Math.round(e * 2 * PI4 / oczko / KAFEL)) * KAFEL);
}

export function budujSiatke(K, oczko = 3.5) {
  const n = komorkiOsi(K, oczko), sciany = [];
  let kom = 0;
  for (let f = 0; f < 6; f++) {
    const a = f >> 1, b = (a + 1) % 3, c = (a + 2) % 3;
    sciany.push({ f, a, b, c, s: f & 1 ? -1 : 1, nb: n[b], nc: n[c], na: n[a], off: kom, x: 0, y: 0 });
    kom += n[b] * n[c];
  }
  // atlas: ±Z jedna pod drugą, ±Y obok, ±X pod spodem
  const [X0, X1, Y0, Y1, Z0, Z1] = sciany;
  Z1.y = Z0.nc + 2; Y0.x = Z0.nb + 2; Y1.x = Y0.x + Y0.nb + 2; X0.y = Z1.y + Z1.nc + 2; X1.y = X0.y; X1.x = X0.nb + 2;
  let W = 0, H = 0;
  for (const s of sciany) { W = Math.max(W, s.x + s.nb + 2); H = Math.max(H, s.y + s.nc + 2); }
  const pole = gladkiePole(K, n), p = [0, 0, 0], q = [0, 0, 0];
  const punkt = (s, fi, fj, out, nor) => pole.licz(s.f, fi / s.nb, fj / s.nc, out, nor);
  // komórki: punkt pola, w = spakowane rozstawy (du, dv) — oczka w 1/32 j.
  const komorki = new Float32Array(kom * 4), odl = (s, i, j, di, dj) => {
    punkt(s, Math.max(0, i + 0.5 - di), Math.max(0, j + 0.5 - dj), p); punkt(s, Math.min(s.nb, i + 0.5 + di), Math.min(s.nc, j + 0.5 + dj), q);
    return Math.sqrt((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
  };
  for (const s of sciany) for (let j = 0; j < s.nc; j++) for (let i = 0; i < s.nb; i++) {
    const o = (s.off + j * s.nb + i) * 4, du = Math.round(odl(s, i, j, 0.5, 0) * 32), dv = Math.round(odl(s, i, j, 0, 0.5) * 32);
    punkt(s, i + 0.5, j + 0.5, p);
    komorki[o] = p[0]; komorki[o + 1] = p[1]; komorki[o + 2] = p[2]; komorki[o + 3] = Math.min(4095, Math.max(16, du)) * 4096 + Math.min(4095, Math.max(16, dv));
  }
  // kafle i wierzchołki rysunku: punkt + u atlasu, normalna + v atlasu
  const kafle = [], nw = BOK_W * BOK_W;
  for (const s of sciany) for (let j = 0; j < s.nc; j += KAFEL) for (let i = 0; i < s.nb; i += KAFEL) kafle.push({ s, i, j, x: 0, y: 0, z: 0, r: 0 });
  const wP = new Float32Array(kafle.length * nw * 4), wN = new Float32Array(kafle.length * nw * 4);
  kafle.forEach((k, t) => {
    punkt(k.s, k.i + KAFEL / 2, k.j + KAFEL / 2, p); k.x = p[0]; k.y = p[1]; k.z = p[2];
    for (let j = 0; j < BOK_W; j++) for (let i = 0; i < BOK_W; i++) {
      // ściany o osi ujemnej: kolumny lustrzane — ten sam skręt trójkątów dla każdego kafla
      const o = (t * nw + j * BOK_W + (k.s.s > 0 ? i : BOK_W - 1 - i)) * 4, gi = k.i + i * KROK_W, gj = k.j + j * KROK_W;
      punkt(k.s, gi, gj, p, q);
      wP[o] = p[0]; wP[o + 1] = p[1]; wP[o + 2] = p[2]; wP[o + 3] = (k.s.x + 1 + gi) / W;
      wN[o] = q[0]; wN[o + 1] = q[1]; wN[o + 2] = q[2]; wN[o + 3] = (k.s.y + 1 + gj) / H;
      k.r = Math.max(k.r, Math.sqrt((p[0] - k.x) ** 2 + (p[1] - k.y) ** 2 + (p[2] - k.z) ** 2));
    }
  });
  return { K, n, sciany, nKomorek: kom, komorki, kafle, wP, wN, atlas: { W, H }, rzut: pole.rzut };
}

/**
 * Pole WYGŁADZONE: kształt rdzenia jest dwuliniowy po binach (~25–75 j.), więc brzeg powłoki byłby pofalowany co bin,
 * a odblask pokazałby kratę. Promień po kierunku uśredniony po kuli sąsiednich kierunków — ten sam wzór dla każdej ściany
 * sześcianu, więc bez szwów — policzony w rzadkich węzłach (co 4 komórki) razem z normalną z jego gradientu.
 * Różnica wobec rdzenia to kilka j.: punkt trafienia rzutuje się na to pole (`rzut`), rozgrywka go nie widzi.
 */
function gladkiePole(K, n) {
  const D = [[0, 0, 0, 1]];
  for (const [ro, w] of [[0.06, 0.8], [0.12, 0.45]]) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const l = Math.sqrt(i * i + j * j + k * k); if (l > 0 && l < 1.5) D.push([i / l * ro, j / l * ro, k / l * ro, w]);
  }
  let sw = 0; for (const d of D) sw += d[3];
  const R = (x, y, z) => { const l = 1 / Math.sqrt(x * x + y * y + z * z); x *= l; y *= l; z *= l; let r = 0; for (const d of D) r += promienScisniety(K, x + d[0], y + d[1], z + d[2]) * d[3]; return r / sw; };
  const m = n.map((x) => x / 4), T = [], u = [0, 0, 0], h = 0.012;
  for (let f = 0; f < 6; f++) {
    const a = f >> 1, b = (a + 1) % 3, c = (a + 2) % 3, mb = m[b], mc = m[c], t = new Float32Array((mb + 1) * (mc + 1) * 4);
    for (let j = 0; j <= mc; j++) for (let i = 0; i <= mb; i++) {
      u[a] = f & 1 ? -1 : 1; u[b] = Math.tan((2 * i / mb - 1) * PI4); u[c] = Math.tan((2 * j / mc - 1) * PI4);
      const l = Math.sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2]), x = u[0] / l, y = u[1] / l, z = u[2] / l, o = (j * (mb + 1) + i) * 4;
      // gradient F(q) = |q| − R(q/|q|) na sferze jednostkowej, przeliczony na ramę M
      const gx = (x - (R(x + h, y, z) - R(x - h, y, z)) / (2 * h)) / K.e[0], gy = (y - (R(x, y + h, z) - R(x, y - h, z)) / (2 * h)) / K.e[1], gz = (z - (R(x, y, z + h) - R(x, y, z - h)) / (2 * h)) / K.e[2], g = 1 / Math.sqrt(gx * gx + gy * gy + gz * gz);
      t[o] = R(x, y, z); t[o + 1] = gx * g; t[o + 2] = gy * g; t[o + 3] = gz * g;
    }
    T.push(t);
  }
  /** Ściana f, położenie s, t ∈ [0, 1] w równym kącie → punkt (out) i normalna (nor). */
  const licz = (f, s, t, out, nor) => {
    const a = f >> 1, b = (a + 1) % 3, c = (a + 2) % 3, mb = m[b], mc = m[c], A = T[f], fx = Math.min(mb - 1e-4, Math.max(0, s * mb)), fy = Math.min(mc - 1e-4, Math.max(0, t * mc)), i = fx | 0, j = fy | 0, tx = fx - i, ty = fy - j;
    const o = (j * (mb + 1) + i) * 4, p = o + (mb + 1) * 4, w0 = (1 - tx) * (1 - ty), w1 = tx * (1 - ty), w2 = (1 - tx) * ty, w3 = tx * ty, q = (k) => A[o + k] * w0 + A[o + 4 + k] * w1 + A[p + k] * w2 + A[p + 4 + k] * w3;
    u[a] = f & 1 ? -1 : 1; u[b] = Math.tan((2 * s - 1) * PI4); u[c] = Math.tan((2 * t - 1) * PI4);
    const r = q(0) / Math.sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2]);
    for (let k = 0; k < 3; k++) out[k] = K.c[k] + u[k] * r * K.e[k];
    if (nor) { nor[0] = q(1); nor[1] = q(2); nor[2] = q(3); const l = 1 / Math.sqrt(nor[0] * nor[0] + nor[1] * nor[1] + nor[2] * nor[2]); nor[0] *= l; nor[1] *= l; nor[2] *= l; }
    return out;
  };
  const d = [0, 0, 0], rzut = (x, y, z, out, nor) => {
    d[0] = (x - K.c[0]) / K.e[0]; d[1] = (y - K.c[1]) / K.e[1]; d[2] = (z - K.c[2]) / K.e[2];
    const ax = Math.abs(d[0]), ay = Math.abs(d[1]), az = Math.abs(d[2]), a = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2, l = Math.max(ax, ay, az, 1e-6);
    return licz(a * 2 + (d[a] < 0 ? 1 : 0), 0.5 + Math.atan(d[(a + 1) % 3] / l) * 2 / Math.PI, 0.5 + Math.atan(d[(a + 2) % 3] / l) * 2 / Math.PI, out, nor);
  };
  return { licz, rzut };
}

/** Maska dziur rdzenia (bity binów) → tablica 6 × M × M z pasem, wygładzona 3 × 3 (dwuliniowy odczyt w kernelu). */
export function maskaDziur(K, dziury, out) {
  const N = K.N, M = N + 2;
  out.fill(0);
  if (!dziury) return out;
  for (let f = 0; f < 6; f++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const b = (f * N + j) * N + i;
    if (!((dziury[b >> 5] >>> (b & 31)) & 1)) continue;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const w = di && dj ? 0.3 : di || dj ? 0.5 : 1, o = (f * M + j + 1 + dj) * M + i + 1 + di;
      if (out[o] < w) out[o] = w;
    }
  }
  return out;
}
