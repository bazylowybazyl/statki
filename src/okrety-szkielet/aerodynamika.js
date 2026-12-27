// Lot w lokalnym układzie stycznym. Wszystkie prędkości względem powietrza
// (planeta i powietrze współobracają się). Składowe osi X, Y, Z kadłuba
// przenosi przygotujLot. Kąty w radianach, ciśnienie w Pa, strumień w W/m².
import { falaCiala, gestoscOdczuwalna, powietrzeCiala } from '../game/planeta21/powietrzeCial.js';
import { LOT_LOKALNY, gestoscPowietrza } from '../game/planeta21/uklad.js';
import { KLAPY } from './klapy.js';
import { MAX_KAT, wyrownajKadlub } from './obrotKadluba.js';
import { oporBryly } from './oporPowietrza.js';

const ogranicz = (x, a, b) => x < a ? a : x > b ? b : x;
const sat = x => ogranicz(x, 0, 1);
const zbliz = (x, cel, d) => x + ogranicz(cel - x, -d, d);

// Po TRAVEL TO zostawiamy okręt dziobem w stronę planety do pierwszego
// polecenia. W kontynuuje nurkowanie. R/F wybierają podejście pionowe.
export function oddajStery(p, s, w) {
  const a = p.stan;
  if (!w.wstecz) p.hamowanie = false;
  else if (!p.trzymaS && a.h <= LOT_LOKALNY)
    p.hamowanie = a.reczny || w.dol || Math.abs(a.vz)>2 || a.vx*a.vx+a.vy*a.vy>4;
  p.trzymaS = !!w.wstecz;
  if (a.naGruncie || a.rozbity) return;
  const dziob = !!w.dziobGora !== !!w.dziobDol;
  if (a.przylot) {
    if (w.naprzod || dziob || w.beczkaL || w.beczkaP) {
      s.zadanyKat = ogranicz(a.kat, -MAX_KAT, MAX_KAT);
      a.przylot = false;
    } else if (w.wstecz || w.gora || w.dol || w.lewo || w.prawo || w.bokL || w.bokP)
      a.przylot = false;
  }
  if (dziob || w.gora || w.dol) p.wyrownanie = false;
  // Szybowanie wynika z manewru. Samo ustawienie kadłuba w zawisie
  // nie wyłącza podtrzymania wysokości.
  if ((w.naprzod && (dziob || s.zadanyKat || a.klapyWl)) ||
      (dziob && a.vx*a.vx + a.vy*a.vy > 4)) a.reczny = true;
}

// Spacja poziomuje też na orbicie i w zwykłym locie kosmicznym.
export function rozkazLotu(p, co, s) {
  const a = p?.aktywna ? p.stan : null;
  if (a?.rozbity || a?.naGruncie) return false;
  if (co === 'poziom' && s) {
    wyrownajKadlub(s);
    if (a) {
      a.przylot = false;
      p.wyrownanie = a.reczny;
    }
  } else if (co === 'klapy' && a && a.h <= LOT_LOKALNY && gestoscPowietrza(p.k) > 0) a.klapyWl = !a.klapyWl;
  else return false;
  return true;
}

// Ogień należy do wejścia w atmosferę. W gęstym powietrzu przy ziemi okręt lata z prędkościami, przy których prawdziwy
// kadłub by się palił, więc żar gaśnie z gęstością (0,04–0,4 kg/m³: na Ziemi od 25 do 10 km), a zwykły ciąg W nie grzeje
// na żadnej wysokości (zgłoszenie użytkownika 2026-12-23: „statek się ciągle pali atmosferycznie”).
function strumienZaru(a, v, promien) {
  a.strumien = 1.74e-4 * Math.sqrt(a.rho / promien) * v * v * v;
  const wysoko = a.rho > 0 ? sat(Math.log(0.4 / a.rho) / Math.LN10) : 0;
  return wysoko * sat(a.strumien / 68000) * sat((a.tempFali - 1380) / 1850);
}

/** Żar 0…1, do którego dąży bryła o promieniu czoła `promien` [m] przy prędkości `v`. `a` ma już powietrze (`powietrzeCiala`).
 * Jeden wzór dla okrętu i dla każdego odłamu: mniejszy promień grzeje się mocniej. */
export function grzaniePowietrza(k, a, v, promien) {
  if (!(a.rho > 0) || v < 500) return 0;
  falaCiala(k, a, v, promien);
  return strumienZaru(a, v, promien);
}

// Osiowe i poprzeczne obciążenie dużego kadłuba. S/m [m²/kg] oraz
// współczynniki są przybliżeniem dla Atlasa, masa w silniku belek jest
// w jednostkach gry. Wektor nośności jest prostopadły do prędkości.
export function oplyw(p, s, dt) {
  const a = p.stan;
  // Pod polem siłowym nad gryzem Ziemi jest próżnia.
  powietrzeCiala(p.k, a.h, a);
  if (a.wGryzie) a.rho = 0;
  const { rho } = a, opor = gestoscOdczuwalna(rho);
  const v2 = s.vx*s.vx + s.vy*s.vy + s.vz*s.vz;
  const v = Math.sqrt(v2), inv = v > 1e-5 ? 1/v : 0;
  const x = s.vx*inv, y = s.vy*inv, z = s.vz*inv;
  const naprzod = x*p.dx + y*p.dy + z*p.dz;
  const bok = x*p.lx + y*p.ly + z*p.lz;
  const gora = x*p.ux + y*p.uy + z*p.uz;
  const q = a.q = 0.5 * opor * v2;
  const mach = a.mach = rho > 0 ? v / a.dzwiek : 0;
  a.alfa = Math.atan2(-gora, Math.max(0.001, naprzod));
  // Ochrona siłowników przed nadmiernym naporem. Żądanie K zostaje. Hamowanie (S) w powietrzu podnosi pancerz samo.
  const otwarcie = sat((KLAPY.naporDo - q) / (KLAPY.naporDo - KLAPY.naporOd));
  const chce = a.klapyWl || (s.hamulec && !a.naGruncie && v > 70 && q > 900);
  a.klapy = zbliz(a.klapy, chce ? otwarcie : 0, dt / KLAPY.czas);
  const napor = q * 0.00086;
  // Za kątem krytycznym maleje nośność, pozostaje opór płyty.
  const alfa = a.alfa + 0.035 + a.klapy * KLAPY.nosnosc;
  const przeciag = sat((Math.abs(alfa) - 0.245) / 0.29);
  const cl = (1 - 0.84 * przeciag) * ogranicz(alfa * 4.3, -1.12, 1.38)
    * sat(2 * naprzod) / (1 + 0.23 * mach * mach);
  const lift = a.reczny ? napor * cl : 0;
  a.nosna = lift;
  a.przeciagniecie = a.reczny && rho > 0.12 && v > 38 && (przeciag > 0.54 || (v < 105 && a.vz < -4));
  const cd = 0.078 + 1.10*gora*gora + 0.59*bok*bok + KLAPY.opor*a.klapy*a.klapy +
    0.058 * Math.exp(-((mach - 1.12) ** 2) / 0.112) + (a.reczny ? 0.058*cl*cl : 0);
  // Opór kwadratowy z rozwiązaniem analitycznym dla stałych ρ i Cd.
  const bryla = oporBryly(p);
  const ham = 1 / (1 + (0.00043 * opor * cd + bryla) * v * dt);
  const skos = a.reczny ? -napor * 0.64 * bok : 0;
  const d = lift*gora + skos*bok;
  // Impuls poprzeczny zmienia kierunek. Renormalizacja nie pozwala,
  // by nośność dodawała energię przy długim kroku lub dużym naporze.
  const k = ham / Math.sqrt(1 + Math.max(0, lift*lift + skos*skos - d*d)*dt*dt*inv*inv);
  s.vx = (s.vx + (lift*p.ux + skos*p.lx - d*x)*dt) * k;
  s.vy = (s.vy + (lift*p.uy + skos*p.ly - d*y)*dt) * k;
  s.vz = (s.vz + (lift*p.uz + skos*p.lz - d*z)*dt) * k;
  a.opor = napor * cd + bryla * v2;
  a.cd = cd; // Ten sam opór napędza rozchodzenie się kilwateru w chmurach.
  // Promień krzywizny rośnie od krawędzi natarcia do płaskiego dna.
  const promien = 32 + 185 * gora*gora;
  falaCiala(p.k, a, v, promien);
  const grzanie = strumienZaru(a, v, promien);
  a.zar += (grzanie - a.zar) * (1 - Math.exp(-dt * (grzanie > a.zar ? 3.8 : 0.78)));
  a.predkosc = v;
  // Kierunek strumienia w ramie kadłuba, niezależny od kamery.
  a.przeplywX = -naprzod; a.przeplywY = -bok; a.przeplywZ = -gora;
}
