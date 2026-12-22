// Pole do lotu i fizyki. Układ geograficzny jest wspólny z mapami Sol.
import { dopasujPole, R_MARSA, rzekiMarsa, siatkaMarsa } from './marsDane.js';
import { AMPLITUDY, przygotujPole } from './pole.js';
import { PROFIL_MARSA, PROFIL_MARSA_BLEKIT } from './profilMarsa.js';
import { RAZY, rozpakujRzezbe } from './rzezbaPomiaru.js';
import { CIALA_LOTU } from './uklad.js';

// Kształty od 5 km wzwyż pochodzą z pomiaru, więc największe oktawy szumu prawie milkną.
const AMPLITUDY_MARSA = AMPLITUDY.map((a, i) => a * ([0, 0.05, 0.4][i] ?? 1));

/** Wszystko, od czego zależą shadery Marsa: wymiary, cechy i profil, bez danych. */
export const opisMarsa = (niebo = 'pylowe') => ({ w: 2048, h: 1024, R: R_MARSA, graniePomiaru: true, amplitudy: AMPLITUDY_MARSA,
  szczyt: CIALA_LOTU.mars.szczyt, profil: niebo === 'blekitne' ? PROFIL_MARSA_BLEKIT : PROFIL_MARSA });

// `bufor` to mars_lot.bin (siatka 10 km), `drobny` to mars_rzezba.bin (2,6 km i lustra jezior w kraterach).
// Bez drugiego pliku pole działa na samej siatce, z jeziorami z pierwszego.
export function poleMarsa(bufor, drobny = null, niebo = 'pylowe') {
  const opis = opisMarsa(niebo), { w, h } = opis, n = w * h;
  if (bufor.byteLength !== 5*n) throw new Error('Niepełne dane powierzchni Marsa');
  const d = siatkaMarsa(bufor.slice(0, 3*n), w, h);
  const p = przygotujPole(d, R_MARSA, 21);
  dopasujPole(p, d.extra);
  p.graniePomiaru = opis.graniePomiaru;
  p.profil = opis.profil;
  if (!drobny) {
    // Osobna tablica, żeby przy wysyłaniu do fizyki nie kopiować też pliku źródłowego.
    p.jeziora = new Uint16Array(bufor.slice(3*n));
    return p;
  }
  const { rzezba, lustra } = rozpakujRzezbe(drobny);
  p.rzezba = rzezba;
  p.jeziora = lustra;
  p.amplitudy = opis.amplitudy;
  p.szczyt = opis.szczyt;
  p.zliczenia = rzekiMarsa(p);
  zgodneNiecki(p);
  return p;
}

// Pole pod jeziorem i wokół niego to średnia drobnej warstwy. Bez tego brzeg widziany z daleka
// (samo pole) leżałby gdzie indziej niż ten z bliska.
function zgodneNiecki({ w, h, mapa, suche, jeziora, rzezba }) {
  const przy = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 0; x < w; x++) {
    if (!jeziora[y * w + x]) continue;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) przy[(y + b) * w + (x + a + w) % w] = 1;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    // Wartość 255 to źródło oazy z pustyń Planety 21. Mars ma jeziora z pomiaru.
    if (suche[4 * i + 3] === 255) suche[4 * i + 3] = 254;
    if (!przy[i]) continue;
    let suma = 0;
    for (let b = 0; b < RAZY; b++) for (let a = 0; a < RAZY; a++) {
      suma += rzezba.wys[(RAZY * y + b) * rzezba.w + RAZY * x + a];
    }
    mapa[4 * i] = suma / (RAZY * RAZY);
  }
}
