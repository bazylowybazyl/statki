// Tablice, które z pola planety idą na kartę. Czysty rachunek bez karty i strony, więc przy zmianie planety w locie robi go
// worker (`src/gra/planeta21/pole.worker.js`), a na ekranie ładowania wątek strony.
import { DataUtils } from 'three/src/extras/DataUtils.js';
import { BIAS } from '../../src/game/planeta21/rzezbaPomiaru.js';
import { dalej } from './dorzecza.js';

// Wysokości drobnego pomiaru są wielokrotnością 8 m, więc przeliczenie na half float to odczyt z tablicy.
export function rzezbaKarty({ wys }) {
  const NAJNIZEJ = -1024, kody = new Uint16Array(4224);
  for (let i = 0; i < kody.length; i++) kody[i] = DataUtils.toHalfFloat(8 * i + NAJNIZEJ - BIAS);
  const dane = new Uint16Array(wys.length);
  for (let i = 0; i < dane.length; i++) dane[i] = kody[(wys[i] - NAJNIZEJ) >> 3];
  return dane;
}

// Wysokość nad lustrem wody. Głębia oceanu nie może ściągać średniej w mipach ani zamieniać wybrzeża w nasłoneczniony klif.
function pasmaKarty({ mapa }) {
  const dane = new Uint16Array(mapa.length / 4);
  for (let i = 0; i < dane.length; i++) dane[i] = DataUtils.toHalfFloat(Math.max(0, mapa[4 * i]));
  return dane;
}

export function daneKarty(p) {
  // `wspolna`: tę samą teksturę wypełnia już zestaw reguł planety.
  const pasma = p.rzezba?.wspolna ? null : p.rzezba ? rzezbaKarty(p.rzezba) : pasmaKarty(p);
  if (p.stoki) return { pasma };
  // Górne bity R mieszczą szerokość rzeki na końcu odcinka. Dziewięć prób
  // najbliższego koryta nadal potrzebuje tylko po jednym odczycie.
  const odcinki = new Uint8Array(p.rzeki);
  for (let j = 0; j < odcinki.length; j += 4) {
    if (odcinki[j + 2]) odcinki[j] += 4 * (p.rzeki[4 * dalej(p, j / 4) + 2] || odcinki[j + 2]);
  }
  // Drugi kanał na Marsie mieści zwierciadła kraterów. Nie zajmujemy
  // kolejnego miejsca na teksturę w materiale z wodą i chmurami.
  let poziomy = p.poziomy;
  if (p.jeziora) {
    poziomy = new Float32Array(2 * p.w * p.h);
    for (let i = 0; i < p.jeziora.length; i++) {
      poziomy[2*i] = p.poziomy[i];
      poziomy[2*i+1] = p.jeziora[i];
    }
  }
  return { pasma, odcinki, poziomy };
}
