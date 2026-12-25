// PALMA NOVA: SZYLDY PÓŁŚWIATKA (moduł czysty). Neony wiszą na modułach muru „neon” z zestawu, więc stoją tam, gdzie mur, także po nowym eksporcie.
import { NEONY } from '../../data/reklamyMiastaB.js';

const los = (i, z) => { const q = Math.sin(i * 127.1 + z * 311.7) * 43758.5453; return q - Math.floor(q); };
/**
 * `zestaw` — wynik `wczytajZestaw`: { modele, egzemplarze }. Szyld bierze co drugi moduł muru, najwyżej dwa na wejście, i zawsze wychodzi przed jego lico. Litery 11–23 m: z kanału, z trzech kilometrów, mają kilka pikseli.
 * → [{ p, prawo, przod, t, barwa, pion, wys }] w ramie miasta.
 */
export function szyldyZapadliska({ modele, egzemplarze: E }, prog = .5) {
  const wy = []; let nr = 0; for (let i = 0; i < E.n; i++) {
    const m = modele[E.model[i]]; if (!/^mur_neon_/.test(m.id)) continue; const k = nr++; if (los(k, 1) > prog) continue; const o = i * 16, D = E.dane, qz = D[o + 6], qw = D[o + 7], c = 1 - 2 * qz * qz, s = 2 * qw * qz, sk = D[o + 8], B = m.poziomy[0].pudlo, lico = B[4] * D[o + 9];      // w grze lico modułu patrzy ku +Y osi modelu
    const os = (x, y, z) => [D[o] + (x * c - y * s) * 1, D[o + 1] + (x * s + y * c) * 1, D[o + 2] + z], przod = [-s, c, 0], prawo = [-c, -s, 0], ile = los(k, 4) > .45 ? 2 : 1, grupa = Math.floor(los(Math.floor(k / 3), 2) * NEONY.length);
    for (let j = 0; j < ile; j++) { const [t, barwa, pion] = NEONY[(grupa + j * 5) % NEONY.length], wys = pion ? 11 + 5 * los(k, 7 + j) : 15 + 8 * los(k, 7 + j), x = (j ? 1 : -1) * (26 + 52 * los(k, 9 + j)) * sk * (ile > 1 ? 1 : los(k, 3) * 1.4 - .7); wy.push({ p: os(x, lico + 1.4, -38 - 56 * los(k, 11 + j)), prawo, przod, t, barwa, pion: !!pion, wys }); }
  }
  return wy;
}
