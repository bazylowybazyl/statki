// ============================================================
// ŚWIATŁO ODBITE OD CIAŁ (dane czyste: bez three, DOM i okna) — POŚWIATA PLANETY na kadłubach okrętów nowej gry
// (`src/3d/okretySzkielet/swiatloKadluba.js`, zadanie 2026-12-14 „wygląd kadłuba AAA”).
// Barwa = albedo sferyczne ciała (liniowo) — ile i w jakiej barwie ciało oddaje światła Słońca: Ziemia błękitno-biała
// (oceany, chmury), Mars rdzawy, Jowisz płowy… Jasność poświaty liczy hak z fazy (ile oświetlonej półkuli widać z okrętu)
// i kąta bryłowego ciała. Ciało bez wpisu — `ALBEDO_DOMYSLNE` (szara skała jak Luna).
// ============================================================

export const ALBEDO_CIAL = Object.freeze({
  mercury: Object.freeze([0.12, 0.11, 0.10]),
  venus: Object.freeze([0.78, 0.70, 0.52]),
  earth: Object.freeze([0.28, 0.36, 0.52]),
  mars: Object.freeze([0.36, 0.20, 0.11]),
  jupiter: Object.freeze([0.52, 0.45, 0.34]),
  saturn: Object.freeze([0.54, 0.47, 0.32]),
  uranus: Object.freeze([0.42, 0.58, 0.62]),
  neptune: Object.freeze([0.26, 0.36, 0.62]),
  moon: Object.freeze([0.12, 0.115, 0.11])
});
export const ALBEDO_DOMYSLNE = Object.freeze([0.12, 0.12, 0.12]);

/** Albedo ciała po id / nazwie (małe litery) albo domyślne. */
export function albedoCiala(p) {
  const kandydaci = typeof p === 'string' ? [p] : [p?.id, p?.name, p?.label];
  for (const k of kandydaci) {
    const s = String(k || '').trim().toLowerCase();
    if (ALBEDO_CIAL[s]) return ALBEDO_CIAL[s];
  }
  return ALBEDO_DOMYSLNE;
}
