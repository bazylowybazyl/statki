// S rośnie od R01 z ruchem w kanale, d od dolnej krawędzi ku portowi.
// Jedna komórka szumu ma zawsze dwóch sąsiadów na obwodzie.
import { GORA, DOL, LICO, PLECY, S_RONDA, Z_RONDA, PRZELECZ, POWROT } from './wymiary.js';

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
  const { r, kat, seed: ziarno } = o.ladRingu, W = GORA - DOL;
  const O = TAU * r, seed = Math.imul(ziarno ?? 21, 1664525) ^ 0x216c80b;
  const profil = { u: 0, od: 0, do: W, spod: LICO - PLECY, cos: 0, sin: 0, luk: 0, przelecz: 0 };
  // Stare szyny i dolny pas w przerwie między miastami potrzebują miejsca pod z = −5050.
  // Kadłub kończy się przed obniżeniem półki. Góra znów zachodzi na kil pod miastem B.
  function przekroj(s) {
    const luk = s - Math.round(s / O) * O, a = kat - luk / r;
    profil.cos = Math.cos(a);
    profil.sin = Math.sin(a);
    profil.luk = luk;
    profil.u = luk / O;
    profil.do = W - (7300 + GORA) * gladko((luk - 303000) / 6800) * gladko((1623000 - luk) / 6800);
    const odl = Math.min(Math.abs(luk - PRZELECZ), Math.abs(luk - POWROT));
    profil.przelecz = 1 - gladko((odl - 18000) / 12500);
    return profil;
  }

  // Wysokość w metrach, pole wody ze znakiem (+ w wodzie) i wilgotność. Profil podaje
  // współrzędną na obwodzie, więc zmiana szerokości nie rozciąga samego krajobrazu.
  function probka(p, d, out) {
    const u = p.u;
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
    const brzeg = d * .001;
    const pas = brzeg + (duze - .5) * 12 + skos * 7;
    const gory = (1 - gladko((pas - 7) / 19)) * (1 - gladko((brzeg - 27) / 8)) * (1 - p.przelecz);
    const lancuch = 1 - Math.abs(2 * grzbiet - 1 + .26 * (rysa - .5) + .12 * (rumosz - .5));
    const gran = 1 - Math.abs(2 * rysa - 1 + .23 * (rumosz - .5));
    const skala = 1 - Math.abs(2 * rumosz - 1);
    const faldy = .59 * lancuch + .26 * gran + .11 * skala + .04 * drobne;
    const sciana = 1 - gladko(brzeg / 6.2);
    const szczyt = Math.min(7970, 1700 + 3000 * duze + 4200 * faldy);
    const masyw = mieszaj(180 + 6180 * faldy * faldy + 570 * skos, Math.max(4050, szczyt), sciana);

    // Dno doliny jest płaskie na tej samej wysokości wzdłuż całej rzeki.
    // Meandry wynikają z warstwic, rozlewiska z szerokości doliny i wilgotności.
    const dolina = szum(x + y * 630 / O + (rysa - .5) * 2600 / O, (y + 2.2 * rumosz) / 28, 853, seed + 7);
    const rzeka = (dolina - .50 + .016 * (drobne - .5)) * 27800;
    const rozlew = gladko((mokro + .24 * skos - .56) / .31);
    const koryto = (.009 + rozlew * .115) * 27800;
    const jezioro = (mokro + .34 * (rysa - .5) + .14 * (rumosz - .5) - .823) * 19300;
    const prog = gory * 7300 + 8000 * (1 - gladko((p.do - d) / 10500));
    const dx = p.luk - S_RONDA, dy = d + DOL - Z_RONDA;
    const plac = 1 - gladko((Math.sqrt(dx*dx + dy*dy) - 15300) / 3400);
    const woda = Math.max(koryto - Math.abs(rzeka), jezioro) - prog - plac * 15000;
    const stok = gladko(-woda / 5200);
    const pagorki = 125 + 1480 * duze * duze * (.18 + .82 * faldy) + 540 * skos
      + 225 * (rysa - .5) + 93 * (rumosz - .5) + 31 * (drobne - .5);
    const grunt = 54 + Math.max(0, -woda * .031) * (1 - stok) + stok * Math.max(36, pagorki);
    const skraj = 1 - gladko((p.do - d) / 11900);
    const wzgorza = mieszaj(Math.min(1980, grunt + skraj * (180 + 1290 * faldy)), masyw, gory);
    out.h = mieszaj(wzgorza, 210, plac);
    out.woda = woda;
    out.rzeka = rzeka;
    out.koryto = koryto - prog - plac * 15000;
    out.las = plac + .53 * mokro + .31 * rysa + .38 * rumosz + .23 * (drobne - .5);
    return out;
  }

  function punkt(p, d, h, out) {
    const rho = r + LICO - h;
    out.x = rho * p.cos;
    out.y = rho * p.sin;
    out.z = DOL + d;
    return out;
  }

  return { r, kat, obwod: O, szerokosc: W, przekroj, probka, punkt };
}
