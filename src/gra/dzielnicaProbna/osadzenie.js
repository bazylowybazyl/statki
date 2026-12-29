// OSADZENIE KWARTAŁU NA TARASACH w osiach próbnej dzielnicy (czyste). Oba kwartały mają jedne osie, jedną pulę modeli i jedno pole światła, a dzieli je aleja szeroka na 3 km.
//   • Obręcz zawija się: 5,5 km od środka osi posadzka leży 2,3 m wyżej, a na dachu kwartału łuk jest o pół metra krótszy. Dostaje to każdy punkt.
//   • Pole światła buildera zna tylko płaskie miasto. Każdy taras ma w nim więc własne miejsce obok innych, jak wycięty i położony na stole arkusz, a wysokość liczy się od jego ulicy.
import { SRODEK, SRODEK_T } from '../../game/dzielnicaProbna/miejsce.js';

const DX = SRODEK_T[0] - SRODEK[0], DY = SRODEK_T[1] - SRODEK[1];
/** Miejsce poziomu (0 — dół, 1…4 — tarasy, 5 — dach) na mapie światła [m]: środek kwartału ląduje tutaj. Mapa sięga ±6144 m, a dzielnica zajmuje jej środek. */
export const ARKUSZE = Object.freeze([[-200, -4450], [-4850, 3320], [-2600, 3320], [-400, 3320], [1750, 3320], [3850, 3320]].map(Object.freeze));
/** `r` — promień obręczy, `dz` — podstawa kwartału nad poziomem dzielnicy, `poziomy` — wysokości [0, 140, …]. */
export function osadzenie({ r, dz, poziomy }) {
  const naOsie = (x, y, z, w, o) => { const X = x + DX, h = z + dz; w[o] = X * (1 - h / r); w[o + 1] = y + DY; w[o + 2] = h + X * X / (2 * r); }, t = [0, 0, 0];
  const punkt = (q) => { naOsie(q.x, q.y, q.z, t, 0); return { ...q, x: t[0], y: t[1], z: t[2] }; };
  return {
    r, dz, poziomy, punkt,
    /** Tablica x, y, z w miejscu. `z0` — dodatek do wysokości. */
    tablica(p, z0 = 0) { for (let i = 0; i < p.length; i += 3) naOsie(p[i], p[i + 1], p[i + 2] + z0, p, i); return p; },
    /** Ta sama rzecz na mapie światła. `poziom` −1 to dół. */
    wSwietle: (q) => { const a = ARKUSZE[q.poziom + 1]; return { ...q, x: q.x + a[0], y: q.y + a[1], z: q.z - poziomy[q.poziom + 1] }; },
    naMape: (x, y, poziom) => { const a = ARKUSZE[poziom + 1]; return [x + a[0], y + a[1]]; },
    /** Dla shadera: o ile przesunąć punkt osi dzielnicy na mapę światła i progi wysokości, od których zaczyna się następny poziom. */
    arkusze: ARKUSZE.map((a, i) => [a[0] - DX + DX * (poziomy[i] + dz) / r, a[1] - DY, -(poziomy[i] + dz)]), progi: poziomy.slice(1).map((h, i) => (h + poziomy[i]) / 2)
  };
}

/**
 * Bloki pola światła, w których naprawdę jest grunt: { nr bloku }. Pole samo zakłada je 60 m wokół każdej lampy, a za krawędzią tarasu jest powietrze i nie ma czego oświetlać.
 * `czesci` — grunt z `spakujGrunt` przed osadzeniem, `naMape(x, y, poziom)` → [x, y] na mapie światła, `S` — `SIATKA` pola.
 */
export function blokiSwiatla(czesci, naMape, S) {
  const w = new Set(), dodaj = (x, y) => { const i = Math.floor((x - S.X0) / S.BLOK), j = Math.floor((y - S.X0) / S.BLOK); if (i >= 0 && j >= 0 && i < S.BLOKOW && j < S.BLOKOW) w.add(j * S.BLOKOW + i); };
  for (const { p, idx, poziom } of czesci) {
    const m = new Float64Array(p.length / 3 * 2); for (let i = 0; i < p.length / 3; i++) { const [x, y] = naMape(p[3 * i], p[3 * i + 1], poziom); m[2 * i] = x; m[2 * i + 1] = y; dodaj(x, y); }
    // Wielki trójkąt trawnika potrafi przykryć blok, w którym nie ma żadnego rogu.
    for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [2 * idx[t], 2 * idx[t + 1], 2 * idx[t + 2]], n = Math.ceil(Math.max(Math.abs(m[a] - m[b]), Math.abs(m[a + 1] - m[b + 1]), Math.abs(m[a] - m[c]), Math.abs(m[a + 1] - m[c + 1]), Math.abs(m[b] - m[c]), Math.abs(m[b + 1] - m[c + 1])) / 32); if (n > 1) for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n; dodaj(m[a] + (m[b] - m[a]) * u + (m[c] - m[a]) * v, m[a + 1] + (m[b + 1] - m[a + 1]) * u + (m[c + 1] - m[a + 1]) * v); } }
  } return w;
}
