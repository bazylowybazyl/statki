// Plamy roślinności w metrach sfery, wspólne dla siewu, skanera i mapy lądowiska.
import { OSIE, SKALE, smooth, szum } from './pole.js';

export function pole(p, s, i) {
  const a = OSIE[i], l = SKALE[i], t = 2 * (s.x * a[0] + s.y * a[1] + s.z * a[2]);
  return szum(p.noise, (s.x - t * a[0]) / l, (s.y - t * a[1]) / l, (s.z - t * a[2]) / l);
}

// Te same skale wilgotności i plam lasu co w materiale powierzchni.
export function zwarcie(p, s, plamy = plamyLasu(p, s)) {
  const rzadko = p.profil?.rosliny?.rzadko ?? 0;
  return smooth(0.45 + rzadko, 0.64 + rzadko, plamy + (s[2] - 0.5) * 0.47);
}

// Sama suma plam zmienia się łagodnie (najmniejsza skala 65 m), więc gęsty siew może ją interpolować.
export function plamyLasu(p, s) {
  return pole(p, s, 5) * 0.55 + pole(p, s, 6) * 0.30 + pole(p, s, 7) * 0.15
    + (pole(p, s, 2) - 0.5) * 0.54 + (pole(p, s, 3) - 0.5) * 0.33 - (pole(p, s, 4) - 0.5) * 0.26;
}

export const cieploGruntu = s => s[1] - (s.h - s[0] + Math.max(0, s[0] - 1250) * (0.35 / 1.35)) * 0.00016;
export const wilgocGruntu = s => smooth(0.17, 0.42, Math.max(s[2], s.oaza * 0.65));

export function pokrycieLasu(p, s, wilgoc, maska = zwarcie) {
  const klimat = smooth(0.34, 0.48, cieploGruntu(s)) * wilgoc * (1 - smooth(0.1, 0.46, s.susza - s.oaza)) * (1 - s.tundra);
  return klimat * Math.max(maska(p, s) * (1 - s.tundra), s.oaza * 0.63);
}
