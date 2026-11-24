// src/3d/starLook.js
//
// BARWY TARCZY GWIAZDY UKŁADU (układy gwiezdne, 2026-11-24): wpis rejestru niesie barwy sRGB tarczy
// (`star.color` { core, mid, rim } — `src/data/starSystems.js`, klasy `src/game/sector/sectorStars.js`), a graf słońca
// (`planet3d.assets.tsl.js`, 'sun' / 'sunCorona') — barwy HDR strojone na Słońcu gry (`SUN_COLORS`). Gwiazda innej
// klasy dostaje barwy Słońca przesunięte o stosunek swojej barwy do barwy Słońca w każdym kanale (liniowo), z jasnością
// (luminancją) każdej barwy jak u Słońca — próg bloomu, korona i strojenie zostają, zmienia się odcień. Gwiazda G
// (barwy jak `SOL_SYSTEM.star.color`) = dokładnie `SUN_COLORS`. Moduł czysty (bez three i DOM) — strona, worker, testy.

/** Barwy tarczy Słońca gry (sRGB) — punkt odniesienia (`SOL_SYSTEM.star.color`). */
export const SOL_DISK = Object.freeze({ core: '#ffe88a', mid: '#ffbe3b', rim: '#ff8c1a' });

/** Barwy Słońca gry w grafie (kopia `SUN_COLORS` z `planet3d.assets.tsl.js` — test pilnuje równości). */
export const SOL_SUN_COLORS = Object.freeze({
  dark: Object.freeze([0.45, 0.09, 0.02]),
  mid: Object.freeze([1.05, 0.38, 0.07]),
  hot: Object.freeze([1.55, 0.88, 0.25]),
  limb: Object.freeze([1.0, 0.6, 0.4]),
  chromo: Object.freeze([1.0, 0.38, 0.12]),
  glow: Object.freeze([1.0, 0.72, 0.42])
});

const RATIO_MIN = 0.05;
const RATIO_MAX = 8;

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** '#rrggbb' → [r, g, b] liniowo (0…1); błędny napis → null. */
export function hexToLinear(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [srgbToLinear(((n >> 16) & 255) / 255), srgbToLinear(((n >> 8) & 255) / 255), srgbToLinear((n & 255) / 255)];
}

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// Barwa `base` (Słońce) przesunięta o stosunek `hex` / `ref` w kanałach, luminancja jak `base`.
function shift(base, hex, ref) {
  const a = hexToLinear(hex);
  const b = hexToLinear(ref);
  if (!a || !b) return [base[0], base[1], base[2]];
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const r = b[i] > 1e-6 ? a[i] / b[i] : RATIO_MAX;
    out[i] = base[i] * Math.min(RATIO_MAX, Math.max(RATIO_MIN, r));
  }
  const k = lum(base) / Math.max(1e-6, lum(out));
  for (let i = 0; i < 3; i++) out[i] *= k;
  return out;
}

const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();

/**
 * Barwy grafu słońca dla barw tarczy gwiazdy `{ core, mid, rim }` (sRGB): { dark, mid, hot, limb, chromo, glow } —
 * tablice [r, g, b] liniowe HDR. Brak barw albo barwy Słońca → kopia `SOL_SUN_COLORS` (bit w bit).
 * Mapowanie: plazma chłodna ← brzeg tarczy (`rim`), środkowa ← `mid`, gorąca ← środek (`core`); brzeg tarczy i
 * chromosfera ← `rim`, poświata korony ← `mid`. Brzeg tarczy po przesunięciu ma najjaśniejszy kanał 1 (mnożnik).
 */
export function starSunColors(disk) {
  const S = SOL_SUN_COLORS;
  const copy = (c) => [c[0], c[1], c[2]];
  if (!disk || (same(disk.core, SOL_DISK.core) && same(disk.mid, SOL_DISK.mid) && same(disk.rim, SOL_DISK.rim))) {
    return { dark: copy(S.dark), mid: copy(S.mid), hot: copy(S.hot), limb: copy(S.limb), chromo: copy(S.chromo), glow: copy(S.glow) };
  }
  const limb = shift(S.limb, disk.rim, SOL_DISK.rim);
  const lmax = Math.max(limb[0], limb[1], limb[2], 1e-6);
  return {
    dark: shift(S.dark, disk.rim, SOL_DISK.rim),
    mid: shift(S.mid, disk.mid, SOL_DISK.mid),
    hot: shift(S.hot, disk.core, SOL_DISK.core),
    limb: [limb[0] / lmax, limb[1] / lmax, limb[2] / lmax],
    chromo: shift(S.chromo, disk.rim, SOL_DISK.rim),
    glow: shift(S.glow, disk.mid, SOL_DISK.mid)
  };
}
