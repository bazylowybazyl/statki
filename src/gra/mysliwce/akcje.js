// NOWA GRA — AKCJE MYŚLIWCÓW (lista czysta, kształt wpisu jak w `src/gra/akcje.js`). Słowa użytkownika (2026-12-15):
// „myśliwce i bombowce klawisz Z” — Z jak w starej grze: start z hangarów Atlasa → ESKORTA → ATAK → POWRÓT → ESKORTA…
// J — klawisz deweloperski: wroga eskadra 6 km przed dziobem (kocioł bez wrogiego nosiciela).
export const AKCJE_MYSLIWCOW = Object.freeze([
  { id: 'mysliwce.z', nazwa: 'Myśliwce: start / eskorta / atak / powrót', rodzaj: 'edge', klawisze: ['KeyZ'] },
  { id: 'mysliwce.wrog', nazwa: 'Wroga eskadra przed dziobem (deweloperski)', rodzaj: 'edge', klawisze: ['KeyJ'] }
]);
