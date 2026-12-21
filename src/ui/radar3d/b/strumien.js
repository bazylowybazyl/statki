// ============================================================
// RADAR 3D · B — STRUMIEŃ RUCHU (moduł czysty): który neutralny leci INACZEJ niż ruch wokół niego.
//
// Przy ringu setka statków leci wzdłuż pasów w obie strony. Radar rysuje ten strumień spokojniej, a statek lecący w poprzek
// albo wyraźnie szybciej — pełną jasnością i większy: tak wypada z tłumu, zanim misja go oznaczy.
//
// JAK LICZY. Ruch sąsiadów to OŚ, nie strzałka (pasy lecą w obie strony), więc kierunek wchodzi podwojonym kątem: (cos 2φ,
// sin 2φ). Suma sąsiadów i ich średnia prędkość leżą w rzadkiej siatce świata wokół okrętu — każdy statek dokłada się
// płynnie do czterech węzłów i tak samo z nich czyta, bez siebie samego. Wynik zmienia się więc płynnie z ruchem (bez
// migania) i nie zależy od obrotu kamery. Gdzie sąsiadów mało (statek zszedł z pasów), brakujących zastępuje średnia całego
// zasięgu. Koszt liniowy, bez pamięci między klatkami i bez alokacji.
// ============================================================

/** Węzłów siatki na bok (od −zasięg do +zasięg). */
const W = 9;
/** Tylu sąsiadów opisuje strumień w miejscu; brakujących do tej liczby zastępuje średnia zasięgu. */
const SASIEDZI = 6;
/** Od tylu statków w ruchu (bez samego badanego) w zasięgu w ogóle jest strumień, pełna pewność przy drugiej liczbie. */
const RUCH = 5, RUCH_PELNY = 11;
/** Wolniejszy statek [j/s] stoi: nie buduje strumienia i nie odstaje. */
export const V_RUCHU = 25;

const gladko = (a, b, v) => { const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return t * t * (3 - 2 * t); };

export function utworzStrumien() {
  const C = new Float64Array(W * W), S = new Float64Array(W * W), N = new Float64Array(W * W), V = new Float64Array(W * W);
  return {
    /**
     * n statków: (px, py) — położenie względem okrętu [j.], (vx, vy) — prędkość [j/s] (układ świata), liczy[i] — czy należy do
     * ruchu (neutralny statek). out[i] — jak bardzo odstaje: 0 leci ze strumieniem, 1 w poprzek albo dwa razy szybciej.
     */
    policz(n, px, py, vx, vy, liczy, zasieg, out) {
      C.fill(0); S.fill(0); N.fill(0); V.fill(0);
      const k = (W - 1) / (2 * zasieg);
      let Cz = 0, Sz = 0, Nz = 0, Vz = 0;
      for (let przebieg = 0; przebieg < 2; przebieg++) {
        for (let i = 0; i < n; i++) {
          if (przebieg) out[i] = 0;
          if (!liczy[i]) continue;
          const v2 = vx[i] * vx[i] + vy[i] * vy[i];
          if (v2 < V_RUCHU * V_RUCHU) continue;
          const gx = (px[i] + zasieg) * k, gy = (py[i] + zasieg) * k;
          const ix = gx <= 0 ? 0 : gx >= W - 1 ? W - 2 : Math.floor(gx), iy = gy <= 0 ? 0 : gy >= W - 1 ? W - 2 : Math.floor(gy);
          const tx = Math.min(1, Math.max(0, gx - ix)), ty = Math.min(1, Math.max(0, gy - iy)), a = iy * W + ix;
          const w0 = (1 - tx) * (1 - ty), w1 = tx * (1 - ty), w2 = (1 - tx) * ty, w3 = tx * ty;
          const c2 = (vx[i] * vx[i] - vy[i] * vy[i]) / v2, s2 = 2 * vx[i] * vy[i] / v2, v = Math.sqrt(v2);
          if (!przebieg) {
            Cz += c2; Sz += s2; Nz++; Vz += v;
            C[a] += w0 * c2; C[a + 1] += w1 * c2; C[a + W] += w2 * c2; C[a + W + 1] += w3 * c2;
            S[a] += w0 * s2; S[a + 1] += w1 * s2; S[a + W] += w2 * s2; S[a + W + 1] += w3 * s2;
            N[a] += w0; N[a + 1] += w1; N[a + W] += w2; N[a + W + 1] += w3;
            V[a] += w0 * v; V[a + 1] += w1 * v; V[a + W] += w2 * v; V[a + W + 1] += w3 * v;
            continue;
          }
          // odczyt: cztery węzły w całości (sąsiedztwo ~dwóch oczek), bez własnego wkładu
          if (Nz - 1 <= RUCH) continue;
          const obok = N[a] + N[a + 1] + N[a + W] + N[a + W + 1] - 1, brak = obok < SASIEDZI ? (SASIEDZI - obok) / (Nz - 1) : 0;
          const ile = Math.max(obok, SASIEDZI);
          const c = C[a] + C[a + 1] + C[a + W] + C[a + W + 1] - c2 + brak * (Cz - c2), s = S[a] + S[a + 1] + S[a + W] + S[a + W + 1] - s2 + brak * (Sz - s2);
          const sr = (V[a] + V[a + 1] + V[a + W] + V[a + W + 1] - v + brak * (Vz - v)) / ile, dl = Math.sqrt(c * c + s * s);
          // zgodność osi sąsiadów (1 — wszyscy na jednej prostej) i kąt od niej: cos 2δ, 1 — wzdłuż, −1 — w poprzek
          const zgodni = gladko(0.4, 0.7, dl / ile), osi = dl > 1e-6 ? (c * c2 + s * s2) / dl : 1;
          const wPoprzek = zgodni * gladko(0.15, 0.85, 1 - osi), szybciej = sr > 1 ? gladko(1.6, 2.1, v / sr) : 0;
          out[i] = Math.max(wPoprzek, szybciej) * gladko(RUCH, RUCH_PELNY, Nz - 1);
        }
      }
      return out;
    }
  };
}
