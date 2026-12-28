// S rośnie od R01 z ruchem w kanale, d od dolnej krawędzi ku portowi.
// Jedna komórka szumu ma zawsze dwóch sąsiadów na obwodzie.
import { GORA, DOL, LICO, PLECY, S_RONDA, Z_RONDA, PRZELECZ, POWROT } from '../../src/game/ringSzeroki/wymiary.js';

const TAU = Math.PI * 2;
const gladko = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const mieszaj = (a, b, t) => a + (b - a) * t;
// Całkowita liczba komórek wzdłuż S. Zawijają się adresy, nigdy kształty przy R01.
// AGENT: V8 pakuje ułamki przy wywołaniach, których nie włączył do funkcji nadrzędnej.
// Bufor lądu przenosi [u, v] oraz cztery rogi komórki. Wynik nadpisuje pierwszy róg.
function szum(q, n, seed) {
  const u = q[0], v = q[1];
  const x = u * n, i = Math.floor(x), j = Math.floor(v);
  const a = i - Math.floor(i / n) * n, b = a + 1 === n ? 0 : a + 1;
  for (let rog = 0; rog < 4; rog++) {
    let k = Math.imul(rog & 1 ? b : a, 1597334677) ^ Math.imul(j + (rog >> 1), 3812015801) ^ seed;
    k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
    k = Math.imul(k ^ (k >>> 15), 0x846ca68b);
    q[2 + rog] = ((k ^ (k >>> 16)) >>> 0) / 4294967296;
  }
  const f = gladko(x - i);
  q[2] = mieszaj(mieszaj(q[2], q[3], f), mieszaj(q[4], q[5], f), gladko(v - j));
}

export function utworzLad(o) {
  const { r, kat, seed: ziarno } = o.ladRingu, W = GORA - DOL;
  const O = TAU * r, seed = Math.imul(ziarno ?? 21, 1664525) ^ 0x216c80b;
  const q = new Float64Array(6);
  const profil = { u: 0, od: 0, do: W, spod: LICO - PLECY, cos: 0, sin: 0, luk: 0, przelecz: 0 };
  // Stare szyny i dolny pas w przerwie między miastami potrzebują miejsca pod z = −5050.
  // Kadłub kończy się przed obniżeniem półki. Góra znów zachodzi na kil pod miastem B.
  function przekroj(s) { q[0] = s; return przekrojT(q); }
  function przekrojT(Q) {
    const s = Q[0];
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
  function probka(p, d, out) { q[0] = d; return policz(p, out); }
  function policz(p, out) {
    const d = q[0];
    const u = p.u;
    const v = d * .001;
    q[0] = u; q[1] = v / 55; szum(q, 601, seed); const duze = q[2];
    q[0] = u + .092; q[1] = v / 26; szum(q, 1297, seed + 1); const mokro = q[2];
    q[0] = u; q[1] = v / 17; szum(q, 1987, seed + 2); const skos = q[2] - .5;
    const x = u + (skos * 8400 + (duze - .5) * 15700) / O;
    const y = v + 9 * (mokro - .5);
    q[0] = x; q[1] = y / 12; szum(q, 3263, seed + 3); const grzbiet = q[2];
    q[0] = x + y * 430 / O; q[1] = y / 6.7; szum(q, 7963, seed + 4); const rysa = q[2];
    q[0] = x - y * 255 / O; q[1] = y / 2.45; szum(q, 20231, seed + 5); const rumosz = q[2];
    q[0] = x; q[1] = y / .67; szum(q, 59879, seed + 6); const drobne = q[2];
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
    q[0] = x + y * 630 / O + (rysa - .5) * 2600 / O;
    q[1] = (y + 2.2 * rumosz) / 28;
    szum(q, 853, seed + 7);
    const dolina = q[2];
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

  return { r, kat, obwod: O, szerokosc: W, przekroj, przekrojT, probka, punkt };
}
