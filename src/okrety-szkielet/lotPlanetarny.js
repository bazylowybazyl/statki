import { geografia, grawitacja, KRES, ORBITA, LOT_LOKALNY } from '../game/planeta21/uklad.js';
import { bazaLotuPrzyCiele, horyzontRingu } from '../game/ringSzeroki/horyzont.js';
import { PION } from './lot.js';
import { oplyw } from './aerodynamika.js';
import { zdazyStanac } from './oporPowietrza.js';
import { obrocKadlub, wyrownajKadlub } from './obrotKadluba.js';
import { utworzPodwozie, zmierzGrunt, stykZGruntem, dobieg } from './przyziemienie.js';
import { terenWraku, rozpad, osrodekStrefy } from './wrakPlanety.js';

const ogranicz = (v, a) => Math.max(-a, Math.min(v, a));
const rzut = (m, i, v) => m[i]*v.x + m[i+1]*v.y + m[i+2]*v.z;
const os = (m, i, R, j) => m[i]*R[j] + m[i+1]*R[j+3] + m[i+2]*R[j+6];
function doSwiata(m, x, y, z, v) {
  v.x = m[0]*x + m[3]*y + m[6]*z;
  v.y = m[1]*x + m[4]*y + m[7]*z;
  v.z = m[2]*x + m[5]*y + m[8]*z;
}

export function strefaPlanety(k, pole) {
  const baza = new Float64Array(9);
  return { k, pole, baza, wrak: terenWraku(k,pole,baza), geo: {}, grunt: {}, pion: 0,
    dx: 1, dy: 0, dz: 0, lx: 0, ly: 1, lz: 0, ux: 0, uy: 0, uz: 1,
    podwozie: utworzPodwozie(), trzymaS: false, hamowanie: false, nowaKolizja: false, wyrownanie: false,
    stan: { h: 0, nad: 0, teren: 0, zapas: 0, vx: 0, vy: 0, vz: 0, v: 0, kurs: 0, mach: 0, q: 0, cd: 0, lat: 0, lon: 0,
      przylot: false, reczny: false, kat: 0, zadanyKat: 0, przechyl: 0, klapyWl: false, klapy: 0, rewers: 0,
      podStepka: 0, podwozie: 0, noga0: 0, noga1: 0, noga2: 0, noga3: 0, miejsce: false, stok: 0, stokX: 0, stokY: 0,
      naGruncie: false, twardo: false, rozbity: false, wbity: false, powod: '', uderzenie: 0, poslizg: 0, hamuj: false,
      udar: 0, zanurzenie: 0, czasWraku: 0, kontaktX: 0, kontaktY: 0, kontaktZ: 0, kontaktWoda: false,
      wrakX0: 0, wrakX1: 0, wrakY0: 0, wrakY1: 0, wrakZ0: 0, wrakZ1: 0,
      przeplywX: 0, przeplywY: 0, przeplywZ: 0, zar: 0, ciagDol: 0, piasek: 0, snieg: 0, woda: false, otwor: false, wGryzie: false,
      gaz: !!pole?.gaz },                          // olbrzym bez gruntu: `nad` i `zapas` nic nie znaczą, wysokość to `h` nad 1 barem
    horyzont: NaN,                                  // udział horyzontu planety (`horyzont.js`), pisze scena; NaN — z wysokości
    oporDawny: false,                               // przełącznik „Opór powietrza” (`oporPowietrza.js`), pisze scena
    osrodek: null, ustepuje: false,                 // grunt i woda ustępują (`osrodek/`; wariant pisze scena)
    dolot: null, aktywna: false, kruche: false };   // kruche — zderzenia sceny (`ScenaSzkieletu.zderzenia`), pisze scena
}

// Pozycja z narzędzi i start bezpośrednio nad planetą. Kurs jest
// mierzony w tym samym układzie co stery. Nie zmieniamy pozy w locie.
export function orientacjaStartu(p, x, y, z, kurs) {
  if (!p) return null;
  const m = p.baza, k = p.k;
  const t = k.probaRingu ? horyzontRingu(k, x-k.x, y-k.y, z) : NaN;
  if (t === 0) return null;
  const h = bazaLotuPrzyCiele(k, x-k.x, y-k.y, z, m, Number.isNaN(t) ? 1 : t);
  if (h >= KRES && Number.isNaN(t)) return null;
  const c = Math.cos(kurs), s = Math.sin(kurs), R = new Float64Array(9);
  for (let i = 0; i < 3; i++) {
    R[i*3] = c*m[i] + s*m[i+3];
    R[i*3+1] = -s*m[i] + c*m[i+3];
    R[i*3+2] = m[i+6];
  }
  return R;
}

export function resetLotu(p) {
  if (!p) return;
  const a = p.stan;
  a.przylot = a.reczny = a.klapyWl = a.naGruncie = a.twardo = a.rozbity = a.wbity = a.hamuj = false;
  p.osrodek?.wyczysc();
  a.udar = a.zanurzenie = p.podwozie.opadanie = p.podwozie.ugiecie = a.czasWraku = 0;
  a.wrakX0 = a.wrakY0 = a.wrakZ0 = a.wrakX1 = a.wrakY1 = a.wrakZ1 = 0;
  a.zadanyKat = a.klapy = a.rewers = a.podwozie = a.ciagDol = a.zar = a.uderzenie = a.poslizg = p.pion = 0;
  a.powod = '';
  p.aktywna = p.trzymaS = p.hamowanie = p.nowaKolizja = p.wyrownanie = false;
}

// Do kroku napędu wchodzą składowe styczne i lokalny obrót tego samego
// ciała Atlasa. W czasie podróży międzyplanetarnej prowadzi automat.
export function przygotujLot(p, g, s, nap, dolot = null) {
  const b = g.model.bodies[0], k = p.k;
  const x = b.pos.x - k.x, y = b.pos.y - k.y, z = b.pos.z;
  // nad `KRES` strefa trwa, dopóki horyzont nie obróci się do poziomu kosmosu: przejście nie zmienia wtedy ani osi, ani prędkości
  const poklad = k.probaRingu && p.horyzont === 0;
  if (poklad || x*x + y*y + z*z >= (k.R + KRES)**2 && !(Math.abs(p.horyzont) > 0) || nap?.kinematyka || nap?.stery) {
    if (p.aktywna) resetLotu(p);
    return null;
  }
  const m = p.baza, R = g.model.D._refreshRot(b);
  const a = p.stan, h = bazaLotuPrzyCiele(k, x, y, z, m, p.horyzont);
  a.h = h;
  if (h > LOT_LOKALNY) a.klapyWl = false;
  geografia(x, y, z, p.geo);
  a.lat = p.geo.lat; a.lon = p.geo.lon;
  p.dx = os(m,0,R,0); p.dy = os(m,3,R,0); p.dz = os(m,6,R,0);
  p.lx = os(m,0,R,1); p.ly = os(m,3,R,1); p.lz = os(m,6,R,1);
  p.ux = os(m,0,R,2); p.uy = os(m,3,R,2); p.uz = os(m,6,R,2);
  s.vx = a.vx = rzut(m,0,b.vel); s.vy = a.vy = rzut(m,3,b.vel);
  s.vz = a.vz = rzut(m,6,b.vel);
  s.omega = rzut(m,6,b.angVel);
  const poziom2 = p.dx*p.dx + p.dy*p.dy;
  const pionowo = poziom2 < 0.000075;
  // Odejmiemy pionową składową przechyłu z chwili NADANIA obrotu.
  // Rzut na już obrócony dziób przy prawie pionowym wejściu mylił
  // obrót wokół osi kadłuba ze skrętem na boki.
  s.omega -= s.obrotZ;
  s.kurs = a.kurs = pionowo ? Math.atan2(-p.lx, p.ly) : Math.atan2(p.dy, p.dx);
  a.kat = Math.asin(ogranicz(p.dz,1));
  a.przechyl = pionowo ? 0 : Math.atan2(p.lz, p.uz);
  // Obiekt podróży zmienia się jeden raz, gdy automat odda stery.
  // Kolejny krok, odlot ani ponowienie F9 nie uzbrajają tego samego dolotu.
  if (dolot !== p.dolot) {
    p.dolot = dolot;
    a.przylot = dolot?.id === (p.k.id ?? 'planeta21') && h >= ORBITA && h <= LOT_LOKALNY && a.kat < -0.5;
  }
  if (a.przylot && (h < ORBITA || h > LOT_LOKALNY)) a.przylot = false;
  p.pion = 0;
  // Pole gruntu powstaje przed zderzeniem, żeby nie robić tego w kroku uderzenia.
  if (h < 30000) osrodekStrefy(p);
  zmierzGrunt(p,g,x,y,z,R);
  if (p.ustepuje && p.osrodek && !a.naGruncie && !a.wbity && a.nad < 6000) zapowiedzZderzenia(p,b,x,y,z);
  p.aktywna = true;
  return p;
}

// Tor przecina teren za parę sekund za szybko na lądowanie: rdzeń liczy grunt pod tym miejscem zawczasu.
function zapowiedzZderzenia(p, b, x, y, z) {
  const a = p.stan, t = a.vz < 0 ? Math.max(0, a.zapas) / -a.vz : Infinity;
  if (!(t < 3.2) || !(a.vz < -16 || a.v > 32 && a.zapas < 60)) return;
  const v = b.vel, X = x + v.x*t, Y = y + v.y*t, Z = z + v.z*t, f = (p.k.R + a.h - a.nad) / Math.sqrt(X*X + Y*Y + Z*Z);
  p.osrodek.zapowiedz(X*f, Y*f, Z*f, v.x, v.y, v.z);
}

function ciezar(p) {
  const h = p.stan.h;
  const g = grawitacja(p.k);
  // W gryzie Ziemi skały nad okrętem już nie ma, więc ku środkowi ciężar maleje.
  if (h < 0) return g * (1 + h / p.k.R);
  return g * (p.k.R / (p.k.R + h))**2 * Math.max(0, Math.min(1, (LOT_LOKALNY - h) / (LOT_LOKALNY - ORBITA)));
}

// W trybie pionowym autopilot dobiera tempo do prześwitu. Ograniczony
// ciąg oznacza skończoną drogę hamowania także po wyjściu z nurkowania.
export function sterPionowy(p, s, w, dt) {
  const a = p.stan, gaz = Math.min(1, Math.max(0, s.ciag));
  if (a.naGruncie) {
    if (!w.gora || gaz < 0.1) return;
    a.naGruncie = a.twardo = false;
    a.powod = '';
    a.uderzenie = a.poslizg = 0;
  }
  // S oddaje zawis dopiero po zatrzymaniu, bez wstecznego w tym samym wciśnięciu.
  if (a.reczny && w.wstecz && gaz > 0 && s.vx*s.vx+s.vy*s.vy+s.vz*s.vz < 1) {
    a.reczny = p.wyrownanie = false;
    p.hamowanie = true;
  }
  const kier = Number(!!w.gora) - Number(!!w.dol);
  // Zaryty kadłub leży na ziemi albo na wodzie, dysze same go nie podtrzymują: wznosi dopiero R.
  // Model lotu wygasił pion przed tym miejscem, więc prędkość wraca z ciała.
  if (a.wbity && kier <= 0) { s.vz = a.vz; p.pion = 0; if (!w.naprzod) a.reczny = false; return; }
  if (a.reczny && !kier) {
    // Składowa hamowania skierowana ku powierzchni zasila strumień dysz.
    p.pion = w.wstecz ? gaz * Math.min(1, Math.max(0, -a.vz / Math.max(1, a.predkosc))) : 0;
    if (p.wyrownanie) {
      const sila = ogranicz(-s.vz*2 + ciezar(p), PION.trzymaj) * gaz;
      s.vz += sila * dt;
      p.pion += sila / PION.przysp;
      if (Math.abs(s.vz) < 3 && Math.abs(a.kat) < 0.02) p.wyrownanie = false;
    }
    return;
  }
  // R/F zawsze sterują wzdłuż pionu planety, również podczas beczki.
  // Przy podejściu bez prędkości poziomej wraca podtrzymanie po puszczeniu.
  if (!w.naprzod && a.vx*a.vx+a.vy*a.vy < 4) a.reczny = false;
  const przysp = PION.przysp * (w.dopalacz ? 2.5 : 1);
  const limit = w.dopalacz ? 5100 : 1550;
  const d = Math.max(0, a.zapas);
  const zejscie = Math.min(limit, Math.sqrt(2 * 165 * d), 1.7 + d * 1.08);
  const cel = kier < 0 ? -zejscie : kier * limit;
  const hamulec = Math.abs(cel) < Math.abs(a.vz) || kier * a.vz < 0;
  const ciag = ogranicz((cel - a.vz) / dt + ciezar(p), hamulec ? PION.trzymaj : przysp) * gaz;
  p.pion = ciag / PION.przysp;
  s.vz = a.vz + ciag * dt;
}

export function zastosujLot(p, g, s, sterowanie, dt, poziomuj) {
  const b = g.model.bodies[0], m = p.baza, a = p.stan;
  s.vz -= ciezar(p) * dt;
  oplyw(p,s,dt);
  if (sterowanie) obrocKadlub(s,b,poziomuj,dt,p);
  // kąt zadany po obrocie: w trybie 'dysze' prowadzi go `obrocKadlub` (śledzi kadłub przy wciśniętej strzałce)
  a.zadanyKat = s.zadanyKat;
  stykZGruntem(p,b,s,dt);
  a.wyrownanie = p.wyrownanie && a.reczny;
  if (a.naGruncie || a.rozbity) {
    wyrownajKadlub(s);
    p.wyrownanie = false;
    if (a.rozbity) rozpad(p,s);
    else dobieg(p,s,b,dt);
    a.predkosc = a.zar = a.q = a.mach = 0;
  }
  if (!a.naGruncie) a.udar=0;
  a.ciagDol = Math.min(1, Math.max(0, p.pion));
  a.v = Math.sqrt(s.vx*s.vx + s.vy*s.vy);
  a.vx = s.vx; a.vy = s.vy; a.vz = s.vz;
  a.predkosc = Math.sqrt(s.vx*s.vx+s.vy*s.vy+s.vz*s.vz);
  a.hamuj = !a.rozbity && a.vz < -6 && !zdazyStanac(p, a.vz, a.zapas + 2*a.vz - 70, 185) &&
    (a.reczny || !sterowanie || a.zapas < a.vz*a.vz / (2*Math.max(1,PION.trzymaj*s.ciag - 10)) - 0.1*a.vz);
  doSwiata(m, s.vx, s.vy, s.vz, b.vel);
  if (a.naGruncie && a.v>0 || Math.abs(s.vz) > 0.01 || Math.abs(b.angVel.x)+Math.abs(b.angVel.y)+Math.abs(b.angVel.z) > 0.001)
    g.model.D.wake(b, g.model.D.config.wakeHoldFrames);
}
