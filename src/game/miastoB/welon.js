// PALMA NOVA: ŹRÓDŁO WELONU (czyste: bez three, DOM i okna). Nad dużą Ziemią miasto stoi na wyspach bez dachu, więc wodospad ma własne źródło za
// granią wzgórz: dwie pompy, dwa ramiona ze słupem wody i misę, z której wargi spada Welon. Nad Planetą 21 woda dalej spada z dachu miasta i źródła
// nie ma: jego modele (`welon_*` w zestawie) odpadają wszędzie tam, gdzie pyta się o `maZrodloWelonu`.
//
// Kształt: `scripts/blender/tor21/miasto-b/welon/ksztalt.py`. Liczby dla gry (`welon.json`) zapisuje stamtąd `zestaw.py zapisz`.

import { ZASIEG_MIASTA } from './uklad.js';

/** Czy Welon nad tym ringiem ma własne źródło: tak, gdy ring ma szeroki ląd, a miasto płaskie wyspy bez dachu. */
export const maZrodloWelonu = (orbita) => !!orbita?.ladRingu;
/** Czy to model źródła: nad Planetą 21 takich egzemplarzy nie ma. */
export const modelZrodla = (id) => id.startsWith('welon_');

/** Bryły miasta znikają 60 km od niego, a woda nie. Nad Planetą 21 Welon ma wtedy za sobą dach, tutaj zostałby sam w powietrzu, więc gaśnie razem z misą. */
export const welonBezMisy = (odleglosc) => odleglosc >= ZASIEG_MIASTA;

const TAU = 2 * Math.PI;
/**
 * Wirniki pomp i obręczy w ramionach, w kształcie źródła ruchu z `park.js` (`ruchome.js`): idy, ile(id), chwila(t), pozaTeraz(id, nr, wy).
 * `W` — `wirniki` z `welon.json`: { id, p: [x, g, h], os, bok, skala, okres [s, ze znakiem] }. Model pompy ma oś w −Y, obręczy w +Z.
 */
export function utworzWirniki(W) {
  const wg = new Map(); let czas = 0;
  for (const q of W) { const [a, b, c] = q.os, [x, y, z] = q.bok, w = { ...q, w: [b * z - c * y, c * x - a * z, a * y - b * x], doPrzodu: q.id.startsWith('welon_wirnik') }; if (wg.has(q.id)) wg.get(q.id).push(w); else wg.set(q.id, [w]); }
  return {
    idy: [...wg.keys()], ile: (id) => wg.get(id).length, chwila(t) { czas = t; },
    pozaTeraz(id, nr, wy) {
      const q = wg.get(id)[nr], f = TAU * (czas / q.okres % 1), c = Math.cos(f), s = Math.sin(f), b = q.bok, w = q.w, o = q.os; wy.x = q.p[0]; wy.g = q.p[1]; wy.h = q.p[2]; wy.skala = q.skala; wy.widac = true;
      wy.xx = b[0] * c + w[0] * s; wy.xg = b[1] * c + w[1] * s; wy.xh = b[2] * c + w[2] * s;
      if (q.doPrzodu) { wy.yx = -o[0]; wy.yg = -o[1]; wy.yh = -o[2]; wy.zx = wy.xg * wy.yh - wy.xh * wy.yg; wy.zg = wy.xh * wy.yx - wy.xx * wy.yh; wy.zh = wy.xx * wy.yg - wy.xg * wy.yx; }
      else { wy.zx = o[0]; wy.zg = o[1]; wy.zh = o[2]; wy.yx = wy.zg * wy.xh - wy.zh * wy.xg; wy.yg = wy.zh * wy.xx - wy.zx * wy.xh; wy.yh = wy.zx * wy.xg - wy.zg * wy.xx; }
      return wy;
    }
  };
}

/**
 * Metry od punktu planu do źródła Welonu, z kapsuł: łańcuchy punktów [x, g, h, promień]. Ostrożne (kapsuły są nieco grubsze od brył), w środku ujemne.
 * Reżyser kadru pyta tędy; zderzenia okrętów mają dokładne pole z modeli (`bryly21/rozrywka21.js`).
 * `licz()` czyta miejsce z `Q[0…2]` i zmniejsza `Q[3]`: liczby w tablicy, nie w argumentach, bo pytanie pada w gorącej pętli kamery.
 */
export function utworzOdZrodla(kapsuly) {
  const T = [], S = [0, 0, 0, 0], Q = new Float64Array(4); let n = 0;
  for (const L of kapsuly) for (let i = 1; i < L.length; i++) T.push(...L[i - 1], ...L[i]);
  const K = Float64Array.from(T); n = K.length / 8;
  for (let k = 0; k < 3; k++) { let a = 1e9, b = -1e9; for (let i = 0; i < 2 * n; i++) { a = Math.min(a, K[i * 4 + k] - K[i * 4 + 3]); b = Math.max(b, K[i * 4 + k] + K[i * 4 + 3]); } S[k] = (a + b) / 2; S[3] += ((b - a) / 2) ** 2; }
  S[3] = Math.sqrt(S[3]);
  const [sx, sg, sh, sr] = S;
  function licz() {
    const x = Q[0], g = Q[1], h = Q[2], a = x - sx, b = g - sg, c = h - sh, r = Q[3] + sr; if (a * a + b * b + c * c > r * r) return; let d = Q[3];
    for (let i = 0; i < n; i++) {
      const o = i * 8, ux = K[o + 4] - K[o], ug = K[o + 5] - K[o + 1], uh = K[o + 6] - K[o + 2], px = x - K[o], pg = g - K[o + 1], ph = h - K[o + 2]; let t = (px * ux + pg * ug + ph * uh) / (ux * ux + ug * ug + uh * uh + 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - t * ux, dg = pg - t * ug, dh = ph - t * uh, e = Math.sqrt(dx * dx + dg * dg + dh * dh) - (K[o + 3] + (K[o + 7] - K[o + 3]) * t); if (e < d) d = e;
    }
    Q[3] = d;
  }
  return { Q, licz };
}
