import { BOMBY, BOMBY_LIMIT, promienFrontu } from '../okrety-szkielet/walka/bomby.js';
import { mikserLotu } from './rakiety3d.js';

const brzmienia = [];
function fx(id, ciezar, rozlegly = false) {
  const b = { id, pliki: [id], indeks: brzmienia.length, ciezar, odstep: .09, stalyTon: true, rozlegly };
  brzmienia.push(b);
  return b;
}

const SILNIKI = ['lotAtomu', 'lotPlazmy', 'lotSupernovy'];
const FALA_BOMBY = fx('fala', 3);
export const DZWIEKI_BOMB = Object.freeze({
  [BOMBY.atom.nr]: {
    B: BOMBY.atom, wyrzut: fx('wyrzutAtomu', 2), wybuch: fx('atom', 5, true),
    silnik: 0, sila: 1.05, ton: 1, predkosc: BOMBY.atom.lot.predkosc, zaplon: .35, narastanie: .2
  },
  [BOMBY.plazma.nr]: {
    B: BOMBY.plazma, wyrzut: fx('wyrzutPlazmy', 2), wybuch: fx('plazma', 5, true),
    silnik: 1, sila: 1.05, ton: 1, predkosc: BOMBY.plazma.lot.predkosc, zaplon: .35, narastanie: .2
  },
  [BOMBY.supernova.nr]: {
    B: BOMBY.supernova, wyrzut: fx('wyrzutSupernovy', 3), zapadanie: fx('zapadanieGwiazdy', 6, true),
    wybuch: fx('supernova', 7, true), fala: fx('falaSupernovy', 6), mocWybuchu: 1.24,
    silnik: 2, sila: 1.17, ton: 1, predkosc: BOMBY.supernova.lot.predkosc, zaplon: 0, narastanie: 1/3
  }
});

export const PLIKI_BOMB = Object.freeze([...SILNIKI, ...brzmienia.map(b => b.id)]);

export function mikserBomb(audio, bufory) {
  const miks = mikserLotu(audio, bufory, brzmienia, 12, SILNIKI, 'bomby');
  // Po wybuchu bomba znika z listy lotu. Do przejścia frontu przez kamerę
  // potrzebujemy tylko środka, czasu błysku i profilu fizycznego.
  const fale = Array.from({ length: BOMBY_LIMIT.maks }, () => ({ p: null, czeka: false, x: 0, y: 0, z: 0, t0: 0 }));
  let n = 0;

  function wybuch(p, x, y, z, czas, cam) {
    // ZD_BOMBA rozpoczyna zapadanie. W plazmowej oba błyski są w nagraniu,
    // a w Supernovie wybuch gwiazdy ma osobny głos na zegarze obrazu.
    miks.dodaj(p.zapadanie ?? p.wybuch, x, y, z, 1, 1, cam);
    if (n >= fale.length) return;
    const f = fale[n++];
    f.x = x; f.y = y; f.z = z; f.p = p; f.czeka = !!p.zapadanie;
    f.t0 = czas + p.B.implozja;
  }

  function klatka(cam, czas) {
    const oko = cam.position;
    for (let i = n - 1; i >= 0; i--) {
      const f = fale[i], t = czas - f.t0;
      if (t < 0) continue;
      if (f.czeka) {
        f.czeka = false;
        miks.dodaj(f.p.wybuch, f.x, f.y, f.z, 1, f.p.mocWybuchu, cam);
      }
      const F = f.p.B.front;
      if (t <= F.T) {
        const x = f.x - oko.x, y = f.y - oko.y, z = f.z - oko.z, r = promienFrontu(t, F);
        if (x*x + y*y + z*z > r*r) continue;
        // Front dociera do słuchacza, więc niskie uderzenie otacza kamerę.
        miks.dodaj(f.p.fala ?? FALA_BOMBY, oko.x, oko.y, oko.z, 1, .95 - .48 * r / F.R, cam);
      }
      fale[i] = fale[--n];
      fale[n] = f;
    }
    miks.klatka(cam);
  }

  function stop(pauza = false) {
    miks.stop();
    // Po wznowieniu błysk gwiazdy jeszcze przed nami. Fale już zdetonowanych
    // bomb milkną. Reset, wyciszenie i skok czyszczą także przyszłe błyski.
    if (!pauza) { n = 0; return; }
    for (let i = n - 1; i >= 0; i--) {
      const f = fale[i];
      if (f.czeka) continue;
      fale[i] = fale[--n];
      fale[n] = f;
    }
  }
  return { ...miks, klatka, stop, wybuch };
}
