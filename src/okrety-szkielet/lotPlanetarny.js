import { bazaLotu, geografia, KRES, ORBITA } from '../game/planeta21/uklad.js';
import { probka } from '../game/planeta21/pole.js';
import { PION } from './lot.js';

const ogranicz = (v, a) => Math.max(-a, Math.min(v, a));
const rzut = (m, i, v) => m[i]*v.x + m[i+1]*v.y + m[i+2]*v.z;
function doSwiata(m, x, y, z, v) {
  v.x = m[0]*x + m[3]*y + m[6]*z;
  v.y = m[1]*x + m[4]*y + m[7]*z;
  v.z = m[2]*x + m[5]*y + m[8]*z;
}

export function strefaPlanety(k, pole) {
  return { k, pole, baza: new Float64Array(9), geo: {}, grunt: {}, pion: 0,
    stan: { h: 0, nad: 0, zapas: 0, vx: 0, vy: 0, vz: 0, v: 0, kurs: 0, mach: 0, q: 0, lat: 0, lon: 0 },
    aktywna: false };
}

function podKadlubem(p, x, y, z) {
  geografia(x, y, z, p.geo);
  return probka(p.pole, p.geo.lon, p.geo.lat, p.grunt).h;
}

// Do kroku napędu wchodzą składowe styczne i lokalny obrót tego samego
// ciała Atlasa. W czasie podróży międzyplanetarnej prowadzi automat.
export function przygotujLot(p, g, s, nap) {
  p.aktywna = false;
  const b = g.model.bodies[0], k = p.k;
  const x = b.pos.x - k.x, y = b.pos.y - k.y, z = b.pos.z;
  if (x*x + y*y + z*z >= (k.R + KRES)**2 || nap?.kinematyka || nap?.stery) return null;
  const m = p.baza, R = g.model.D._refreshRot(b);
  const a = p.stan, h = bazaLotu(x, y, z, k.R, m);
  a.h = h;
  geografia(x, y, z, p.geo);
  a.lat = p.geo.lat; a.lon = p.geo.lon;
  const ziemia = h < 18000 ? probka(p.pole, a.lon, a.lat, p.grunt).h : 0;
  a.nad = h - ziemia;
  // Margines na korony drzew i fale. Próbki pod dziobem, rufą oraz na
  // burtach łapią stok wcześniej niż próbka pod środkiem masy.
  const ob = g.d.obrys;
  let prog = ziemia;
  if (h < 18000) {
    for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) {
      if (i === 0 && j === 0) continue;
      const dx = i * (i < 0 ? -ob.x0 : ob.x1) / 2, dy = j < 0 ? ob.y0 : j * ob.y1;
      prog = Math.max(prog, podKadlubem(p, x + dx*R[0] + dy*R[1], y + dx*R[3] + dy*R[4], z + dx*R[6] + dy*R[7]));
    }
  }
  a.zapas = h - prog - Math.max(0, -ob.z0) - 48;
  s.vx = rzut(m, 0, b.vel); s.vy = rzut(m, 3, b.vel);
  s.vz = a.vz = rzut(m, 6, b.vel);
  s.omega = rzut(m, 6, b.angVel);
  s.kurs = Math.atan2(R[0]*m[3]+R[3]*m[4]+R[6]*m[5], R[0]*m[0]+R[3]*m[1]+R[6]*m[2]);
  p.aktywna = true;
  return p;
}

// R/F sterują dyszami. Zawis kompensuje ciężar, z wyłączonym napędem
// zostają grawitacja i opór. Ogranicznik zniżania ma zapas drogi na hamowanie.
export function sterPionowy(p, s, w, dt) {
  const a = p.stan, gaz = Math.min(1, Math.max(0, s.ciag));
  const kier = Number(!!w.gora) - Number(!!w.dol);
  const przysp = PION.przysp * (w.dopalacz ? 2.5 : 1);
  const limit = w.dopalacz ? 5100 : 1550;
  const doStoku = Math.max(0, a.zapas);
  const zejscie = Math.min(limit, Math.sqrt(2 * 170 * doStoku), doStoku * 1.6);
  const cel = kier < 0 ? -zejscie : kier * limit;
  const hamulec = Math.abs(cel) < Math.abs(a.vz) || kier * a.vz < 0;
  const g = ciezar(p);
  const ciag = ogranicz((cel - a.vz) / dt + g, hamulec ? PION.trzymaj : przysp) * gaz;
  p.pion = ciag / przysp;
  s.vz = a.vz + ciag * dt;
}

function ciezar(p) {
  const h = p.stan.h;
  return 9.81 * (p.k.R / (p.k.R + h))**2 * Math.max(0, Math.min(1, (ORBITA - h) / 25000));
}

export function zastosujLot(p, g, s, sterowanie, dt, poziomuj) {
  const b = g.model.bodies[0], m = p.baza, a = p.stan;
  const R = g.model.D._refreshRot(b);
  s.vz -= ciezar(p) * dt;
  const v = Math.sqrt(s.vx*s.vx + s.vy*s.vy + s.vz*s.vz);
  const rho = 1.225 * Math.exp(-Math.max(0, a.h)/8150) * Math.max(0, Math.min(1, (ORBITA-a.h)/30000));
  // Przybliżony współczynnik balistyczny dużego okrętu, z większym
  // przekrojem podczas lotu spodem. Całkowanie oporu kwadratowego.
  const czolo = Math.abs(s.vz) / Math.max(1, v);
  const opor = 1 / (1 + dt * rho * v * (0.000035 + 0.00046 * czolo*czolo));
  a.mach = rho > 0 ? v / (340 - 45*Math.min(1, Math.max(0, a.h)/11000)) : 0;
  a.q = 0.5 * rho * v*v;
  s.vx *= opor; s.vy *= opor; s.vz *= opor;
  // Na tym etapie statek może zawisnąć, nie ma jeszcze podwozia.
  if (a.zapas < 1500) s.vz = Math.max(s.vz, Math.min(180, -a.zapas * 2.2));
  a.v = Math.sqrt(s.vx*s.vx + s.vy*s.vy);
  a.vx = s.vx; a.vy = s.vy; a.vz = s.vz; a.kurs = s.kurs;
  doSwiata(m, s.vx, s.vy, s.vz, b.vel);
  if (sterowanie) {
    // Iloczyn wektorowy góry kadłuba i lokalnego pionu.
    b.angVel.x = m[6]*s.omega + poziomuj*(R[5]*m[8] - R[8]*m[7]);
    b.angVel.y = m[7]*s.omega + poziomuj*(R[8]*m[6] - R[2]*m[8]);
    b.angVel.z = m[8]*s.omega + poziomuj*(R[2]*m[7] - R[5]*m[6]);
  }
  if (Math.abs(s.vz) > 0.01 || Math.abs(b.angVel.x)+Math.abs(b.angVel.y)+Math.abs(b.angVel.z) > 0.001)
    g.model.D.wake(b, g.model.D.config.wakeHoldFrames);
}
