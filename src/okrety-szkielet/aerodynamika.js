// Lot w lokalnym układzie stycznym. Wszystkie prędkości względem powietrza
// (planeta i powietrze współobracają się). Składowe osi X, Y, Z kadłuba
// przenosi przygotujLot. Kąty w radianach, ciśnienie w Pa, strumień w W/m².
import { powietrze, fala, GAZ } from '../game/planeta21/atmosfera.js';
import { LOT_LOKALNY } from '../game/planeta21/uklad.js';
import { SKRZYDLO } from './skrzydlaAtlasa.js';

const DEG = Math.PI / 180;
const ogranicz = (x, a, b) => x < a ? a : x > b ? b : x;
const sat = x => ogranicz(x, 0, 1);
const zbliz = (x, cel, d) => x + ogranicz(cel - x, -d, d);
export const MAX_KAT = 76 * DEG;

// Po TRAVEL TO zachowujemy pozycję z końca skoku. Dopiero ruch
// do przodu włącza lot na dziób. Inny ster wybiera zwykły lot poziomy.
export function oddajStery(p,w) {
  // Hamowanie rozpoczęte w ruchu lub w trakcie zniżania trwa do
  // puszczenia S. Dopiero nowy nacisk z zawisu może dać wsteczny.
  const a=p.stan;
  if (!w.wstecz) p.hamowanie=false;
  else if (!p.trzymaS && a.h<=LOT_LOKALNY)
    p.hamowanie=a.reczny || w.dol || Math.abs(a.vz)>2 || a.vx*a.vx+a.vy*a.vy>4;
  p.trzymaS=!!w.wstecz;
  if (!p.stan.przylot) return;
  if (w.naprzod) rozkazLotu(p,'lot');
  else if (w.wstecz || w.gora || w.dol || w.lewo || w.prawo || w.bokL || w.bokP)
    p.stan.przylot = false;
}

// Rozkazy zboczowe idą do workera raz. Wyjście z trybu nie zeruje pędu.
export function rozkazLotu(p, co) {
  if (!p?.aktywna) return false;
  const a = p.stan;
  if (a.rozbity || a.naGruncie || a.h > LOT_LOKALNY) return false;
  if (co === 'lot') {
    a.przylot = false;
    a.reczny = !a.reczny;
    p.wyrownanie = false;
    a.zadanyKat = a.reczny ? ogranicz(a.kat, -MAX_KAT, MAX_KAT) : 0;
  } else if (co === 'poziom' && a.przylot) {
    a.przylot = false;
  } else if (co === 'poziom' && a.reczny) {
    a.zadanyKat = 0;
    p.wyrownanie = true;
  }
  else if (co === 'klapy') a.klapyWl = !a.klapyWl;
  else return false;
  return true;
}

export function ustawStery(p, s, w, dt) {
  const a = p.stan;
  const ster = Number(!!w.gora) - Number(!!w.dol);
  if (ster) p.wyrownanie = false;
  a.zadanyKat = ogranicz(a.zadanyKat + ster * dt * 23 * DEG, -MAX_KAT, MAX_KAT);
  // S aż do zatrzymania oddaje stery pionowe. Hamulec nie włącza wstecznego
  // w tej samej chwili, w której pilot przechodzi w zawis.
  if (w.wstecz && s.ciag > 0 && s.vx*s.vx + s.vy*s.vy + s.vz*s.vz < 1) {
    a.reczny = false;
    a.zadanyKat = 0;
    p.hamowanie = true;
  }
}

// Obrót ciała w workerze: kurs wokół pionu, pochylenie wokół poziomej
// osi poprzecznej, przechył wokół aktualnego dziobu. Pozycja z kwaternionu
// silnika wraca do kolizji, dysz i obrazu również przy bardzo dużym kącie.
export function obrocKadlub(p, b, s, poziomuj) {
  const a = p.stan, m = p.baza;
  if (a.przylot) {
    b.angVel.x = b.angVel.y = b.angVel.z = s.omega = 0;
    return;
  }
  const c = Math.cos(a.kurs), f = Math.sin(a.kurs);
  const cel = a.reczny ? a.zadanyKat : 0;
  const przechyl = a.reczny ? ogranicz(-0.88 * s.omega + s.przechyl * 0.6, -0.58, 0.58) : 0;
  const tempo = a.reczny ? 28 * DEG : 62 * DEG;
  const pochyl = ogranicz((cel - a.kat) * poziomuj, -tempo, tempo);
  const obrot = ogranicz((przechyl - a.przechyl) * poziomuj, -1.32, 1.32);
  const x = f*pochyl + p.dx*obrot, y = -c*pochyl + p.dy*obrot;
  p.obrotZ = p.dz*obrot;
  const z = s.omega + p.obrotZ;
  b.angVel.x = m[0]*x + m[3]*y + m[6]*z;
  b.angVel.y = m[1]*x + m[4]*y + m[7]*z;
  b.angVel.z = m[2]*x + m[5]*y + m[8]*z;
}

// Osiowe i poprzeczne obciążenie dużego kadłuba. S/m [m²/kg] oraz
// współczynniki są przybliżeniem dla Atlasa, masa w silniku belek jest
// w jednostkach gry. Wektor nośności jest prostopadły do prędkości.
export function oplyw(p, s, dt) {
  const a = p.stan;
  const { rho, temp } = powietrze(Math.max(0, a.h), a);
  const v2 = s.vx*s.vx + s.vy*s.vy + s.vz*s.vz;
  const v = Math.sqrt(v2), inv = v > 1e-5 ? 1/v : 0;
  const x = s.vx*inv, y = s.vy*inv, z = s.vz*inv;
  const naprzod = x*p.dx + y*p.dy + z*p.dz;
  const bok = x*p.lx + y*p.ly + z*p.lz;
  const gora = x*p.ux + y*p.uy + z*p.uz;
  const q = a.q = 0.5 * rho * v2;
  const mach = a.mach = rho > 0 ? v / Math.sqrt(1.4 * GAZ * temp) : 0;
  a.alfa = Math.atan2(-gora, Math.max(0.001, naprzod));
  // Ochrona siłowników przed nadmiernym naporem. Żądanie K zostaje.
  const otwarcie = sat((225000 - q) / 140000) * sat((4.7 - mach) / 2.8);
  a.klapy = zbliz(a.klapy, a.klapyWl ? otwarcie : 0, dt * 0.78);
  const rozwarcie = Math.sin(SKRZYDLO.kat * a.klapy);
  const napor = q * 0.00086;
  // Za kątem krytycznym maleje nośność, pozostaje opór płyty.
  const alfa = a.alfa + 0.035 + rozwarcie * 0.082;
  const przeciag = sat((Math.abs(alfa) - 0.245) / 0.29);
  const cl = (1 - 0.84 * przeciag) * ogranicz(alfa * 4.3, -1.12, 1.38)
    * sat(2 * naprzod) / (1 + 0.23 * mach * mach);
  const lift = a.reczny ? napor * cl : 0;
  a.nosna = lift;
  a.przeciagniecie = a.reczny && rho > 0.12 && v > 38 && (przeciag > 0.54 || (v < 105 && a.vz < -4));
  const cd = 0.078 + 1.10*gora*gora + 0.59*bok*bok + 0.55*rozwarcie*rozwarcie +
    0.058 * Math.exp(-((mach - 1.12) ** 2) / 0.112) + (a.reczny ? 0.058*cl*cl : 0);
  // Opór kwadratowy z rozwiązaniem analitycznym dla stałych ρ i Cd.
  const ham = 1 / (1 + 0.00043 * rho * v * cd * dt);
  const skos = a.reczny ? -napor * 0.64 * bok : 0;
  const d = lift*gora + skos*bok;
  // Impuls poprzeczny zmienia kierunek. Renormalizacja nie pozwala,
  // by nośność dodawała energię przy długim kroku lub dużym naporze.
  const k = ham / Math.sqrt(1 + Math.max(0, lift*lift + skos*skos - d*d)*dt*dt*inv*inv);
  s.vx = (s.vx + (lift*p.ux + skos*p.lx - d*x)*dt) * k;
  s.vy = (s.vy + (lift*p.uy + skos*p.ly - d*y)*dt) * k;
  s.vz = (s.vz + (lift*p.uz + skos*p.lz - d*z)*dt) * k;
  a.opor = napor * cd;
  a.cd = cd; // Ten sam opór napędza rozchodzenie się kilwateru w chmurach.
  // Promień krzywizny rośnie od krawędzi natarcia do płaskiego dna.
  const promien = 32 + 185 * gora*gora;
  fala(a, temp, rho, v, promien);
  a.strumien = 1.74e-4 * Math.sqrt(rho / promien) * v2 * v;
  const grzanie = sat(a.strumien / 68000) * sat((a.tempFali - 870) / 1850);
  a.zar += (grzanie - a.zar) * (1 - Math.exp(-dt * (grzanie > a.zar ? 3.8 : 0.78)));
  a.predkosc = v;
  // Kierunek strumienia w ramie kadłuba, niezależny od kamery.
  a.przeplywX = -naprzod; a.przeplywY = -bok; a.przeplywZ = -gora;
}
