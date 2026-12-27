// Wspólne rozwinięcie lądu. S rośnie od R01 zgodnie z ruchem w kanale, D od krawędzi
// kosmicznej (w pionie od -Z). Jedna komórka szumu ma zawsze dwóch sąsiadów na obwodzie.
import { cofniecieLadu21, glebiaWyspy21 } from '../ringStocznia/wyspy21.js';
import { BOK_KOSMOS, BOK_LADU, POZIOM_LADU, kierunekRingu } from './wymiary.js';

const TAU = Math.PI * 2;
const gladko = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const mieszaj = (a, b, t) => a + (b - a) * t;
function skrot(i, j, seed) {
  let k = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801) ^ seed;
  k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
}

// Całkowita liczba komórek wzdłuż S. Zawijają się adresy, nigdy kształty przy R01.
function szum(u, v, n, seed) {
  const x = u * n, i = Math.floor(x), j = Math.floor(v);
  const a = i - Math.floor(i / n) * n, b = a + 1 === n ? 0 : a + 1;
  const f = gladko(x - i);
  return mieszaj(mieszaj(skrot(a, j, seed), skrot(b, j, seed), f),
    mieszaj(skrot(a, j + 1, seed), skrot(b, j + 1, seed), f), gladko(v - j));
}

export function utworzLad(o) {
  const { r, kat, proba: P } = o, W = P.szerokosc;
  const kierunek = kierunekRingu(P), pion = kierunek !== 0;
  const O = TAU * r, seed = Math.imul(P.seed ?? 21, 1664525) ^ 0x216c80b;
  const poczatek = pion ? 0 : BOK_KOSMOS - BOK_LADU;
  const z = pion ? 0 : POZIOM_LADU;
  const profil = { u: 0, od: 0, zero: 0, spod: 0, cos: 0, sin: 0 };
  // Koszt wysp i zatok tylko raz na cały przekrój.
  function przekroj(s) {
    const luk = s - Math.round(s / O) * O;
    const a = kat - luk / r;
    profil.cos = Math.cos(a);
    profil.sin = Math.sin(a);
    profil.u = luk / O;
    profil.od = poczatek + (pion ? 0 : cofniecieLadu21(o, luk));
    profil.zero = pion ? 0 : Math.max(profil.od, poczatek + glebiaWyspy21(o, luk)) + 1100;
    // Pod wystającym łukiem szybkiego toru podnosimy dno. Nie zamykamy w przejeździe pojazdów.
    const tor = pion ? 0 : gladko((luk - 1480000) / 20000) * gladko((1670000 - luk) / 20000);
    profil.spod = mieszaj(-2450, -800, tor);
    return profil;
  }

  // Wysokość w metrach, pole wody ze znakiem (+ w wodzie) i wilgotność. Profil podaje
  // współrzędną na obwodzie, więc zmiana szerokości nie rozciąga samego krajobrazu.
  function probka(p, d, out) {
    const u = p.u;
    const teren = pion ? 1 : gladko((d - p.zero) / 4600);
    const v = d * .001;
    const duze = szum(u, v / 55, 601, seed);
    const mokro = szum(u + .092, v / 26, 1297, seed + 1);
    const skos = szum(u, v / 17, 1987, seed + 2) - .5;
    const x = u + (skos * 8400 + (duze - .5) * 15700) / O;
    const y = v + 9 * (mokro - .5);
    const grzbiet = szum(x, y / 12, 3263, seed + 3);
    const rysa = szum(x + y * 430 / O, y / 6.7, 7963, seed + 4);
    const rumosz = szum(x - y * 255 / O, y / 2.45, 20231, seed + 5);
    const drobne = szum(x, y / .67, 59879, seed + 6);
    const brzeg = (pion ? Math.min(d, W - d) : W - d) * .001;
    const wglab = Math.min(1, W / 127000);
    const pas = brzeg / wglab + (duze - .5) * 12 + skos * 7;
    const gory = 1 - gladko((pas - 7) / 26);
    const lancuch = 1 - Math.abs(2 * grzbiet - 1 + .26 * (rysa - .5) + .12 * (rumosz - .5));
    const gran = 1 - Math.abs(2 * rysa - 1 + .23 * (rumosz - .5));
    const skala = 1 - Math.abs(2 * rumosz - 1);
    const faldy = .59 * lancuch + .26 * gran + .11 * skala + .04 * drobne;
    const sciana = 1 - gladko(brzeg / (6.2 * wglab));
    const szczyt = Math.min(7970, 1700 + 3000 * duze + 4200 * faldy);
    const masyw = mieszaj(180 + 6180 * faldy * faldy + 570 * skos, Math.max(4050, szczyt), sciana);

    // Dno doliny jest płaskie na tej samej wysokości wzdłuż całej rzeki.
    // Meandry wynikają z warstwic, rozlewiska z szerokości doliny i wilgotności.
    const dolina = szum(x + y * 630 / O + (rysa - .5) * 2600 / O, (y + 2.2 * rumosz) / 28, 853, seed + 7);
    const rzeka = (dolina - .50 + .016 * (drobne - .5)) * 27800;
    const rozlew = gladko((mokro + .24 * skos - .56) / .31);
    const koryto = (.009 + rozlew * .115) * 27800;
    const jezioro = (mokro + .34 * (rysa - .5) + .14 * (rumosz - .5) - .823) * 19300;
    const prog = gory * 7300 + (1 - teren) * 6500;
    const woda = Math.max(koryto - Math.abs(rzeka), jezioro) - prog;
    const stok = gladko(-woda / 5200);
    const pagorki = 125 + 1480 * duze * duze * (.18 + .82 * faldy) + 540 * skos
      + 225 * (rysa - .5) + 93 * (rumosz - .5) + 31 * (drobne - .5);
    const grunt = 54 + Math.max(0, -woda * .031) * (1 - stok) + stok * Math.max(36, pagorki);
    out.h = z + teren * mieszaj(grunt, masyw, gory);
    out.woda = woda;
    out.rzeka = rzeka;
    out.koryto = koryto - prog;
    out.las = .53 * mokro + .31 * rysa + .38 * rumosz + .23 * (drobne - .5);
    return out;
  }

  function punkt(p, d, h, out) {
    const rho = pion ? r + kierunek * h : r + BOK_KOSMOS - d;
    out.x = rho * p.cos;
    out.y = rho * p.sin;
    out.z = pion ? d - W / 2 : h;
    return out;
  }

  return { kierunek, pion, r, kat, obwod: O, szerokosc: W, poczatek, z, przekroj, probka, punkt };
}
