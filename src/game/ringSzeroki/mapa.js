// Mapa lądu z wypieku (`scripts/ring-teren/`): wysokość po erozji, lustra jezior i mórz, zlewnie i rzeki.
// Jedna na stronę i jedna w rdzeniu. Strona wczytuje plik, worker dostaje te same tablice jednym rozkazem.
// Moduł czysty. Węzeł co 512 jednostek siatki (`JEDN`), okres po obwodzie bez szwu.

/** Obwód ma 2²⁵ jednostek (ok. 1,26 m). Każda komórka szumu to potęga dwójki, więc adresy są całkowite. */
export const ILE_JEDN = 2 ** 25, WEZEL = 512;
/** Wysokość w pliku: 16 bitów, krok 40 cm od −600 m (splajn i tak wygładza węzły). */
export const KROK_H = .4, ZERO_H = -600;
/** Rzeki: kratka 8 × 8 węzłów, odcinek = 8 liczb [x0, y0, x1, y1 w jednostkach, pół szerokości 0 i 1, lustro 0 i 1 w m]. */
export const KRATKA_RZEK = 8, ODCINEK = 8;

let mapa = null;
export function ustawMapeLadu(m) { mapa = m; }
export function mapaLadu() {
  if (!mapa) throw new Error('Ląd ringu bez mapy: najpierw ustawMapeLadu()');
  return mapa;
}
export const jestMapaLadu = () => mapa !== null;

/**
 * m = { nx, ny, x0, h: Uint16Array(nx · ny), bajt: Uint8Array(nx · ny), poziomy: Float32Array(16),
 *       kratki: Uint32Array(ile + 1), odnosniki: Uint32Array, xy: Int32Array(4 · n), wz: Float32Array(4 · n), kx, ky }
 * `bajt`: młodsze 4 bity — numer lustra (0 brak), starsze — bliskość morza albo jeziora (15 w wodzie, 0 od trzech węzłów).
 */
export function pustaMapa(nx, ny, x0 = 0) {
  return { nx, ny, x0, h: new Uint16Array(nx * ny), bajt: new Uint8Array(nx * ny), poziomy: new Float32Array(16),
    kx: Math.ceil(nx / KRATKA_RZEK), ky: Math.ceil(ny / KRATKA_RZEK), kratki: null, odnosniki: null, xy: null, wz: null };
}

const ZNAK = 0x3144414c;
/** Plik mapy: nagłówek, lustra, kratki, odnośniki, odcinki rzek, potem wysokości jako błąd przewidywania z trzech sąsiadów. */
export function spakujMape(m) {
  const n = m.nx * m.ny, il = m.xy.length / 4, g = new Int32Array([ZNAK, m.nx, m.ny, m.x0, m.kx, m.ky, m.odnosniki.length, il]);
  const roznice = new Uint8Array(2 * n);
  for (let y = 0; y < m.ny; y++) for (let x = 0; x < m.nx; x++) {
    const i = y * m.nx + x, a = x ? m.h[i - 1] : 0, b = y ? m.h[i - m.nx] : 0, c = x && y ? m.h[i - m.nx - 1] : 0;
    const e = (m.h[i] - (x && y ? a + b - c : a + b)) & 65535, z = e < 32768 ? e << 1 : ((65536 - e) << 1) - 1;      // znak w najmłodszym bicie
    roznice[i] = z & 255; roznice[n + i] = z >> 8 & 255;
  }
  const czesci = [g, m.poziomy, m.kratki, m.odnosniki, m.xy, m.wz, m.bajt, roznice], out = new Uint8Array(czesci.reduce((s, q) => s + q.byteLength, 0));
  let k = 0;
  for (const q of czesci) { out.set(new Uint8Array(q.buffer, q.byteOffset, q.byteLength), k); k += q.byteLength; }
  return out;
}

export function rozpakujMape(bufor) {
  const g = new Int32Array(bufor, 0, 8);
  if (g[0] !== ZNAK) throw new Error('Mapa lądu ringu: zły plik');
  const m = pustaMapa(g[1], g[2], g[3]), n = m.nx * m.ny;
  let k = 32;
  const wez = (T, ile) => { const q = new T(bufor.slice(k, k + ile * T.BYTES_PER_ELEMENT)); k += q.byteLength; return q; };
  m.kx = g[4]; m.ky = g[5];
  m.poziomy = wez(Float32Array, 16);
  m.kratki = wez(Uint32Array, m.kx * m.ky + 1);
  m.odnosniki = wez(Uint32Array, g[6]);
  m.xy = wez(Int32Array, 4 * g[7]);
  m.wz = wez(Float32Array, 4 * g[7]);
  m.bajt = wez(Uint8Array, n);
  const r = new Uint8Array(bufor, k, 2 * n), h = m.h, nx = m.nx;
  for (let y = 0, i = 0; y < m.ny; y++) for (let x = 0; x < nx; x++, i++) {
    const z = r[i] | r[n + i] << 8, e = z & 1 ? -(z + 1 >> 1) : z >> 1, a = x ? h[i - 1] : 0, b = y ? h[i - nx] : 0;
    h[i] = x && y ? a + b - h[i - nx - 1] + e : a + b + e;
  }
  return m;
}
