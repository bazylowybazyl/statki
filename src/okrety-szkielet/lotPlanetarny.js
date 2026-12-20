import { bazaLotu, geografia, KRES, ORBITA, LOT_LOKALNY } from '../game/planeta21/uklad.js';
import { PION } from './lot.js';
import { obrocKadlub, oplyw, ustawStery } from './aerodynamika.js';
import { utworzPodwozie, zmierzGrunt, stykZGruntem, dobieg } from './przyziemienie.js';
import { terenWraku, rozpad } from './wrakPlanety.js';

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
    stan: { h: 0, nad: 0, zapas: 0, vx: 0, vy: 0, vz: 0, v: 0, kurs: 0, mach: 0, q: 0, cd: 0, lat: 0, lon: 0,
      przylot: false, reczny: false, kat: 0, zadanyKat: 0, przechyl: 0, klapyWl: false, klapy: 0,
      podStepka: 0, podwozie: 0, noga0: 0, noga1: 0, noga2: 0, noga3: 0, miejsce: false, stok: 0,
      naGruncie: false, twardo: false, rozbity: false, powod: '', uderzenie: 0, poslizg: 0, hamuj: false,
      udar: 0, zanurzenie: 0, czasWraku: 0, kontaktX: 0, kontaktY: 0, kontaktZ: 0, kontaktWoda: false,
      wrakX0: 0, wrakX1: 0, wrakY0: 0, wrakY1: 0, wrakZ0: 0, wrakZ1: 0,
      przeplywX: 0, przeplywY: 0, przeplywZ: 0, zar: 0, ciagDol: 0, piasek: 0, snieg: 0, woda: false },
    dolot: null, obrotZ: 0, aktywna: false };
}

// Pozycja z narzędzi i start bezpośrednio nad planetą. Kurs jest
// mierzony w tym samym układzie co stery. Nie zmieniamy pozy w locie.
export function orientacjaStartu(p, x, y, z, kurs) {
  if (!p) return null;
  const m = p.baza, k = p.k;
  if (bazaLotu(x-k.x, y-k.y, z, k.R, m) >= KRES) return null;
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
  a.przylot = a.reczny = a.klapyWl = a.naGruncie = a.twardo = a.rozbity = a.hamuj = false;
  p.obrotZ = a.udar = a.zanurzenie = p.podwozie.opadanie = p.podwozie.ugiecie = a.czasWraku = 0;
  a.wrakX0 = a.wrakY0 = a.wrakZ0 = a.wrakX1 = a.wrakY1 = a.wrakZ1 = 0;
  a.zadanyKat = a.klapy = a.podwozie = a.ciagDol = a.zar = a.uderzenie = a.poslizg = p.pion = 0;
  a.powod = '';
  p.aktywna = p.trzymaS = p.hamowanie = p.nowaKolizja = p.wyrownanie = false;
}

// Do kroku napędu wchodzą składowe styczne i lokalny obrót tego samego
// ciała Atlasa. W czasie podróży międzyplanetarnej prowadzi automat.
export function przygotujLot(p, g, s, nap, dolot = null) {
  const b = g.model.bodies[0], k = p.k;
  const x = b.pos.x - k.x, y = b.pos.y - k.y, z = b.pos.z;
  if (x*x + y*y + z*z >= (k.R + KRES)**2 || nap?.kinematyka || nap?.stery) {
    if (p.aktywna) resetLotu(p);
    return null;
  }
  const m = p.baza, R = g.model.D._refreshRot(b);
  const a = p.stan, h = bazaLotu(x, y, z, k.R, m);
  a.h = h;
  if (h > LOT_LOKALNY) {
    a.reczny = a.klapyWl = p.wyrownanie = false;
    a.zadanyKat = 0;
  }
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
  s.omega -= p.obrotZ;
  p.obrotZ = 0;
  s.kurs = a.kurs = pionowo ? Math.atan2(-p.lx, p.ly) : Math.atan2(p.dy, p.dx);
  a.kat = Math.asin(ogranicz(p.dz,1));
  a.przechyl = pionowo ? 0 : Math.atan2(p.lz, p.uz);
  // Obiekt podróży zmienia się jeden raz, gdy automat odda stery.
  // Kolejny krok, odlot ani ponowienie F9 nie uzbrajają tego samego dolotu.
  if (dolot !== p.dolot) {
    p.dolot = dolot;
    a.przylot = dolot?.id === 'planeta21' && h >= ORBITA && h <= LOT_LOKALNY && a.kat < -0.5;
  }
  if (a.przylot && (h < ORBITA || h > LOT_LOKALNY)) a.przylot = false;
  p.pion = 0;
  zmierzGrunt(p,g,x,y,z,R);
  p.aktywna = true;
  return p;
}

function ciezar(p) {
  const h = p.stan.h;
  return 9.80665 * (p.k.R / (p.k.R + h))**2 * Math.max(0, Math.min(1, (LOT_LOKALNY - h) / (LOT_LOKALNY - ORBITA)));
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
  if (a.reczny) {
    ustawStery(p,s,w,dt);
    if (a.reczny) {
      // Składowa hamowania skierowana ku powierzchni zasila strumień dysz.
      p.pion = w.wstecz ? gaz * Math.min(1, Math.max(0, -a.vz / Math.max(1, a.predkosc))) : 0;
      // Spacja uruchamia ograniczone ciągiem wyprowadzenie. W gęstym
      // powietrzu po wytraceniu opadania dalszy lot jest znowu swobodny.
      if (p.wyrownanie) {
        const sila = ogranicz(-s.vz*2 + ciezar(p), PION.trzymaj) * gaz;
        s.vz += sila * dt;
        p.pion += sila / PION.przysp;
        if (Math.abs(s.vz) < 3 && Math.abs(a.kat) < 0.02) p.wyrownanie = false;
      }
      return;
    }
  }
  const kier = Number(!!w.gora) - Number(!!w.dol);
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
  if (sterowanie) obrocKadlub(p,b,s,poziomuj);
  stykZGruntem(p,b,s,dt);
  a.wyrownanie = p.wyrownanie && a.reczny;
  if (a.naGruncie || a.rozbity) {
    if (a.rozbity) rozpad(p,s);
    else dobieg(p,s,b,dt);
    a.predkosc = a.zar = a.q = a.mach = 0;
  }
  if (!a.naGruncie) a.udar=0;
  a.ciagDol = Math.min(1, Math.max(0, p.pion));
  a.v = Math.sqrt(s.vx*s.vx + s.vy*s.vy);
  a.vx = s.vx; a.vy = s.vy; a.vz = s.vz;
  a.predkosc = Math.sqrt(s.vx*s.vx+s.vy*s.vy+s.vz*s.vz);
  a.hamuj = !a.rozbity && a.vz < -6 && a.zapas < a.vz*a.vz/(2*185) - 2*a.vz + 70 &&
    (a.reczny || !sterowanie || a.zapas < a.vz*a.vz / (2*Math.max(1,PION.trzymaj*s.ciag - 10)) - 0.1*a.vz);
  doSwiata(m, s.vx, s.vy, s.vz, b.vel);
  if (a.naGruncie && a.v>0 || Math.abs(s.vz) > 0.01 || Math.abs(b.angVel.x)+Math.abs(b.angVel.y)+Math.abs(b.angVel.z) > 0.001)
    g.model.D.wake(b, g.model.D.config.wakeHoldFrames);
}
