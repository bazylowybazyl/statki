// Teren budowy po locie Iglicy. W środku rastra wypada próbka dokładnie
// w punkcie przyziemienia. Jak w pozostałej budowie wysokości służą do
// pomiaru stoku i oświetlenia gruntu, a drogi leżą na płaszczyźnie.
import { probka, smooth, TAU } from '../../src/game/planeta21/pole.js';
import { cieploGruntu, pokrycieLasu, pole, wilgocGruntu, zwarcie } from '../../src/game/planeta21/pokrycie.js';
import { czyWoda } from '../../src/okrety-szkielet/przyziemienie.js';
import { uvToDir } from '../../src/3d/planetGen/planetGenPlace.js';
import { skanuj } from '../ladowanie-cytadeli/skaner.js';
import { POKRYCIE, ukladMiejsca } from './miejscePlanety.js';

// Albedo sRGB bez wypieczonego światła. Zieleń i siano odpowiadają barwaLaki
// z trawa.js, a proporcję wyznaczają te same plamy co przy siewie źdźbeł.
const WODA = [44, 69, 72], PIASEK = [176, 142, 96], SKALA = [121, 111, 97], SNIEG = [214, 224, 232];

export function mapaLadowiska(p, { lon, lat }, size = 769, cellM = 20) {
  const skan = skanuj(p, zwarcie, lon, lat);
  if (skan.powod) throw new Error(skan.powod);
  const dir = uvToDir(lon / TAU, lat / Math.PI + 0.5);
  const { gora, wschod, polnoc } = ukladMiejsca(dir);
  const bok = size * cellM, extentKm = bok / 1000, pol = (size - 1) / 2;
  const n = size * size, height = new Float32Array(n), cover = new Uint8Array(n);
  const albedo = new Uint8ClampedArray(n * 4), pokrycie = new Uint8Array(n * 4);
  const s = {};
  for (let j = 0; j < size; j++) {
    // Rzut stycznej na glob jak w przesunKierunek, bez wektorów na każdy
    // teksel. Wiersz zero leży na północy. Wschód nie ma składowej Y.
    const y = (pol - j) * cellM, X = p.R * gora[0] + y * polnoc[0];
    const Y = p.R * gora[1] + y * polnoc[1], Z = p.R * gora[2] + y * polnoc[2];
    for (let i = 0; i < size; i++) {
      const x = (i - pol) * cellM, xx = X + x * wschod[0], zz = Z + x * wschod[2];
      probka(p, Math.atan2(zz, -xx), Math.atan2(Y, Math.sqrt(xx * xx + zz * zz)), s);
      const k = j * size + i, o = 4 * k;
      height[k] = s.h;
      if (czyWoda(s)) {
        cover[k] = POKRYCIE.WODA;
        albedo.set(WODA, o);
        continue;
      }
      const wilgoc = wilgocGruntu(s), susza = s.susza - s.oaza;
      const rosnie = s.teren >= 9 && s.brt >= 0.0016 && s.lodowiec <= 0.27 && s.snieg <= 0.82;
      const las = rosnie ? pokrycieLasu(p, s, wilgoc) : 0;
      const laka = rosnie ? smooth(0.22, 0.48, cieploGruntu(s)) * wilgoc *
        (1 - smooth(0.1, 0.76, susza)) * (1 - s.tundra) : 0;
      pokrycie[o] = Math.round(255 * laka * (1 - 0.46 * las));
      pokrycie[o + 1] = Math.round(255 * las);
      cover[k] = las > 0.6 ? POKRYCIE.LAS : las > 0.18 ? POKRYCIE.ZAROSLA : laka > 0.1 ? POKRYCIE.LAKA : POKRYCIE.PIASEK;
      const grunt = s.snieg > 0.55 || s.lodowiec > 0.25 ? SNIEG : s.skalna > 0.3 || s.h > 1650 ? SKALA : PIASEK;
      const siano = laka && smooth(0.42, 0.76, 0.11 + 0.78 * (pole(p, s, 7) * 0.6 + pole(p, s, 8) * 0.4) + susza * 0.65);
      albedo[o] = grunt[0] * (1 - laka) + (63 + 71 * siano) * laka;
      albedo[o + 1] = grunt[1] * (1 - laka) + (100 + 19 * siano) * laka;
      albedo[o + 2] = grunt[2] * (1 - laka) + (42 + 24 * siano) * laka;
    }
  }
  for (let k = 0; k < n; k++) {
    const x = k % size;
    const dx = (height[x < size - 1 ? k + 1 : k] - height[x ? k - 1 : k]) / (2 * cellM);
    const dy = (height[k < n - size ? k + size : k] - height[k < size ? k : k - size]) / (2 * cellM);
    const skala = 127 / Math.sqrt(dx * dx + dy * dy + 1);
    pokrycie[4 * k + 2] = Math.round(128 - dx * skala);
    pokrycie[4 * k + 3] = Math.round(128 + dy * skala);
  }
  const miejsce = { dir, biome: skan.biom, heightM: Math.round(skan.wysokosc), latDeg: lat * 180 / Math.PI, skan,
    map: { seed: 21, extentKm } };
  return { size, cellM, extentKm, height, cover, albedo, pokrycie, miejsce, srodek: { mx: bok / 2, my: bok / 2, odSrodka: 0 } };
}
