// NOWA GRA (krok 5) — PILOT NPC (moduł czysty rdzenia: bez three, DOM i okna; liczony w workerze w każdym kroku 60 Hz).
//
// NPC leci TYM SAMYM modelem lotu co gracz (`lot.js`: tabela lotu kadłuba z `createDriveTransmission`, retro, regulator
// prędkości, dopalacz, pion `PION`) — pilot naciska KLAWISZE (`wejscieLotu`: naprzod, wstecz, lewo, prawo, bokL, bokP, gora,
// dol, dopalacz), nie pisze pozycji. Jak u gracza: stan lotu z ciała głównego → `krokLotu` → prędkość i ω.z z powrotem
// w ciało, poziomowanie kadłuba (ω.x / ω.y), granica wysokości ± `granicaZ` od płaszczyzny startu; styk liczy fizyka.
//
// ZAMIAR (pisze mózg, 10 Hz — `mozg.js`): punkt (px, py), prędkość punktu (mvx, mvy — punkt jedzie z celem), promień
// przybycia, kurs bojowy `face` (NaN — dziób w kierunku lotu), `wychyl` — ile dziób może od niego odejść w szybkim locie [rad]
// (kolumna w ringu zmienia pas dyszami bocznymi, nie skrętem), `limit` — najwyższa prędkość zadana [j/s] (zakręt), wysokość `zc`,
// dopalacz, przesunięcie separacji (sx, sy —
// unik taranu i kul planet, [j/s]). Pilot co krok: prędkość zadana = prędkość punktu + dolot (hamowanie z tabeli) +
// separacja; błąd prędkości w osiach kadłuba → W / S / Q / E; kurs: szybki lot — dziobem w kierunku lotu, wolno — kurs
// bojowy (cofanie zostaje dziobem do wroga, jak `backFace` w `capitalAI.js`); obrót z hamowaniem przed kursem; pion —
// regulator ku `zc` z `PION.trzymaj`.
import { krokLotu, utworzLot, wejscieLotu, PION } from '../lot.js';
import { createDriveTransmission } from '../../game/flight/driveTransmission.js';
import { MODELE_SZKIELETU } from '../modele.js';
import { AI_OKRETOW } from '../../data/aiOkretow.js';
import { DT } from '../stale.js';
import { ograniczPredkosc } from './ring.js';

const DEG = Math.PI / 180, TWO_PI = Math.PI * 2;
const _V = new Float64Array(3);      // prędkość zadana z ograniczeniami przy ringu
const zawin = (a) => { a %= TWO_PI; if (a > Math.PI) a -= TWO_PI; else if (a < -Math.PI) a += TWO_PI; return a; };

/** Zamiar lotu (obiekt trwały na okręt). */
export function nowyZamiar() {
  return { aktywny: false, px: 0, py: 0, mvx: 0, mvy: 0, przybycie: 60, face: NaN, zc: 0, dopalacz: false, sx: 0, sy: 0, wychyl: Infinity, limit: Infinity };
}

/** Stan lotu NPC (`lot.js`) z napędem kadłuba okrętu (tabela lotu gry). */
export function lotOkretu(ok) {
  const s = utworzLot({ x: 0, y: 0, z: 0, kurs: 0 });
  s.naped = createDriveTransmission({ hullClass: MODELE_SZKIELETU[ok.d.klucz]?.naped || 'battleship' });
  s.spec = s.naped.flightSpec;
  return s;
}

/**
 * Stery z zamiaru (bez kroku lotu) → `w` (wejście lotu). Czyste: stan ciała i zamiar na wejściu, klawisze na wyjściu
 * (test w Node). b — ciało główne, kurs [rad], sp — tabela lotu (`flightSpec`), ring — ograniczenia przy ścianach ringu (`ring.js`) albo null.
 */
export function steryZZamiaru(Z, b, kurs, sp, w, dt = DT, ring = null) {
  const P = AI_OKRETOW.pilot;
  const px = b.pos.x, py = b.pos.y, vx = b.vel.x, vy = b.vel.y, vz = b.vel.z, om = b.angVel.z;
  // — prędkość zadana: punkt + dolot z hamowaniem tabeli + separacja
  const dx = Z.px - px, dy = Z.py - py, d = Math.sqrt(dx * dx + dy * dy);
  const vmax = sp.maxSpeed || 500;
  let vApp = 0;
  if (d > Z.przybycie) vApp = Math.min(vmax * (Z.dopalacz ? 2 : 1), Math.sqrt(2 * (sp.decel || 300) * P.hamowanie * (d - Z.przybycie)));
  else vApp = d * 0.5;
  let vdx = Z.mvx + Z.sx, vdy = Z.mvy + Z.sy;
  if (d > 1e-6) { vdx += dx / d * vApp; vdy += dy / d * vApp; }
  let vd = Math.sqrt(vdx * vdx + vdy * vdy);
  if (vd > Z.limit) { vdx *= Z.limit / vd; vdy *= Z.limit / vd; vd = Z.limit; }
  // — pion ku zc
  const dz = Z.zc - b.pos.z;
  let vzDes = Math.sign(dz) * Math.min(PION.maks * 0.8, Math.sqrt(2 * PION.trzymaj * 0.8 * Math.abs(dz)));
  const przyScianie = ring !== null && ring.n > 0;
  if (przyScianie) { _V[0] = vdx; _V[1] = vdy; _V[2] = vzDes; ograniczPredkosc(ring, _V); vdx = _V[0]; vdy = _V[1]; vzDes = _V[2]; vd = Math.sqrt(vdx * vdx + vdy * vdy); }
  const ex = vdx - vx, ey = vdy - vy;
  // — kurs: szybki lot dziobem naprzód; wolno — kurs bojowy; cofanie (prędkość zadana > `cofanie` od kursu bojowego) —
  //   dziobem do wroga (ciąg wsteczny i hamulec)
  const lotKat = Math.atan2(vdy, vdx);
  let hdg = kurs;
  if (Number.isFinite(Z.face)) {
    const wstecz = Math.abs(zawin(lotKat - Z.face)) > P.cofanie;
    hdg = vd > P.szybko && !wstecz ? Z.face + Math.max(-Z.wychyl, Math.min(Z.wychyl, zawin(lotKat - Z.face))) : Z.face;
  } else if (vd > P.martwa * 2) hdg = lotKat;
  // — oś ciągu w osiach kadłuba
  const c = Math.cos(kurs), s = Math.sin(kurs);
  const f = ex * c + ey * s, l = -ex * s + ey * c;
  const bladKursu = zawin(hdg - kurs);
  w.naprzod = f > P.martwa && Math.abs(bladKursu) < P.kursCiagu;
  // S: hamulec całej prędkości (potem wsteczny) — gdy trzeba zwolnić wzdłuż dziobu
  w.wstecz = f < -P.martwa;
  w.bokL = l > P.martwa; w.bokP = l < -P.martwa;
  w.dopalacz = !!Z.dopalacz && w.naprzod && Math.abs(bladKursu) < 0.2;
  // — obrót: prędkość kątowa zadana z drogi hamowania
  const wmax = (sp.turnRate || 30) * DEG, acc = (sp.turnAccel || 30) * DEG;
  let wDes = Math.sign(bladKursu) * Math.min(wmax, Math.sqrt(2 * acc * 0.85 * Math.abs(bladKursu)));
  if (przyScianie && ((wDes > 0 && !ring.lewo) || (wDes < 0 && !ring.prawo))) wDes = 0;
  const tol = acc * dt;     // martwa strefa = przyrost ω w jednym kroku
  w.lewo = om < wDes - tol; w.prawo = om > wDes + tol;
  w.gora = vz < vzDes - P.pion; w.dol = vz > vzDes + P.pion;
  return w;
}

/**
 * Krok pilota okrętu `ok` (stan AI `A`: zamiar `A.zam`, wejście `A.wej`, stan lotu `A.lot`). lot3d — { granicaZ, poziomuj },
 * zStartu — płaszczyzna startu sceny, pier — pierścienie planety (przy nich bez granicy wysokości). Pisze tylko prędkość i ω ciała głównego (jak lot gracza w `ScenaSzkieletu.krok`).
 */
export function krokPilota(ok, A, dt, lot3d, zStartu, wn = null, pier = null) {
  const m = ok.model, b = m.bodies[0], D = m.D, Z = A.zam, w = A.wej;
  if (b.dead) return;
  const s = A.lot || (A.lot = lotOkretu(ok));
  const R0 = D._refreshRot(b), kurs = Math.atan2(R0[3], R0[0]);     // = ok.kurs() (bez wywołania — liczba bez pudełka)
  if (Z.aktywny) steryZZamiaru(Z, b, kurs, s.spec, w, dt, A.ring);
  else { w.naprzod = w.wstecz = w.lewo = w.prawo = w.bokL = w.bokP = w.gora = w.dol = w.dopalacz = false; }
  // stan lotu z ciała (jak gracz: wysokość lotu w środku przedziału `PION` — granicę trzyma scena)
  s.vx = b.vel.x; s.vy = b.vel.y; s.vz = b.vel.z; s.z = (PION.minZ + PION.maxZ) / 2; s.kurs = kurs; s.omega = b.angVel.z;
  const vz0 = s.vz;
  // wnętrzności (`wnetrznosci/`): ciąg z żywych silników, moment z niesymetrii — pilot tego nie wie, poprawia kurs sterami
  if (wn) wn.ciagLotu(ok, s);
  krokLotu(s, w, dt);
  b.vel.x = s.vx; b.vel.y = s.vy; b.vel.z = s.vz; b.angVel.z = s.omega;
  const dzS = b.pos.z - (zStartu ?? b.pos.z), G = lot3d.granicaZ;
  if (((dzS >= G && b.vel.z > 0) || (dzS <= -G && b.vel.z < 0)) && !pier?.wPoblizu(b.pos)) { b.vel.z = 0; s.vz = 0; }
  // poziomowanie kadłuba (model lotu trzyma okręt w poziomie)
  { const R = D._refreshRot(b), k = lot3d.poziomuj; b.angVel.x = k * R[5]; b.angVel.y = -k * R[2]; }
  // praca dysz (obraz): udziały osi jak stabilizatory
  const st = ok.ster;
  st.x = (w.naprzod ? 1 : 0) - (w.wstecz ? 1 : 0); st.y = (w.bokL ? 1 : 0) - (w.bokP ? 1 : 0);
  st.z = Math.max(-1, Math.min(1, (s.vz - vz0) / dt / PION.przysp)); st.obrot = w.lewo || w.prawo ? 1 : 0;
  // budzi ciało tylko praca sterów (okręt, który stoi w punkcie bez klawiszy, zasypia — silnik belek go nie liczy)
  if (s.ciagGlowny || w.lewo || w.prawo || w.bokL || w.bokP || w.wstecz || w.gora || w.dol) D.wake(b, D.config.wakeHoldFrames);
}

export { wejscieLotu };
