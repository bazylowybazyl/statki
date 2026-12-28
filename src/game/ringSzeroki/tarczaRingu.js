// TARCZA NAD LĄDEM (czysta): błona napięta na klamrach od rowka w dolnej ścianie po okap portu. Nie ma barwy ani światła i niczego nie zatrzymuje,
// widać ją tylko wtedy, gdy coś przez nią przelatuje. Tu jej kształt i wykrywanie przelotów, obraz fali: `src/3d/ringSzeroki/konstrukcjaTarcza.js`.
import { miedzyKlamrami, rytmKonstrukcji } from './konstrukcja.js';
import { gesta } from './konstrukcjaBufor.js';

/** Przekrój przy klamrze: (z, bok) km. Między klamrami błona wisi o `ZWIS` niżej. */
const PROFIL = [[-149, -9.6], [-147, -15.5], [-139.5, -25], [-124, -34.8], [-101, -42.6], [-75, -45.2], [-49, -42.6], [-26, -34], [-10.5, -23.5], [-5.5, -14.5], [-4.6, -8]];
const ZWIS = 5000, Z0 = -149000, Z1 = -4600, KROK = 800, N = Math.floor((Z1 - Z0) / KROK) + 1;
/** Bok błony co `KROK` od dolnej ściany. */
const BOKI = (() => { const P = gesta(PROFIL, false, 40), t = new Float64Array(N + 1); let k = 1; for (let i = 0; i <= N; i++) { const z = Math.min(-4.6, (Z0 + i * KROK) / 1000); while (k < P.length - 1 && P[k][0] < z) k++; const a = P[k - 1], b = P[k], f = Math.min(1, Math.max(0, (z - a[0]) / ((b[0] - a[0]) || 1))); t[i] = (a[1] + (b[1] - a[1]) * f) * 1000; } return t; })();

/** `k` — { r, kat } obręczy. */
export function tarczaRingu(k) {
  const R = rytmKonstrukcji(k.r), w = new Float64Array(3), poprzednio = new WeakMap(), kolejka = Array.from({ length: 6 }, () => ({ s: 0, b: 0, z: 0, promien: 0, nb: 0, nz: 0, ns: 0 })); let ile = 0;
  /** Bok błony w [w[0] = droga, w[1] = z] → w[2]; NaN poza jej zasięgiem. */
  function bok() {
    const z = w[1]; if (!(z > Z0 && z < Z1)) { w[2] = NaN; return; } const f = (z - Z0) / KROK, i = Math.floor(f), b = BOKI[i] + (BOKI[i + 1] - BOKI[i]) * (f - i), q = miedzyKlamrami((w[0] - R.s0) / R.krok), d = Math.min(1, Math.max(0, (-6000 - b) / 39200)); w[2] = b + ZWIS * Math.sqrt(Math.sin(Math.PI * q)) * d * d ** .3;
  }
  function przejscie(s, b, z, promien) {
    if (ile >= kolejka.length) return; const e = kolejka[ile++]; e.s = s; e.z = z; e.promien = promien; w[0] = s; w[1] = z; bok(); e.b = w[2];
    // normalna z różnic: (wzdłuż, bok, z)
    w[0] = s + 500; bok(); const ds = w[2]; w[0] = s - 500; bok(); const s2 = (ds - w[2]) / 1000; w[0] = s; w[1] = Math.min(Z1 - 1, z + 500); bok(); const dz = w[2], z2 = w[1]; w[1] = Math.max(Z0 + 1, z - 500); bok(); const g = (dz - w[2]) / (z2 - w[1]), d = Math.sqrt(1 + s2 * s2 + g * g); e.ns = -s2 / d; e.nb = 1 / d; e.nz = -g / d;
  }
  return {
    kolejka, get ile() { return ile; }, wyzeruj() { ile = 0; },
    bok(s, z) { w[0] = s; w[1] = z; bok(); return w[2]; },
    /** Ciało `klucz` (obiekt) stoi w (x, y, z) od środka planety w osiach sceny. Przelot przez błonę od poprzedniego wywołania trafia do kolejki. */
    sledz(klucz, x, y, z, promien) {
      let p = poprzednio.get(klucz); if (!p) { p = new Float64Array([NaN, 0, 0, 0]); poprzednio.set(klucz, p); }
      const b = Math.sqrt(x * x + y * y) - k.r; if (b > 0 || b < -70000 || z > Z1 || z < Z0) { p[0] = NaN; return; }
      const s = (k.kat - Math.atan2(y, x)) * k.r; w[0] = s; w[1] = z; bok(); const d = b - w[2], bylo = p[0], ds = s - p[1];
      if (bylo * d < 0 && Math.abs(ds) < 8000 && Math.abs(z - p[3]) < 8000) { const f = bylo / (bylo - d); przejscie(p[1] + ds * f, b, p[3] + (z - p[3]) * f, promien); }
      p[0] = d; p[1] = s; p[2] = b; p[3] = z;
    }
  };
}
