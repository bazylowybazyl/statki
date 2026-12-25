// Cyrkulacja w kanale stanowiącym część kadłuba. Oś i montaż portów pochodzą z jednego przekroju.
import { korpusRinguC } from './korpusRinguC.js';
import { korpusOrbity21, montazOrbity21 } from './orbita21.js';
import { PASY_KANALU_21 } from './ruchRingu21.js';

export function drogaMegastacji(P, rim, R, kurs, bryla, ruchome, porty, tranzyty, orbita) {
  if (orbita) {
    // Pozycje na wielkim kole są analityczne. Pula pokazuje kolejne grupy
    // wokół gracza, bez budowania po 20 tysięcy pojazdów w każdą stronę.
    const korpus = korpusOrbity21(P, R, orbita, kurs);
    const liczba = PASY_KANALU_21.grupa, okres = liczba * Math.round(orbita.obwod / PASY_KANALU_21.rozstaw / liczba);
    const krok = orbita.obwod / okres;
    ruchKanalu(liczba, krok * liczba, P, ruchome);
    return { korpus, przekroj: P, dlugosc: orbita.obwod, bryly: [], orbita, montaz: montazOrbity21(orbita),
      pula: { krok, okres: krok * liczba, luk: 0, cx: R * Math.sin(kurs), cy: -R * Math.cos(kurs) } };
  }
  const cos = Math.cos(kurs), sin = Math.sin(kurs);
  const tor = [], bryly = [];
  const korpus = korpusRinguC(P, rim, R, kurs, porty, tranzyty, bryla, bryly);
  const promien = rim + P.os;
  // Dokładny obwód i styczne. Próbki co ~203 j. dla animacji i obiegu bez przeskoku.
  const n = korpus.n * 6;
  for (let i = 0; i <= n; i++) {
    const a = i * Math.PI * 2 / n - Math.PI;
    const dx = Math.sin(a), dy = Math.cos(a), x = promien * dx, y = promien * dy - R;
    tor.push({ x: x * cos - y * sin, y: x * sin + y * cos, z: P.ruch,
      ux: dy * cos + dx * sin, uy: dy * sin - dx * cos, d: i / n * Math.PI * 2 * promien });
  }
  const dlugosc = tor.at(-1).d, liczba = Math.round(dlugosc / 1850);
  ruchKanalu(liczba, dlugosc, P, ruchome);
  return { tor, dlugosc, bryly, korpus, przekroj: P };
}

function ruchKanalu(liczba, dlugosc, P, ruchome) {
  for (const str of [-1, 1]) {
    for (let j = 0; j < liczba; j++) {
      const duzy = (j + str) % 3 === 0, dl = duzy ? 550 : (j % 2 ? 285 : 220);
      const pas = str > 0 ? PASY_KANALU_21.kosmos : PASY_KANALU_21.miasto;
      const pojazd = { pas: str * PASY_KANALU_21.bok, omega: pas.v, faza: (j + pas.faza) / liczba * dlugosc, komorka: -1 };
      function czesc(rola, a, z, sx, sy, sz, b = 0) {
        ruchome.push({ ...pojazd, rola, a: str * a, b, z: P.ruch + z, sx, sy, sz });
      }
      czesc('ruch', 0, 0, dl / 2, duzy ? 105 : 56, 38);
      czesc('okretNadbudowa', -dl * 0.28, 54, dl * 0.115, duzy ? 115 : 68, 28);
      czesc('szynaC', -dl * 0.49, 0, 26, duzy ? 122 : 78, 42);
      // Rozstaw gondoli jest stały względem kadłuba także na zakręcie.
      const gondola = duzy ? 114 : 66;
      for (const strona of [-1, 1]) {
        czesc(duzy ? 'dzwigC' : 'ramaC', -dl * .24, -12, dl * .32, 19, 29, strona * gondola);
        czesc('ruchSwiatlo', -dl * .57, -10, 11, 16, 13, strona * gondola);
        czesc('lampkaC', -dl * .27, 55, dl * .098, 6, 9, strona * (gondola + 3));
        czesc('bielC', dl * .498, 12, 8, 15, 11, strona * (gondola - 29));
      }
      if (duzy) {
        for (let k = -1; k <= 1; k++) czesc(j % 2 ? 'ladunekC' : 'magazyn', 65 + k * 113, 61, 50, 93, 34);
      } else {
        czesc('ramaC', dl * .38, 0, dl * .18, 38, 45);
        czesc('oknoC', dl * .13, 35, dl * .29, 59, 8);
      }
    }
  }
}
