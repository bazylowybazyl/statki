// Latarnie jednego okresu planu miasta ringu 21 (moduł czysty: bez three i DOM). Plan powtarza się po obwodzie, więc
// lista powstaje RAZ i obowiązuje na całym ringu. Rozstaw jest ten sam co w `transport21.js` (partia „Latarnie”):
// jedna para na odcinek ulicy szerokiej co najmniej 24 m i dłuższy niż 35 m, na wiaduktach pojedyncza w osi.
//
// Siatka: komórka planu → [początek, liczba] w `indeks`, dalej numery lamp. Lampa jest wpisana do każdej komórki,
// której dotyka jej zasięg, więc punkt czyta tylko własną komórkę. Wzdłuż s plan zawija się co `PLAN_TN.L`.
import { PLAN_TN as P } from './dzielnice21.js';

export const SIATKA_LAMP = Object.freeze({ okres: P.L, krok: 64, nx: P.L / 64, ny: P.W / 64, zasieg: 46, klosz: 10.3 });

const mod = (a, b) => a - Math.floor(a / b) * b;

/** `drogi` — rekordy planu po 12 liczb, `wygas` — odcinki przy semaforach bez zwykłej latarni (`planSwiatel21`). */
export function lampyPlanu21(drogi, wygas = null) {
  const lampy = [];
  for (let j = 0; j < drogi.length; j += 12) {
    const w = drogi[j + 8] / 2, pas = drogi[j + 9], most = drogi[j + 10] & 1;
    if (w < 12 || (most && pas !== 0) || (!most && w === 21 && wygas?.[j / 12])) continue;
    const ds = drogi[j + 3] - drogi[j], dt = drogi[j + 4] - drogi[j + 1], dl = Math.sqrt(ds * ds + dt * dt);
    if (!(dl > 35)) continue;
    const skala = pas === 0 ? 1.32 : 1, h = (drogi[j + 2] + drogi[j + 5]) * .5 + SIATKA_LAMP.klosz * skala;
    for (let str = -1; str <= 1; str += 2) {
      const y = pas === 0 ? 0 : w * .961 * str;
      lampy.push(mod(drogi[j + 11] - dt * y / dl, P.L), (drogi[j + 1] + drogi[j + 4]) * .5 + ds * y / dl, h, skala);
      if (pas === 0) break;
    }
  }
  return siatkaLamp(new Float32Array(lampy));
}

/** Listy komórek dla lamp (s, t, h, moc). */
export function siatkaLamp(lampy) {
  const { krok, nx, ny, zasieg } = SIATKA_LAMP, n = lampy.length / 4, ile = new Uint32Array(nx * ny);
  const komorki = (i, f) => {
    const s = lampy[4 * i], t = lampy[4 * i + 1];
    const y0 = Math.max(0, Math.floor((t - zasieg) / krok)), y1 = Math.min(ny - 1, Math.floor((t + zasieg) / krok));
    const x0 = Math.floor((s - zasieg) / krok), x1 = Math.floor((s + zasieg) / krok);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f(y * nx + mod(x, nx));
  };
  let razem = 0, maks = 0;
  for (let i = 0; i < n; i++) komorki(i, (c) => { ile[c]++; razem++; });
  const indeks = new Uint32Array(2 * nx * ny + Math.max(1, razem));
  for (let c = 0, od = 2 * nx * ny; c < nx * ny; c++) {
    indeks[2 * c] = od;
    od += ile[c];
    if (ile[c] > maks) maks = ile[c];
  }
  for (let i = 0; i < n; i++) komorki(i, (c) => { indeks[indeks[2 * c] + indeks[2 * c + 1]++] = i; });
  return { lampy, indeks, n, razem, maks };
}

// Światło latarni: jedno źródło na słup (dwa klosze ±3 m). Ten sam wzór liczy karta (`src/3d/ringStocznia/swiatloRingu.js`).
export const LATARNIA = Object.freeze({ moc: 5.5, rdzen: 8, stozekOd: -.35, stozekDo: .25 });

const gladko = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Lustro procesora: natężenie latarni w punkcie planu (s, t, h) o normalnej (ns, nt, nz). Testy i dobór barw dali. */
export function swiatloLatarniCpu({ lampy, indeks }, s, t, h, ns, nt, nz) {
  const { krok, nx, ny, zasieg } = SIATKA_LAMP, y = Math.floor(t / krok);
  if (y < 0 || y >= ny) return 0;
  const c = y * nx + mod(Math.floor(s / krok), nx);
  let E = 0;
  for (let i = indeks[2 * c], k = i + indeks[2 * c + 1]; i < k; i++) {
    const o = 4 * indeks[i];
    let ds = lampy[o] - s;
    ds -= P.L * Math.round(ds / P.L);
    const dt = lampy[o + 1] - t, dh = lampy[o + 2] - h, d = Math.sqrt(ds * ds + dt * dt + dh * dh), x = d / zasieg;
    if (x >= 1) continue;
    const okno = (1 - x * x) ** 2, q = d / LATARNIA.rdzen, m = 1 / Math.max(d, .1);
    E += lampy[o + 3] * LATARNIA.moc * okno / (1 + q * q) * Math.max(0, (ds * ns + dt * nt + dh * nz) * m)
      * gladko(LATARNIA.stozekOd, LATARNIA.stozekDo, dh * m);
  }
  return E;
}
