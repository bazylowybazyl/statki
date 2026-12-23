// Próbny lodowy olbrzym z dwoma piętrami: sprawdza, że graf sceny jest wspólny (`tests/olbrzymy.test.mjs`, `olbrzym-gra.mjs --profil proba`).
// Nie jest planetą gry. Uran i Neptun dostaną własne pliki.
export const PROFIL_PROBY = {
  id: 'proba', przeplyw: 'jupiter',
  // Metan rzadko i wysoko, pod nim gładka, prawie pełna pokrywa siarkowodoru.
  pokrywa: { jasnosc: [0.4, 0.7], wierzch: [2, 14], grubosc: [2, 7], gestosc: 0.2, krycie: [0.45, 0.7, 0.2], kleby: [2, 0.8],
    spokoj: 0.5, skale: [240, 30], warp: [20, 4] },
  pietra: [{ wierzch: -38, spod: -60, faluje: 4, krycie: 1, gestosc: 0.3, barwa: [0.34, 0.62, 0.72], zMapy: 0, skala: 320 }],
  gaz: { skala: 24, rozpraszanie: [0.0014, 0.0034, 0.0062], pochlanianie: [0.0085, 0.0011, 0.0003], barwa: [0.8, 0.95, 1],
    mgla: { od: 10, do: 50, gestosc: 0.0015, barwa: [0.75, 0.93, 1] } },
  swiatlo: { niebo: [0.1, 0.18, 0.22], wglab: [14, 44, 60], podPokrywa: 0.75 },
  okrety: { zGory: [0.6, 0.85, 0.95], zDolu: [0.25, 0.45, 0.55] }
};
