// Zawis nad celem lub tor z orbity kołowej. Atmosfera spoczywa względem
// powierzchni. h to prześwit pod podstawą nad poziomem lądowiska, vd prędkość
// w stronę celu po lokalnej stycznej, vh prędkość radialna (w górę). Jednostki SI.
// Masę, powierzchnię czynną, charakterystyki opływu i osłony przyjęto dla Iglicy B.
// Średnica osłony i wymiary czterech klap pochodzą z manifestu modelu.
import { fala, GAZ, PROMIEN_OSLONY } from './hipersonika.js';

const G = 9.80665, DT = 1 / 60;
const ORBITA = 320000, MASA = 1.25e8, POLE = 69000;
const KLAPY = 4 * 54 * 98, KAT_KLAPY = 56 * Math.PI / 180;
const PO_LADOWANIU = 6.4;
const ogranicz = (x, a, b) => Math.max(a, Math.min(b, x));
function gladko(a, b, x) {
  const u = ogranicz((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
}

// Warstwy o liniowym przebiegu temperatury. Ciśnienie na granicy jest warunkiem
// początkowym następnej warstwy. Nad mezopauzą przybliżenie izotermiczne.
const H = [0, 11000, 20000, 32000, 47000, 51000, 71000, 85000];
const A = [-0.0065, 0, 0.001, 0.0028, 0, -0.0028, -0.002, 0];
const T = [288.15], P = [101325];
function cisnienie(i, dh, temp) {
  return P[i] * (A[i] === 0
    ? Math.exp(-G * dh / (GAZ * T[i]))
    : Math.pow(temp / T[i], -G / (GAZ * A[i])));
}
for (let i = 0; i + 1 < H.length; i++) {
  const dh = H[i + 1] - H[i];
  T.push(T[i] + A[i] * dh);
  P.push(cisnienie(i, dh, T[i + 1]));
}

function warstwa(z) {
  let i = H.length - 1;
  while (i > 0 && z < H[i]) --i;
  return i;
}

// Dla pionowego zejścia przewidujemy, ile energii odbierze powietrze
// przed dotarciem do lądowiska. Od gruntu ku górze całkujemy wkład oporu
// do d(v²)/dh = ρ Cd A v² / m. W ostatnich 1450 m zostawiamy zapas na silniki.
// Nad wysokim płaskowyżem kolumna powietrza jest mniejsza. Ten sam regulator
// włącza więc hamowanie wcześniej. W locie siłę nadal wyznacza bieżący Mach.
const KROK = 20;
function zapasOporu(grunt) {
  const zapas = new Float64Array(40000 / KROK + 1);
  for (let j = 1; j < zapas.length; j++) {
    const h = (j - 0.5) * KROK, z = grunt + h, i = warstwa(z);
    const dh = z - H[i], temp = T[i] + dh * A[i];
    const rho = cisnienie(i, dh, temp) / (GAZ * temp);
    const v2 = 20 * h * h / (h + 45) + zapas[j - 1];
    zapas[j] = zapas[j - 1] + KROK * rho * 1.3 * POLE / MASA * v2 * gladko(1450, 2250, h);
  }
  return zapas;
}

function sily(s, z, g, r, zapas) {
  const i = warstwa(z);
  const dh = z - H[i], temp = T[i] + dh * A[i];
  const rho = cisnienie(i, dh, temp) / (GAZ * temp) * (1 - gladko(115000, 135000, z));
  const { h, vh, vd, czasFizyki } = s;
  const v2 = vd * vd + vh * vh, v = Math.sqrt(v2);
  const ux = v > 0 ? vd / v : 0, uz = v > 0 ? vh / v : 0;
  const q = 0.5 * rho * v2, mach = rho > 0 ? v / Math.sqrt(1.4 * GAZ * temp) : 0;
  const klapy = rho > 0 ? 1 - gladko(1.9, 4.7, mach) : 0;
  // Lekki kąt natarcia w locie hipersonicznym wytwarza nośność i rozkłada
  // hamowanie na dłuższy łuk. Klapy zwiększają pole oporu już po maksimum q.
  const alfa = zapas ? 0 : 0.151 * gladko(5, 11, mach) * gladko(90000, 50000, z);
  const cos = Math.cos(alfa), u = v * cos;
  fala(s, temp, rho, u);
  // Na dużym Machu ciśnienie na osi to skok na fali i wyhamowanie
  // poddźwiękowego strumienia za nią. 0,745 uśrednia nacisk po osłonie.
  const nacisk = s.cisnienieFali - rho * GAZ * temp + 0.5 * rho * u * s.predkoscZaFala;
  const normalna = 0.745 * nacisk * POLE / MASA;
  const cd = 1.18 + gladko(0.7, 1, mach) * (0.22 + 0.13 * (1 - gladko(1.05, 2.1, mach)));
  const hip = gladko(3, 5, mach);
  const opor = q * ((1 - hip) * POLE * cd + KLAPY * 1.6 * Math.sin(klapy * KAT_KLAPY)) / MASA
    + hip * normalna * cos;
  const nosna = hip * normalna * Math.sin(alfa);
  // Impuls deorbitacyjny 312 m/s przeciwnie do prędkości. Autopilot kasuje
  // resztkę prędkości poprzecznej dyszami manewrowymi przed pionowym zejściem.
  const rozruch = gladko(0, 6, czasFizyki);
  const retro = zapas ? 0 : 5.2 * rozruch * (1 - gladko(60, 66, czasFizyki));
  const boczne = Math.min(16, vd * 0.60) * (1 - gladko(3500, 9200, h));
  const ax = -(opor + retro) * ux - nosna * uz - boczne;
  // v² = v_dotyku² + 2ah, z łagodnym wytraceniem przyspieszenia pod koniec.
  // Człon wyprzedzający to połowa pochodnej v² po h. Silnik pokrywa różnicę
  // po uwzględnieniu oporu, grawitacji i krzywizny toru.
  let rezerwa = 0;
  if (zapas) {
    const u = Math.min(h / KROK, zapas.length - 1), j = Math.min(Math.floor(u), zapas.length - 2);
    rezerwa = zapas[j] + (zapas[j + 1] - zapas[j]) * (u - j);
  }
  const zadana = Math.sqrt(0.9 ** 2 + 20 * h * h / (h + 45) + rezerwa);
  // Po zwolnieniu zawisu napęd na koronie przyspiesza Iglicę w dół.
  // Wyłączamy go przed wejściem w atmosferę lub dojściem do limitu prędkości.
  s.nap = zapas ? rozruch * gladko(135000, 175000, z) * gladko(25, 160, zadana + vh) : 0;
  const az = -(opor + retro) * uz + nosna * ux - 5.2 * s.nap;
  const zwalnianie = 10 * h * (h + 90) / ((h + 45) ** 2);
  const swobodne = az + vd * vd / r - g;
  const hamulec = ogranicz(zwalnianie - swobodne + 0.9 * (-vh - zadana), 0, 21);
  // Siły w N przekazywane powietrzu przy przejściu przez dany poziom.
  s.oporN = opor * MASA;
  s.hamowanieN = hamulec * MASA;
  s.ad = ax - vh * vd / r;
  s.ah = swobodne + hamulec;
  s.przeciazenie = Math.sqrt(ax * ax + (az + hamulec) ** 2) / G;
  s.pochylenie = zapas ? 0 : Math.atan2(vd, -vh) - alfa;
  s.v = v;
  s.wiatrD = -ux;
  s.wiatrH = -uz;
  s.ham = (hamulec + retro) / 21;
  s.klapy = klapy;
  s.temp = temp;
  s.rho = rho;
  s.mach = mach;
  s.q = q;
  // Sutton–Graves dla punktu spiętrzenia [W/m²]. Gorąca ścianka zmniejsza
  // różnicę entalpii. Strumień nie przekracza napływu energii kinetycznej.
  const deficyt = Math.max(0, u * u - 7 * GAZ * Math.max(0, s.temperatura - temp));
  s.strumien = Math.min(1.74e-4 * Math.sqrt(rho / PROMIEN_OSLONY), 0.5 * rho) * u * deficyt;
}

// Zmienia się tylko tempo pokazu. Krok całkowania jest zawsze ten sam.
function tempo(t, h, z, zapas) {
  if (zapas) return 1 + 40 * gladko(55000, 140000, z)
    + 2.6 * gladko(120, 1300, h) * (1 - gladko(6500, 18500, z));
  return 1 + 2.6 * gladko(120, 1300, h) + 7 * gladko(1000, 22000, h)
    - 2.5 * gladko(24000, 42000, h) + (14 + 96 * gladko(45, 180, t)) * gladko(60000, 135000, z);
}

// Najpierw wyznaczamy zasięg z sił działających na pojazd. Następnie odliczamy
// przebytą drogę od tego zasięgu, więc ta sama trajektoria trafia w zadany cel.
// Tablica służy wyłącznie do odczytu i przewijania. Bez alokacji podczas lotu.
const POL = 8, HZ = 120, LIMIT = 120;
function tor(R, grunt, mu, zapas) {
  const s = { h: ORBITA - grunt, vd: zapas ? 0 : Math.sqrt(mu / (R + ORBITA)), vh: 0, czasFizyki: 0 };
  const dane = new Float64Array((LIMIT * HZ + 2) * POL);
  let t = 0, droga = 0, drogaGazu = 0, temperatura = 285, n = 0, kolejny = 0, zaplon;
  for (;;) {
    if (!Number.isFinite(t) || t > LIMIT) throw Error('Cytadela nie osiągnęła lądowiska.');
    const z = s.h + grunt, r = R + z;
    s.temperatura = temperatura;
    sily(s, z, mu / (r * r), r, zapas);
    // Ostatnie ciągłe hamowanie. Nad górami może poprzedzać je dodatkowy impuls.
    if (s.ham === 0) zaplon = undefined;
    else if (zaplon === undefined && s.h < 10000) zaplon = t;
    if (t >= kolejny || s.h === 0) {
      dane[n++] = t;
      dane[n++] = s.czasFizyki;
      dane[n++] = droga;
      dane[n++] = s.h;
      dane[n++] = s.vd;
      dane[n++] = s.vh;
      dane[n++] = temperatura;
      dane[n++] = drogaGazu;
      kolejny = t + 1 / HZ;
    }
    if (s.h === 0) break;
    const dotyk = s.h + (s.vh + 0.5 * s.ah * DT) * DT <= 0;
    const dt = dotyk ? 2 * s.h / (-s.vh + Math.sqrt(s.vh * s.vh - 2 * s.ah * s.h)) : DT;
    const promieniowanie = 0.8 * 5.67e-8 * (temperatura ** 4 - s.temp ** 4);
    const oddawanie = 65 * Math.sqrt(s.rho) * (temperatura - s.temp);
    temperatura += (s.strumien - promieniowanie - oddawanie) * dt / 2500;
    const pokaz = dt / tempo(s.czasFizyki, s.h, z, zapas);
    // Droga gorącej warstwy ścinania w czasie pokazu. Całka zachowuje
    // ciągłość przy hamowaniu, zatrzymaniu i przewijaniu lotu.
    drogaGazu += Math.min(2450, 0.78 * s.v) * pokaz;
    t += pokaz;
    s.czasFizyki += dt;
    droga += R * (s.vd + 0.5 * s.ad * dt) * dt / (r + 0.5 * s.vh * dt);
    s.h = dotyk ? 0 : s.h + (s.vh + 0.5 * s.ah * dt) * dt;
    s.vd += s.ad * dt;
    s.vh += s.ah * dt;
  }
  return { dane, ostatni: n / POL - 1, droga, zaplon, przyziemienie: t };
}

function czytaj(dane, ostatni, t, s) {
  let a = 0, b = ostatni;
  while (b > a + 1) {
    const i = (a + b) >> 1;
    if (dane[POL * i] > t) b = i;
    else a = i;
  }
  a *= POL;
  b *= POL;
  const u = (t - dane[a]) / (dane[b] - dane[a]);
  s.czasFizyki = dane[a + 1] + u * (dane[b + 1] - dane[a + 1]);
  s.d = dane[ostatni * POL + 2] - (dane[a + 2] + u * (dane[b + 2] - dane[a + 2]));
  s.h = dane[a + 3] + u * (dane[b + 3] - dane[a + 3]);
  s.vd = dane[a + 4] + u * (dane[b + 4] - dane[a + 4]);
  s.vh = dane[a + 5] + u * (dane[b + 5] - dane[a + 5]);
  s.temperatura = dane[a + 6] + u * (dane[b + 6] - dane[a + 6]);
  s.drogaGazu = dane[a + 7] + u * (dane[b + 7] - dane[a + 7]);
}

/** R i grunt w metrach, t i tp w sekundach pokazu. d to pozostały łuk na sferze
 * o promieniu R. Pochylenie w radianach obraca koronę przeciwnie do kierunku lotu. */
export function utworzLot({ R, grunt = 0, orbitalny = false }) {
  if (!(Number.isFinite(R) && R > 0 && Number.isFinite(grunt) && grunt >= 0 && grunt < ORBITA))
    throw Error('Niepoprawny promień planety lub poziom lądowiska.');
  const mu = G * R * R;
  const zapas = orbitalny ? null : zapasOporu(grunt);
  const { dane, ostatni, droga, zaplon, przyziemienie } = tor(R, grunt, mu, zapas);
  const czas = przyziemienie + PO_LADOWANIU;
  function stan(t, s = {}) {
    czytaj(dane, ostatni, ogranicz(t, 0, przyziemienie), s);
    const z = grunt + s.h, r = R + z;
    sily(s, z, mu / (r * r), r, zapas);
    s.orbitalny = orbitalny;
    const tp = s.tp = t - przyziemienie;
    s.odZaplonu = t - zaplon;
    s.tempo = tempo(s.czasFizyki, s.h, z, zapas);
    // „plazma” steruje jasnością całego gorącego gazu. Oddzielny kanał
    // jonów pozwala świecić warstwie termicznej przy śladowej jonizacji.
    s.plazma = gladko(1300, 2100, s.tempFali) * gladko(1800, 40000, s.strumien);
    s.oslona = Math.max(gladko(640, 1490, s.temperatura), 0.84 * s.plazma);
    s.smugi = gladko(5, 650, s.q) * gladko(40, 165, s.v) * (0.45 + 0.55 * gladko(400, 9000, s.q));
    s.stopy = 1 - gladko(140, 380, s.h);
    s.pyl = 0.9 * (1 - gladko(60, 720, s.h));
    s.faza = z > 120000 ? (orbitalny ? 'deorbitacja' : 'pion') : z > 79000 ? 'wejscie' : s.mach > 4.7 ? 'plazma'
      : s.ham > 0 ? 'hamowanie' : 'klapy';
    if (tp >= 0) {
      s.faza = t >= czas ? 'koniec' : 'przyziemienie';
      s.ham *= 1 - gladko(0, 0.7, tp);
      s.pyl *= 1 - gladko(0, 3.6, tp);
      s.klapy = 1 - gladko(0.8, 3.95, tp);
      s.czasFizyki += tp;
      s.v = s.vh = s.vd = s.ah = s.ad = s.q = s.mach = s.strumien = 0;
      s.oporN = s.hamowanieN = 0;
      fala(s, s.temp, s.rho, 0);
      s.wiatrD = s.wiatrH = s.pochylenie = 0;
      s.przeciazenie = mu / (r * r * G);
    }
    return s;
  }
  return { czas, przyziemienie, droga, zaplon, stan };
}
