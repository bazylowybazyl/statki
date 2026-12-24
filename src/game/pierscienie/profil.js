// ============================================================
// PROFIL PIERŚCIENI (moduł czysty): z wiersza `src/data/pierscienie.js` do tablicy „promień → ile materii, jaka barwa”.
//
// Ta sama tablica zasila dysk na karcie (tekstura 1D), cień na planecie, gęstość brył i zderzenia w workerze fizyki.
// `krycie` = 1 − exp(−tau) zamiast samego tau: średnia krycia w mipmapach jest prawdziwą średnią tego, co widać, a średnia
// tau zamykałaby z daleka wąskie szczeliny. Losowość tylko z ziarna wiersza, więc strona i worker liczą to samo.
// ============================================================

/** Próbki profilu Saturna: 8192 na 70 700 km prawdziwych, czyli ok. 2 km w grze. */
export const PROBKI = 8192;
/** Największe krycie w tablicy (tau ≈ 5,3): dalej dysk i tak jest nieprzezroczysty, a logarytm zostaje skończony. */
export const KRYCIE_MAX = 0.995;

const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Hasz całkowity → 0…1 (ten sam wynik w każdym środowisku, bez sinusów). */
export function hasz(ziarno, n) {
  let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(ziarno | 0, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const szum = (z, x) => { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f); return (hasz(z, i) * (1 - t) + hasz(z, i + 1) * t) * 2 - 1; };

/** Drobne pasma: suma oktaw o okresach od `od` do `dokad` [km]; ostre grzbiety, bo pasma mają wyraźne brzegi. */
function pasemka(z, km, od, dokad) {
  let s = 0, w = 0, a = 1, k = 0;
  for (let okres = od; okres >= dokad; okres *= 0.47, k++) {
    const v = szum(z + k * 101, km / okres);
    s += a * (k % 2 ? Math.sign(v) * Math.sqrt(Math.abs(v)) : v);
    w += a; a *= 0.86;
  }
  return s / w * 1.7;
}

/**
 * Profil planety: { n, od, dokad, krycie, bryly, barwa } — promienie `od`, `dokad` w PROMIENIACH planety.
 * krycie[i] = 1 − exp(−tau) prostopadle do dysku, bryly[i] = część materii w bryłach, barwa[3i…] = albedo liniowe.
 */
export function zbudujProfil(w, n = PROBKI) {
  const krycie = new Float32Array(n), bryly = new Float32Array(n), barwa = new Float32Array(n * 3);
  const krok = (w.dokad - w.od) / n, z = w.ziarno | 0, S = w.strefy;
  for (let i = 0; i < n; i++) {
    const km = w.od + (i + 0.5) * krok;
    let tau = 0, br = 0, waga = 0, r = 0, g = 0, b = 0, zm = 0;
    for (const s of S) {
      // brzeg strefy ma stałe 25 km, żeby granice B i Cassiniego były ostre z daleka
      const u = gladko(s.od - 12, s.od + 13, km) * (1 - gladko(s.dokad - 12, s.dokad + 13, km));
      if (!(u > 0)) continue;
      const t = Math.min(1, Math.max(0, (km - s.od) / (s.dokad - s.od)));
      tau += u * (s.tau[0] + (s.tau[1] - s.tau[0]) * t);
      br += u * s.bryly; zm += u * s.zmiennosc; waga += u;
      r += u * s.barwa[0]; g += u * s.barwa[1]; b += u * s.barwa[2];
    }
    if (waga > 0) { br /= waga; zm /= waga; r /= waga; g /= waga; b /= waga; }
    // dwie skale: szerokie pasy (setki km) i cienkie pasemka (do 3 km), razem w wykładniku, więc tau nie schodzi poniżej zera
    const szeroko = pasemka(z, km, 1900, 240), drobno = pasemka(z + 7000, km, 170, 3);
    tau *= Math.exp(zm * (1.15 * szeroko + 0.9 * drobno));
    let dodane = 0;
    for (const p of w.pasma) {
      const d = Math.abs(km - p[0]) / (p[1] * 0.5);
      if (d < 1.4) dodane = Math.max(dodane, p[2] * (1 - gladko(0.82, 1.18, d)) * (1 + 0.22 * drobno));
    }
    for (const f of w.fale) {
      const d = km - f[0];
      if (d < 0 || d > f[1]) continue;
      // fala gęstości od rezonansu: im dalej, tym krótsza i słabsza
      const x = d / f[1], faza = (d / f[2]) * (1 + 1.8 * x) * Math.PI * 2;
      tau *= 1 + f[3] * Math.min(1, d / f[2]) * (1 - x) * (1 - x) * Math.sin(faza);
    }
    for (const p of w.przerwy) tau *= gladko(0.9, 1.1, Math.abs(km - p[0]) / (p[1] * 0.5));
    if (dodane > tau) { if (!(waga > 0)) { r = 0.45; g = 0.42; b = 0.38; } if (dodane > 0.06) br = Math.max(br, 0.85); tau = dodane; }
    if (km < w.od + 2 * krok || km > w.dokad - 2 * krok) tau = 0;
    krycie[i] = Math.min(KRYCIE_MAX, 1 - Math.exp(-Math.max(0, tau)));
    bryly[i] = w.pyl ? 0 : br;
    // jaśniejsze pasma są gęstsze i trochę chłodniejsze, rzadkie cieplejsze i ciemniejsze
    const j = Math.max(0.35, 1 + 0.46 * drobno * zm + 0.3 * szeroko * zm), c = 0.07 * szeroko;
    barwa[i * 3] = Math.max(0, r * j * (1 - c * 0.4)); barwa[i * 3 + 1] = Math.max(0, g * j); barwa[i * 3 + 2] = Math.max(0, b * j * (1 + c));
  }
  return { n, od: w.od / w.promienKm, dokad: w.dokad / w.promienKm, krycie, bryly, barwa };
}

/** Wartość z tablicy w promieniu `r` [promienie planety], liniowo między próbkami; poza zakresem 0. */
export function zTablicy(p, tab, r) {
  const x = (r - p.od) / (p.dokad - p.od) * p.n - 0.5;
  if (!(x > 0) || x >= p.n - 1) return 0;
  const i = Math.floor(x), f = x - i;
  return tab[i] * (1 - f) + tab[i + 1] * f;
}
/** Krycie prostopadłe 0…1 i grubość optyczna w promieniu `r`. */
export const krycieW = (p, r) => zTablicy(p, p.krycie, r);
export const tauW = (p, r) => -Math.log(1 - krycieW(p, r));
/** Gęstość brył 0…~5: grubość optyczna samej materii w bryłach. */
export const tauBryl = (p, r) => tauW(p, r) * zTablicy(p, p.bryly, r);
