// PALMA NOVA: LAS NA SKRAWKACH DAWNEGO MIASTA. Osiedle przecięte granicą na ścianie tarasu znika całe (`granica.js`), a grunt miasta sięga tylko części
// jego koła. Bez tego pliku zostawał tam goły pokład ringu. Las z wzgórz wchodzi więc na ścianę tak, jak pozwala obrys osiedla: siatka leży na
// dawnej płycie i kończy się pod nowym gruntem. Trójkąty trafiają do siatki stałej `grunt.js` (rodzaj 4).
import { przekrojMiasta21, rozwiniecie21, zgiecie21, PLAN_TN } from '../../game/ringStocznia/dzielnice21.js';

const OCZKO = 96, NAD_PLYTA = 2.5, POD_GRUNTEM = 6;
/** → { P: x − X0, g, h, rodzaj + brzeg; N: normalna w ramie } po trzy narożniki na trójkąt. Brzeg 0…0,45: ile zostało do krawędzi obrysu. */
export function siatkaSkrawkow(uklad, rodzaj) {
  const P = [], N = [], G = uklad.granica; if (!G) return { P, N, laty: 0 };
  const u = rozwiniecie21(uklad.orbita), p = { y: 0, z: 0, c: 1, s: 0 }; let laty = 0;
  for (const o of G.zmiany) {
    if (o.zostaje || o.palac) continue; laty++;
    const nx = Math.ceil(2 * o.a / OCZKO), ny = Math.ceil(2 * o.b / OCZKO), w = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      // punkty spoza obrysu zsuwają się na niego, więc krawędź jest gładka; sam obrys faluje o kilka procent, bo równa elipsa lasu wyglądała jak wycięta cyrklem
      let a = 1.1 * (-1 + 2 * i / nx), b = 1.1 * (-1 + 2 * j / ny); const kat = Math.atan2(b, a) + o.x, kraj = 1.01 + .035 * Math.sin(kat * 3) + .025 * Math.sin(kat * 7 + 1.3) + .018 * Math.sin(kat * 13 + 4.1), r = Math.sqrt(a * a + b * b) / kraj; if (r > 1) { a /= r; b /= r; }
      const x = o.x + a * o.a, t = Math.min(PLAN_TN.W - 4, Math.max(1, o.t + b * o.b)), f = zgiecie21(u, uklad.s0 + x); przekrojMiasta21(p, f, t, NAD_PLYTA);
      const g = PLAN_TN.brzeg - p.y, h = p.z - PLAN_TN.poziom, grunt = uklad.grunt(x, g); w.push({ x: x - uklad.X0, g, h, r, n: [0, p.s, p.c], pod: grunt !== null && grunt > h + POD_GRUNTEM });
    }
    const dodaj = (a, b, c) => { if (a.pod && b.pod && c.pod) return; const e = [b.x - a.x, a.g - b.g, b.h - a.h], q = [c.x - a.x, a.g - c.g, c.h - a.h], n = [e[1] * q[2] - e[2] * q[1], e[2] * q[0] - e[0] * q[2], e[0] * q[1] - e[1] * q[0]]; if (Math.hypot(...n) < 200) return; const v = n[1] * a.n[1] + n[2] * a.n[2] > 0 ? [a, b, c] : [a, c, b]; for (const k of v) { P.push(k.x, k.g, k.h, rodzaj + Math.min(.45, Math.max(0, 1 - k.r) * 2)); N.push(...k.n); } };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i, a = w[k], b = w[k + 1], c = w[k + nx + 2], d = w[k + nx + 1]; if (Math.min(a.r, b.r, c.r, d.r) > 1) continue; dodaj(a, b, c); dodaj(a, c, d); }
  }
  return { P, N, laty };
}
