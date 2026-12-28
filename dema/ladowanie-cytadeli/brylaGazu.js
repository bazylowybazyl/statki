// Sekcja tunelu w metrach, +Z od osłony ku koronie. Niezależna od LOD kamery.
import { Data3DTexture, Matrix4, Vector3 } from 'three/webgpu';

export const N = 64, NZ = 96, DX = 9, POD = 16;
export const KOMORKI = N * N * NZ;

// Kolumny zamknięte między pierwszym i ostatnim przecięciem z powierzchnią
// w pozie lotu. Pomijamy osobne, ruchome płaty. Zostają otwory na wyloty.
export function brylaGazu(model) {
  const dane = new Uint8Array(KOMORKI * 4);
  const dol = new Float32Array(N * N).fill(Infinity);
  const gora = new Float32Array(N * N).fill(-Infinity);
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), macierz = new Matrix4();
  const klapy = new Set(model.M.klapy.map(k => k.nazwa));
  const kadlub = model.grupa.getObjectByName('cytadela LOD1') ?? model.grupa;
  model.grupa.updateWorldMatrix(true, true);
  const odw = model.grupa.matrixWorld.clone().invert();
  function trojkat() {
    const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 1e-7) return;
    const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x) - 1e-6));
    const x1 = Math.min(N - 1, Math.max(a.x, b.x, c.x) + 1e-6);
    const y0 = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) - 1e-6));
    const y1 = Math.min(N - 1, Math.max(a.y, b.y, c.y) + 1e-6);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = ((x - a.x) * cy - (y - a.y) * cx) / det;
      const v = ((y - a.y) * bx - (x - a.x) * by) / det;
      if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
      const z = a.z + (b.z - a.z) * u + (c.z - a.z) * v;
      const i = y * N + x;
      dol[i] = Math.min(dol[i], z);
      gora[i] = Math.max(gora[i], z);
    }
  }
  const doSiatki = new Matrix4().makeScale(1 / DX, 1 / DX, 1 / DX)
    .setPosition(N / 2 - 0.5, N / 2 - 0.5, POD - 0.5).multiply(odw);
  kadlub.traverse(o => {
    // Pole opływu liczymy z bryły bazowej, bez ozdobnego poszycia galerii.
    if (!o.isMesh || o.userData.elewacja) return;
    for (let rodzic = o; rodzic; rodzic = rodzic.parent) if (klapy.has(rodzic.name)) return;
    macierz.multiplyMatrices(doSiatki, o.matrixWorld);
    const p = o.geometry.attributes.position, indeks = o.geometry.index?.array;
    const liczba = indeks ? indeks.length : p.count;
    for (let j = 0; j < liczba; j += 3) {
      a.fromBufferAttribute(p, indeks ? indeks[j] : j).applyMatrix4(macierz);
      b.fromBufferAttribute(p, indeks ? indeks[j + 1] : j + 1).applyMatrix4(macierz);
      c.fromBufferAttribute(p, indeks ? indeks[j + 2] : j + 2).applyMatrix4(macierz);
      trojkat();
    }
  });
  for (let i = 0; i < dol.length; i++) {
    const koniec = Math.min(NZ - 1, Math.floor(gora[i] + 0.499999));
    for (let z = Math.max(0, Math.ceil(dol[i] - 0.499999)); z <= koniec; z++)
      dane[4 * (i + z * N * N)] = 255;
  }
  // Rozkład pędu tuż za dyszami z manifestu Iglicy. Kanał G dla
  // hamulców, B dla napędu na koronie. Oba zespoły są osiowe.
  function wyloty(lista, kanal) {
    for (const { p, d, r } of lista) {
      const znak = Math.sign(d[2]);
      for (let z = 0; z < NZ; z++) {
        const s = ((z + 0.5 - POD) * DX - p[2]) * znak;
        if (s < 0 || s > 7 * DX) continue;
        const szer = r + s * 0.19;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const X = (x + 0.5 - N / 2) * DX - p[0], Y = (y + 0.5 - N / 2) * DX - p[1];
          const w = Math.exp(-(X * X + Y * Y) / (szer * szer) - s / 22);
          const j = 4 * (x + y * N + z * N * N);
          if (w > 0.17) dane[j] = 0;
          dane[j + kanal] = Math.max(dane[j + kanal], Math.round(255 * w));
        }
      }
    }
  }
  wyloty(model.dysze.hamulce, 1);
  wyloty(model.dysze.naped, 2);
  const mapa = new Data3DTexture(dane, N, N, NZ);
  mapa.name = 'Iglica — kadłub i dysze';
  mapa.needsUpdate = true;
  return mapa;
}
