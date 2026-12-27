// Te same fale co `src/3d/ocean/symulacja.js` (widmo JONSWAP, trzy pasma), policzone raz na procesorze dla podglądu bez karty.
// Zwraca obiekt o kształcie, którego używa woda ringu: `kod.mapa` (7 warstw: przesunięcie ×3, stok ×3, pomniejszenia) i `ring`.
import { CASCADE_SIZES, CASCADES, FFT_SIZE as N, STANY_MORZA, cascadeBands } from '../../src/3d/ocean/params.js';
import { gaussianPairs } from '../../src/3d/ocean/noise.js';

const G = 9.81, faza = (d, l) => d / l - Math.floor(d / l), zas = (h, a, b) => { const t = Math.min(1, Math.max(0, (h - a) / (b - a))); return 1 - t * t * (3 - 2 * t); };
function fft(re, im, od, krok) {      // odwrotna, w miejscu
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const a = od + i * krok, c = od + j * krok; [re[a], re[c]] = [re[c], re[a]]; [im[a], im[c]] = [im[c], im[a]]; } }
  for (let l = 2; l <= N; l <<= 1) { const f = 2 * Math.PI / l; for (let i = 0; i < N; i += l) for (let k = 0; k < l / 2; k++) { const c = Math.cos(f * k), s = Math.sin(f * k), a = od + (i + k) * krok, b = od + (i + k + l / 2) * krok, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
}
function pole(H, f) {
  const re = new Float64Array(N * N), im = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) { const [a, b] = f(i, H.re[i], H.im[i]); re[i] = a; im[i] = b; }
  for (let y = 0; y < N; y++) fft(re, im, y * N, 1); for (let x = 0; x < N; x++) fft(re, im, x, N);
  for (let i = 0; i < N * N; i++) if (((i % N) + Math.floor(i / N)) & 1) re[i] = -re[i];
  return re;
}
export function faleCpu(THREE, uniform, czas = 41) {
  const S = STANY_MORZA.fft, alfa = .076 * (S.wiatr ** 2 / (S.droga * G)) ** .22, wx = alfa * G ** 3 / 2, wy = 22 * Math.cbrt(G * G / (S.wiatr * S.droga)), d = new Float32Array(N * N * 4 * (2 * CASCADES + 1)), pasma = cascadeBands();
  for (let j = 0; j < CASCADES; j++) {
    const dk = 2 * Math.PI / CASCADE_SIZES[j], szum = gaussianPairs(N * N, 1337 + j * 7919), H = { re: new Float64Array(N * N), im: new Float64Array(N * N) }, kx = (i) => ((i % N) - N / 2) * dk, ky = (i) => (Math.floor(i / N) - N / 2) * dk;
    const amp = (x, y) => { const k = Math.max(1e-4, Math.sqrt(x * x + y * y)), o = Math.sqrt(k * G), z = (o - wy) / ((o <= wy ? .07 : .09) * wy), c = Math.max(0, (x * Math.sqrt(.75) + y * .5) / k); return Math.sqrt(wx / (o ** 6 * k) * Math.exp(-1.25 * (wy / o) ** 4) * 3.3 ** Math.exp(-.5 * z * z) * (c * c * 2 / Math.PI * (1 - S.rozrzut) + S.rozrzut / (2 * Math.PI))) * dk * .5; };
    for (let i = 0; i < N * N; i++) {
      const x = i % N, y = Math.floor(i / N), k = Math.sqrt(kx(i) ** 2 + ky(i) ** 2); if (!x || !y || k < Math.max(1e-4, pasma[j][0]) || k >= pasma[j][1]) continue;
      const m = ((N - y) % N) * N + (N - x) % N, a = amp(kx(i), ky(i)), b = amp(-kx(i), -ky(i)), f = Math.sqrt(k * G) * czas, c = Math.cos(f), s = Math.sin(f), ar = szum[2 * i] * a, ai = szum[2 * i + 1] * a, br = szum[2 * m] * b, bi = -szum[2 * m + 1] * b;
      H.re[i] = ar * c + ai * s + br * c - bi * s; H.im[i] = ai * c - ar * s + bi * c + br * s;
    }
    const h = pole(H, (i, a, b) => [a, b]), sx = pole(H, (i, a, b) => [-b * kx(i), a * kx(i)]), sy = pole(H, (i, a, b) => [-b * ky(i), a * ky(i)]), n = (i) => Math.max(1e-4, Math.sqrt(kx(i) ** 2 + ky(i) ** 2));
    const xx = pole(H, (i, a, b) => { const q = -(kx(i) ** 2) / n(i); return [a * q, b * q]; }), yy = pole(H, (i, a, b) => { const q = -(ky(i) ** 2) / n(i); return [a * q, b * q]; });
    let wariancja = 0;
    for (let i = 0; i < N * N; i++) { const o = ((j + CASCADES) * N * N + i) * 4, jak = (1 + xx[i] * S.ostrosc) * (1 + yy[i] * S.ostrosc); d[o] = sx[i] / Math.max(.2, 1 + xx[i] * S.ostrosc); d[o + 1] = sy[i] / Math.max(.2, 1 + yy[i] * S.ostrosc); d[o + 2] = h[i]; d[o + 3] = Math.min(1, Math.max(0, ((j ? S.prog - .13 : S.prog) - jak) * 3.2)); wariancja += d[o] ** 2 + d[o + 1] ** 2; }
    faleCpu.mss[j] = wariancja / N / N;
    for (let y = 0; y < 33; y++) for (let x = 0; x < 33; x++) for (let k = 0; k < 4; k++) { let w = 0; for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) w += d[((j + CASCADES) * N * N + ((y & 31) * 8 + b) * N + (x & 31) * 8 + a) * 4 + k]; d[(2 * CASCADES * N * N + (33 + y) * N + j * 33 + x) * 4 + k] = w / 64; }
  }
  const mapa = new THREE.DataArrayTexture(d, N, N, 2 * CASCADES + 1); Object.assign(mapa, { name: 'Ocean FFT — przesunięcie, stok i piana', type: THREE.FloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  const ring = { wagi: uniform(new THREE.Vector3()), fazy: CASCADE_SIZES.map(() => uniform(new THREE.Vector2())), ile: 0 };
  return { kod: { mapa }, ring, klatkaRingu(x, y, wys, t, obroty) { ring.wagi.value.set(zas(wys, 14000, 26000), zas(wys, 1500, 3200), zas(wys, 160, 420)); CASCADE_SIZES.forEach((L, i) => { const c = Math.cos(obroty[i]), s = Math.sin(obroty[i]); ring.fazy[i].value.set(faza(x * c + y * s, L), faza(y * c - x * s, L)); }); } };
}
faleCpu.mss = [];
