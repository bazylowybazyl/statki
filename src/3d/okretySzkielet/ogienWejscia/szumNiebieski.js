// Szum niebieski 64 × 64 (void-and-cluster, Ulichney 1993): przesunięcie startu marszu w sąsiednich pikselach. Wzór IGN z tej samej
// roli układał się w ogniu w widoczną kratkę kropek. Czysty moduł, liczony raz w workerze (ok. 0,1 s), zawsze ten sam wynik.
export const BOK_SZUMU = 64;

/** → Uint8Array BOK² z rangami 0…255. Kafelek bez szwów. */
export function szumNiebieski(bok = BOK_SZUMU) {
  const n = bok * bok, r = 9, okno = [], E = new Float64Array(n), jest = new Uint8Array(n), ranga = new Int32Array(n);
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) okno.push(x, y, Math.exp(-(x * x + y * y) / (2 * 1.9 * 1.9)));
  const zmien = (p, z) => {
    const px = p % bok, py = (p - px) / bok;
    jest[p] = z > 0 ? 1 : 0;
    for (let i = 0; i < okno.length; i += 3) E[((py + okno[i + 1] + bok) % bok) * bok + (px + okno[i] + bok) % bok] += z * okno[i + 2];
  };
  const skrajny = co => {                     // co = 1: najciaśniejsze skupisko, 0: największa dziura
    let naj = -1, w = co ? -Infinity : Infinity;
    for (let i = 0; i < n; i++) if (jest[i] === co && (co ? E[i] > w : E[i] < w)) { w = E[i]; naj = i; }
    return naj;
  };
  let s = 1, ile = 0;
  while (ile < n >> 3) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; const p = (s >>> 8) % n; if (!jest[p]) { zmien(p, 1); ile++; } }
  for (let i = 0; i < 4 * n; i++) { const a = skrajny(1); zmien(a, -1); const b = skrajny(0); zmien(b, 1); if (a === b) break; }
  const start = jest.slice(), E0 = E.slice();
  for (let i = ile - 1; i >= 0; i--) { const p = skrajny(1); zmien(p, -1); ranga[p] = i; }
  jest.set(start); E.set(E0);
  for (let i = ile; i < n; i++) { const p = skrajny(0); zmien(p, 1); ranga[p] = i; }
  return Uint8Array.from(ranga, v => Math.floor(v * 256 / n));
}
