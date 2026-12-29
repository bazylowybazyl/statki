// Granice sadzy w jednostkach promienia żaru. Indeks, pudła i fragment
// muszą objąć także skrajne wychylenie szumu na blasze.
export const PROG_SADZY = 0.9, PELNA_SADZA = 0.54, KONIEC_SADZY = 1.3, SKAZA = 0.05;
export const ZASIEG_SADZY = KONIEC_SADZY / (1 - SKAZA);

// Wspólne dla wszystkich okrętów modelu. Środek oderwania w P0 jest znany
// z mocowań, więc przy budowie geometrii można już wybrać sąsiednie blachy.
// Numer obiektu mieści się w 14 bitach (limit OBJ_MAT w partia.js).
export const BITY_OBIEKTU = 14;
export const MASKA_OBIEKTU = (1 << BITY_OBIEKTU) - 1;
export const promienWyrwy = rozmiar => Math.min(124, Math.max(22, rozmiar * 0.78));

export function sasiedziWyrw(M, A) {
  const n = M.n, C = M.srodek;
  if (n > MASKA_OBIEKTU + 1) throw new RangeError('Zbyt wiele obiektów w indeksie wyrw');
  const start = new Uint32Array(n + 1), lista = [];
  // Przekroje wzdłuż kadłuba ograniczają liczbę testów odległości przy wczytywaniu.
  const pasy = new Map(), widziany = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const koniec = Math.floor(A[i * 6 + 3] / 48);
    for (let k = Math.floor(A[i * 6] / 48); k <= koniec; k++) {
      if (!pasy.has(k)) pasy.set(k, []);
      pasy.get(k).push(i);
    }
  }
  for (let o = 0; o < n; o++) {
    start[o] = lista.length;
    if (M.typ[o] !== 0) continue;
    const x = C[o * 3], y = C[o * 3 + 1], z = C[o * 3 + 2];
    const r = promienWyrwy(M.rozmiar[o]) * ZASIEG_SADZY, koniec = Math.floor((x + r) / 48);
    for (let k = Math.floor((x - r) / 48); k <= koniec; k++) {
      const pas = pasy.get(k);
      if (!pas) continue;
      for (let j = 0; j < pas.length; j++) {
        const i = pas[j];
        if (i === o || widziany[i] === o + 1) continue;
        widziany[i] = o + 1;
        const b = i * 6;
        const dx = Math.max(0, A[b] - x, x - A[b + 3]);
        const dy = Math.max(0, A[b + 1] - y, y - A[b + 4]);
        const dz = Math.max(0, A[b + 2] - z, z - A[b + 5]);
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r * r) continue;
        // Dwa górne bity oznaczają pas wyrwy (brzeg, środek, rdzeń).
        const sila = d2 < 0.36 * r * r ? 3 : d2 < 0.68 * r * r ? 2 : 1;
        lista.push(i | (sila << BITY_OBIEKTU));
      }
    }
  }
  start[n] = lista.length;
  return { start, lista: Uint16Array.from(lista) };
}
