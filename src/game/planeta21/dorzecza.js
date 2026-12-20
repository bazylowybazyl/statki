// Spływ D8 z wypieku podaje odbiorcę, również na zalanych progach.
// Kolejność topologiczna pozwala wybrać najwyższą odnogę każdej
// rzeki oraz ustalić jeden poziom dla wszystkich ramion przy zbiegu.
import { DRAIN_CODE_STEP, drainFlowDecode, drainFlowEncode } from '../../data/formatTerenu.js';

export const PROG = drainFlowEncode(110);
const potok = drainFlowEncode(26);
export const STREFA = 0.145;

export function dorzecza({ width: w, height: h, data }, mapa, rzeki) {
  const n = w * h, odbiorca = new Int32Array(n).fill(-1);
  const ile = new Uint8Array(n), kolejnosc = new Int32Array(n);
  const odnoga = new Int32Array(n).fill(-1), szczyt = new Float32Array(n);
  for (let i = w; i < n - w; i++) {
    const k = Math.round(data[4 * i] / DRAIN_CODE_STEP) - 1;
    if (k < 0) continue;
    const dx = k % 3 - 1, dy = Math.floor(k / 3) - 1, x = i % w;
    const j = i + dy * w + (x + dx + w) % w - x;
    odbiorca[i] = j;
    ile[j]++;
    szczyt[i] = mapa[4 * i];
  }
  let koniec = 0;
  for (let i = w; i < n - w; i++) if (odbiorca[i] >= 0 && !ile[i]) kolejnosc[koniec++] = i;
  for (let a = 0; a < koniec; a++) {
    const i = kolejnosc[a], j = odbiorca[i];
    if (odbiorca[j] < 0) continue;
    if (--ile[j] === 0) kolejnosc[koniec++] = j;
    const inny = odnoga[j];
    if (inny < 0 || szczyt[i] + 4 * data[4 * i + 1] > szczyt[inny] + 4 * data[4 * inny + 1]) {
      odnoga[j] = i;
      szczyt[j] = Math.max(szczyt[i], mapa[4 * j]);
    }
  }

  // W górach pokazujemy również mniejsze zlewnie. W górę dokładamy
  // tylko główną odnogę, w dół domykamy ciek aż do morza.
  const ciek = ile.fill(0);
  for (let a = 0; a < koniec; a++) {
    const i = kolejnosc[a], q = data[4 * i + 1];
    if (!ciek[i] && (q >= PROG || q >= potok && szczyt[i] > 1700)) {
      for (let b = i; b >= 0 && !ciek[b]; b = odnoga[b]) ciek[b] = 1;
    }
    if (ciek[i]) ciek[odbiorca[i]] = 1;
  }
  const poziomy = new Float32Array(n);
  const poziom = z => {
    const t = Math.min(1, Math.max(0, (z - 400) / 2500));
    return Math.max(0, z - Math.min(0.22 * z, 38 + 275 * t * t * (3 - 2 * t)) - 12);
  };
  for (let a = 0; a < koniec; a++) {
    const i = kolejnosc[a];
    if (!ciek[i]) continue;
    const j = 4 * i, z = mapa[j], q = data[j + 1];
    const k = Math.round(data[j] / DRAIN_CODE_STEP) - 1;
    rzeki[j] = k % 3;
    rzeki[j + 1] = Math.floor(k / 3);
    rzeki[j + 2] = q < PROG ? Math.min(6, Math.max(1, Math.round(Math.sqrt(drainFlowDecode(q)) * 0.56)))
      : Math.min(29, Math.max(7, Math.round(Math.sqrt(drainFlowDecode(q)) * 0.46)));
    // Dolny półbajt 15 jest wolny (skręt mieści się w 0..14).
    // Oznacza początek cieku bez dopływu, z małym oczkiem źródlanym.
    rzeki[j + 3] = odnoga[i] < 0 ? 127 : 119;
    poziomy[i] = poziom(z);
    const ujscie = odbiorca[i];
    if (odbiorca[ujscie] < 0) {
      // Pod wodą przedłużamy spadek do dna, bez ponownego
      // wynurzenia na nierównościach linii brzegowej.
      const z = mapa[4 * ujscie];
      poziomy[ujscie] = z < 0 ? z * 0.45 : poziom(z);
    }
  }
  // Rozcięcie progów w dół rzeki. Wracając od ujścia utrzymujemy
  // minimalny spadek nawet na rozległym dnie dawnej niecki.
  for (let a = 0; a < koniec; a++) {
    const i = kolejnosc[a], j = odbiorca[i];
    if (ciek[i]) poziomy[j] = Math.min(poziomy[j], Math.max(0, poziomy[i] - 0.5));
  }
  for (let a = koniec - 1; a >= 0; a--) {
    const i = kolejnosc[a];
    if (ciek[i]) poziomy[i] = Math.max(poziomy[i], Math.max(0, poziomy[odbiorca[i]]) + 0.5);
  }
  return poziomy;
}

export function dalej(p, i) {
  const x = i % p.w, dx = p.rzeki[4 * i] - 1, dy = p.rzeki[4 * i + 1] - 1;
  return i + dy * p.w + (x + dx + p.w) % p.w - x;
}

// Mniejsze meandry na odcinku między węzłami. Obwiednia wraz
// z pochodną schodzi do zera przy obu końcach krzywej.
export const ZAKOLA = [[24.3, 0.0113, 0.31], [78.7, 0.0032, 0.73], [208.4, 0.00081, 1.15], [583.1, 0.00024, 1.81]];
export const fazaZakola = (i, w) => (i % w * 73 + Math.floor(i / w) * 31) % 251;
export function zakole(kod, t, faza) {
  const a = (kod & 15) === 15 ? 0 : (kod & 15) - 7, b = 7 - (kod >> 4);
  let m = 0;
  for (let i = 0; i < ZAKOLA.length; i++) {
    const z = ZAKOLA[i];
    m += z[1] * Math.sin(z[0] * t + faza * z[2]);
  }
  return ((a + (b - a) * t) / 7 + Math.sin(t * Math.PI * 2) * 0.2) * t * (1 - t) + m * (1 - (2 * t - 1) ** 6) ** 2;
}

export function skret(kod, t, ziarno) {
  const a = (kod & 15) === 15 ? 0 : (kod & 15) - 7, b = 7 - (kod >> 4), kat = t * Math.PI * 2;
  let m = 0, dm = 0;
  for (let i = 0; i < ZAKOLA.length; i++) {
    const z = ZAKOLA[i], faza = z[0] * t + ziarno * z[2];
    m += z[1] * Math.sin(faza);
    dm += z[0] * z[1] * Math.cos(faza);
  }
  const u = 2 * t - 1, e = 1 - u ** 6;
  return dm * e * e - m * 24 * e * u ** 5 + ((a + (b - a) * t) / 7 + Math.sin(kat) * 0.2) * (1 - 2 * t)
    + ((b - a) / 7 + Math.cos(kat) * 0.4 * Math.PI) * t * (1 - t);
}

export function naRzece(p, i, t) {
  const j = 4 * i, u = p.rzeki[j] - 1, v = p.rzeki[j + 1] - 1;
  const faza = fazaZakola(i, p.w);
  const m = zakole(p.rzeki[j + 3], t, faza), dm = skret(p.rzeki[j + 3], t, faza);
  const lat = ((Math.floor(i / p.w) + 0.5 + t * v + u * m) / p.h - 0.5) * Math.PI;
  const lon = (i % p.w + 0.5 + t * u - v * m) * 2 * Math.PI / p.w;
  return { lon, lat, kurs: Math.atan2((u - v * dm) * Math.cos(lat), v + u * dm) };
}
